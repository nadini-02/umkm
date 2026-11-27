'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  getSaldoTagihanList,
  getSaldoStokList,
  getKejadianList,
  getMitraList,
} from '@/lib/services/storageService';
import { detectExpiryAlerts, ExpiryAlertItem } from '@/lib/services/reportService';
import { SaldoTagihan, SaldoStok, Kejadian, Mitra } from '@/types';
import { formatRupiah } from '@/lib/utils/currency';
import { getWibDate, formatDateIndo } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { KontenDimuat, pesanGagalMuat } from '@/components/ui/AlurTransaksi';
import { FITUR, LABEL_KEJADIAN } from '@/lib/istilah';
import { kejadianEfektif } from '@/lib/services/koreksi';
import {
  PackagePlus,
  Calculator,
  RefreshCw,
  Wallet,
  AlertTriangle,
  Layers,
  TrendingUp,
  Receipt,
  ArrowUpRight,
  ArrowDownLeft,
  MessageCircle,
  Clock,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
} from 'lucide-react';

function getWhatsAppReminderUrl(phone: string, storeName: string, tagihan: number): string {
  let clean = phone.replace(/\D/g, '');
  if (clean.startsWith('0')) clean = '62' + clean.slice(1);
  else if (clean.startsWith('8')) clean = '62' + clean;
  const text = encodeURIComponent(
    `Halo ${storeName}, kami dari Warisan Mandeh mengonfirmasi saldo tagihan titipan snack saat ini sebesar ${formatRupiah(tagihan)}. Mohon konfirmasinya ya. Terima kasih!`
  );
  return `https://wa.me/${clean}?text=${text}`;
}

/** Sapaan menurut jam WIB: pagi 04–10, siang 11–14, sore 15–17, selain itu malam. */
function sapaanWaktu(jam: number): string {
  if (jam >= 4 && jam <= 10) return 'pagi';
  if (jam >= 11 && jam <= 14) return 'siang';
  if (jam >= 15 && jam <= 17) return 'sore';
  return 'malam';
}

