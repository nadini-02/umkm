'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  getMitraList,
  getSaldoStokList,
  getKejadianList,
  getVarianList,
} from '@/lib/services/storageService';
import { executeHitungUlang } from '@/lib/services/transactionEngine';
import { Mitra, SaldoStok, Kejadian, VarianKemasan } from '@/types';
import { formatRupiah } from '@/lib/utils/currency';
import { getWibDate, formatDateIndo } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  Calculator,
  Store,
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  Trash2,
  Sparkles,
  ArrowRight,
} from 'lucide-react';

function HitungUlangForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedTokoId = searchParams?.get('tokoId') || '';

  const [mitraList, setMitraList] = useState<Mitra[]>([]);
  const [allSaldoStok, setSaldoStokListState] = useState<SaldoStok[]>([]);
  const [kejadianList, setKejadianList] = useState<Kejadian[]>([]);
  const [varianList, setVarianList] = useState<VarianKemasan[]>([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [tokoId, setTokoId] = useState(preselectedTokoId);
  const [batchId, setBatchId] = useState('');
  const [qtyLaku, setQtyLaku] = useState('0');
  const [qtySisa, setQtySisa] = useState('0');
  const [statusSisa, setStatusSisa] = useState<'kembali_ke_gudang' | 'dibuang'>('kembali_ke_gudang');
  const [tanggalWib, setTanggalWib] = useState(getWibDate().format('YYYY-MM-DD'));
  const [catatan, setCatatan] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [m, s, k, v] = await Promise.all([
        getMitraList(),
        getSaldoStokList(),
        getKejadianList(),
        getVarianList(),
      ]);
      setMitraList(m.filter((item) => item.aktif));
      setSaldoStokListState(s);
      setKejadianList(k);
      setVarianList(v);

      if (preselectedTokoId) {
        setTokoId(preselectedTokoId);
      } else if (m.length > 0) {
        setTokoId(m[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [preselectedTokoId]);

  // Filter stok di toko yang dipilih
  const availableStokAtToko = allSaldoStok.filter(
    (s) => s.lokasiId === tokoId && s.jumlah > 0
  );

  useEffect(() => {
    if (availableStokAtToko.length > 0) {
      const firstBatch = availableStokAtToko[0];
      setBatchId(firstBatch.batchId);
      // Nilai awal: asumsikan semua masih sisa di rak sampai dihitung
      setQtyLaku('0');
      setQtySisa(String(firstBatch.jumlah));
    } else {
      setBatchId('');
      setQtyLaku('0');
      setQtySisa('0');
    }
  }, [tokoId, allSaldoStok]);

  const selectedStokItem = availableStokAtToko.find((s) => s.batchId === batchId);
  const stokTersediaDiToko = selectedStokItem ? selectedStokItem.jumlah : 0;

  // Temukan harga snapshot saat titip dari log kejadian, fallback ke harga katalog varian
  const findSnapshotPrice = (bId: string, tId: string): number => {
    const lastTitip = kejadianList.find(
      (k) =>
        k.jenis === 'titip' &&
        k.tokoId === tId &&
        k.baris.some((b) => b.batchId === bId)
    );
    if (lastTitip) {
      const baris = lastTitip.baris.find((b) => b.batchId === bId);
      if (baris && baris.hargaSnapshot > 0) return baris.hargaSnapshot;
    }
    // Fallback cerdas: cari harga katalog varian
    if (selectedStokItem?.varianId) {
      const varian = varianList.find((v) => v.id === selectedStokItem.varianId);
      if (varian && varian.hargaBawaan > 0) return varian.hargaBawaan;
    }
    return 15000;
  };

  const hargaSnapshot = selectedStokItem
    ? findSnapshotPrice(selectedStokItem.batchId, tokoId)
    : 15000;

  // Handler auto-hitung pintar: saat sisa diubah, laku otomatis terisi pas
  const handleSisaChange = (val: string) => {
    setQtySisa(val);
    const sisa = parseInt(val, 10);
    if (!isNaN(sisa)) {
      const laku = Math.max(0, stokTersediaDiToko - sisa);
      setQtyLaku(String(laku));
    }
  };

  // Handler auto-hitung pintar: saat laku diubah, sisa otomatis terisi pas
  const handleLakuChange = (val: string) => {
    setQtyLaku(val);
    const laku = parseInt(val, 10);
    if (!isNaN(laku)) {
      const sisa = Math.max(0, stokTersediaDiToko - laku);
      setQtySisa(String(sisa));
    }
  };

  // Presets cepat untuk mempermudah owner di lapangan
  const handlePresetAllSold = () => {
    setQtyLaku(String(stokTersediaDiToko));
    setQtySisa('0');
  };

  const handlePresetNoneSold = () => {
    setQtyLaku('0');
    setQtySisa(String(stokTersediaDiToko));
  };

  const numLaku = parseInt(qtyLaku, 10) || 0;
  const numSisa = parseInt(qtySisa, 10) || 0;
  const totalDiproses = numLaku + numSisa;
  const tagihanTerbentuk = numLaku * hargaSnapshot;
  const estimasiWaste = numSisa * hargaSnapshot;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const selectedToko = mitraList.find((m) => m.id === tokoId);
    if (!selectedToko) {
      setErrorMsg('Pilih toko mitra!');
      return;
    }

    if (!selectedStokItem) {
      setErrorMsg('Pilih batch produk di toko yang akan dihitung!');
      return;
    }

    if (totalDiproses <= 0) {
      setErrorMsg('Total jumlah laku dan sisa harus lebih dari 0!');
      return;
    }

    if (totalDiproses > stokTersediaDiToko) {
      setErrorMsg(
        `Total laku (${numLaku}) + sisa (${numSisa}) = ${totalDiproses} melebihi stok yang ada di toko (${stokTersediaDiToko} bungkus)!`
      );
      return;
    }

    setSubmitting(true);
    try {
      await executeHitungUlang({
        tokoId: selectedToko.id,
        namaToko: selectedToko.namaToko,
        batchId: selectedStokItem.batchId,
        varianId: selectedStokItem.varianId,
        namaItem: selectedStokItem.namaItemSnapshot,
        hargaSnapshot,
        qtyLaku: numLaku,
        qtySisa: numSisa,
        statusSisa,
        tanggalWib,
        catatan: catatan.trim() || '',
      });

      setSuccessMsg(
        `Hitung ulang selesai! Tagihan sebesar ${formatRupiah(
          tagihanTerbentuk
        )} telah dicatat untuk ${selectedToko.namaToko}.`
      );

      setTimeout(() => {
        router.push('/');
      }, 1500);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Gagal memproses hitung ulang.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="text-center py-12 text-gray-400">Memuat formulir hitung ulang...</div>;
  }

  return (
    <div className="max-w-xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs uppercase tracking-wider mb-1">
          <Calculator className="w-4 h-4" />
          <span>Rekonsiliasi Sesuai Laku</span>
        </div>
        <h1 className="text-2xl font-bold text-gray-900">Hitung Ulang & Sisa</h1>
        <p className="text-xs text-gray-500">
          Catat berapa bungkus yang laku terjual dan sisa barang di toko mitra. Tagihan hanya dibentuk dari barang laku.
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

      {/* Pilih Toko */}
      <Card className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
            Pilih Toko Mitra
          </label>
          <select
            value={tokoId}
            onChange={(e) => setTokoId(e.target.value)}
            className="w-full px-3.5 py-3 bg-white border border-gray-300 rounded-xl text-base font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-200"
          >
            {mitraList.map((m) => (
              <option key={m.id} value={m.id}>
                {m.namaToko} {m.alamat ? `(${m.alamat})` : ''}
              </option>
            ))}
          </select>
        </div>

        {availableStokAtToko.length === 0 ? (
          <div className="p-4 bg-gray-50 rounded-xl text-center text-xs text-gray-500">
            Tidak ada stok snack yang sedang dititipkan di toko ini.
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                Pilih Batch di Toko
              </label>
              <span className="text-xs text-gray-500">
                Tersedia: <span className="font-bold text-emerald-700">{stokTersediaDiToko} bungkus</span>
              </span>
            </div>
            <select
              value={batchId}
              onChange={(e) => {
                const bId = e.target.value;
                setBatchId(bId);
                const s = availableStokAtToko.find((item) => item.batchId === bId);
                if (s) {
                  setQtyLaku('0');
                  setQtySisa(String(s.jumlah));
                }
              }}
              className="w-full px-3.5 py-3 bg-white border border-gray-300 rounded-xl text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-200"
            >
              {availableStokAtToko.map((s) => (
                <option key={s.batchId} value={s.batchId}>
                  {s.namaItemSnapshot} ({s.batchId}) - Sisa di toko: {s.jumlah} bks
                </option>
              ))}
            </select>
          </div>
        )}
      </Card>

      {availableStokAtToko.length > 0 && selectedStokItem && (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Quick Preset Buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePresetAllSold}
              className="flex-1 py-2 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xl text-xs font-semibold border border-emerald-200 transition-colors flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>Semua Laku Terjual</span>
            </button>
            <button
              type="button"
              onClick={handlePresetNoneSold}
              className="flex-1 py-2 px-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-semibold border border-gray-200 transition-colors"
            >
              <span>Belum Ada Laku (Semua Sisa)</span>
            </button>
          </div>

          {/* Input Laku & Sisa Cerdas */}
          <Card className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Jumlah Laku (Bks)"
                type="number"
                required
                min={0}
                max={stokTersediaDiToko}
                value={qtyLaku}
                onChange={(e) => handleLakuChange(e.target.value)}
                className="text-lg font-bold text-emerald-700"
                helper="Dihitung sebagai tagihan"
              />

              <Input
                label="Sisa Fisik di Rak (Bks)"
                type="number"
                required
                min={0}
                max={stokTersediaDiToko}
                value={qtySisa}
                onChange={(e) => handleSisaChange(e.target.value)}
                className="text-lg font-bold text-gray-700"
                helper="Tidak pernah ditagihkan"
              />
            </div>

            {/* Opsi Sisa Barang */}
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Aksi Terhadap Barang Sisa ({numSisa} bungkus)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setStatusSisa('kembali_ke_gudang')}
                  className={`p-3 rounded-xl border flex items-center gap-2 transition-all ${
                    statusSisa === 'kembali_ke_gudang'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-900 font-semibold ring-2 ring-emerald-200'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <RotateCcw className="w-4 h-4 text-emerald-700 shrink-0" />
                  <div className="text-left">
                    <p className="text-xs font-bold">Kembali ke Gudang</p>
                    <p className="text-[10px] text-gray-500">Masuk kembali stok gudang</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setStatusSisa('dibuang')}
                  className={`p-3 rounded-xl border flex items-center gap-2 transition-all ${
                    statusSisa === 'dibuang'
                      ? 'border-rose-600 bg-rose-50 text-rose-900 font-semibold ring-2 ring-rose-200'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <Trash2 className="w-4 h-4 text-rose-600 shrink-0" />
                  <div className="text-left">
                    <p className="text-xs font-bold">Dibuang / Rusak</p>
                    <p className="text-[10px] text-gray-500">Masuk kerugian (waste)</p>
                  </div>
                </button>
              </div>
            </div>

            {/* Waste Warning jika dibuang */}
            {statusSisa === 'dibuang' && numSisa > 0 && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 flex items-start gap-2 animate-in fade-in">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Estimasi Kerugian Barang Terbuang:</span>{' '}
                  <span className="font-extrabold text-rose-700">{formatRupiah(estimasiWaste)}</span>
                  <p className="text-[11px] text-rose-700 mt-0.5">
                    Nilai ini akan tampil pada Laporan Kerugian (Waste Tracking), dan sama sekali TIDAK ditagihkan ke toko mitra.
                  </p>
                </div>
              </div>
            )}

            <Input
              label="Tanggal Hitung"
              type="date"
              required
              value={tanggalWib}
              onChange={(e) => setTanggalWib(e.target.value)}
            />
          </Card>

          {/* Kalkulasi Hak Tagih Terbentuk */}
          <Card className="bg-emerald-50/60 border-emerald-200 space-y-2">
            <div className="flex items-center justify-between text-xs text-emerald-900">
              <span>Perhitungan:</span>
              <span>{numLaku} laku × {formatRupiah(hargaSnapshot)}</span>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-emerald-200">
              <span className="text-xs font-bold text-emerald-950">
                Hak Tagih Terbentuk Baru:
              </span>
              <span className="text-lg font-extrabold text-emerald-800">
                {formatRupiah(tagihanTerbentuk)}
              </span>
            </div>
            <p className="text-[11px] text-emerald-700 italic">
              *Barang sisa ({numSisa} bks) tidak pernah ditagihkan ke toko sesuai PRD Bagian 5.3.
            </p>
          </Card>

          <Input
            label="Catatan Lapangan (Opsional)"
            placeholder="Contoh: Sisa 2 bungkus kadaluarsa, 4 bungkus ditarik kembali"
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
          />

          <Button
            type="submit"
            size="lg"
            loading={submitting}
            className="w-full text-base font-bold py-4 shadow-md flex items-center justify-center gap-2"
          >
            <span>Simpan Hasil Hitung Ulang</span>
            <ArrowRight className="w-5 h-5" />
          </Button>
        </form>
      )}
    </div>
  );
}

export default function HitungUlangPage() {
  return (
    <Suspense fallback={<div className="text-center py-12 text-gray-400">Memuat formulir hitung ulang...</div>}>
      <HitungUlangForm />
    </Suspense>
  );
}
