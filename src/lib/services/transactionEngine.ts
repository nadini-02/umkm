import { runTransaction, doc } from 'firebase/firestore';
import { db, isMockFirebase } from '../firebase/config';
import { getWibKeys } from '../utils/date';
import { sanitizePayload } from '../utils/firestore';
import {
  Kejadian,
  SaldoStok,
  SaldoTagihan,
  BatchProduksi,
  Pengeluaran,
  PaymentModel,
} from '@/types';

// Helper storage keys for mock mode
const LS_KEYS = {
  batch: 'wm_batch',
  kejadian: 'wm_kejadian',
  saldoStok: 'wm_saldo_stok',
  saldoTagihan: 'wm_saldo_tagihan',
  pengeluaran: 'wm_pengeluaran',
};

function getLS<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  const raw = localStorage.getItem(key);
  return raw ? JSON.parse(raw) : [];
}

function setLS<T>(key: string, data: T[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(key, JSON.stringify(data));
}

// ---------------- PRODUKSI TRANSACTION ----------------
export interface ProduksiParams {
  batch: BatchProduksi;
}

export async function executeProduksi(params: {
  batch: BatchProduksi;
  catatan?: string;
}): Promise<void> {
  const { batch, catatan } = params;
  const wib = getWibKeys(batch.tglProduksi);
  const eventId = `EVT-PROD-${Date.now()}`;

  const kejadian: Kejadian = {
    id: eventId,
    jenis: 'produksi',
    tanggalWib: wib.tanggalWib,
    bulanWib: wib.bulanWib,
    tahunWib: wib.tahunWib,
    timestamp: Date.now(),
    baris: [
      {
        batchId: batch.id,
        varianId: batch.varianId,
        namaItem: `${batch.namaProdukSnapshot} (${batch.varianSnapshot})`,
        qty: batch.jumlahAwal,
        hargaSnapshot: 0,
        subtotal: 0,
      },
    ],
    nominalUang: 0,
    nilaiSeharusnya: 0,
    catatan: catatan || `Produksi batch baru ${batch.id}`,
  };

  const saldoGudangId = `${batch.id}_gudang`;

  if (isMockFirebase) {
    // 1. Simpan Batch
    const batches = getLS<BatchProduksi>(LS_KEYS.batch);
    batches.push(batch);
    setLS(LS_KEYS.batch, batches);

    // 2. Update Saldo Stok Gudang
    const stoks = getLS<SaldoStok>(LS_KEYS.saldoStok);
    const existingStok = stoks.find((s) => s.id === saldoGudangId);
    if (existingStok) {
      existingStok.jumlah += batch.jumlahAwal;
      existingStok.updatedAt = Date.now();
    } else {
      stoks.push({
        id: saldoGudangId,
        batchId: batch.id,
        lokasiId: 'gudang',
        varianId: batch.varianId,
        produkId: batch.produkId,
        namaItemSnapshot: `${batch.namaProdukSnapshot} (${batch.varianSnapshot})`,
        tglKadaluarsa: batch.tglKadaluarsa,
        jumlah: batch.jumlahAwal,
        updatedAt: Date.now(),
      });
    }
    setLS(LS_KEYS.saldoStok, stoks);

    // 3. Simpan Kejadian
    const kejadians = getLS<Kejadian>(LS_KEYS.kejadian);
    kejadians.push(kejadian);
    setLS(LS_KEYS.kejadian, kejadians);
    return;
  }

  // Live Firestore Transaction
  await runTransaction(db, async (txn) => {
    const batchRef = doc(db, 'batch', batch.id);
    const saldoRef = doc(db, 'saldo_stok', saldoGudangId);
    const evtRef = doc(db, 'kejadian', eventId);

    const saldoDoc = await txn.get(saldoRef);
    txn.set(batchRef, sanitizePayload(batch));

    if (saldoDoc.exists()) {
      const curJumlah = saldoDoc.data().jumlah || 0;
      txn.update(saldoRef, {
        jumlah: curJumlah + batch.jumlahAwal,
        updatedAt: Date.now(),
      });
    } else {
      txn.set(
        saldoRef,
        sanitizePayload({
          id: saldoGudangId,
          batchId: batch.id,
          lokasiId: 'gudang',
          varianId: batch.varianId,
          produkId: batch.produkId,
          namaItemSnapshot: `${batch.namaProdukSnapshot} (${batch.varianSnapshot})`,
          tglKadaluarsa: batch.tglKadaluarsa,
          jumlah: batch.jumlahAwal,
          updatedAt: Date.now(),
        })
      );
    }

    txn.set(evtRef, sanitizePayload(kejadian));
  });
}

// ---------------- TITIP TRANSACTION ----------------
export interface TitipParams {
  tokoId: string;
  namaToko: string;
  batchId: string;
  varianId: string;
  namaItem: string;
  tglKadaluarsa: string;
  qty: number;
  hargaSnapshot: number;
  modelBayar: PaymentModel;
  bayarLangsung?: number;
  tanggalWib?: string;
  catatan?: string;
}

export async function executeTitip(params: TitipParams): Promise<void> {
  const {
    tokoId,
    namaToko,
    batchId,
    varianId,
    namaItem,
    tglKadaluarsa,
    qty,
    hargaSnapshot,
    modelBayar,
    bayarLangsung = 0,
    tanggalWib,
    catatan,
  } = params;

  if (qty <= 0) {
    throw new Error('Jumlah titip harus lebih besar dari 0!');
  }

  const wib = getWibKeys(tanggalWib);
  const eventId = `EVT-TITIP-${Date.now()}`;
  const saldoGudangId = `${batchId}_gudang`;
  const saldoTokoId = `${batchId}_${tokoId}`;

  const subtotal = qty * hargaSnapshot;
  const nilaiSeharusnya = modelBayar === 'bayar_di_awal' ? subtotal : 0;
  const uangDiterima = modelBayar === 'bayar_di_awal' ? bayarLangsung : 0;

  const kejadian: Kejadian = {
    id: eventId,
    jenis: 'titip',
    tanggalWib: wib.tanggalWib,
    bulanWib: wib.bulanWib,
    tahunWib: wib.tahunWib,
    timestamp: Date.now(),
    tokoId,
    namaTokoSnapshot: namaToko,
    modelBayar,
    baris: [
      {
        batchId,
        varianId,
        namaItem,
        qty,
        hargaSnapshot,
        subtotal,
      },
    ],
    nominalUang: uangDiterima,
    nilaiSeharusnya,
    catatan: catatan || `Penitipan ${qty} pcs ke ${namaToko}`,
  };

  if (isMockFirebase) {
    const stoks = getLS<SaldoStok>(LS_KEYS.saldoStok);
    const stokGudang = stoks.find((s) => s.id === saldoGudangId);

    // Kriteria 5: Tolak pencatatan yang membuat stok negatif
    if (!stokGudang || stokGudang.jumlah < qty) {
      throw new Error(
        `Stok gudang tidak mencukupi! Tersedia: ${stokGudang?.jumlah || 0}, Diminta: ${qty}`
      );
    }

    // Kurangi stok gudang
    stokGudang.jumlah -= qty;
    stokGudang.updatedAt = Date.now();

    // Tambah stok toko
    let stokToko = stoks.find((s) => s.id === saldoTokoId);
    if (stokToko) {
      stokToko.jumlah += qty;
      stokToko.updatedAt = Date.now();
    } else {
      stokToko = {
        id: saldoTokoId,
        batchId,
        lokasiId: tokoId,
        varianId,
        produkId: '',
        namaItemSnapshot: namaItem,
        tglKadaluarsa,
        jumlah: qty,
        updatedAt: Date.now(),
      };
      stoks.push(stokToko);
    }
    setLS(LS_KEYS.saldoStok, stoks);

    // Update Saldo Tagihan jika model bayar di awal
    if (modelBayar === 'bayar_di_awal') {
      const tagihans = getLS<SaldoTagihan>(LS_KEYS.saldoTagihan);
      let tagihan = tagihans.find((t) => t.tokoId === tokoId);
      if (tagihan) {
        tagihan.totalNilaiSeharusnya += nilaiSeharusnya;
        tagihan.totalUangDiterima += uangDiterima;
        tagihan.tagihanTerbuka = tagihan.totalNilaiSeharusnya - tagihan.totalUangDiterima;
        tagihan.updatedAt = Date.now();
      } else {
        tagihans.push({
          id: tokoId,
          tokoId,
          namaToko,
          totalNilaiSeharusnya: nilaiSeharusnya,
          totalUangDiterima: uangDiterima,
          tagihanTerbuka: nilaiSeharusnya - uangDiterima,
          updatedAt: Date.now(),
        });
      }
      setLS(LS_KEYS.saldoTagihan, tagihans);
    }

    // Simpan Kejadian
    const kejadians = getLS<Kejadian>(LS_KEYS.kejadian);
    kejadians.push(kejadian);
    setLS(LS_KEYS.kejadian, kejadians);
    return;
  }

  // Live Firestore Transaction
    await runTransaction(db, async (txn) => {
    const gudangRef = doc(db, 'saldo_stok', saldoGudangId);
    const tokoRef = doc(db, 'saldo_stok', saldoTokoId);
    const tagihanRef = doc(db, 'saldo_tagihan', tokoId);
    const evtRef = doc(db, 'kejadian', eventId);

    // 1. BACA semua dulu
    const gudangDoc = await txn.get(gudangRef);
    const tokoDoc = await txn.get(tokoRef);
    const tagihanDoc =
      modelBayar === 'bayar_di_awal' ? await txn.get(tagihanRef) : null;

    // 2. Validasi stok gudang
    if (!gudangDoc.exists() || (gudangDoc.data().jumlah || 0) < qty) {
      const sedia = gudangDoc.exists() ? gudangDoc.data().jumlah : 0;
      throw new Error(`Stok gudang tidak mencukupi! Tersedia: ${sedia}, Diminta: ${qty}`);
    }

    // 3. TULIS
    txn.update(gudangRef, {
      jumlah: gudangDoc.data().jumlah - qty,
      updatedAt: Date.now(),
    });

    if (tokoDoc.exists()) {
      txn.update(tokoRef, {
        jumlah: tokoDoc.data().jumlah + qty,
        updatedAt: Date.now(),
      });
    } else {
      txn.set(
        tokoRef,
        sanitizePayload({
          id: saldoTokoId,
          batchId,
          lokasiId: tokoId,
          varianId,
          produkId: '',
          namaItemSnapshot: namaItem,
          tglKadaluarsa,
          jumlah: qty,
          updatedAt: Date.now(),
        })
      );
    }

    if (tagihanDoc) {
      if (tagihanDoc.exists()) {
        const curSeharusnya = tagihanDoc.data().totalNilaiSeharusnya || 0;
        const curDiterima = tagihanDoc.data().totalUangDiterima || 0;
        const newSeharusnya = curSeharusnya + nilaiSeharusnya;
        const newDiterima = curDiterima + uangDiterima;
        txn.update(tagihanRef, {
          totalNilaiSeharusnya: newSeharusnya,
          totalUangDiterima: newDiterima,
          tagihanTerbuka: newSeharusnya - newDiterima,
          updatedAt: Date.now(),
        });
      } else {
        txn.set(
          tagihanRef,
          sanitizePayload({
            id: tokoId,
            tokoId,
            namaToko,
            totalNilaiSeharusnya: nilaiSeharusnya,
            totalUangDiterima: uangDiterima,
            tagihanTerbuka: nilaiSeharusnya - uangDiterima,
            updatedAt: Date.now(),
          })
        );
      }
    }

    txn.set(evtRef, kejadian);
  })};

// ---------------- HITUNG ULANG TRANSACTION (SESUAI LAKU) ----------------
export interface HitungUlangParams {
  tokoId: string;
  namaToko: string;
  batchId: string;
  varianId: string;
  namaItem: string;
  hargaSnapshot: number;
  qtyLaku: number;
  qtySisa: number;
  statusSisa: 'kembali_ke_gudang' | 'dibuang';
  tanggalWib?: string;
  catatan?: string;
}

export async function executeHitungUlang(params: HitungUlangParams): Promise<void> {
  const {
    tokoId,
    namaToko,
    batchId,
    varianId,
    namaItem,
    hargaSnapshot,
    qtyLaku,
    qtySisa,
    statusSisa,
    tanggalWib,
    catatan,
  } = params;

  const totalDiproses = qtyLaku + qtySisa;
  if (totalDiproses <= 0) {
    throw new Error('Total laku dan sisa harus lebih dari 0!');
  }

  const wib = getWibKeys(tanggalWib);
  const eventId = `EVT-HITUNG-${Date.now()}`;
  const saldoTokoId = `${batchId}_${tokoId}`;
  const saldoGudangId = `${batchId}_gudang`;

  const nilaiSeharusnya = qtyLaku * hargaSnapshot;

  const kejadian: Kejadian = {
    id: eventId,
    jenis: 'hitung_ulang',
    tanggalWib: wib.tanggalWib,
    bulanWib: wib.bulanWib,
    tahunWib: wib.tahunWib,
    timestamp: Date.now(),
    tokoId,
    namaTokoSnapshot: namaToko,
    modelBayar: 'sesuai_laku',
    baris: [
      {
        batchId,
        varianId,
        namaItem,
        qty: totalDiproses,
        hargaSnapshot,
        subtotal: nilaiSeharusnya,
        qtyLaku,
        qtySisa,
        statusSisa,
      },
    ],
    nominalUang: 0,
    nilaiSeharusnya,
    catatan:
      catatan ||
      `Hitung ulang ${namaToko}: Laku ${qtyLaku}, Sisa ${qtySisa} (${
        statusSisa === 'kembali_ke_gudang' ? 'Kembali ke Gudang' : 'Dibuang'
      })`,
  };

  if (isMockFirebase) {
    const stoks = getLS<SaldoStok>(LS_KEYS.saldoStok);
    const stokToko = stoks.find((s) => s.id === saldoTokoId);

    if (!stokToko || stokToko.jumlah < totalDiproses) {
      throw new Error(
        `Stok di toko tidak mencukupi! Tersedia di toko: ${
          stokToko?.jumlah || 0
        }, Diproses: ${totalDiproses}`
      );
    }

    // Kurangi stok toko
    stokToko.jumlah -= totalDiproses;
    stokToko.updatedAt = Date.now();

    // Jika sisa kembali ke gudang
    if (statusSisa === 'kembali_ke_gudang' && qtySisa > 0) {
      let stokGudang = stoks.find((s) => s.id === saldoGudangId);
      if (stokGudang) {
        stokGudang.jumlah += qtySisa;
        stokGudang.updatedAt = Date.now();
      } else {
        stoks.push({
          id: saldoGudangId,
          batchId,
          lokasiId: 'gudang',
          varianId,
          produkId: '',
          namaItemSnapshot: namaItem,
          tglKadaluarsa: stokToko.tglKadaluarsa,
          jumlah: qtySisa,
          updatedAt: Date.now(),
        });
      }
    }
    setLS(LS_KEYS.saldoStok, stoks);

    // Update Saldo Tagihan (membentuk piutang hanya dari barang yang laku)
    const tagihans = getLS<SaldoTagihan>(LS_KEYS.saldoTagihan);
    let tagihan = tagihans.find((t) => t.tokoId === tokoId);
    if (tagihan) {
      tagihan.totalNilaiSeharusnya += nilaiSeharusnya;
      tagihan.tagihanTerbuka = tagihan.totalNilaiSeharusnya - tagihan.totalUangDiterima;
      tagihan.updatedAt = Date.now();
    } else {
      tagihans.push({
        id: tokoId,
        tokoId,
        namaToko,
        totalNilaiSeharusnya: nilaiSeharusnya,
        totalUangDiterima: 0,
        tagihanTerbuka: nilaiSeharusnya,
        updatedAt: Date.now(),
      });
    }
    setLS(LS_KEYS.saldoTagihan, tagihans);

    // Simpan Kejadian
    const kejadians = getLS<Kejadian>(LS_KEYS.kejadian);
    kejadians.push(kejadian);
    setLS(LS_KEYS.kejadian, kejadians);
    return;
  }

  // Live Firestore Transaction
    await runTransaction(db, async (txn) => {
    const tokoRef = doc(db, 'saldo_stok', saldoTokoId);
    const gudangRef = doc(db, 'saldo_stok', saldoGudangId);
    const tagihanRef = doc(db, 'saldo_tagihan', tokoId);
    const evtRef = doc(db, 'kejadian', eventId);

    // 1. BACA semua dulu
    const perluGudang = statusSisa === 'kembali_ke_gudang' && qtySisa > 0;
    const tokoDoc = await txn.get(tokoRef);
    const gudangDoc = perluGudang ? await txn.get(gudangRef) : null;
    const tagihanDoc = await txn.get(tagihanRef);

    // 2. Validasi stok toko
    if (!tokoDoc.exists() || (tokoDoc.data().jumlah || 0) < totalDiproses) {
      const sedia = tokoDoc.exists() ? tokoDoc.data().jumlah : 0;
      throw new Error(`Stok di toko tidak mencukupi! Tersedia: ${sedia}, Diproses: ${totalDiproses}`);
    }

    // 3. TULIS
    txn.update(tokoRef, {
      jumlah: tokoDoc.data().jumlah - totalDiproses,
      updatedAt: Date.now(),
    });

    if (gudangDoc) {
      if (gudangDoc.exists()) {
        txn.update(gudangRef, {
          jumlah: gudangDoc.data().jumlah + qtySisa,
          updatedAt: Date.now(),
        });
      } else {
        txn.set(
          gudangRef,
          sanitizePayload({
            id: saldoGudangId,
            batchId,
            lokasiId: 'gudang',
            varianId,
            produkId: '',
            namaItemSnapshot: namaItem,
            tglKadaluarsa: tokoDoc.data().tglKadaluarsa,
            jumlah: qtySisa,
            updatedAt: Date.now(),
          })
        );
      }
    }

    if (tagihanDoc.exists()) {
      const curSeharusnya = tagihanDoc.data().totalNilaiSeharusnya || 0;
      const curDiterima = tagihanDoc.data().totalUangDiterima || 0;
      const newSeharusnya = curSeharusnya + nilaiSeharusnya;
      txn.update(tagihanRef, {
        totalNilaiSeharusnya: newSeharusnya,
        tagihanTerbuka: newSeharusnya - curDiterima,
        updatedAt: Date.now(),
      });
    } else {
      txn.set(
        tagihanRef,
        sanitizePayload({
          id: tokoId,
          tokoId,
          namaToko,
          totalNilaiSeharusnya: nilaiSeharusnya,
          totalUangDiterima: 0,
          tagihanTerbuka: nilaiSeharusnya,
          updatedAt: Date.now(),
        })
      );
    }

    txn.set(evtRef, kejadian);
  })};

// ---------------- TARIK DAN GANTI TRANSACTION (BAYAR DI AWAL) ----------------
export interface TarikGantiParams {
  tokoId: string;
  namaToko: string;
  batchLamaId: string;
  namaItemLama: string;
  qtyTarik: number;
  statusSisa: 'kembali_ke_gudang' | 'dibuang';
  batchBaruId: string;
  namaItemBaru: string;
  tglKadaluarsaBaru: string;
  varianBaruId: string;
  qtyGanti: number;
  tanggalWib?: string;
  catatan?: string;
}

export async function executeTarikGanti(params: TarikGantiParams): Promise<void> {
  const {
    tokoId,
    namaToko,
    batchLamaId,
    namaItemLama,
    qtyTarik,
    statusSisa,
    batchBaruId,
    namaItemBaru,
    tglKadaluarsaBaru,
    varianBaruId,
    qtyGanti,
    tanggalWib,
    catatan,
  } = params;

  if (qtyTarik <= 0 || qtyGanti <= 0) {
    throw new Error('Jumlah tarik dan ganti harus lebih dari 0!');
  }

  const wib = getWibKeys(tanggalWib);
  const eventId = `EVT-TARIKGANTI-${Date.now()}`;
  const saldoTokoLamaId = `${batchLamaId}_${tokoId}`;
  const saldoGudangLamaId = `${batchLamaId}_gudang`;
  const saldoGudangBaruId = `${batchBaruId}_gudang`;
  const saldoTokoBaruId = `${batchBaruId}_${tokoId}`;

  const kejadian: Kejadian = {
    id: eventId,
    jenis: 'tarik_ganti',
    tanggalWib: wib.tanggalWib,
    bulanWib: wib.bulanWib,
    tahunWib: wib.tahunWib,
    timestamp: Date.now(),
    tokoId,
    namaTokoSnapshot: namaToko,
    modelBayar: 'bayar_di_awal',
    baris: [
      {
        batchId: batchLamaId,
        varianId: '',
        namaItem: `Tarik: ${namaItemLama}`,
        qty: qtyTarik,
        hargaSnapshot: 0,
        subtotal: 0,
        statusSisa,
        qtySisa: qtyTarik,
      },
      {
        batchId: batchBaruId,
        varianId: varianBaruId,
        namaItem: `Ganti: ${namaItemBaru}`,
        qty: qtyGanti,
        hargaSnapshot: 0,
        subtotal: 0,
      },
    ],
    // PRD 5.2 & FR-44: Tidak ada pemasukan atau piutang baru
    nominalUang: 0,
    nilaiSeharusnya: 0,
    catatan:
      catatan ||
      `Tarik ${qtyTarik} (${namaItemLama}, ${
        statusSisa === 'kembali_ke_gudang' ? 'Kembali Gudang' : 'Dibuang'
      }) & Ganti ${qtyGanti} (${namaItemBaru}) di ${namaToko}`,
  };

  if (isMockFirebase) {
    const stoks = getLS<SaldoStok>(LS_KEYS.saldoStok);

    // 1. Validasi stok lama di toko
    const stokTokoLama = stoks.find((s) => s.id === saldoTokoLamaId);
    if (!stokTokoLama || stokTokoLama.jumlah < qtyTarik) {
      throw new Error(
        `Stok lama di toko tidak mencukupi! Tersedia di toko: ${
          stokTokoLama?.jumlah || 0
        }, Ditarik: ${qtyTarik}`
      );
    }

    // 2. Validasi stok baru di gudang
    const stokGudangBaru = stoks.find((s) => s.id === saldoGudangBaruId);
    if (!stokGudangBaru || stokGudangBaru.jumlah < qtyGanti) {
      throw new Error(
        `Stok pengganti di gudang tidak mencukupi! Tersedia di gudang: ${
          stokGudangBaru?.jumlah || 0
        }, Diminta: ${qtyGanti}`
      );
    }

    // 3. Kurangi stok lama di toko
    stokTokoLama.jumlah -= qtyTarik;
    stokTokoLama.updatedAt = Date.now();

    // 4. Jika lama kembali ke gudang
    if (statusSisa === 'kembali_ke_gudang') {
      let stokGudangLama = stoks.find((s) => s.id === saldoGudangLamaId);
      if (stokGudangLama) {
        stokGudangLama.jumlah += qtyTarik;
        stokGudangLama.updatedAt = Date.now();
      } else {
        stoks.push({
          id: saldoGudangLamaId,
          batchId: batchLamaId,
          lokasiId: 'gudang',
          varianId: '',
          produkId: '',
          namaItemSnapshot: namaItemLama,
          tglKadaluarsa: stokTokoLama.tglKadaluarsa,
          jumlah: qtyTarik,
          updatedAt: Date.now(),
        });
      }
    }

    // 5. Kurangi stok baru di gudang
    stokGudangBaru.jumlah -= qtyGanti;
    stokGudangBaru.updatedAt = Date.now();

    // 6. Tambah stok baru di toko
    let stokTokoBaru = stoks.find((s) => s.id === saldoTokoBaruId);
    if (stokTokoBaru) {
      stokTokoBaru.jumlah += qtyGanti;
      stokTokoBaru.updatedAt = Date.now();
    } else {
      stoks.push({
        id: saldoTokoBaruId,
        batchId: batchBaruId,
        lokasiId: tokoId,
        varianId: varianBaruId,
        produkId: '',
        namaItemSnapshot: namaItemBaru,
        tglKadaluarsa: tglKadaluarsaBaru,
        jumlah: qtyGanti,
        updatedAt: Date.now(),
      });
    }
    setLS(LS_KEYS.saldoStok, stoks);

    // 7. Simpan Kejadian
    const kejadians = getLS<Kejadian>(LS_KEYS.kejadian);
    kejadians.push(kejadian);
    setLS(LS_KEYS.kejadian, kejadians);
    return;
  }

  // Live Firestore Transaction
    await runTransaction(db, async (txn) => {
    const tokoLamaRef = doc(db, 'saldo_stok', saldoTokoLamaId);
    const gudangLamaRef = doc(db, 'saldo_stok', saldoGudangLamaId);
    const gudangBaruRef = doc(db, 'saldo_stok', saldoGudangBaruId);
    const tokoBaruRef = doc(db, 'saldo_stok', saldoTokoBaruId);
    const evtRef = doc(db, 'kejadian', eventId);

    // 1. BACA semua dulu
    const tokoLamaDoc = await txn.get(tokoLamaRef);
    const gudangBaruDoc = await txn.get(gudangBaruRef);
    const gudangLamaDoc =
      statusSisa === 'kembali_ke_gudang' ? await txn.get(gudangLamaRef) : null;
    const tokoBaruDoc = await txn.get(tokoBaruRef);

    // 2. Validasi
    if (!tokoLamaDoc.exists() || (tokoLamaDoc.data().jumlah || 0) < qtyTarik) {
      throw new Error(`Stok lama di toko tidak mencukupi untuk ditarik!`);
    }
    if (!gudangBaruDoc.exists() || (gudangBaruDoc.data().jumlah || 0) < qtyGanti) {
      throw new Error(`Stok pengganti di gudang tidak mencukupi!`);
    }

    // 3. TULIS
    txn.update(tokoLamaRef, {
      jumlah: tokoLamaDoc.data().jumlah - qtyTarik,
      updatedAt: Date.now(),
    });

    if (gudangLamaDoc) {
      if (gudangLamaDoc.exists()) {
        txn.update(gudangLamaRef, {
          jumlah: gudangLamaDoc.data().jumlah + qtyTarik,
          updatedAt: Date.now(),
        });
      } else {
        txn.set(
          gudangLamaRef,
          sanitizePayload({
            id: saldoGudangLamaId,
            batchId: batchLamaId,
            lokasiId: 'gudang',
            varianId: '',
            produkId: '',
            namaItemSnapshot: namaItemLama,
            tglKadaluarsa: tokoLamaDoc.data().tglKadaluarsa,
            jumlah: qtyTarik,
            updatedAt: Date.now(),
          })
        );
      }
    }

    txn.update(gudangBaruRef, {
      jumlah: gudangBaruDoc.data().jumlah - qtyGanti,
      updatedAt: Date.now(),
    });

    if (tokoBaruDoc.exists()) {
      txn.update(tokoBaruRef, {
        jumlah: tokoBaruDoc.data().jumlah + qtyGanti,
        updatedAt: Date.now(),
      });
    } else {
      txn.set(
        tokoBaruRef,
        sanitizePayload({
          id: saldoTokoBaruId,
          batchId: batchBaruId,
          lokasiId: tokoId,
          varianId: varianBaruId,
          produkId: '',
          namaItemSnapshot: namaItemBaru,
          tglKadaluarsa: tglKadaluarsaBaru,
          jumlah: qtyGanti,
          updatedAt: Date.now(),
        })
      );
    }

    txn.set(evtRef, kejadian);
  });}

// ---------------- PEMBAYARAN TRANSACTION ----------------
export interface PembayaranParams {
  tokoId: string;
  namaToko: string;
  nominalBayar: number;
  tanggalWib?: string;
  catatan?: string;
}

export async function executePembayaran(params: PembayaranParams): Promise<void> {
  const { tokoId, namaToko, nominalBayar, tanggalWib, catatan } = params;

  if (nominalBayar <= 0) {
    throw new Error('Nominal pembayaran harus lebih besar dari 0!');
  }

  const wib = getWibKeys(tanggalWib);
  const eventId = `EVT-BAYAR-${Date.now()}`;

  const kejadian: Kejadian = {
    id: eventId,
    jenis: 'pembayaran',
    tanggalWib: wib.tanggalWib,
    bulanWib: wib.bulanWib,
    tahunWib: wib.tahunWib,
    timestamp: Date.now(),
    tokoId,
    namaTokoSnapshot: namaToko,
    baris: [],
    nominalUang: nominalBayar,
    nilaiSeharusnya: 0,
    catatan: catatan || `Penerimaan pembayaran dari ${namaToko}`,
  };

  if (isMockFirebase) {
    const tagihans = getLS<SaldoTagihan>(LS_KEYS.saldoTagihan);
    let tagihan = tagihans.find((t) => t.tokoId === tokoId);
    if (tagihan) {
      tagihan.totalUangDiterima += nominalBayar;
      tagihan.tagihanTerbuka = tagihan.totalNilaiSeharusnya - tagihan.totalUangDiterima;
      tagihan.updatedAt = Date.now();
    } else {
      tagihans.push({
        id: tokoId,
        tokoId,
        namaToko,
        totalNilaiSeharusnya: 0,
        totalUangDiterima: nominalBayar,
        tagihanTerbuka: -nominalBayar,
        updatedAt: Date.now(),
      });
    }
    setLS(LS_KEYS.saldoTagihan, tagihans);

    const kejadians = getLS<Kejadian>(LS_KEYS.kejadian);
    kejadians.push(kejadian);
    setLS(LS_KEYS.kejadian, kejadians);
    return;
  }

  await runTransaction(db, async (txn) => {
    const tagihanRef = doc(db, 'saldo_tagihan', tokoId);
    const evtRef = doc(db, 'kejadian', eventId);

    const tagihanDoc = await txn.get(tagihanRef);
    if (tagihanDoc.exists()) {
      const curDiterima = tagihanDoc.data().totalUangDiterima || 0;
      const curSeharusnya = tagihanDoc.data().totalNilaiSeharusnya || 0;
      const newDiterima = curDiterima + nominalBayar;
      txn.update(tagihanRef, {
        totalUangDiterima: newDiterima,
        tagihanTerbuka: curSeharusnya - newDiterima,
        updatedAt: Date.now(),
      });
    } else {
      txn.set(
        tagihanRef,
        sanitizePayload({
          id: tokoId,
          tokoId,
          namaToko,
          totalNilaiSeharusnya: 0,
          totalUangDiterima: nominalBayar,
          tagihanTerbuka: -nominalBayar,
          updatedAt: Date.now(),
        })
      );
    }

    txn.set(evtRef, sanitizePayload(kejadian));
  });
}

// ---------------- PENGELUARAN TRANSACTION ----------------
export interface PengeluaranParams {
  nominal: number;
  kategori: string;
  tanggalWib?: string;
  catatan?: string;
}

export async function executePengeluaran(params: PengeluaranParams): Promise<void> {
  const { nominal, kategori, tanggalWib, catatan } = params;

  if (nominal <= 0) {
    throw new Error('Nominal pengeluaran harus lebih besar dari 0!');
  }

  const wib = getWibKeys(tanggalWib);
  const id = `EXP-${Date.now()}`;
  const eventId = `EVT-EXP-${Date.now()}`;
  const safeCatatan = (catatan || '').trim();

  const pengeluaran: Pengeluaran = {
    id,
    nominal,
    kategori,
    tanggalWib: wib.tanggalWib,
    catatan: safeCatatan,
    createdAt: Date.now(),
  };

  const kejadian: Kejadian = {
    id: eventId,
    jenis: 'pengeluaran',
    tanggalWib: wib.tanggalWib,
    bulanWib: wib.bulanWib,
    tahunWib: wib.tahunWib,
    timestamp: Date.now(),
    baris: [],
    nominalUang: nominal,
    nilaiSeharusnya: 0,
    kategoriPengeluaran: kategori,
    catatan: safeCatatan || `Pengeluaran: ${kategori}`,
  };

  if (isMockFirebase) {
    const list = getLS<Pengeluaran>(LS_KEYS.pengeluaran);
    list.push(pengeluaran);
    setLS(LS_KEYS.pengeluaran, list);

    const kejadians = getLS<Kejadian>(LS_KEYS.kejadian);
    kejadians.push(kejadian);
    setLS(LS_KEYS.kejadian, kejadians);
    return;
  }

  await runTransaction(db, async (txn) => {
    const expRef = doc(db, 'pengeluaran', id);
    const evtRef = doc(db, 'kejadian', eventId);
    txn.set(expRef, sanitizePayload(pengeluaran));
    txn.set(evtRef, sanitizePayload(kejadian));
  });
}