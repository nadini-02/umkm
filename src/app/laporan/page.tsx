'use client';

import React, { useState, useEffect } from 'react';
import {
  getKejadianList,
  getSaldoStokList,
  getSaldoTagihanList,
} from '@/lib/services/storageService';
import {
  filterKejadianByPeriod,
  calculateReportSummary,
  detectExpiryAlerts,
  ReportFilter,
  ReportSummary,
  ExpiryAlertItem,
} from '@/lib/services/reportService';
import { Kejadian, SaldoStok, SaldoTagihan } from '@/types';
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
} from 'lucide-react';

export default function LaporanPage() {
  const [kejadianList, setKejadianList] = useState<Kejadian[]>([]);
  const [saldoStokList, setSaldoStokList] = useState<SaldoStok[]>([]);
  const [tagihanList, setTagihanList] = useState<SaldoTagihan[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter State (WIB Asia/Jakarta)
  const now = getWibDate();
  const [periodType, setPeriodType] = useState<'daily' | 'monthly' | 'yearly'>('monthly');
  const [dateValue, setDateValue] = useState(now.format('YYYY-MM'));

  const loadData = async () => {
    setLoading(true);
    try {
      const [k, s, t] = await Promise.all([
        getKejadianList(),
        getSaldoStokList(),
        getSaldoTagihanList(),
      ]);
      setKejadianList(k);
      setSaldoStokList(s);
      setTagihanList(t);
    } finally {
      setLoading(false);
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

  const filter: ReportFilter = { periodType, dateValue };
  const kejadianInPeriod = filterKejadianByPeriod(kejadianList, filter);
  const summary: ReportSummary = calculateReportSummary(kejadianInPeriod, filter);
  const expiryAlerts: ExpiryAlertItem[] = detectExpiryAlerts(saldoStokList);

  const totalPiutangSemuaToko = tagihanList.reduce((acc, curr) => acc + curr.tagihanTerbuka, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Laporan Keuangan & Stok</h1>
          <p className="text-xs sm:text-sm text-gray-500">
            Laporan stabil berbasis harga snapshot transaksi, tidak terpengaruh perubahan katalog.
          </p>
        </div>

        {/* Filter Periode */}
        <div className="flex flex-wrap items-center gap-2 bg-white p-1.5 border border-gray-200 rounded-2xl shadow-xs">
          <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl">
            {(['daily', 'monthly', 'yearly'] as const).map((type) => (
              <button
                key={type}
                onClick={() => handlePeriodTypeChange(type)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all ${
                  periodType === type
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                {type === 'daily' ? 'Harian' : type === 'monthly' ? 'Bulanan' : 'Tahunan'}
              </button>
            ))}
          </div>

          <input
            type={periodType === 'daily' ? 'date' : periodType === 'monthly' ? 'month' : 'number'}
            value={dateValue}
            onChange={(e) => setDateValue(e.target.value)}
            className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-200"
          />
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Menghitung laporan...</div>
      ) : (
        <div className="space-y-6">
          {/* KARTU UTAMA ARUS KAS */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Pemasukan Kas */}
            <Card className="border-emerald-100 bg-gradient-to-br from-emerald-50/50 to-white">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-700">Kas Masuk (Diterima)</span>
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-emerald-800 mt-2">
                {formatRupiah(summary.totalPemasukanKas)}
              </p>
              <p className="text-[11px] text-gray-500 mt-1">Uang fisik dari pembayaran toko mitra</p>
            </Card>

            {/* Total Pengeluaran */}
            <Card className="border-red-100 bg-gradient-to-br from-red-50/50 to-white">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-red-700">Total Pengeluaran</span>
                <div className="w-8 h-8 rounded-lg bg-red-100 text-red-700 flex items-center justify-center">
                  <TrendingDown className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-red-700 mt-2">
                {formatRupiah(summary.totalPengeluaran)}
              </p>
              <p className="text-[11px] text-gray-500 mt-1">Biaya produksi, kemasan & bensin</p>
            </Card>

            {/* Arus Kas Bersih */}
            <Card
              className={`border ${
                summary.arusKasBersih >= 0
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
                className={`text-2xl font-extrabold mt-2 ${
                  summary.arusKasBersih >= 0 ? 'text-teal-700' : 'text-amber-700'
                }`}
              >
                {formatRupiah(summary.arusKasBersih)}
              </p>
              <p className="text-[11px] text-gray-500 mt-1">Selisih kas masuk − pengeluaran</p>
            </Card>
          </div>

          {/* REKONSILIASI PIUTANG & NILAI SEHARUSNYA */}
          <Card className="space-y-4">
            <h2 className="text-base font-bold text-gray-900">
              Rekonsiliasi Piutang & Hak Tagih Periode Ini
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="p-3.5 bg-gray-50 rounded-2xl">
                <p className="text-xs text-gray-500">Nilai Seharusnya Diterima</p>
                <p className="text-lg font-bold text-gray-900 mt-0.5">
                  {formatRupiah(summary.totalNilaiSeharusnya)}
                </p>
                <p className="text-[10px] text-gray-400 mt-1">Total produk titip laku & bayar di awal</p>
              </div>

              <div className="p-3.5 bg-emerald-50/70 rounded-2xl">
                <p className="text-xs text-emerald-800">Uang Tunai Benar-Benar Diterima</p>
                <p className="text-lg font-bold text-emerald-700 mt-0.5">
                  {formatRupiah(summary.totalUangDiterima)}
                </p>
                <p className="text-[10px] text-emerald-600 mt-1">Kas yang sudah masuk ke tangan owner</p>
              </div>

              <div className="p-3.5 bg-amber-50/70 rounded-2xl">
                <p className="text-xs text-amber-800">Piutang Terbentuk di Periode Ini</p>
                <p className="text-lg font-bold text-amber-700 mt-0.5">
                  {formatRupiah(summary.piutangTerbentuk)}
                </p>
                <p className="text-[10px] text-amber-600 mt-1">Nilai seharusnya − uang diterima</p>
              </div>
            </div>

            {/* Total Piutang Terbuka Seluruh Toko */}
            <div className="pt-3 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs text-gray-600">
                <span className="font-bold">Total Tagihan Terbuka (Semua Toko Saat Ini):</span> Akumulasi saldo piutang aktif yang belum dibayar.
              </div>
              <span className="text-lg font-extrabold text-amber-800 bg-amber-50 px-3 py-1 rounded-xl border border-amber-200">
                {formatRupiah(totalPiutangSemuaToko)}
              </span>
            </div>
          </Card>

          {/* DUA KOLOM: PENGELUARAN & BARANG TERBUANG */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Rincian Pengeluaran Per Kategori */}
            <Card className="space-y-3">
              <h2 className="text-base font-bold text-gray-900">Rincian Pengeluaran</h2>
              {summary.pengeluaranPerKategori.length === 0 ? (
                <p className="text-xs text-gray-400 py-6 text-center">Tidak ada pengeluaran di periode ini.</p>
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

            {/* Laporan Barang Terbuang (Waste Tracking) - PRD FR-63 */}
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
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
                    <span className="font-semibold text-rose-900">Total Nilai Kerugian:</span>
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

          {/* PERINGATAN KADALUARSA (EXPIRY ALERTS) */}
          <Card className="space-y-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
              <h2 className="text-base font-bold text-gray-900">
                Peringatan Stok Kadaluarsa & Mendekati Kadaluarsa (&le; 14 Hari)
              </h2>
            </div>

            {expiryAlerts.length === 0 ? (
              <p className="text-xs text-emerald-700 py-3">Semua stok snack di gudang dan toko masih dalam batas tanggal aman.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
                {expiryAlerts.map((alert, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-2xl border ${
                      alert.status === 'expired'
                        ? 'border-rose-200 bg-rose-50/60'
                        : 'border-amber-200 bg-amber-50/60'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-xs font-bold text-gray-900">{alert.namaItem}</p>
                        <p className="text-[11px] font-mono text-gray-500">{alert.batchId}</p>
                      </div>
                      <Badge variant={alert.status === 'expired' ? 'red' : 'yellow'} size="sm">
                        {alert.status === 'expired' ? 'Kadaluarsa' : `${alert.sisaHari} Hari Lagi`}
                      </Badge>
                    </div>

                    <div className="mt-2 pt-2 border-t border-gray-200/50 flex items-center justify-between text-xs">
                      <span className="text-gray-600 font-medium">{alert.lokasiNama}</span>
                      <span className="font-bold text-gray-900">{alert.jumlah} bungkus</span>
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
