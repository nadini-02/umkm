/**
 * Utilitas format mata uang Rupiah sesuai PRD Bagian 9:
 * Bahasa Indonesia, mata uang Rupiah bulat tanpa desimal.
 */

export function formatRupiah(amount: number): string {
  if (isNaN(amount) || amount === null || amount === undefined) {
    return 'Rp 0';
  }
  const formatted = new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(Math.round(amount));

  return `Rp ${formatted}`;
}

export function parseRupiah(value: string | number): number {
  if (typeof value === 'number') return Math.round(value);
  if (!value) return 0;
  // Hapus semua karakter non-angka kecuali tanda minus
  const cleaned = value.replace(/[^0-9-]/g, '');
  const parsed = parseInt(cleaned, 10);
  return isNaN(parsed) ? 0 : parsed;
}

const SATUAN = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];

function terbilangBulat(n: number): string {
  if (n < 12) return SATUAN[n];
  if (n < 20) return `${SATUAN[n - 10]} belas`;
  if (n < 100) return `${SATUAN[Math.floor(n / 10)]} puluh ${terbilangBulat(n % 10)}`.trim();
  if (n < 200) return `seratus ${terbilangBulat(n - 100)}`.trim();
  if (n < 1000) return `${SATUAN[Math.floor(n / 100)]} ratus ${terbilangBulat(n % 100)}`.trim();
  if (n < 2000) return `seribu ${terbilangBulat(n - 1000)}`.trim();
  if (n < 1_000_000) return `${terbilangBulat(Math.floor(n / 1000))} ribu ${terbilangBulat(n % 1000)}`.trim();
  if (n < 1_000_000_000)
    return `${terbilangBulat(Math.floor(n / 1_000_000))} juta ${terbilangBulat(n % 1_000_000)}`.trim();
  if (n < 1_000_000_000_000)
    return `${terbilangBulat(Math.floor(n / 1_000_000_000))} miliar ${terbilangBulat(n % 1_000_000_000)}`.trim();
  return `${terbilangBulat(Math.floor(n / 1_000_000_000_000))} triliun ${terbilangBulat(n % 1_000_000_000_000)}`.trim();
}

/**
 * Ejaan nominal Rupiah dalam kata, untuk mengecek salah ketik nol.
 * Contoh: 1500000 -> "satu juta lima ratus ribu rupiah"
 */
export function terbilangRupiah(amount: number): string {
  const n = Math.round(Math.abs(amount));
  if (!Number.isFinite(n) || n === 0) return 'nol rupiah';
  const kata = terbilangBulat(n).replace(/\s+/g, ' ');
  return `${amount < 0 ? 'minus ' : ''}${kata} rupiah`;
}

// ---------------- KETIKAN KOLOM NOMINAL ----------------

const pemformatAngka = new Intl.NumberFormat('id-ID');

/** Angka dengan titik ribuan tanpa "Rp", untuk isi kolom nominal. Contoh: 1500000 -> "1.500.000" */
export function formatAngkaRupiah(nilai: number): string {
  return pemformatAngka.format(Math.round(nilai));
}

export interface HasilKetikRupiah {
  /** null = kolom kosong. */
  nilai: number | null;
  /** Jumlah digit di kiri kursor; titik ribuan tidak dihitung karena posisinya berubah tiap ketikan. */
  kursorDigit: number;
}

/**
 * Baca isi kolom nominal (boleh berisi titik ribuan) menjadi angka bulat,
 * dan hitung posisi kursor dalam satuan digit agar kursor tidak melompat ke ujung.
 */
export function bacaKetikanRupiah(mentah: string, posisiKursor: number, maxDigits = 12): HasilKetikRupiah {
  const semua = mentah.replace(/\D/g, '');
  const tanpaNolDepan = semua.replace(/^0+(?=\d)/, '');
  const nolDibuang = semua.length - tanpaNolDepan.length;
  const digit = tanpaNolDepan.slice(0, maxDigits);
  const digitKiri = mentah.slice(0, posisiKursor).replace(/\D/g, '').length;
  return {
    nilai: digit === '' ? null : Number(digit),
    kursorDigit: Math.min(digit.length, Math.max(0, digitKiri - nolDibuang)),
  };
}

/**
 * Tempel teks ke kolom nominal di antara posisi awal..akhir.
 * Akhiran sen seperti ",00" atau ".50" dibuang: Rupiah di aplikasi ini selalu bulat,
 * sedangkan kelompok ribuan selalu tiga digit.
 */
export function bacaTempelRupiah(
  teksTempel: string,
  isiKolom: string,
  awal: number,
  akhir: number,
  maxDigits = 12
): HasilKetikRupiah {
  const tempel = teksTempel.trim().replace(/[.,]\d{1,2}$/, '').replace(/\D/g, '');
  const kiri = isiKolom.slice(0, awal).replace(/\D/g, '');
  const kanan = isiKolom.slice(akhir).replace(/\D/g, '');
  return bacaKetikanRupiah(kiri + tempel + kanan, kiri.length + tempel.length, maxDigits);
}

/**
 * Hapus satu digit dengan Backspace/Delete saat kursor berada tepat di sebelah titik ribuan.
 * Tanpa ini, Backspace hanya menghapus titik, lalu titiknya muncul lagi dan seolah tidak terjadi apa-apa.
 * Mengembalikan null bila karakter di sebelah kursor adalah digit (biarkan browser yang menghapus).
 */
export function hapusMelewatiPemisah(
  isiKolom: string,
  posisi: number,
  arah: 'kiri' | 'kanan'
): { mentah: string; posisi: number } | null {
  const isDigit = (c: string | undefined) => c !== undefined && /\d/.test(c);
  if (arah === 'kiri') {
    if (posisi <= 0 || isDigit(isiKolom[posisi - 1])) return null;
    let i = posisi - 1;
    while (i >= 0 && !isDigit(isiKolom[i])) i--;
    if (i < 0) return null;
    return { mentah: isiKolom.slice(0, i) + isiKolom.slice(i + 1), posisi: i };
  }
  if (posisi >= isiKolom.length || isDigit(isiKolom[posisi])) return null;
  let i = posisi;
  while (i < isiKolom.length && !isDigit(isiKolom[i])) i++;
  if (i >= isiKolom.length) return null;
  return { mentah: isiKolom.slice(0, i) + isiKolom.slice(i + 1), posisi };
}

/** Posisi karakter di teks tampil (yang berisi titik ribuan) tepat setelah digit ke-n. */
export function posisiSetelahDigit(teksTampil: string, n: number): number {
  if (n <= 0) return 0;
  let hitung = 0;
  for (let i = 0; i < teksTampil.length; i++) {
    if (/\d/.test(teksTampil[i]) && ++hitung === n) return i + 1;
  }
  return teksTampil.length;
}