export default function DashboardPage() {
  const [tagihanList, setTagihanList] = useState<SaldoTagihan[]>([]);
  const [saldoStokList, setSaldoStokList] = useState<SaldoStok[]>([]);
  const [kejadianList, setKejadianList] = useState<Kejadian[]>([]);
  const [mitraList, setMitraList] = useState<Mitra[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dimuat, setDimuat] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showExpiryDetails, setShowExpiryDetails] = useState(false);

  /** Ambil data dari server; state baru diubah setelah data (atau kegagalan) datang. */
  const ambilData = async (): Promise<() => void> => {
    try {
      const [t, s, k, m] = await Promise.all([
        getSaldoTagihanList(),
        getSaldoStokList(),
        getKejadianList(),
        getMitraList(),
      ]);
      return () => {
        setTagihanList(t);
        setSaldoStokList(s);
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
        setLoadError(pesanGagalMuat('Ringkasan tagihan, stok, dan kas'));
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

  // Metrik Utama
  const totalTagihanTerbuka = tagihanList.reduce((acc, curr) => acc + curr.tagihanTerbuka, 0);
  const totalStokGudang = saldoStokList
    .filter((s) => s.lokasiId === 'gudang')
    .reduce((acc, curr) => acc + curr.jumlah, 0);
  const totalStokDititip = saldoStokList
    .filter((s) => s.lokasiId !== 'gudang')
    .reduce((acc, curr) => acc + curr.jumlah, 0);

  const expiryAlerts: ExpiryAlertItem[] = detectExpiryAlerts(saldoStokList, mitraList);
  const expiredCount = expiryAlerts.filter((a) => a.status === 'expired').length;
  const nearExpiryCount = expiryAlerts.filter((a) => a.status === 'near_expiry').length;

  // Kas Masuk & Pengeluaran Bulan Ini (WIB)
  const currentMonthWib = getWibDate().format('YYYY-MM');
  const kejadianBulanIni = kejadianEfektif(kejadianList).filter((k) => k.bulanWib === currentMonthWib);
  const totalKasMasukBulanIni = kejadianBulanIni
    .filter((k) => k.jenis === 'pembayaran' || (k.jenis === 'titip' && k.nominalUang > 0))
    .reduce((acc, curr) => acc + curr.nominalUang, 0);

  const totalPengeluaranBulanIni = kejadianBulanIni
    .filter((k) => k.jenis === 'pengeluaran')
    .reduce((acc, curr) => acc + curr.nominalUang, 0);

  const arusKasBersihBulanIni = totalKasMasukBulanIni - totalPengeluaranBulanIni;

  // Toko dengan piutang aktif diurutkan dari piutang tertinggi
  const tokoDenganPiutang = tagihanList
    .filter((t) => t.tagihanTerbuka > 0)
    .sort((a, b) => b.tagihanTerbuka - a.tagihanTerbuka);

  // Ringkasan tugas hari ini untuk pembuka; bagian bernilai 0 tidak ditampilkan.
  const tugasHariIni: { kunci: string; teks: string; warna: string; href?: string }[] = [];
  if (tokoDenganPiutang.length > 0)
    tugasHariIni.push({
      kunci: 'tagihan',
      teks: `${tokoDenganPiutang.length} toko menunggu ditagih`,
      warna: 'text-amber-900',
      href: '#tagihan',
    });
  if (expiredCount > 0)
    tugasHariIni.push({ kunci: 'lewat', teks: `${expiredCount} batch sudah kadaluarsa`, warna: 'text-red-700' });
  if (nearExpiryCount > 0)
    tugasHariIni.push({ kunci: 'hampir', teks: `${nearExpiryCount} batch hampir kadaluarsa`, warna: 'text-amber-800' });

  const bukaPeringatanKadaluarsa = () => {
    setShowExpiryDetails(true);
    requestAnimationFrame(() =>
      document.getElementById('peringatan-kadaluarsa')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    );
  };

  // Map mitra untuk detail kontak
  const mitraMap = new Map<string, Mitra>();
  mitraList.forEach((m) => mitraMap.set(m.id, m));

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {/* Pembuka: sapaan + ringkasan tugas hari ini */}
      <div className="flex items-start justify-between gap-3 bg-white p-4 sm:p-5 rounded-2xl border border-gray-100 shadow-sm">
        <div className="min-w-0 space-y-1">
          <p className="text-sm text-gray-600">
            Selamat {sapaanWaktu(getWibDate().hour())} ·{' '}
            {formatDateIndo(getWibDate().toDate(), 'dddd, DD MMMM YYYY')}
          </p>
          <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">
            Selamat datang, Owner!
          </h1>
          {!loadError && (
            <p className="text-sm text-gray-700" aria-live="polite">
              {!dimuat ? (
                <span className="text-gray-500">Menyiapkan ringkasan hari ini…</span>
              ) : tugasHariIni.length === 0 ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Semua beres — tidak ada tagihan tertunda atau barang kadaluarsa.
                </span>
              ) : (
                tugasHariIni.map((t, i) => (
                  <React.Fragment key={t.kunci}>
                    {i > 0 && <span className="text-gray-400"> · </span>}
                    {t.href ? (
                      <a
                        href={t.href}
                        className={`font-semibold underline underline-offset-2 ${t.warna}`}
                      >
                        {t.teks}
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={bukaPeringatanKadaluarsa}
                        className={`font-semibold underline underline-offset-2 ${t.warna}`}
                      >
                        {t.teks}
                      </button>
                    )}
                  </React.Fragment>
                ))
              )}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => loadData(true)}
            disabled={refreshing || loading}
            aria-label="Refresh Data"
            className="p-2 rounded-xl bg-gray-50 border border-gray-200 text-gray-600 hover:text-emerald-700 hover:bg-emerald-50 transition-colors disabled:opacity-50 min-h-[44px] min-w-[44px] flex items-center justify-center"
            title="Muat ulang data terbaru"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-emerald-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* SHORTCUT AKSI OPERASIONAL LAPANGAN (HP-FIRST ERGONOMIC BUTTONS) */}
      <div>
        <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2.5 px-0.5">
          Aksi Cepat Lapangan
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {/* Titip Barang */}
          <Link href="/titip" className="group">
            <div className="h-full min-h-[96px] p-3.5 rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-700 text-white shadow-sm hover:shadow-md transition-all active:scale-95 flex flex-col justify-between border border-emerald-600">
              <div className="flex items-center justify-between">
                <div className="p-2 bg-white/20 rounded-xl backdrop-blur-sm">
                  <PackagePlus className="w-5 h-5 text-white" />
                </div>
                <ArrowUpRight className="w-4 h-4 opacity-75 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
              <div>
                <p className="text-sm font-extrabold leading-tight">{FITUR.titip.nama}</p>
                <p className="text-[11px] text-emerald-100 mt-0.5">Antar barang ke toko</p>
              </div>
            </div>
          </Link>

          {/* Hitung Ulang */}
          <Link href="/hitung-ulang" className="group">
            <div className="h-full min-h-[96px] p-3.5 rounded-2xl bg-white border border-teal-200 text-gray-900 shadow-sm hover:border-teal-400 hover:shadow-md transition-all active:scale-95 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div className="p-2 bg-teal-50 rounded-xl">
                  <Calculator className="w-5 h-5 text-teal-700" />
                </div>
                <ArrowUpRight className="w-4 h-4 text-teal-600 opacity-75 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-gray-900 leading-tight">{FITUR.hitungUlang.nama}</p>
                <p className="text-[11px] text-gray-500 mt-0.5">Sesuai laku di rak</p>
              </div>
            </div>
          </Link>

          {/* Tarik & Ganti */}
          <Link href="/tarik-ganti" className="group">
            <div className="h-full min-h-[96px] p-3.5 rounded-2xl bg-white border border-blue-200 text-gray-900 shadow-sm hover:border-blue-400 hover:shadow-md transition-all active:scale-95 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div className="p-2 bg-blue-50 rounded-xl">
                  <RefreshCw className="w-5 h-5 text-blue-700" />
                </div>
                <ArrowUpRight className="w-4 h-4 text-blue-600 opacity-75 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-gray-900 leading-tight">{FITUR.tarikGanti.nama}</p>
                <p className="text-[11px] text-gray-500 mt-0.5">Tukar kadaluarsa</p>
              </div>
            </div>
          </Link>

          {/* Terima Bayar */}
          <Link href="/pembayaran" className="group">
            <div className="h-full min-h-[96px] p-3.5 rounded-2xl bg-white border border-amber-200 text-gray-900 shadow-sm hover:border-amber-400 hover:shadow-md transition-all active:scale-95 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div className="p-2 bg-amber-50 rounded-xl">
                  <Wallet className="w-5 h-5 text-amber-700" />
                </div>
                <ArrowUpRight className="w-4 h-4 text-amber-600 opacity-75 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-gray-900 leading-tight">{FITUR.pembayaran.nama}</p>
                <p className="text-[11px] text-gray-500 mt-0.5">Catat uang kas toko</p>
              </div>
            </div>
          </Link>
        </div>
      </div>

      <KontenDimuat
        dimuat={dimuat}
        error={loadError}
        teksMemuat="Memuat ringkasan tagihan, stok, dan kas…"
        onCobaLagi={() => loadData(dimuat)}
      >
      {/* PERINGATAN KADALUARSA INTERAKTIF (JIKA ADA <= 14 HARI) */}
      {(expiredCount > 0 || nearExpiryCount > 0) && (
        <div id="peringatan-kadaluarsa" className="scroll-mt-20 p-4 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300/80 rounded-2xl shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-amber-500 text-white rounded-xl shrink-0 mt-0.5">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <p className="font-extrabold text-sm text-amber-950">
                  Peringatan Kadaluarsa: {expiredCount > 0 ? `${expiredCount} batch kadaluarsa, ` : ''}
                  {nearExpiryCount} batch mendekati kadaluarsa (&le; 14 hari)
                </p>
                <p className="text-xs text-amber-800 mt-0.5">
                  Segera lakukan penukaran di toko mitra atau prioritaskan pengiriman dari gudang.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
              <button
                onClick={() => setShowExpiryDetails(!showExpiryDetails)}
                className="px-3 py-2 bg-white text-amber-900 font-bold text-xs rounded-xl border border-amber-300 hover:bg-amber-100/60 transition-colors flex items-center gap-1.5 min-h-[44px]"
              >
                <span>{showExpiryDetails ? 'Tutup Rincian' : `Lihat Rincian (${expiryAlerts.length})`}</span>
                {showExpiryDetails ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Rincian Batch yang Perlu Tindakan */}
          {showExpiryDetails && (
            <div className="pt-3 border-t border-amber-200/80 space-y-2">
              <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                {expiryAlerts.map((item, idx) => {
                  const matchingStok = saldoStokList.find((s) => s.batchId === item.batchId);
                  const isStore = matchingStok && matchingStok.lokasiId !== 'gudang';

                  return (
                    <div
                      key={idx}
                      className="p-3 bg-white rounded-xl border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-black px-2 py-0.5 rounded text-[10px] ${
                              item.status === 'expired'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {item.status === 'expired'
                              ? `KADALUARSA (${Math.abs(item.sisaHari)} hari lalu)`
                              : `SISA ${item.sisaHari} HARI`}
                          </span>
                          <span className="font-mono text-gray-500 text-[10px]">[{item.batchId}]</span>
                        </div>
                        <p className="font-bold text-gray-900 text-sm">{item.namaItem}</p>
                        <p className="text-gray-500 text-[11px]">
                          Lokasi: <span className="font-semibold text-gray-700">{item.lokasiNama}</span> • Jumlah:{' '}
                          <span className="font-bold text-gray-900">{item.jumlah} bks</span> • Exp:{' '}
                          {formatDateIndo(item.tglKadaluarsa)}
                        </p>
                      </div>

                      <div className="self-end sm:self-auto shrink-0">
                        {isStore ? (
                          <Link href={`/tarik-ganti?tokoId=${matchingStok.lokasiId}&batchLamaId=${item.batchId}`}>
                            <Button size="sm" variant="outline" className="text-xs bg-amber-50 text-amber-900 border-amber-300 min-h-[38px]">
                              {FITUR.tarikGanti.nama}
                            </Button>
                          </Link>
                        ) : (
                          <Link href={`/titip?batchId=${item.batchId}`}>
                            <Button size="sm" variant="outline" className="text-xs bg-emerald-50 text-emerald-800 border-emerald-300 min-h-[38px]">
                              {FITUR.titip.nama}
                            </Button>
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* STATISTIK RINGKAS 3 KARTU UTAMA */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Total Tagihan Terbuka (Piutang) */}
        <Card className="border-amber-200 bg-gradient-to-br from-amber-50/70 via-white to-white shadow-sm p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                Total Tagihan Terbuka
              </span>
              <span className="p-1.5 bg-amber-100 text-amber-800 rounded-lg">
                <Receipt className="w-4 h-4" />
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-amber-950 mt-2 tracking-tight">
              {formatRupiah(totalTagihanTerbuka)}
            </p>
            <p className="text-xs text-amber-800/80 mt-1">
              Piutang aktif dari {tokoDenganPiutang.length} toko mitra
            </p>
          </div>

          <div className="flex items-center justify-between text-xs text-amber-800 mt-4 pt-3 border-t border-amber-100">
            <span className="text-[11px] text-gray-500">Siap ditagih kasir</span>
            <Link
              href="/pembayaran"
              className="font-bold underline text-amber-800 hover:text-amber-950 flex items-center gap-1 min-h-[36px]"
            >
              Terima Kas <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </Card>

        {/* Posisi Stok Fisik */}
        <Card className="border-gray-200 bg-white shadow-sm p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                Posisi Stok Fisik
              </span>
              <span className="p-1.5 bg-gray-100 text-gray-700 rounded-lg">
                <Layers className="w-4 h-4" />
              </span>
            </div>
            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
                {totalStokGudang + totalStokDititip}
              </span>
              <span className="text-xs text-gray-500 font-semibold">bungkus total</span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-gray-100 grid grid-cols-2 gap-2 text-xs">
            <div className="bg-emerald-50/60 p-2 rounded-xl border border-emerald-100">
              <span className="text-emerald-700 block text-[10px] font-bold">Gudang Pusat</span>
              <span className="font-extrabold text-emerald-900 text-sm">{totalStokGudang} bks</span>
            </div>
            <div className="bg-blue-50/60 p-2 rounded-xl border border-blue-100">
              <span className="text-blue-700 block text-[10px] font-bold">Dititip di Toko</span>
              <span className="font-extrabold text-blue-900 text-sm">{totalStokDititip} bks</span>
            </div>
          </div>
        </Card>

        {/* Arus Kas Bulan Ini */}
        <Card className="border-emerald-200 bg-gradient-to-br from-emerald-50/50 via-white to-white shadow-sm p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                Arus Kas Bulan Ini (WIB)
              </span>
              <span className="p-1.5 bg-emerald-100 text-emerald-800 rounded-lg">
                <TrendingUp className="w-4 h-4" />
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-emerald-800 mt-2 tracking-tight">
              {formatRupiah(arusKasBersihBulanIni)}
            </p>
            <p className="text-xs text-gray-500 mt-1">
              Surplus bersih setelah dipotong pengeluaran
            </p>
          </div>

          <div className="flex items-center justify-between text-xs text-gray-600 mt-4 pt-3 border-t border-emerald-100">
            <div className="space-y-0.5">
              <span className="text-[10px] text-gray-400 block">
                Masuk: +{formatRupiah(totalKasMasukBulanIni)}
              </span>
              <span className="text-[10px] text-gray-400 block">
                Biaya: -{formatRupiah(totalPengeluaranBulanIni)}
              </span>
            </div>
            <Link
              href="/laporan"
              className="text-emerald-700 font-bold hover:underline flex items-center gap-1 min-h-[36px]"
            >
              Laporan <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </Card>
      </div>

      {/* DUA KOLOM: TAGIHAN TOKO MITRA & TRANSAKSI TERAKHIR */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Toko Mitra dengan Tagihan Terbuka */}
        <Card id="tagihan" className="scroll-mt-20 p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-gray-100 pb-3">
            <div>
              <h2 className="text-base font-extrabold text-gray-900">Tagihan Terbuka Mitra</h2>
              <p className="text-xs text-gray-500">Toko yang perlu ditagih atau diselesaikan pembayarannya</p>
            </div>
            <Link href="/mitra" className="text-xs font-bold text-emerald-700 hover:underline">
              Kelola Mitra
            </Link>
          </div>

          {tokoDenganPiutang.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-gray-900">Semua Tagihan Lunas</h3>
              <p className="text-xs text-gray-400 max-w-xs mx-auto">
                Alhamdulillah, tidak ada tagihan terbuka yang tertunda. Semua toko telah menyelesaikan pembayaran.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100 max-h-[380px] overflow-y-auto pr-1 space-y-1">
              {tokoDenganPiutang.map((toko) => {
                const mitraData = mitraMap.get(toko.tokoId);
                const hasPhone = Boolean(mitraData?.kontak);

                return (
                  <div
                    key={toko.tokoId}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-gray-50/80 rounded-xl px-2.5 transition-colors"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/mitra/${toko.tokoId}`}
                          className="font-bold text-gray-900 text-sm hover:text-emerald-700 transition-colors"
                        >
                          {toko.namaToko}
                        </Link>
                        {mitraData?.modelBayarBawaan && (
                          <span className="text-[10px] font-semibold text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                            {mitraData.modelBayarBawaan === 'bayar_di_awal' ? 'Bayar Awal' : 'Sesuai Laku'}
                          </span>
                        )}
                      </div>
                      <p className="text-gray-400 text-[11px]">
                        Total hak tagih: {formatRupiah(toko.totalNilaiSeharusnya)} • Terbayar:{' '}
                        {formatRupiah(toko.totalUangDiterima)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                      <div className="text-right mr-1">
                        <p className="font-extrabold text-amber-800 text-sm">
                          {formatRupiah(toko.tagihanTerbuka)}
                        </p>
                        <span className="text-[10px] text-gray-400">Belum dibayar</span>
                      </div>

                      {hasPhone && (
                        <a
                          href={getWhatsAppReminderUrl(mitraData!.kontak, toko.namaToko, toko.tagihanTerbuka)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Kirim pengingat WhatsApp ke ${toko.namaToko}`}
                          className="p-2 rounded-xl text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
                          title="Kirim pengingat via WhatsApp"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </a>
                      )}

                      <Link href={`/pembayaran?tokoId=${toko.tokoId}`}>
                        <Button size="sm" variant="outline" className="text-xs px-3 py-1.5 min-h-[40px]">
                          Bayar
                        </Button>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Transaksi Lapangan Terakhir */}
        <Card className="p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-gray-100 pb-3">
            <div>
              <h2 className="text-base font-extrabold text-gray-900">Aktivitas Transaksi Terakhir</h2>
              <p className="text-xs text-gray-500">Audit mutasi stok & arus kas secara berurutan</p>
            </div>
            <Link href="/riwayat" className="text-xs font-bold text-emerald-700 hover:underline">
              Semua Riwayat
            </Link>
          </div>

          {kejadianList.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <div className="w-12 h-12 bg-gray-50 text-gray-400 rounded-full flex items-center justify-center mx-auto">
                <Clock className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-gray-900">Belum Ada Transaksi</h3>
              <p className="text-xs text-gray-400 max-w-xs mx-auto">
                Mulai dengan mencatat batch produksi snack di dapur atau penitipan barang ke toko mitra.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100 max-h-[380px] overflow-y-auto pr-1 space-y-1">
              {kejadianList.slice(0, 6).map((evt) => {
                let badgeVariant: 'blue' | 'green' | 'yellow' | 'red' | 'gray' = 'gray';
                if (evt.jenis === 'produksi') badgeVariant = 'blue';
                else if (evt.jenis === 'titip' || evt.jenis === 'pembayaran') badgeVariant = 'green';
                else if (evt.jenis === 'hitung_ulang') badgeVariant = 'yellow';
                else if (evt.jenis === 'pengeluaran') badgeVariant = 'red';

                return (
                  <div
                    key={evt.id}
                    className="py-2.5 flex items-center justify-between text-xs hover:bg-gray-50/70 rounded-xl px-2 transition-colors"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Badge variant={badgeVariant} size="sm">
                          {LABEL_KEJADIAN[evt.jenis]}
                        </Badge>
                        {evt.namaTokoSnapshot && (
                          <span className="font-bold text-gray-800 truncate max-w-[140px] sm:max-w-[200px]">
                            {evt.namaTokoSnapshot}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-gray-400">
                        {formatDateIndo(evt.tanggalWib)} •{' '}
                        {evt.baris && evt.baris.length > 0
                          ? `${evt.baris.reduce((a, b) => a + b.qty, 0)} bks`
                          : evt.catatan || 'Transaksi operasional'}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      {evt.nominalUang > 0 && evt.jenis === 'pengeluaran' && (
                        <span className="font-extrabold text-red-600 flex items-center gap-0.5 justify-end">
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                          <span>-{formatRupiah(evt.nominalUang)}</span>
                        </span>
                      )}
                      {evt.nominalUang > 0 && evt.jenis !== 'pengeluaran' && evt.jenis !== 'koreksi' && (
                        <span className="font-extrabold text-emerald-700 flex items-center gap-0.5 justify-end">
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          <span>+{formatRupiah(evt.nominalUang)}</span>
                        </span>
                      )}
                      {evt.jenis !== 'koreksi' && evt.nominalUang === 0 && evt.nilaiSeharusnya > 0 && (
                        <div className="text-right">
                          <span className="font-bold text-gray-700">
                            {formatRupiah(evt.nilaiSeharusnya)}
                          </span>
                          <span className="block text-[9px] text-gray-400">Hak tagih</span>
                        </div>
                      )}
                      {evt.nominalUang === 0 && evt.nilaiSeharusnya === 0 && (
                        <span className="text-[11px] text-gray-400 font-medium">Non-finansial</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
      </KontenDimuat>
    </div>
  );
}
