import type { Kejadian, Mitra, SaldoStok } from '@/types';
import { keteranganKadaluarsa, urutKadaluarsa } from '@/lib/istilah';
import { getDaysUntilExpiry } from '@/lib/utils/date';
import { petaPembatalan } from './koreksi';

/*
 * Rekap Titipan (tab kedua halaman Titip Barang): stok yang sedang ada di toko,
 * dan daftar catatan titip yang sudah disimpan. Murni, agar bisa diuji.
 */

export interface StokToko {
  toko: Mitra;
  /** Barang di toko ini, paling cepat kadaluarsa lebih dulu. */
  baris: SaldoStok[];
  totalBks: number;
  /** Ada barang yang sudah lewat kadaluarsa (atau kadaluarsa hari ini). */
  adaLewat: boolean;
  /** Ada barang yang kadaluarsa dalam 14 hari. */
  adaHampir: boolean;
}

/** Stok yang sedang dititip, dikelompokkan per toko. Toko yang perlu tindakan tampil paling atas. */
export function rekapStokPerToko(saldoStok: SaldoStok[], mitraList: Mitra[], tokoId?: string): StokToko[] {
  const hasil: StokToko[] = [];
  for (const toko of mitraList) {
    if (tokoId && toko.id !== tokoId) continue;
    const baris = urutKadaluarsa(saldoStok.filter((s) => s.lokasiId === toko.id && s.jumlah > 0));
    if (baris.length === 0) continue;
    hasil.push({
      toko,
      baris,
      totalBks: baris.reduce((acc, s) => acc + s.jumlah, 0),
      adaLewat: baris.some((s) => keteranganKadaluarsa(s.tglKadaluarsa).lewat),
      adaHampir: baris.some((s) => {
        if (!s.tglKadaluarsa) return false;
        const hari = getDaysUntilExpiry(s.tglKadaluarsa);
        return hari > 0 && hari <= 14;
      }),
    });
  }
  const bobot = (r: StokToko) => (r.adaLewat ? 0 : r.adaHampir ? 1 : 2);
  return hasil.sort((a, b) => bobot(a) - bobot(b) || a.toko.namaToko.localeCompare(b.toko.namaToko, 'id'));
}

export type PeriodeRekap = 'bulan_ini' | '30_hari' | 'semua';

export interface BarisTitipan {
  kejadian: Kejadian;
  bks: number;
  /** Nilai barang menurut harga saat titip. */
  nilai: number;
  dibatalkan: boolean;
}

export interface TotalTitipan {
  kali: number;
  bks: number;
  nilai: number;
  uangDiterima: number;
}

/** Tanggal "YYYY-MM-DD" dikurangi n hari. */
function mundur(tanggal: string, n: number): string {
  const d = new Date(`${tanggal}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

/**
 * Catatan titip pada periode dan toko terpilih, terbaru dulu. Titip yang sudah dibatalkan tetap
 * ditampilkan (bertanda) tetapi tidak ikut dijumlahkan.
 */
export function daftarTitipan(
  kejadian: Kejadian[],
  opsi: { periode: PeriodeRekap; tokoId?: string; hariIni: string }
): { baris: BarisTitipan[]; total: TotalTitipan } {
  const batal = petaPembatalan(kejadian);
  const awal30 = mundur(opsi.hariIni, 29);
  const bulan = opsi.hariIni.slice(0, 7);

  const baris = kejadian
    .filter((k) => k.jenis === 'titip')
    .filter((k) => !opsi.tokoId || k.tokoId === opsi.tokoId)
    .filter((k) => {
      if (opsi.periode === 'bulan_ini') return (k.bulanWib || k.tanggalWib.slice(0, 7)) === bulan;
      if (opsi.periode === '30_hari') return k.tanggalWib >= awal30 && k.tanggalWib <= opsi.hariIni;
      return true;
    })
    .sort((a, b) => b.tanggalWib.localeCompare(a.tanggalWib) || b.timestamp - a.timestamp)
    .map((k) => ({
      kejadian: k,
      bks: k.baris.reduce((acc, b) => acc + b.qty, 0),
      nilai: k.baris.reduce((acc, b) => acc + (b.subtotal || b.qty * b.hargaSnapshot), 0),
      dibatalkan: batal.has(k.id),
    }));

  const total = baris
    .filter((b) => !b.dibatalkan)
    .reduce<TotalTitipan>(
      (acc, b) => ({
        kali: acc.kali + 1,
        bks: acc.bks + b.bks,
        nilai: acc.nilai + b.nilai,
        uangDiterima: acc.uangDiterima + (b.kejadian.nominalUang || 0),
      }),
      { kali: 0, bks: 0, nilai: 0, uangDiterima: 0 }
    );

  return { baris, total };
}
