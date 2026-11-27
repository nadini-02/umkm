import { Kejadian, SaldoStok, Mitra } from '@/types';
import { getDaysUntilExpiry } from '../utils/date';
import { kejadianEfektif } from './koreksi';

export interface ReportFilter {
  periodType: 'daily' | 'monthly' | 'yearly';
  dateValue: string; // YYYY-MM-DD (daily), YYYY-MM (monthly), YYYY (yearly)
  tokoId?: string;   // 'all' atau ID toko mitra spesifik
}

export interface ExpenseByCategory {
  kategori: string;
  nominal: number;
}

export interface WasteReportItem {
  namaItem: string;
  qty: number;
  nilaiEstimasi: number;
  alasan: string;
}

export interface ProductSalesSummary {
  namaItem: string;
  qtyLaku: number;
  subtotal: number;
}

export interface ReportSummary {
  periodType: 'daily' | 'monthly' | 'yearly';
  periodLabel: string;
  tokoId?: string;
  namaTokoFilter?: string;
  // Keuangan Kas
  totalPemasukanKas: number;    // Kas masuk dari pembayaran toko
  totalPengeluaran: number;      // Kas keluar untuk biaya
  arusKasBersih: number;         // Pemasukan - Pengeluaran (jika filter toko aktif, pengeluaran = 0)
  pengeluaranPerKategori: ExpenseByCategory[];
  // Tagihan & Piutang
  totalNilaiSeharusnya: number;  // Total hak tagih yang terbentuk di periode ini
  totalUangDiterima: number;     // Total uang masuk yang tercatat
  piutangTerbentuk: number;      // Nilai Seharusnya - Uang Diterima
  // Penjualan Produk
  produkTerjual: ProductSalesSummary[];
  totalQtyTerjual: number;
  // Barang Terbuang (Waste)
  totalBarangTerbuangQty: number;
  totalBarangTerbuangNilai: number;
  daftarBarangTerbuang: WasteReportItem[];
}

/** Catatan pada periode & toko terpilih. Catatan yang dibatalkan beserta koreksinya tidak dihitung. */
export function filterKejadianByPeriod(kejadianList: Kejadian[], filter: ReportFilter): Kejadian[] {
  return kejadianEfektif(kejadianList).filter((k) => {
    // 1. Filter Waktu (WIB) dengan fallback aman
    let matchTime = true;
    if (filter.periodType === 'daily') {
      matchTime = k.tanggalWib === filter.dateValue;
    } else if (filter.periodType === 'monthly') {
      const bulanKey = k.bulanWib || k.tanggalWib?.slice(0, 7);
      matchTime = bulanKey === filter.dateValue;
    } else if (filter.periodType === 'yearly') {
      const tahunKey = k.tahunWib || k.tanggalWib?.slice(0, 4);
      matchTime = tahunKey === filter.dateValue;
    }
    if (!matchTime) return false;

    // 2. Filter Toko Mitra (jika dipilih toko spesifik)
    if (filter.tokoId && filter.tokoId !== 'all') {
      // Jika filter toko aktif, hanya sertakan kejadian toko yang cocok.
      // Pengeluaran operasional (tidak memiliki tokoId) otomatis disaring keluar.
      return k.tokoId === filter.tokoId;
    }

    return true;
  });
}

