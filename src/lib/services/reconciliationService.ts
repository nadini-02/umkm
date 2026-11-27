import { Kejadian, SaldoStok, SaldoTagihan } from '@/types';
import { kejadianEfektif } from './koreksi';

export interface IntegrityDiscrepancy {
  type: 'stok' | 'tagihan';
  targetId: string;
  targetName: string;
  expected: number;
  actual: number;
  diff: number;
  description: string;
}

export interface IntegrityReport {
  isSynchronized: boolean;
  totalKejadianCount: number;
  totalStokAudited: number;
  totalTagihanAudited: number;
  discrepancies: IntegrityDiscrepancy[];
  auditedAt: number;
}

/**
 * Memverifikasi keabsahan saldo stok dan saldo tagihan terhadap seluruh riwayat kejadian (PRD Kriteria 6).
 * Menghitung ulang mutasi dari event log (immutable ledger) dan membandingkannya dengan saldo saat ini.
 */
export function verifyDataIntegrity(
  semuaKejadian: Kejadian[],
  saldoStokList: SaldoStok[],
  saldoTagihanList: SaldoTagihan[]
): IntegrityReport {
  const discrepancies: IntegrityDiscrepancy[] = [];
  // Catatan yang dibatalkan dan koreksinya saling meniadakan, jadi keduanya dilewati.
  const kejadianList = kejadianEfektif(semuaKejadian);

  // 1. REKONSILIASI STOK (Key: `${batchId}_${lokasiId}`)
  const calculatedStok = new Map<string, number>();

  for (const evt of kejadianList) {
    if (evt.jenis === 'produksi') {
      for (const b of evt.baris) {
        const key = `${b.batchId}_gudang`;
        calculatedStok.set(key, (calculatedStok.get(key) || 0) + b.qty);
      }
    } else if (evt.jenis === 'titip') {
      for (const b of evt.baris) {
        const keyGudang = `${b.batchId}_gudang`;
        const keyToko = `${b.batchId}_${evt.tokoId}`;
        calculatedStok.set(keyGudang, (calculatedStok.get(keyGudang) || 0) - b.qty);
        calculatedStok.set(keyToko, (calculatedStok.get(keyToko) || 0) + b.qty);
      }
    } else if (evt.jenis === 'hitung_ulang') {
      for (const b of evt.baris) {
        // b.qty pada hitung ulang sudah merupakan totalDiproses (qtyLaku + qtySisa)
        const totalDiproses = b.qty;
        const keyToko = `${b.batchId}_${evt.tokoId}`;
        calculatedStok.set(keyToko, (calculatedStok.get(keyToko) || 0) - totalDiproses);

        // Jika sisa snack dikembalikan ke gudang
        if (b.statusSisa === 'kembali_ke_gudang' && (b.qtySisa || 0) > 0) {
          const keyGudang = `${b.batchId}_gudang`;
          calculatedStok.set(keyGudang, (calculatedStok.get(keyGudang) || 0) + b.qtySisa!);
        }
        // Jika dibuang (waste/kadaluarsa), tidak ditambahkan kembali ke gudang
      }
    } else if (evt.jenis === 'tarik_ganti') {
      const bLama = evt.baris[0];
      const bBaru = evt.baris[1];

      // Kurangi stok lama di toko
      if (bLama) {
        const keyTokoLama = `${bLama.batchId}_${evt.tokoId}`;
        calculatedStok.set(keyTokoLama, (calculatedStok.get(keyTokoLama) || 0) - bLama.qty);

        // Jika status sisa kembali ke gudang
        if (bLama.statusSisa === 'kembali_ke_gudang' && bLama.qty > 0) {
          const keyGudangLama = `${bLama.batchId}_gudang`;
          calculatedStok.set(keyGudangLama, (calculatedStok.get(keyGudangLama) || 0) + bLama.qty);
        }
      }

      // Kurangi stok pengganti di gudang & tambah di toko
      if (bBaru) {
        const keyGudangBaru = `${bBaru.batchId}_gudang`;
        const keyTokoBaru = `${bBaru.batchId}_${evt.tokoId}`;
        calculatedStok.set(keyGudangBaru, (calculatedStok.get(keyGudangBaru) || 0) - bBaru.qty);
        calculatedStok.set(keyTokoBaru, (calculatedStok.get(keyTokoBaru) || 0) + bBaru.qty);
      }
    }
  }

  // Bandingkan kalkulasi stok dengan saldo_stok aktual
  const allStokKeys = new Set([...calculatedStok.keys(), ...saldoStokList.map((s) => s.id)]);
  for (const key of allStokKeys) {
    const expected = calculatedStok.get(key) || 0;
    const actualItem = saldoStokList.find((s) => s.id === key);
    const actual = actualItem ? actualItem.jumlah : 0;

    if (expected !== actual) {
      discrepancies.push({
        type: 'stok',
        targetId: key,
        targetName: actualItem?.namaItemSnapshot || key,
        expected,
        actual,
        diff: actual - expected,
        description: `Inkonsistensi stok pada ${key}: Dihitung dari kejadian = ${expected}, Tercatat di saldo = ${actual}`,
      });
    }
  }

  // 2. REKONSILIASI TAGIHAN (Key: tokoId)
  const calculatedTagihan = new Map<string, { seharusnya: number; diterima: number }>();

  for (const evt of kejadianList) {
    if (!evt.tokoId) continue;
    const cur = calculatedTagihan.get(evt.tokoId) || { seharusnya: 0, diterima: 0 };

    if (evt.jenis === 'titip' && evt.modelBayar === 'bayar_di_awal') {
      cur.seharusnya += evt.nilaiSeharusnya || 0;
      cur.diterima += evt.nominalUang || 0;
    } else if (evt.jenis === 'hitung_ulang') {
      cur.seharusnya += evt.nilaiSeharusnya || 0;
      cur.diterima += evt.nominalUang || 0;
    } else if (evt.jenis === 'pembayaran') {
      cur.diterima += evt.nominalUang || 0;
    }

    calculatedTagihan.set(evt.tokoId, cur);
  }

  // Bandingkan kalkulasi tagihan dengan saldo_tagihan aktual
  const allTokoIds = new Set([...calculatedTagihan.keys(), ...saldoTagihanList.map((t) => t.tokoId)]);
  for (const tokoId of allTokoIds) {
    const calc = calculatedTagihan.get(tokoId) || { seharusnya: 0, diterima: 0 };
    const expectedTagihanTerbuka = calc.seharusnya - calc.diterima;
    const actualItem = saldoTagihanList.find((t) => t.tokoId === tokoId);
    const actualTagihanTerbuka = actualItem ? actualItem.tagihanTerbuka : 0;
    const actualSeharusnya = actualItem ? actualItem.totalNilaiSeharusnya : 0;
    const actualDiterima = actualItem ? actualItem.totalUangDiterima : 0;

    if (
      expectedTagihanTerbuka !== actualTagihanTerbuka ||
      calc.seharusnya !== actualSeharusnya ||
      calc.diterima !== actualDiterima
    ) {
      discrepancies.push({
        type: 'tagihan',
        targetId: tokoId,
        targetName: actualItem?.namaToko || tokoId,
        expected: expectedTagihanTerbuka,
        actual: actualTagihanTerbuka,
        diff: actualTagihanTerbuka - expectedTagihanTerbuka,
        description: `Inkonsistensi piutang pada toko ${tokoId}: Dihitung dari kejadian = ${expectedTagihanTerbuka} (Seharusnya: ${calc.seharusnya}, Diterima: ${calc.diterima}), Tercatat di saldo = ${actualTagihanTerbuka} (Seharusnya: ${actualSeharusnya}, Diterima: ${actualDiterima})`,
      });
    }
  }

  return {
    isSynchronized: discrepancies.length === 0,
    totalKejadianCount: semuaKejadian.length,
    totalStokAudited: allStokKeys.size,
    totalTagihanAudited: allTokoIds.size,
    discrepancies,
    auditedAt: Date.now(),
  };
}
