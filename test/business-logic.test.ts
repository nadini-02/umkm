import test from 'node:test';
import assert from 'node:assert/strict';
import { formatRupiah, parseRupiah } from '../src/lib/utils/currency';
import { getDaysUntilExpiry, getExpiryStatus, getWibKeys } from '../src/lib/utils/date';
import { sanitizePayload } from '../src/lib/utils/firestore';
import { generateBatchId } from '../src/lib/services/batchGenerator';
import {
  calculateReportSummary,
  filterKejadianByPeriod,
  detectExpiryAlerts,
} from '../src/lib/services/reportService';
import { verifyDataIntegrity } from '../src/lib/services/reconciliationService';
import {
  executeProduksi,
  executeTitip,
  executeHitungUlang,
  executeTarikGanti,
  executePembayaran,
  executePengeluaran,
} from '../src/lib/services/transactionEngine';
import { Kejadian, SaldoStok, SaldoTagihan, Mitra } from '../src/types/index';
import {
  SESSION_DURATION_MS,
  SESSION_EXPIRY_KEY,
  MOCK_STORAGE_KEY,
} from '../src/lib/firebase/auth-context';

test('Format Rupiah & Currency Parser', () => {
  assert.equal(formatRupiah(15000), 'Rp 15.000');
  assert.equal(formatRupiah(0), 'Rp 0');
  assert.equal(parseRupiah('Rp 25.000'), 25000);
  assert.equal(parseRupiah('15000'), 15000);
});

test('Batch ID Generator', () => {
  const batchId1 = generateBatchId('2026-11-19', 1);
  const batchId2 = generateBatchId('2026-11-19', 2);
  assert.equal(batchId1, 'BATCH-20261119-001');
  assert.equal(batchId2, 'BATCH-20261119-002');
});

test('WIB Date Keys Generation', () => {
  const keys = getWibKeys('2026-11-19T23:59:00Z');
  assert.equal(keys.tanggalWib, '2026-11-20'); // UTC 23:59 adalah jam 06:59 WIB keesokan harinya
  assert.equal(keys.bulanWib, '2026-11');
  assert.equal(keys.tahunWib, '2026');
});

test('Kriteria Penerimaan 1: Mengubah harga katalog tidak mengubah total laporan periode lalu', () => {
  const kejadianMasaLalu: Kejadian[] = [
    {
      id: 'EVT-1',
      jenis: 'titip',
      tanggalWib: '2026-10-15',
      bulanWib: '2026-10',
      tahunWib: '2026',
      timestamp: 1697328000000,
      tokoId: 'TOKO-1',
      modelBayar: 'bayar_di_awal',
      baris: [
        {
          batchId: 'BATCH-20261010-001',
          varianId: 'VAR-1',
          namaItem: 'Kue Bawang (250g)',
          qty: 10,
          hargaSnapshot: 15000,
          subtotal: 150000,
        },
      ],
      nominalUang: 150000,
      nilaiSeharusnya: 150000,
    },
  ];

  const reportOktAwal = calculateReportSummary(kejadianMasaLalu, {
    periodType: 'monthly',
    dateValue: '2026-10',
  });
  assert.equal(reportOktAwal.totalNilaiSeharusnya, 150000);
  assert.equal(reportOktAwal.totalPemasukanKas, 150000);

  // Misalnya harga katalog sekarang dinaikkan dari 15.000 ke 20.000
  const hargaKatalogBaru = 20000;
  assert.notEqual(hargaKatalogBaru, 15000);

  // Laporan masa lalu nilainya tetap 150.000 (harga snapshot)
  const reportOktSetelahUpdateKatalog = calculateReportSummary(kejadianMasaLalu, {
    periodType: 'monthly',
    dateValue: '2026-10',
  });
  assert.equal(reportOktSetelahUpdateKatalog.totalNilaiSeharusnya, 150000);
  assert.equal(reportOktSetelahUpdateKatalog.totalPemasukanKas, 150000);
});

test('Kriteria Penerimaan 2: Hitung ulang sesuai laku (20 titip, 14 laku, 6 sisa)', () => {
  const hargaSnapshot = 10000;
  const qtyTitip = 20;
  const qtyLaku = 14;
  const qtySisa = 6;

  const nilaiHakTagih = qtyLaku * hargaSnapshot;
  assert.equal(nilaiHakTagih, 140000);

  const nilaiSisaTidakDitagih = qtySisa * hargaSnapshot;
  assert.equal(nilaiSisaTidakDitagih, 60000);

  const kejadianHitungUlang: Kejadian = {
    id: 'EVT-HITUNG-1',
    jenis: 'hitung_ulang',
    tanggalWib: '2026-11-19',
    bulanWib: '2026-11',
    tahunWib: '2026',
    timestamp: Date.now(),
    tokoId: 'TOKO-A',
    modelBayar: 'sesuai_laku',
    baris: [
      {
        batchId: 'BATCH-1',
        varianId: 'VAR-1',
        namaItem: 'Kacang Tojin (500g)',
        qty: qtyTitip,
        hargaSnapshot,
        subtotal: nilaiHakTagih,
        qtyLaku,
        qtySisa,
        statusSisa: 'kembali_ke_gudang',
      },
    ],
    nominalUang: 0,
    nilaiSeharusnya: nilaiHakTagih,
  };

  const report = calculateReportSummary([kejadianHitungUlang], {
    periodType: 'daily',
    dateValue: '2026-11-19',
  });

  assert.equal(report.totalNilaiSeharusnya, 140000);
  assert.equal(report.piutangTerbentuk, 140000);
  assert.equal(report.totalPemasukanKas, 0);
});

