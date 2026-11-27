'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { getMitraList, getSaldoTagihanList } from '@/lib/services/storageService';
import { executePembayaran } from '@/lib/services/transactionEngine';
import { Mitra, SaldoTagihan } from '@/types';
import { formatRupiah, terbilangRupiah } from '@/lib/utils/currency';
import { getWibDate, formatDateIndo } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button, buttonClass } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { RupiahInput } from '@/components/ui/RupiahInput';
import { PilihanKartu } from '@/components/ui/PilihanKartu';
import {
  BarisRincian,
  GagalMuat,
  KosongToko,
  Memuat,
  PanelPeriksa,
  PanelSelesai,
  Rincian,
  fokusIsianBermasalah,
} from '@/components/ui/AlurTransaksi';
import { FITUR } from '@/lib/istilah';
import { ArrowRight, MessageCircle } from 'lucide-react';

type Step = 'isi' | 'periksa' | 'selesai';

const METODE = ['Tunai', 'Transfer BCA', 'Transfer bank lain', 'QRIS / dompet digital'] as const;
type Metode = (typeof METODE)[number];
const OPSI_METODE = METODE.map((m) => ({ nilai: m, judul: m }));

const PRESET_NOMINAL = [50000, 100000, 200000, 500000];

const PESAN_MEMUAT = 'Memuat data toko dan tagihan…';
const PESAN_GAGAL_MUAT = 'Data toko dan tagihan gagal dimuat. Periksa koneksi internet lalu coba lagi.';

interface HasilSimpan {
  tokoId: string;
  namaToko: string;
  kontak: string;
  nominal: number;
  metode: Metode;
  tanggal: string;
  sisaTagihan: number; // negatif = saldo lebih
}

/** Status tagihan untuk daftar toko: positif = belum dibayar, negatif = saldo lebih. */
function labelTagihan(nilai: number) {
  if (nilai > 0) return `tagihan ${formatRupiah(nilai)}`;
  if (nilai < 0) return `saldo lebih ${formatRupiah(-nilai)}`;
  return 'lunas';
}

/** Nilai tagihan untuk baris rincian yang labelnya sudah menyebut "tagihan". */
function nilaiTagihan(nilai: number) {
  if (nilai > 0) return formatRupiah(nilai);
  if (nilai < 0) return `saldo lebih ${formatRupiah(-nilai)}`;
  return 'lunas';
}

/** Sisa setelah bayar: label, nilai, dan warnanya (kuning bila masih ada tagihan). */
function sisaSetelah(nilai: number, label: { sisa: string; lebih: string }) {
  if (nilai > 0) return { label: label.sisa, nilai: formatRupiah(nilai), kelas: 'font-bold text-amber-800' };
  if (nilai < 0) return { label: label.lebih, nilai: formatRupiah(-nilai), kelas: 'font-bold text-emerald-800' };
  return { label: label.sisa, nilai: 'lunas', kelas: 'font-bold text-emerald-800' };
}

function waKwitansiUrl(phone: string, h: HasilSimpan): string | null {
  let clean = phone.replace(/\D/g, '');
  if (clean.startsWith('0')) clean = '62' + clean.slice(1);
  else if (clean.startsWith('8')) clean = '62' + clean;
  if (clean.length < 9) return null;
  const sisa =
    h.sisaTagihan > 0
      ? `Sisa tagihan saat ini ${formatRupiah(h.sisaTagihan)}.`
      : h.sisaTagihan < 0
        ? `Ada saldo lebih ${formatRupiah(-h.sisaTagihan)} untuk titipan berikutnya.`
        : 'Tagihan sudah lunas.';
  const text = encodeURIComponent(
    `Halo ${h.namaToko}, terima kasih. Pembayaran ${formatRupiah(h.nominal)} (${h.metode}) tanggal ${formatDateIndo(
      h.tanggal
    )} sudah kami terima. ${sisa} Salam, Warisan Mandeh.`
  );
  return `https://wa.me/${clean}?text=${text}`;
}

function Kepala() {
  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900">{FITUR.pembayaran.nama}</h1>
      <p className="text-sm text-gray-600 mt-1">
        Catat uang tunai atau transfer yang Anda terima dari toko. Tagihan toko berkurang sebesar nominal ini.
      </p>
    </div>
  );
}

