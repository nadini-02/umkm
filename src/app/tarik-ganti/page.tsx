'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  getMitraList,
  getSaldoStokList,
  getVarianList,
} from '@/lib/services/storageService';
import { executeTarikGanti } from '@/lib/services/transactionEngine';
import { Mitra, SaldoStok, VarianKemasan } from '@/types';
import {
  getWibDate,
  formatDateIndo,
  getDaysUntilExpiry,
  getExpiryStatus,
} from '@/lib/utils/date';
import { formatRupiah } from '@/lib/utils/currency';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  RefreshCw,
  RotateCcw,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Store,
  Clock,
  ShieldAlert,
  ShieldCheck,
  PackageCheck,
  Sparkles,
} from 'lucide-react';

function TarikGantiForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedTokoId = searchParams?.get('tokoId') || '';

  const [mitraList, setMitraList] = useState<Mitra[]>([]);
  const [allSaldoStok, setAllSaldoStok] = useState<SaldoStok[]>([]);
  const [varianList, setVarianList] = useState<VarianKemasan[]>([]);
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

  const pickDefaultBatchLama = (stoks: SaldoStok[], targetTokoId: string) => {
    const tokoStoks = stoks.filter((s) => s.lokasiId === targetTokoId && s.jumlah > 0);
    if (tokoStoks.length > 0) {
      const expiredFirst = [...tokoStoks].sort(
        (a, b) => getDaysUntilExpiry(a.tglKadaluarsa) - getDaysUntilExpiry(b.tglKadaluarsa)
      );
      const defaultQty = Math.min(expiredFirst[0].jumlah, 5);
      setBatchLamaId(expiredFirst[0].batchId);
      setQtyTarik(String(defaultQty));
      setQtyGanti(String(defaultQty));
    } else {
      setBatchLamaId('');
      setQtyTarik('0');
      setQtyGanti('0');
    }
  };

  const applyFetchedData = (
    activeMitra: Mitra[],
    s: SaldoStok[],
    v: VarianKemasan[],
    initialTokoId: string
  ) => {
    setMitraList(activeMitra);
    setAllSaldoStok(s);
    setVarianList(v);
    if (initialTokoId) {
      setTokoId(initialTokoId);
      pickDefaultBatchLama(s, initialTokoId);
    } else {
      pickDefaultBatchLama(s, '');
    }
    const gudangStoks = s.filter((item) => item.lokasiId === 'gudang' && item.jumlah > 0);
    setBatchBaruId(gudangStoks.length > 0 ? gudangStoks[0].batchId : '');
  };

  const fetchTarikGantiData = async () => {
    const [m, s, v] = await Promise.all([
      getMitraList(),
      getSaldoStokList(),
      getVarianList(),
    ]);
    const activeMitra = m.filter((item) => item.aktif);
    const initialTokoId = preselectedTokoId || (activeMitra.length > 0 ? activeMitra[0].id : '');
    return { activeMitra, s, v, initialTokoId };
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const { activeMitra, s, v, initialTokoId } = await fetchTarikGantiData();
      applyFetchedData(activeMitra, s, v, initialTokoId);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { activeMitra, s, v, initialTokoId } = await fetchTarikGantiData();
        if (!active) return;
        applyFetchedData(activeMitra, s, v, initialTokoId);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedTokoId]);

  const handleTokoChange = (newTokoId: string) => {
    setTokoId(newTokoId);
    pickDefaultBatchLama(allSaldoStok, newTokoId);
  };

  // Stok di toko terpilih (untuk ditarik)
  const stokDiToko = allSaldoStok.filter((s) => s.lokasiId === tokoId && s.jumlah > 0);
  // Stok di gudang (untuk barang pengganti)
  const stokDiGudang = allSaldoStok.filter((s) => s.lokasiId === 'gudang' && s.jumlah > 0);

  const selectedToko = mitraList.find((m) => m.id === tokoId);
  const selectedItemLama = stokDiToko.find((s) => s.batchId === batchLamaId);
  const selectedItemBaru = stokDiGudang.find((s) => s.batchId === batchBaruId);

  const numTarik = parseInt(qtyTarik, 10) || 0;
  const numGanti = parseInt(qtyGanti, 10) || 0;

  // Analisis kadaluarsa barang lama
  const expiryDiff = selectedItemLama ? getDaysUntilExpiry(selectedItemLama.tglKadaluarsa) : 0;
  const expiryStatus = selectedItemLama ? getExpiryStatus(selectedItemLama.tglKadaluarsa) : 'safe';

  // Lookup harga bawaan varian untuk estimasi kerugian waste
  const matchedVarian = varianList.find((v) => v.id === selectedItemLama?.varianId);
  const hppPerUnit = matchedVarian?.hargaBawaan || 0;
  const estimasiWaste = numTarik * hppPerUnit;

  // Cek ketersediaan stok pengganti di gudang
  const stokGudangTersedia = selectedItemBaru?.jumlah || 0;
  const sisaGudangSetelahnya = stokGudangTersedia - numGanti;
  const isStokGudangKurang = numGanti > stokGudangTersedia;
  const isStokTokoKurang = selectedItemLama ? numTarik > selectedItemLama.jumlah : false;

  // Handle Input Perubahan Jumlah Tarik (Auto 1:1 Sync)
  const handleQtyTarikChange = (val: string) => {
    setQtyTarik(val);
    setQtyGanti(val); // default auto-sync 1:1
  };

  // Preset: Tarik Semua Stok Batch Ini di Toko
  const handleTarikSemua = () => {
    if (!selectedItemLama) return;
    const maxQty = selectedItemLama.jumlah;
    setQtyTarik(String(maxQty));
    setQtyGanti(String(maxQty));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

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
      setErrorMsg('Jumlah tarik dan ganti harus lebih besar dari 0!');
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
      const hargaLama = hppPerUnit || 0;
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
        hargaSnapshotLama: hargaLama,
        tanggalWib,
        catatan: catatan.trim() || '',
      });

      setSuccessMsg(
        `Berhasil menukar ${numTarik} bks barang lama dengan ${numGanti} bks batch baru di ${selectedToko.namaToko}!`
      );

      // Refresh data stok lokal
      await loadData();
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
    return (
      <div className="flex flex-col items-center justify-center py-16 space-y-3">
        <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin" />
        <p className="text-sm text-gray-500 font-medium">Memuat data stok toko & gudang...</p>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs uppercase tracking-wider mb-1">
          <RefreshCw className="w-4 h-4" />
          <span>Penggantian Barang Toko</span>
        </div>
        <h1 className="text-2xl font-bold text-gray-900">Tarik & Ganti Barang</h1>
        <p className="text-xs text-gray-500 mt-1 leading-relaxed">
          Tarik produk kadaluarsa dari toko dan berikan batch pengganti dari gudang. Transaksi cuma-cuma tanpa membebani saldo tagihan mitra (PRD 5.2).
        </p>
      </div>

      {successMsg && (
        <div className="p-4 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-2xl text-sm space-y-3 shadow-xs">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-emerald-900">{successMsg}</p>
              <p className="text-xs text-emerald-700 mt-0.5">
                Stok toko dan gudang telah disinkronkan secara atomik.
              </p>
            </div>
          </div>
          <div className="flex gap-2 pt-1 border-t border-emerald-200/60">
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push('/')}
              className="text-xs bg-white text-emerald-800 hover:bg-emerald-100"
            >
              Ke Dashboard
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSuccessMsg(null);
                setCatatan('');
              }}
              className="text-xs bg-white text-emerald-800 hover:bg-emerald-100"
            >
              Tukar Barang Lain
            </Button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-red-50 text-red-800 border border-red-200 rounded-2xl text-sm flex items-center gap-2.5">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
          <span className="font-medium">{errorMsg}</span>
        </div>
      )}

      {/* Pilih Toko Mitra */}
      <Card className="space-y-3 border-gray-200 shadow-xs">
        <div className="flex items-center justify-between">
          <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
            Pilih Toko Mitra
          </label>
          {selectedToko && (
            <span
              className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                selectedToko.modelBayarBawaan === 'bayar_di_awal'
                  ? 'bg-blue-100 text-blue-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {selectedToko.modelBayarBawaan === 'bayar_di_awal'
                ? 'Bayar di Awal'
                : 'Sesuai Laku (Konsinyasi)'}
            </span>
          )}
        </div>
        <div className="relative">
          <Store className="w-5 h-5 text-gray-400 absolute left-3.5 top-3.5" />
          <select
            value={tokoId}
            onChange={(e) => handleTokoChange(e.target.value)}
            className="w-full pl-11 pr-4 py-3 bg-white border border-gray-300 rounded-xl text-base font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            {mitraList.map((m) => (
              <option key={m.id} value={m.id}>
                {m.namaToko} {m.alamat ? `- ${m.alamat}` : ''}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {stokDiToko.length === 0 ? (
        <Card className="text-center py-10 px-4 space-y-3 border-dashed border-2 border-gray-200">
          <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mx-auto text-gray-400">
            <Store className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-gray-800">Tidak Ada Stok di Toko Ini</h3>
            <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1">
              Toko {selectedToko?.namaToko || 'terpilih'} saat ini belum memiliki saldo stok barang yang bisa ditarik.
            </p>
          </div>
          <Link
            href={`/titip?tokoId=${tokoId}`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200"
          >
            <span>Titipkan Barang Baru</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </Card>
      ) : stokDiGudang.length === 0 ? (
        <Card className="text-center py-10 px-4 space-y-3 border-dashed border-2 border-amber-200 bg-amber-50/30">
          <div className="w-12 h-12 rounded-full bg-amber-100 flex items-center justify-center mx-auto text-amber-700">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-amber-900">Stok Gudang Kosong</h3>
            <p className="text-xs text-amber-700 max-w-sm mx-auto mt-1">
              Tidak ada stok barang baru di gudang untuk diberikan sebagai pengganti. Silakan input batch produksi terlebih dahulu.
            </p>
          </div>
          <Link
            href="/batch"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800 bg-white px-3 py-1.5 rounded-lg border border-emerald-300 shadow-xs"
          >
            <span>Input Batch Produksi</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </Card>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* 1. BARANG LAMA DITARIK DARI TOKO */}
          <Card className="space-y-4 border-rose-200 bg-gradient-to-b from-rose-50/40 to-white shadow-xs">
            <div className="flex items-center justify-between border-b border-rose-100 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-rose-600 text-white text-[11px] font-black flex items-center justify-center">
                  1
                </span>
                <h3 className="text-xs font-bold text-rose-950 uppercase tracking-wider">
                  Barang Lama yang Ditarik
                </h3>
              </div>
              {selectedItemLama && (
                <button
                  type="button"
                  onClick={handleTarikSemua}
                  className="text-[11px] font-bold text-rose-700 hover:text-rose-800 bg-rose-100/70 hover:bg-rose-100 px-2.5 py-1 rounded-md transition-colors flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Tarik Semua ({selectedItemLama.jumlah} bks)</span>
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Pilih Batch Barang di Toko
              </label>
              <select
                value={batchLamaId}
                onChange={(e) => setBatchLamaId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl text-sm font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-rose-400"
              >
                {stokDiToko.map((s) => {
                  const diff = getDaysUntilExpiry(s.tglKadaluarsa);
                  const isExp = diff < 0;
                  const isSoon = diff >= 0 && diff <= 14;
                  return (
                    <option key={s.batchId} value={s.batchId}>
                      {isExp ? '⚠️ [KADALUARSA] ' : isSoon ? '⏳ [SEGERA EXP] ' : ''}
                      {s.namaItemSnapshot} ({s.batchId}) - Exp: {formatDateIndo(s.tglKadaluarsa)} - Ada: {s.jumlah} bks
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Status Masa Simpan & Detail Batch Lama */}
            {selectedItemLama && (
              <div className="p-3 bg-white/80 border border-rose-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-500 font-medium">Status Masa Simpan:</span>
                  {expiryStatus === 'expired' ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-300">
                      <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                      <span>Kadaluarsa ({Math.abs(expiryDiff)} hari lalu)</span>
                    </span>
                  ) : expiryStatus === 'near_expiry' ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                      <span>Segera Kadaluarsa ({expiryDiff === 0 ? 'Hari ini' : `${expiryDiff} hari lagi`})</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Masih Layak ({expiryDiff} hari lagi)</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs pt-1 border-t border-gray-100">
                  <span className="text-gray-500">Stok Tersedia di Toko:</span>
                  <span className="font-bold text-gray-900">{selectedItemLama.jumlah} bungkus</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Jumlah Ditarik (Bks)"
                type="number"
                required
                min={1}
                max={selectedItemLama ? selectedItemLama.jumlah : 1}
                value={qtyTarik}
                onChange={(e) => handleQtyTarikChange(e.target.value)}
                helper="Otomatis menyinkronkan jumlah pengganti 1:1"
                className="text-base font-bold text-rose-700"
              />

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                  Kondisi Barang Lama
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setStatusSisa('dibuang')}
                    className={`p-2.5 rounded-xl border text-xs font-bold text-center flex flex-col items-center justify-center gap-1 transition-all ${
                      statusSisa === 'dibuang'
                        ? 'border-rose-600 bg-rose-600 text-white shadow-xs'
                        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Dibuang / Rusak</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusSisa('kembali_ke_gudang')}
                    className={`p-2.5 rounded-xl border text-xs font-bold text-center flex flex-col items-center justify-center gap-1 transition-all ${
                      statusSisa === 'kembali_ke_gudang'
                        ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Ke Gudang</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Simulasi Kerugian Waste (Jika dibuang) */}
            {statusSisa === 'dibuang' && numTarik > 0 && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl space-y-1.5">
                <div className="flex items-center justify-between text-xs text-rose-900 font-bold">
                  <div className="flex items-center gap-1.5">
                    <Trash2 className="w-4 h-4 text-rose-600" />
                    <span>Estimasi Kerugian Waste (Barang Terbuang):</span>
                  </div>
                  <span className="text-sm font-black text-rose-700">
                    {formatRupiah(estimasiWaste)}
                  </span>
                </div>
                <p className="text-[11px] text-rose-700 leading-relaxed">
                  {numTarik} bks × {formatRupiah(hppPerUnit)} (estimasi HPP/modal). Transaksi ini akan dicatat sebagai beban barang rusak tanpa mengubah tagihan toko.
                </p>
              </div>
            )}
          </Card>

          {/* 2. BARANG BARU PENGGANTI DARI GUDANG */}
          <Card className="space-y-4 border-emerald-200 bg-gradient-to-b from-emerald-50/40 to-white shadow-xs">
            <div className="flex items-center justify-between border-b border-emerald-100 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-black flex items-center justify-center">
                  2
                </span>
                <h3 className="text-xs font-bold text-emerald-950 uppercase tracking-wider">
                  Barang Baru Pengganti dari Gudang
                </h3>
              </div>
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100/70 px-2.5 py-0.5 rounded-full">
                Gratis / Cuma-cuma
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Pilih Batch Baru di Gudang
              </label>
              <select
                value={batchBaruId}
                onChange={(e) => setBatchBaruId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl text-sm font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              >
                {stokDiGudang.map((s) => (
                  <option key={s.batchId} value={s.batchId}>
                    {s.namaItemSnapshot} ({s.batchId}) - Exp: {formatDateIndo(s.tglKadaluarsa)} - Ada: {s.jumlah} bks
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Input
                label="Jumlah Pengganti Dikirim (Bks)"
                type="number"
                required
                min={1}
                max={stokGudangTersedia}
                value={qtyGanti}
                onChange={(e) => setQtyGanti(e.target.value)}
                className="text-base font-bold text-emerald-700"
              />

              {/* Status Sisa Stok Gudang */}
              <div className="flex items-center justify-between text-xs px-1">
                <span className="text-gray-500">Tersedia di Gudang:</span>
                <span className="font-bold text-gray-900">{stokGudangTersedia} bks</span>
              </div>

              {isStokGudangKurang ? (
                <div className="p-2.5 bg-red-100 text-red-800 rounded-xl text-xs font-semibold flex items-center gap-2 border border-red-200">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>
                    Stok gudang kurang {numGanti - stokGudangTersedia} bks! Maksimal pengganti: {stokGudangTersedia} bks.
                  </span>
                </div>
              ) : (
                <div className="p-2 bg-emerald-50 text-emerald-800 rounded-xl text-xs flex items-center justify-between border border-emerald-200">
                  <span className="text-emerald-700">Sisa stok di gudang setelah penukaran:</span>
                  <span className="font-bold text-emerald-900">{sisaGudangSetelahnya} bks</span>
                </div>
              )}
            </div>
          </Card>

          {/* TANGGAL & CATATAN */}
          <Card className="space-y-3.5 border-gray-200 shadow-xs">
            <Input
              label="Tanggal Penukaran"
              type="date"
              required
              value={tanggalWib}
              onChange={(e) => setTanggalWib(e.target.value)}
            />

            <Input
              label="Catatan (Opsional)"
              placeholder="Contoh: Penggantian 5 bks Keripik Balado kadaluarsa"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
            />
          </Card>

          {/* ATURAN FINANSIAL PRD 5.2 */}
          <div className="p-3.5 bg-gray-50 border border-gray-200 rounded-2xl space-y-1.5 text-xs text-gray-600">
            <div className="flex items-center gap-1.5 font-bold text-gray-800">
              <PackageCheck className="w-4 h-4 text-emerald-600" />
              <span>Transparansi Finansial Penukaran:</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center pt-1 font-semibold">
              <div className="bg-white p-2 rounded-lg border border-gray-100">
                <span className="block text-[10px] text-gray-400">Tagihan Baru</span>
                <span className="text-gray-900">Rp 0</span>
              </div>
              <div className="bg-white p-2 rounded-lg border border-gray-100">
                <span className="block text-[10px] text-gray-400">Kas Diterima</span>
                <span className="text-gray-900">Rp 0</span>
              </div>
              <div className="bg-white p-2 rounded-lg border border-gray-100">
                <span className="block text-[10px] text-gray-400">Piutang Toko</span>
                <span className="text-emerald-700">Tetap</span>
              </div>
            </div>
          </div>

          <Button
            type="submit"
            size="lg"
            loading={submitting}
            disabled={submitting || isStokGudangKurang || isStokTokoKurang || numTarik <= 0 || numGanti <= 0}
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
    <Suspense
      fallback={
        <div className="flex flex-col items-center justify-center py-16 space-y-3">
          <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin" />
          <p className="text-sm text-gray-500 font-medium">Memuat formulir tarik ganti...</p>
        </div>
      }
    >
      <TarikGantiForm />
    </Suspense>
  );
}
