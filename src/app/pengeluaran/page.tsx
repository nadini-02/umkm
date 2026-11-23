'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { getPengeluaranList } from '@/lib/services/storageService';
import { executePengeluaran } from '@/lib/services/transactionEngine';
import { Pengeluaran } from '@/types';
import { formatRupiah, parseRupiah } from '@/lib/utils/currency';
import { getWibDate, formatDateIndo } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import {
  Receipt,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Search,
  Filter,
  Calendar,
  TrendingDown,
  PieChart,
  Sparkles,
  X,
  RefreshCw,
} from 'lucide-react';

interface KategoriConfig {
  id: string;
  label: string;
  short: string;
  icon: string;
  color: string;
  textColor: string;
  bgLight: string;
}

const KATEGORI_OPTIONS: KategoriConfig[] = [
  {
    id: 'Bahan Baku',
    label: 'Bahan Baku (Tepung, Bawang, Kacang, Bumbu)',
    short: 'Bahan Baku',
    icon: '🌾',
    color: 'bg-amber-500',
    textColor: 'text-amber-800',
    bgLight: 'bg-amber-50 border-amber-200',
  },
  {
    id: 'Minyak Goreng & Gas',
    label: 'Minyak Goreng & Gas LPG',
    short: 'Minyak & Gas',
    icon: '🔥',
    color: 'bg-orange-500',
    textColor: 'text-orange-800',
    bgLight: 'bg-orange-50 border-orange-200',
  },
  {
    id: 'Kemasan & Plastik',
    label: 'Kemasan (Plastik, Box, Toples, Sablon)',
    short: 'Kemasan',
    icon: '📦',
    color: 'bg-blue-500',
    textColor: 'text-blue-800',
    bgLight: 'bg-blue-50 border-blue-200',
  },
  {
    id: 'Transportasi & Bensin',
    label: 'Transportasi & Bensin Pengantaran',
    short: 'Bensin & Transport',
    icon: '🛵',
    color: 'bg-emerald-500',
    textColor: 'text-emerald-800',
    bgLight: 'bg-emerald-50 border-emerald-200',
  },
  {
    id: 'Peralatan Produksi',
    label: 'Peralatan & Perawatan Alat',
    short: 'Peralatan',
    icon: '🍳',
    color: 'bg-purple-500',
    textColor: 'text-purple-800',
    bgLight: 'bg-purple-50 border-purple-200',
  },
  {
    id: 'Listrik & Utilitas',
    label: 'Listrik, Air & Utilitas Produksi',
    short: 'Listrik & Air',
    icon: '💡',
    color: 'bg-yellow-500',
    textColor: 'text-yellow-800',
    bgLight: 'bg-yellow-50 border-yellow-200',
  },
  {
    id: 'Lainnya',
    label: 'Pengeluaran Lainnya (Ketik Manual)',
    short: 'Lainnya',
    icon: '📝',
    color: 'bg-gray-500',
    textColor: 'text-gray-800',
    bgLight: 'bg-gray-50 border-gray-200',
  },
];

const PRESET_NOMINAL = [20000, 50000, 100000, 250000, 500000];