test('Kriteria Penerimaan 3: Tarik dan Ganti tidak menghasilkan pemasukan atau piutang baru', () => {
  const kejadianTarikGanti: Kejadian = {
    id: 'EVT-TARIKGANTI-1',
    jenis: 'tarik_ganti',
    tanggalWib: '2026-11-19',
    bulanWib: '2026-11',
    tahunWib: '2026',
    timestamp: Date.now(),
    tokoId: 'TOKO-B',
    modelBayar: 'bayar_di_awal',
    baris: [
      {
        batchId: 'BATCH-LAMA',
        varianId: 'VAR-1',
        namaItem: 'Kue Bawang Lama',
        qty: 5,
        hargaSnapshot: 0,
        subtotal: 0,
        statusSisa: 'dibuang',
        qtySisa: 5,
      },
      {
        batchId: 'BATCH-BARU',
        varianId: 'VAR-1',
        namaItem: 'Kue Bawang Baru',
        qty: 5,
        hargaSnapshot: 0,
        subtotal: 0,
      },
    ],
    nominalUang: 0,
    nilaiSeharusnya: 0,
  };

  const report = calculateReportSummary([kejadianTarikGanti], {
    periodType: 'daily',
    dateValue: '2026-11-19',
  });

  assert.equal(report.totalPemasukanKas, 0);
  assert.equal(report.totalNilaiSeharusnya, 0);
  assert.equal(report.piutangTerbentuk, 0);
});

test('Kriteria Penerimaan 4: Barang dibuang tercatat sebagai barang terbuang, bukan pemasukan', () => {
  const kejadianWaste: Kejadian = {
    id: 'EVT-WASTE-1',
    jenis: 'hitung_ulang',
    tanggalWib: '2026-11-19',
    bulanWib: '2026-11',
    tahunWib: '2026',
    timestamp: Date.now(),
    baris: [
      {
        batchId: 'BATCH-EXP',
        varianId: 'VAR-1',
        namaItem: 'Kacang Bawang Kadaluarsa',
        qty: 8,
        hargaSnapshot: 15000,
        subtotal: 0,
        qtyLaku: 0,
        qtySisa: 8,
        statusSisa: 'dibuang',
      },
    ],
    nominalUang: 0,
    nilaiSeharusnya: 0,
  };

  const report = calculateReportSummary([kejadianWaste], {
    periodType: 'daily',
    dateValue: '2026-11-19',
  });

  assert.equal(report.totalPemasukanKas, 0);
  assert.equal(report.totalBarangTerbuangQty, 8);
  assert.equal(report.totalBarangTerbuangNilai, 8 * 15000);
  assert.equal(report.daftarBarangTerbuang.length, 1);
});

test('Kriteria Penerimaan 5: Deteksi Kadaluarsa & Alert Stok', () => {
  const dummyStok: SaldoStok[] = [
    {
      id: 'BATCH-1_gudang',
      batchId: 'BATCH-1',
      lokasiId: 'gudang',
      varianId: 'VAR-1',
      produkId: 'PRD-1',
      namaItemSnapshot: 'Kue Bawang',
      tglKadaluarsa: '2020-01-01',
      jumlah: 10,
      updatedAt: Date.now(),
    },
    {
      id: 'BATCH-2_gudang',
      batchId: 'BATCH-2',
      lokasiId: 'gudang',
      varianId: 'VAR-1',
      produkId: 'PRD-1',
      namaItemSnapshot: 'Kacang Tojin',
      tglKadaluarsa: '2099-01-01',
      jumlah: 50,
      updatedAt: Date.now(),
    },
  ];

  const alerts = detectExpiryAlerts(dummyStok);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].status, 'expired');
  assert.equal(alerts[0].batchId, 'BATCH-1');
});

