'use client';

import React, { useState, useEffect } from 'react';
import { getKejadianList, getMitraList } from '@/lib/services/storageService';
import { Kejadian, Mitra, EventType } from '@/types';
import { formatRupiah } from '@/lib/utils/currency';
import { formatDateIndo, getWibDate } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { KontenDimuat, pesanGagalMuat } from '@/components/ui/AlurTransaksi';
import { FITUR, LABEL_KEJADIAN } from '@/lib/istilah';
import { petaPembatalan } from '@/lib/services/koreksi';
import { StatusKoreksi } from '@/components/ui/StatusKoreksi';
import {
  History,
  Filter,
  Store,
  Calendar,
  ArrowDownLeft,
  ArrowUpRight,
  Search,
  Printer,
  Download,
  RefreshCw,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  PackagePlus,
  Calculator,
  Wallet,
  Receipt,
  Layers,
  X,
} from 'lucide-react';

export default function RiwayatPage() {
  const [kejadianList, setKejadianList] = useState<Kejadian[]>([]);
  const [mitraList, setMitraList] = useState<Mitra[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dimuat, setDimuat] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState(() =>
    typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('id') || ''
  );
  const [filterJenis, setFilterJenis] = useState<string>('all');
  const [filterToko, setFilterToko] = useState<string>('all');
  const [datePreset, setDatePreset] = useState<'all' | 'today' | '7days' | 'month' | 'custom'>('all');
  const [customTanggal, setCustomTanggal] = useState('');

  // Pagination & UI State
  const [displayLimit, setDisplayLimit] = useState(15);
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  /** Ambil data dari server; state baru diubah setelah data (atau kegagalan) datang. */
  const ambilData = async (): Promise<() => void> => {
    try {
      const [k, m] = await Promise.all([getKejadianList(), getMitraList()]);
      return () => {
        setKejadianList(k);
        setMitraList(m);
        setDimuat(true);
        setLoadError(null);
        setLoading(false);
        setRefreshing(false);
      };
    } catch (e) {
      console.error(e);
      return () => {
        setLoadError(pesanGagalMuat('Riwayat transaksi'));
        setLoading(false);
        setRefreshing(false);
      };
    }
  };

  const loadData = async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadError(null);
    (await ambilData())();
  };

  useEffect(() => {
    let active = true;
    (async () => {
      const terapkan = await ambilData();
      if (active) terapkan();
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  // Filter Logic
  const todayWib = getWibDate().format('YYYY-MM-DD');
  const sevenDaysAgoWib = getWibDate().subtract(7, 'day').format('YYYY-MM-DD');
  const currentMonthWib = getWibDate().format('YYYY-MM');

  const filteredKejadian = kejadianList.filter((k) => {
    // 1. Jenis Filter
    if (filterJenis !== 'all' && k.jenis !== filterJenis) return false;

    // 2. Toko Filter
    if (filterToko !== 'all' && k.tokoId !== filterToko) return false;

    // 3. Tanggal Filter
    if (datePreset === 'today' && k.tanggalWib !== todayWib) return false;
    if (datePreset === '7days' && (k.tanggalWib < sevenDaysAgoWib || k.tanggalWib > todayWib)) return false;
    if (datePreset === 'month' && (!k.bulanWib || k.bulanWib !== currentMonthWib)) return false;
    if (datePreset === 'custom' && customTanggal && k.tanggalWib !== customTanggal) return false;

    // 4. Pencarian Teks
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      // Mencari id catatan juga menampilkan catatan Koreksi yang membatalkannya.
      const matchId =
        k.id.toLowerCase().includes(query) || (k.koreksiKejadianId || '').toLowerCase().includes(query);
      const matchToko = (k.namaTokoSnapshot || '').toLowerCase().includes(query);
      const matchCatatan = (k.catatan || '').toLowerCase().includes(query);
      const matchItems = k.baris?.some(
        (b) =>
          b.namaItem.toLowerCase().includes(query) ||
          (b.batchId && b.batchId.toLowerCase().includes(query))
      );

      if (!matchId && !matchToko && !matchCatatan && !matchItems) {
        return false;
      }
    }

    return true;
  });

  // Agregasi Ringkasan Finansial untuk Filter Saat Ini.
  // Catatan yang dibatalkan dan catatan Koreksinya tidak ikut dijumlahkan.
  const pembatalan = petaPembatalan(kejadianList);
  const terhitung = filteredKejadian.filter((k) => k.jenis !== 'koreksi' && !pembatalan.has(k.id));
  const totalTransaksiTerfilter = filteredKejadian.length;
  const totalKasMasukTerfilter = terhitung
    .filter((k) => k.jenis === 'pembayaran' || (k.jenis === 'titip' && k.nominalUang > 0))
    .reduce((acc, curr) => acc + curr.nominalUang, 0);

  const totalPengeluaranTerfilter = terhitung
    .filter((k) => k.jenis === 'pengeluaran')
    .reduce((acc, curr) => acc + curr.nominalUang, 0);

  const totalHakTagihTerfilter = terhitung.reduce(
    (acc, curr) => acc + (curr.nilaiSeharusnya || 0),
    0
  );

  let totalBarangTerbuangQty = 0;
  terhitung.forEach((k) => {
    k.baris?.forEach((b) => {
      if (b.statusSisa === 'dibuang') {
        totalBarangTerbuangQty += b.qtySisa || b.qty || 0;
      }
    });
  });

  // Ekspor CSV
  const handleExportCSV = () => {
    if (filteredKejadian.length === 0) return;

    const headers = [
      'ID Kejadian',
      'Tanggal (WIB)',
      'Jenis Transaksi',
      'Toko Mitra',
      'Model Bayar',
      'Item Rincian',
      'Hak Tagih (Rp)',
      'Nominal Uang (Rp)',
      'Catatan',
    ];

    const rows = filteredKejadian.map((k) => {
      const itemsStr =
        k.baris && k.baris.length > 0
          ? k.baris.map((b) => `${b.namaItem} (${b.qty} bks)`).join('; ')
          : '-';

      return [
        `"${k.id}"`,
        `"${k.tanggalWib}"`,
        `"${LABEL_KEJADIAN[k.jenis]}"`,
        `"${k.namaTokoSnapshot || '-'}"`,
        `"${k.modelBayar || '-'}"`,
        `"${itemsStr}"`,
        k.nilaiSeharusnya || 0,
        k.nominalUang || 0,
        `"${(k.catatan || '').replace(/"/g, '""')}"`,
      ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `audit-transaksi-warisan-mandeh-${getWibDate().format('YYYYMMDD-HHmm')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const isAnyFilterActive =
    filterJenis !== 'all' ||
    filterToko !== 'all' ||
    datePreset !== 'all' ||
    customTanggal !== '' ||
    searchQuery.trim() !== '';

  const resetAllFilters = () => {
    setFilterJenis('all');
    setFilterToko('all');
    setDatePreset('all');
    setCustomTanggal('');
    setSearchQuery('');
    setDisplayLimit(15);
  };

  const getBadgeVariant = (jenis: EventType): 'blue' | 'green' | 'yellow' | 'red' | 'gray' => {
    switch (jenis) {
      case 'produksi':
        return 'blue';
      case 'titip':
        return 'green';
      case 'hitung_ulang':
        return 'yellow';
      case 'tarik_ganti':
        return 'gray';
      case 'pembayaran':
        return 'green';
      case 'pengeluaran':
        return 'red';
      case 'koreksi':
        return 'red';
      default:
        return 'gray';
    }
  };

  const getEventIcon = (jenis: EventType) => {
    switch (jenis) {
      case 'produksi':
        return <Layers className="w-3.5 h-3.5" />;
      case 'titip':
        return <PackagePlus className="w-3.5 h-3.5" />;
      case 'hitung_ulang':
        return <Calculator className="w-3.5 h-3.5" />;
      case 'tarik_ganti':
        return <RefreshCw className="w-3.5 h-3.5" />;
      case 'pembayaran':
        return <Wallet className="w-3.5 h-3.5" />;
      case 'pengeluaran':
        return <Receipt className="w-3.5 h-3.5" />;
      default:
        return <History className="w-3.5 h-3.5" />;
    }
  };

  const displayedList = filteredKejadian.slice(0, displayLimit);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header Halaman */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 sm:p-5 rounded-2xl border border-gray-100 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
              {FITUR.riwayat.nama}
            </h1>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 border border-gray-200">
              Immutable Ledger
            </span>
          </div>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            Setiap mutasi stok fisik snack dan uang tersimpan permanen untuk verifikasi akuntansi.
          </p>
        </div>

        {/* Action Buttons: Print, Export CSV, Refresh */}
        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <button
            onClick={() => loadData(true)}
            disabled={loading || refreshing}
            className="px-3 py-2 bg-gray-50 text-gray-700 hover:text-emerald-700 hover:bg-emerald-50 rounded-xl border border-gray-200 text-xs font-bold transition-colors flex items-center gap-1.5 min-h-[44px]"
            title="Muat ulang data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-emerald-600' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            onClick={handleExportCSV}
            disabled={filteredKejadian.length === 0}
            className="px-3 py-2 bg-white text-gray-700 hover:text-emerald-700 hover:bg-gray-50 rounded-xl border border-gray-200 text-xs font-bold transition-colors flex items-center gap-1.5 min-h-[44px] disabled:opacity-50"
            title="Download CSV Spreadsheet"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor CSV</span>
          </button>

          <button
            onClick={handlePrint}
            className="px-3 py-2 bg-emerald-600 text-white hover:bg-emerald-700 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 min-h-[44px] shadow-sm"
            title="Cetak Halaman"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Cetak</span>
          </button>
        </div>
      </div>

      <KontenDimuat
        dimuat={dimuat}
        error={loadError}
        teksMemuat="Memuat riwayat transaksi…"
        onCobaLagi={() => loadData(dimuat)}
      >
      {/* KPI METRIC STRIP (BERDASARKAN FILTER AKTIF) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
            Total Transaksi
          </span>
          <p className="text-xl sm:text-2xl font-black text-gray-900 mt-0.5">
            {totalTransaksiTerfilter}{' '}
            <span className="text-xs font-semibold text-gray-400">kejadian</span>
          </p>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-emerald-200 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
            Total Kas Masuk
          </span>
          <p className="text-xl sm:text-2xl font-black text-emerald-700 mt-0.5">
            +{formatRupiah(totalKasMasukTerfilter)}
          </p>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-red-200 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-wider text-red-600 block">
            Pengeluaran Biaya
          </span>
          <p className="text-xl sm:text-2xl font-black text-red-600 mt-0.5">
            -{formatRupiah(totalPengeluaranTerfilter)}
          </p>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-amber-200 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 block">
            Hak Tagih / Terbuang
          </span>
          <p className="text-sm font-extrabold text-gray-800 mt-0.5 truncate">
            {formatRupiah(totalHakTagihTerfilter)}
          </p>
          <span className="text-[10px] text-rose-600 font-semibold block mt-0.5">
            {totalBarangTerbuangQty} bks terbuang (waste)
          </span>
        </div>
      </div>

      {/* FILTER PANEL LENGKAP */}
      <Card className="p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2 text-xs font-extrabold text-gray-700 uppercase tracking-wider">
            <Filter className="w-4 h-4 text-emerald-600" />
            <span>Filter Riwayat</span>
          </div>

          {isAnyFilterActive && (
            <button
              onClick={resetAllFilters}
              className="text-xs font-bold text-rose-600 hover:text-rose-800 flex items-center gap-1 self-start sm:self-auto"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reset Semua Filter</span>
            </button>
          )}
        </div>

        {/* Input Pencarian Teks */}
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari ID Transaksi, Nama Toko, Batch ID, Nama Produk, atau Catatan..."
            className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs sm:text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-200 focus:bg-white min-h-[44px]"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Chips Jenis Transaksi Cepat */}
        <div>
          <span className="block text-[11px] font-bold text-gray-500 mb-1.5 uppercase tracking-wider">
            Jenis Transaksi
          </span>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
            {[
              { id: 'all', label: 'Semua Transaksi' },
              { id: 'titip', label: LABEL_KEJADIAN.titip },
              { id: 'hitung_ulang', label: LABEL_KEJADIAN.hitung_ulang },
              { id: 'tarik_ganti', label: LABEL_KEJADIAN.tarik_ganti },
              { id: 'pembayaran', label: LABEL_KEJADIAN.pembayaran },
              { id: 'pengeluaran', label: LABEL_KEJADIAN.pengeluaran },
              { id: 'produksi', label: LABEL_KEJADIAN.produksi },
            ].map((chip) => {
              const isSelected = filterJenis === chip.id;
              return (
                <button
                  key={chip.id}
                  onClick={() => setFilterJenis(chip.id)}
                  className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-colors min-h-[38px] ${isSelected
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Baris Filter Toko & Periode Tanggal */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {/* Filter Toko Mitra */}
          <div>
            <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
              Toko Mitra
            </label>
            <div className="relative">
              <select
                value={filterToko}
                onChange={(e) => setFilterToko(e.target.value)}
                className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs sm:text-sm font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-200 min-h-[44px]"
              >
                <option value="all">Semua Toko Mitra</option>
                {mitraList.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.namaToko}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Filter Periode Tanggal */}
          <div>
            <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase tracking-wider">
              Rentang Waktu (WIB)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={datePreset}
                onChange={(e) => {
                  const val = e.target.value as typeof datePreset;
                  setDatePreset(val);
                  if (val !== 'custom') setCustomTanggal('');
                }}
                className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs sm:text-sm font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-200 min-h-[44px]"
              >
                <option value="all">Semua Periode</option>
                <option value="today">Hari Ini</option>
                <option value="7days">7 Hari Terakhir</option>
                <option value="month">Bulan Ini</option>
                <option value="custom">Pilih Tanggal</option>
              </select>

              {datePreset === 'custom' ? (
                <input
                  type="date"
                  value={customTanggal}
                  onChange={(e) => setCustomTanggal(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-200 min-h-[44px]"
                />
              ) : (
                <div className="px-3 py-2.5 bg-gray-100 rounded-xl text-xs font-semibold text-gray-500 flex items-center justify-center">
                  {datePreset === 'today'
                    ? todayWib
                    : datePreset === 'month'
                      ? currentMonthWib
                      : datePreset === '7days'
                        ? '1 Minggu Terakhir'
                        : 'Semua Waktu'}
                </div>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* DAFTAR KEJADIAN AUDIT */}
      {kejadianList.length === 0 ? (
        <Card className="text-center py-16 space-y-3">
          <History aria-hidden="true" className="w-12 h-12 text-gray-400 mx-auto mb-1" />
          <h3 className="text-base font-bold text-gray-800">Belum ada transaksi</h3>
          <p className="text-sm text-gray-600 max-w-sm mx-auto">
            Setiap titip, hitung ulang, pembayaran, dan pengeluaran yang Anda simpan akan muncul di sini.
          </p>
        </Card>
      ) : filteredKejadian.length === 0 ? (
        <Card className="text-center py-16 space-y-3">
          <History className="w-12 h-12 text-gray-300 mx-auto mb-1" />
          <h3 className="text-base font-bold text-gray-800">Tidak Ada Transaksi</h3>
          <p className="text-xs text-gray-400 max-w-sm mx-auto">
            Tidak ditemukan catatan kejadian yang sesuai dengan kata kunci atau filter yang Anda terapkan.
          </p>
          {isAnyFilterActive && (
            <Button size="sm" variant="outline" onClick={resetAllFilters} className="mt-2 min-h-[40px]">
              Reset Filter
            </Button>
          )}
        </Card>
      ) : (
        <div className="space-y-3">
          {displayedList.map((evt) => {
            const isExpanded = expandedEventId === evt.id;
            const isCopied = copiedId === evt.id;
            const dibatalkanOleh = pembatalan.get(evt.id);

            return (
              <Card
                key={evt.id}
                className={`p-4 sm:p-5 space-y-3.5 hover:border-gray-300 transition-all shadow-sm ${
                  dibatalkanOleh ? 'bg-gray-50' : 'bg-white'
                }`}
              >
                {/* Header Transaksi */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold uppercase">
                      <Badge variant={getBadgeVariant(evt.jenis)} size="sm">
                        <span className="flex items-center gap-1">
                          {getEventIcon(evt.jenis)}
                          <span>{LABEL_KEJADIAN[evt.jenis]}</span>
                        </span>
                      </Badge>
                    </span>

                    {evt.namaTokoSnapshot && (
                      <span className="text-xs font-bold text-gray-900 flex items-center gap-1 bg-gray-50 px-2.5 py-1 rounded-lg border border-gray-200">
                        <Store className="w-3.5 h-3.5 text-gray-500" />
                        <span>{evt.namaTokoSnapshot}</span>
                      </span>
                    )}

                    {evt.modelBayar && (
                      <span className="text-[10px] font-semibold text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                        {evt.modelBayar === 'bayar_di_awal' ? 'Bayar di Awal' : 'Sesuai Laku'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-xs text-gray-500 self-end sm:self-auto">
                    <Calendar className="w-3.5 h-3.5 text-gray-400" />
                    <span className="font-semibold text-gray-700">{formatDateIndo(evt.tanggalWib)}</span>
                  </div>
                </div>

                {/* ID Kejadian & Salin */}
                <div className="flex items-center justify-between text-[11px] text-gray-400 bg-gray-50/80 px-2.5 py-1.5 rounded-lg border border-gray-100 font-mono">
                  <span className="truncate mr-2">ID: {evt.id}</span>
                  <button
                    onClick={() => handleCopyId(evt.id)}
                    className="text-gray-500 hover:text-emerald-700 font-sans font-bold flex items-center gap-1 shrink-0"
                    title="Salin ID Transaksi"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span className="text-emerald-600 text-[10px]">Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span className="text-[10px]">Salin</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Rincian Baris Barang (Jika Ada) */}
                {evt.baris && evt.baris.length > 0 && (
                  <div className="bg-gray-50 p-3 rounded-xl space-y-2 text-xs border border-gray-100">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                      Rincian Item Barang:
                    </span>
                    <div className="space-y-1.5">
                      {evt.baris.map((b, idx) => (
                        <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-gray-100/80 pb-1.5 last:border-b-0 last:pb-0">
                          <div>
                            <span className="font-bold text-gray-900">{b.namaItem}</span>
                            {b.batchId && (
                              <span className="font-mono text-[10px] text-gray-500 ml-1.5 px-1.5 py-0.5 bg-white border border-gray-200 rounded">
                                {b.batchId}
                              </span>
                            )}
                            {b.statusSisa && (
                              <span
                                className={`ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded ${b.statusSisa === 'dibuang'
                                    ? 'bg-rose-100 text-rose-700'
                                    : 'bg-emerald-100 text-emerald-700'
                                  }`}
                              >
                                {b.statusSisa === 'dibuang'
                                  ? `Dibuang (${b.qtySisa || b.qty} bks - Waste)`
                                  : `Kembali Gudang (${b.qtySisa || b.qty} bks)`}
                              </span>
                            )}
                          </div>

                          <div className="text-left sm:text-right text-[11px] flex items-center gap-2">
                            <span className="font-black text-gray-900">{b.qty} bks</span>
                            {b.hargaSnapshot > 0 && (
                              <span className="text-gray-500">
                                @ {formatRupiah(b.hargaSnapshot)}
                              </span>
                            )}
                            {b.subtotal > 0 && (
                              <span className="font-bold text-gray-700 ml-1">
                                = {formatRupiah(b.subtotal)}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Dampak Finansial & Catatan */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-gray-100 text-xs">
                  <p className="text-gray-600 italic">
                    <span className="font-bold not-italic text-gray-400 mr-1">Ket:</span>
                    {evt.catatan || 'Tidak ada catatan tambahan'}
                  </p>

                  <div className="flex items-center gap-3 shrink-0 self-end sm:self-auto flex-wrap">
                    {/* Catatan Koreksi tidak menambah uang atau tagihan: angkanya sudah tertulis di catatan asal. */}
                    {evt.jenis !== 'koreksi' && evt.nilaiSeharusnya > 0 && (
                      <span className="text-gray-700 font-semibold bg-gray-100 px-2.5 py-1 rounded-lg">
                        Hak Tagih:{' '}
                        <span className="font-extrabold text-gray-900">
                          {formatRupiah(evt.nilaiSeharusnya)}
                        </span>
                      </span>
                    )}

                    {evt.nominalUang > 0 && evt.jenis === 'pengeluaran' && (
                      <span className="font-black text-red-600 bg-red-50 px-2.5 py-1 rounded-lg flex items-center gap-1">
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                        <span>-{formatRupiah(evt.nominalUang)}</span>
                      </span>
                    )}

                    {evt.nominalUang > 0 && evt.jenis !== 'pengeluaran' && evt.jenis !== 'koreksi' && (
                      <span className="font-black text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg flex items-center gap-1">
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        <span>+{formatRupiah(evt.nominalUang)}</span>
                      </span>
                    )}
                  </div>
                </div>

                <StatusKoreksi kejadian={evt} pembatalan={dibatalkanOleh} />

                {/* Tombol Rincian Teknis Audit */}
                <div className="pt-1 flex justify-end">
                  <button
                    onClick={() => setExpandedEventId(isExpanded ? null : evt.id)}
                    className="text-[11px] font-bold text-gray-500 hover:text-emerald-700 flex items-center gap-1 transition-colors min-h-[36px]"
                  >
                    <span>{isExpanded ? 'Sembunyikan Metadata Audit' : 'Lihat Metadata Audit'}</span>
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {/* Expandable Technical Audit Metadata */}
                {isExpanded && (
                  <div className="p-3 bg-gray-900 text-gray-100 rounded-xl text-[11px] font-mono space-y-1.5 overflow-x-auto">
                    <p className="text-emerald-400 font-bold">{'// Metadata Dokumen Transaksi'}</p>
                    <p>ID: {evt.id}</p>
                    <p>Timestamp (Unix): {evt.timestamp} ({new Date(evt.timestamp).toISOString()})</p>
                    <p>Toko ID: {evt.tokoId || 'None (Internal Gudang)'}</p>
                    <p>Periode Kunci: {evt.tanggalWib} | {evt.bulanWib} | {evt.tahunWib}</p>
                    <p>Nilai Seharusnya: {evt.nilaiSeharusnya}</p>
                    <p>Nominal Uang: {evt.nominalUang}</p>
                  </div>
                )}
              </Card>
            );
          })}

          {/* Muat Lebih Banyak (Pagination) */}
          {filteredKejadian.length > displayLimit && (
            <div className="text-center pt-4">
              <Button
                variant="outline"
                onClick={() => setDisplayLimit((prev) => prev + 15)}
                className="text-xs font-bold px-6 py-2.5 min-h-[44px]"
              >
                Muat 15 Transaksi Berikutnya ({filteredKejadian.length - displayLimit} lagi)
              </Button>
            </div>
          )}
        </div>
      )}
      </KontenDimuat>
    </div>
  );
}