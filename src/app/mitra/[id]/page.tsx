'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  getMitraById,
  getSaldoTagihanByToko,
  getSaldoStokList,
  getKejadianList,
} from '@/lib/services/storageService';
import { Mitra, SaldoTagihan, SaldoStok, Kejadian, EventType } from '@/types';
import { formatRupiah } from '@/lib/utils/currency';
import { formatDateIndo, getDaysUntilExpiry, getExpiryStatus } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { GagalMuat, Memuat, pesanGagalMuat } from '@/components/ui/AlurTransaksi';
import { FITUR, LABEL_KEJADIAN } from '@/lib/istilah';
import { petaPembatalan } from '@/lib/services/koreksi';
import { StatusKoreksi } from '@/components/ui/StatusKoreksi';
import {
  ArrowLeft,
  Store,
  Phone,
  MapPin,
  PackagePlus,
  Calculator,
  Wallet,
  Calendar,
  AlertTriangle,
  MessageCircle,
  RefreshCw,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  Clock,
  TrendingUp,
  Receipt,
  Boxes,
} from 'lucide-react';

function getWhatsAppUrl(phone: string, storeName: string): string {
  let clean = phone.replace(/\D/g, '');
  if (clean.startsWith('0')) {
    clean = '62' + clean.slice(1);
  } else if (clean.startsWith('8')) {
    clean = '62' + clean;
  }
  const text = encodeURIComponent(
    `Halo ${storeName}, saya dari Warisan Mandeh mengenai pencatatan stok dan titipan snack.`
  );
  return `https://wa.me/${clean}?text=${text}`;
}