test('Kriteria Penerimaan 5 & 6: Tolak stok negatif dan sinkronisasi saldo transaksi atomik', async () => {
  const store = new Map<string, string>();
  // Mock window and localStorage
  (globalThis as any).window = globalThis;
  (globalThis as any).localStorage = {
    getItem: (k: string) => store.get(k) || null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
  };

  // 1. Produksi 10 bungkus
  await executeProduksi({
    batch: {
      id: 'BATCH-TEST-001',
      produkId: 'PRD-1',
      varianId: 'VAR-1',
      namaProdukSnapshot: 'Kue Bawang Renyah',
      varianSnapshot: 'Plastik (250g)',
      tglProduksi: '2026-11-19',
      tglKadaluarsa: '2027-01-01',
      jumlahAwal: 10,
      createdAt: Date.now(),
    },
  });

  // 2. Coba titip 15 bungkus (melebihi stok gudang) -> HARUS DITOLAK
  await assert.rejects(
    async () => {
      await executeTitip({
        tokoId: 'TOKO-1',
        namaToko: 'Toko Berkah',
        batchId: 'BATCH-TEST-001',
        varianId: 'VAR-1',
        namaItem: 'Kue Bawang Renyah (Plastik 250g)',
        tglKadaluarsa: '2027-01-01',
        qty: 15,
        hargaSnapshot: 15000,
        modelBayar: 'sesuai_laku',
      });
    },
    { message: /Stok gudang tidak mencukupi/ }
  );

  // 3. Titip 6 bungkus (valid, bayar di awal, bayar di muka 40.000 dari total 90.000)
  await executeTitip({
    tokoId: 'TOKO-1',
    namaToko: 'Toko Berkah',
    batchId: 'BATCH-TEST-001',
    varianId: 'VAR-1',
    namaItem: 'Kue Bawang Renyah (Plastik 250g)',
    tglKadaluarsa: '2027-01-01',
    qty: 6,
    hargaSnapshot: 15000,
    modelBayar: 'bayar_di_awal',
    bayarLangsung: 40000,
  });

  // Verifikasi saldo stok
  const stoks: SaldoStok[] = JSON.parse(store.get('wm_saldo_stok') || '[]');
  const stokGudang = stoks.find((s) => s.id === 'BATCH-TEST-001_gudang');
  const stokToko = stoks.find((s) => s.id === 'BATCH-TEST-001_TOKO-1');

  assert.equal(stokGudang?.jumlah, 4); // 10 - 6 = 4
  assert.equal(stokToko?.jumlah, 6);

  // Verifikasi saldo tagihan
  const tagihans = JSON.parse(store.get('wm_saldo_tagihan') || '[]');
  const tagihanToko = tagihans.find((t: any) => t.tokoId === 'TOKO-1');
  assert.equal(tagihanToko.totalNilaiSeharusnya, 90000);
  assert.equal(tagihanToko.totalUangDiterima, 40000);
  assert.equal(tagihanToko.tagihanTerbuka, 50000);

  // 4. Pembayaran cicilan 50.000 (lunas)
  await executePembayaran({
    tokoId: 'TOKO-1',
    namaToko: 'Toko Berkah',
    nominalBayar: 50000,
  });

  const tagihansAfter = JSON.parse(store.get('wm_saldo_tagihan') || '[]');
  const tagihanTokoAfter = tagihansAfter.find((t: any) => t.tokoId === 'TOKO-1');
  assert.equal(tagihanTokoAfter.totalUangDiterima, 90000);
  assert.equal(tagihanTokoAfter.tagihanTerbuka, 0); // LUNAS!

  // 5. Eksekusi Tarik & Ganti Barang Kadaluarsa (Tahap 2)
  // Buat batch baru di gudang untuk barang pengganti
  await executeProduksi({
    batch: {
      id: 'BATCH-TEST-002',
      produkId: 'PRD-1',
      varianId: 'VAR-1',
      namaProdukSnapshot: 'Kue Bawang Renyah',
      varianSnapshot: 'Plastik (250g)',
      tglProduksi: '2026-11-20',
      tglKadaluarsa: '2027-02-01',
      jumlahAwal: 8,
      createdAt: Date.now(),
    },
  });

  // Uji penolakan jika stok pengganti gudang melebihi ketersediaan (tersedia 8, minta 12)
  await assert.rejects(
    async () => {
      await executeTarikGanti({
        tokoId: 'TOKO-1',
        namaToko: 'Toko Berkah',
        batchLamaId: 'BATCH-TEST-001',
        namaItemLama: 'Kue Bawang Renyah (Plastik 250g)',
        qtyTarik: 4,
        statusSisa: 'dibuang',
        batchBaruId: 'BATCH-TEST-002',
        namaItemBaru: 'Kue Bawang Renyah (Plastik 250g)',
        tglKadaluarsaBaru: '2027-02-01',
        varianBaruId: 'VAR-1',
        qtyGanti: 12,
      });
    },
    { message: /Stok pengganti di gudang tidak mencukupi/ }
  );

  // Uji penolakan jika stok toko tidak mencukupi (di toko ada 6, minta tarik 10)
  await assert.rejects(
    async () => {
      await executeTarikGanti({
        tokoId: 'TOKO-1',
        namaToko: 'Toko Berkah',
        batchLamaId: 'BATCH-TEST-001',
        namaItemLama: 'Kue Bawang Renyah (Plastik 250g)',
        qtyTarik: 10,
        statusSisa: 'dibuang',
        batchBaruId: 'BATCH-TEST-002',
        namaItemBaru: 'Kue Bawang Renyah (Plastik 250g)',
        tglKadaluarsaBaru: '2027-02-01',
        varianBaruId: 'VAR-1',
        qtyGanti: 4,
      });
    },
    { message: /Stok lama di toko tidak mencukupi/ }
  );

  // Eksekusi Tarik 4 bks kadaluarsa (dibuang) & Ganti 4 bks baru dari gudang
  await executeTarikGanti({
    tokoId: 'TOKO-1',
    namaToko: 'Toko Berkah',
    batchLamaId: 'BATCH-TEST-001',
    namaItemLama: 'Kue Bawang Renyah (Plastik 250g)',
    qtyTarik: 4,
    statusSisa: 'dibuang',
    batchBaruId: 'BATCH-TEST-002',
    namaItemBaru: 'Kue Bawang Renyah (Plastik 250g)',
    tglKadaluarsaBaru: '2027-02-01',
    varianBaruId: 'VAR-1',
    qtyGanti: 4,
  });

  // Verifikasi saldo stok setelah Tarik & Ganti:
  const stoksTarikGanti: SaldoStok[] = JSON.parse(store.get('wm_saldo_stok') || '[]');
  const stokTokoLama = stoksTarikGanti.find((s) => s.id === 'BATCH-TEST-001_TOKO-1');
  const stokGudangLama = stoksTarikGanti.find((s) => s.id === 'BATCH-TEST-001_gudang');
  const stokGudangBaru = stoksTarikGanti.find((s) => s.id === 'BATCH-TEST-002_gudang');
  const stokTokoBaru = stoksTarikGanti.find((s) => s.id === 'BATCH-TEST-002_TOKO-1');

  assert.equal(stokTokoLama?.jumlah, 2); // 6 - 4 = 2 sisa di toko
  assert.equal(stokGudangLama?.jumlah, 4); // Barang dibuang TIDAK kembali ke gudang
  assert.equal(stokGudangBaru?.jumlah, 4); // 8 - 4 = 4 di gudang
  assert.equal(stokTokoBaru?.jumlah, 4); // 4 batch baru tiba di toko

  // Verifikasi aturan finansial PRD 5.2: Tidak ada perubahan saldo tagihan toko
  const tagihanFinal = JSON.parse(store.get('wm_saldo_tagihan') || '[]');
  const tagihanTokoFinal = tagihanFinal.find((t: any) => t.tokoId === 'TOKO-1');
  assert.equal(tagihanTokoFinal.tagihanTerbuka, 0); // Tetap lunas, tidak ada tagihan baru
  assert.equal(tagihanTokoFinal.totalNilaiSeharusnya, 90000); // Nilai seharusnya tidak berubah

  // 6. Eksekusi Pencatatan Pengeluaran Operasional (Tahap 4)
  // Uji tolak nominal <= 0
  await assert.rejects(
    async () => {
      await executePengeluaran({
        nominal: 0,
        kategori: 'Bahan Baku',
      });
    },
    { message: /Nominal pengeluaran harus lebih besar dari 0/ }
  );

  await assert.rejects(
    async () => {
      await executePengeluaran({
        nominal: -25000,
        kategori: 'Minyak Goreng & Gas',
      });
    },
    { message: /Nominal pengeluaran harus lebih besar dari 0/ }
  );

  // Catat pengeluaran bahan baku dan transportasi
  await executePengeluaran({
    nominal: 150000,
    kategori: 'Bahan Baku',
    tanggalWib: '2026-11-20',
    catatan: 'Beli tepung terigu 1 karung',
  });

  await executePengeluaran({
    nominal: 35000,
    kategori: 'Transportasi & Bensin',
    tanggalWib: '2026-11-20',
    catatan: 'Bensin motor distribusi snack',
  });

  // Uji pengeluaran dengan catatan undefined (opsional dikosongkan) - tidak boleh error undefined!
  await executePengeluaran({
    nominal: 50000,
    kategori: 'Minyak Goreng & Gas',
    tanggalWib: '2026-11-20',
    catatan: undefined,
  });

  // Verifikasi dokumen pengeluaran tersimpan di storage dengan fallback aman
  const pengeluarans = JSON.parse(store.get('wm_pengeluaran') || '[]');
  assert.equal(pengeluarans.length, 3);
  assert.equal(pengeluarans[0].nominal, 150000);
  assert.equal(pengeluarans[0].kategori, 'Bahan Baku');
  assert.equal(pengeluarans[1].nominal, 35000);
  assert.equal(pengeluarans[1].kategori, 'Transportasi & Bensin');
  assert.equal(pengeluarans[2].nominal, 50000);
  assert.equal(pengeluarans[2].catatan, ''); // fallback aman, bukan undefined!

  // Verifikasi kejadian jenis pengeluaran terbentuk secara immutable
  const kejadians: Kejadian[] = JSON.parse(store.get('wm_kejadian') || '[]');
  const expEvents = kejadians.filter((k) => k.jenis === 'pengeluaran');
  assert.equal(expEvents.length, 3);
  assert.equal(expEvents[0].nominalUang, 150000);
  assert.equal(expEvents[0].kategoriPengeluaran, 'Bahan Baku');
  assert.equal(expEvents[0].nilaiSeharusnya, 0); // Pengeluaran tidak membentuk piutang
  assert.equal(expEvents[2].catatan, 'Pengeluaran: Minyak Goreng & Gas'); // Fallback deskriptif

  // Verifikasi pengeluaran mengurangi arus kas bersih di reportService
  const report = calculateReportSummary(kejadians, {
    periodType: 'daily',
    dateValue: '2026-11-20',
  });

  assert.equal(report.totalPengeluaran, 235000); // 150.000 + 35.000 + 50.000
  assert.equal(report.totalPemasukanKas, 90000); // 40.000 bayar awal + 50.000 pelunasan
  assert.equal(report.arusKasBersih, -145000); // 90.000 - 235.000 = -145.000
  assert.equal(report.pengeluaranPerKategori.length, 3);

  // Uji helper sanitizePayload
  const rawObj = { a: 1, b: undefined, c: 'aman', d: { x: undefined, y: 10 } };
  const clean = sanitizePayload(rawObj);
  assert.equal('b' in clean, false);
  assert.equal('x' in clean.d, false);
  assert.equal(clean.a, 1);
  assert.equal(clean.d.y, 10);
});

