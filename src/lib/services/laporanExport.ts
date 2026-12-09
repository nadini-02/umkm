import { Kejadian, Mitra } from '@/types';
import { LABEL_KEJADIAN, TUJUAN_TARIKAN } from '@/lib/istilah';
import { formatDateIndo } from '@/lib/utils/date';
import type { SheetExcel, Sel } from '@/lib/utils/xlsx';
import type { ReportSummary, ExpiryAlertItem } from './reportService';

/*
 * Data yang diexport dari halaman Laporan, dipakai bersama oleh tampilan cetak/PDF dan file Excel
 * supaya keduanya selalu berisi angka yang sama dengan layar.
 */

/** Satu baris rincian transaksi: satu baris barang dari sebuah catatan (atau satu baris untuk catatan tanpa barang). */
export interface BarisTransaksi {
  tanggalWib: string;
  jenis: string;
  toko: string;
  barang: string;
  qty: number | null;
  qtyLaku: number | null;
  qtySisa: number | null;
  tujuanSisa: string;
  harga: number | null;
  subtotal: number | null;
  /** Nilai tagih catatan; hanya diisi pada baris pertama catatan agar tidak terhitung ganda. */
  nilaiTagih: number | null;
  /** Uang masuk catatan; hanya pada baris pertama catatan. */
  uangMasuk: number | null;
  /** Uang keluar (pengeluaran); hanya pada baris pertama catatan. */
  uangKeluar: number | null;
  catatan: string;
}

export interface RekonTokoExport {
  toko: Mitra;
  hakTagihPeriode: number;
  kasMasukPeriode: number;
  tagihanTerbukaSaatIni: number;
}

const angkaAtauKosong = (n: number | undefined | null) => (n ? n : null);

/** Rincian transaksi periode, urut dari yang paling awal. Masukan: catatan yang sudah difilter periode & toko. */
export function rincianTransaksi(kejadianDalamPeriode: Kejadian[]): BarisTransaksi[] {
  const urut = [...kejadianDalamPeriode].sort(
    (a, b) => a.tanggalWib.localeCompare(b.tanggalWib) || a.timestamp - b.timestamp
  );

  const hasil: BarisTransaksi[] = [];
  for (const k of urut) {
    const isPengeluaran = k.jenis === 'pengeluaran';
    const uangMasuk = isPengeluaran ? null : angkaAtauKosong(k.nominalUang);
    const uangKeluar = isPengeluaran ? angkaAtauKosong(k.nominalUang) : null;
    const umum = {
      tanggalWib: k.tanggalWib,
      jenis: LABEL_KEJADIAN[k.jenis] ?? k.jenis,
      toko: k.namaTokoSnapshot || (k.tokoId ? k.tokoId : '-'),
      catatan: k.catatan || '',
    };

    if (k.baris.length === 0) {
      hasil.push({
        ...umum,
        barang: isPengeluaran ? k.kategoriPengeluaran || 'Pengeluaran' : '-',
        qty: null,
        qtyLaku: null,
        qtySisa: null,
        tujuanSisa: '',
        harga: null,
        subtotal: null,
        nilaiTagih: angkaAtauKosong(k.nilaiSeharusnya),
        uangMasuk,
        uangKeluar,
      });
      continue;
    }

    k.baris.forEach((b, i) => {
      const pertama = i === 0;
      hasil.push({
        ...umum,
        barang: b.namaItem,
        qty: b.qty,
        qtyLaku: b.qtyLaku ?? null,
        qtySisa: b.qtySisa ?? null,
        tujuanSisa: b.statusSisa ? TUJUAN_TARIKAN[b.statusSisa] : '',
        harga: angkaAtauKosong(b.hargaSnapshot),
        subtotal: angkaAtauKosong(b.subtotal),
        nilaiTagih: pertama ? angkaAtauKosong(k.nilaiSeharusnya) : null,
        uangMasuk: pertama ? uangMasuk : null,
        uangKeluar: pertama ? uangKeluar : null,
      });
    });
  }
  return hasil;
}

export interface DataWorkbookLaporan {
  judulPeriode: string;
  cakupan: string;
  isStoreFilterActive: boolean;
  dicetakPada: string;
  summary: ReportSummary;
  totalPiutangAktif: number;
  rekonToko: RekonTokoExport[];
  peringatanKadaluarsa: ExpiryAlertItem[];
  transaksi: BarisTransaksi[];
}