function PembayaranForm() {
  const searchParams = useSearchParams();
  const urlTokoId = searchParams?.get('tokoId') || '';

  const [mitraList, setMitraList] = useState<Mitra[]>([]);
  const [tagihanList, setTagihanList] = useState<SaldoTagihan[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Toko tidak dipilih otomatis dan nominal mulai kosong: pelunasan harus disengaja.
  const [tokoId, setTokoId] = useState('');
  const [nominalInput, setNominalInput] = useState<number | null>(null);
  const [metode, setMetode] = useState<Metode>('Tunai');
  const [catatan, setCatatan] = useState('');
  const todayWib = getWibDate().format('YYYY-MM-DD');
  const [tanggalWib, setTanggalWib] = useState(todayWib);
  const [setujuLebih, setSetujuLebih] = useState(false);

  const [step, setStep] = useState<Step>('isi');
  const [showErrors, setShowErrors] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [hasil, setHasil] = useState<HasilSimpan | null>(null);

  const formRef = useRef<HTMLFormElement>(null);

  const fetchData = () => Promise.all([getMitraList(), getSaldoTagihanList()]);

  const applyData = ([m, t]: Awaited<ReturnType<typeof fetchData>>, targetToko: string) => {
    setMitraList(m);
    setTagihanList(t);
    if (targetToko && m.some((item) => item.id === targetToko)) setTokoId(targetToko);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await fetchData();
        if (active) applyData(data, urlTokoId);
      } catch (e) {
        console.error(e);
        if (active) setLoadError(PESAN_GAGAL_MUAT);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
    // fetchData/applyData hanya memakai setter state yang stabil
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlTokoId]);

  const loadData = async (keepTokoId: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      applyData(await fetchData(), keepTokoId);
    } catch (e) {
      console.error(e);
      setLoadError(PESAN_GAGAL_MUAT);
    } finally {
      setLoading(false);
    }
  };

  // ---------- Data turunan ----------
  const tagihanOf = (id: string) => tagihanList.find((t) => t.tokoId === id)?.tagihanTerbuka ?? 0;

  // Toko nonaktif tetap muncul bila masih punya tagihan: uangnya tetap harus bisa dicatat.
  const tokoPilihan = mitraList
    .filter((m) => m.aktif || tagihanOf(m.id) > 0 || m.id === tokoId)
    .sort((a, b) => {
      const ta = Math.max(0, tagihanOf(a.id));
      const tb = Math.max(0, tagihanOf(b.id));
      if (ta !== tb) return tb - ta;
      return a.namaToko.localeCompare(b.namaToko, 'id');
    });
  const jumlahBelumLunas = tokoPilihan.filter((m) => tagihanOf(m.id) > 0).length;

  const selectedToko = mitraList.find((m) => m.id === tokoId);
  const tagihanSekarang = selectedToko ? tagihanOf(selectedToko.id) : 0;
  const nominal = nominalInput ?? 0;
  const sisaSetelahBayar = tagihanSekarang - nominal;
  const kelebihan = sisaSetelahBayar < 0 ? Math.min(nominal, -sisaSetelahBayar) : 0;
  const sisaDiFormulir = sisaSetelah(sisaSetelahBayar, {
    sisa: 'Sisa tagihan setelah bayar',
    lebih: 'Saldo lebih setelah bayar',
  });

  // ---------- Validasi ----------
  const errors: Record<string, string> = {};
  if (!selectedToko) errors.toko = 'Pilih toko yang membayar.';
  if (nominal <= 0) errors.nominal = 'Isi jumlah uang yang Anda terima.';
  if (kelebihan > 0 && !setujuLebih) errors.lebih = 'Centang konfirmasi kelebihan bayar, atau ubah nominalnya.';
  if (!tanggalWib) errors.tanggal = 'Isi tanggal pembayaran.';
  else if (tanggalWib > todayWib) errors.tanggal = 'Tanggal pembayaran tidak boleh di masa depan.';
  const formValid = Object.keys(errors).length === 0;
  const err = (key: string) => (showErrors ? errors[key] : undefined);

  // ---------- Aksi ----------
  const pilihToko = (id: string) => {
    setTokoId(id);
    setNominalInput(null);
    setSetujuLebih(false);
    setShowErrors(false);
  };

  const handlePeriksa = (e: React.FormEvent) => {
    e.preventDefault();
    setShowErrors(true);
    setSubmitError(null);
    if (formValid) setStep('periksa');
    else fokusIsianBermasalah(formRef.current);
  };

  const handleSimpan = async () => {
    if (!selectedToko || !formValid || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const catatanFinal = [metode, catatan.trim()].filter(Boolean).join(' · ');
      await executePembayaran({
        tokoId: selectedToko.id,
        namaToko: selectedToko.namaToko,
        nominalBayar: nominal,
        tanggalWib,
        catatan: catatanFinal,
      });
      setHasil({
        tokoId: selectedToko.id,
        namaToko: selectedToko.namaToko,
        kontak: selectedToko.kontak || '',
        nominal,
        metode,
        tanggal: tanggalWib,
        sisaTagihan: sisaSetelahBayar,
      });
      setStep('selesai');
    } catch (e: unknown) {
      const pesan = e instanceof Error ? e.message : '';
      setSubmitError(
        pesan
          ? `Belum tersimpan: ${pesan}`
          : 'Belum tersimpan karena koneksi bermasalah. Isian Anda masih utuh, coba simpan lagi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCatatLagi = async () => {
    setHasil(null);
    setTokoId('');
    setNominalInput(null);
    setCatatan('');
    setMetode('Tunai');
    setSetujuLebih(false);
    setShowErrors(false);
    setStep('isi');
    await loadData('');
  };

  // ---------- Render ----------
  if (loading && mitraList.length === 0 && !loadError) {
    return (
      <div className="max-w-xl mx-auto space-y-6">
        <Kepala />
        <Memuat teks={PESAN_MEMUAT} />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-xl mx-auto space-y-6">
        <Kepala />
        <GagalMuat pesan={loadError} onCobaLagi={() => loadData(tokoId)} />
      </div>
    );
  }

  const waUrl = hasil?.kontak ? waKwitansiUrl(hasil.kontak, hasil) : null;
  const sisaDiHasil = hasil ? sisaSetelah(hasil.sisaTagihan, { sisa: 'Sisa tagihan', lebih: 'Saldo lebih toko' }) : null;

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <Kepala />

      {step === 'selesai' && hasil && sisaDiHasil && (
        <PanelSelesai
          judul={`${formatRupiah(hasil.nominal)} dari ${hasil.namaToko} tercatat`}
          keterangan={`${hasil.metode} · ${formatDateIndo(hasil.tanggal)}`}
          aksi={
            <>
              {waUrl && (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass({ variant: 'primary', size: 'lg', className: 'gap-2' })}
                >
                  <MessageCircle aria-hidden="true" className="w-5 h-5" />
                  Kirim tanda terima via WhatsApp
                </a>
              )}
              <Link href={`/mitra/${hasil.tokoId}`} className={buttonClass({ variant: 'outline', size: 'lg' })}>
                Lihat detail toko
              </Link>
              <Button variant="outline" size="lg" onClick={handleCatatLagi}>
                Catat pembayaran toko lain
              </Button>
              <Link href={FITUR.beranda.href} className={buttonClass({ variant: 'ghost', size: 'lg' })}>
                Selesai, ke beranda
              </Link>
            </>
          }
        >
          <Rincian>
            <BarisRincian label={sisaDiHasil.label} nilaiClassName={sisaDiHasil.kelas}>
              {sisaDiHasil.nilai}
            </BarisRincian>
          </Rincian>
        </PanelSelesai>
      )}

      {step === 'periksa' && selectedToko && (
        <PanelPeriksa
          peringatan="Pembayaran yang sudah disimpan tidak bisa dihapus."
          error={submitError}
          onUbah={() => setStep('isi')}
          onSimpan={handleSimpan}
          menyimpan={submitting}
        >
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
            <p className="text-xs font-semibold text-emerald-900">Uang diterima</p>
            <p className="text-3xl font-bold text-emerald-900 tabular-nums">{formatRupiah(nominal)}</p>
            <p className="text-sm text-emerald-900 first-letter:uppercase">{terbilangRupiah(nominal)}</p>
          </div>
          <Rincian>
            <BarisRincian label="Dari toko">{selectedToko.namaToko}</BarisRincian>
            <BarisRincian label="Metode">{metode}</BarisRincian>
            <BarisRincian label="Tanggal">{formatDateIndo(tanggalWib, 'dddd, D MMM YYYY')}</BarisRincian>
            {catatan.trim() && (
              <BarisRincian label="Catatan" nilaiClassName="text-gray-900">
                {catatan.trim()}
              </BarisRincian>
            )}
            <BarisRincian label="Tagihan sebelum bayar">{nilaiTagihan(tagihanSekarang)}</BarisRincian>
            <BarisRincian label={sisaDiFormulir.label} nilaiClassName={sisaDiFormulir.kelas}>
              {sisaDiFormulir.nilai}
            </BarisRincian>
          </Rincian>
        </PanelPeriksa>
      )}

      {step === 'isi' &&
        (tokoPilihan.length === 0 ? (
          <Card>
            <KosongToko sebelum="mencatat pembayaran" />
          </Card>
        ) : (
          <form ref={formRef} onSubmit={handlePeriksa} noValidate className="space-y-5">
            <Card className="space-y-4">
              <Select
                id="bayar-toko"
                label="Toko yang membayar"
                value={tokoId}
                onChange={(e) => pilihToko(e.target.value)}
                error={err('toko')}
                helper={
                  jumlahBelumLunas > 0
                    ? `${jumlahBelumLunas} toko belum lunas, ditampilkan paling atas.`
                    : 'Semua toko sedang lunas.'
                }
              >
                <option value="">Pilih toko…</option>
                {tokoPilihan.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.namaToko} · {labelTagihan(tagihanOf(m.id))}
                    {!m.aktif ? ' · nonaktif' : ''}
                  </option>
                ))}
              </Select>

              {selectedToko && (
                <div
                  className={`p-3.5 rounded-xl border ${
                    tagihanSekarang > 0 ? 'bg-amber-50 border-amber-200' : 'bg-gray-50 border-gray-200'
                  }`}
                >
                  <p className="text-xs font-semibold text-gray-700">
                    {tagihanSekarang < 0 ? 'Saldo lebih toko ini' : 'Tagihan toko ini sekarang'}
                  </p>
                  <p className="text-xl font-bold text-gray-900 tabular-nums mt-0.5">
                    {formatRupiah(Math.abs(tagihanSekarang))}
                  </p>
                  {tagihanSekarang <= 0 && (
                    <p className="text-xs text-gray-600 mt-1">
                      Toko ini tidak punya tagihan. Uang yang dicatat akan menjadi saldo lebih.
                    </p>
                  )}
                </div>
              )}
            </Card>

            {selectedToko && (
              <>
                <Card className="space-y-4">
                  <RupiahInput
                    id="bayar-nominal"
                    label="Uang diterima"
                    tone="masuk"
                    value={nominalInput}
                    onChange={(v) => {
                      setNominalInput(v);
                      setSetujuLebih(false);
                    }}
                    error={err('nominal')}
                    hint="Ketik angka saja; titik ribuan muncul sendiri."
                    presets={[
                      ...(tagihanSekarang > 0
                        ? [{ value: tagihanSekarang, label: `Lunasi ${formatRupiah(tagihanSekarang)}`, utama: true }]
                        : []),
                      ...PRESET_NOMINAL.map((v) => ({ value: v })),
                    ]}
                  />

                  {kelebihan > 0 && (
                    <div className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-2">
                      <p>
                        Nominal ini {formatRupiah(kelebihan)} lebih besar dari tagihan toko. Kelebihannya dicatat
                        sebagai saldo lebih dan mengurangi tagihan berikutnya.
                      </p>
                      <label className="flex items-start gap-2 font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={setujuLebih}
                          onChange={(e) => setSetujuLebih(e.target.checked)}
                          aria-invalid={err('lebih') ? true : undefined}
                          aria-describedby={err('lebih') ? 'bayar-lebih-error' : undefined}
                          className="mt-0.5 w-4 h-4 shrink-0 accent-emerald-600"
                        />
                        Benar, toko membayar lebih {formatRupiah(kelebihan)}
                      </label>
                      {err('lebih') && (
                        <p id="bayar-lebih-error" className="text-xs text-red-700 font-medium">
                          {err('lebih')}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="pt-2 border-t border-gray-100">
                    <Rincian>
                      <BarisRincian label={sisaDiFormulir.label} nilaiClassName={sisaDiFormulir.kelas}>
                        {sisaDiFormulir.nilai}
                      </BarisRincian>
                    </Rincian>
                  </div>
                </Card>

                <Card className="space-y-4">
                  <PilihanKartu
                    name="bayar-metode"
                    legend="Metode"
                    padat
                    opsi={OPSI_METODE}
                    value={metode}
                    onChange={setMetode}
                  />
                  <Input
                    id="bayar-tanggal"
                    label="Tanggal pembayaran"
                    type="date"
                    max={todayWib}
                    value={tanggalWib}
                    onChange={(e) => setTanggalWib(e.target.value)}
                    error={err('tanggal')}
                  />
                  <Input
                    id="bayar-catatan"
                    label="Catatan (opsional)"
                    placeholder="Contoh: dibayar oleh anak pemilik toko"
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    maxLength={200}
                  />
                </Card>

                {showErrors && !formValid && (
                  <p className="text-sm text-red-700 font-medium" role="alert">
                    Masih ada yang perlu diperbaiki di atas.
                  </p>
                )}

                <Button type="submit" size="lg" className="w-full gap-2">
                  Periksa sebelum simpan
                  <ArrowRight aria-hidden="true" className="w-5 h-5" />
                </Button>
              </>
            )}
          </form>
        ))}
    </div>
  );
}

export default function PembayaranPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-xl mx-auto space-y-6">
          <Kepala />
          <Memuat teks={PESAN_MEMUAT} />
        </div>
      }
    >
      <PembayaranForm />
    </Suspense>
  );
}
