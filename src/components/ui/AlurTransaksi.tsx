'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, RefreshCw, RotateCcw, Store, Trash2 } from 'lucide-react';
import { Card } from './Card';
import { Button } from './Button';
import type { OpsiKartu } from './PilihanKartu';
import { FITUR, type TujuanTarikan } from '@/lib/istilah';

/*
 * Pola bersama halaman transaksi (Hitung Ulang, Terima Bayar, Tarik & Ganti):
 * isi formulir → periksa → simpan → hasil. Tidak ada yang tersimpan sebelum owner menekan Simpan
 * di panel periksa, dan catatan yang tersimpan tidak bisa dihapus.
 */

const kurangiGerak = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Gulir ke panel yang baru muncul dan pindahkan fokus ke judulnya, agar owner langsung melihatnya. */
function useMunculkan() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.scrollIntoView({ behavior: kurangiGerak() ? 'auto' : 'smooth', block: 'start' });
    el.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  }, []);
  return ref;
}

/**
 * Setelah "Periksa sebelum simpan" gagal: bawa owner ke isian pertama yang bermasalah,
 * bukan hanya pesan di bawah tombol. Isian bermasalah ditandai aria-invalid="true" atau data-galat.
 */
export function fokusIsianBermasalah(akar: HTMLElement | null) {
  requestAnimationFrame(() => {
    const el = akar?.querySelector<HTMLElement>('[aria-invalid="true"], [data-galat]');
    if (!el) return;
    el.scrollIntoView({ behavior: kurangiGerak() ? 'auto' : 'smooth', block: 'center' });
    el.focus({ preventScroll: true });
  });
}

export function Memuat({ teks }: { teks: string }) {
  return (
    <p role="status" className="py-12 text-center text-sm text-gray-600">
      {teks}
    </p>
  );
}

export function GagalMuat({ pesan, onCobaLagi }: { pesan: string; onCobaLagi: () => void }) {
  return (
    <div role="alert">
      <Card className="space-y-3 text-center">
        <AlertTriangle aria-hidden="true" className="w-6 h-6 text-rose-600 mx-auto" />
        <p className="text-sm text-gray-800">{pesan}</p>
        <Button variant="outline" onClick={onCobaLagi}>
          <RefreshCw aria-hidden="true" className="w-4 h-4 mr-2" />
          Coba lagi
        </Button>
      </Card>
    </div>
  );
}

/**
 * Isi halaman yang bergantung pada data dari server.
 * - Belum pernah termuat: tampilkan "Memuat…" atau, bila gagal, pesan gagal dengan tombol Coba lagi.
 *   Angka kosong tidak pernah ditampilkan seolah-olah data sungguhan (mis. "Rp 0", "Semua lunas").
 * - Sudah termuat lalu pembaruan gagal: data lama tetap tampil, dengan pemberitahuan di atasnya.
 */
export function KontenDimuat({
  dimuat,
  error,
  teksMemuat,
  onCobaLagi,
  children,
}: {
  /** Data sudah pernah berhasil dimuat. */
  dimuat: boolean;
  error: string | null;
  teksMemuat: string;
  onCobaLagi: () => void;
  children: React.ReactNode;
}) {
  if (!dimuat) {
    return error ? <GagalMuat pesan={error} onCobaLagi={onCobaLagi} /> : <Memuat teks={teksMemuat} />;
  }
  return (
    <>
      {error && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl border border-amber-200 bg-amber-50 text-sm text-amber-900"
        >
          <AlertTriangle aria-hidden="true" className="hidden sm:block w-5 h-5 shrink-0 text-amber-700" />
          <p className="flex-1">
            Data terbaru gagal dimuat. Yang tampil di bawah adalah data dari pemuatan sebelumnya.
          </p>
          <Button variant="outline" size="sm" onClick={onCobaLagi} className="self-start sm:self-auto bg-white">
            <RefreshCw aria-hidden="true" className="w-4 h-4 mr-1.5" />
            Coba lagi
          </Button>
        </div>
      )}
      {children}
    </>
  );
}

/** Pesan gagal muat yang sama di semua halaman: sebut apa yang gagal, lalu apa yang bisa dilakukan. */
export const pesanGagalMuat = (apa: string) =>
  `${apa} gagal dimuat. Periksa koneksi internet lalu coba lagi.`;

/** Belum ada toko mitra aktif. `sebelum` melengkapi kalimat, mis. "mencatat pembayaran". */
export function KosongToko({ sebelum }: { sebelum: string }) {
  return (
    <div className="text-center space-y-2 py-4">
      <Store aria-hidden="true" className="w-8 h-8 text-gray-500 mx-auto" />
      <p className="text-base font-semibold text-gray-800">Belum ada toko mitra aktif</p>
      <p className="text-sm text-gray-600">Tambahkan toko dulu sebelum {sebelum}.</p>
      <Link
        href={FITUR.mitra.href}
        className="inline-block text-sm font-semibold text-emerald-700 underline underline-offset-2"
      >
        Buka {FITUR.mitra.nama}
      </Link>
    </div>
  );
}

