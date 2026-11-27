'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  getMitraList,
  saveMitra,
  getSaldoTagihanList,
  getSaldoStokList,
} from '@/lib/services/storageService';
import { Mitra, SaldoTagihan, SaldoStok, PaymentModel } from '@/types';
import { formatRupiah } from '@/lib/utils/currency';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { KontenDimuat, pesanGagalMuat } from '@/components/ui/AlurTransaksi';
import { FITUR } from '@/lib/istilah';
import {
  Plus,
  Store,
  Phone,
  MapPin,
  ChevronRight,
  Edit,
} from 'lucide-react';

export default function MitraPage() {
  const [mitraList, setMitraList] = useState<Mitra[]>([]);
  const [tagihanList, setTagihanList] = useState<SaldoTagihan[]>([]);
  const [saldoStokList, setSaldoStokList] = useState<SaldoStok[]>([]);
  const [dimuat, setDimuat] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [simpanError, setSimpanError] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMitra, setEditingMitra] = useState<Mitra | null>(null);
  const [namaToko, setNamaToko] = useState('');
  const [kontak, setKontak] = useState('');
  const [alamat, setAlamat] = useState('');
  const [modelBayarBawaan, setModelBayarBawaan] = useState<PaymentModel>('sesuai_laku');
  const [catatan, setCatatan] = useState('');

  /** Ambil data dari server; state baru diubah setelah data (atau kegagalan) datang. */
  const ambilData = async (): Promise<() => void> => {
    try {
      const [m, t, s] = await Promise.all([
        getMitraList(),
        getSaldoTagihanList(),
        getSaldoStokList(),
      ]);
      return () => {
        setMitraList(m);
        setTagihanList(t);
        setSaldoStokList(s);
        setDimuat(true);
        setLoadError(null);
      };
    } catch (e) {
      console.error(e);
      return () => {
        setLoadError(pesanGagalMuat('Daftar toko mitra'));
      };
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
  }, []);

  const tutupModal = () => {
    setIsModalOpen(false);
    setSimpanError(null);
  };

  const handleSaveMitra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaToko.trim() || menyimpan) return;

    const id = editingMitra ? editingMitra.id : `MTR-${Date.now()}`;
    const newMitra: Mitra = {
      id,
      namaToko: namaToko.trim(),
      kontak: kontak.trim(),
      alamat: alamat.trim(),
      modelBayarBawaan,
      catatan: catatan.trim(),
      aktif: editingMitra ? editingMitra.aktif : true,
      createdAt: editingMitra ? editingMitra.createdAt : Date.now(),
      updatedAt: Date.now(),
    };

    setMenyimpan(true);
    setSimpanError(null);
    try {
      await saveMitra(newMitra);
    } catch (err) {
      console.error(err);
      setSimpanError(
        err instanceof Error && err.message
          ? `Belum tersimpan: ${err.message}`
          : 'Belum tersimpan karena koneksi bermasalah. Isian Anda masih utuh, coba simpan lagi.'
      );
      return;
    } finally {
      setMenyimpan(false);
    }
    setIsModalOpen(false);
    setEditingMitra(null);
    setNamaToko('');
    setKontak('');
    setAlamat('');
    setCatatan('');
    await loadData();
  };

  const getTagihanForToko = (tokoId: string) => {
    const t = tagihanList.find((tag) => tag.tokoId === tokoId);
    return t ? t.tagihanTerbuka : 0;
  };

  const getTotalStokDititip = (tokoId: string) => {
    return saldoStokList
      .filter((s) => s.lokasiId === tokoId)
      .reduce((acc, curr) => acc + curr.jumlah, 0);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">{FITUR.mitra.nama}</h1>
          <p className="text-xs sm:text-sm text-gray-500">
            Daftar toko konsinyasi, model pembayaran bawaan, dan piutang terbuka.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingMitra(null);
            setNamaToko('');
            setKontak('');
            setAlamat('');
            setModelBayarBawaan('sesuai_laku');
            setCatatan('');
            setIsModalOpen(true);
          }}
          disabled={!dimuat}
          className="flex items-center gap-2 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Toko Mitra</span>
        </Button>
      </div>

      {/* Grid Mitra */}
      {(!dimuat || loadError) && (
        <KontenDimuat dimuat={dimuat} error={loadError} teksMemuat="Memuat daftar toko mitra…" onCobaLagi={loadData}>
          {null}
        </KontenDimuat>
      )}
      {!dimuat ? null : mitraList.length === 0 ? (
        <Card className="text-center py-12">
          <Store className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-gray-800">Belum Ada Toko Mitra</h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1 mb-4">
            Daftarkan warung atau toko langganan tempat Anda menitipkan snack.
          </p>
          <Button
            size="sm"
            onClick={() => {
              setEditingMitra(null);
              setIsModalOpen(true);
            }}
          >
            Tambah Toko Pertama
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {mitraList.map((mitra) => {
            const piutang = getTagihanForToko(mitra.id);
            const stokDititip = getTotalStokDititip(mitra.id);

            return (
              <Card key={mitra.id} className="flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <h2 className="text-base font-bold text-gray-900 leading-tight">
                        {mitra.namaToko}
                      </h2>
                      <div className="flex items-center gap-2 mt-1">
                        <Badge
                          variant={mitra.modelBayarBawaan === 'bayar_di_awal' ? 'blue' : 'green'}
                          size="sm"
                        >
                          {mitra.modelBayarBawaan === 'bayar_di_awal'
                            ? 'Bayar di Awal'
                            : 'Sesuai Laku'}
                        </Badge>
                        {!mitra.aktif && <Badge variant="gray" size="sm">Non-aktif</Badge>}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setEditingMitra(mitra);
                        setNamaToko(mitra.namaToko);
                        setKontak(mitra.kontak);
                        setAlamat(mitra.alamat);
                        setModelBayarBawaan(mitra.modelBayarBawaan);
                        setCatatan(mitra.catatan);
                        setIsModalOpen(true);
                      }}
                      className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                      title="Ubah Mitra"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-1.5 text-xs text-gray-500 mt-3">
                    {mitra.kontak && (
                      <div className="flex items-center gap-2">
                        <Phone className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span>{mitra.kontak}</span>
                      </div>
                    )}
                    {mitra.alamat && (
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span className="truncate">{mitra.alamat}</span>
                      </div>
                    )}
                  </div>

                  {/* Summary Ringkas */}
                  <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-gray-100 text-xs">
                    <div className="bg-gray-50 p-2.5 rounded-xl">
                      <p className="text-[11px] text-gray-500">Stok Dititip</p>
                      <p className="font-bold text-gray-900 mt-0.5">{stokDititip} bungkus</p>
                    </div>
                    <div className={`p-2.5 rounded-xl ${piutang > 0 ? 'bg-amber-50 text-amber-900' : 'bg-gray-50'}`}>
                      <p className="text-[11px] text-gray-500">Tagihan Terbuka</p>
                      <p className={`font-bold mt-0.5 ${piutang > 0 ? 'text-amber-700' : 'text-gray-700'}`}>
                        {formatRupiah(piutang)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-gray-100">
                  <Link
                    href={`/mitra/${mitra.id}`}
                    className="flex items-center justify-between text-xs font-semibold text-emerald-700 hover:text-emerald-800 py-1"
                  >
                    <span>Lihat Detail & Riwayat Titipan</span>
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* MODAL TAMBAH/UBAH MITRA */}
      <Modal
        isOpen={isModalOpen}
        onClose={tutupModal}
        title={editingMitra ? 'Ubah Toko Mitra' : 'Tambah Toko Mitra Baru'}
      >
        <form onSubmit={handleSaveMitra} className="space-y-4">
          <Input
            label="Nama Toko / Warung"
            required
            placeholder="Contoh: Toko Barokah (Ibu Siti)"
            value={namaToko}
            onChange={(e) => setNamaToko(e.target.value)}
          />

          <Input
            label="Kontak / WhatsApp"
            placeholder="Contoh: 08123456789"
            value={kontak}
            onChange={(e) => setKontak(e.target.value)}
          />

          <Input
            label="Alamat Toko"
            placeholder="Contoh: Jl. Sudirman No. 12"
            value={alamat}
            onChange={(e) => setAlamat(e.target.value)}
          />

          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
              Model Pembayaran Bawaan
            </label>
            <select
              value={modelBayarBawaan}
              onChange={(e) => setModelBayarBawaan(e.target.value as PaymentModel)}
              className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-200"
            >
              <option value="sesuai_laku">
                Bayar Sesuai yang Laku (Konsinyasi Standar)
              </option>
              <option value="bayar_di_awal">
                Bayar di Awal (Tagihan langsung terbentuk)
              </option>
            </select>
            <p className="mt-1 text-[11px] text-gray-500">
              *Model ini adalah nilai bawaan saat form titip dibuka, tetap dapat diubah per penitipan sesuai kesepakatan toko.
            </p>
          </div>

          <Input
            label="Catatan Tambahan (Opsional)"
            placeholder="Contoh: Titip di etalase depan, buka jam 07.00"
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
          />

          {simpanError && (
            <p role="alert" className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl p-3">
              {simpanError}
            </p>
          )}

          <div className="pt-2 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={tutupModal} disabled={menyimpan}>
              Batal
            </Button>
            <Button type="submit" loading={menyimpan} loadingText="Menyimpan…">
              Simpan Mitra
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
