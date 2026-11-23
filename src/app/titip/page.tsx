'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  getMitraList,
  getBatchList,
  getVarianList,
  getSaldoStokList,
} from '@/lib/services/storageService';
import { executeTitip, TitipItemParam } from '@/lib/services/transactionEngine';
import { Mitra, BatchProduksi, VarianKemasan, SaldoStok, PaymentModel } from '@/types';
import { formatRupiah, parseRupiah } from '@/lib/utils/currency';
import { getWibDate, formatDateIndo, getDaysUntilExpiry, getExpiryStatus } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import {
  PackagePlus,
  Store,
  Layers,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  ClipboardList,
  Search,
  Calculator,
  RefreshCw,
  Calendar,
  ExternalLink,
  Plus,
  Trash2,
} from 'lucide-react';

interface FormBatchRow {
  id: string;
  batchId: string;
  qty: string;
  hargaSatuan: string;
}

function TitipContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedTokoId = searchParams?.get('tokoId') || '';

  // Tab State: 'form' (Form Penitipan Baru) | 'rekap' (Rekapan Barang Titip)
  const [activeTab, setActiveTab] = useState<'form' | 'rekap'>('form');

  const [mitraList, setMitraList] = useState<Mitra[]>([]);
  const [batchList, setBatchList] = useState<BatchProduksi[]>([]);
  const [varianList, setVarianList] = useState<VarianKemasan[]>([]);
  const [stokGudangList, setStokGudangList] = useState<SaldoStok[]>([]);
  const [allStokTokoList, setAllStokTokoList] = useState<SaldoStok[]>([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [tokoId, setTokoId] = useState(preselectedTokoId);
  const [modelBayar, setModelBayar] = useState<PaymentModel>('sesuai_laku');
  const [batchRows, setBatchRows] = useState<FormBatchRow[]>([]);
  const [bayarLangsung, setBayarLangsung] = useState('0');
  const [tanggalWib, setTanggalWib] = useState(getWibDate().format('YYYY-MM-DD'));
  const [catatan, setCatatan] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastSubmittedTokoName, setLastSubmittedTokoName] = useState<string>('');

  // Rekap State: Pencarian teks, filter dropdown toko mitra, & toggle tampilkan semua toko
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMitraFilter, setSelectedMitraFilter] = useState<string>('all');
  const [showAllStores, setShowAllStores] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [m, b, v, sGudang, sAll] = await Promise.all([
        getMitraList(),
        getBatchList(),
        getVarianList(),
        getSaldoStokList('gudang'),
        getSaldoStokList(),
      ]);
      const activeMitra = m.filter((item) => item.aktif);
      setMitraList(activeMitra);
      setBatchList(b);
      setVarianList(v);

      // Hanya batch yang memiliki stok gudang > 0
      const availableInGudang = sGudang.filter((item) => item.jumlah > 0);
      setStokGudangList(availableInGudang);

      // Seluruh stok yang berada di toko mitra (lokasiId !== 'gudang' dan jumlah > 0)
      const tokoStocks = sAll.filter((item) => item.lokasiId !== 'gudang' && item.jumlah > 0);
      setAllStokTokoList(tokoStocks);

      // Preselect toko jika ada
      if (preselectedTokoId) {
        const selectedToko = activeMitra.find((item) => item.id === preselectedTokoId);
        if (selectedToko) {
          setTokoId(selectedToko.id);
          setModelBayar(selectedToko.modelBayarBawaan);
        }
      } else if (activeMitra.length > 0 && !tokoId) {
        setTokoId(activeMitra[0].id);
        setModelBayar(activeMitra[0].modelBayarBawaan);
      }

      // Inisialisasi baris batch pertama jika belum ada
      if (availableInGudang.length > 0) {
        setBatchRows((prev) => {
          if (prev.length > 0) return prev;
          const firstBatch = availableInGudang[0];
          const varian = v.find((varItem) => varItem.id === firstBatch.varianId);
          return [
            {
              id: `row-${Date.now()}-1`,
              batchId: firstBatch.batchId,
              qty: '10',
              hargaSatuan: varian ? String(varian.hargaBawaan) : '15000',
            },
          ];
        });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [preselectedTokoId]);

  // Saat toko berubah di form, ubah model bayar bawaan
  const handleTokoChange = (newTokoId: string) => {
    setTokoId(newTokoId);
    const selectedToko = mitraList.find((m) => m.id === newTokoId);
    if (selectedToko) {
      setModelBayar(selectedToko.modelBayarBawaan);
    }
  };

  // Handler kelola baris multi-batch
  const handleAddRow = () => {
    const availableUnselected = stokGudangList.filter(
      (s) => !batchRows.some((r) => r.batchId === s.batchId)
    );
    if (availableUnselected.length === 0) return;
    const nextBatch = availableUnselected[0];
    const varian = varianList.find((v) => v.id === nextBatch.varianId);
    setBatchRows((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        batchId: nextBatch.batchId,
        qty: '10',
        hargaSatuan: varian ? String(varian.hargaBawaan) : '15000',
      },
    ]);
  };

  const handleRemoveRow = (rowId: string) => {
    if (batchRows.length <= 1) return;
    setBatchRows((prev) => prev.filter((r) => r.id !== rowId));
  };

  const handleRowBatchChange = (rowId: string, newBatchId: string) => {
    setBatchRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        const stokItem = stokGudangList.find((s) => s.batchId === newBatchId);
        let newHarga = r.hargaSatuan;
        if (stokItem) {
          const varian = varianList.find((v) => v.id === stokItem.varianId);
          if (varian) {
            newHarga = String(varian.hargaBawaan);
          }
        }
        return { ...r, batchId: newBatchId, hargaSatuan: newHarga };
      })
    );
  };

  const handleRowQtyChange = (rowId: string, newQty: string) => {
    setBatchRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, qty: newQty } : r))
    );
  };

  const handleRowHargaChange = (rowId: string, newHarga: string) => {
    setBatchRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, hargaSatuan: newHarga } : r))
    );
  };

  // Kalkulasi agregat multi-batch
  const totalBungkusTitip = batchRows.reduce(
    (acc, r) => acc + (parseInt(r.qty, 10) || 0),
    0
  );
  const totalNilaiTitip = batchRows.reduce((acc, r) => {
    const q = parseInt(r.qty, 10) || 0;
    const h = parseRupiah(r.hargaSatuan) || 0;
    return acc + q * h;
  }, 0);
  const numBayarLangsung = parseRupiah(bayarLangsung) || 0;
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

    if (batchRows.length === 0) {
      setErrorMsg('Tambahkan minimal 1 batch snack untuk dititipkan!');
      return;
    }

    // Validasi kelengkapan dan kecukupan stok setiap baris
    for (let i = 0; i < batchRows.length; i++) {
      const row = batchRows[i];
      const stokItem = stokGudangList.find((s) => s.batchId === row.batchId);
      if (!stokItem) {
        setErrorMsg(`Baris ke-${i + 1}: Batch tidak ditemukan di stok gudang!`);
        return;
      }
      const q = parseInt(row.qty, 10) || 0;
      if (q <= 0) {
        setErrorMsg(
          `Baris ke-${i + 1} (${stokItem.namaItemSnapshot}): Jumlah dititip harus lebih besar dari 0!`
        );
        return;
      }
      if (q > stokItem.jumlah) {
        setErrorMsg(
          `Baris ke-${i + 1} (${stokItem.namaItemSnapshot}): Stok gudang tidak cukup! Tersedia: ${stokItem.jumlah} bks, diminta: ${q} bks.`
        );
        return;
      }
    }

    const itemsToTitip: TitipItemParam[] = batchRows.map((row) => {
      const stokItem = stokGudangList.find((s) => s.batchId === row.batchId)!;
      return {
        batchId: stokItem.batchId,
        varianId: stokItem.varianId,
        namaItem: stokItem.namaItemSnapshot,
        tglKadaluarsa: stokItem.tglKadaluarsa,
        qty: parseInt(row.qty, 10) || 0,
        hargaSnapshot: parseRupiah(row.hargaSatuan) || 0,
      };
    });

    setSubmitting(true);
    try {
      await executeTitip({
        tokoId: selectedToko.id,
        namaToko: selectedToko.namaToko,
        items: itemsToTitip,
        modelBayar,
        bayarLangsung: modelBayar === 'bayar_di_awal' ? numBayarLangsung : 0,
        tanggalWib,
        catatan: catatan.trim() || '',
      });

      setSuccessMsg(
        `Berhasil menitipkan ${totalBungkusTitip} bungkus (${itemsToTitip.length} varian snack) ke ${selectedToko.namaToko}!`
      );
      setLastSubmittedTokoName(selectedToko.namaToko);

      // Reset form fields
      setBayarLangsung('0');
      setCatatan('');

      // Refresh data lokal agar stok gudang & stok toko up-to-date
      const [m, b, v, sGudang, sAll] = await Promise.all([
        getMitraList(),
        getBatchList(),
        getVarianList(),
        getSaldoStokList('gudang'),
        getSaldoStokList(),
      ]);
      const activeMitra = m.filter((item) => item.aktif);
      setMitraList(activeMitra);
      setBatchList(b);
      setVarianList(v);
      const availableInGudang = sGudang.filter((item) => item.jumlah > 0);
      setStokGudangList(availableInGudang);
      const tokoStocks = sAll.filter((item) => item.lokasiId !== 'gudang' && item.jumlah > 0);
      setAllStokTokoList(tokoStocks);

      if (availableInGudang.length > 0) {
        const firstBatch = availableInGudang[0];
        const varian = v.find((varItem) => varItem.id === firstBatch.varianId);
        setBatchRows([
          {
            id: `row-${Date.now()}-1`,
            batchId: firstBatch.batchId,
            qty: '10',
            hargaSatuan: varian ? String(varian.hargaBawaan) : '15000',
          },
        ]);
      } else {
        setBatchRows([]);
      }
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

  // ---------------- KALKULASI REKAPAN TOKO ----------------
  const tokoRekapList = mitraList.map((m) => {
    const items = allStokTokoList.filter((s) => s.lokasiId === m.id);
    const totalBungkus = items.reduce((acc, curr) => acc + curr.jumlah, 0);

    let hasExpired = false;
    let hasNearExpiry = false;

    for (const it of items) {
      const days = getDaysUntilExpiry(it.tglKadaluarsa);
      if (days < 0) hasExpired = true;
      else if (days <= 14) hasNearExpiry = true;
    }

    return {
      toko: m,
      items,
      totalBungkus,
      hasExpired,
      hasNearExpiry,
    };
  });

  // Filter list toko yang relevan sesuai dropdown selectedMitraFilter
  const relevantTokoRekap =
    selectedMitraFilter === 'all'
      ? tokoRekapList
      : tokoRekapList.filter((r) => r.toko.id === selectedMitraFilter);

  // Filter toko sesuai query pencarian teks & opsi tampilkan semua toko
  const filteredTokoRekap = relevantTokoRekap.filter((rekap) => {
    const matchesSearch =
      rekap.toko.namaToko.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (rekap.toko.alamat && rekap.toko.alamat.toLowerCase().includes(searchQuery.toLowerCase()));

    if (!matchesSearch) return false;

    // Jika filter spesifik toko dipilih, selalu tampilkan toko tersebut meskipun stok 0
    if (selectedMitraFilter !== 'all') {
      return true;
    }

    // Default untuk "Semua Mitra Toko": hanya tampilkan toko yang sedang memiliki stok aktif > 0
    if (!showAllStores && rekap.totalBungkus === 0) {
      return false;
    }

    return true;
  });

  // Metrik Ringkasan Rekapan (beradaptasi secara real-time berdasarkan filter)
  const totalTokoAktifTitip = relevantTokoRekap.filter((r) => r.totalBungkus > 0).length;
  const totalBungkusDititipkan = relevantTokoRekap.reduce((acc, curr) => acc + curr.totalBungkus, 0);
  const totalTokoPerluPerhatian = relevantTokoRekap.filter(
    (r) => r.hasExpired || r.hasNearExpiry
  ).length;

  if (loading) {
    return (
      <div className="text-center py-16 text-gray-400 flex flex-col items-center justify-center gap-2">
        <RefreshCw className="w-6 h-6 animate-spin text-emerald-600 mb-1" />
        <span className="text-sm font-medium">Memuat data distribusi dan stok titipan...</span>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      {/* Header Halaman */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs uppercase tracking-wider mb-1">
            <PackagePlus className="w-4 h-4" />
            <span>Operasional Lapangan & Distribusi</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900">
            Penitipan Snack ke Toko Mitra
          </h1>
          <p className="text-xs text-gray-500">
            Catat pengantaran batch snack dari gudang serta pantau posisi stok titipan di setiap toko.
          </p>
        </div>

        {/* Tab Switcher Ganda */}
        <div className="flex items-center bg-gray-100 p-1 rounded-2xl border border-gray-200 self-start sm:self-auto shadow-xs">
          <button
            onClick={() => setActiveTab('form')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'form'
                ? 'bg-white text-emerald-800 shadow-sm'
                : 'text-gray-500 hover:text-gray-900'
            }`}
          >
            <PackagePlus className="w-4 h-4" />
            <span>Form Penitipan</span>
          </button>

          <button
            onClick={() => setActiveTab('rekap')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'rekap'
                ? 'bg-white text-emerald-800 shadow-sm'
                : 'text-gray-500 hover:text-gray-900'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>Rekapan Titipan</span>
            {totalBungkusDititipkan > 0 && (
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-emerald-100 text-emerald-800 font-extrabold">
                {totalTokoAktifTitip} Toko
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ======================================================== */}
      {/* TAB 1: FORM PENITIPAN BARU */}
      {/* ======================================================== */}
      {activeTab === 'form' && (
        <div className="max-w-xl mx-auto space-y-5">
          {successMsg && (
            <div className="p-4 bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-2xl text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span className="font-semibold">{successMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('rekap');
                  if (lastSubmittedTokoName) {
                    setSearchQuery(lastSubmittedTokoName);
                  }
                }}
                className="px-3 py-1.5 bg-emerald-700 text-white rounded-xl text-xs font-bold hover:bg-emerald-800 transition-colors shadow-xs shrink-0 self-end sm:self-auto cursor-pointer"
              >
                Lihat Rekap Toko Ini →
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-4 bg-red-50 text-red-800 border border-red-200 rounded-2xl text-sm flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {stokGudangList.length === 0 ? (
            <Card className="text-center py-10 shadow-xs">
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
            <Card className="text-center py-10 shadow-xs">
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
              <Card className="space-y-4 shadow-xs">
                <div>
                  <label htmlFor="toko-select" className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                    Toko Mitra Tujuan
                  </label>
                  <select
                    id="toko-select"
                    value={tokoId}
                    onChange={(e) => handleTokoChange(e.target.value)}
                    className="w-full px-3.5 py-3 bg-white border border-gray-300 rounded-xl text-base font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-200 cursor-pointer"
                  >
                    {mitraList.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.namaToko} {m.alamat ? `(${m.alamat})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* PILIHAN MODEL PEMBAYARAN */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                    Model Pembayaran Penitipan Ini
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setModelBayar('sesuai_laku')}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        modelBayar === 'sesuai_laku'
                          ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-600/20'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <div className="text-sm font-bold text-gray-900">Sesuai Laku</div>
                      <div className="text-[11px] text-gray-500 mt-0.5">Tagihan saat hitung ulang sisa</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setModelBayar('bayar_di_awal')}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        modelBayar === 'bayar_di_awal'
                          ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/20'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <div className="text-sm font-bold text-gray-900">Bayar di Awal</div>
                      <div className="text-[11px] text-gray-500 mt-0.5">Tagihan langsung terbentuk</div>
                    </button>
                  </div>
                </div>
              </Card>

              {/* 2. PILIH BATCH SNACK (MULTI-BATCH) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                    Daftar Snack Dititipkan ({batchRows.length} Varian)
                  </label>
                  <span className="text-xs font-medium text-gray-500">
                    Total Batch Siap: <strong className="text-emerald-700 font-bold">{stokGudangList.length}</strong>
                  </span>
                </div>

                {batchRows.map((row, index) => {
                  const selectedStokGudang = stokGudangList.find((s) => s.batchId === row.batchId);
                  const stokTersedia = selectedStokGudang ? selectedStokGudang.jumlah : 0;
                  const rowQty = parseInt(row.qty, 10) || 0;
                  const rowHarga = parseRupiah(row.hargaSatuan) || 0;
                  const rowSubtotal = rowQty * rowHarga;

                  // Filter batch: batch milik baris ini saat ini ATAU batch yang belum dipilih oleh baris lainnya
                  const availableBatchesForRow = stokGudangList.filter(
                    (s) => s.batchId === row.batchId || !batchRows.some((r) => r.batchId === s.batchId)
                  );

                  return (
                    <Card
                      key={row.id}
                      className="p-4 bg-white border border-gray-200 rounded-2xl space-y-3 relative shadow-xs"
                    >
                      {/* Row Header */}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 rounded-lg text-xs font-bold">
                            Snack #{index + 1}
                          </span>
                          <span className="text-xs text-gray-500">
                            Tersedia di Gudang:{' '}
                            <strong className="text-emerald-700 font-bold">{stokTersedia} bks</strong>
                          </span>
                        </div>

                        {batchRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(row.id)}
                            className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            title="Hapus varian ini"
                            aria-label={`Hapus snack #${index + 1}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* Dropdown Batch */}
                      <div>
                        <label htmlFor={`batch-select-${row.id}`} className="sr-only">
                          Pilih Batch Snack
                        </label>
                        <select
                          id={`batch-select-${row.id}`}
                          value={row.batchId}
                          onChange={(e) => handleRowBatchChange(row.id, e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-200 cursor-pointer"
                        >
                          {availableBatchesForRow.map((s) => (
                            <option key={s.batchId} value={s.batchId}>
                              {s.namaItemSnapshot} ({s.batchId}) - Exp: {formatDateIndo(s.tglKadaluarsa)} [Sisa: {s.jumlah}]
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Qty & Harga */}
                      <div className="grid grid-cols-2 gap-3">
                        <Input
                          label="Jumlah Dititip (Bks)"
                          type="number"
                          required
                          min={1}
                          max={stokTersedia}
                          value={row.qty}
                          onChange={(e) => handleRowQtyChange(row.id, e.target.value)}
                          className="text-sm font-bold text-gray-900"
                        />

                        <Input
                          label="Harga Satuan (Rp)"
                          type="number"
                          required
                          min={0}
                          value={row.hargaSatuan}
                          onChange={(e) => handleRowHargaChange(row.id, e.target.value)}
                          helper="Harga snapshot disimpan"
                          className="text-sm font-bold text-emerald-700"
                        />
                      </div>

                      {/* Subtotal baris */}
                      <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs">
                        <span className="text-gray-500 font-medium">Subtotal Baris:</span>
                        <span className="font-extrabold text-gray-900">{formatRupiah(rowSubtotal)}</span>
                      </div>
                    </Card>
                  );
                })}

                {/* Tombol Tambah Snack Lain */}
                {batchRows.length < stokGudangList.length && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddRow}
                    className="w-full py-2.5 border-dashed border-2 border-emerald-300 text-emerald-700 hover:bg-emerald-50 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>+ Tambah Snack Lain</span>
                  </Button>
                )}

                {/* Ringkasan Akumulasi Titipan */}
                <div className="p-3.5 bg-gradient-to-r from-emerald-50/70 to-emerald-100/40 border border-emerald-200 rounded-2xl flex items-center justify-between text-xs shadow-xs">
                  <div>
                    <span className="text-gray-600 font-medium">Total Dititip: </span>
                    <strong className="text-emerald-900 font-black text-sm">{totalBungkusTitip} bungkus</strong>
                    <span className="text-gray-500 text-[11px] ml-1">({batchRows.length} varian)</span>
                  </div>
                  <div>
                    <span className="text-gray-600 font-medium">Total Nilai: </span>
                    <strong className="text-emerald-800 font-black text-sm">{formatRupiah(totalNilaiTitip)}</strong>
                  </div>
                </div>
              </div>

              {/* 3. TANGGAL & CATATAN */}
              <Card className="space-y-4 shadow-xs">
                <Input
                  label="Tanggal Penitipan"
                  type="date"
                  required
                  value={tanggalWib}
                  onChange={(e) => setTanggalWib(e.target.value)}
                />

                <Input
                  label="Catatan Lapangan (Opsional)"
                  placeholder="Contoh: Ditaruh di toples etalase kasir"
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                />
              </Card>

              {/* 4. KALKULASI & PEMBAYARAN DI AWAL */}
              {modelBayar === 'bayar_di_awal' && (
                <Card className="space-y-4 border-blue-200 bg-blue-50/30 shadow-xs">
                  <div className="flex items-center justify-between text-xs text-gray-600">
                    <span>Total Nilai Barang ({totalBungkusTitip} bks):</span>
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

              {/* SUBMIT BUTTON */}
              <div className="pt-2">
                <Button
                  type="submit"
                  size="lg"
                  loading={submitting}
                  className="w-full text-base font-bold py-4 shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Simpan & Titipkan Sekarang</span>
                  <ArrowRight className="w-5 h-5" />
                </Button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: REKAPAN BARANG TITIP AKTIF (STORE GROUPING) */}
      {/* ======================================================== */}
      {activeTab === 'rekap' && (
        <div className="space-y-5">
          {/* 1. METRIK RINGKASAN */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Card className="p-3.5 bg-gradient-to-br from-emerald-50/60 to-white border-emerald-100 shadow-xs">
              <span className="text-xs font-semibold text-emerald-800">
                {selectedMitraFilter === 'all' ? 'Toko Aktif Memegang Titipan' : 'Toko Terpilih'}
              </span>
              <p className="text-2xl font-black text-emerald-700 mt-1">{totalTokoAktifTitip} Toko</p>
              <p className="text-[11px] text-gray-500 mt-0.5">
                {selectedMitraFilter === 'all'
                  ? `Dari total ${mitraList.length} mitra terdaftar`
                  : 'Status mitra aktif'}
              </p>
            </Card>

            <Card className="p-3.5 bg-gradient-to-br from-blue-50/60 to-white border-blue-100 shadow-xs">
              <span className="text-xs font-semibold text-blue-800">Total Snack di Toko</span>
              <p className="text-2xl font-black text-blue-700 mt-1">{totalBungkusDititipkan} Bungkus</p>
              <p className="text-[11px] text-gray-500 mt-0.5">Stok aktif yang tersebar di etalase</p>
            </Card>

            <Card
              className={`p-3.5 border shadow-xs ${
                totalTokoPerluPerhatian > 0
                  ? 'bg-gradient-to-br from-amber-50/60 to-white border-amber-200'
                  : 'bg-gradient-to-br from-gray-50 to-white border-gray-200'
              }`}
            >
              <span className="text-xs font-semibold text-gray-700">Perlu Tindakan Lapangan</span>
              <p
                className={`text-2xl font-black mt-1 ${
                  totalTokoPerluPerhatian > 0 ? 'text-amber-700' : 'text-gray-700'
                }`}
              >
                {totalTokoPerluPerhatian} Toko
              </p>
              <p className="text-[11px] text-gray-500 mt-0.5">Batch expired atau &le; 14 hari</p>
            </Card>
          </div>

          {/* 2. FILTER & PENCARIAN TOKO */}
          <Card className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs">
            {/* Dropdown Filter Mitra Toko */}
            <div className="w-full md:w-64">
              <label htmlFor="filter-mitra-select" className="sr-only">
                Filter Mitra Toko
              </label>
              <select
                id="filter-mitra-select"
                value={selectedMitraFilter}
                onChange={(e) => setSelectedMitraFilter(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-200 cursor-pointer"
              >
                <option value="all">Semua Mitra Toko ({mitraList.length})</option>
                {mitraList.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.namaToko}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari toko mitra atau alamat..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-200"
              />
            </div>

            <div className="flex items-center gap-2 self-start md:self-auto">
              {selectedMitraFilter === 'all' && (
                <label className="flex items-center gap-2 text-xs font-medium text-gray-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showAllStores}
                    onChange={(e) => setShowAllStores(e.target.checked)}
                    className="w-4 h-4 text-emerald-600 rounded-md border-gray-300 focus:ring-emerald-500 cursor-pointer"
                  />
                  <span>Tampilkan stok 0</span>
                </label>
              )}

              {(searchQuery || selectedMitraFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedMitraFilter('all');
                  }}
                  className="text-xs font-bold text-emerald-700 hover:text-emerald-900 ml-2 cursor-pointer"
                >
                  Reset Filter
                </button>
              )}
            </div>
          </Card>

          {/* 3. DAFTAR KARTU TOKO DENGAN REKAPITULASI BARANG TITIP */}
          {filteredTokoRekap.length === 0 ? (
            <Card className="text-center py-12 shadow-xs">
              <Store className="w-10 h-10 text-gray-300 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-gray-800">Tidak Ada Toko yang Cocok</h3>
              <p className="text-xs text-gray-400 mt-0.5 max-w-sm mx-auto">
                {searchQuery
                  ? `Tidak ada toko mitra yang cocok dengan pencarian "${searchQuery}".`
                  : selectedMitraFilter !== 'all'
                  ? 'Toko mitra ini saat ini belum memiliki stok snack titipan aktif.'
                  : 'Belum ada toko yang sedang memegang stok titipan aktif (> 0). Centang "Tampilkan stok 0" untuk melihat semua toko.'}
              </p>
            </Card>
          ) : (
            <div className="space-y-4">
              {filteredTokoRekap.map((rekap) => {
                const { toko, items, totalBungkus, hasExpired, hasNearExpiry } = rekap;

                return (
                  <Card
                    key={toko.id}
                    className={`shadow-xs transition-all border ${
                      hasExpired
                        ? 'border-rose-300 bg-rose-50/20'
                        : hasNearExpiry
                        ? 'border-amber-200 bg-amber-50/10'
                        : 'border-gray-200'
                    }`}
                  >
                    {/* Header Toko */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-100">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold text-gray-900">{toko.namaToko}</h3>
                          <Badge
                            variant={toko.modelBayarBawaan === 'bayar_di_awal' ? 'blue' : 'gray'}
                            size="sm"
                          >
                            {toko.modelBayarBawaan === 'bayar_di_awal' ? 'Bayar di Awal' : 'Sesuai Laku'}
                          </Badge>
                          {hasExpired ? (
                            <Badge variant="red" size="sm">
                              Ada Kadaluarsa
                            </Badge>
                          ) : hasNearExpiry ? (
                            <Badge variant="yellow" size="sm">
                              Mendekati Exp
                            </Badge>
                          ) : null}
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {toko.alamat || 'Alamat tidak tersedia'} • Kontak: {toko.kontak || '-'}
                        </p>
                      </div>

                      <div className="text-left sm:text-right">
                        <span className="text-[11px] text-gray-400 uppercase font-bold tracking-wider block">
                          Total Stok Titip
                        </span>
                        <span className="text-lg font-black text-emerald-800">
                          {totalBungkus} <span className="text-xs font-semibold text-gray-500">bungkus</span>
                        </span>
                      </div>
                    </div>

                    {/* Tabel Rincian Batch yang Sedang Dititipkan di Toko Ini */}
                    <div className="py-3">
                      {items.length === 0 ? (
                        <div className="text-center py-6 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                          <p className="text-xs text-gray-400 font-medium">
                            Saat ini belum ada stok titipan yang tersimpan di toko ini.
                          </p>
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs text-left">
                            <thead>
                              <tr className="border-b border-gray-100 text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                                <th className="pb-2">Snack & Varian</th>
                                <th className="pb-2">Batch ID</th>
                                <th className="pb-2 text-right">Jumlah</th>
                                <th className="pb-2 text-right">Kadaluarsa</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                              {items.map((item) => {
                                const days = getDaysUntilExpiry(item.tglKadaluarsa);
                                const isExp = days < 0;
                                const isNear = days >= 0 && days <= 14;

                                return (
                                  <tr key={item.id} className="hover:bg-gray-50/60 transition-colors">
                                    <td className="py-2.5 font-bold text-gray-900">
                                      {item.namaItemSnapshot}
                                    </td>
                                    <td className="py-2.5 font-mono text-gray-500 text-[11px]">
                                      {item.batchId}
                                    </td>
                                    <td className="py-2.5 text-right font-extrabold text-gray-900">
                                      {item.jumlah} bks
                                    </td>
                                    <td className="py-2.5 text-right">
                                      <div className="inline-flex items-center gap-1.5">
                                        <span className="text-gray-500 font-medium">
                                          {formatDateIndo(item.tglKadaluarsa)}
                                        </span>
                                        <Badge
                                          variant={isExp ? 'red' : isNear ? 'yellow' : 'green'}
                                          size="sm"
                                        >
                                          {isExp
                                            ? 'Kadaluarsa'
                                            : isNear
                                            ? `${days} hr lagi`
                                            : 'Aman'}
                                        </Badge>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* Footer Kartu Toko: Tombol Aksi Cepat Lapangan */}
                    <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                      <Link
                        href={`/mitra/${toko.id}`}
                        className="text-xs font-semibold text-gray-500 hover:text-emerald-700 flex items-center gap-1 transition-colors"
                      >
                        <span>Buka Detail Toko</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>

                      <div className="flex flex-wrap items-center gap-2">
                        {/* Tombol Titip Tambah */}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setTokoId(toko.id);
                            setModelBayar(toko.modelBayarBawaan);
                            setActiveTab('form');
                          }}
                          className="flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Titip Tambah</span>
                        </Button>

                        {/* Tombol Tarik & Ganti jika ada yang expired */}
                        {hasExpired && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => router.push(`/tarik-ganti?tokoId=${toko.id}`)}
                            className="flex items-center gap-1 text-rose-700 border-rose-200 hover:bg-rose-50 cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Tarik Expired</span>
                          </Button>
                        )}

                        {/* Tombol Hitung Ulang jika model sesuai laku dan ada stok */}
                        {toko.modelBayarBawaan === 'sesuai_laku' && totalBungkus > 0 && (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => router.push(`/hitung-ulang?tokoId=${toko.id}`)}
                            className="flex items-center gap-1 shadow-xs cursor-pointer"
                          >
                            <Calculator className="w-3.5 h-3.5" />
                            <span>Hitung Ulang Laku</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function TitipPage() {
  return (
    <Suspense fallback={<div className="text-center py-12 text-gray-400">Memuat modul distribusi...</div>}>
      <TitipContent />
    </Suspense>
  );
}