/** Daftar rincian label–nilai. `kotak` untuk ringkasan di dalam formulir (latar abu-abu). */
export function Rincian({ children, kotak = false }: { children: React.ReactNode; kotak?: boolean }) {
  return (
    <dl
      className={`text-sm divide-y ${
        kotak ? 'rounded-xl border border-gray-200 bg-gray-50 px-3 divide-gray-200' : 'divide-gray-100'
      }`}
    >
      {children}
    </dl>
  );
}

/** Satu baris rincian. Label tidak terlipat; nilai yang panjang terlipat rata kanan. */
export function BarisRincian({
  label,
  children,
  nilaiClassName = 'font-semibold text-gray-900',
}: {
  label: React.ReactNode;
  children: React.ReactNode;
  nilaiClassName?: string;
}) {
  return (
    <div className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 py-2">
      <dt className="text-gray-600">{label}</dt>
      <dd className={`text-right tabular-nums ${nilaiClassName}`}>{children}</dd>
    </div>
  );
}

interface PanelPeriksaProps {
  /** Mis. "Catatan yang sudah disimpan tidak bisa dihapus." */
  peringatan: string;
  children: React.ReactNode;
  error: string | null;
  /** Tindakan pemulihan di dalam pesan gagal simpan, mis. muat ulang stok. */
  pemulihan?: React.ReactNode;
  onUbah: () => void;
  onSimpan: () => void;
  menyimpan: boolean;
}

export function PanelPeriksa({ peringatan, children, error, pemulihan, onUbah, onSimpan, menyimpan }: PanelPeriksaProps) {
  const ref = useMunculkan();
  return (
    <section ref={ref} aria-labelledby="panel-periksa-judul" className="scroll-mt-24">
      <Card className="space-y-4">
        <div>
          <h2 id="panel-periksa-judul" tabIndex={-1} className="text-base font-bold text-gray-900 outline-none">
            Periksa sebelum simpan
          </h2>
          <p className="text-sm text-gray-600">{peringatan}</p>
        </div>

        {children}

        {error && (
          <div
            role="alert"
            className="p-3 bg-red-50 text-red-800 border border-red-200 rounded-xl text-sm flex items-start gap-2"
          >
            <AlertTriangle aria-hidden="true" className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div className="space-y-2">
              <p>{error}</p>
              {pemulihan}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" size="lg" onClick={onUbah} disabled={menyimpan}>
            Ubah
          </Button>
          <Button size="lg" onClick={onSimpan} loading={menyimpan} loadingText="Menyimpan…">
            Simpan
          </Button>
        </div>
      </Card>
    </section>
  );
}

interface PanelSelesaiProps {
  judul: string;
  keterangan?: string;
  children?: React.ReactNode;
  /** Tombol dan tautan langkah berikutnya, dari yang paling mungkin dipakai. */
  aksi: React.ReactNode;
}

export function PanelSelesai({ judul, keterangan, children, aksi }: PanelSelesaiProps) {
  const ref = useMunculkan();
  return (
    <section ref={ref} aria-labelledby="panel-selesai-judul" className="scroll-mt-24">
      <Card nada="sukses" className="space-y-4">
        <div className="flex items-start gap-3">
          <CheckCircle2 aria-hidden="true" className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <h2 id="panel-selesai-judul" tabIndex={-1} className="text-base font-bold text-gray-900 outline-none">
              {judul}
            </h2>
            {keterangan && <p className="text-sm text-gray-600">{keterangan}</p>}
          </div>
        </div>
        {children}
        <div className="grid gap-2">{aksi}</div>
      </Card>
    </section>
  );
}

/** Pilihan tujuan barang yang ditarik dari toko; sama di Hitung Ulang dan Tarik & Ganti. */
export const OPSI_TUJUAN_TARIKAN: OpsiKartu<TujuanTarikan>[] = [
  {
    nilai: 'kembali_ke_gudang',
    judul: 'Gudang',
    keterangan: 'Masih layak dijual',
    ikon: <RotateCcw aria-hidden="true" className="w-4 h-4 text-emerald-700 shrink-0" />,
  },
  {
    nilai: 'dibuang',
    judul: 'Dibuang',
    keterangan: 'Kadaluarsa atau rusak',
    nada: 'rose',
    ikon: <Trash2 aria-hidden="true" className="w-4 h-4 text-rose-600 shrink-0" />,
  },
];
