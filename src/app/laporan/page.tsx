'use client';

import React, { useState, useEffect } from 'react';
import dayjs from 'dayjs';
import {
  getKejadianList,
  getSaldoStokList,
  getSaldoTagihanList,
  getMitraList,
} from '@/lib/services/storageService';
import {
  filterKejadianByPeriod,
  calculateReportSummary,
  detectExpiryAlerts,
  ReportFilter,
  ReportSummary,
  ExpiryAlertItem,
} from '@/lib/services/reportService';
import { Kejadian, SaldoStok, SaldoTagihan, Mitra } from '@/types';
import { formatRupiah } from '@/lib/utils/currency';
import { getWibDate, formatDateIndo } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import {
  FileBarChart,
  Calendar,
  TrendingUp,
  TrendingDown,
  DollarSign,
  AlertTriangle,
  Trash2,
  Building,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Printer,
  Store,
  ShoppingBag,
  Award,
  Info,
} from 'lucide-react';

export default function LaporanPage() {
  const [kejadianList, setKejadianList] = useState<Kejadian[]>([]);
  const [saldoStokList, setSaldoStokList] = useState<SaldoStok[]>([]);
  const [tagihanList, setTagihanList] = useState<SaldoTagihan[]>([]);
  const [mitraList, setMitraList] = useState<Mitra[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filter State (WIB Asia/Jakarta)
  const now = getWibDate();
  const [periodType, setPeriodType] = useState<'daily' | 'monthly' | 'yearly'>('monthly');
  const [dateValue, setDateValue] = useState(now.format('YYYY-MM'));
  const [selectedTokoId, setSelectedTokoId] = useState<string>('all');

  const loadData = async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const [k, s, t, m] = await Promise.all([
        getKejadianList(),
        getSaldoStokList(),
        getSaldoTagihanList(),
        getMitraList(),
      ]);
      setKejadianList(k);
      setSaldoStokList(s);
      setTagihanList(t);
      setMitraList(m);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Update default dateValue saat periodType berganti
  const handlePeriodTypeChange = (type: 'daily' | 'monthly' | 'yearly') => {
    setPeriodType(type);
    if (type === 'daily') setDateValue(now.format('YYYY-MM-DD'));
    if (type === 'monthly') setDateValue(now.format('YYYY-MM'));
    if (type === 'yearly') setDateValue(now.format('YYYY'));
  };

  // Navigasi Cepat Periode (‹ dan ›)
  const handlePrevPeriod = () => {
    if (periodType === 'daily') {
      setDateValue(dayjs(dateValue).subtract(1, 'day').format('YYYY-MM-DD'));
    } else if (periodType === 'monthly') {
      setDateValue(dayjs(`${dateValue}-01`).subtract(1, 'month').format('YYYY-MM'));
    } else if (periodType === 'yearly') {
      setDateValue(String(Number(dateValue) - 1));
    }
  };

  const handleNextPeriod = () => {
    if (periodType === 'daily') {
      setDateValue(dayjs(dateValue).add(1, 'day').format('YYYY-MM-DD'));
    } else if (periodType === 'monthly') {
      setDateValue(dayjs(`${dateValue}-01`).add(1, 'month').format('YYYY-MM'));
    } else if (periodType === 'yearly') {
      setDateValue(String(Number(dateValue) + 1));
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // In-Memory Filtering & Agregasi Cepat (0 ms latency)
  const filter: ReportFilter = {
    periodType,
    dateValue,
    tokoId: selectedTokoId,
  };
  const kejadianInPeriod = filterKejadianByPeriod(kejadianList, filter);
  const summary: ReportSummary = calculateReportSummary(kejadianInPeriod, filter, mitraList);
  const expiryAlerts: ExpiryAlertItem[] = detectExpiryAlerts(saldoStokList, mitraList);

  // Filter Expiry Alerts jika memilih toko tertentu
  const displayedExpiryAlerts =
    selectedTokoId === 'all'
      ? expiryAlerts
      : expiryAlerts.filter((a) => {
        const matchingStok = saldoStokList.find((s) => s.batchId === a.batchId);
        return matchingStok?.lokasiId === selectedTokoId;
      });

  // Saldo Tagihan Terbuka
  const totalPiutangAktif =
    selectedTokoId === 'all'
      ? tagihanList.reduce((acc, curr) => acc + curr.tagihanTerbuka, 0)
      : tagihanList.find((t) => t.tokoId === selectedTokoId)?.tagihanTerbuka || 0;

  const isStoreFilterActive = selectedTokoId !== 'all';
  const selectedTokoObj = mitraList.find((m) => m.id === selectedTokoId);

  // Label Human-Readable Periode
  const formatPeriodTitle = () => {
    if (periodType === 'daily') {
      return formatDateIndo(dateValue);
    }
    if (periodType === 'monthly') {
      const [year, month] = dateValue.split('-');
      const d = dayjs(`${year}-${month}-01`);
      const monthNames = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
      ];
      return `${monthNames[d.month()]} ${year}`;
    }
    return `Tahun ${dateValue}`;
  };

  return (
    <div className="space-y-6 pb-12">
      {/* HEADER CETAK FORMAL (Hanya Tampil Saat Dicetak / Disimpan PDF) */}
      <div className="hidden print:block border-b-2 border-gray-900 pb-3 mb-6">
        <h1 className="text-xl font-black uppercase text-gray-900 tracking-wide">
          UMKM Snack Warisan Mandeh
        </h1>
        <p className="text-sm font-bold text-gray-700">Laporan Keuangan & Rekonsiliasi Penjualan</p>
        <p className="text-xs text-gray-500 mt-1">
          Periode: <span className="font-semibold">{formatPeriodTitle()}</span> | Cakupan:{' '}
          <span className="font-semibold">
            {isStoreFilterActive ? selectedTokoObj?.namaToko : 'Seluruh Bisnis (Agregat)'}
          </span>
        </p>
      </div>

      {/* HEADER INTERAKTIF (Disembunyikan Saat Print) */}
      <div className="print:hidden flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Laporan Keuangan & Stok</h1>
            <Badge variant="blue" size="sm">
              Snapshot Stabil WIB
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            Laporan deterministik berbasis harga saat transaksi, kebal terhadap perubahan katalog.
          </p>
        </div>

        {/* Tombol Aksi Kanan: Refresh & Cetak */}
        <div className="flex items-center gap-2 self-start lg:self-auto">
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadData(true)}
            disabled={refreshing || loading}
            className="flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-emerald-600' : ''}`} />
            <span>{refreshing ? 'Memperbarui...' : 'Segarkan Data'}</span>
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={handlePrint}
            className="flex items-center gap-1.5 shadow-sm"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak / Simpan PDF</span>
          </Button>
        </div>
      </div>

      {/* FILTER BAR GANDA: WAKTU & TOKO (Disembunyikan Saat Print) */}
      <Card className="print:hidden p-3.5 space-y-3 bg-white border-gray-200">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
          {/* Filter Tipe Periode & Navigasi Tanggal Cepat */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Tab Harian, Bulanan, Tahunan */}
            <div className="flex items-center bg-gray-100 p-1 rounded-xl">
              {(['daily', 'monthly', 'yearly'] as const).map((type) => (
                <button
                  key={type}
                  onClick={() => handlePeriodTypeChange(type)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all ${periodType === type
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-gray-500 hover:text-gray-800'
                    }`}
                >
                  {type === 'daily' ? 'Harian' : type === 'monthly' ? 'Bulanan' : 'Tahunan'}
                </button>
              ))}
            </div>

            {/* Tombol Panah Navigasi Periode Cepat */}
            <div className="flex items-center gap-1 bg-gray-50 border border-gray-200 rounded-xl px-1 py-0.5">
              <button
                onClick={handlePrevPeriod}
                title="Periode Sebelumnya"
                className="p-1 rounded-lg hover:bg-gray-200 text-gray-600 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <input
                type={periodType === 'daily' ? 'date' : periodType === 'monthly' ? 'month' : 'number'}
                value={dateValue}
                onChange={(e) => setDateValue(e.target.value)}
                className="px-2 py-1 bg-transparent text-xs font-bold text-gray-800 focus:outline-none w-32 text-center"
              />

              <button
                onClick={handleNextPeriod}
                title="Periode Berikutnya"
                className="p-1 rounded-lg hover:bg-gray-200 text-gray-600 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Filter Toko Mitra */}
          <div className="flex items-center gap-2 md:justify-end">
            <Store className="w-4 h-4 text-gray-400 shrink-0" />
            <select
              value={selectedTokoId}
              onChange={(e) => setSelectedTokoId(e.target.value)}
              className="w-full md:w-64 px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-200"
            >
              <option value="all">Semua Toko Mitra (Agregat Bisnis)</option>
              {mitraList.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.namaToko} ({m.modelBayarBawaan === 'sesuai_laku' ? 'Sesuai Laku' : 'Bayar di Awal'})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Indikator Filter Aktif */}
        {isStoreFilterActive && (
          <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-blue-600 shrink-0" />
              <span>
                Menampilkan laporan khusus toko:{' '}
                <strong className="font-bold">{selectedTokoObj?.namaToko}</strong> (Model:{' '}
                {selectedTokoObj?.modelBayarBawaan === 'sesuai_laku' ? 'Sesuai Laku' : 'Bayar di Awal'}).
                Pengeluaran umum usaha disaring keluar.
              </span>
            </div>
            <button
              onClick={() => setSelectedTokoId('all')}
              className="text-[11px] font-bold text-blue-700 underline hover:text-blue-900 shrink-0"
            >
              Reset ke Semua Toko
            </button>
          </div>
        )}
      </Card>

      {loading ? (
        <div className="text-center py-16 text-gray-400 flex flex-col items-center justify-center gap-3">
          <RefreshCw className="w-6 h-6 animate-spin text-emerald-600" />
          <p className="text-sm font-medium">Memuat dan menghitung laporan transaksi...</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* 1. KARTU UTAMA ARUS KAS */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Pemasukan Kas */}
            <Card className="border-emerald-100 bg-gradient-to-br from-emerald-50/50 to-white shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-700">Kas Masuk (Diterima)</span>
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-emerald-800 mt-2">
                {formatRupiah(summary.totalPemasukanKas)}
              </p>
              <p className="text-[11px] text-gray-500 mt-1">
                {isStoreFilterActive
                  ? `Uang fisik diterima dari ${selectedTokoObj?.namaToko}`
                  : 'Uang fisik dari seluruh pembayaran toko mitra'}
              </p>
            </Card>

            {/* Total Pengeluaran */}
            <Card className="border-red-100 bg-gradient-to-br from-red-50/50 to-white shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-red-700">Total Pengeluaran</span>
                <div className="w-8 h-8 rounded-lg bg-red-100 text-red-700 flex items-center justify-center">
                  <TrendingDown className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-red-700 mt-2">
                {formatRupiah(summary.totalPengeluaran)}
              </p>
              <p className="text-[11px] text-gray-500 mt-1">
                {isStoreFilterActive
                  ? 'Dikecualikan (Beban umum usaha, bukan toko)'
                  : 'Biaya produksi, kemasan & bensin'}
              </p>
            </Card>

            {/* Arus Kas Bersih */}
            <Card
              className={`border shadow-xs ${summary.arusKasBersih >= 0
                ? 'border-teal-100 bg-gradient-to-br from-teal-50/50 to-white'
                : 'border-amber-100 bg-gradient-to-br from-amber-50/50 to-white'
                }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-700">Arus Kas Bersih</span>
                <div className="w-8 h-8 rounded-lg bg-gray-100 text-gray-700 flex items-center justify-center">
                  <DollarSign className="w-4 h-4" />
                </div>
              </div>
              <p
                className={`text-2xl font-extrabold mt-2 ${summary.arusKasBersih >= 0 ? 'text-teal-700' : 'text-amber-700'
                  }`}
              >
                {formatRupiah(summary.arusKasBersih)}
              </p>
              <p className="text-[11px] text-gray-500 mt-1">
                {isStoreFilterActive
                  ? 'Kas bersih yang disetorkan toko ini'
                  : 'Selisih kas masuk − total pengeluaran'}
              </p>
            </Card>
          </div>

          {/* 2. REKONSILIASI PIUTANG & HAK TAGIH */}
          <Card className="space-y-4 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-gray-900">
                  Rekonsiliasi Piutang & Hak Tagih ({formatPeriodTitle()})
                </h2>
                <p className="text-xs text-gray-500">
                  Perbandingan antara nilai hak tagih produk laku dengan kas yang benar-benar diterima.
                </p>
              </div>
              {isStoreFilterActive && (
                <Badge variant="blue" size="sm">
                  {selectedTokoObj?.namaToko}
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div className="p-3.5 bg-gray-50 rounded-2xl border border-gray-100">
                <p className="text-xs text-gray-500 font-medium">Nilai Seharusnya Diterima</p>
                <p className="text-xl font-bold text-gray-900 mt-1">
                  {formatRupiah(summary.totalNilaiSeharusnya)}
                </p>
                <p className="text-[10px] text-gray-400 mt-1">
                  Total produk laku (konsinyasi) & titip bayar di awal
                </p>
              </div>

              <div className="p-3.5 bg-emerald-50/70 rounded-2xl border border-emerald-100">
                <p className="text-xs text-emerald-800 font-medium">Uang Tunai Benar-Benar Diterima</p>
                <p className="text-xl font-bold text-emerald-700 mt-1">
                  {formatRupiah(summary.totalUangDiterima)}
                </p>
                <p className="text-[10px] text-emerald-600 mt-1">Kas yang sudah disetorkan ke tangan owner</p>
              </div>

              <div className="p-3.5 bg-amber-50/70 rounded-2xl border border-amber-100">
                <p className="text-xs text-amber-800 font-medium">Piutang Terbentuk di Periode Ini</p>
                <p className="text-xl font-bold text-amber-700 mt-1">
                  {formatRupiah(summary.piutangTerbentuk)}
                </p>
                <p className="text-[10px] text-amber-600 mt-1">Nilai seharusnya − uang diterima periode ini</p>
              </div>
            </div>

            {/* Total Piutang Aktif Kumulatif */}
            <div className="pt-3 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs text-gray-600">
                <span className="font-bold">
                  {isStoreFilterActive
                    ? `Total Tagihan Terbuka Aktif (${selectedTokoObj?.namaToko}):`
                    : 'Total Tagihan Terbuka (Seluruh Toko Mitra Saat Ini):'}
                </span>{' '}
                Akumulasi saldo piutang berjalan yang belum dibayar.
              </div>
              <span className="text-lg font-extrabold text-amber-800 bg-amber-50 px-3.5 py-1.5 rounded-xl border border-amber-200">
                {formatRupiah(totalPiutangAktif)}
              </span>
            </div>
          </Card>

          {/* 3. PRODUK TERLARIS & ANALITIK PENJUALAN SNACK */}
          <Card className="space-y-4 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <ShoppingBag className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-gray-900">
                    Produk Terlaris & Penjualan Snack
                  </h2>
                  <p className="text-xs text-gray-500">
                    Akumulasi varian snack yang terjual pada {formatPeriodTitle()} (Konsinyasi laku + Bayar awal).
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <Badge variant="green" size="sm">
                  Total Terjual: {summary.totalQtyTerjual} bungkus
                </Badge>
              </div>
            </div>

            {summary.produkTerjual.length === 0 ? (
              <div className="py-8 text-center text-xs text-gray-400">
                Belum ada transaksi penjualan yang tercatat pada periode ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-gray-100 text-gray-400 text-[11px] uppercase tracking-wider">
                      <th className="py-2.5 pl-2 font-semibold w-12 text-center">Rank</th>
                      <th className="py-2.5 font-semibold">Nama Varian Snack</th>
                      <th className="py-2.5 font-semibold text-right">Bungkus Terjual</th>
                      <th className="py-2.5 font-semibold text-right pr-2">Total Omzet</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {summary.produkTerjual.map((item, idx) => (
                      <tr key={item.namaItem} className="hover:bg-gray-50/70 transition-colors">
                        <td className="py-3 text-center">
                          {idx === 0 ? (
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-100 text-amber-800 font-bold text-xs">
                              1
                            </span>
                          ) : idx === 1 ? (
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-200 text-slate-700 font-bold text-xs">
                              2
                            </span>
                          ) : idx === 2 ? (
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-700/20 text-amber-900 font-bold text-xs">
                              3
                            </span>
                          ) : (
                            <span className="text-gray-400 font-medium">{idx + 1}</span>
                          )}
                        </td>
                        <td className="py-3 font-semibold text-gray-900">
                          <div className="flex items-center gap-2">
                            <span>{item.namaItem}</span>
                            {idx === 0 && (
                              <Badge variant="yellow" size="sm">
                                <Award className="w-3 h-3 mr-0.5" /> Terlaris
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="py-3 text-right font-bold text-gray-800">
                          {item.qtyLaku} bks
                        </td>
                        <td className="py-3 text-right font-extrabold text-emerald-800 pr-2">
                          {formatRupiah(item.subtotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* 4. DUA KOLOM: PENGELUARAN & BARANG TERBUANG */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Rincian Pengeluaran Per Kategori */}
            <Card className="space-y-3 shadow-xs">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
                <h2 className="text-base font-bold text-gray-900">Rincian Biaya Operasional</h2>
                <Badge variant={summary.totalPengeluaran > 0 ? 'red' : 'gray'} size="sm">
                  {formatRupiah(summary.totalPengeluaran)}
                </Badge>
              </div>

              {isStoreFilterActive ? (
                <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl text-center text-xs text-gray-500">
                  <Info className="w-4 h-4 mx-auto text-gray-400 mb-1" />
                  Pengeluaran operasional (bahan baku, bensin, kemasan) bersifat umum untuk keseluruhan usaha dan tidak ditampilkan saat filter toko spesifik aktif.
                </div>
              ) : summary.pengeluaranPerKategori.length === 0 ? (
                <p className="text-xs text-gray-400 py-6 text-center">
                  Tidak ada pencatatan pengeluaran di periode ini.
                </p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {summary.pengeluaranPerKategori.map((item) => (
                    <div key={item.kategori} className="py-2.5 flex items-center justify-between text-xs">
                      <span className="font-medium text-gray-700">{item.kategori}</span>
                      <span className="font-bold text-gray-900">{formatRupiah(item.nominal)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Laporan Barang Terbuang (Waste Tracking - PRD FR-63) */}
            <Card className="space-y-3 shadow-xs">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
                <div className="flex items-center gap-2">
                  <Trash2 className="w-4 h-4 text-rose-600" />
                  <h2 className="text-base font-bold text-gray-900">Barang Terbuang (Waste)</h2>
                </div>
                <Badge variant={summary.totalBarangTerbuangQty > 0 ? 'red' : 'green'} size="sm">
                  {summary.totalBarangTerbuangQty} bungkus
                </Badge>
              </div>

              {summary.daftarBarangTerbuang.length === 0 ? (
                <div className="py-6 text-center text-xs text-emerald-700 flex items-center justify-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                  <span>Nol barang terbuang di periode ini. Produksi dan titipan optimal!</span>
                </div>
              ) : (
                <div>
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl mb-3 flex items-center justify-between text-xs">
                    <span className="font-semibold text-rose-900">Total Estimasi Kerugian:</span>
                    <span className="font-bold text-rose-700 text-sm">
                      {formatRupiah(summary.totalBarangTerbuangNilai)}
                    </span>
                  </div>
                  <div className="divide-y divide-gray-100 max-h-48 overflow-y-auto">
                    {summary.daftarBarangTerbuang.map((w, idx) => (
                      <div key={idx} className="py-2 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-semibold text-gray-800">{w.namaItem}</p>
                          <p className="text-[10px] text-gray-400">{w.alasan}</p>
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-rose-600">{w.qty} bks</span>
                          <span className="text-[10px] text-gray-400 block">
                            ~{formatRupiah(w.nilaiEstimasi)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          </div>

          {/* 5. PERINGATAN KADALUARSA DENGAN NAMA TOKO ASLI */}
          <Card className="space-y-3 shadow-xs">
            <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <h2 className="text-base font-bold text-gray-900">
                  Peringatan Stok Kadaluarsa & Mendekati Kadaluarsa (&le; 14 Hari)
                </h2>
              </div>
              <Badge variant={displayedExpiryAlerts.length > 0 ? 'yellow' : 'green'} size="sm">
                {displayedExpiryAlerts.length} Batch Perlu Tindakan
              </Badge>
            </div>

            {displayedExpiryAlerts.length === 0 ? (
              <p className="text-xs text-emerald-700 py-3 flex items-center gap-1.5">
                <CheckCircle className="w-4 h-4 text-emerald-600" />
                <span>
                  {isStoreFilterActive
                    ? `Semua stok snack di ${selectedTokoObj?.namaToko} masih dalam batas tanggal aman.`
                    : 'Semua stok snack di gudang dan seluruh toko mitra masih dalam batas tanggal aman.'}
                </span>
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
                {displayedExpiryAlerts.map((alert, idx) => (
                  <div
                    key={idx}
                    className={`p-3.5 rounded-2xl border transition-all ${alert.status === 'expired'
                      ? 'border-rose-200 bg-rose-50/60 shadow-xs'
                      : 'border-amber-200 bg-amber-50/60 shadow-xs'
                      }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-gray-900">{alert.namaItem}</p>
                        <p className="text-[11px] font-mono text-gray-500 mt-0.5">{alert.batchId}</p>
                      </div>
                      <Badge variant={alert.status === 'expired' ? 'red' : 'yellow'} size="sm">
                        {alert.status === 'expired' ? 'Kadaluarsa' : `${alert.sisaHari} Hari Lagi`}
                      </Badge>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-gray-200/50 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1 text-gray-700 font-semibold">
                        <Store className="w-3.5 h-3.5 text-gray-400" />
                        <span>{alert.lokasiNama}</span>
                      </div>
                      <span className="font-extrabold text-gray-900">{alert.jumlah} bks</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