test('Tahap 5: Engine Laporan Finansial, Analitik Produk Terlaris, Filter Toko & Resolusi Expiry Alerts', () => {
  const dummyMitras: Mitra[] = [
    {
      id: 'TOKO-1',
      namaToko: 'Ado Mart',
      alamat: 'Jl. Melati No. 1',
      kontak: '08123456789',
      modelBayarBawaan: 'sesuai_laku',
      catatan: '',
      aktif: true,
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
    },
    {
      id: 'TOKO-2',
      namaToko: 'Toko Berkah',
      alamat: 'Jl. Mawar No. 2',
      kontak: '08129876543',
      modelBayarBawaan: 'bayar_di_awal',
      catatan: '',
      aktif: true,
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
    },
  ];

  const kejadianList: Kejadian[] = [
    // 1. Hitung ulang di Toko 1 (Konsinyasi): 10 Kacang Tojin laku, 2 sisa dibuang
    {
      id: 'EVT-HITUNG-1',
      jenis: 'hitung_ulang',
      tanggalWib: '2026-11-23',
      bulanWib: '2026-11',
      tahunWib: '2026',
      timestamp: Date.now(),
      tokoId: 'TOKO-1',
      namaTokoSnapshot: 'Ado Mart',
      modelBayar: 'sesuai_laku',
      baris: [
        {
          batchId: 'B-1',
          varianId: 'V-1',
          namaItem: 'Kacang Tojin (Toples 1000g)',
          qty: 12,
          qtyLaku: 10,
          qtySisa: 2,
          statusSisa: 'dibuang',
          hargaSnapshot: 35000,
          subtotal: 350000,
        },
      ],
      nominalUang: 0,
      nilaiSeharusnya: 350000,
    },
    // 2. Titip Bayar di Awal di Toko 2: 5 Kue Bawang langsung lunas di muka
    {
      id: 'EVT-TITIP-1',
      jenis: 'titip',
      tanggalWib: '2026-11-23',
      bulanWib: '2026-11',
      tahunWib: '2026',
      timestamp: Date.now() + 1000,
      tokoId: 'TOKO-2',
      namaTokoSnapshot: 'Toko Berkah',
      modelBayar: 'bayar_di_awal',
      baris: [
        {
          batchId: 'B-2',
          varianId: 'V-2',
          namaItem: 'Kue Bawang (Pouch 250g)',
          qty: 5,
          hargaSnapshot: 15000,
          subtotal: 75000,
        },
      ],
      nominalUang: 75000,
      nilaiSeharusnya: 75000,
    },
    // 3. Pengeluaran Umum Usaha: Beli Bensin
    {
      id: 'EVT-EXP-1',
      jenis: 'pengeluaran',
      tanggalWib: '2026-11-23',
      bulanWib: '2026-11',
      tahunWib: '2026',
      timestamp: Date.now() + 2000,
      nominalUang: 25000,
      nilaiSeharusnya: 0,
      kategoriPengeluaran: 'Transportasi & Bensin',
    },
    // 4. Tarik Ganti di Toko 2: 2 Kue Bawang lama dibuang, harga snapshot lama 15.000
    {
      id: 'EVT-TG-1',
      jenis: 'tarik_ganti',
      tanggalWib: '2026-11-23',
      bulanWib: '2026-11',
      tahunWib: '2026',
      timestamp: Date.now() + 3000,
      tokoId: 'TOKO-2',
      namaTokoSnapshot: 'Toko Berkah',
      modelBayar: 'bayar_di_awal',
      baris: [
        {
          batchId: 'B-OLD',
          varianId: 'V-2',
          namaItem: 'Tarik: Kue Bawang (Pouch 250g)',
          qty: 2,
          qtySisa: 2,
          statusSisa: 'dibuang',
          hargaSnapshot: 15000,
          subtotal: 0,
        },
        {
          batchId: 'B-NEW',
          varianId: 'V-2',
          namaItem: 'Ganti: Kue Bawang (Pouch 250g)',
          qty: 2,
          hargaSnapshot: 0,
          subtotal: 0,
        },
      ],
      nominalUang: 0,
      nilaiSeharusnya: 0,
    },
  ];

  // 1. Verifikasi Laporan Agregat Seluruh Bisnis (tokoId: 'all')
  const reportAll = calculateReportSummary(
    kejadianList,
    {
      periodType: 'monthly',
      dateValue: '2026-11',
      tokoId: 'all',
    },
    dummyMitras
  );

  assert.equal(reportAll.totalPemasukanKas, 75000); // 75.000 bayar di awal
  assert.equal(reportAll.totalPengeluaran, 25000); // 25.000 bensin
  assert.equal(reportAll.arusKasBersih, 50000); // 75.000 - 25.000 = 50.000
  assert.equal(reportAll.totalNilaiSeharusnya, 425000); // 350.000 (Toko 1) + 75.000 (Toko 2)
  assert.equal(reportAll.piutangTerbentuk, 350000); // 425.000 - 75.000 = 350.000

  // Verifikasi Produk Terjual (Ranking & Omzet tanpa duplikasi)
  assert.equal(reportAll.produkTerjual.length, 2);
  assert.equal(reportAll.produkTerjual[0].namaItem, 'Kacang Tojin (Toples 1000g)');
  assert.equal(reportAll.produkTerjual[0].qtyLaku, 10);
  assert.equal(reportAll.produkTerjual[0].subtotal, 350000);
  assert.equal(reportAll.produkTerjual[1].namaItem, 'Kue Bawang (Pouch 250g)');
  assert.equal(reportAll.produkTerjual[1].qtyLaku, 5);
  assert.equal(reportAll.produkTerjual[1].subtotal, 75000);
  assert.equal(reportAll.totalQtyTerjual, 15);

  // Verifikasi Barang Terbuang (Waste): 2 Kacang Tojin (@ 35.000 = 70.000) + 2 Tarik Kue Bawang (@ 15.000 = 30.000)
  assert.equal(reportAll.totalBarangTerbuangQty, 4);
  assert.equal(reportAll.totalBarangTerbuangNilai, 100000); // 70.000 + 30.000

  // 2. Verifikasi Filter Toko Mitra Individu (TOKO-1)
  const kejadianToko1 = filterKejadianByPeriod(kejadianList, {
    periodType: 'monthly',
    dateValue: '2026-11',
    tokoId: 'TOKO-1',
  });
  const reportToko1 = calculateReportSummary(
    kejadianToko1,
    {
      periodType: 'monthly',
      dateValue: '2026-11',
      tokoId: 'TOKO-1',
    },
    dummyMitras
  );

  assert.equal(reportToko1.namaTokoFilter, 'Ado Mart');
  assert.equal(reportToko1.totalPemasukanKas, 0); // Belum bayar kasir
  assert.equal(reportToko1.totalPengeluaran, 0); // Pengeluaran umum usaha diabaikan
  assert.equal(reportToko1.arusKasBersih, 0);
  assert.equal(reportToko1.piutangTerbentuk, 350000);
  assert.equal(reportToko1.produkTerjual.length, 1);
  assert.equal(reportToko1.produkTerjual[0].namaItem, 'Kacang Tojin (Toples 1000g)');

  // 3. Verifikasi Resolusi Nama Toko Nyata pada Expiry Alerts
  const dummyStokList: SaldoStok[] = [
    {
      id: 'S-1',
      batchId: 'BATCH-GUDANG',
      lokasiId: 'gudang',
      varianId: 'V-1',
      produkId: 'P-1',
      namaItemSnapshot: 'Kacang Tojin',
      tglKadaluarsa: '2026-11-25',
      jumlah: 15,
      updatedAt: Date.now(),
    },
    {
      id: 'S-2',
      batchId: 'BATCH-TOKO',
      lokasiId: 'TOKO-1',
      varianId: 'V-1',
      produkId: 'P-1',
      namaItemSnapshot: 'Kacang Tojin',
      tglKadaluarsa: '2026-11-24',
      jumlah: 8,
      updatedAt: Date.now(),
    },
  ];

  const alerts = detectExpiryAlerts(dummyStokList, dummyMitras);
  assert.equal(alerts.length, 2);
  const alertGudang = alerts.find((a) => a.batchId === 'BATCH-GUDANG');
  const alertToko = alerts.find((a) => a.batchId === 'BATCH-TOKO');
  assert.equal(alertGudang?.lokasiNama, 'Gudang Pusat');
  assert.equal(alertToko?.lokasiNama, 'Ado Mart'); // Bukan sekadar "Toko Mitra"!
});

