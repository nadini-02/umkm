'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { getKejadianList, getMitraList, getSaldoStokList } from '@/lib/services/storageService';
import { daftarTitipan, rekapStokPerToko, type PeriodeRekap } from '@/lib/services/rekapTitipan';
import type { Kejadian, Mitra, SaldoStok } from '@/types';
import { formatRupiah } from '@/lib/utils/currency';
import { formatDateIndo, getWibDate } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { KontenDimuat, pesanGagalMuat } from '@/components/ui/AlurTransaksi';
import { hrefRiwayatCatatan } from '@/components/ui/StatusKoreksi';
import { FITUR, keteranganKadaluarsa } from '@/lib/istilah';

const PERIODE: { nilai: PeriodeRekap; label: string; kosong: string }[] = [
  { nilai: 'bulan_ini', label: 'Bulan ini', kosong: 'Belum ada titipan bulan ini.' },
  { nilai: '30_hari', label: '30 hari terakhir', kosong: 'Belum ada titipan dalam 30 hari terakhir.' },
  { nilai: 'semua', label: 'Semua waktu', kosong: 'Belum ada titipan.' },
];

const LANGKAH_TAMPIL = 20;

// Wadah tabel memakai `relative`: label sr-only (position:absolute) di dalam tabel tetap di dalam
// wadah gulir; tanpa itu label diposisikan terhadap halaman dan melebarkan halaman di HP.
const th = 'px-3 py-2 text-left text-xs font-bold text-gray-700 uppercase tracking-wider';
const td = 'px-3 py-2.5 align-top';
const tautanKecil =
  'inline-flex items-center min-h-10 px-3 rounded-lg border border-gray-300 bg-white text-sm font-semibold text-gray-800 hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500';

interface Props {
  /** Filter toko ('' = semua), disimpan di URL oleh halaman. */
  toko: string;
  onTokoChange: (tokoId: string) => void;
  /** Naik setiap ada titipan baru tersimpan, agar rekap dimuat ulang. */
  versi: number;
  onTitipBaru: () => void;
}

