import type { ComponentType } from 'react';
import {
  LayoutDashboard,
  PackagePlus,
  Calculator,
  RefreshCw,
  Wallet,
  Receipt,
  Boxes,
  Layers,
  Store,
  FileBarChart,
  History,
} from 'lucide-react';
import type { BarisKejadian, EventType, SaldoStok } from '@/types';
import { formatDateIndo, getDaysUntilExpiry } from '@/lib/utils/date';

type Ikon = ComponentType<{ className?: string }>;

export interface Fitur {
  /** Nama lengkap: menu samping, judul halaman, dan tombol yang membuka fitur ini. */
  nama: string;
  /** Nama pendek untuk tempat sempit (menu bawah HP). Selalu bagian dari `nama`. */
  pendek: string;
  href: string;
  ikon: Ikon;
}

/**
 * Satu nama untuk satu fitur, dipakai di seluruh aplikasi.
 * Ganti nama fitur di sini saja, jangan di halaman, supaya menu, judul halaman,
 * tombol, dan riwayat selalu memakai kata yang sama.
 */
export const FITUR = {
  beranda: { nama: 'Beranda', pendek: 'Beranda', href: '/', ikon: LayoutDashboard },
  titip: { nama: 'Titip Barang', pendek: 'Titip', href: '/titip', ikon: PackagePlus },
  hitungUlang: { nama: 'Hitung Ulang', pendek: 'Hitung', href: '/hitung-ulang', ikon: Calculator },
  tarikGanti: { nama: 'Tarik & Ganti', pendek: 'Tarik & Ganti', href: '/tarik-ganti', ikon: RefreshCw },
  pembayaran: { nama: 'Terima Bayar', pendek: 'Bayar', href: '/pembayaran', ikon: Wallet },
  pengeluaran: { nama: 'Pengeluaran', pendek: 'Pengeluaran', href: '/pengeluaran', ikon: Receipt },
  katalog: { nama: 'Katalog Produk', pendek: 'Katalog', href: '/katalog', ikon: Boxes },
  batch: { nama: 'Batch Produksi', pendek: 'Produksi', href: '/batch', ikon: Layers },
  mitra: { nama: 'Toko Mitra', pendek: 'Toko', href: '/mitra', ikon: Store },
  laporan: { nama: 'Laporan', pendek: 'Laporan', href: '/laporan', ikon: FileBarChart },
  riwayat: { nama: 'Riwayat', pendek: 'Riwayat', href: '/riwayat', ikon: History },
} satisfies Record<string, Fitur>;

/** Label jenis kejadian di riwayat, detail toko, dan beranda: sama dengan nama fiturnya. */
export const LABEL_KEJADIAN: Record<EventType, string> = {
  produksi: FITUR.batch.pendek,
  titip: FITUR.titip.nama,
  hitung_ulang: FITUR.hitungUlang.nama,
  tarik_ganti: FITUR.tarikGanti.nama,
  pembayaran: FITUR.pembayaran.nama,
  pengeluaran: FITUR.pengeluaran.nama,
  koreksi: 'Koreksi',
};

/** Ikon jenis kejadian, sama dengan ikon menu fiturnya. */
export const IKON_KEJADIAN: Record<EventType, Ikon> = {
  produksi: FITUR.batch.ikon,
  titip: FITUR.titip.ikon,
  hitung_ulang: FITUR.hitungUlang.ikon,
  tarik_ganti: FITUR.tarikGanti.ikon,
  pembayaran: FITUR.pembayaran.ikon,
  pengeluaran: FITUR.pengeluaran.ikon,
  koreksi: History,
};

/** Ke mana barang yang ditarik dari toko dibawa (Hitung Ulang dan Tarik & Ganti). */
export type TujuanTarikan = NonNullable<BarisKejadian['statusSisa']>;

export const TUJUAN_TARIKAN: Record<TujuanTarikan, string> = {
  kembali_ke_gudang: 'kembali ke gudang',
  dibuang: 'dibuang',
};

export interface KeteranganKadaluarsa {
  /** Kalimat lengkap, mis. "kadaluarsa 8 hari lalu". */
  teks: string;
  /** Versi pendek untuk daftar pilihan batch, mis. "exp 19 Nov, sudah lewat". */
  pendek: string;
  /** Warna teks: merah bila sudah lewat, kuning bila ≤ 14 hari lagi. */
  kelas: string;
  lewat: boolean;
}

/** Kadaluarsa batch dalam kata-kata owner; sama persis di Hitung Ulang dan Tarik & Ganti. */
export function keteranganKadaluarsa(tgl: string): KeteranganKadaluarsa {
  if (!tgl) return { teks: 'tanpa tanggal kadaluarsa', pendek: 'tanpa exp', kelas: 'text-gray-600', lewat: false };
  const hari = getDaysUntilExpiry(tgl);
  const tglPendek = formatDateIndo(tgl, 'D MMM');
  if (hari < 0) {
    return {
      teks: `kadaluarsa ${Math.abs(hari)} hari lalu`,
      pendek: `exp ${tglPendek}, sudah lewat`,
      kelas: 'text-rose-700 font-semibold',
      lewat: true,
    };
  }
  if (hari === 0) {
    return { teks: 'kadaluarsa hari ini', pendek: 'exp hari ini', kelas: 'text-rose-700 font-semibold', lewat: true };
  }
  if (hari <= 14) {
    return {
      teks: `kadaluarsa ${hari} hari lagi`,
      pendek: `exp ${tglPendek}, ${hari} hari lagi`,
      kelas: 'text-amber-700 font-semibold',
      lewat: false,
    };
  }
  return { teks: `kadaluarsa ${formatDateIndo(tgl)}`, pendek: `exp ${tglPendek}`, kelas: 'text-gray-600', lewat: false };
}

/** Batch yang paling cepat kadaluarsa lebih dulu. */
export const urutKadaluarsa = (list: SaldoStok[]) =>
  [...list].sort((a, b) => (a.tglKadaluarsa || '').localeCompare(b.tglKadaluarsa || ''));
