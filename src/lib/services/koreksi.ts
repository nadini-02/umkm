import { Kejadian, SaldoStok, BarisKejadian, Pengeluaran } from '@/types';

/*
 * Koreksi (FR-71): catatan yang salah tidak dihapus atau diubah. Pembatalannya adalah catatan baru
 * berjenis "koreksi" yang menunjuk ke catatan asal (koreksiKejadianId) dan membalik seluruh efeknya
 * pada stok dan tagihan. Koreksi memakai tanggal catatan asal, sehingga laporan periode itu ikut benar.
 *
 * Modul ini murni (tanpa Firestore/localStorage) agar bisa diuji dan dipakai di layar maupun di mesin transaksi.
 */

/** Perubahan satu saldo stok, beserta data untuk membuat dokumen saldo bila belum ada. */
export interface EfekStok {
  delta: number;
  batchId: string;
  lokasiId: string;
  varianId: string;
  namaItem: string;
}

export interface EfekTagihan {
  tokoId: string;
  namaToko: string;
  /** Perubahan totalNilaiSeharusnya. */
  seharusnya: number;
  /** Perubahan totalUangDiterima. */
  diterima: number;
}

export interface Efek {
  /** Kunci: id saldo_stok (`${batchId}_${lokasiId}`). */
  stok: Map<string, EfekStok>;
  tagihan: EfekTagihan | null;
}

/** Id catatan koreksi untuk satu catatan asal. Tetap (deterministik) agar satu catatan tidak bisa dibatalkan dua kali. */
export const idKoreksi = (kejadianId: string) => `KOR-${kejadianId}`;

/** Nama barang tanpa awalan "Tarik: " / "Ganti: " dari catatan Tarik & Ganti. */
const namaBersih = (nama: string) => nama.replace(/^(Tarik|Ganti): /, '');

function tambahStok(efek: Efek, lokasiId: string, b: BarisKejadian, delta: number) {
  if (!delta) return;
  const id = `${b.batchId}_${lokasiId}`;
  const ada = efek.stok.get(id);
  if (ada) {
    ada.delta += delta;
  } else {
    efek.stok.set(id, {
      delta,
      batchId: b.batchId,
      lokasiId,
      varianId: b.varianId || '',
      namaItem: namaBersih(b.namaItem),
    });
  }
}

/**
 * Efek sebuah catatan pada saldo, persis seperti yang dilakukan mesin transaksi saat menyimpannya.
 * Harus selalu sejalan dengan executeProduksi/Titip/HitungUlang/TarikGanti/Pembayaran.
 */
export function efekKejadian(k: Kejadian): Efek {
  const efek: Efek = { stok: new Map(), tagihan: null };
  const tokoId = k.tokoId || '';
  const namaToko = k.namaTokoSnapshot || '';

  switch (k.jenis) {
    case 'produksi':
      for (const b of k.baris) tambahStok(efek, 'gudang', b, b.qty);
      break;

    case 'titip':
      for (const b of k.baris) {
        tambahStok(efek, 'gudang', b, -b.qty);
        tambahStok(efek, tokoId, b, b.qty);
      }
      if (k.modelBayar === 'bayar_di_awal') {
        efek.tagihan = { tokoId, namaToko, seharusnya: k.nilaiSeharusnya, diterima: k.nominalUang };
      }
      break;

    case 'hitung_ulang':
      for (const b of k.baris) {
        tambahStok(efek, tokoId, b, -b.qty);
        if (b.statusSisa === 'kembali_ke_gudang') tambahStok(efek, 'gudang', b, b.qtySisa || 0);
      }
      efek.tagihan = { tokoId, namaToko, seharusnya: k.nilaiSeharusnya, diterima: 0 };
      break;

    case 'tarik_ganti': {
      const [lama, baru] = k.baris;
      if (lama) {
        tambahStok(efek, tokoId, lama, -lama.qty);
        if (lama.statusSisa === 'kembali_ke_gudang') tambahStok(efek, 'gudang', lama, lama.qty);
      }
      if (baru) {
        tambahStok(efek, 'gudang', baru, -baru.qty);
        tambahStok(efek, tokoId, baru, baru.qty);
      }
      break;
    }

    case 'pembayaran':
      efek.tagihan = { tokoId, namaToko, seharusnya: 0, diterima: k.nominalUang };
      break;

    case 'pengeluaran':
    case 'koreksi':
      break;
  }

  for (const [id, s] of efek.stok) if (s.delta === 0) efek.stok.delete(id);
  return efek;
}

/** Efek pembatalan: kebalikan persis dari efek catatan asal. */
export function efekPembalik(k: Kejadian): Efek {
  const asal = efekKejadian(k);
  const stok = new Map<string, EfekStok>();
  for (const [id, s] of asal.stok) stok.set(id, { ...s, delta: -s.delta });
  const tagihan = asal.tagihan
    ? { ...asal.tagihan, seharusnya: -asal.tagihan.seharusnya, diterima: -asal.tagihan.diterima }
    : null;
  return { stok, tagihan };
}