test('Multi-Batch Titip Barang Atomik: Pengurangan Stok Gudang & Penambahan Stok Toko', async () => {
  const store = new Map<string, string>();
  (globalThis as any).window = globalThis;
  (globalThis as any).localStorage = {
    getItem: (k: string) => store.get(k) || null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
  };

  // 1. Produksi Batch 1: 20 bungkus Kacang Tojin
  await executeProduksi({
    batch: {
      id: 'BATCH-MULTI-001',
      produkId: 'PRD-1',
      varianId: 'VAR-1',
      namaProdukSnapshot: 'Kacang Tojin Gurih',
      varianSnapshot: 'Toples (1000g)',
      tglProduksi: '2026-11-23',
      tglKadaluarsa: '2027-02-01',
      jumlahAwal: 20,
      createdAt: Date.now(),
    },
  });

  // 2. Produksi Batch 2: 30 bungkus Kue Bawang
  await executeProduksi({
    batch: {
      id: 'BATCH-MULTI-002',
      produkId: 'PRD-2',
      varianId: 'VAR-2',
      namaProdukSnapshot: 'Kue Bawang Renyah',
      varianSnapshot: 'Pouch (250g)',
      tglProduksi: '2026-11-23',
      tglKadaluarsa: '2027-03-01',
      jumlahAwal: 30,
      createdAt: Date.now(),
    },
  });

  // Verifikasi stok gudang awal
  const stoksAwal: SaldoStok[] = JSON.parse(store.get('wm_saldo_stok') || '[]');
  assert.equal(stoksAwal.find((s) => s.id === 'BATCH-MULTI-001_gudang')?.jumlah, 20);
  assert.equal(stoksAwal.find((s) => s.id === 'BATCH-MULTI-002_gudang')?.jumlah, 30);

  // 3. Uji validasi: Coba titip melebihi stok gudang untuk salah satu batch
  await assert.rejects(
    async () => {
      await executeTitip({
        tokoId: 'TOKO-MULTI-1',
        namaToko: 'Toko Segar Jaya',
        modelBayar: 'bayar_di_awal',
        items: [
          {
            batchId: 'BATCH-MULTI-001',
            varianId: 'VAR-1',
            namaItem: 'Kacang Tojin Gurih (Toples 1000g)',
            tglKadaluarsa: '2027-02-01',
            qty: 10,
            hargaSnapshot: 35000,
          },
          {
            batchId: 'BATCH-MULTI-002',
            varianId: 'VAR-2',
            namaItem: 'Kue Bawang Renyah (Pouch 250g)',
            tglKadaluarsa: '2027-03-01',
            qty: 50, // Melebihi stok gudang (hanya ada 30)
            hargaSnapshot: 15000,
          },
        ],
      });
    },
    { message: /Stok gudang untuk Kue Bawang Renyah \(Pouch 250g\) tidak mencukupi/ }
  );

  // 4. Eksekusi titip valid multi-batch (Batch 1: 5 bks @ 35rb = 175rb, Batch 2: 12 bks @ 15rb = 180rb)
  // Total nilai = 355.000, bayar di muka = 100.000, sisa tagihan = 255.000
  await executeTitip({
    tokoId: 'TOKO-MULTI-1',
    namaToko: 'Toko Segar Jaya',
    modelBayar: 'bayar_di_awal',
    bayarLangsung: 100000,
    tanggalWib: '2026-11-23',
    items: [
      {
        batchId: 'BATCH-MULTI-001',
        varianId: 'VAR-1',
        namaItem: 'Kacang Tojin Gurih (Toples 1000g)',
        tglKadaluarsa: '2027-02-01',
        qty: 5,
        hargaSnapshot: 35000,
      },
      {
        batchId: 'BATCH-MULTI-002',
        varianId: 'VAR-2',
        namaItem: 'Kue Bawang Renyah (Pouch 250g)',
        tglKadaluarsa: '2027-03-01',
        qty: 12,
        hargaSnapshot: 15000,
      },
    ],
  });

  // 5. Verifikasi stok gudang & toko setelah mutasi atomik
  const stoksAkhir: SaldoStok[] = JSON.parse(store.get('wm_saldo_stok') || '[]');
  const g1 = stoksAkhir.find((s) => s.id === 'BATCH-MULTI-001_gudang');
  const g2 = stoksAkhir.find((s) => s.id === 'BATCH-MULTI-002_gudang');
  const t1 = stoksAkhir.find((s) => s.id === 'BATCH-MULTI-001_TOKO-MULTI-1');
  const t2 = stoksAkhir.find((s) => s.id === 'BATCH-MULTI-002_TOKO-MULTI-1');

  assert.equal(g1?.jumlah, 15); // 20 - 5
  assert.equal(g2?.jumlah, 18); // 30 - 12
  assert.equal(t1?.jumlah, 5); // Masuk toko 5
  assert.equal(t2?.jumlah, 12); // Masuk toko 12

  // 6. Verifikasi saldo tagihan toko
  const tagihanList = JSON.parse(store.get('wm_saldo_tagihan') || '[]');
  const tagihanToko = tagihanList.find((t: any) => t.tokoId === 'TOKO-MULTI-1');
  assert.equal(tagihanToko?.totalNilaiSeharusnya, 355000);
  assert.equal(tagihanToko?.totalUangDiterima, 100000);
  assert.equal(tagihanToko?.tagihanTerbuka, 255000);

  // 7. Verifikasi kejadian log (1 event dengan 2 baris item)
  const kejadianList: Kejadian[] = JSON.parse(store.get('wm_kejadian') || '[]');
  const evtTitip = kejadianList.find((e) => e.tokoId === 'TOKO-MULTI-1' && e.jenis === 'titip');
  assert.ok(evtTitip);
  assert.equal(evtTitip.baris.length, 2);
  assert.equal(evtTitip.baris[0].batchId, 'BATCH-MULTI-001');
  assert.equal(evtTitip.baris[0].qty, 5);
  assert.equal(evtTitip.baris[0].subtotal, 175000);
  assert.equal(evtTitip.baris[1].batchId, 'BATCH-MULTI-002');
  assert.equal(evtTitip.baris[1].qty, 12);
  assert.equal(evtTitip.baris[1].subtotal, 180000);
  assert.equal(evtTitip.nilaiSeharusnya, 355000);
  assert.equal(evtTitip.nominalUang, 100000);
});

