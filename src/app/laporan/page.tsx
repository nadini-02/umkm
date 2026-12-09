'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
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
import { verifyDataIntegrity, IntegrityReport } from '@/lib/services/reconciliationService';
import { rincianTransaksi, susunSheetLaporan, namaFileLaporan } from '@/lib/services/laporanExport';
import { buatXlsx } from '@/lib/utils/xlsx';
import { buatPdfLaporan } from '@/lib/services/laporanPdf';
import { Kejadian, SaldoStok, SaldoTagihan, Mitra } from '@/types';
import { formatRupiah } from '@/lib/utils/currency';
import { getWibDate, formatDateIndo } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { KontenDimuat, pesanGagalMuat } from '@/components/ui/AlurTransaksi';
import { FITUR } from '@/lib/istilah';
import {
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
  FileSpreadsheet,
  FileText,
  Store,
  ShoppingBag,
  Award,
  Info,
  ShieldCheck,
  ShieldAlert,
  ExternalLink,
} from 'lucide-react';

export default function LaporanPage() {
  const [kejadianList, setKejadianList] = useState<Kejadian[]>([]);
  const [saldoStokList, setSaldoStokList] = useState<SaldoStok[]>([]);
  const [tagihanList, setTagihanList] = useState<SaldoTagihan[]>([]);
  const [mitraList, setMitraList] = useState<Mitra[]>([]);
  const [auditReport, setAuditReport] = useState<IntegrityReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dimuat, setDimuat] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [auditing, setAuditing] = useState(false);
  const [lastAuditedTime, setLastAuditedTime] = useState<string>('');
  const [justAudited, setJustAudited] = useState(false);
  const [membuatPdf, setMembuatPdf] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // Filter State (WIB Asia/Jakarta)
  const now = getWibDate();
  const [periodType, setPeriodType] = useState<'daily' | 'monthly' | 'yearly'>('monthly');
  const [dateValue, setDateValue] = useState(now.format('YYYY-MM'));
  const [selectedTokoId, setSelectedTokoId] = useState<string>('all');

  const fetchAllData = async () => {
    const [k, s, t, m] = await Promise.all([
      getKejadianList(),
      getSaldoStokList(),
      getSaldoTagihanList(),
      getMitraList(),
    ]);
    return { k, s, t, m, rep: verifyDataIntegrity(k, s, t) };
  };

  const loadData = async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadError(null);

    try {
      const { k, s, t, m, rep } = await fetchAllData();
      setKejadianList(k);
      setSaldoStokList(s);
      setTagihanList(t);
      setMitraList(m);
      setAuditReport(rep);
      setLastAuditedTime(getWibDate().format('HH:mm:ss [WIB]'));
      setDimuat(true);
    } catch (e) {
      console.error(e);
      setLoadError(pesanGagalMuat('Data laporan'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { k, s, t, m, rep } = await fetchAllData();
        if (!active) return;
        setKejadianList(k);
        setSaldoStokList(s);
        setTagihanList(t);
        setMitraList(m);
        setAuditReport(rep);
        setLastAuditedTime(getWibDate().format('HH:mm:ss [WIB]'));
        setDimuat(true);
      } catch (e) {
        console.error(e);
        if (active) setLoadError(pesanGagalMuat('Data laporan'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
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

  /** Sheet laporan sesuai filter yang sedang tampil; sumber yang sama untuk Excel dan PDF. */
  const susunSheetAktif = () =>
    susunSheetLaporan({
      judulPeriode: formatPeriodTitle(),
      cakupan: cakupanLabel,
      isStoreFilterActive,
      dicetakPada: getWibDate().format('DD MMM YYYY HH:mm [WIB]'),
      summary,
      totalPiutangAktif,
      rekonToko: displayedMitraRekon,
      peringatanKadaluarsa: displayedExpiryAlerts,
      transaksi,
    });

  const unduhBerkas = (data: BlobPart, type: string, ext: string) => {
    const url = URL.createObjectURL(new Blob([data], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = namaFileLaporan(dateValue, isStoreFilterActive ? selectedTokoObj?.namaToko : undefined, ext);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportExcel = () => {
    setExportError(null);
    unduhBerkas(
      buatXlsx(susunSheetAktif()) as BlobPart,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'xlsx'
    );
  };

  const handleExportPdf = async () => {
    setMembuatPdf(true);
    setExportError(null);
    try {
      const pdf = await buatPdfLaporan(susunSheetAktif(), {
        judul: 'Laporan Keuangan & Rekonsiliasi Penjualan',
        periode: formatPeriodTitle(),
        cakupan: cakupanLabel,
        dicetakPada: getWibDate().format('DD MMM YYYY HH:mm [WIB]'),
      });
      unduhBerkas(pdf, 'application/pdf', 'pdf');
    } catch (e) {
      console.error(e);
      setExportError('PDF gagal dibuat. Coba lagi, atau gunakan tombol Cetak.');
    } finally {
      setMembuatPdf(false);
    }
  };

  // Memicu verifikasi audit trail secara manual dengan feedback visual
  const handleRunAudit = async () => {
    setAuditing(true);
    setJustAudited(false);
    setLoadError(null);

    try {
      // Delay ergonomis 600ms bersamaan dengan pengambilan data segar
      const [fetchedData] = await Promise.all([
        Promise.all([
          getKejadianList(),
          getSaldoStokList(),
          getSaldoTagihanList(),
        ]),
        new Promise((resolve) => setTimeout(resolve, 600)),
      ]);

      const [k, s, t] = fetchedData;
      setKejadianList(k);
      setSaldoStokList(s);
      setTagihanList(t);

      const rep = verifyDataIntegrity(k, s, t);
      setAuditReport(rep);
      setLastAuditedTime(getWibDate().format('HH:mm:ss [WIB]'));
      setJustAudited(true);

      setTimeout(() => {
        setJustAudited(false);
      }, 4000);
    } catch (e) {
      console.error(e);
      setLoadError(pesanGagalMuat('Data laporan'));
    } finally {
      setAuditing(false);
    }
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
  const cakupanLabel = isStoreFilterActive ? selectedTokoObj?.namaToko || '-' : 'Seluruh Bisnis (Agregat)';

  // Rincian transaksi periode (dipakai hasil cetak/PDF dan file Excel)
  const transaksi = rincianTransaksi(kejadianInPeriod);

  // ---------------- REKONSILIASI TAGIHAN TOKO MITRA (FR-62) ----------------
  const mitraRekonList = mitraList.map((m) => {
    // Kejadian periode aktif khusus toko ini
    const tokoEvtsInPeriod = kejadianInPeriod.filter((k) => k.tokoId === m.id);

    // Hak tagih terbentuk di periode ini (titip bayar awal + hitung ulang laku)
    const hakTagihPeriode = tokoEvtsInPeriod.reduce((acc, curr) => {
      if (curr.jenis === 'titip' && curr.modelBayar === 'bayar_di_awal') {
        return acc + (curr.nilaiSeharusnya || 0);
      }
      if (curr.jenis === 'hitung_ulang') {
        return acc + (curr.nilaiSeharusnya || 0);
      }
      return acc;
    }, 0);

    // Kas diterima di periode ini (bayar di muka saat titip + pelunasan pembayaran)
    const kasMasukPeriode = tokoEvtsInPeriod.reduce((acc, curr) => {
      if (curr.jenis === 'titip' && curr.modelBayar === 'bayar_di_awal') {
        return acc + (curr.nominalUang || 0);
      }
      if (curr.jenis === 'pembayaran') {
        return acc + (curr.nominalUang || 0);
      }
      return acc;
    }, 0);

    // Saldo kumulatif tagihan terbuka saat ini (ledger saldo_tagihan)
    const saldoToko = tagihanList.find((t) => t.tokoId === m.id);
    const tagihanTerbukaSaatIni = saldoToko ? saldoToko.tagihanTerbuka : 0;
    const totalNilaiSeharusnyaAllTime = saldoToko ? saldoToko.totalNilaiSeharusnya : 0;
    const totalUangDiterimaAllTime = saldoToko ? saldoToko.totalUangDiterima : 0;

    return {
      toko: m,
      hakTagihPeriode,
      kasMasukPeriode,
      tagihanTerbukaSaatIni,
      totalNilaiSeharusnyaAllTime,
      totalUangDiterimaAllTime,
    };
  });

  // Filter tampilan tabel rekonsiliasi sesuai selectedTokoId
  const displayedMitraRekon =
    selectedTokoId === 'all'
      ? mitraRekonList
      : mitraRekonList.filter((r) => r.toko.id === selectedTokoId);

  const totalHakTagihDisplayed = displayedMitraRekon.reduce((acc, r) => acc + r.hakTagihPeriode, 0);
  const totalKasMasukDisplayed = displayedMitraRekon.reduce((acc, r) => acc + r.kasMasukPeriode, 0);
  const totalPiutangTerbukaDisplayed = displayedMitraRekon.reduce((acc, r) => acc + r.tagihanTerbukaSaatIni, 0);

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
    <div className="space-y-6 pb-12 print:space-y-4 print:pb-0">
      {/* HEADER CETAK FORMAL (Hanya Tampil Saat Dicetak / Disimpan PDF) */}
      <div className="hidden print:block border-b-2 border-gray-900 pb-3 mb-6">
        <h1 className="text-xl font-black uppercase text-gray-900 tracking-wide">
          UMKM Snack Warisan Mandeh
        </h1>
        <p className="text-sm font-bold text-gray-700">Laporan Keuangan & Rekonsiliasi Penjualan</p>
        <p className="text-xs text-gray-500 mt-1">
          Periode: <span className="font-semibold">{formatPeriodTitle()}</span> | Cakupan:{' '}
          <span className="font-semibold">{cakupanLabel}</span> | Dicetak:{' '}
          <span className="font-semibold">{getWibDate().format('DD MMM YYYY HH:mm [WIB]')}</span>
        </p>
      </div>

      {/* HEADER INTERAKTIF (Disembunyikan Saat Print) */}
      <div className="print:hidden flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900">{FITUR.laporan.nama}</h1>
            <Badge variant="blue" size="sm">
              Snapshot Stabil WIB
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            Laporan deterministik berbasis harga saat transaksi, kebal terhadap perubahan katalog.
          </p>
        </div>

        {/* Tombol Aksi Kanan: Refresh, Cetak, Export PDF & Excel */}
        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadData(true)}
            disabled={refreshing || loading}
            className="flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-emerald-600' : ''}`} />
            <span>{refreshing ? 'Memperbarui...' : 'Refresh Data'}</span>
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={handlePrint}
            className="flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportPdf}
            disabled={!dimuat || membuatPdf}
            className="flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className={`w-3.5 h-3.5 text-rose-700 ${membuatPdf ? 'animate-pulse' : ''}`} />
            <span>{membuatPdf ? 'Membuat PDF...' : 'Export PDF'}</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            disabled={!dimuat}
            className="flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>Export Excel</span>
          </Button>
        </div>
      </div>

      {exportError && (
        <div className="print:hidden p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 font-medium">
          {exportError}
        </div>
      )}

      {/* FILTER BAR GANDA: WAKTU & TOKO (Disembunyikan Saat Print) */}
      <Card className="print:hidden p-3.5 space-y-3 bg-white border-gray-200 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
          {/* Filter Tipe Periode & Navigasi Tanggal Cepat */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Tab Harian, Bulanan, Tahunan */}
            <div className="flex items-center bg-gray-100 p-1 rounded-xl">
              {(['daily', 'monthly', 'yearly'] as const).map((type) => (
                <button
                  key={type}
                  onClick={() => handlePeriodTypeChange(type)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all cursor-pointer ${periodType === type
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
                className="p-1 rounded-lg hover:bg-gray-200 text-gray-600 transition-colors cursor-pointer"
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
                className="p-1 rounded-lg hover:bg-gray-200 text-gray-600 transition-colors cursor-pointer"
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
              className="w-full md:w-64 px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-200 cursor-pointer"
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
              className="text-[11px] font-bold text-blue-700 underline hover:text-blue-900 shrink-0 cursor-pointer"
            >
              Reset ke Semua Toko
            </button>
          </div>
        )}
      </Card>

      {/* WIDGET STATUS INTEGRITAS BUKU KAS & STOK (PRD Kriteria 6) */}
      {auditReport && (
      <Card
        className={`p-4 shadow-xs transition-all border ${auditReport?.isSynchronized
            ? 'bg-gradient-to-r from-emerald-50/60 to-white border-emerald-200'
            : auditReport
              ? 'bg-gradient-to-r from-rose-50/80 to-white border-rose-300'
              : 'bg-white border-gray-200'
          }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div
              className={`p-2.5 rounded-xl shrink-0 ${auditReport?.isSynchronized ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                }`}
            >
              {auditReport?.isSynchronized ? (
                <ShieldCheck className="w-6 h-6" />
              ) : (
                <ShieldAlert className="w-6 h-6" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-gray-900">
                  Audit Trail & Integritas Data (PRD Kriteria 6)
                </h2>
                <Badge variant={auditReport?.isSynchronized ? 'green' : 'red'} size="sm">
                  {auditReport?.isSynchronized ? 'Sinkron 100%' : 'Ada Selisih!'}
                </Badge>
                {justAudited && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-100/90 border border-emerald-300 px-2 py-0.5 rounded-full transition-all animate-pulse">
                    <CheckCircle className="w-3 h-3 text-emerald-600" />
                    Audit Selesai
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                {auditReport?.isSynchronized
                  ? `Seluruh saldo stok (${auditReport.totalStokAudited} batch/lokasi) & piutang (${auditReport.totalTagihanAudited} toko) tepat identik dengan rekam jejak ${auditReport.totalKejadianCount} catatan kejadian.`
                  : auditReport
                    ? `Ditemukan ${auditReport.discrepancies.length} selisih antara saldo aktual dan rekaman kejadian!`
                    : 'Audit integritas belum dijalankan.'}
              </p>
              {lastAuditedTime && (
                <div className="flex items-center gap-1.5 text-[11px] text-gray-400 mt-1">
                  <span>Terakhir diverifikasi:</span>
                  <span className="font-semibold text-gray-700 bg-gray-100 px-1.5 py-0.5 rounded text-[10px]">
                    {lastAuditedTime}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto print:hidden">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRunAudit}
              disabled={auditing}
              className="cursor-pointer text-xs flex items-center gap-1.5 transition-transform active:scale-95"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${auditing ? 'animate-spin text-emerald-600' : ''}`} />
              <span>{auditing ? 'Memverifikasi...' : 'Audit Ulang Data'}</span>
            </Button>
          </div>
        </div>

        {/* Jika terdeteksi selisih / anomali */}
        {auditReport && !auditReport.isSynchronized && auditReport.discrepancies.length > 0 && (
          <div className="mt-3 pt-3 border-t border-rose-200/60 space-y-1.5">
            <span className="text-xs font-bold text-rose-800 uppercase tracking-wider">
              Daftar Anomali / Inkonsistensi Saldo:
            </span>
            <div className="divide-y divide-rose-100 max-h-40 overflow-y-auto print:max-h-none print:overflow-visible">
              {auditReport.discrepancies.map((d, idx) => (
                <div key={idx} className="py-1.5 text-xs flex items-center justify-between">
                  <span className="text-rose-900 font-medium">{d.description}</span>
                  <Badge variant="red" size="sm">
                    Selisih: {d.diff > 0 ? `+${d.diff}` : d.diff}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
      )}

      {/* KONTEN LAPORAN UTAMA */}
      {(!dimuat || loadError) && (
        <KontenDimuat
          dimuat={dimuat}
          error={loadError}
          teksMemuat="Menghitung laporan…"
          onCobaLagi={() => loadData(dimuat)}
        >
          {null}
        </KontenDimuat>
      )}
      {!dimuat ? null : (
        <div className="space-y-6">
          {/* 1. METRIK ARUS KAS BERSIH (SUMMARY CARDS) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Pemasukan Kas Riil */}
            <Card className="p-4 bg-gradient-to-br from-emerald-50/70 to-white border-emerald-100 shadow-xs">
              <div className="flex items-center justify-between text-emerald-800">
                <span className="text-xs font-bold uppercase tracking-wider">Pemasukan Kas Riil</span>
                <TrendingUp className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-black text-emerald-700 mt-2">
                {formatRupiah(summary.totalPemasukanKas)}
              </p>
              <p className="text-[11px] text-gray-500 mt-1">Uang fisik tunai / transfer masuk</p>
            </Card>

            {/* Pengeluaran Operasional */}
            <Card className="p-4 bg-gradient-to-br from-rose-50/70 to-white border-rose-100 shadow-xs">
              <div className="flex items-center justify-between text-rose-800">
                <span className="text-xs font-bold uppercase tracking-wider">Pengeluaran Operasional</span>
                <TrendingDown className="w-4 h-4 text-rose-600" />
              </div>
              <p className="text-2xl font-black text-rose-700 mt-2">
                {formatRupiah(summary.totalPengeluaran)}
              </p>
              <p className="text-[11px] text-gray-500 mt-1">
                {isStoreFilterActive ? 'Umum usaha (disaring keluar)' : 'Bahan baku, bensin, kemasan, dll'}
              </p>
            </Card>

            {/* Arus Kas Bersih */}
            <Card
              className={`p-4 border shadow-xs ${summary.arusKasBersih >= 0
                  ? 'bg-gradient-to-br from-emerald-50/70 to-white border-emerald-200'
                  : 'bg-gradient-to-br from-rose-50/70 to-white border-rose-200'
                }`}
            >
              <div className="flex items-center justify-between text-gray-800">
                <span className="text-xs font-bold uppercase tracking-wider">Arus Kas Bersih</span>
                <DollarSign className="w-4 h-4 text-gray-600" />
              </div>
              <p
                className={`text-2xl font-black mt-2 ${summary.arusKasBersih >= 0 ? 'text-emerald-800' : 'text-rose-800'
                  }`}
              >
                {formatRupiah(summary.arusKasBersih)}
              </p>
              <p className="text-[11px] text-gray-500 mt-1">Pemasukan kas dikurangi pengeluaran</p>
            </Card>
          </div>

          {/* 2. REKONSILIASI PIUTANG TOKO & ESTIMASI OMZET */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Card className="p-4 bg-white border-gray-200 shadow-xs">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-gray-500 uppercase tracking-wider block">
                    Hak Tagih Terbentuk (Periode Ini)
                  </span>
                  <p className="text-xl font-black text-gray-900 mt-1">
                    {formatRupiah(summary.totalNilaiSeharusnya)}
                  </p>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    Omzet hak tagih dari snack terjual/dititipkan di periode ini
                  </p>
                </div>
                <div className="p-2.5 bg-gray-50 rounded-xl text-gray-600">
                  <ShoppingBag className="w-5 h-5" />
                </div>
              </div>
            </Card>

            <Card className="p-4 bg-white border-gray-200 shadow-xs">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-gray-500 uppercase tracking-wider block">
                    {isStoreFilterActive
                      ? `Piutang Terbuka (${selectedTokoObj?.namaToko})`
                      : 'Total Piutang Belum Lunas (Seluruh Toko)'}
                  </span>
                  <p className="text-xl font-black text-amber-700 mt-1">
                    {formatRupiah(totalPiutangAktif)}
                  </p>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    Saldo uang yang masih harus ditagih dari toko mitra
                  </p>
                </div>
                <div className="p-2.5 bg-amber-50 rounded-xl text-amber-700">
                  <Building className="w-5 h-5" />
                </div>
              </div>
            </Card>
          </div>

          {/* 3A. ANALITIK PRODUK TERLARIS */}
          <Card className="space-y-3 shadow-xs">
            <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-emerald-700" />
                <h2 className="text-base font-bold text-gray-900">
                  Penjualan Varian Snack Terlaris
                </h2>
              </div>
              <Badge variant="blue" size="sm">
                Total: {summary.totalQtyTerjual} Bungkus Terjual
              </Badge>
            </div>

            {summary.produkTerjual.length === 0 ? (
              <p className="text-xs text-gray-400 py-6 text-center">
                Belum ada transaksi penjualan atau penitipan lunas pada periode ini.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-gray-100 text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                      <th className="pb-2">Peringkat & Varian Snack</th>
                      <th className="pb-2 text-right">Kuantitas Terjual</th>
                      <th className="pb-2 text-right pr-2">Total Omzet</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {summary.produkTerjual.map((item, idx) => (
                      <tr key={item.namaItem} className="hover:bg-gray-50/70 transition-colors">
                        <td className="py-3 font-semibold text-gray-900">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-extrabold ${idx === 0
                                  ? 'bg-amber-100 text-amber-800'
                                  : idx === 1
                                    ? 'bg-gray-200 text-gray-700'
                                    : idx === 2
                                      ? 'bg-orange-100 text-orange-800'
                                      : 'bg-gray-100 text-gray-500'
                                }`}
                            >
                              {idx + 1}
                            </span>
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

          {/* 3B. TABEL REKONSILIASI TAGIHAN TOKO MITRA (FR-62) */}
          <Card className="space-y-3 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-gray-100 pb-2.5 gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Store className="w-4 h-4 text-emerald-700" />
                  <h2 className="text-base font-bold text-gray-900">
                    Rekonsiliasi Piutang & Tagihan Toko Mitra (FR-62)
                  </h2>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  Perbandingan nilai hak tagih terbentuk vs kas diterima pada periode ini, serta sisa saldo tagihan terbuka saat ini.
                </p>
              </div>

              <Badge variant={totalPiutangTerbukaDisplayed > 0 ? 'yellow' : 'green'} size="sm">
                Total Piutang: {formatRupiah(totalPiutangTerbukaDisplayed)}
              </Badge>
            </div>

            {displayedMitraRekon.length === 0 ? (
              <p className="text-xs text-gray-400 py-6 text-center">
                Tidak ada data mitra toko yang sesuai.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-gray-100 text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                      <th className="pb-2">Toko Mitra</th>
                      <th className="pb-2">Model Bayar</th>
                      <th className="pb-2 text-right">Hak Tagih Periode Ini</th>
                      <th className="pb-2 text-right">Kas Masuk Periode Ini</th>
                      <th className="pb-2 text-right">Sisa Tagihan Terbuka</th>
                      <th className="pb-2 text-right print:hidden">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {displayedMitraRekon.map(
                      ({ toko, hakTagihPeriode, kasMasukPeriode, tagihanTerbukaSaatIni }) => (
                        <tr key={toko.id} className="hover:bg-gray-50/70 transition-colors">
                          <td className="py-2.5 font-bold text-gray-900">
                            <div>{toko.namaToko}</div>
                            <div className="text-[10px] text-gray-400 font-normal">
                              {toko.alamat || '-'}
                            </div>
                          </td>
                          <td className="py-2.5">
                            <Badge
                              variant={toko.modelBayarBawaan === 'bayar_di_awal' ? 'blue' : 'gray'}
                              size="sm"
                            >
                              {toko.modelBayarBawaan === 'bayar_di_awal' ? 'Bayar di Awal' : 'Sesuai Laku'}
                            </Badge>
                          </td>
                          <td className="py-2.5 text-right font-semibold text-gray-800">
                            {formatRupiah(hakTagihPeriode)}
                          </td>
                          <td className="py-2.5 text-right font-semibold text-emerald-700">
                            {formatRupiah(kasMasukPeriode)}
                          </td>
                          <td className="py-2.5 text-right">
                            {tagihanTerbukaSaatIni < 0 ? (
                              <span className="font-extrabold text-emerald-700">
                                Saldo Lebih {formatRupiah(Math.abs(tagihanTerbukaSaatIni))}
                              </span>
                            ) : (
                              <span
                                className={`font-extrabold ${
                                  tagihanTerbukaSaatIni > 0 ? 'text-amber-700' : 'text-gray-500'
                                }`}
                              >
                                {formatRupiah(tagihanTerbukaSaatIni)}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 text-right print:hidden">
                            <Link
                              href={`/mitra/${toko.id}`}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                            >
                              <span>Detail</span>
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                          </td>
                        </tr>
                      )
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-gray-200 font-bold bg-gray-50/50">
                      <td className="py-2.5 font-bold text-gray-900" colSpan={2}>
                        Total ({displayedMitraRekon.length} Toko)
                      </td>
                      <td className="py-2.5 text-right font-black text-gray-900">
                        {formatRupiah(totalHakTagihDisplayed)}
                      </td>
                      <td className="py-2.5 text-right font-black text-emerald-800">
                        {formatRupiah(totalKasMasukDisplayed)}
                      </td>
                      <td className="py-2.5 text-right font-black text-amber-800">
                        {formatRupiah(totalPiutangTerbukaDisplayed)}
                      </td>
                      <td className="print:hidden"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </Card>

          {/* 4. DUA KOLOM: PENGELUARAN & BARANG TERBUANG */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Rincian Pengeluaran Per Kategori */}
            <Card className="space-y-3 shadow-xs">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
                <h2 className="text-base font-bold text-gray-900">Rincian Pengeluaran</h2>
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
                  <div className="divide-y divide-gray-100 max-h-48 overflow-y-auto print:max-h-none print:overflow-visible">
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

          {/* 6. RINCIAN TRANSAKSI (Hanya Tampil Saat Dicetak / Disimpan PDF) */}
          <div className="hidden print:block break-before-page">
            <h2 className="text-base font-bold text-gray-900 border-b border-gray-300 pb-1.5 mb-2">
              Rincian Transaksi ({transaksi.length} baris)
            </h2>
            {transaksi.length === 0 ? (
              <p className="text-xs text-gray-500">Tidak ada transaksi pada periode ini.</p>
            ) : (
              <table className="w-full text-[10px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-400 font-bold text-gray-700">
                    <th className="py-1 pr-1">Tanggal</th>
                    <th className="py-1 pr-1">Jenis</th>
                    <th className="py-1 pr-1">Toko</th>
                    <th className="py-1 pr-1">Barang / Kategori</th>
                    <th className="py-1 pr-1 text-right">Jml</th>
                    <th className="py-1 pr-1 text-right">Laku / Sisa</th>
                    <th className="py-1 pr-1 text-right">Harga</th>
                    <th className="py-1 pr-1 text-right">Nilai Tagih</th>
                    <th className="py-1 pr-1 text-right">Uang Masuk</th>
                    <th className="py-1 text-right">Uang Keluar</th>
                  </tr>
                </thead>
                <tbody>
                  {transaksi.map((t, idx) => (
                    <tr key={idx} className="border-b border-gray-200 break-inside-avoid align-top">
                      <td className="py-1 pr-1 whitespace-nowrap">{formatDateIndo(t.tanggalWib)}</td>
                      <td className="py-1 pr-1">{t.jenis}</td>
                      <td className="py-1 pr-1">{t.toko}</td>
                      <td className="py-1 pr-1">
                        {t.barang}
                        {t.tujuanSisa && <span className="text-gray-500"> (sisa {t.tujuanSisa})</span>}
                      </td>
                      <td className="py-1 pr-1 text-right">{t.qty ?? ''}</td>
                      <td className="py-1 pr-1 text-right">
                        {t.qtyLaku !== null || t.qtySisa !== null ? `${t.qtyLaku ?? 0} / ${t.qtySisa ?? 0}` : ''}
                      </td>
                      <td className="py-1 pr-1 text-right whitespace-nowrap">{t.harga ? formatRupiah(t.harga) : ''}</td>
                      <td className="py-1 pr-1 text-right whitespace-nowrap">{t.nilaiTagih ? formatRupiah(t.nilaiTagih) : ''}</td>
                      <td className="py-1 pr-1 text-right whitespace-nowrap">{t.uangMasuk ? formatRupiah(t.uangMasuk) : ''}</td>
                      <td className="py-1 text-right whitespace-nowrap">{t.uangKeluar ? formatRupiah(t.uangKeluar) : ''}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-gray-400 font-bold">
                    <td className="py-1" colSpan={7}>Total</td>
                    <td className="py-1 pr-1 text-right whitespace-nowrap">
                      {formatRupiah(transaksi.reduce((a, t) => a + (t.nilaiTagih || 0), 0))}
                    </td>
                    <td className="py-1 pr-1 text-right whitespace-nowrap">
                      {formatRupiah(transaksi.reduce((a, t) => a + (t.uangMasuk || 0), 0))}
                    </td>
                    <td className="py-1 text-right whitespace-nowrap">
                      {formatRupiah(transaksi.reduce((a, t) => a + (t.uangKeluar || 0), 0))}
                    </td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
