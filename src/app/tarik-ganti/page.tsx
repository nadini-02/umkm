'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  getMitraList,
  getSaldoStokList,
} from '@/lib/services/storageService';
import { executeTarikGanti } from '@/lib/services/transactionEngine';
import { Mitra, SaldoStok } from '@/types';
import { getWibDate, formatDateIndo } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { RefreshCw, RotateCcw, Trash2, AlertTriangle, CheckCircle2, ArrowRight } from 'lucide-react';

function TarikGantiForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedTokoId = searchParams?.get('tokoId') || '';

  const [mitraList, setMitraList] = useState<Mitra[]>([]);
  const [allSaldoStok, setAllSaldoStok] = useState<SaldoStok[]>([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [tokoId, setTokoId] = useState(preselectedTokoId);
  const [batchLamaId, setBatchLamaId] = useState('');
  const [qtyTarik, setQtyTarik] = useState('5');
  const [statusSisa, setStatusSisa] = useState<'kembali_ke_gudang' | 'dibuang'>('dibuang');

  const [batchBaruId, setBatchBaruId] = useState('');
  const [qtyGanti, setQtyGanti] = useState('5');
  const [tanggalWib, setTanggalWib] = useState(getWibDate().format('YYYY-MM-DD'));
  const [catatan, setCatatan] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [m, s] = await Promise.all([getMitraList(), getSaldoStokList()]);
      setMitraList(m.filter((item) => item.aktif));
      setAllSaldoStok(s);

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

  // Stok di toko terpilih (untuk ditarik)
  const stokDiToko = allSaldoStok.filter((s) => s.lokasiId === tokoId && s.jumlah > 0);
  // Stok di gudang (untuk barang pengganti)
  const stokDiGudang = allSaldoStok.filter((s) => s.lokasiId === 'gudang' && s.jumlah > 0);

  useEffect(() => {
    if (stokDiToko.length > 0) {
      setBatchLamaId(stokDiToko[0].batchId);
    } else {
      setBatchLamaId('');
    }
  }, [tokoId, allSaldoStok]);

  useEffect(() => {
    if (stokDiGudang.length > 0) {
      setBatchBaruId(stokDiGudang[0].batchId);
    } else {
      setBatchBaruId('');
    }
  }, [allSaldoStok]);

  const selectedItemLama = stokDiToko.find((s) => s.batchId === batchLamaId);
  const selectedItemBaru = stokDiGudang.find((s) => s.batchId === batchBaruId);

  const numTarik = parseInt(qtyTarik, 10) || 0;
  const numGanti = parseInt(qtyGanti, 10) || 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const selectedToko = mitraList.find((m) => m.id === tokoId);
    if (!selectedToko) {
      setErrorMsg('Pilih toko mitra!');
      return;
    }

    if (!selectedItemLama) {
      setErrorMsg('Pilih barang lama di toko yang akan ditarik!');
      return;
    }

    if (!selectedItemBaru) {
      setErrorMsg('Pilih barang baru di gudang sebagai pengganti!');
      return;
    }

    if (numTarik <= 0 || numGanti <= 0) {
      setErrorMsg('Jumlah tarik dan ganti harus lebih dari 0!');
      return;
    }

    if (numTarik > selectedItemLama.jumlah) {
      setErrorMsg(
        `Stok lama di toko hanya ada ${selectedItemLama.jumlah} bungkus (diminta tarik: ${numTarik})!`
      );
      return;
    }

    if (numGanti > selectedItemBaru.jumlah) {
      setErrorMsg(
        `Stok pengganti di gudang hanya ada ${selectedItemBaru.jumlah} bungkus (diminta ganti: ${numGanti})!`
      );
      return;
    }

    setSubmitting(true);
    try {
      await executeTarikGanti({
        tokoId: selectedToko.id,
        namaToko: selectedToko.namaToko,
        batchLamaId: selectedItemLama.batchId,
        namaItemLama: selectedItemLama.namaItemSnapshot,
        qtyTarik: numTarik,
        statusSisa,
        batchBaruId: selectedItemBaru.batchId,
        namaItemBaru: selectedItemBaru.namaItemSnapshot,
        tglKadaluarsaBaru: selectedItemBaru.tglKadaluarsa,
        varianBaruId: selectedItemBaru.varianId,
        qtyGanti: numGanti,
        tanggalWib,
        catatan: catatan.trim() || undefined,
      });

      setSuccessMsg(
        `Berhasil menukar ${numTarik} bks barang lama dengan ${numGanti} bks barang baru di ${selectedToko.namaToko}!`
      );

      setTimeout(() => {
        router.push('/');
      }, 1500);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Gagal memproses penukaran barang.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="text-center py-12 text-gray-400">Memuat formulir tarik ganti...</div>;
  }

  return (
    <div className="max-w-xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs uppercase tracking-wider mb-1">
          <RefreshCw className="w-4 h-4" />
          <span>Penggantian Barang Toko</span>
        </div>
        <h1 className="text-2xl font-bold text-gray-900">Tarik & Ganti Barang</h1>
        <p className="text-xs text-gray-500">
          Untuk toko model bayar di awal: tarik snack kadaluarsa dan gantikan dengan batch baru tanpa biaya tambahan.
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
      </Card>

      {stokDiToko.length === 0 ? (
        <Card className="text-center py-8 text-xs text-gray-500">
          Tidak ada stok barang di toko ini yang dapat ditarik.
        </Card>
      ) : stokDiGudang.length === 0 ? (
        <Card className="text-center py-8 text-xs text-gray-500">
          Stok di gudang kosong. Anda belum memiliki barang baru untuk diberikan sebagai pengganti.
        </Card>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* BARANG LAMA DITARIK */}
          <Card className="space-y-4 border-rose-200 bg-rose-50/20">
            <h3 className="text-xs font-bold text-rose-900 uppercase tracking-wider">
              1. Barang Lama yang Ditarik dari Toko
            </h3>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Pilih Batch Lama di Toko
              </label>
              <select
                value={batchLamaId}
                onChange={(e) => setBatchLamaId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-rose-200"
              >
                {stokDiToko.map((s) => (
                  <option key={s.batchId} value={s.batchId}>
                    {s.namaItemSnapshot} ({s.batchId}) - Ada: {s.jumlah} bks
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Jumlah Ditarik (Bks)"
                type="number"
                required
                min={1}
                max={selectedItemLama ? selectedItemLama.jumlah : 1}
                value={qtyTarik}
                onChange={(e) => {
                  setQtyTarik(e.target.value);
                  setQtyGanti(e.target.value); // default pengganti sama jumlahnya
                }}
                className="text-base font-bold text-rose-700"
              />

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                  Kondisi Barang Lama
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStatusSisa('dibuang')}
                    className={`p-2 rounded-xl border text-xs font-bold text-center transition-all ${
                      statusSisa === 'dibuang'
                        ? 'border-rose-600 bg-rose-100 text-rose-900'
                        : 'border-gray-200 bg-white text-gray-600'
                    }`}
                  >
                    Dibuang
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusSisa('kembali_ke_gudang')}
                    className={`p-2 rounded-xl border text-xs font-bold text-center transition-all ${
                      statusSisa === 'kembali_ke_gudang'
                        ? 'border-emerald-600 bg-emerald-100 text-emerald-900'
                        : 'border-gray-200 bg-white text-gray-600'
                    }`}
                  >
                    Gudang
                  </button>
                </div>
              </div>
            </div>
          </Card>

          {/* BARANG BARU PENGGANTI */}
          <Card className="space-y-4 border-emerald-200 bg-emerald-50/20">
            <h3 className="text-xs font-bold text-emerald-900 uppercase tracking-wider">
              2. Barang Baru Pengganti dari Gudang
            </h3>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Pilih Batch Baru di Gudang
              </label>
              <select
                value={batchBaruId}
                onChange={(e) => setBatchBaruId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-200"
              >
                {stokDiGudang.map((s) => (
                  <option key={s.batchId} value={s.batchId}>
                    {s.namaItemSnapshot} ({s.batchId}) - Tersedia di gudang: {s.jumlah} bks
                  </option>
                ))}
              </select>
            </div>

            <Input
              label="Jumlah Pengganti Dikirim (Bks)"
              type="number"
              required
              min={1}
              max={selectedItemBaru ? selectedItemBaru.jumlah : 1}
              value={qtyGanti}
              onChange={(e) => setQtyGanti(e.target.value)}
              className="text-base font-bold text-emerald-700"
            />
          </Card>

          <Input
            label="Tanggal Penukaran"
            type="date"
            required
            value={tanggalWib}
            onChange={(e) => setTanggalWib(e.target.value)}
          />

          <Input
            label="Catatan (Opsional)"
            placeholder="Contoh: Diganti karena expired 2 hari lalu"
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
          />

          <div className="p-3 bg-gray-100 rounded-xl text-xs text-gray-600">
            <span className="font-semibold">Aturan Finansial:</span> Penukaran ini tidak membentuk pendapatan maupun tagihan baru karena barang awal sudah dibayar/dicatat di awal.
          </div>

          <Button
            type="submit"
            size="lg"
            loading={submitting}
            className="w-full text-base font-bold py-4 shadow-md flex items-center justify-center gap-2"
          >
            <span>Simpan Penukaran Barang</span>
            <ArrowRight className="w-5 h-5" />
          </Button>
        </form>
      )}
    </div>
  );
}

export default function TarikGantiPage() {
  return (
    <Suspense fallback={<div className="text-center py-12 text-gray-400">Memuat formulir tarik ganti...</div>}>
      <TarikGantiForm />
    </Suspense>
  );
}