export function RekapTitipan({ toko, onTokoChange, versi, onTitipBaru }: Props) {
  const [saldoStok, setSaldoStok] = useState<SaldoStok[]>([]);
  const [kejadian, setKejadian] = useState<Kejadian[]>([]);
  const [mitraList, setMitraList] = useState<Mitra[]>([]);
  const [dimuat, setDimuat] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [periode, setPeriode] = useState<PeriodeRekap>('bulan_ini');
  const [tampil, setTampil] = useState(LANGKAH_TAMPIL);

  const ambilData = async (): Promise<() => void> => {
    try {
      const [s, k, m] = await Promise.all([getSaldoStokList(), getKejadianList(), getMitraList()]);
      return () => {
        setSaldoStok(s);
        setKejadian(k);
        setMitraList(m);
        setDimuat(true);
        setLoadError(null);
      };
    } catch (e) {
      console.error(e);
      return () => setLoadError(pesanGagalMuat('Rekap titipan'));
    }
  };

  const loadData = async () => {
    setLoadError(null);
    (await ambilData())();
  };

  useEffect(() => {
    let active = true;
    (async () => {
      const terapkan = await ambilData();
      if (active) terapkan();
    })();
    return () => {
      active = false;
    };
    // Dimuat saat tab pertama dibuka, dan lagi setiap ada titipan baru (versi naik).
    // ambilData hanya memakai setter state yang stabil.
  }, [versi]);

  const hariIni = getWibDate().format('YYYY-MM-DD');
  const stokToko = rekapStokPerToko(saldoStok, mitraList, toko || undefined);
  const totalBksDiToko = stokToko.reduce((acc, r) => acc + r.totalBks, 0);
  const perluTindakan = stokToko.filter((r) => r.adaLewat || r.adaHampir).length;
  const { baris: titipan, total } = daftarTitipan(kejadian, { periode, tokoId: toko || undefined, hariIni });
  const pernahTitip = kejadian.some((k) => k.jenis === 'titip');
  const infoPeriode = PERIODE.find((p) => p.nilai === periode)!;

  return (
    <KontenDimuat dimuat={dimuat} error={loadError} teksMemuat="Memuat rekap titipan…" onCobaLagi={loadData}>
      <div className="space-y-6">
        <Card>
          <Select id="rekap-toko" label="Toko" value={toko} onChange={(e) => onTokoChange(e.target.value)}>
            <option value="">Semua toko</option>
            {mitraList.map((m) => (
              <option key={m.id} value={m.id}>
                {m.namaToko}
                {!m.aktif ? ' · nonaktif' : ''}
              </option>
            ))}
          </Select>
        </Card>

        {/* ---------- A. Stok di toko sekarang ---------- */}
        <section aria-labelledby="rekap-stok-judul" className="space-y-3">
          <div>
            <h2 id="rekap-stok-judul" className="text-lg font-bold text-gray-900">
              Stok di toko sekarang
            </h2>
            {stokToko.length > 0 && (
              <p className="text-sm text-gray-600">
                {stokToko.length} toko · {totalBksDiToko} bungkus di toko
                {perluTindakan > 0 && (
                  <span className="font-semibold text-amber-800"> · {perluTindakan} toko perlu tindakan</span>
                )}
              </p>
            )}
          </div>

          {stokToko.length === 0 ? (
            <Card className="text-center space-y-3">
              <p className="text-sm text-gray-700">
                {toko ? 'Toko ini sedang tidak memegang barang titipan.' : 'Belum ada barang di toko mana pun.'}
              </p>
              <Button variant="outline" onClick={onTitipBaru}>
                Catat titipan baru
              </Button>
            </Card>
          ) : (
            <div className="relative bg-white rounded-2xl border border-gray-200 overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Stok titipan yang masih ada di setiap toko</caption>
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th scope="col" className={th}>
                      Barang
                    </th>
                    <th scope="col" className={`${th} text-right`}>
                      Jumlah
                    </th>
                    <th scope="col" className={th}>
                      Kadaluarsa
                    </th>
                  </tr>
                </thead>
                {stokToko.map(({ toko: t, baris, totalBks, adaLewat, adaHampir }) => (
                  <tbody key={t.id} className="border-b border-gray-200 last:border-b-0">
                    <tr className="bg-gray-50/60">
                      <th scope="rowgroup" colSpan={3} className="px-3 pt-3 pb-1.5 text-left">
                        <span className="text-base font-bold text-gray-900">{t.namaToko}</span>
                        <span className="text-sm font-normal text-gray-600">
                          {' '}
                          · {t.modelBayarBawaan === 'bayar_di_awal' ? 'bayar di awal' : 'sesuai laku'} · {totalBks}{' '}
                          bks
                        </span>
                      </th>
                    </tr>
                    {baris.map((s) => {
                      const exp = keteranganKadaluarsa(s.tglKadaluarsa);
                      return (
                        <tr key={s.id} className="border-t border-gray-100">
                          <td className={`${td} text-gray-900`}>{s.namaItemSnapshot}</td>
                          <td className={`${td} text-right font-semibold tabular-nums whitespace-nowrap`}>
                            {s.jumlah} bks
                          </td>
                          <td className={`${td} ${exp.kelas}`}>{exp.teks.replace(/^kadaluarsa /, '')}</td>
                        </tr>
                      );
                    })}
                    <tr>
                      <td colSpan={3} className="px-3 pt-1 pb-3">
                        <div className="flex flex-wrap gap-2">
                          {t.modelBayarBawaan === 'sesuai_laku' && (
                            <Link href={`${FITUR.hitungUlang.href}?tokoId=${t.id}`} className={tautanKecil}>
                              {FITUR.hitungUlang.nama}
                            </Link>
                          )}
                          {(adaLewat || adaHampir) && (
                            <Link href={`${FITUR.tarikGanti.href}?tokoId=${t.id}`} className={tautanKecil}>
                              {FITUR.tarikGanti.nama}
                            </Link>
                          )}
                          <Link href={`/mitra/${t.id}`} className={tautanKecil}>
                            Detail toko
                          </Link>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                ))}
              </table>
            </div>
          )}
        </section>

        {/* ---------- B. Titipan yang sudah dicatat ---------- */}
        <section aria-labelledby="rekap-riwayat-judul" className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
            <div>
              <h2 id="rekap-riwayat-judul" className="text-lg font-bold text-gray-900">
                Titipan yang sudah dicatat
              </h2>
              {total.kali > 0 && (
                <p className="text-sm text-gray-600">
                  {total.kali} kali titip · {total.bks} bungkus · nilai {formatRupiah(total.nilai)}
                </p>
              )}
            </div>
            <div className="sm:w-56">
              <Select
                id="rekap-periode"
                label="Periode"
                value={periode}
                onChange={(e) => {
                  setPeriode(e.target.value as PeriodeRekap);
                  setTampil(LANGKAH_TAMPIL);
                }}
              >
                {PERIODE.map((p) => (
                  <option key={p.nilai} value={p.nilai}>
                    {p.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {titipan.length === 0 ? (
            <Card className="text-center space-y-3">
              <p className="text-sm text-gray-700">
                {pernahTitip ? infoPeriode.kosong : 'Belum ada titipan yang dicatat.'}
              </p>
              {!pernahTitip && (
                <Button variant="outline" onClick={onTitipBaru}>
                  Catat titipan pertama
                </Button>
              )}
            </Card>
          ) : (
            <>
              <div className="relative bg-white rounded-2xl border border-gray-200 overflow-x-auto">
                <table className="w-full text-sm">
                  <caption className="sr-only">Daftar titipan ({infoPeriode.label.toLowerCase()}), terbaru dulu</caption>
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th scope="col" className={`${th} sticky left-0 bg-gray-50`}>
                        Tanggal
                      </th>
                      <th scope="col" className={th}>
                        Toko
                      </th>
                      <th scope="col" className={th}>
                        Barang
                      </th>
                      <th scope="col" className={`${th} text-right`}>
                        Jumlah
                      </th>
                      <th scope="col" className={`${th} text-right`}>
                        Nilai
                      </th>
                      <th scope="col" className={th}>
                        Bayar
                      </th>
                      <th scope="col" className={th}>
                        <span className="sr-only">Rincian</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {titipan.slice(0, tampil).map(({ kejadian: k, bks, nilai, dibatalkan }) => {
                      const latar = dibatalkan ? 'bg-gray-100' : 'bg-white';
                      return (
                        <tr key={k.id} className={`border-t border-gray-100 ${dibatalkan ? 'text-gray-600' : 'text-gray-900'}`}>
                          <td className={`${td} sticky left-0 whitespace-nowrap ${latar}`}>
                            {formatDateIndo(k.tanggalWib, 'D MMM YYYY')}
                            {dibatalkan && (
                              <span className="block text-xs font-bold text-gray-700">Dibatalkan</span>
                            )}
                          </td>
                          <td className={`${td} ${latar} min-w-36`}>{k.namaTokoSnapshot}</td>
                          <td className={`${td} ${latar} min-w-52`}>
                            {/* Jumlah per barang hanya perlu bila satu titipan berisi beberapa barang. */}
                            {k.baris.map((b, i) => (
                              <span key={i} className="block">
                                {b.namaItem}
                                {k.baris.length > 1 ? ` — ${b.qty} bks` : ''}
                              </span>
                            ))}
                          </td>
                          <td className={`${td} ${latar} text-right tabular-nums whitespace-nowrap font-semibold`}>
                            {dibatalkan ? <s>{bks} bks</s> : `${bks} bks`}
                          </td>
                          <td className={`${td} ${latar} text-right tabular-nums whitespace-nowrap`}>
                            {dibatalkan ? <s>{formatRupiah(nilai)}</s> : formatRupiah(nilai)}
                          </td>
                          <td className={`${td} ${latar}`}>
                            {k.modelBayar === 'bayar_di_awal' ? 'Bayar di awal' : 'Sesuai laku'}
                            {k.nominalUang > 0 && (
                              <span className="block text-xs text-gray-600 whitespace-nowrap">
                                diterima {formatRupiah(k.nominalUang)}
                              </span>
                            )}
                          </td>
                          <td className={`${td} ${latar} whitespace-nowrap`}>
                            <Link
                              href={hrefRiwayatCatatan(k.id)}
                              className="font-semibold text-emerald-700 underline underline-offset-2 hover:text-emerald-900"
                            >
                              Rincian
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="border-t-2 border-gray-200 bg-gray-50 font-semibold text-gray-900">
                    <tr>
                      <th scope="row" colSpan={3} className={`${td} text-left sticky left-0 bg-gray-50`}>
                        Total ({total.kali} kali titip
                        {titipan.length > total.kali ? ', tanpa yang dibatalkan' : ''})
                      </th>
                      <td className={`${td} text-right tabular-nums whitespace-nowrap`}>{total.bks} bks</td>
                      <td className={`${td} text-right tabular-nums whitespace-nowrap`}>{formatRupiah(total.nilai)}</td>
                      <td colSpan={2} className={`${td} whitespace-nowrap`}>
                        {total.uangDiterima > 0 ? `diterima ${formatRupiah(total.uangDiterima)}` : ''}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <p className="text-xs text-gray-600 sm:hidden">Geser tabel ke samping untuk melihat semua kolom.</p>
              {titipan.length > tampil && (
                <Button variant="outline" className="w-full" onClick={() => setTampil((n) => n + LANGKAH_TAMPIL)}>
                  Tampilkan {Math.min(LANGKAH_TAMPIL, titipan.length - tampil)} lagi
                </Button>
              )}
            </>
          )}
        </section>

        <p className="text-sm text-gray-600">
          Butuh rincian lengkap satu catatan atau ingin membatalkannya? Buka{' '}
          <Link
            href={FITUR.riwayat.href}
            className="font-semibold text-emerald-700 underline underline-offset-2 hover:text-emerald-900"
          >
            {FITUR.riwayat.nama}
          </Link>
          .
        </p>
      </div>
    </KontenDimuat>
  );
}
