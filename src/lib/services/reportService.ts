import { Kejadian, SaldoStok } from '@/types';
import { getDaysUntilExpiry } from '../utils/date';

export interface ReportFilter {
  periodType: 'daily' | 'monthly' | 'yearly';
  dateValue: string; // YYYY-MM-DD (daily), YYYY-MM (monthly), YYYY (yearly)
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

export interface ReportSummary {
  periodType: 'daily' | 'monthly' | 'yearly';
  periodLabel: string;
  // Keuangan Kas
  totalPemasukanKas: number;    // Kas masuk dari pembayaran toko
  totalPengeluaran: number;      // Kas keluar untuk biaya
  arusKasBersih: number;         // Pemasukan - Pengeluaran
  pengeluaranPerKategori: ExpenseByCategory[];
  // Tagihan & Piutang
  totalNilaiSeharusnya: number;  // Total hak tagih yang terbentuk di periode ini
  totalUangDiterima: number;     // Total uang masuk yang tercatat
  piutangTerbentuk: number;      // Nilai Seharusnya - Uang Diterima
  // Barang Terbuang (Waste)
  totalBarangTerbuangQty: number;
  totalBarangTerbuangNilai: number;
  daftarBarangTerbuang: WasteReportItem[];
}

export function filterKejadianByPeriod(kejadianList: Kejadian[], filter: ReportFilter): Kejadian[] {
  return kejadianList.filter((k) => {
    if (filter.periodType === 'daily') {
      return k.tanggalWib === filter.dateValue;
    }
    if (filter.periodType === 'monthly') {
      return k.bulanWib === filter.dateValue;
    }
    if (filter.periodType === 'yearly') {
      return k.tahunWib === filter.dateValue;
    }
    return true;
  });
}

export function calculateReportSummary(
  kejadianInPeriod: Kejadian[],
  filter: ReportFilter
): ReportSummary {
  let totalPemasukanKas = 0;
  let totalPengeluaran = 0;
  let totalNilaiSeharusnya = 0;
  let totalUangDiterima = 0;
  const expenseMap = new Map<string, number>();

  let totalBarangTerbuangQty = 0;
  let totalBarangTerbuangNilai = 0;
  const daftarBarangTerbuang: WasteReportItem[] = [];

  for (const k of kejadianInPeriod) {
    // 1. Kas masuk dari pembayaran
    if (k.jenis === 'pembayaran') {
      totalPemasukanKas += k.nominalUang;
      totalUangDiterima += k.nominalUang;
    }

    // 2. Transaksi titip bayar di awal (jika ada uang diterima di muka)
    if (k.jenis === 'titip' && k.modelBayar === 'bayar_di_awal') {
      totalNilaiSeharusnya += k.nilaiSeharusnya;
      if (k.nominalUang > 0) {
        totalPemasukanKas += k.nominalUang;
        totalUangDiterima += k.nominalUang;
      }
    }

    // 3. Transaksi hitung ulang sesuai laku (membentuk nilai hak tagih)
    if (k.jenis === 'hitung_ulang') {
      totalNilaiSeharusnya += k.nilaiSeharusnya;
    }

    // 4. Pengeluaran
    if (k.jenis === 'pengeluaran') {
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

  return {
    periodType: filter.periodType,
    periodLabel: filter.dateValue,
    totalPemasukanKas,
    totalPengeluaran,
    arusKasBersih: totalPemasukanKas - totalPengeluaran,
    pengeluaranPerKategori,
    totalNilaiSeharusnya,
    totalUangDiterima,
    piutangTerbentuk: Math.max(0, totalNilaiSeharusnya - totalUangDiterima),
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

export function detectExpiryAlerts(saldoStokList: SaldoStok[]): ExpiryAlertItem[] {
  const alerts: ExpiryAlertItem[] = [];

  for (const s of saldoStokList) {
    if (s.jumlah <= 0) continue;
    const sisaHari = getDaysUntilExpiry(s.tglKadaluarsa);
    if (sisaHari <= 14) {
      alerts.push({
        batchId: s.batchId,
        namaItem: s.namaItemSnapshot,
        lokasiNama: s.lokasiId === 'gudang' ? 'Gudang Pusat' : `Toko Mitra`,
        tglKadaluarsa: s.tglKadaluarsa,
        sisaHari,
        status: sisaHari < 0 ? 'expired' : 'near_expiry',
        jumlah: s.jumlah,
      });
    }
  }

  return alerts.sort((a, b) => a.sisaHari - b.sisaHari);
}