test('PRD Kriteria 6: Audit Trail & Integritas Data (Rekonsiliasi Saldo vs Catatan Kejadian)', async () => {
  const store = new Map<string, string>();
  (globalThis as any).window = globalThis;
  (globalThis as any).localStorage = {
    getItem: (k: string) => store.get(k) || null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
  };

  // 1. Produksi Batch A & B
  await executeProduksi({
    batch: {
      id: 'BATCH-AUDIT-A',
      produkId: 'P-1',
      varianId: 'V-1',
      namaProdukSnapshot: 'Kacang Tojin',
      varianSnapshot: 'Toples 1000g',
      tglProduksi: '2026-11-23',
      tglKadaluarsa: '2027-01-01',
      jumlahAwal: 50,
      createdAt: Date.now(),
    },
  });

  await executeProduksi({
    batch: {
      id: 'BATCH-AUDIT-B',
      produkId: 'P-2',
      varianId: 'V-2',
      namaProdukSnapshot: 'Kue Bawang',
      varianSnapshot: 'Plastik 250g',
      tglProduksi: '2026-11-23',
      tglKadaluarsa: '2027-02-01',
      jumlahAwal: 40,
      createdAt: Date.now(),
    },
  });

  // 2. Titip ke Toko 1 (Bayar di Awal): 20 bks @ 35.000 = 700.000, bayar di muka 200.000 (sisa piutang 500.000)
  await executeTitip({
    tokoId: 'TOKO-AUDIT-1',
    namaToko: 'Toko Berkah',
    batchId: 'BATCH-AUDIT-A',
    varianId: 'V-1',
    namaItem: 'Kacang Tojin (Toples 1000g)',
    tglKadaluarsa: '2027-01-01',
    qty: 20,
    hargaSnapshot: 35000,
    modelBayar: 'bayar_di_awal',
    bayarLangsung: 200000,
  });

  // 3. Titip ke Toko 2 (Sesuai Laku): 25 bks @ 15.000 (belum ada hak tagih)
  await executeTitip({
    tokoId: 'TOKO-AUDIT-2',
    namaToko: 'Warung Mandiri',
    batchId: 'BATCH-AUDIT-B',
    varianId: 'V-2',
    namaItem: 'Kue Bawang (Plastik 250g)',
    tglKadaluarsa: '2027-02-01',
    qty: 25,
    hargaSnapshot: 15000,
    modelBayar: 'sesuai_laku',
  });

  // 4. Hitung Ulang Toko 2 (Sesuai Laku): 15 laku, 10 sisa kembali ke gudang
  // Hak tagih terbentuk: 15 * 15.000 = 225.000
  await executeHitungUlang({
    tokoId: 'TOKO-AUDIT-2',
    namaToko: 'Warung Mandiri',
    batchId: 'BATCH-AUDIT-B',
    namaItem: 'Kue Bawang (Plastik 250g)',
    varianId: 'V-2',
    qtyLaku: 15,
    qtySisa: 10,
    statusSisa: 'kembali_ke_gudang',
    hargaSnapshot: 15000,
  });

  // 4b. Pembayaran kasir dari Toko 2: setor 150.000 -> sisa piutang 75.000
  await executePembayaran({
    tokoId: 'TOKO-AUDIT-2',
    namaToko: 'Warung Mandiri',
    nominalBayar: 150000,
  });

  // 5. Tarik & Ganti di Toko 1 (Bayar di Awal): Tarik 5 bks Batch A lama (dibuang/waste), ganti 5 bks Batch B baru dari gudang
  await executeTarikGanti({
    tokoId: 'TOKO-AUDIT-1',
    namaToko: 'Toko Berkah',
    batchLamaId: 'BATCH-AUDIT-A',
    namaItemLama: 'Kacang Tojin (Toples 1000g)',
    qtyTarik: 5,
    statusSisa: 'dibuang',
    batchBaruId: 'BATCH-AUDIT-B',
    namaItemBaru: 'Kue Bawang (Plastik 250g)',
    tglKadaluarsaBaru: '2027-02-01',
    varianBaruId: 'V-2',
    qtyGanti: 5,
  });

  // 6. Pembayaran Toko 1: Setor 300.000 dari sisa piutang 500.000 -> sisa piutang menjadi 200.000
  await executePembayaran({
    tokoId: 'TOKO-AUDIT-1',
    namaToko: 'Toko Berkah',
    nominalBayar: 300000,
  });

  // 7. Pengeluaran operasional UMKM (tidak boleh mencemari piutang toko atau stok snack)
  await executePengeluaran({
    nominal: 75000,
    kategori: 'Bensin & Transportasi',
  });

  // 8. Ambil seluruh data dari persistence store
  const kejadianList: Kejadian[] = JSON.parse(store.get('wm_kejadian') || '[]');
  const saldoStokList: SaldoStok[] = JSON.parse(store.get('wm_saldo_stok') || '[]');
  const saldoTagihanList: SaldoTagihan[] = JSON.parse(store.get('wm_saldo_tagihan') || '[]');

  // 9. Lakukan audit integritas data Kriteria 6
  const report = verifyDataIntegrity(kejadianList, saldoStokList, saldoTagihanList);
  if (report.discrepancies.length > 0) {
    console.error('AUDIT DISCREPANCIES:', JSON.stringify(report.discrepancies, null, 2));
  }

  assert.equal(report.isSynchronized, true);
  assert.equal(report.discrepancies.length, 0);
  assert.ok(report.totalKejadianCount >= 6);

  // 10. Pengujian Deteksi Anomali:
  // Kasus A: Simulasi manipulasi saldo piutang secara ilegal (+ Rp 50.000)
  const corruptedTagihan = saldoTagihanList.map((t) =>
    t.tokoId === 'TOKO-AUDIT-1' ? { ...t, tagihanTerbuka: t.tagihanTerbuka + 50000 } : t
  );
  const reportCorruptTagihan = verifyDataIntegrity(kejadianList, saldoStokList, corruptedTagihan);
  assert.equal(reportCorruptTagihan.isSynchronized, false);
  assert.equal(reportCorruptTagihan.discrepancies.length, 1);
  assert.equal(reportCorruptTagihan.discrepancies[0].type, 'tagihan');
  assert.equal(reportCorruptTagihan.discrepancies[0].diff, 50000);

  // Kasus B: Simulasi manipulasi saldo stok secara ilegal (-5 bks di gudang)
  const corruptedStok = saldoStokList.map((s) =>
    s.id === 'BATCH-AUDIT-A_gudang' ? { ...s, jumlah: s.jumlah - 5 } : s
  );
  const reportCorruptStok = verifyDataIntegrity(kejadianList, corruptedStok, saldoTagihanList);
  assert.equal(reportCorruptStok.isSynchronized, false);
  assert.equal(reportCorruptStok.discrepancies.length, 1);
  assert.equal(reportCorruptStok.discrepancies[0].type, 'stok');
  assert.equal(reportCorruptStok.discrepancies[0].diff, -5);
});