export function calculateReportSummary(
  kejadianInPeriod: Kejadian[],
  filter: ReportFilter,
  mitraList?: Mitra[]
): ReportSummary {
  let totalPemasukanKas = 0;
  let totalPengeluaran = 0;
  let totalNilaiSeharusnya = 0;
  let totalUangDiterima = 0;
  const expenseMap = new Map<string, number>();
  const salesMap = new Map<string, { qty: number; subtotal: number }>();

  let totalBarangTerbuangQty = 0;
  let totalBarangTerbuangNilai = 0;
  const daftarBarangTerbuang: WasteReportItem[] = [];

  const isStoreFilterActive = Boolean(filter.tokoId && filter.tokoId !== 'all');
  const storeFilterObj = isStoreFilterActive && mitraList
    ? mitraList.find((m) => m.id === filter.tokoId)
    : null;

  for (const k of kejadianInPeriod) {
    // 1. Kas masuk dari pembayaran
    if (k.jenis === 'pembayaran') {
      totalPemasukanKas += k.nominalUang;
      totalUangDiterima += k.nominalUang;
    }

    // 2. Transaksi titip bayar di awal (diakui sebagai penjualan lunas di muka)
    if (k.jenis === 'titip' && k.modelBayar === 'bayar_di_awal') {
      totalNilaiSeharusnya += k.nilaiSeharusnya;
      if (k.nominalUang > 0) {
        totalPemasukanKas += k.nominalUang;
        totalUangDiterima += k.nominalUang;
      }
      if (k.baris && k.baris.length > 0) {
        for (const baris of k.baris) {
          const qty = baris.qty || 0;
          const subtotal = baris.subtotal || (qty * (baris.hargaSnapshot || 0));
          if (qty > 0) {
            const cur = salesMap.get(baris.namaItem) || { qty: 0, subtotal: 0 };
            salesMap.set(baris.namaItem, {
              qty: cur.qty + qty,
              subtotal: cur.subtotal + subtotal,
            });
          }
        }
      }
    }

    // 3. Transaksi hitung ulang sesuai laku (membentuk nilai hak tagih & penjualan konsinyasi)
    if (k.jenis === 'hitung_ulang') {
      totalNilaiSeharusnya += k.nilaiSeharusnya;
      if (k.baris && k.baris.length > 0) {
        for (const baris of k.baris) {
          const qtyLaku = baris.qtyLaku || 0;
          const subtotal = qtyLaku * (baris.hargaSnapshot || 0);
          if (qtyLaku > 0) {
            const cur = salesMap.get(baris.namaItem) || { qty: 0, subtotal: 0 };
            salesMap.set(baris.namaItem, {
              qty: cur.qty + qtyLaku,
              subtotal: cur.subtotal + subtotal,
            });
          }
        }
      }
    }

    // 4. Pengeluaran (hanya dihitung jika filter toko tidak aktif)
    if (k.jenis === 'pengeluaran' && !isStoreFilterActive) {
      totalPengeluaran += k.nominalUang;
      const kat = k.kategoriPengeluaran || 'Lain-lain';
      expenseMap.set(kat, (expenseMap.get(kat) || 0) + k.nominalUang);
    }

    // 5. Cek barang terbuang (waste tracking)
    if (k.baris && k.baris.length > 0) {
      for (const baris of k.baris) {
        if (baris.statusSisa === 'dibuang') {
          const qtyBuang = baris.qtySisa || baris.qty || 0;
          const nilaiBuang = qtyBuang * (baris.hargaSnapshot || 0);
          totalBarangTerbuangQty += qtyBuang;
          totalBarangTerbuangNilai += nilaiBuang;
          daftarBarangTerbuang.push({
            namaItem: baris.namaItem,
            qty: qtyBuang,
            nilaiEstimasi: nilaiBuang,
            alasan: k.jenis === 'tarik_ganti' ? 'Tarik & Ganti (Kadaluarsa/Rusak)' : 'Sisa Hitung Ulang Dibuang',
          });
        }
      }
    }
  }

  const pengeluaranPerKategori: ExpenseByCategory[] = Array.from(expenseMap.entries()).map(
    ([kategori, nominal]) => ({
      kategori,
      nominal,
    })
  );

  const produkTerjual: ProductSalesSummary[] = Array.from(salesMap.entries())
    .map(([namaItem, data]) => ({
      namaItem,
      qtyLaku: data.qty,
      subtotal: data.subtotal,
    }))
    .sort((a, b) => b.subtotal - a.subtotal);

  const totalQtyTerjual = produkTerjual.reduce((acc, curr) => acc + curr.qtyLaku, 0);

  return {
    periodType: filter.periodType,
    periodLabel: filter.dateValue,
    tokoId: filter.tokoId,
    namaTokoFilter: storeFilterObj?.namaToko,
    totalPemasukanKas,
    totalPengeluaran,
    arusKasBersih: totalPemasukanKas - totalPengeluaran,
    pengeluaranPerKategori,
    totalNilaiSeharusnya,
    totalUangDiterima,
    piutangTerbentuk: Math.max(0, totalNilaiSeharusnya - totalUangDiterima),
    produkTerjual,
    totalQtyTerjual,
    totalBarangTerbuangQty,
    totalBarangTerbuangNilai,
    daftarBarangTerbuang,
  };
}

export interface ExpiryAlertItem {
  batchId: string;
  namaItem: string;
  lokasiNama: string;
  tglKadaluarsa: string;
  sisaHari: number;
  jumlah: number;
  status: 'expired' | 'near_expiry';
}

export function detectExpiryAlerts(
  saldoStokList: SaldoStok[],
  mitraList?: Mitra[]
): ExpiryAlertItem[] {
  const alerts: ExpiryAlertItem[] = [];
  const mitraMap = new Map<string, string>();
  if (mitraList) {
    for (const m of mitraList) {
      mitraMap.set(m.id, m.namaToko);
    }
  }

  for (const s of saldoStokList) {
    if (s.jumlah <= 0) continue;
    const sisaHari = getDaysUntilExpiry(s.tglKadaluarsa);
    if (sisaHari <= 14) {
      let lokasiNama = 'Gudang Pusat';
      if (s.lokasiId !== 'gudang') {
        lokasiNama = mitraMap.get(s.lokasiId) || 'Toko Mitra';
      }

      alerts.push({
        batchId: s.batchId,
        namaItem: s.namaItemSnapshot,
        lokasiNama,
        tglKadaluarsa: s.tglKadaluarsa,
        sisaHari,
        status: sisaHari < 0 ? 'expired' : 'near_expiry',
        jumlah: s.jumlah,
      });
    }
  }

  return alerts.sort((a, b) => a.sisaHari - b.sisaHari);
}
