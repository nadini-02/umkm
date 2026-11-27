'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { getMitraList, getVarianList, getSaldoStokList } from '@/lib/services/storageService';
import { executeTitip, TitipItemParam } from '@/lib/services/transactionEngine';
import { Mitra, VarianKemasan, SaldoStok, PaymentModel } from '@/types';
import { formatRupiah, terbilangRupiah } from '@/lib/utils/currency';
import { getWibDate, formatDateIndo } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button, buttonClass } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { JumlahInput } from '@/components/ui/JumlahInput';
import { RupiahInput } from '@/components/ui/RupiahInput';
import { PilihanKartu, type OpsiKartu } from '@/components/ui/PilihanKartu';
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
import { FITUR, keteranganKadaluarsa, urutKadaluarsa } from '@/lib/istilah';
import { ArrowRight, Layers, Plus } from 'lucide-react';
import { RekapTitipan } from './RekapTitipan';

type Step = 'isi' | 'periksa' | 'selesai';

const OPSI_MODEL: OpsiKartu<PaymentModel>[] = [
  { nilai: 'sesuai_laku', judul: 'Sesuai laku', keterangan: 'Ditagih saat Hitung Ulang' },
  { nilai: 'bayar_di_awal', judul: 'Bayar di awal', keterangan: 'Semua langsung jadi tagihan' },
];

const NAMA_MODEL: Record<PaymentModel, string> = {
  sesuai_laku: 'Sesuai laku',
  bayar_di_awal: 'Bayar di awal',
};

const PESAN_MEMUAT = 'Memuat data toko dan stok gudang…';
const PESAN_GAGAL_MUAT = 'Data toko dan stok gudang gagal dimuat. Periksa koneksi internet lalu coba lagi.';

interface Baris {
  id: string;
  /** Kosong = belum dipilih. */
  batchId: string;
  /** Hanya digit; kosong = belum diisi. */
  qty: string;
  /** null = belum diisi (varian belum punya harga di katalog). */
  harga: number | null;
}

interface HasilSimpan {
  tokoId: string;
  namaToko: string;
  bungkus: number;
  jenis: number;
  nilai: number;
  model: PaymentModel;
  uangDiterima: number;
  tanggal: string;
}

/** Harga dari katalog untuk batch ini; tanpa harga katalog, owner mengisinya sendiri. */
const hargaKatalog = (stok: SaldoStok | undefined, varians: VarianKemasan[]): number | null => {
  const varian = stok ? varians.find((v) => v.id === stok.varianId) : undefined;
  return varian && varian.hargaBawaan > 0 ? varian.hargaBawaan : null;
};

const angka = (qty: string) => parseInt(qty, 10) || 0;

function Kepala() {
  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900">{FITUR.titip.nama}</h1>
      <p className="text-sm text-gray-600 mt-1">
        Catat barang yang Anda antar dari gudang ke toko. Stok gudang berkurang, stok toko bertambah.
      </p>
    </div>
  );
}

interface TitipFormProps {
  /** Dipanggil setelah titipan tersimpan, agar rekap dimuat ulang. */
  onTersimpan: () => void;
  /** Buka tab rekap dengan toko ini terpilih. */
  onLihatRekap: (tokoId: string) => void;
}

