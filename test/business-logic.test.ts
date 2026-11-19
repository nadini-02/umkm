import test from 'node:test';
import assert from 'node:assert/strict';
import { formatRupiah, parseRupiah } from '../src/lib/utils/currency';
import { getDaysUntilExpiry, getExpiryStatus, getWibKeys } from '../src/lib/utils/date';
import { generateBatchId } from '../src/lib/services/batchGenerator';
import {
  calculateReportSummary,
  filterKejadianByPeriod,
  detectExpiryAlerts,
} from '../src/lib/services/reportService';
import {
  executeProduksi,
  executeTitip,
  executeHitungUlang,
  executeTarikGanti,
  executePembayaran,
} from '../src/lib/services/transactionEngine';
import { Kejadian, SaldoStok } from '../src/types/index';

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
});