function MitraDetailContent() {
  const params = useParams();
  const router = useRouter();
  const tokoId = params?.id as string;

  const [mitra, setMitra] = useState<Mitra | null>(null);
  const [tagihan, setTagihan] = useState<SaldoTagihan | null>(null);
  const [stokToko, setStokToko] = useState<SaldoStok[]>([]);
  const [kejadianToko, setKejadianToko] = useState<Kejadian[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [percobaan, setPercobaan] = useState(0);

  // Filter States
  const [stokTab, setStokTab] = useState<'semua' | 'perlu_tindakan' | 'aman'>('semua');
  const [kejadianFilter, setKejadianFilter] = useState<'semua' | EventType>('semua');

  useEffect(() => {
    let active = true;
    async function fetchData() {
      if (!tokoId) return;
      try {
        const [m, t, s, k] = await Promise.all([
          getMitraById(tokoId),
          getSaldoTagihanByToko(tokoId),
          getSaldoStokList(tokoId),
          getKejadianList(),
        ]);
        if (!active) return;
        setMitra(m);
        setTagihan(t);
        setStokToko(s.filter((item) => item.jumlah > 0));
        setKejadianToko(k.filter((item) => item.tokoId === tokoId));
        setLoadError(null);
      } catch (e) {
        console.error(e);
        if (active) setLoadError(pesanGagalMuat('Data toko ini'));
      } finally {
        if (active) setLoading(false);
      }
    }
    void fetchData();
    return () => {
      active = false;
    };
  }, [tokoId, percobaan]);

  const cobaLagi = () => {
    setLoading(true);
    setLoadError(null);
    setPercobaan((n) => n + 1);
  };

  if (loading) return <Memuat teks="Memuat data toko…" />;

  // Gagal memuat bukan berarti tokonya tidak ada: jangan tampilkan "Toko tidak ditemukan".
  if (loadError) return <GagalMuat pesan={loadError} onCobaLagi={cobaLagi} />;

  if (!mitra) {
    return (
      <Card className="text-center py-12 space-y-3">
        <Store className="w-12 h-12 text-gray-300 mx-auto" />
        <h3 className="text-base font-bold text-gray-800">Toko Mitra Tidak Ditemukan</h3>
        <p className="text-xs text-gray-500">ID toko yang Anda tuju mungkin sudah dihapus atau tidak valid.</p>
        <Button size="sm" onClick={() => router.push('/mitra')} className="mt-2">
          Kembali ke Daftar Mitra
        </Button>
      </Card>
    );
  }

  const piutang = tagihan?.tagihanTerbuka || 0;
  const totalStok = stokToko.reduce((acc, curr) => acc + curr.jumlah, 0);

  // Hitung jumlah batch kadaluarsa atau segera kadaluarsa
  const expiredBatches = stokToko.filter((s) => getDaysUntilExpiry(s.tglKadaluarsa) < 0);
  const nearExpiryBatches = stokToko.filter((s) => {
    const diff = getDaysUntilExpiry(s.tglKadaluarsa);
    return diff >= 0 && diff <= 14;
  });
  const perluTindakanCount = expiredBatches.length + nearExpiryBatches.length;

  // Filter stok sesuai tab
  const filteredStok = stokToko.filter((s) => {
    const diff = getDaysUntilExpiry(s.tglKadaluarsa);
    if (stokTab === 'perlu_tindakan') return diff <= 14;
    if (stokTab === 'aman') return diff > 14;
    return true;
  });

  // Filter riwayat kejadian
  const pembatalan = petaPembatalan(kejadianToko);
  const filteredKejadian = kejadianToko.filter((evt) => {
    if (kejadianFilter === 'semua') return true;
    return evt.jenis === kejadianFilter;
  });

  const isBayarDiAwal = mitra.modelBayarBawaan === 'bayar_di_awal';

  return (
    <div className="space-y-6 pb-12">
      {/* Top Bar: Back & Quick Category */}
      <div className="flex items-center justify-between">
        <Link
          href="/mitra"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-600 hover:text-gray-900 bg-white px-3 py-1.5 rounded-xl border border-gray-200 transition-colors shadow-2xs"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{FITUR.mitra.nama}</span>
        </Link>
        <span className="text-xs font-semibold text-gray-400">Pusat Kendali Toko</span>
      </div>

      {/* Header Info Mitra */}
      <Card className="border-gray-200 shadow-xs space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-gray-900">{mitra.namaToko}</h1>
              <Badge
                variant={isBayarDiAwal ? 'blue' : 'green'}
                size="sm"
                className="font-bold text-[11px]"
              >
                {isBayarDiAwal ? 'Model: Bayar di Awal' : 'Model: Sesuai Laku'}
              </Badge>
              {perluTindakanCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                  <AlertTriangle className="w-3 h-3 text-rose-600" />
                  <span>{perluTindakanCount} Batch Kadaluarsa/Segera Exp</span>
                </span>
              )}
            </div>

            {/* Kontak & Alamat dengan Direct Links */}
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              {mitra.kontak && (
                <div className="flex items-center gap-1.5">
                  <a
                    href={getWhatsAppUrl(mitra.kontak, mitra.namaToko)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 font-semibold transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                    <span>WhatsApp</span>
                  </a>
                  <a
                    href={`tel:${mitra.kontak}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100 font-medium transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5 text-gray-500" />
                    <span>{mitra.kontak}</span>
                  </a>
                </div>
              )}

              {mitra.alamat && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-50 text-gray-700 border border-gray-200 font-medium text-xs">
                  <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  <span>{mitra.alamat}</span>
                </div>
              )}
            </div>

            {mitra.catatan && (
              <p className="text-xs text-gray-600 bg-gray-50 p-2.5 rounded-xl border border-gray-100 max-w-xl">
                <span className="font-bold text-gray-700">Catatan Khusus:</span> {mitra.catatan}
              </p>
            )}
          </div>

          {/* Action Buttons Kontekstual Lapangan */}
          <div className="grid grid-cols-2 sm:flex sm:flex-col gap-2 shrink-0 w-full sm:w-48">
            <Link href={`/titip?tokoId=${mitra.id}`}>
              <Button size="sm" className="w-full flex items-center justify-center gap-1.5 font-bold">
                <PackagePlus className="w-4 h-4" />
                <span>{FITUR.titip.nama}</span>
              </Button>
            </Link>

            {isBayarDiAwal ? (
              <Link href={`/tarik-ganti?tokoId=${mitra.id}`}>
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full flex items-center justify-center gap-1.5 font-bold border-rose-200 text-rose-700 hover:bg-rose-50"
                >
                  <RefreshCw className="w-4 h-4 text-rose-600" />
                  <span>{FITUR.tarikGanti.nama}</span>
                </Button>
              </Link>
            ) : (
              <Link href={`/hitung-ulang?tokoId=${mitra.id}`}>
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full flex items-center justify-center gap-1.5 font-bold border-purple-200 text-purple-700 hover:bg-purple-50"
                >
                  <Calculator className="w-4 h-4 text-purple-600" />
                  <span>{FITUR.hitungUlang.nama}</span>
                </Button>
              </Link>
            )}

            <Link href={`/pembayaran?tokoId=${mitra.id}`}>
              <Button
                size="sm"
                variant="success"
                className="w-full flex items-center justify-center gap-1.5 font-bold"
              >
                <Wallet className="w-4 h-4" />
                <span>{FITUR.pembayaran.nama}</span>
              </Button>
            </Link>
          </div>
        </div>

        {/* Ringkasan Finansial 4 Pilar & Status Tagihan */}
        <div className="space-y-3 pt-3 border-t border-gray-100">
          {piutang > 0 ? (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center text-amber-700 shrink-0">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">
                    Tagihan Terbuka (Belum Lunas)
                  </span>
                  <div className="text-xl font-black text-amber-900">{formatRupiah(piutang)}</div>
                </div>
              </div>
              <Link href={`/pembayaran?tokoId=${mitra.id}`}>
                <Button size="sm" variant="success" className="font-bold flex items-center gap-1.5">
                  <Wallet className="w-4 h-4" />
                  <span>{FITUR.pembayaran.nama}</span>
                </Button>
              </Link>
            </div>
          ) : (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-between text-xs font-bold text-emerald-800">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Semua Tagihan Lunas / Tidak Ada Tunggakan</span>
              </div>
              <span className="text-emerald-700 font-semibold">Rp 0 Piutang</span>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-gray-50/80 p-3 rounded-2xl border border-gray-100">
              <div className="flex items-center gap-1 text-[11px] text-gray-500 font-semibold uppercase">
                <Boxes className="w-3.5 h-3.5 text-gray-400" />
                <span>Stok di Toko</span>
              </div>
              <p className="text-lg font-black text-gray-900 mt-1">{totalStok} bks</p>
            </div>

            <div className="bg-gray-50/80 p-3 rounded-2xl border border-gray-100">
              <div className="flex items-center gap-1 text-[11px] text-gray-500 font-semibold uppercase">
                <TrendingUp className="w-3.5 h-3.5 text-gray-400" />
                <span>Total Hak Tagih</span>
              </div>
              <p className="text-lg font-black text-gray-900 mt-1">
                {formatRupiah(tagihan?.totalNilaiSeharusnya || 0)}
              </p>
            </div>

            <div className="bg-emerald-50/80 p-3 rounded-2xl border border-emerald-100">
              <div className="flex items-center gap-1 text-[11px] text-emerald-800 font-semibold uppercase">
                <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                <span>Kas Diterima</span>
              </div>
              <p className="text-lg font-black text-emerald-700 mt-1">
                {formatRupiah(tagihan?.totalUangDiterima || 0)}
              </p>
            </div>

            <div className={`p-3 rounded-2xl border ${piutang > 0 ? 'bg-amber-50/80 border-amber-200' : 'bg-gray-50/80 border-gray-100'}`}>
              <div className="flex items-center gap-1 text-[11px] text-gray-500 font-semibold uppercase">
                <Receipt className="w-3.5 h-3.5 text-gray-400" />
                <span>Sisa Tagihan</span>
              </div>
              <p className={`text-lg font-black mt-1 ${piutang > 0 ? 'text-amber-800' : 'text-gray-900'}`}>
                {formatRupiah(piutang)}
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* Rincian Stok di Toko Per Batch */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-gray-900">Stok Dititipkan di Rak Toko</h2>
            <p className="text-xs text-gray-500">Daftar batch produk yang sedang dipajang di toko ini.</p>
          </div>

          {/* Filter Tab Stok */}
          <div className="flex items-center bg-gray-100 p-1 rounded-xl text-xs font-semibold">
            <button
              onClick={() => setStokTab('semua')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                stokTab === 'semua'
                  ? 'bg-white text-gray-900 shadow-2xs font-bold'
                  : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              Semua ({stokToko.length})
            </button>
            <button
              onClick={() => setStokTab('perlu_tindakan')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 ${
                stokTab === 'perlu_tindakan'
                  ? 'bg-white text-rose-700 shadow-2xs font-bold'
                  : 'text-gray-500 hover:text-rose-600'
              }`}
            >
              <span>Perlu Tindakan</span>
              {perluTindakanCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] flex items-center justify-center">
                  {perluTindakanCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setStokTab('aman')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                stokTab === 'aman'
                  ? 'bg-white text-emerald-700 shadow-2xs font-bold'
                  : 'text-gray-500 hover:text-emerald-700'
              }`}
            >
              Aman ({stokToko.length - perluTindakanCount})
            </button>
          </div>
        </div>

        {stokToko.length === 0 ? (
          <Card className="text-center py-10 space-y-3 border-dashed border-2 border-gray-200">
            <Boxes className="w-10 h-10 text-gray-300 mx-auto" />
            <h3 className="text-sm font-bold text-gray-800">Tidak Ada Stok di Toko Ini</h3>
            <p className="text-xs text-gray-500 max-w-sm mx-auto">
              Toko ini saat ini belum memiliki stok titipan aktif di rak.
            </p>
            <Link href={`/titip?tokoId=${mitra.id}`}>
              <Button size="sm" className="font-bold gap-1 mt-1">
                <PackagePlus className="w-4 h-4" />
                <span>{FITUR.titip.nama}</span>
              </Button>
            </Link>
          </Card>
        ) : filteredStok.length === 0 ? (
          <Card className="text-center py-8 text-xs text-gray-400">
            Tidak ada batch stok yang sesuai dengan filter yang dipilih.
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {filteredStok.map((stok) => {
              const diffDays = getDaysUntilExpiry(stok.tglKadaluarsa);
              const status = getExpiryStatus(stok.tglKadaluarsa);
              const isExpired = status === 'expired';
              const isNearExpiry = status === 'near_expiry';

              return (
                <Card
                  key={stok.id}
                  className={`space-y-3 relative transition-all ${
                    isExpired
                      ? 'border-rose-300 bg-rose-50/30'
                      : isNearExpiry
                      ? 'border-amber-300 bg-amber-50/20'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-gray-900">{stok.namaItemSnapshot}</h4>
                      <p className="text-[11px] font-mono text-gray-400 mt-0.5">{stok.batchId}</p>
                    </div>
                    <span className="text-base font-black text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-xl shrink-0 border border-emerald-200/60">
                      {stok.jumlah} bks
                    </span>
                  </div>

                  {/* Status Kadaluarsa */}
                  <div className="space-y-1.5 pt-2 border-t border-gray-100 text-xs">
                    <div className="flex items-center justify-between text-gray-500">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-gray-400" />
                        <span>Kadaluarsa:</span>
                      </span>
                      <span className="font-semibold text-gray-800">
                        {formatDateIndo(stok.tglKadaluarsa)}
                      </span>
                    </div>

                    {isExpired ? (
                      <div className="p-2 bg-rose-100/80 border border-rose-300 rounded-xl flex items-center justify-between text-rose-900 text-xs font-bold">
                        <span className="flex items-center gap-1.5">
                          <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                          <span>Kadaluarsa ({Math.abs(diffDays)} hari lalu)</span>
                        </span>
                      </div>
                    ) : isNearExpiry ? (
                      <div className="p-2 bg-amber-100/80 border border-amber-300 rounded-xl flex items-center justify-between text-amber-900 text-xs font-bold">
                        <span className="flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>Segera Exp ({diffDays === 0 ? 'Hari ini' : `${diffDays} hari lagi`})</span>
                        </span>
                      </div>
                    ) : (
                      <div className="p-1.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-1.5 text-emerald-800 text-[11px] font-semibold">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Masih Layak ({diffDays} hari lagi)</span>
                      </div>
                    )}
                  </div>

                  {/* Tombol Pintas Aksi Langsung per Batch */}
                  <div className="pt-1">
                    {isBayarDiAwal ? (
                      <Link href={`/tarik-ganti?tokoId=${mitra.id}&batchLamaId=${stok.batchId}`}>
                        <button
                          type="button"
                          className={`w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                            isExpired
                              ? 'bg-rose-600 text-white hover:bg-rose-700 shadow-2xs'
                              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                          }`}
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>{FITUR.tarikGanti.nama} batch ini</span>
                        </button>
                      </Link>
                    ) : (
                      <Link href={`/hitung-ulang?tokoId=${mitra.id}&batchId=${stok.batchId}`}>
                        <button
                          type="button"
                          className="w-full py-2 px-3 rounded-xl text-xs font-bold bg-purple-50 text-purple-800 hover:bg-purple-100 border border-purple-200 flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Calculator className="w-3.5 h-3.5 text-purple-600" />
                          <span>{FITUR.hitungUlang.nama} batch ini</span>
                        </button>
                      </Link>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Riwayat Transaksi Toko Ini */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-gray-900">Riwayat Kejadian di Toko Ini</h2>
            <p className="text-xs text-gray-500">Audit trail lengkap seluruh mutasi barang dan kas.</p>
          </div>

          {/* Filter Jenis Kejadian */}
          <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl text-xs font-semibold overflow-x-auto">
            <button
              onClick={() => setKejadianFilter('semua')}
              className={`px-2.5 py-1 rounded-lg transition-all whitespace-nowrap ${
                kejadianFilter === 'semua'
                  ? 'bg-white text-gray-900 shadow-2xs font-bold'
                  : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              Semua ({kejadianToko.length})
            </button>
            <button
              onClick={() => setKejadianFilter('titip')}
              className={`px-2.5 py-1 rounded-lg transition-all whitespace-nowrap ${
                kejadianFilter === 'titip'
                  ? 'bg-white text-blue-700 shadow-2xs font-bold'
                  : 'text-gray-500 hover:text-blue-700'
              }`}
            >
              {LABEL_KEJADIAN.titip}
            </button>
            <button
              onClick={() => setKejadianFilter('hitung_ulang')}
              className={`px-2.5 py-1 rounded-lg transition-all whitespace-nowrap ${
                kejadianFilter === 'hitung_ulang'
                  ? 'bg-white text-purple-700 shadow-2xs font-bold'
                  : 'text-gray-500 hover:text-purple-700'
              }`}
            >
              {LABEL_KEJADIAN.hitung_ulang}
            </button>
            <button
              onClick={() => setKejadianFilter('tarik_ganti')}
              className={`px-2.5 py-1 rounded-lg transition-all whitespace-nowrap ${
                kejadianFilter === 'tarik_ganti'
                  ? 'bg-white text-amber-700 shadow-2xs font-bold'
                  : 'text-gray-500 hover:text-amber-700'
              }`}
            >
              {LABEL_KEJADIAN.tarik_ganti}
            </button>
            <button
              onClick={() => setKejadianFilter('pembayaran')}
              className={`px-2.5 py-1 rounded-lg transition-all whitespace-nowrap ${
                kejadianFilter === 'pembayaran'
                  ? 'bg-white text-emerald-700 shadow-2xs font-bold'
                  : 'text-gray-500 hover:text-emerald-700'
              }`}
            >
              {LABEL_KEJADIAN.pembayaran}
            </button>
          </div>
        </div>

        {kejadianToko.length === 0 ? (
          <Card className="text-center py-8 text-xs text-gray-400">
            Belum ada catatan kejadian atau transaksi di toko ini.
          </Card>
        ) : filteredKejadian.length === 0 ? (
          <Card className="text-center py-8 text-xs text-gray-400">
            Tidak ada transaksi dengan jenis filter tersebut.
          </Card>
        ) : (
          <Card className="divide-y divide-gray-100 p-0 overflow-hidden shadow-xs border-gray-200">
            {filteredKejadian.map((evt) => {
              const isTitip = evt.jenis === 'titip';
              const isHitung = evt.jenis === 'hitung_ulang';
              const isTarikGanti = evt.jenis === 'tarik_ganti';
              const isBayar = evt.jenis === 'pembayaran';

              return (
                <div key={evt.id} className="p-4 space-y-2 hover:bg-gray-50/50 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          isTitip
                            ? 'bg-blue-100 text-blue-800'
                            : isHitung
                            ? 'bg-purple-100 text-purple-800'
                            : isTarikGanti
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {isTitip && <PackagePlus className="w-3 h-3" />}
                        {isHitung && <Calculator className="w-3 h-3" />}
                        {isTarikGanti && <RefreshCw className="w-3 h-3" />}
                        {isBayar && <Wallet className="w-3 h-3" />}
                        <span>{LABEL_KEJADIAN[evt.jenis]}</span>
                      </span>
                      <span className="text-gray-400 font-mono text-[11px]">{evt.id}</span>
                    </div>
                    <span className="text-gray-500 font-medium">
                      {formatDateIndo(evt.tanggalWib)}
                    </span>
                  </div>

                  <p className="text-xs text-gray-800 font-semibold">{evt.catatan}</p>

                  {/* Rincian Baris Barang jika ada */}
                  {evt.baris && evt.baris.length > 0 && (
                    <div className="bg-gray-50 p-2.5 rounded-xl text-xs space-y-1">
                      {evt.baris.map((b, idx) => (
                        <div key={idx} className="flex items-center justify-between text-gray-600">
                          <span>
                            {b.namaItem} <span className="font-bold text-gray-800">× {b.qty}</span>
                          </span>
                          {b.subtotal > 0 && (
                            <span className="font-bold text-gray-900">{formatRupiah(b.subtotal)}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Arus Keuangan */}
                  <div className="flex items-center justify-between pt-1 text-xs">
                    <div className="text-gray-500">
                      {evt.jenis !== 'koreksi' && evt.nilaiSeharusnya > 0 && (
                        <span>
                          Hak Tagih Terbentuk:{' '}
                          <strong className="text-gray-900">{formatRupiah(evt.nilaiSeharusnya)}</strong>
                        </span>
                      )}
                    </div>
                    <div>
                      {evt.jenis !== 'koreksi' && evt.nominalUang > 0 && (
                        <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                          Kas Masuk: +{formatRupiah(evt.nominalUang)}
                        </span>
                      )}
                    </div>
                  </div>

                  <StatusKoreksi kejadian={evt} pembatalan={pembatalan.get(evt.id)} />
                </div>
              );
            })}
          </Card>
        )}
      </div>
    </div>
  );
}

export default function MitraDetailPage() {
  return (
    <Suspense
      fallback={<Memuat teks="Memuat data toko…" />}
    >
      <MitraDetailContent />
    </Suspense>
  );
}
