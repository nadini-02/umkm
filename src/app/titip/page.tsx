'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  getMitraList,
  getBatchList,
  getVarianList,
  getSaldoStokList,
} from '@/lib/services/storageService';
import { executeTitip } from '@/lib/services/transactionEngine';
import { Mitra, BatchProduksi, VarianKemasan, SaldoStok, PaymentModel } from '@/types';
import { formatRupiah, parseRupiah } from '@/lib/utils/currency';
import { getWibDate, formatDateIndo } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { PackagePlus, Store, Layers, AlertTriangle, CheckCircle2, ArrowRight } from 'lucide-react';

function TitipForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedTokoId = searchParams?.get('tokoId') || '';

  const [mitraList, setMitraList] = useState<Mitra[]>([]);
  const [batchList, setBatchList] = useState<BatchProduksi[]>([]);
  const [varianList, setVarianList] = useState<VarianKemasan[]>([]);
  const [stokGudangList, setStokGudangList] = useState<SaldoStok[]>([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [tokoId, setTokoId] = useState(preselectedTokoId);
  const [batchId, setBatchId] = useState('');
  const [modelBayar, setModelBayar] = useState<PaymentModel>('sesuai_laku');
  const [qty, setQty] = useState('10');
  const [hargaSatuan, setHargaSatuan] = useState('15000');
  const [bayarLangsung, setBayarLangsung] = useState('0');
  const [tanggalWib, setTanggalWib] = useState(getWibDate().format('YYYY-MM-DD'));
  const [catatan, setCatatan] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    async function init() {
      setLoading(true);
      try {
        const [m, b, v, s] = await Promise.all([
          getMitraList(),
          getBatchList(),
          getVarianList(),
          getSaldoStokList('gudang'),
        ]);
        setMitraList(m.filter((item) => item.aktif));
        setBatchList(b);
        setVarianList(v);
        // Hanya batch yang memiliki stok gudang > 0
        const availableInGudang = s.filter((item) => item.jumlah > 0);
        setStokGudangList(availableInGudang);

        // Preselect toko jika ada
        if (preselectedTokoId) {
          const selectedToko = m.find((item) => item.id === preselectedTokoId);
          if (selectedToko) {
            setTokoId(selectedToko.id);
            setModelBayar(selectedToko.modelBayarBawaan);
          }
        } else if (m.length > 0) {
          setTokoId(m[0].id);
          setModelBayar(m[0].modelBayarBawaan);
        }

        // Preselect batch pertama yang ready
        if (availableInGudang.length > 0) {
          const firstBatch = availableInGudang[0];
          setBatchId(firstBatch.batchId);
          const varian = v.find((varItem) => varItem.id === firstBatch.varianId);
          if (varian) {
            setHargaSatuan(String(varian.hargaBawaan));
          }
        }
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [preselectedTokoId]);

  // Saat toko berubah, ubah model bayar bawaan
  const handleTokoChange = (newTokoId: string) => {
    setTokoId(newTokoId);
    const selectedToko = mitraList.find((m) => m.id === newTokoId);
    if (selectedToko) {
      setModelBayar(selectedToko.modelBayarBawaan);
    }
  };

  // Saat batch berubah, perbarui harga bawaan dari katalog
  const handleBatchChange = (newBatchId: string) => {
    setBatchId(newBatchId);
    const stokItem = stokGudangList.find((s) => s.batchId === newBatchId);
    if (stokItem) {
      const varian = varianList.find((v) => v.id === stokItem.varianId);
      if (varian) {
        setHargaSatuan(String(varian.hargaBawaan));
      }
    }
  };

  const selectedStokGudang = stokGudangList.find((s) => s.batchId === batchId);
  const stokTersedia = selectedStokGudang ? selectedStokGudang.jumlah : 0;

  const numQty = parseInt(qty, 10) || 0;
  const numHarga = parseRupiah(hargaSatuan) || 0;
  const numBayarLangsung = parseRupiah(bayarLangsung) || 0;
  const totalNilaiTitip = numQty * numHarga;
  const tagihanTerbukaBaru = Math.max(0, totalNilaiTitip - numBayarLangsung);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const selectedToko = mitraList.find((m) => m.id === tokoId);
    if (!selectedToko) {
      setErrorMsg('Pilih toko mitra tujuan!');
      return;
    }

    if (!selectedStokGudang) {
      setErrorMsg('Pilih batch produk yang tersedia di gudang!');
      return;
    }

    if (numQty <= 0) {
      setErrorMsg('Jumlah titip harus lebih besar dari 0!');
      return;
    }

    if (numQty > stokTersedia) {
      setErrorMsg(
        `Stok di gudang tidak cukup! Tersedia: ${stokTersedia} bungkus, diminta: ${numQty} bungkus.`
      );
      return;
    }

    setSubmitting(true);
    try {
      await executeTitip({
        tokoId: selectedToko.id,
        namaToko: selectedToko.namaToko,
        batchId: selectedStokGudang.batchId,
        varianId: selectedStokGudang.varianId,
        namaItem: selectedStokGudang.namaItemSnapshot,
        tglKadaluarsa: selectedStokGudang.tglKadaluarsa,
        qty: numQty,
        hargaSnapshot: numHarga,
        modelBayar,
        bayarLangsung: modelBayar === 'bayar_di_awal' ? numBayarLangsung : 0,
        tanggalWib,
        catatan: catatan.trim() || undefined,
      });

      setSuccessMsg(`Berhasil menitipkan ${numQty} bungkus ke ${selectedToko.namaToko}!`);
      setTimeout(() => {
        router.push('/');
      }, 1200);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Gagal memproses penitipan barang.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="text-center py-12 text-gray-400">Memuat formulir titip...</div>;
  }

  return (
    <div className="max-w-xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs uppercase tracking-wider mb-1">
          <PackagePlus className="w-4 h-4" />
          <span>Operasional Lapangan</span>
        </div>
        <h1 className="text-2xl font-bold text-gray-900">Form Penitipan Barang</h1>
        <p className="text-xs text-gray-500">
          Catat pengantaran snack dari gudang ke toko mitra. Stok gudang akan otomatis berkurang.
        </p>
      </div>

      {successMsg && (
        <div className="p-4 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-2xl text-sm flex items-center gap-2.5 shadow-xs">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="font-semibold">{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-red-50 text-red-800 border border-red-200 rounded-2xl text-sm flex items-center gap-2.5">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {stokGudangList.length === 0 ? (
        <Card className="text-center py-10">
          <Layers className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-gray-800">Stok Gudang Kosong</h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1 mb-4">
            Anda belum memiliki stok snack siap kirim di gudang pusat. Catat produksi baru terlebih dahulu.
          </p>
          <Button size="sm" onClick={() => router.push('/batch')}>
            Buka Halaman Batch Produksi
          </Button>
        </Card>
      ) : mitraList.length === 0 ? (
        <Card className="text-center py-10">
          <Store className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-gray-800">Belum Ada Toko Mitra</h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1 mb-4">
            Daftarkan toko mitra terlebih dahulu sebelum mencatat penitipan.
          </p>
          <Button size="sm" onClick={() => router.push('/mitra')}>
            Buka Halaman Mitra
          </Button>
        </Card>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* 1. PILIH TOKO */}
          <Card className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Toko Mitra Tujuan
              </label>
              <select
                value={tokoId}
                onChange={(e) => handleTokoChange(e.target.value)}
                className="w-full px-3.5 py-3 bg-white border border-gray-300 rounded-xl text-base font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-200"
              >
                {mitraList.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.namaToko} {m.alamat ? `(${m.alamat})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Model Pembayaran */}
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Model Pembayaran Penitipan Ini
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setModelBayar('sesuai_laku')}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    modelBayar === 'sesuai_laku'
                      ? 'border-emerald-600 bg-emerald-50/70 text-emerald-900 font-semibold ring-2 ring-emerald-200'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <p className="text-xs font-bold">Sesuai Laku</p>
                  <p className="text-[11px] text-gray-500 mt-0.5">Tagihan saat hitung ulang sisa</p>
                </button>

                <button
                  type="button"
                  onClick={() => setModelBayar('bayar_di_awal')}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    modelBayar === 'bayar_di_awal'
                      ? 'border-blue-600 bg-blue-50/70 text-blue-900 font-semibold ring-2 ring-blue-200'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <p className="text-xs font-bold">Bayar di Awal</p>
                  <p className="text-[11px] text-gray-500 mt-0.5">Tagihan langsung terbentuk</p>
                </button>
              </div>
            </div>
          </Card>

          {/* 2. PILIH BATCH & JUMLAH */}
          <Card className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                  Pilih Batch Snack di Gudang
                </label>
                <span className="text-xs text-gray-500">
                  Tersedia: <span className="font-bold text-emerald-700">{stokTersedia} bungkus</span>
                </span>
              </div>
              <select
                value={batchId}
                onChange={(e) => handleBatchChange(e.target.value)}
                className="w-full px-3.5 py-3 bg-white border border-gray-300 rounded-xl text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-200"
              >
                {stokGudangList.map((s) => (
                  <option key={s.batchId} value={s.batchId}>
                    {s.namaItemSnapshot} ({s.batchId}) - Exp: {formatDateIndo(s.tglKadaluarsa)} [Sisa: {s.jumlah}]
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Jumlah Dititip (Bks)"
                type="number"
                required
                min={1}
                max={stokTersedia}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="text-base font-bold text-gray-900"
              />

              <Input
                label="Harga Satuan (Rp)"
                type="number"
                required
                min={0}
                value={hargaSatuan}
                onChange={(e) => setHargaSatuan(e.target.value)}
                helper="Harga snapshot disimpan"
                className="text-base font-bold text-emerald-700"
              />
            </div>

            <Input
              label="Tanggal Penitipan"
              type="date"
              required
              value={tanggalWib}
              onChange={(e) => setTanggalWib(e.target.value)}
            />
          </Card>

          {/* 3. KALKULASI & PEMBAYARAN DI AWAL */}
          {modelBayar === 'bayar_di_awal' && (
            <Card className="space-y-4 border-blue-200 bg-blue-50/30">
              <div className="flex items-center justify-between text-xs text-gray-600">
                <span>Total Nilai Barang:</span>
                <span className="text-base font-bold text-gray-900">
                  {formatRupiah(totalNilaiTitip)}
                </span>
              </div>

              <Input
                label="Uang Tunai Diterima Sekarang (Rp)"
                type="number"
                min={0}
                value={bayarLangsung}
                onChange={(e) => setBayarLangsung(e.target.value)}
                helper="Jika toko bayar lunas atau sebagian langsung di tempat"
                className="text-base font-bold text-emerald-700"
              />

              <div className="flex items-center justify-between pt-2 border-t border-blue-100 text-xs font-semibold">
                <span>Sisa Jadi Tagihan Terbuka:</span>
                <span className="text-sm font-bold text-amber-700">
                  {formatRupiah(tagihanTerbukaBaru)}
                </span>
              </div>
            </Card>
          )}

          <Input
            label="Catatan Lapangan (Opsional)"
            placeholder="Contoh: Ditaruh di toples etalase kasir"
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
          />

          {/* SUBMIT BUTTON */}
          <div className="pt-2">
            <Button
              type="submit"
              size="lg"
              loading={submitting}
              className="w-full text-base font-bold py-4 shadow-md flex items-center justify-center gap-2"
            >
              <span>Simpan & Titipkan Sekarang</span>
              <ArrowRight className="w-5 h-5" />
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function TitipPage() {
  return (
    <Suspense fallback={<div className="text-center py-12 text-gray-400">Memuat formulir titip...</div>}>
      <TitipForm />
    </Suspense>
  );
}
