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

let idSequence = 0;
function createUniqueId(prefix: string): string {
  idSequence = (idSequence + 1) % 10000;
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${Date.now()}-${String(idSequence).padStart(4, '0')}-${rand}`;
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
  const eventId = createUniqueId('EVT-PROD');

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
export interface TitipItemParam {
  batchId: string;
  varianId: string;
  namaItem: string;
  tglKadaluarsa: string;
  qty: number;
  hargaSnapshot: number;
}

export interface TitipParams {
  tokoId: string;
  namaToko: string;
  // Multi-item
  items?: TitipItemParam[];
  // Legacy single item fields
  batchId?: string;
  varianId?: string;
  namaItem?: string;
  tglKadaluarsa?: string;
  qty?: number;
  hargaSnapshot?: number;
  modelBayar: PaymentModel;
  bayarLangsung?: number;
  tanggalWib?: string;
  catatan?: string;
}

export async function executeTitip(params: TitipParams): Promise<void> {
  const {
    tokoId,
    namaToko,
    modelBayar,
    bayarLangsung = 0,
    tanggalWib,
    catatan,
  } = params;

  // Normalisasi items (mendukung multi-batch maupun single-batch legacy)
  const items: TitipItemParam[] =
    params.items && params.items.length > 0
      ? params.items
      : [
          {
            batchId: params.batchId || '',
            varianId: params.varianId || '',
            namaItem: params.namaItem || '',
            tglKadaluarsa: params.tglKadaluarsa || '',
            qty: params.qty || 0,
            hargaSnapshot: params.hargaSnapshot || 0,
          },
        ];

  if (items.length === 0 || items.some((it) => it.qty <= 0)) {
    throw new Error('Jumlah titip setiap snack harus lebih besar dari 0!');
  }

  const wib = getWibKeys(tanggalWib);
  const eventId = createUniqueId('EVT-TITIP');

  // Agregasi kuantitas per batchId agar validasi & mutasi stok tidak mengalami lost update jika ada batchId duplikat
  const aggregatedStockMap = new Map<string, TitipItemParam>();
  for (const it of items) {
    const existing = aggregatedStockMap.get(it.batchId);
    if (existing) {
      existing.qty += it.qty;
    } else {
      aggregatedStockMap.set(it.batchId, { ...it });
    }
  }
  const aggregatedStockItems = Array.from(aggregatedStockMap.values());

  const baris = items.map((it) => ({
    batchId: it.batchId,
    varianId: it.varianId,
    namaItem: it.namaItem,
    qty: it.qty,
    hargaSnapshot: it.hargaSnapshot,
    subtotal: it.qty * it.hargaSnapshot,
  }));

  const totalSubtotal = baris.reduce((acc, curr) => acc + curr.subtotal, 0);
  const totalQty = baris.reduce((acc, curr) => acc + curr.qty, 0);
  const nilaiSeharusnya = modelBayar === 'bayar_di_awal' ? totalSubtotal : 0;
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
    baris,
    nominalUang: uangDiterima,
    nilaiSeharusnya,
    catatan: catatan || `Penitipan ${totalQty} pcs (${items.length} varian) ke ${namaToko}`,
  };

  if (isMockFirebase) {
    const stoks = getLS<SaldoStok>(LS_KEYS.saldoStok);

    // 1. Validasi semua stok gudang (menggunakan item teragregasi per batchId)
    for (const it of aggregatedStockItems) {
      const saldoGudangId = `${it.batchId}_gudang`;
      const stokGudang = stoks.find((s) => s.id === saldoGudangId);
      if (!stokGudang || stokGudang.jumlah < it.qty) {
        const itemInfo = aggregatedStockItems.length > 1 ? ` untuk ${it.namaItem}` : '';
        throw new Error(
          `Stok gudang${itemInfo} tidak mencukupi! Tersedia: ${stokGudang?.jumlah || 0}, Diminta: ${it.qty}`
        );
      }
    }

    // 2. Mutasi stok gudang & toko
    for (const it of aggregatedStockItems) {
      const saldoGudangId = `${it.batchId}_gudang`;
      const saldoTokoId = `${it.batchId}_${tokoId}`;

      const stokGudang = stoks.find((s) => s.id === saldoGudangId)!;
      stokGudang.jumlah -= it.qty;
      stokGudang.updatedAt = Date.now();

      let stokToko = stoks.find((s) => s.id === saldoTokoId);
      if (stokToko) {
        stokToko.jumlah += it.qty;
        stokToko.updatedAt = Date.now();
      } else {
        stokToko = {
          id: saldoTokoId,
          batchId: it.batchId,
          lokasiId: tokoId,
          varianId: it.varianId,
          produkId: '',
          namaItemSnapshot: it.namaItem,
          tglKadaluarsa: it.tglKadaluarsa,
          jumlah: it.qty,
          updatedAt: Date.now(),
        };
        stoks.push(stokToko);
      }
    }
    setLS(LS_KEYS.saldoStok, stoks);

    // 3. Update Saldo Tagihan jika bayar di awal
    if (modelBayar === 'bayar_di_awal') {
      const tagihans = getLS<SaldoTagihan>(LS_KEYS.saldoTagihan);
      const tagihan = tagihans.find((t) => t.tokoId === tokoId);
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

    // 4. Simpan Kejadian
    const kejadians = getLS<Kejadian>(LS_KEYS.kejadian);
    kejadians.push(kejadian);
    setLS(LS_KEYS.kejadian, kejadians);
    return;
  }

  // Live Firestore Transaction (2-Phase: ALL READS BEFORE ALL WRITES)
  await runTransaction(db, async (txn) => {
    const tagihanRef = doc(db, 'saldo_tagihan', tokoId);
    const evtRef = doc(db, 'kejadian', eventId);

    // 1. ALL READS FIRST
    const gudangRefs = aggregatedStockItems.map((it) => doc(db, 'saldo_stok', `${it.batchId}_gudang`));
    const tokoRefs = aggregatedStockItems.map((it) => doc(db, 'saldo_stok', `${it.batchId}_${tokoId}`));

    const [gudangDocs, tokoDocs, tagihanDoc] = await Promise.all([
      Promise.all(gudangRefs.map((ref) => txn.get(ref))),
      Promise.all(tokoRefs.map((ref) => txn.get(ref))),
      modelBayar === 'bayar_di_awal' ? txn.get(tagihanRef) : Promise.resolve(null),
    ]);

    // Validasi stok gudang untuk seluruh item teragregasi
    for (let i = 0; i < aggregatedStockItems.length; i++) {
      const it = aggregatedStockItems[i];
      const gDoc = gudangDocs[i];
      const sedia = gDoc.exists() ? (gDoc.data()?.jumlah || 0) : 0;
      if (!gDoc.exists() || sedia < it.qty) {
        const itemInfo = aggregatedStockItems.length > 1 ? ` untuk ${it.namaItem}` : '';
        throw new Error(
          `Stok gudang${itemInfo} tidak mencukupi! Tersedia: ${sedia}, Diminta: ${it.qty}`
        );
      }
    }

    // 2. ALL WRITES AFTER
    for (let i = 0; i < aggregatedStockItems.length; i++) {
      const it = aggregatedStockItems[i];
      const gDoc = gudangDocs[i];
      const tDoc = tokoDocs[i];
      const gRef = gudangRefs[i];
      const tRef = tokoRefs[i];

      // Kurangi gudang
      txn.update(gRef, {
        jumlah: (gDoc.data()?.jumlah || 0) - it.qty,
        updatedAt: Date.now(),
      });

      // Tambah toko
      if (tDoc.exists()) {
        txn.update(tRef, {
          jumlah: (tDoc.data()?.jumlah || 0) + it.qty,
          updatedAt: Date.now(),
        });
      } else {
        txn.set(
          tRef,
          sanitizePayload({
            id: `${it.batchId}_${tokoId}`,
            batchId: it.batchId,
            lokasiId: tokoId,
            varianId: it.varianId,
            produkId: '',
            namaItemSnapshot: it.namaItem,
            tglKadaluarsa: it.tglKadaluarsa,
            jumlah: it.qty,
            updatedAt: Date.now(),
          })
        );
      }
    }

    // Tagihan jika bayar di awal
    if (modelBayar === 'bayar_di_awal') {
      if (tagihanDoc && tagihanDoc.exists()) {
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

    txn.set(evtRef, sanitizePayload(kejadian));
  });
}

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
  const eventId = createUniqueId('EVT-HITUNG');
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
      const stokGudang = stoks.find((s) => s.id === saldoGudangId);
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
    const tagihan = tagihans.find((t) => t.tokoId === tokoId);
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

    // 1. ALL READS FIRST (Wajib sebelum write)
    const tokoDoc = await txn.get(tokoRef);
    const gudangDoc = statusSisa === 'kembali_ke_gudang' && qtySisa > 0 ? await txn.get(gudangRef) : null;
    const tagihanDoc = await txn.get(tagihanRef);

    if (!tokoDoc.exists() || (tokoDoc.data().jumlah || 0) < totalDiproses) {
      const sedia = tokoDoc.exists() ? tokoDoc.data().jumlah : 0;
      throw new Error(`Stok di toko tidak mencukupi! Tersedia: ${sedia}, Diproses: ${totalDiproses}`);
    }

    // 2. ALL WRITES AFTER
    txn.update(tokoRef, {
      jumlah: (tokoDoc.data().jumlah || 0) - totalDiproses,
      updatedAt: Date.now(),
    });

    if (statusSisa === 'kembali_ke_gudang' && qtySisa > 0) {
      if (gudangDoc && gudangDoc.exists()) {
        txn.update(gudangRef, {
          jumlah: (gudangDoc.data().jumlah || 0) + qtySisa,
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

    if (tagihanDoc && tagihanDoc.exists()) {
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

    txn.set(evtRef, sanitizePayload(kejadian));
  });
}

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
  hargaSnapshotLama?: number;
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
    hargaSnapshotLama = 0,
    tanggalWib,
    catatan,
  } = params;

  if (qtyTarik <= 0 || qtyGanti <= 0) {
    throw new Error('Jumlah tarik dan ganti harus lebih dari 0!');
  }

  if (batchLamaId === batchBaruId) {
    throw new Error('Batch pengganti harus berbeda dari batch lama yang ditarik!');
  }

  const wib = getWibKeys(tanggalWib);
  const eventId = createUniqueId('EVT-TARIKGANTI');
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
        hargaSnapshot: hargaSnapshotLama,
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
      const stokGudangLama = stoks.find((s) => s.id === saldoGudangLamaId);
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
    const stokTokoBaru = stoks.find((s) => s.id === saldoTokoBaruId);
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

    // 1. ALL READS FIRST (Wajib sebelum write)
    const tokoLamaDoc = await txn.get(tokoLamaRef);
    const gudangBaruDoc = await txn.get(gudangBaruRef);
    const gudangLamaDoc = statusSisa === 'kembali_ke_gudang' ? await txn.get(gudangLamaRef) : null;
    const tokoBaruDoc = await txn.get(tokoBaruRef);

    if (!tokoLamaDoc.exists() || (tokoLamaDoc.data().jumlah || 0) < qtyTarik) {
      throw new Error(`Stok lama di toko tidak mencukupi untuk ditarik!`);
    }

    if (!gudangBaruDoc.exists() || (gudangBaruDoc.data().jumlah || 0) < qtyGanti) {
      throw new Error(`Stok pengganti di gudang tidak mencukupi!`);
    }

    // 2. ALL WRITES AFTER
    txn.update(tokoLamaRef, {
      jumlah: (tokoLamaDoc.data().jumlah || 0) - qtyTarik,
      updatedAt: Date.now(),
    });

    if (statusSisa === 'kembali_ke_gudang') {
      if (gudangLamaDoc && gudangLamaDoc.exists()) {
        txn.update(gudangLamaRef, {
          jumlah: (gudangLamaDoc.data().jumlah || 0) + qtyTarik,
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
      jumlah: (gudangBaruDoc.data().jumlah || 0) - qtyGanti,
      updatedAt: Date.now(),
    });

    if (tokoBaruDoc.exists()) {
      txn.update(tokoBaruRef, {
        jumlah: (tokoBaruDoc.data().jumlah || 0) + qtyGanti,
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

    txn.set(evtRef, sanitizePayload(kejadian));
  });
}

// ---------------- PEMBAYARAN TRANSACTION ----------------
export interface PembayaranParams {
  tokoId: string;
  namaToko: string;
  nominalBayar: number;
  nominal?: number; // Fallback alias
  tanggalWib?: string;
  catatan?: string;
}

export async function executePembayaran(params: PembayaranParams): Promise<void> {
  const { tokoId, namaToko, tanggalWib, catatan } = params;
  const nominalBayar = params.nominalBayar ?? params.nominal ?? 0;

  if (nominalBayar <= 0) {
    throw new Error('Nominal pembayaran harus lebih besar dari 0!');
  }

  const wib = getWibKeys(tanggalWib);
  const eventId = createUniqueId('EVT-BAYAR');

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
    const tagihan = tagihans.find((t) => t.tokoId === tokoId);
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
  const id = createUniqueId('EXP');
  const eventId = createUniqueId('EVT-EXP');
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
