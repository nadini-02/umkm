import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  runTransaction,
} from 'firebase/firestore';
import { db, isMockFirebase } from '../firebase/config';
import { sanitizePayload } from '../utils/firestore';
import {
  Produk,
  VarianKemasan,
  BatchProduksi,
  Mitra,
  Kejadian,
  SaldoStok,
  SaldoTagihan,
  Pengeluaran,
} from '@/types';

// Key untuk LocalStorage Fallback (Mock Mode)
const LS_KEYS = {
  produk: 'wm_produk',
  varian: 'wm_varian',
  batch: 'wm_batch',
  mitra: 'wm_mitra',
  kejadian: 'wm_kejadian',
  saldoStok: 'wm_saldo_stok',
  saldoTagihan: 'wm_saldo_tagihan',
  pengeluaran: 'wm_pengeluaran',
};

// Helper untuk LocalStorage
function getFromLS<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  const raw = localStorage.getItem(key);
  return raw ? JSON.parse(raw) : [];
}

function saveToLS<T>(key: string, data: T[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(key, JSON.stringify(data));
}

// ---------------- PRODUK & VARIAN ----------------
export async function getProdukList(): Promise<Produk[]> {
  if (isMockFirebase) {
    return getFromLS<Produk>(LS_KEYS.produk);
  }
  const snap = await getDocs(collection(db, 'produk'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Produk));
}

export async function saveProduk(produk: Produk): Promise<void> {
  if (isMockFirebase) {
    const list = getFromLS<Produk>(LS_KEYS.produk);
    const idx = list.findIndex((p) => p.id === produk.id);
    if (idx >= 0) list[idx] = produk;
    else list.push(produk);
    saveToLS(LS_KEYS.produk, list);
    return;
  }
  await setDoc(doc(db, 'produk', produk.id), sanitizePayload(produk));
}

export async function getVarianList(produkId?: string): Promise<VarianKemasan[]> {
  if (isMockFirebase) {
    const list = getFromLS<VarianKemasan>(LS_KEYS.varian);
    if (produkId) return list.filter((v) => v.produkId === produkId);
    return list;
  }
  let q = query(collection(db, 'varian'));
  if (produkId) {
    q = query(collection(db, 'varian'), where('produkId', '==', produkId));
  }
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as VarianKemasan));
}

export async function saveVarian(varian: VarianKemasan): Promise<void> {
  if (isMockFirebase) {
    const list = getFromLS<VarianKemasan>(LS_KEYS.varian);
    const idx = list.findIndex((v) => v.id === varian.id);
    if (idx >= 0) list[idx] = varian;
    else list.push(varian);
    saveToLS(LS_KEYS.varian, list);
    return;
  }
  await setDoc(doc(db, 'varian', varian.id), sanitizePayload(varian));
}

// ---------------- MITRA ----------------
export async function getMitraList(): Promise<Mitra[]> {
  if (isMockFirebase) {
    return getFromLS<Mitra>(LS_KEYS.mitra);
  }
  const snap = await getDocs(collection(db, 'mitra'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Mitra));
}

export async function getMitraById(id: string): Promise<Mitra | null> {
  if (isMockFirebase) {
    const list = getFromLS<Mitra>(LS_KEYS.mitra);
    return list.find((m) => m.id === id) || null;
  }
  const snap = await getDoc(doc(db, 'mitra', id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Mitra;
}

export async function saveMitra(mitra: Mitra): Promise<void> {
  if (isMockFirebase) {
    const list = getFromLS<Mitra>(LS_KEYS.mitra);
    const idx = list.findIndex((m) => m.id === mitra.id);
    if (idx >= 0) list[idx] = mitra;
    else list.push(mitra);
    saveToLS(LS_KEYS.mitra, list);
    return;
  }
  await setDoc(doc(db, 'mitra', mitra.id), sanitizePayload(mitra));
}

// ---------------- BATCH ----------------
export async function getBatchList(): Promise<BatchProduksi[]> {
  if (isMockFirebase) {
    return getFromLS<BatchProduksi>(LS_KEYS.batch);
  }
  const snap = await getDocs(collection(db, 'batch'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as BatchProduksi));
}

export async function getBatchById(id: string): Promise<BatchProduksi | null> {
  if (isMockFirebase) {
    const list = getFromLS<BatchProduksi>(LS_KEYS.batch);
    return list.find((b) => b.id === id) || null;
  }
  const snap = await getDoc(doc(db, 'batch', id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as BatchProduksi;
}

// ---------------- SALDO STOK ----------------
export async function getSaldoStokList(lokasiId?: string): Promise<SaldoStok[]> {
  if (isMockFirebase) {
    const list = getFromLS<SaldoStok>(LS_KEYS.saldoStok);
    if (lokasiId) return list.filter((s) => s.lokasiId === lokasiId);
    return list;
  }
  let q = query(collection(db, 'saldo_stok'));
  if (lokasiId) {
    q = query(collection(db, 'saldo_stok'), where('lokasiId', '==', lokasiId));
  }
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as SaldoStok));
}

// ---------------- SALDO TAGIHAN ----------------
export async function getSaldoTagihanList(): Promise<SaldoTagihan[]> {
  if (isMockFirebase) {
    return getFromLS<SaldoTagihan>(LS_KEYS.saldoTagihan);
  }
  const snap = await getDocs(collection(db, 'saldo_tagihan'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as SaldoTagihan));
}

export async function getSaldoTagihanByToko(tokoId: string): Promise<SaldoTagihan | null> {
  if (isMockFirebase) {
    const list = getFromLS<SaldoTagihan>(LS_KEYS.saldoTagihan);
    return list.find((s) => s.tokoId === tokoId) || null;
  }
  const snap = await getDoc(doc(db, 'saldo_tagihan', tokoId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as SaldoTagihan;
}

// ---------------- KEJADIAN (EVENT LOG) ----------------
export async function getKejadianList(): Promise<Kejadian[]> {
  if (isMockFirebase) {
    const list = getFromLS<Kejadian>(LS_KEYS.kejadian);
    return list.sort((a, b) => b.timestamp - a.timestamp);
  }
  const snap = await getDocs(query(collection(db, 'kejadian'), orderBy('timestamp', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Kejadian));
}

// ---------------- PENGELUARAN ----------------
export async function getPengeluaranList(): Promise<Pengeluaran[]> {
  if (isMockFirebase) {
    const list = getFromLS<Pengeluaran>(LS_KEYS.pengeluaran);
    return list.sort((a, b) => b.createdAt - a.createdAt);
  }
  const snap = await getDocs(query(collection(db, 'pengeluaran'), orderBy('createdAt', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Pengeluaran));
}