/** Peta id catatan asal → catatan koreksi yang membatalkannya. */
export function petaPembatalan(list: Kejadian[]): Map<string, Kejadian> {
  const peta = new Map<string, Kejadian>();
  for (const k of list) if (k.jenis === 'koreksi' && k.koreksiKejadianId) peta.set(k.koreksiKejadianId, k);
  return peta;
}

/**
 * Catatan yang masih berlaku: tanpa catatan yang sudah dibatalkan dan tanpa catatan koreksinya.
 * Karena koreksi membalik efek persis dan bertanggal sama dengan catatan asal, menghapus keduanya
 * dari perhitungan sama dengan menganggap catatan asal tidak pernah ada. Dipakai laporan dan audit.
 */
export function kejadianEfektif(list: Kejadian[]): Kejadian[] {
  const batal = petaPembatalan(list);
  return list.filter((k) => k.jenis !== 'koreksi' && !batal.has(k.id));
}

export interface KekuranganStok {
  saldoId: string;
  namaItem: string;
  lokasiId: string;
  /** Jumlah yang harus dikurangi dari saldo ini. */
  perlu: number;
  /** Saldo saat ini. */
  ada: number;
}

export type HasilPeriksa =
  | { bisa: true }
  | { bisa: false; alasan: 'koreksi' | 'sudah_dibatalkan'; pembatalan?: Kejadian }
  | {
      bisa: false;
      alasan: 'stok_bergerak';
      kekurangan: KekuranganStok[];
      /** Catatan sesudahnya yang memakai barang itu, terbaru dulu: batalkan ini dulu. */
      penghalang: Kejadian[];
    };

/**
 * Apakah catatan ini bisa dibatalkan sekarang. Ditolak bila pembatalannya akan membuat stok minus,
 * artinya barangnya sudah dipakai catatan lain sesudahnya (mis. sudah dihitung ulang atau dititip).
 */
export function periksaPembatalan(k: Kejadian, semua: Kejadian[], saldoStok: SaldoStok[]): HasilPeriksa {
  if (k.jenis === 'koreksi') return { bisa: false, alasan: 'koreksi' };
  const pembatalan = petaPembatalan(semua).get(k.id);
  if (pembatalan) return { bisa: false, alasan: 'sudah_dibatalkan', pembatalan };

  const pembalik = efekPembalik(k);
  const kekurangan: KekuranganStok[] = [];
  for (const [saldoId, s] of pembalik.stok) {
    if (s.delta >= 0) continue;
    const ada = saldoStok.find((x) => x.id === saldoId)?.jumlah ?? 0;
    if (ada + s.delta < 0) {
      kekurangan.push({ saldoId, namaItem: s.namaItem, lokasiId: s.lokasiId, perlu: -s.delta, ada });
    }
  }
  if (kekurangan.length === 0) return { bisa: true };

  // Penghalang: catatan sesudahnya (masih berlaku) yang mengurangi saldo yang sama.
  const kunci = new Set(kekurangan.map((x) => x.saldoId));
  const penghalang = kejadianEfektif(semua)
    .filter((lain) => lain.id !== k.id && lain.timestamp >= k.timestamp)
    .filter((lain) => [...efekKejadian(lain).stok].some(([id, s]) => kunci.has(id) && s.delta < 0))
    .sort((a, b) => b.timestamp - a.timestamp);

  return { bisa: false, alasan: 'stok_bergerak', kekurangan, penghalang };
}

/**
 * Daftar pengeluaran tanpa yang sudah dibatalkan. Pengeluaran baru membawa kejadianId; untuk catatan lama
 * pasangannya dicari dari nominal, kategori, tanggal, dan waktu simpan (keduanya disimpan bersamaan).
 */
export function pengeluaranBerlaku(list: Pengeluaran[], semua: Kejadian[]): Pengeluaran[] {
  const batal = petaPembatalan(semua);
  if (batal.size === 0) return list;
  const dibatalkan = semua.filter((k) => k.jenis === 'pengeluaran' && batal.has(k.id));
  const terpakai = new Set<string>();
  return list.filter((p) => {
    const cocok = p.kejadianId
      ? dibatalkan.find((k) => k.id === p.kejadianId)
      : dibatalkan.find(
          (k) =>
            !terpakai.has(k.id) &&
            k.nominalUang === p.nominal &&
            (k.kategoriPengeluaran || '') === p.kategori &&
            k.tanggalWib === p.tanggalWib &&
            Math.abs(k.timestamp - p.createdAt) < 5000
        );
    if (!cocok) return true;
    terpakai.add(cocok.id);
    return false;
  });
}