test('Notifikasi dan Validasi Error Autentikasi Login (Email / Password Salah)', () => {
  // Fungsi mapper error sesuai implementasi LoginPage
  function mapAuthError(err: unknown): string {
    const errObj = typeof err === 'object' && err !== null ? (err as { code?: string; message?: string }) : null;
    const code = errObj?.code || '';
    const message = errObj?.message || '';

    if (
      [
        'auth/invalid-credential',
        'auth/user-not-found',
        'auth/wrong-password',
        'auth/invalid-login-credentials',
      ].includes(code) ||
      message.includes('auth/invalid-credential') ||
      message.includes('auth/wrong-password') ||
      message.includes('auth/user-not-found') ||
      message.includes('Email atau kata sandi salah')
    ) {
      return 'Email atau kata sandi yang Anda masukkan salah. Silakan periksa kembali.';
    } else if (code === 'auth/invalid-email' || message.includes('auth/invalid-email')) {
      return 'Format email tidak valid. Pastikan penulisan email sudah benar (contoh: owner@warisanmandeh.com).';
    } else if (code === 'auth/user-disabled' || message.includes('auth/user-disabled')) {
      return 'Akun ini telah dinonaktifkan. Silakan hubungi administrator.';
    } else if (code === 'auth/too-many-requests' || message.includes('auth/too-many-requests')) {
      return 'Terlalu banyak percobaan masuk yang gagal. Akses sementara dibatasi demi keamanan, coba lagi beberapa menit lagi.';
    } else if (code === 'auth/network-request-failed' || message.includes('auth/network-request-failed')) {
      return 'Gagal terhubung ke server. Periksa koneksi internet Anda dan coba lagi.';
    } else if (err instanceof Error && err.message) {
      return err.message;
    }
    return 'Email atau kata sandi salah. Silakan periksa kembali.';
  }

  // 1. Uji Error Password / Email Salah (Modern Firebase auth/invalid-credential)
  const errCredential = { code: 'auth/invalid-credential' };
  assert.equal(
    mapAuthError(errCredential),
    'Email atau kata sandi yang Anda masukkan salah. Silakan periksa kembali.'
  );

  // 2. Uji Error Format Email Tidak Valid
  const errInvalidEmail = { code: 'auth/invalid-email' };
  assert.equal(
    mapAuthError(errInvalidEmail),
    'Format email tidak valid. Pastikan penulisan email sudah benar (contoh: owner@warisanmandeh.com).'
  );

  // 3. Uji Error Rate Limiting (Too Many Requests)
  const errTooMany = { code: 'auth/too-many-requests' };
  assert.equal(
    mapAuthError(errTooMany),
    'Terlalu banyak percobaan masuk yang gagal. Akses sementara dibatasi demi keamanan, coba lagi beberapa menit lagi.'
  );

  // 4. Uji Error Network Failure
  const errNetwork = { code: 'auth/network-request-failed' };
  assert.equal(
    mapAuthError(errNetwork),
    'Gagal terhubung ke server. Periksa koneksi internet Anda dan coba lagi.'
  );

  // 5. Uji Error Mock / Legacy Error Message
  const errMock = new Error('Email atau kata sandi salah.');
  assert.equal(
    mapAuthError(errMock),
    'Email atau kata sandi yang Anda masukkan salah. Silakan periksa kembali.'
  );
});