export default function PengeluaranPage() {
  const [pengeluaranList, setPengeluaranList] = useState<Pengeluaran[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [periodFilter, setPeriodFilter] = useState<'bulan_ini' | 'hari_ini' | 'semua'>('bulan_ini');
  const [categoryFilter, setCategoryFilter] = useState<string>('semua');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [nominal, setNominal] = useState('');
  const [selectedKategori, setSelectedKategori] = useState<string>('Bahan Baku');
  const [kategoriCustom, setKategoriCustom] = useState('');
  const [tanggalWib, setTanggalWib] = useState(getWibDate().format('YYYY-MM-DD'));
  const [catatan, setCatatan] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const list = await getPengeluaranList();
      setPengeluaranList(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Quick preset handlers
  const handleAddPresetNominal = (amt: number) => {
    const cur = parseRupiah(nominal) || 0;
    setNominal(String(cur + amt));
  };

  const handleSetPresetNominal = (amt: number) => {
    setNominal(String(amt));
  };

  const handleSavePengeluaran = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const numNominal = parseRupiah(nominal);
    if (numNominal <= 0) {
      setErrorMsg('Nominal pengeluaran harus lebih besar dari Rp 0!');
      return;
    }

    const finalKategori =
      selectedKategori === 'Lainnya' && kategoriCustom.trim()
        ? kategoriCustom.trim()
        : selectedKategori;

    setSubmitting(true);
    try {
      await executePengeluaran({
        nominal: numNominal,
        kategori: finalKategori,
        tanggalWib,
        catatan: catatan.trim() || '',
      });

      setSuccessMsg(`Pengeluaran ${formatRupiah(numNominal)} (${finalKategori}) berhasil dicatat!`);
      setIsModalOpen(false);
      setNominal('');
      setCatatan('');
      setKategoriCustom('');
      setSelectedKategori('Bahan Baku');
      await loadData();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Gagal mencatat pengeluaran.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Metrik Perhitungan WIB
  const currentMonth = getWibDate().format('YYYY-MM');
  const todayWib = getWibDate().format('YYYY-MM-DD');

  const stats = useMemo(() => {
    let bulanIni = 0;
    let hariIni = 0;
    let totalSemua = 0;
    const catMap: Record<string, number> = {};

    for (const p of pengeluaranList) {
      totalSemua += p.nominal;
      if (p.tanggalWib.startsWith(currentMonth)) {
        bulanIni += p.nominal;
        catMap[p.kategori] = (catMap[p.kategori] || 0) + p.nominal;
      }
      if (p.tanggalWib === todayWib) {
        hariIni += p.nominal;
      }
    }

    // Cari kategori paling dominan bulan ini
    let topCatName = '-';
    let topCatAmount = 0;
    for (const [k, v] of Object.entries(catMap)) {
      if (v > topCatAmount) {
        topCatAmount = v;
        topCatName = k;
      }
    }

    const topCatPct = bulanIni > 0 ? Math.round((topCatAmount / bulanIni) * 100) : 0;

    // Breakdown array sorted by amount
    const breakdown = Object.entries(catMap)
      .map(([kategori, total]) => {
        const conf = KATEGORI_OPTIONS.find((c) => c.id === kategori || c.short === kategori);
        return {
          kategori,
          short: conf?.short || kategori,
          total,
          pct: bulanIni > 0 ? Math.round((total / bulanIni) * 100) : 0,
          color: conf?.color || 'bg-gray-400',
          textColor: conf?.textColor || 'text-gray-700',
          icon: conf?.icon || '📝',
        };
      })
      .sort((a, b) => b.total - a.total);

    return {
      bulanIni,
      hariIni,
      totalSemua,
      topCatName,
      topCatAmount,
      topCatPct,
      breakdown,
    };
  }, [pengeluaranList, currentMonth, todayWib]);

  // Filtered List
  const filteredList = useMemo(() => {
    return pengeluaranList.filter((item) => {
      // Filter Waktu
      if (periodFilter === 'bulan_ini' && !item.tanggalWib.startsWith(currentMonth)) {
        return false;
      }
      if (periodFilter === 'hari_ini' && item.tanggalWib !== todayWib) {
        return false;
      }
      // Filter Kategori
      if (categoryFilter !== 'semua' && item.kategori !== categoryFilter) {
        return false;
      }
      // Pencarian Catatan / Kategori
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchKategori = item.kategori.toLowerCase().includes(query);
        const matchCatatan = item.catatan?.toLowerCase().includes(query);
        if (!matchKategori && !matchCatatan) return false;
      }
      return true;
    });
  }, [pengeluaranList, periodFilter, categoryFilter, searchQuery, currentMonth, todayWib]);

  const totalFiltered = filteredList.reduce((acc, curr) => acc + curr.nominal, 0);

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-rose-700 font-bold text-xs uppercase tracking-wider mb-1">
            <Receipt className="w-4 h-4" />
            <span>Manajemen Beban Usaha</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-gray-900">
            Biaya Operasional & Produksi
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Catat belanja bahan baku, gas, kemasan, bensin dan operasional harian (PRD 5.4).
          </p>
        </div>

        <Button
          onClick={() => {
            setErrorMsg(null);
            setIsModalOpen(true);
          }}
          className="flex items-center justify-center gap-2 font-bold shadow-md self-start sm:self-auto w-full sm:w-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Catat Biaya Baru</span>
        </Button>
      </div>

      {successMsg && (
        <div className="p-4 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-2xl text-sm flex items-center justify-between gap-2.5 shadow-xs">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span className="font-semibold">{successMsg}</span>
          </div>
          <button
            onClick={() => setSuccessMsg(null)}
            className="text-emerald-700 hover:text-emerald-900 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* DASHBOARD RINGKAS 3 METRIK */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="bg-gradient-to-br from-rose-900 to-rose-950 text-white p-5 border-rose-800 shadow-sm relative overflow-hidden">
          <div className="absolute right-3 -bottom-2 text-rose-800/20 font-black text-7xl select-none">
            Rp
          </div>
          <p className="text-xs text-rose-200 uppercase tracking-wider font-bold">
            Beban Bulan Ini (WIB)
          </p>
          <p className="text-2xl sm:text-3xl font-black mt-1 text-white">
            {formatRupiah(stats.bulanIni)}
          </p>
          <p className="text-[11px] text-rose-300 mt-1">
            Periode: {getWibDate().format('MMMM YYYY')}
          </p>
        </Card>

        <Card className="p-5 border-gray-200 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs text-gray-500 uppercase tracking-wider font-bold">
              Beban Hari Ini
            </p>
            <Calendar className="w-4 h-4 text-gray-400" />
          </div>
          <p className="text-2xl font-black mt-1 text-gray-900">{formatRupiah(stats.hariIni)}</p>
          <p className="text-[11px] text-gray-400 mt-1">{formatDateIndo(todayWib)}</p>
        </Card>

        <Card className="p-5 border-gray-200 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs text-gray-500 uppercase tracking-wider font-bold">
              Pos Biaya Terbesar
            </p>
            <PieChart className="w-4 h-4 text-gray-400" />
          </div>
          <p className="text-lg font-black mt-1 text-gray-900 truncate">
            {stats.topCatName !== '-' ? stats.topCatName : 'Belum ada data'}
          </p>
          <p className="text-[11px] text-gray-500 mt-1">
            {stats.topCatAmount > 0
              ? `${formatRupiah(stats.topCatAmount)} (${stats.topCatPct}% total bulan ini)`
              : 'Belum ada pengeluaran'}
          </p>
        </Card>
      </div>

      {/* VISUAL BREAKDOWN BAR KATEGORI BULAN INI */}
      {stats.breakdown.length > 0 && stats.bulanIni > 0 && (
        <Card className="p-4 border-gray-200 space-y-3 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-gray-700">
            <span>Komposisi Pengeluaran Bulan Ini</span>
            <span className="text-gray-500">{stats.breakdown.length} Kategori Aktif</span>
          </div>

          {/* Progress Bar Multi-Segment */}
          <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden flex">
            {stats.breakdown.map((item, idx) => (
              <div
                key={idx}
                style={{ width: `${Math.max(item.pct, 4)}%` }}
                className={`${item.color} h-full transition-all duration-300`}
                title={`${item.short}: ${formatRupiah(item.total)} (${item.pct}%)`}
              />
            ))}
          </div>

          {/* Category Legend Chips */}
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            {stats.breakdown.map((item, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-50 border border-gray-200 text-gray-700 font-medium text-[11px]"
              >
                <span>{item.icon}</span>
                <span className="font-bold">{item.short}:</span>
                <span>{formatRupiah(item.total)}</span>
                <span className="text-gray-400 font-semibold">({item.pct}%)</span>
              </span>
            ))}
          </div>
        </Card>
      )}

      {/* FILTER & PENCARIAN */}
      <Card className="p-4 border-gray-200 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Time Filter Tabs */}
          <div className="flex items-center bg-gray-100 p-1 rounded-xl text-xs font-semibold self-start">
            <button
              onClick={() => setPeriodFilter('bulan_ini')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                periodFilter === 'bulan_ini'
                  ? 'bg-white text-gray-900 shadow-2xs font-bold'
                  : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              Bulan Ini
            </button>
            <button
              onClick={() => setPeriodFilter('hari_ini')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                periodFilter === 'hari_ini'
                  ? 'bg-white text-gray-900 shadow-2xs font-bold'
                  : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              Hari Ini
            </button>
            <button
              onClick={() => setPeriodFilter('semua')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                periodFilter === 'semua'
                  ? 'bg-white text-gray-900 shadow-2xs font-bold'
                  : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              Semua Waktu
            </button>
          </div>

          {/* Search Box */}
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cari catatan / bumbu / bensin..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {/* Category Pills Filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-1 pb-1 text-xs">
          <button
            onClick={() => setCategoryFilter('semua')}
            className={`px-2.5 py-1 rounded-lg font-bold shrink-0 transition-all ${
              categoryFilter === 'semua'
                ? 'bg-gray-900 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            Semua ({pengeluaranList.length})
          </button>
          {KATEGORI_OPTIONS.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setCategoryFilter(cat.id)}
              className={`px-2.5 py-1 rounded-lg shrink-0 flex items-center gap-1 transition-all font-medium ${
                categoryFilter === cat.id
                  ? 'bg-emerald-700 text-white font-bold'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              <span>{cat.icon}</span>
              <span>{cat.short}</span>
            </button>
          ))}
        </div>
      </Card>

      {/* DAFTAR PENGELUARAN */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 space-y-3">
          <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin" />
          <p className="text-sm text-gray-500 font-medium">Memuat catatan pengeluaran...</p>
        </div>
      ) : filteredList.length === 0 ? (
        <Card className="text-center py-12 space-y-3 border-dashed border-2 border-gray-200">
          <Receipt className="w-12 h-12 text-gray-300 mx-auto" />
          <h3 className="text-base font-bold text-gray-800">Tidak Ada Catatan Pengeluaran</h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto">
            {searchQuery || categoryFilter !== 'semua' || periodFilter !== 'semua'
              ? 'Tidak ada pengeluaran yang cocok dengan kriteria filter Anda.'
              : 'Belum ada pengeluaran operasional yang dicatat. Catat belanja bahan baku atau bensin Anda.'}
          </p>
          <Button size="sm" onClick={() => setIsModalOpen(true)} className="font-bold">
            Catat Pengeluaran Baru
          </Button>
        </Card>
      ) : (
        <Card className="divide-y divide-gray-100 p-0 overflow-hidden shadow-xs border-gray-200">
          <div className="px-4 py-2.5 bg-gray-50/80 flex items-center justify-between text-xs font-bold text-gray-500">
            <span>Menampilkan {filteredList.length} Catatan</span>
            <span>Total: {formatRupiah(totalFiltered)}</span>
          </div>

          {filteredList.map((item) => {
            const conf = KATEGORI_OPTIONS.find(
              (c) => c.id === item.kategori || c.short === item.kategori
            );
            return (
              <div
                key={item.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-gray-50/70 transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold ${
                        conf ? conf.bgLight : 'bg-gray-100 text-gray-800'
                      }`}
                    >
                      <span>{conf?.icon || '📝'}</span>
                      <span>{item.kategori}</span>
                    </span>
                    <span className="text-gray-400">•</span>
                    <span className="text-xs text-gray-500">{formatDateIndo(item.tanggalWib)}</span>
                  </div>
                  {item.catatan ? (
                    <p className="text-xs text-gray-700 font-medium pl-0.5">{item.catatan}</p>
                  ) : (
                    <p className="text-xs text-gray-400 italic pl-0.5">Tidak ada catatan detail</p>
                  )}
                </div>

                <div className="text-base font-black text-rose-600 self-end sm:self-auto shrink-0">
                  -{formatRupiah(item.nominal)}
                </div>
              </div>
            );
          })}
        </Card>
      )}

      {/* MODAL CATAT PENGELUARAN */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Catat Biaya Operasional Baru"
      >
        <form onSubmit={handleSavePengeluaran} className="space-y-4">
          {errorMsg && (
            <div className="p-3 bg-red-50 text-red-700 border border-red-200 rounded-xl text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Nominal Input & Preview */}
          <div className="space-y-1.5">
            <Input
              label="Nominal Pengeluaran (Rp)"
              type="number"
              required
              min={1}
              placeholder="Contoh: 75000"
              value={nominal}
              onChange={(e) => setNominal(e.target.value)}
              className="text-xl font-black text-rose-700"
            />
            {parseRupiah(nominal) > 0 && (
              <p className="text-xs font-bold text-rose-800 pl-1">
                Terbaca: {formatRupiah(parseRupiah(nominal))}
              </p>
            )}

            {/* Quick Nominal Presets */}
            <div className="pt-1">
              <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                Preset Cepat Tambah Nominal:
              </label>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_NOMINAL.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleAddPresetNominal(amt)}
                    className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-emerald-100 hover:text-emerald-800 text-xs font-bold text-gray-700 transition-colors"
                  >
                    +{amt >= 1000000 ? `${amt / 1000000}jt` : `${amt / 1000}rb`}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setNominal('')}
                  className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-bold"
                >
                  Reset
                </button>
              </div>
            </div>
          </div>

          {/* Pilih Kategori Visual Chips */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
              Kategori Pengeluaran
            </label>
            <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
              {KATEGORI_OPTIONS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedKategori(cat.id)}
                  className={`p-2.5 rounded-xl border text-xs text-left flex items-center gap-2 transition-all ${
                    selectedKategori === cat.id
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold shadow-2xs'
                      : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <span className="text-base shrink-0">{cat.icon}</span>
                  <span className="truncate">{cat.short}</span>
                </button>
              ))}
            </div>
          </div>

          {selectedKategori === 'Lainnya' && (
            <Input
              label="Tulis Nama Kategori Khusus"
              required
              placeholder="Contoh: Iuran Keamanan atau Konsumsi Lembur"
              value={kategoriCustom}
              onChange={(e) => setKategoriCustom(e.target.value)}
            />
          )}

          <Input
            label="Tanggal Pengeluaran (WIB)"
            type="date"
            required
            value={tanggalWib}
            onChange={(e) => setTanggalWib(e.target.value)}
          />

          <Input
            label="Catatan Detail (Opsional)"
            placeholder="Contoh: Beli minyak kemasan 5 liter di Toko Grosir Jaya"
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
          />

          <div className="pt-2 flex justify-end gap-2 border-t border-gray-100">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" loading={submitting} className="font-bold">
              Simpan Pengeluaran
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