const KEPALA_TRANSAKSI = [
  'Tanggal',
  'Jenis',
  'Toko',
  'Barang / Kategori',
  'Jumlah (bks)',
  'Laku',
  'Sisa',
  'Sisa Dibawa',
  'Harga Satuan (Rp)',
  'Subtotal (Rp)',
  'Nilai Tagih (Rp)',
  'Uang Masuk (Rp)',
  'Uang Keluar (Rp)',
  'Catatan',
];

const jumlahkan = (list: (number | null)[]) => list.reduce<number>((a, b) => a + (b || 0), 0);

/** Menyusun sheet-sheet Excel laporan dari data yang sama dengan yang tampil di layar. */
export function susunSheetLaporan(d: DataWorkbookLaporan): SheetExcel[] {
  const s = d.summary;

  const ringkasan: Sel[][] = [
    ['Laporan Keuangan & Rekonsiliasi Penjualan - UMKM Snack Warisan Mandeh'],
    ['Periode', d.judulPeriode],
    ['Cakupan', d.cakupan],
    ['Dicetak', d.dicetakPada],
    [],
    ['Arus Kas', 'Nilai (Rp)'],
    ['Pemasukan Kas Riil', s.totalPemasukanKas],
    ['Pengeluaran Operasional', s.totalPengeluaran],
    ['Arus Kas Bersih', s.arusKasBersih],
    [],
    ['Tagihan & Piutang', 'Nilai (Rp)'],
    ['Hak Tagih Terbentuk (Periode Ini)', s.totalNilaiSeharusnya],
    [d.isStoreFilterActive ? 'Piutang Terbuka Toko Ini' : 'Total Piutang Belum Lunas (Seluruh Toko)', d.totalPiutangAktif],
    [],
    ['Barang', 'Jumlah'],
    ['Total Terjual (bks)', s.totalQtyTerjual],
    ['Barang Terbuang (bks)', s.totalBarangTerbuangQty],
    ['Estimasi Nilai Barang Terbuang (Rp)', s.totalBarangTerbuangNilai],
  ];

  const transaksi: Sel[][] = [
    KEPALA_TRANSAKSI,
    ...d.transaksi.map((t) => [
      formatDateIndo(t.tanggalWib),
      t.jenis,
      t.toko,
      t.barang,
      t.qty,
      t.qtyLaku,
      t.qtySisa,
      t.tujuanSisa,
      t.harga,
      t.subtotal,
      t.nilaiTagih,
      t.uangMasuk,
      t.uangKeluar,
      t.catatan,
    ]),
    [
      'Total',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      jumlahkan(d.transaksi.map((t) => t.nilaiTagih)),
      jumlahkan(d.transaksi.map((t) => t.uangMasuk)),
      jumlahkan(d.transaksi.map((t) => t.uangKeluar)),
      '',
    ],
  ];

  const produk: Sel[][] = [
    ['Peringkat', 'Varian Snack', 'Terjual (bks)', 'Total Omzet (Rp)'],
    ...s.produkTerjual.map((p, i) => [i + 1, p.namaItem, p.qtyLaku, p.subtotal]),
    ['', 'Total', s.totalQtyTerjual, s.produkTerjual.reduce((a, p) => a + p.subtotal, 0)],
  ];

  const rekon: Sel[][] = [
    ['Toko Mitra', 'Alamat', 'Model Bayar', 'Hak Tagih Periode Ini (Rp)', 'Kas Masuk Periode Ini (Rp)', 'Sisa Tagihan Terbuka (Rp)'],
    ...d.rekonToko.map((r) => [
      r.toko.namaToko,
      r.toko.alamat || '-',
      r.toko.modelBayarBawaan === 'bayar_di_awal' ? 'Bayar di Awal' : 'Sesuai Laku',
      r.hakTagihPeriode,
      r.kasMasukPeriode,
      r.tagihanTerbukaSaatIni,
    ]),
    [
      `Total (${d.rekonToko.length} Toko)`,
      '',
      '',
      d.rekonToko.reduce((a, r) => a + r.hakTagihPeriode, 0),
      d.rekonToko.reduce((a, r) => a + r.kasMasukPeriode, 0),
      d.rekonToko.reduce((a, r) => a + r.tagihanTerbukaSaatIni, 0),
    ],
  ];

  const pengeluaran: Sel[][] = d.isStoreFilterActive
    ? [['Kategori', 'Nominal (Rp)'], ['Pengeluaran umum usaha tidak ditampilkan saat filter toko aktif.']]
    : [
        ['Kategori', 'Nominal (Rp)'],
        ...s.pengeluaranPerKategori.map((p) => [p.kategori, p.nominal]),
        ['Total', s.totalPengeluaran],
      ];

  const terbuang: Sel[][] = [
    ['Barang', 'Jumlah (bks)', 'Estimasi Nilai (Rp)', 'Alasan'],
    ...s.daftarBarangTerbuang.map((w) => [w.namaItem, w.qty, w.nilaiEstimasi, w.alasan]),
    ['Total', s.totalBarangTerbuangQty, s.totalBarangTerbuangNilai, ''],
  ];

  const kadaluarsa: Sel[][] = [
    ['Barang', 'Batch', 'Lokasi', 'Tanggal Kadaluarsa', 'Status', 'Jumlah (bks)'],
    ...d.peringatanKadaluarsa.map((a) => [
      a.namaItem,
      a.batchId,
      a.lokasiNama,
      formatDateIndo(a.tglKadaluarsa),
      a.status === 'expired' ? 'Kadaluarsa' : `${a.sisaHari} hari lagi`,
      a.jumlah,
    ]),
  ];

  /**
   * Tabel satu-satunya di sheet: kepala di baris 0, filter di atas data. Baris total (baris terakhir
   * masukan) dipisah satu baris kosong agar Excel tidak memasukkannya ke area filter.
   */
  const tabelDenganTotal = (rows: Sel[][]): Pick<SheetExcel, 'baris' | 'tabel' | 'barisTebal'> => {
    const data = rows.slice(0, -1);
    const total = rows[rows.length - 1];
    return {
      baris: [...data, [], total],
      tabel: [{ kepala: 0, akhir: data.length - 1, kolom: rows[0].length, filter: true, barisTotal: data.length + 1 }],
      barisTebal: [data.length + 1],
    };
  };

  return [
    {
      nama: 'Ringkasan',
      baris: ringkasan,
      lebarKolom: [42, 24],
      barisTebal: [0],
      tabel: [
        { kepala: 5, akhir: 8, kolom: 2 },
        { kepala: 10, akhir: 12, kolom: 2 },
        { kepala: 14, akhir: 17, kolom: 2 },
      ],
    },
    {
      nama: 'Rincian Transaksi',
      ...tabelDenganTotal(transaksi),
      lebarKolom: [14, 16, 22, 34, 12, 8, 8, 18, 16, 15, 16, 16, 16, 40],
      bekukanBaris: 1,
    },
    { nama: 'Produk Terjual', ...tabelDenganTotal(produk), lebarKolom: [10, 34, 14, 18], bekukanBaris: 1 },
    { nama: 'Rekonsiliasi Toko', ...tabelDenganTotal(rekon), lebarKolom: [26, 26, 16, 24, 24, 24], bekukanBaris: 1 },
    d.isStoreFilterActive
      ? { nama: 'Pengeluaran', baris: pengeluaran, lebarKolom: [30, 18], tabel: [{ kepala: 0, akhir: 1, kolom: 2 }] }
      : { nama: 'Pengeluaran', ...tabelDenganTotal(pengeluaran), lebarKolom: [30, 18] },
    { nama: 'Barang Terbuang', ...tabelDenganTotal(terbuang), lebarKolom: [34, 14, 18, 30], bekukanBaris: 1 },
    {
      nama: 'Kadaluarsa',
      baris: kadaluarsa,
      lebarKolom: [34, 20, 22, 18, 14, 14],
      tabel: [{ kepala: 0, akhir: kadaluarsa.length - 1, kolom: 6, filter: true }],
      bekukanBaris: 1,
    },
  ];
}

/** Nama file export: Laporan-Warisan-Mandeh-<periode>[-<toko>].<ext> */
export function namaFileLaporan(dateValue: string, namaToko: string | undefined, ext: string): string {
  const toko = namaToko
    ? '-' + namaToko.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    : '';
  return `Laporan-Warisan-Mandeh-${dateValue}${toko}.${ext}`;
}
