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
import { Mitra, SaldoTagihan, SaldoStok, Kejadian } from '@/types';
import { formatRupiah } from '@/lib/utils/currency';
import { formatDateIndo, getDaysUntilExpiry } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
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
} from 'lucide-react';

function MitraDetailContent() {
  const params = useParams();
  const router = useRouter();
  const tokoId = params?.id as string;

  const [mitra, setMitra] = useState<Mitra | null>(null);
  const [tagihan, setTagihan] = useState<SaldoTagihan | null>(null);
  const [stokToko, setStokToko] = useState<SaldoStok[]>([]);
  const [kejadianToko, setKejadianToko] = useState<Kejadian[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      if (!tokoId) return;
      setLoading(true);
      try {
        const [m, t, s, k] = await Promise.all([
          getMitraById(tokoId),
          getSaldoTagihanByToko(tokoId),
          getSaldoStokList(tokoId),
          getKejadianList(),
        ]);
        setMitra(m);
        setTagihan(t);
        setStokToko(s.filter((item) => item.jumlah > 0));
        setKejadianToko(k.filter((item) => item.tokoId === tokoId));
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [tokoId]);

  if (loading) {
    return <div className="text-center py-12 text-gray-400">Memuat detail toko...</div>;
  }

  if (!mitra) {
    return (
      <Card className="text-center py-12">
        <Store className="w-12 h-12 text-gray-300 mx-auto mb-3" />
        <h3 className="text-base font-semibold text-gray-800">Toko Tidak Ditemukan</h3>
        <Button size="sm" onClick={() => router.push('/mitra')} className="mt-4">
          Kembali ke Daftar Mitra
        </Button>
      </Card>
    );
  }

  const piutang = tagihan?.tagihanTerbuka || 0;
  const totalStok = stokToko.reduce((acc, curr) => acc + curr.jumlah, 0);

  return (
    <div className="space-y-6">
      {/* Back button */}
      <Link
        href="/mitra"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-gray-900 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Kembali ke Mitra</span>
      </Link>

      {/* Header Info Mitra */}
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900">{mitra.namaToko}</h1>
              <Badge
                variant={mitra.modelBayarBawaan === 'bayar_di_awal' ? 'blue' : 'green'}
                size="sm"
              >
                {mitra.modelBayarBawaan === 'bayar_di_awal' ? 'Bayar di Awal' : 'Sesuai Laku'}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 mt-2">
              {mitra.kontak && (
                <span className="flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-gray-400" />
                  {mitra.kontak}
                </span>
              )}
              {mitra.alamat && (
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-gray-400" />
                  {mitra.alamat}
                </span>
              )}
            </div>
            {mitra.catatan && (
              <p className="text-xs text-gray-600 bg-gray-50 p-2.5 rounded-xl mt-3">
                <span className="font-semibold">Catatan:</span> {mitra.catatan}
              </p>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap sm:flex-col gap-2">
            <Link href={`/titip?tokoId=${mitra.id}`}>
              <Button size="sm" className="w-full flex items-center gap-1.5">
                <PackagePlus className="w-4 h-4" />
                <span>Titip Barang</span>
              </Button>
            </Link>
            <Link href={`/hitung-ulang?tokoId=${mitra.id}`}>
              <Button size="sm" variant="outline" className="w-full flex items-center gap-1.5">
                <Calculator className="w-4 h-4" />
                <span>Hitung Ulang</span>
              </Button>
            </Link>
            <Link href={`/pembayaran?tokoId=${mitra.id}`}>
              <Button size="sm" variant="success" className="w-full flex items-center gap-1.5">
                <Wallet className="w-4 h-4" />
                <span>Terima Bayar</span>
              </Button>
            </Link>
          </div>
        </div>

        {/* Ringkasan Finansial & Stok */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-6 border-t border-gray-100">
          <div className="bg-gray-50 p-3 rounded-2xl">
            <p className="text-xs text-gray-500 font-medium">Stok Saat Ini di Toko</p>
            <p className="text-lg font-bold text-gray-900 mt-1">{totalStok} bungkus</p>
          </div>
          <div className={`p-3 rounded-2xl ${piutang > 0 ? 'bg-amber-50 text-amber-900' : 'bg-gray-50'}`}>
            <p className="text-xs text-gray-500 font-medium">Tagihan Terbuka (Piutang)</p>
            <p className={`text-lg font-bold mt-1 ${piutang > 0 ? 'text-amber-700' : 'text-gray-900'}`}>
              {formatRupiah(piutang)}
            </p>
          </div>
          <div className="bg-gray-50 p-3 rounded-2xl">
            <p className="text-xs text-gray-500 font-medium">Total Nilai Seharusnya</p>
            <p className="text-lg font-bold text-gray-900 mt-1">
              {formatRupiah(tagihan?.totalNilaiSeharusnya || 0)}
            </p>
          </div>
          <div className="bg-emerald-50 p-3 rounded-2xl">
            <p className="text-xs text-emerald-800 font-medium">Total Uang Diterima</p>
            <p className="text-lg font-bold text-emerald-700 mt-1">
              {formatRupiah(tagihan?.totalUangDiterima || 0)}
            </p>
          </div>
        </div>
      </Card>

      {/* Rincian Stok di Toko Per Batch */}
      <div>
        <h2 className="text-base font-bold text-gray-900 mb-3">Stok Dititipkan di Toko Ini</h2>
        {stokToko.length === 0 ? (
          <Card className="text-center py-8 text-xs text-gray-400">
            Tidak ada stok snack yang sedang dititipkan di toko ini.
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {stokToko.map((stok) => {
              const sisaHari = getDaysUntilExpiry(stok.tglKadaluarsa);
              const isExpired = sisaHari < 0;
              const isNearExpiry = sisaHari >= 0 && sisaHari <= 14;

              return (
                <Card key={stok.id} className="relative overflow-hidden">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-xs font-bold text-gray-900">{stok.namaItemSnapshot}</p>
                      <p className="text-[11px] font-mono text-gray-400 mt-0.5">{stok.batchId}</p>
                    </div>
                    <span className="text-base font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-xl">
                      {stok.jumlah} bks
                    </span>
                  </div>

                  <div className="flex items-center gap-2 mt-3 pt-2 border-t border-gray-100 text-xs">
                    <Calendar className="w-3.5 h-3.5 text-gray-400" />
                    <span className="text-gray-500">
                      Kadaluarsa: <span className="font-medium text-gray-800">{formatDateIndo(stok.tglKadaluarsa)}</span>
                    </span>
                  </div>

                  {isExpired && (
                    <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-rose-700 bg-rose-50 p-1.5 rounded-lg">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Sudah Kadaluarsa! Segera Tarik</span>
                    </div>
                  )}

                  {isNearExpiry && (
                    <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 p-1.5 rounded-lg">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Sisa {sisaHari} hari lagi</span>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Riwayat Kejadian Terkait Toko Ini */}
      <div>
        <h2 className="text-base font-bold text-gray-900 mb-3">Riwayat Transaksi di Toko Ini</h2>
        {kejadianToko.length === 0 ? (
          <Card className="text-center py-8 text-xs text-gray-400">
            Belum ada catatan transaksi di toko ini.
          </Card>
        ) : (
          <Card className="divide-y divide-gray-100 p-0 overflow-hidden">
            {kejadianToko.map((evt) => (
              <div key={evt.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-gray-900 capitalize">
                      {evt.jenis.replace('_', ' ')}
                    </span>
                    <span className="text-gray-400">•</span>
                    <span className="text-gray-500">{formatDateIndo(evt.tanggalWib)}</span>
                  </div>
                  <p className="text-gray-600 mt-1">{evt.catatan}</p>
                </div>
                <div className="text-right shrink-0">
                  {evt.nominalUang > 0 && (
                    <div className="text-emerald-700 font-bold">
                      Kas Masuk: +{formatRupiah(evt.nominalUang)}
                    </div>
                  )}
                  {evt.nilaiSeharusnya > 0 && (
                    <div className="text-gray-700">
                      Tagihan: {formatRupiah(evt.nilaiSeharusnya)}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </Card>
        )}
      </div>
    </div>
  );
}

export default function MitraDetailPage() {
  return (
    <Suspense fallback={<div className="text-center py-12 text-gray-400">Memuat detail toko...</div>}>
      <MitraDetailContent />
    </Suspense>
  );
}
