'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  getSaldoTagihanList,
  getSaldoStokList,
  getKejadianList,
  getMitraList,
} from '@/lib/services/storageService';
import { detectExpiryAlerts } from '@/lib/services/reportService';
import { SaldoTagihan, SaldoStok, Kejadian, Mitra } from '@/types';
import { formatRupiah } from '@/lib/utils/currency';
import { getWibDate, formatDateIndo } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import {
  PackagePlus,
  Calculator,
  RefreshCw,
  Wallet,
  AlertTriangle,
  Store,
  Layers,
  ChevronRight,
  TrendingUp,
  Receipt,
  ArrowUpRight,
} from 'lucide-react';

export default function DashboardPage() {
  const [tagihanList, setTagihanList] = useState<SaldoTagihan[]>([]);
  const [saldoStokList, setSaldoStokList] = useState<SaldoStok[]>([]);
  const [kejadianList, setKejadianList] = useState<Kejadian[]>([]);
  const [mitraList, setMitraList] = useState<Mitra[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [t, s, k, m] = await Promise.all([
        getSaldoTagihanList(),
        getSaldoStokList(),
        getKejadianList(),
        getMitraList(),
      ]);
      setTagihanList(t);
      setSaldoStokList(s);
      setKejadianList(k);
      setMitraList(m);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Metrik Utama
  const totalTagihanTerbuka = tagihanList.reduce((acc, curr) => acc + curr.tagihanTerbuka, 0);
  const totalStokGudang = saldoStokList
    .filter((s) => s.lokasiId === 'gudang')
    .reduce((acc, curr) => acc + curr.jumlah, 0);
  const totalStokDititip = saldoStokList
    .filter((s) => s.lokasiId !== 'gudang')
    .reduce((acc, curr) => acc + curr.jumlah, 0);

  const expiryAlerts = detectExpiryAlerts(saldoStokList, mitraList);
  const expiredCount = expiryAlerts.filter((a) => a.status === 'expired').length;
  const nearExpiryCount = expiryAlerts.filter((a) => a.status === 'near_expiry').length;

  // Kas Masuk Bulan Ini (WIB)
  const currentMonthWib = getWibDate().format('YYYY-MM');
  const kejadianBulanIni = kejadianList.filter((k) => k.bulanWib === currentMonthWib);
  const totalKasMasukBulanIni = kejadianBulanIni
    .filter((k) => k.jenis === 'pembayaran' || (k.jenis === 'titip' && k.nominalUang > 0))
    .reduce((acc, curr) => acc + curr.nominalUang, 0);

  const totalPengeluaranBulanIni = kejadianBulanIni
    .filter((k) => k.jenis === 'pengeluaran')
    .reduce((acc, curr) => acc + curr.nominalUang, 0);

  // Toko dengan piutang aktif
  const tokoDenganPiutang = tagihanList.filter((t) => t.tagihanTerbuka > 0);

  return (
    <div className="space-y-6">
      {/* Header Sambutan */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900">
            Halo, Owner Warisan Mandeh!
          </h1>
          <p className="text-xs sm:text-sm text-gray-500">
            Berikut ringkasan tagihan toko mitra, stok snack, dan peringatan operasional hari ini.
          </p>
        </div>
        <div className="text-xs font-semibold text-gray-500 bg-white px-3 py-1.5 rounded-xl border border-gray-200 self-start sm:self-auto">
          {formatDateIndo(getWibDate().toDate(), 'dddd, DD MMMM YYYY')}
        </div>
      </div>

      {/* SHORTCUT AKSI OPERASIONAL LAPANGAN (HP-FIRST) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link href="/titip">
          <Card className="hover:border-emerald-500 hover:shadow-md transition-all p-3.5 bg-gradient-to-br from-emerald-500 to-emerald-600 text-white flex flex-col justify-between h-28">
            <PackagePlus className="w-6 h-6" />
            <div>
              <p className="text-sm font-bold leading-tight">Titip Barang</p>
              <p className="text-[10px] text-emerald-100 mt-0.5">Kirim snack ke toko</p>
            </div>
          </Card>
        </Link>

        <Link href="/hitung-ulang">
          <Card className="hover:border-teal-500 hover:shadow-md transition-all p-3.5 bg-white border-teal-200 flex flex-col justify-between h-28">
            <Calculator className="w-6 h-6 text-teal-700" />
            <div>
              <p className="text-sm font-bold text-gray-900 leading-tight">Hitung Ulang</p>
              <p className="text-[10px] text-gray-500 mt-0.5">Sesuai laku di toko</p>
            </div>
          </Card>
        </Link>

        <Link href="/tarik-ganti">
          <Card className="hover:border-blue-500 hover:shadow-md transition-all p-3.5 bg-white border-blue-200 flex flex-col justify-between h-28">
            <RefreshCw className="w-6 h-6 text-blue-700" />
            <div>
              <p className="text-sm font-bold text-gray-900 leading-tight">Tarik & Ganti</p>
              <p className="text-[10px] text-gray-500 mt-0.5">Tukar barang kadaluarsa</p>
            </div>
          </Card>
        </Link>

        <Link href="/pembayaran">
          <Card className="hover:border-amber-500 hover:shadow-md transition-all p-3.5 bg-white border-amber-200 flex flex-col justify-between h-28">
            <Wallet className="w-6 h-6 text-amber-700" />
            <div>
              <p className="text-sm font-bold text-gray-900 leading-tight">Terima Bayar</p>
              <p className="text-[10px] text-gray-500 mt-0.5">Catat uang dari toko</p>
            </div>
          </Card>
        </Link>
      </div>

      {/* PERINGATAN KADALUARSA (JIKA ADA) */}
      {(expiredCount > 0 || nearExpiryCount > 0) && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-sm">
                Perhatian: {expiredCount > 0 ? `${expiredCount} batch kadaluarsa, ` : ''}
                {nearExpiryCount} batch mendekati kadaluarsa (&le; 14 hari)!
              </p>
              <p className="text-amber-800 text-xs mt-0.5">
                Segera tarik dari toko atau prioritaskan titipan untuk batch ini.
              </p>
            </div>
          </div>
          <Link href="/laporan">
            <Button size="sm" variant="outline" className="text-xs bg-white text-amber-900 border-amber-300">
              Lihat Rincian Stok
            </Button>
          </Link>
        </div>
      )}

      {/* STATISTIK RINGKAS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Total Tagihan Terbuka (Piutang) */}
        <Card className="border-amber-200 bg-gradient-to-br from-amber-50/60 to-white">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-800">
            Total Tagihan Terbuka (Piutang)
          </span>
          <p className="text-2xl sm:text-3xl font-extrabold text-amber-900 mt-1">
            {formatRupiah(totalTagihanTerbuka)}
          </p>
          <div className="flex items-center justify-between text-xs text-amber-700 mt-3 pt-2 border-t border-amber-100">
            <span>Dari {tokoDenganPiutang.length} toko mitra</span>
            <Link href="/pembayaran" className="font-semibold underline">
              Tagih Sekarang
            </Link>
          </div>
        </Card>

        {/* Stok Snack */}
        <Card className="bg-white">
          <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
            Posisi Stok Fisik
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl sm:text-3xl font-extrabold text-gray-900">
              {totalStokGudang + totalStokDititip}
            </span>
            <span className="text-xs text-gray-500 font-medium">bungkus total</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs mt-3 pt-2 border-t border-gray-100">
            <div>
              <span className="text-gray-400 block text-[10px]">Gudang Pusat</span>
              <span className="font-bold text-emerald-700">{totalStokGudang} bks</span>
            </div>
            <div>
              <span className="text-gray-400 block text-[10px]">Dititip di Toko</span>
              <span className="font-bold text-blue-700">{totalStokDititip} bks</span>
            </div>
          </div>
        </Card>

        {/* Kas Masuk Bulan Ini */}
        <Card className="bg-white">
          <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
            Arus Kas Bulan Ini
          </span>
          <p className="text-2xl sm:text-3xl font-extrabold text-emerald-700 mt-1">
            +{formatRupiah(totalKasMasukBulanIni)}
          </p>
          <div className="flex items-center justify-between text-xs text-gray-500 mt-3 pt-2 border-t border-gray-100">
            <span>Pengeluaran: -{formatRupiah(totalPengeluaranBulanIni)}</span>
            <Link href="/laporan" className="text-emerald-700 font-semibold flex items-center">
              Laporan <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </Card>
      </div>

      {/* DUA KOLOM: TAGIHAN TOKO & TRANSAKSI TERAKHIR */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Toko yang Masih Punya Tagihan Terbuka */}
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-gray-900">Toko dengan Tagihan Terbuka</h2>
            <Link href="/mitra" className="text-xs font-semibold text-emerald-700 hover:underline">
              Lihat Semua Mitra
            </Link>
          </div>

          {tokoDenganPiutang.length === 0 ? (
            <p className="text-xs text-gray-400 py-6 text-center">
              Alhamdulillah, tidak ada tagihan terbuka yang tertunda. Semua toko lunas!
            </p>
          ) : (
            <div className="divide-y divide-gray-100">
              {tokoDenganPiutang.map((toko) => (
                <div
                  key={toko.tokoId}
                  className="py-3 flex items-center justify-between text-xs hover:bg-gray-50/70 rounded-xl px-2 transition-colors"
                >
                  <div>
                    <p className="font-bold text-gray-900 text-sm">{toko.namaToko}</p>
                    <p className="text-gray-400 text-[11px] mt-0.5">
                      Total hak tagih: {formatRupiah(toko.totalNilaiSeharusnya)}
                    </p>
                  </div>
                  <div className="text-right flex items-center gap-3">
                    <div>
                      <p className="font-bold text-amber-700 text-sm">
                        {formatRupiah(toko.tagihanTerbuka)}
                      </p>
                      <span className="text-[10px] text-gray-400">Belum dibayar</span>
                    </div>
                    <Link href={`/pembayaran?tokoId=${toko.tokoId}`}>
                      <Button size="sm" variant="outline" className="text-xs px-2.5 py-1">
                        Bayar
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Riwayat Transaksi Lapangan Terakhir */}
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-gray-900">Transaksi Lapangan Terakhir</h2>
            <Link href="/riwayat" className="text-xs font-semibold text-emerald-700 hover:underline">
              Lihat Riwayat Lengkap
            </Link>
          </div>

          {kejadianList.length === 0 ? (
            <p className="text-xs text-gray-400 py-6 text-center">
              Belum ada transaksi yang dicatat. Mulai dengan mencatat produksi atau titipan barang.
            </p>
          ) : (
            <div className="divide-y divide-gray-100">
              {kejadianList.slice(0, 5).map((evt) => (
                <div key={evt.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-gray-800 capitalize">
                        {evt.jenis.replace('_', ' ')}
                      </span>
                      {evt.namaTokoSnapshot && (
                        <span className="text-gray-600">({evt.namaTokoSnapshot})</span>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-400 mt-0.5">{formatDateIndo(evt.tanggalWib)}</p>
                  </div>
                  <div className="text-right">
                    {evt.nominalUang > 0 && (
                      <span className="font-bold text-emerald-700">
                        +{formatRupiah(evt.nominalUang)}
                      </span>
                    )}
                    {evt.nilaiSeharusnya > 0 && evt.nominalUang === 0 && (
                      <span className="font-semibold text-gray-700">
                        {formatRupiah(evt.nilaiSeharusnya)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
