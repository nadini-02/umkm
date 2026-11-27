export type PaymentModel = 'bayar_di_awal' | 'sesuai_laku';

export type EventType =
  | 'produksi'
  | 'titip'
  | 'hitung_ulang'
  | 'tarik_ganti'
  | 'pembayaran'
  | 'pengeluaran'
  | 'koreksi';

export interface Produk {
  id: string;
  nama: string;
  kategori: string;
  aktif: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface VarianKemasan {
  id: string;
  produkId: string;
  jenisKemasan: string; // Kotak, Plastik, Toples, dsb.
  isi: string;          // 250g, 500g, 10 pcs, dsb.
  hargaBawaan: number;  // Rupiah integer
  aktif: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface BatchProduksi {
  id: string;           // Format: BATCH-YYYYMMDD-XXX
  produkId: string;
  varianId: string;
  namaProdukSnapshot: string;
  varianSnapshot: string;
  tglProduksi: string;   // YYYY-MM-DD
  tglKadaluarsa: string; // YYYY-MM-DD
  jumlahAwal: number;
  createdAt: number;
}

export interface Mitra {
  id: string;
  namaToko: string;
  kontak: string;
  alamat: string;
  modelBayarBawaan: PaymentModel;
  catatan: string;
  aktif: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface BarisKejadian {
  batchId: string;
  varianId: string;
  namaItem: string;
  qty: number;
  hargaSnapshot: number;
  subtotal: number;
  statusSisa?: 'kembali_ke_gudang' | 'dibuang';
  qtyLaku?: number;
  qtySisa?: number;
}

export interface Kejadian {
  id: string;
  jenis: EventType;
  tanggalWib: string; // YYYY-MM-DD
  bulanWib: string;   // YYYY-MM
  tahunWib: string;   // YYYY
  timestamp: number;
  tokoId?: string;
  namaTokoSnapshot?: string;
  modelBayar?: PaymentModel;
  baris: BarisKejadian[];
  nominalUang: number;      // Uang fisik diterima / dikeluarkan
  nilaiSeharusnya: number;  // Nilai hak tagih terbentuk
  kategoriPengeluaran?: string;
  /** Hanya pada jenis "koreksi": id catatan asal yang dibatalkan. */
  koreksiKejadianId?: string;
  /** Hanya pada jenis "koreksi": jenis catatan asal, untuk label di riwayat. */
  jenisDikoreksi?: EventType;
  catatan?: string;
}

export interface SaldoStok {
  id: string;               // `${batchId}_${lokasiId}`
  batchId: string;
  lokasiId: string;         // 'gudang' atau tokoId
  varianId: string;
  produkId: string;
  namaItemSnapshot: string;
  tglKadaluarsa: string;
  jumlah: number;
  updatedAt: number;
}

export interface SaldoTagihan {
  id: string;               // tokoId
  tokoId: string;
  namaToko: string;
  totalNilaiSeharusnya: number;
  totalUangDiterima: number;
  tagihanTerbuka: number;   // totalNilaiSeharusnya - totalUangDiterima
  updatedAt: number;
}

export interface Pengeluaran {
  id: string;
  nominal: number;
  kategori: string;
  tanggalWib: string;
  catatan?: string;
  createdAt: number;
  /** Catatan kejadian yang menyertainya, untuk mengenali pengeluaran yang dibatalkan. */
  kejadianId?: string;
}