function TitipForm({ onTersimpan, onLihatRekap }: TitipFormProps) {
  const searchParams = useSearchParams();
  const urlTokoId = searchParams?.get('tokoId') || '';
  const urlBatchId = searchParams?.get('batchId') || '';

  const [mitraList, setMitraList] = useState<Mitra[]>([]);
  const [varianList, setVarianList] = useState<VarianKemasan[]>([]);
  const [stokGudang, setStokGudang] = useState<SaldoStok[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Toko, barang, dan jumlah tidak diisi otomatis: setiap titipan harus disengaja.
  const [tokoId, setTokoId] = useState('');
  const [model, setModel] = useState<PaymentModel | null>(null);
  const [baris, setBaris] = useState<Baris[]>([]);
  const [uangInput, setUangInput] = useState<number | null>(null);
  const [setujuLebih, setSetujuLebih] = useState(false);
  const todayWib = getWibDate().format('YYYY-MM-DD');
  const [tanggalWib, setTanggalWib] = useState(todayWib);
  const [catatan, setCatatan] = useState('');

  const [step, setStep] = useState<Step>('isi');
  const [showErrors, setShowErrors] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [hasil, setHasil] = useState<HasilSimpan | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
  const nomorBaris = useRef(0);
  const barisBaru = (batchId = '', harga: number | null = null): Baris => ({
    id: `baris-${++nomorBaris.current}`,
    batchId,
    qty: '',
    harga,
  });

  const fetchData = () =>
    Promise.all([getMitraList(), getVarianList(), getSaldoStokList('gudang')]);

  const applyData = (
    [m, v, s]: Awaited<ReturnType<typeof fetchData>>,
    targetToko: string,
    targetBatch: string
  ) => {
    const aktif = m.filter((item) => item.aktif);
    const gudang = urutKadaluarsa(s.filter((item) => item.jumlah > 0));
    setMitraList(aktif);
    setVarianList(v);
    setStokGudang(gudang);

    const toko = aktif.find((item) => item.id === targetToko);
    setTokoId(toko ? toko.id : '');
    setModel(toko ? toko.modelBayarBawaan : null);

    // Tautan "Kirim ke toko" dari Beranda membawa batch; selain itu baris pertama mulai kosong.
    const stokAwal = gudang.find((item) => item.batchId === targetBatch);
    setBaris([barisBaru(stokAwal ? stokAwal.batchId : '', hargaKatalog(stokAwal, v))]);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await fetchData();
        if (active) applyData(data, urlTokoId, urlBatchId);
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
  }, [urlTokoId, urlBatchId]);

  const loadData = async (keepTokoId: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      applyData(await fetchData(), keepTokoId, '');
    } catch (e) {
      console.error(e);
      setLoadError(PESAN_GAGAL_MUAT);
    } finally {
      setLoading(false);
    }
  };

  // ---------- Data turunan ----------
  const selectedToko = mitraList.find((m) => m.id === tokoId);
  const stokOf = (batchId: string) => stokGudang.find((s) => s.batchId === batchId);

  const totalBungkus = baris.reduce((acc, r) => acc + angka(r.qty), 0);
  const totalNilai = baris.reduce((acc, r) => acc + angka(r.qty) * (r.harga ?? 0), 0);
  const bayarDiAwal = model === 'bayar_di_awal';
  const uang = bayarDiAwal ? (uangInput ?? 0) : 0;
  // Negatif berarti toko membayar lebih dari nilai barang: kelebihannya menjadi saldo lebih toko.
  const sisa = totalNilai - uang;
  const kelebihan = sisa < 0 ? -sisa : 0;
  const bisaTambahBaris = baris.length < stokGudang.length;

  // ---------- Validasi ----------
  const errors: Record<string, string> = {};
  if (!selectedToko) errors.toko = 'Pilih toko tujuan.';
  if (!model) errors.model = 'Pilih cara toko membayar.';
  baris.forEach((r) => {
    const stok = stokOf(r.batchId);
    const q = angka(r.qty);
    if (!stok) errors[`batch-${r.id}`] = 'Pilih barang yang dititip.';
    if (q <= 0) errors[`qty-${r.id}`] = 'Isi jumlah bungkus.';
    else if (stok && q > stok.jumlah) errors[`qty-${r.id}`] = `Gudang hanya punya ${stok.jumlah} bks.`;
    if (!r.harga || r.harga <= 0) errors[`harga-${r.id}`] = 'Isi harga per bungkus.';
  });
  if (bayarDiAwal && kelebihan > 0 && !setujuLebih)
    errors.lebih = 'Centang konfirmasi kelebihan bayar, atau ubah nominalnya.';
  if (!tanggalWib) errors.tanggal = 'Isi tanggal titip.';
  else if (tanggalWib > todayWib) errors.tanggal = 'Tanggal titip tidak boleh di masa depan.';
  const formValid = Object.keys(errors).length === 0;
  const err = (key: string) => (showErrors ? errors[key] : undefined);

  // ---------- Aksi ----------
  const pilihToko = (id: string) => {
    setTokoId(id);
    setModel(mitraList.find((m) => m.id === id)?.modelBayarBawaan ?? null);
    setUangInput(null);
    setSetujuLebih(false);
  };

  const ubahBaris = (id: string, ubah: Partial<Baris>) =>
    setBaris((prev) => prev.map((r) => (r.id === id ? { ...r, ...ubah } : r)));

  // Ganti barang = harga ikut katalog barang baru, dan jumlah lama tidak berlaku lagi.
  const pilihBatch = (id: string, batchId: string) =>
    ubahBaris(id, { batchId, qty: '', harga: hargaKatalog(stokOf(batchId), varianList) });

  const tambahBaris = () => setBaris((prev) => [...prev, barisBaru()]);
  const hapusBaris = (id: string) => setBaris((prev) => prev.filter((r) => r.id !== id));

  const handlePeriksa = (e: React.FormEvent) => {
    e.preventDefault();
    setShowErrors(true);
    setSubmitError(null);
    if (formValid) setStep('periksa');
    else fokusIsianBermasalah(formRef.current);
  };

  const handleSimpan = async () => {
    if (!selectedToko || !model || !formValid || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const items: TitipItemParam[] = baris.map((r) => {
        const stok = stokOf(r.batchId)!;
        return {
          batchId: stok.batchId,
          varianId: stok.varianId,
          namaItem: stok.namaItemSnapshot,
          tglKadaluarsa: stok.tglKadaluarsa,
          qty: angka(r.qty),
          hargaSnapshot: r.harga ?? 0,
        };
      });
      await executeTitip({
        tokoId: selectedToko.id,
        namaToko: selectedToko.namaToko,
        items,
        modelBayar: model,
        bayarLangsung: uang,
        tanggalWib,
        catatan: catatan.trim(),
      });
      setHasil({
        tokoId: selectedToko.id,
        namaToko: selectedToko.namaToko,
        bungkus: totalBungkus,
        jenis: items.length,
        nilai: totalNilai,
        model,
        uangDiterima: uang,
        tanggal: tanggalWib,
      });
      setStep('selesai');
      onTersimpan();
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

  const handleTitipLagi = async () => {
    setHasil(null);
    setUangInput(null);
    setSetujuLebih(false);
    setCatatan('');
    setShowErrors(false);
    setStep('isi');
    await loadData('');
  };

  // ---------- Render ----------
  if (loading && mitraList.length === 0 && !loadError) {
    return <Memuat teks={PESAN_MEMUAT} />;
  }

  if (loadError) {
    return <GagalMuat pesan={loadError} onCobaLagi={() => loadData(tokoId)} />;
  }

  const sisaLabel = sisa < 0 ? 'Saldo lebih toko' : 'Sisa jadi tagihan';
  const sisaKelas = sisa > 0 ? 'font-bold text-amber-800' : 'font-bold text-emerald-800';
  const sisaNilai = sisa === 0 ? 'lunas' : formatRupiah(Math.abs(sisa));

  return (
    <div className="space-y-6">
      {step === 'selesai' && hasil && (
        <PanelSelesai
          judul={`${hasil.bungkus} bungkus dititip ke ${hasil.namaToko}`}
          keterangan={`${hasil.jenis} jenis barang · ${NAMA_MODEL[hasil.model]} · ${formatDateIndo(hasil.tanggal)}`}
          aksi={
            <>
              <Button size="lg" onClick={() => onLihatRekap(hasil.tokoId)}>
                Lihat stok di toko ini
              </Button>
              <Button variant="outline" size="lg" onClick={handleTitipLagi}>
                Titip ke toko lain
              </Button>
              <Link href={FITUR.beranda.href} className={buttonClass({ variant: 'ghost', size: 'lg' })}>
                Selesai, ke beranda
              </Link>
            </>
          }
        >
          <Rincian>
            <BarisRincian label="Nilai barang">{formatRupiah(hasil.nilai)}</BarisRincian>
            {hasil.model === 'bayar_di_awal' && (
              <>
                <BarisRincian label="Uang diterima">{formatRupiah(hasil.uangDiterima)}</BarisRincian>
                <BarisRincian
                  label={hasil.nilai - hasil.uangDiterima < 0 ? 'Saldo lebih toko' : 'Masuk tagihan toko'}
                  nilaiClassName={
                    hasil.nilai - hasil.uangDiterima > 0 ? 'font-bold text-amber-800' : 'font-bold text-emerald-800'
                  }
                >
                  {hasil.nilai === hasil.uangDiterima
                    ? 'lunas'
                    : formatRupiah(Math.abs(hasil.nilai - hasil.uangDiterima))}
                </BarisRincian>
              </>
            )}
          </Rincian>
        </PanelSelesai>
      )}

      {step === 'periksa' && selectedToko && model && (
        <PanelPeriksa
          peringatan="Titipan yang sudah disimpan tidak bisa dihapus. Stok gudang langsung berkurang."
          error={submitError}
          onUbah={() => setStep('isi')}
          onSimpan={handleSimpan}
          menyimpan={submitting}
        >
          <div className="rounded-xl bg-gray-50 border border-gray-200 p-3">
            <p className="text-xs font-semibold text-gray-700">Dititip ke {selectedToko.namaToko}</p>
            <p className="text-3xl font-bold text-gray-900 tabular-nums">{totalBungkus} bungkus</p>
            <p className="text-sm text-gray-700">
              {baris.length} jenis barang · nilai {formatRupiah(totalNilai)}
            </p>
          </div>

          <Rincian>
            {baris.map((r) => (
              <BarisRincian key={r.id} label={stokOf(r.batchId)?.namaItemSnapshot}>
                {angka(r.qty)} bks × {formatRupiah(r.harga ?? 0)}
              </BarisRincian>
            ))}
            <BarisRincian label="Cara bayar">{NAMA_MODEL[model]}</BarisRincian>
            <BarisRincian label="Tanggal">{formatDateIndo(tanggalWib, 'dddd, D MMM YYYY')}</BarisRincian>
            {catatan.trim() && (
              <BarisRincian label="Catatan" nilaiClassName="text-gray-900">
                {catatan.trim()}
              </BarisRincian>
            )}
          </Rincian>

          {bayarDiAwal && (
            <>
              {uang > 0 && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                  <p className="text-xs font-semibold text-emerald-900">Uang diterima sekarang</p>
                  <p className="text-3xl font-bold text-emerald-900 tabular-nums">{formatRupiah(uang)}</p>
                  <p className="text-sm text-emerald-900 first-letter:uppercase">{terbilangRupiah(uang)}</p>
                </div>
              )}
              <Rincian>
                <BarisRincian label={sisaLabel} nilaiClassName={sisaKelas}>
                  {sisaNilai}
                </BarisRincian>
              </Rincian>
            </>
          )}
        </PanelPeriksa>
      )}

      {step === 'isi' &&
        (mitraList.length === 0 ? (
          <Card>
            <KosongToko sebelum="mencatat titipan" />
          </Card>
        ) : stokGudang.length === 0 ? (
          <Card>
            <div className="text-center space-y-2 py-4">
              <Layers aria-hidden="true" className="w-8 h-8 text-gray-500 mx-auto" />
              <p className="text-base font-semibold text-gray-800">Gudang sedang kosong</p>
              <p className="text-sm text-gray-600">Catat hasil produksi dulu, lalu titipkan ke toko.</p>
              <Link
                href={FITUR.batch.href}
                className="inline-block text-sm font-semibold text-emerald-700 underline underline-offset-2"
              >
                Buka {FITUR.batch.nama}
              </Link>
            </div>
          </Card>
        ) : (
          <form ref={formRef} onSubmit={handlePeriksa} noValidate className="space-y-5">
            <Card className="space-y-4">
              <Select
                id="titip-toko"
                label="Toko tujuan"
                value={tokoId}
                onChange={(e) => pilihToko(e.target.value)}
                error={err('toko')}
              >
                <option value="">Pilih toko…</option>
                {mitraList.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.namaToko}
                    {m.alamat ? ` · ${m.alamat}` : ''}
                  </option>
                ))}
              </Select>

              {selectedToko && (
                <PilihanKartu
                  name="titip-model"
                  legend="Cara toko membayar"
                  opsi={OPSI_MODEL}
                  value={model}
                  onChange={(v) => {
                    setModel(v);
                    setUangInput(null);
                    setSetujuLebih(false);
                  }}
                  error={err('model')}
                >
                  <p className="mt-1 text-xs text-gray-600">
                    Biasanya {NAMA_MODEL[selectedToko.modelBayarBawaan].toLowerCase()} untuk toko ini.
                  </p>
                </PilihanKartu>
              )}
            </Card>

            {selectedToko && (
              <>
                <Card className="space-y-4">
                  <h2 className="text-base font-bold text-gray-900">Barang yang dititip</h2>

                  <div className="divide-y divide-gray-100">
                    {baris.map((r, index) => {
                      const stok = stokOf(r.batchId);
                      const exp = stok ? keteranganKadaluarsa(stok.tglKadaluarsa) : null;
                      const subtotal = angka(r.qty) * (r.harga ?? 0);
                      // Batch milik baris ini, atau yang belum dipilih baris lain.
                      const opsiBatch = stokGudang.filter(
                        (s) => s.batchId === r.batchId || !baris.some((o) => o.batchId === s.batchId)
                      );
                      const infoId = `titip-batch-info-${r.id}`;
                      return (
                        <div key={r.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                          <Select
                            id={`titip-batch-${r.id}`}
                            label={baris.length > 1 ? `Barang ${index + 1}` : 'Barang'}
                            value={r.batchId}
                            onChange={(e) => pilihBatch(r.id, e.target.value)}
                            error={err(`batch-${r.id}`)}
                            describedBy={exp ? infoId : undefined}
                          >
                            <option value="">Pilih barang…</option>
                            {opsiBatch.map((s) => (
                              <option key={s.batchId} value={s.batchId}>
                                {s.namaItemSnapshot} · {keteranganKadaluarsa(s.tglKadaluarsa).pendek} · {s.jumlah}{' '}
                                bks
                              </option>
                            ))}
                          </Select>

                          {stok && exp && (
                            <p id={infoId} className="text-xs text-gray-600 -mt-1 first-letter:uppercase">
                              <span className={exp.kelas}>{exp.teks}</span> · {stok.jumlah} bks
                              di gudang
                              {exp.lewat && ' · sebaiknya jangan dititip'}
                            </p>
                          )}

                          {stok && (
                            <div className="grid grid-cols-2 gap-3">
                              <JumlahInput
                                id={`titip-qty-${r.id}`}
                                label="Jumlah"
                                value={r.qty}
                                onChange={(v) => ubahBaris(r.id, { qty: v })}
                                error={err(`qty-${r.id}`)}
                                pilihan={[{ nilai: stok.jumlah, label: `Semua ${stok.jumlah}` }]}
                              />
                              <RupiahInput
                                id={`titip-harga-${r.id}`}
                                label="Harga per bungkus"
                                size="md"
                                terbilang={false}
                                value={r.harga}
                                onChange={(v) => ubahBaris(r.id, { harga: v })}
                                error={err(`harga-${r.id}`)}
                                hint={
                                  hargaKatalog(stok, varianList) === null
                                    ? 'Belum ada harga di katalog.'
                                    : 'Dari katalog.'
                                }
                              />
                            </div>
                          )}

                          {(baris.length > 1 || subtotal > 0) && (
                            <div className="flex items-center justify-between gap-3">
                              {baris.length > 1 ? (
                                <button
                                  type="button"
                                  onClick={() => hapusBaris(r.id)}
                                  className="min-h-10 -ml-2 px-2 rounded-lg text-sm font-semibold text-gray-600 hover:bg-gray-50 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                                >
                                  Batalkan barang {index + 1}
                                </button>
                              ) : (
                                <span />
                              )}
                              {subtotal > 0 && (
                                <p className="text-sm text-gray-600 tabular-nums">
                                  Subtotal{' '}
                                  <span className="font-semibold text-gray-900">{formatRupiah(subtotal)}</span>
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {bisaTambahBaris && (
                    <Button type="button" variant="outline" className="w-full gap-2" onClick={tambahBaris}>
                      <Plus aria-hidden="true" className="w-4 h-4" />
                      Tambah barang lain
                    </Button>
                  )}

                  {totalBungkus > 0 && (
                    <Rincian kotak>
                      <BarisRincian label="Total dititip">{totalBungkus} bungkus</BarisRincian>
                      <BarisRincian label="Nilai barang">{formatRupiah(totalNilai)}</BarisRincian>
                    </Rincian>
                  )}
                </Card>

                {bayarDiAwal && (
                  <Card className="space-y-4">
                    <RupiahInput
                      id="titip-uang"
                      label="Uang diterima sekarang"
                      tone="masuk"
                      value={uangInput}
                      onChange={(v) => {
                        setUangInput(v);
                        setSetujuLebih(false);
                      }}
                      hint="Kosongkan bila toko belum membayar; seluruh nilai barang jadi tagihan."
                      presets={
                        totalNilai > 0
                          ? [{ value: totalNilai, label: `Lunas ${formatRupiah(totalNilai)}`, utama: true }]
                          : []
                      }
                    />

                    {kelebihan > 0 && (
                      <div className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-2">
                        <p>
                          Uang diterima {formatRupiah(kelebihan)} lebih besar dari nilai barang. Kelebihannya dicatat
                          sebagai saldo lebih dan mengurangi tagihan berikutnya.
                        </p>
                        <label className="flex items-start gap-2 font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={setujuLebih}
                            onChange={(e) => setSetujuLebih(e.target.checked)}
                            aria-invalid={err('lebih') ? true : undefined}
                            aria-describedby={err('lebih') ? 'titip-lebih-error' : undefined}
                            className="mt-0.5 w-4 h-4 shrink-0 accent-emerald-600"
                          />
                          Benar, toko membayar lebih {formatRupiah(kelebihan)}
                        </label>
                        {err('lebih') && (
                          <p id="titip-lebih-error" className="text-xs text-red-700 font-medium">
                            {err('lebih')}
                          </p>
                        )}
                      </div>
                    )}

                    {totalNilai > 0 && (
                      <div className="pt-2 border-t border-gray-100">
                        <Rincian>
                          <BarisRincian label={sisaLabel} nilaiClassName={sisaKelas}>
                            {sisaNilai}
                          </BarisRincian>
                        </Rincian>
                      </div>
                    )}
                  </Card>
                )}

                <Card className="space-y-4">
                  <Input
                    id="titip-tanggal"
                    label="Tanggal titip"
                    type="date"
                    max={todayWib}
                    value={tanggalWib}
                    onChange={(e) => setTanggalWib(e.target.value)}
                    error={err('tanggal')}
                  />
                  <Input
                    id="titip-catatan"
                    label="Catatan (opsional)"
                    placeholder="Contoh: ditaruh di toples dekat kasir"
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

type Tab = 'baru' | 'rekap';
const TAB: { id: Tab; label: string }[] = [
  { id: 'baru', label: 'Titip Baru' },
  { id: 'rekap', label: 'Rekap Titipan' },
];

/**
 * Halaman Titip Barang: tab "Titip Baru" (formulir) dan "Rekap Titipan" (tabel stok di toko dan
 * catatan titip). Tab dan filter toko rekap disimpan di URL (?tab=rekap&toko=…) agar bisa ditautkan.
 * Formulir tetap ter-mount saat berpindah tab, jadi isiannya tidak hilang.
 */
function TitipHalaman() {
  const searchParams = useSearchParams();
  // Tab dan filter toko disimpan di state agar berganti seketika (juga di HP lambat/offline);
  // URL hanya dicatat lewat history.replaceState supaya bisa ditautkan, tanpa navigasi Next.
  const [tab, setTab] = useState<Tab>(searchParams?.get('tab') === 'rekap' ? 'rekap' : 'baru');
  const [tokoRekap, setTokoRekap] = useState(searchParams?.get('toko') || '');
  const [versiRekap, setVersiRekap] = useState(0);
  // Rekap baru dimuat saat tabnya pertama kali dibuka, lalu tetap ter-mount.
  const [rekapPernahDibuka, setRekapPernahDibuka] = useState(tab === 'rekap');
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({ baru: null, rekap: null });

  const catatUrl = (ubah: Record<string, string | null>) => {
    const p = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(ubah)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    const qs = p.toString();
    window.history.replaceState(null, '', qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  };

  const pilihTab = (t: Tab, toko?: string) => {
    setTab(t);
    if (t === 'rekap') setRekapPernahDibuka(true);
    if (toko !== undefined) setTokoRekap(toko);
    catatUrl({ tab: t === 'rekap' ? 'rekap' : null, ...(toko !== undefined ? { toko: toko || null } : {}) });
  };

  const tombolPanah = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const lain: Tab = tab === 'baru' ? 'rekap' : 'baru';
    pilihTab(lain);
    tabRefs.current[lain]?.focus();
  };

  return (
    <div className={`mx-auto space-y-6 ${tab === 'rekap' ? 'max-w-4xl' : 'max-w-xl'}`}>
      <Kepala />

      <div role="tablist" aria-label="Titip Barang" className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-gray-100 sm:max-w-sm">
        {TAB.map((t) => {
          const aktif = tab === t.id;
          return (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[t.id] = el;
              }}
              type="button"
              role="tab"
              id={`titip-tab-${t.id}`}
              aria-selected={aktif}
              aria-controls={`titip-panel-${t.id}`}
              tabIndex={aktif ? 0 : -1}
              onClick={() => pilihTab(t.id)}
              onKeyDown={tombolPanah}
              className={`min-h-11 rounded-lg text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                aktif ? 'bg-white text-emerald-900 shadow-sm' : 'text-gray-700 hover:text-gray-900'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id="titip-panel-baru" aria-labelledby="titip-tab-baru" hidden={tab !== 'baru'}>
        <TitipForm
          onTersimpan={() => setVersiRekap((v) => v + 1)}
          onLihatRekap={(tokoId) => pilihTab('rekap', tokoId)}
        />
      </div>

      <div role="tabpanel" id="titip-panel-rekap" aria-labelledby="titip-tab-rekap" hidden={tab !== 'rekap'}>
        {rekapPernahDibuka && (
          <RekapTitipan
            toko={tokoRekap}
            onTokoChange={(id) => {
              setTokoRekap(id);
              catatUrl({ toko: id || null });
            }}
            versi={versiRekap}
            onTitipBaru={() => pilihTab('baru')}
          />
        )}
      </div>
    </div>
  );
}

export default function TitipPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-xl mx-auto space-y-6">
          <Kepala />
          <Memuat teks={PESAN_MEMUAT} />
        </div>
      }
    >
      <TitipHalaman />
    </Suspense>
  );
}