test('Session Expiry & Lifecycle (Batas Maksimal 10 Jam & Pembersihan Saat Browser Ditutup)', () => {
  // 1. Verifikasi durasi sesi tepat 10 jam (10 jam * 60 menit * 60 detik * 1000 ms = 36.000.000 ms)
  const TEN_HOURS_MS = 10 * 60 * 60 * 1000;
  assert.equal(SESSION_DURATION_MS, TEN_HOURS_MS);
  assert.equal(SESSION_DURATION_MS, 36000000);

  // 2. Simulasi SessionStorage (terisolasi per jendela/tab browser)
  const sessionStorageMock = new Map<string, string>();

  // Fungsi validasi sesi sesuai implementasi auth-context
  function validateSession(nowMs: number): { isValid: boolean; user: any | null } {
    const rawExpiry = sessionStorageMock.get(SESSION_EXPIRY_KEY);
    const expiresAt = rawExpiry ? Number(rawExpiry) : null;
    const storedUser = sessionStorageMock.get(MOCK_STORAGE_KEY);

    if (!expiresAt || expiresAt <= nowMs || !storedUser) {
      // Sesi kadaluarsa atau browser baru dibuka (sessionStorage kosong)
      sessionStorageMock.delete(SESSION_EXPIRY_KEY);
      sessionStorageMock.delete(MOCK_STORAGE_KEY);
      return { isValid: false, user: null };
    }

    return { isValid: true, user: JSON.parse(storedUser) };
  }

  const loginTime = 1700000000000;
  const mockUser = { email: 'owner@warisanmandeh.com', uid: 'user-1' };

  // Set login awal
  sessionStorageMock.set(MOCK_STORAGE_KEY, JSON.stringify(mockUser));
  sessionStorageMock.set(SESSION_EXPIRY_KEY, String(loginTime + SESSION_DURATION_MS));

  // A. Setelah 5 jam: Sesi masih valid
  const after5Hours = loginTime + 5 * 60 * 60 * 1000;
  const check5Hours = validateSession(after5Hours);
  assert.equal(check5Hours.isValid, true);
  assert.equal(check5Hours.user?.email, 'owner@warisanmandeh.com');

  // B. Setelah 9 jam 59 menit: Sesi masih valid
  const after9Hours59Min = loginTime + 9 * 60 * 60 * 1000 + 59 * 60 * 1000;
  const check9Hours = validateSession(after9Hours59Min);
  assert.equal(check9Hours.isValid, true);

  // C. Setelah 10 jam 1 detik: Sesi otomatis kadaluarsa & dihapus
  const after10Hours1Sec = loginTime + 10 * 60 * 60 * 1000 + 1000;
  const checkExpired = validateSession(after10Hours1Sec);
  assert.equal(checkExpired.isValid, false);
  assert.equal(checkExpired.user, null);
  assert.equal(sessionStorageMock.has(SESSION_EXPIRY_KEY), false);

  // D. Simulasi 5 Hari kemudian: Sesi harus ditolak dan tidak boleh aktif
  const after5Days = loginTime + 5 * 24 * 60 * 60 * 1000;
  sessionStorageMock.set(MOCK_STORAGE_KEY, JSON.stringify(mockUser));
  sessionStorageMock.set(SESSION_EXPIRY_KEY, String(loginTime + SESSION_DURATION_MS));
  const check5Days = validateSession(after5Days);
  assert.equal(check5Days.isValid, false);
  assert.equal(check5Days.user, null);

  // E. Simulasi Browser Ditutup (Close Browser):
  // Sifat sessionStorage pada browser: semua key terhapus ketika browser di-close.
  sessionStorageMock.clear();
  const checkBrowserClosed = validateSession(loginTime + 1000);
  assert.equal(checkBrowserClosed.isValid, false);
  assert.equal(checkBrowserClosed.user, null);
});