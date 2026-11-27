'use client';

import React, { useState, useEffect } from 'react';
import {
  getProdukList,
  saveProduk,
  getVarianList,
  saveVarian,
  getSaldoStokList,
} from '@/lib/services/storageService';
import { Produk, VarianKemasan, SaldoStok } from '@/types';
import { formatRupiah, parseRupiah } from '@/lib/utils/currency';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { KontenDimuat, pesanGagalMuat } from '@/components/ui/AlurTransaksi';
import { FITUR } from '@/lib/istilah';
import {
  Plus,
  Package,
  Edit,
  Info,
} from 'lucide-react';

export default function KatalogPage() {
  const [produkList, setProdukList] = useState<Produk[]>([]);
  const [varianList, setVarianList] = useState<VarianKemasan[]>([]);
  const [saldoStok, setSaldoStok] = useState<SaldoStok[]>([]);
  const [dimuat, setDimuat] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [simpanError, setSimpanError] = useState<string | null>(null);

  // Modal Produk State
  const [isProdukModalOpen, setIsProdukModalOpen] = useState(false);
  const [editingProduk, setEditingProduk] = useState<Produk | null>(null);
  const [namaProduk, setNamaProduk] = useState('');
  const [kategoriProduk, setKategoriProduk] = useState('Snack Gurih');

  // Modal Varian State
  const [isVarianModalOpen, setIsVarianModalOpen] = useState(false);
  const [selectedProdukForVarian, setSelectedProdukForVarian] = useState<Produk | null>(null);
  const [editingVarian, setEditingVarian] = useState<VarianKemasan | null>(null);
  const [jenisKemasan, setJenisKemasan] = useState('Plastik');
  const [isiKemasan, setIsiKemasan] = useState('250 gram');
  const [hargaBawaan, setHargaBawaan] = useState('15000');

  /** Ambil data dari server; state baru diubah setelah data (atau kegagalan) datang. */
  const ambilData = async (): Promise<() => void> => {
    try {
      const [p, v, s] = await Promise.all([
        getProdukList(),
        getVarianList(),
        getSaldoStokList('gudang'),
      ]);
      return () => {
        setProdukList(p);
        setVarianList(v);
        setSaldoStok(s);
        setDimuat(true);
        setLoadError(null);
      };
    } catch (e) {
      console.error(e);
      return () => {
        setLoadError(pesanGagalMuat('Katalog produk'));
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

  const pesanGagalSimpan = (e: unknown) =>
    e instanceof Error && e.message
      ? `Belum tersimpan: ${e.message}`
      : 'Belum tersimpan karena koneksi bermasalah. Isian Anda masih utuh, coba simpan lagi.';

  const tutupProduk = () => {
    setIsProdukModalOpen(false);
    setSimpanError(null);
  };

  const tutupVarian = () => {
    setIsVarianModalOpen(false);
    setSimpanError(null);
  };

  // Handler Simpan Produk
  const handleSaveProduk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaProduk.trim() || menyimpan) return;

    const id = editingProduk ? editingProduk.id : `PRD-${Date.now()}`;
    const newProduk: Produk = {
      id,
      nama: namaProduk.trim(),
      kategori: kategoriProduk.trim(),
      aktif: editingProduk ? editingProduk.aktif : true,
      createdAt: editingProduk ? editingProduk.createdAt : Date.now(),
      updatedAt: Date.now(),
    };

    setMenyimpan(true);
    setSimpanError(null);
    try {
      await saveProduk(newProduk);
    } catch (err) {
      console.error(err);
      setSimpanError(pesanGagalSimpan(err));
      return;
    } finally {
      setMenyimpan(false);
    }
    setIsProdukModalOpen(false);
    setEditingProduk(null);
    setNamaProduk('');
    await loadData();
  };

  // Handler Simpan Varian
  const handleSaveVarian = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProdukForVarian || menyimpan) return;

    const id = editingVarian ? editingVarian.id : `VAR-${Date.now()}`;
    const newVarian: VarianKemasan = {
      id,
      produkId: selectedProdukForVarian.id,
      jenisKemasan: jenisKemasan.trim(),
      isi: isiKemasan.trim(),
      hargaBawaan: parseRupiah(hargaBawaan),
      aktif: editingVarian ? editingVarian.aktif : true,
      createdAt: editingVarian ? editingVarian.createdAt : Date.now(),
      updatedAt: Date.now(),
    };

    setMenyimpan(true);
    setSimpanError(null);
    try {
      await saveVarian(newVarian);
    } catch (err) {
      console.error(err);
      setSimpanError(pesanGagalSimpan(err));
      return;
    } finally {
      setMenyimpan(false);
    }
    setIsVarianModalOpen(false);
    setEditingVarian(null);
    setSelectedProdukForVarian(null);
    setJenisKemasan('Plastik');
    setIsiKemasan('250 gram');
    setHargaBawaan('15000');
    await loadData();
  };

  // Hitung total stok gudang per varian
  const getStokGudangForVarian = (varianId: string) => {
    return saldoStok
      .filter((s) => s.varianId === varianId)
      .reduce((acc, curr) => acc + curr.jumlah, 0);
  };

  return (
    <div className="space-y-6">
      {/* Header Halaman */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">{FITUR.katalog.nama}</h1>
          <p className="text-xs sm:text-sm text-gray-500">
            Kelola daftar snack, varian kemasan, dan harga standar titip.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingProduk(null);
            setNamaProduk('');
            setKategoriProduk('Snack Gurih');
            setIsProdukModalOpen(true);
          }}
          disabled={!dimuat}
          className="flex items-center gap-2 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Produk</span>
        </Button>
      </div>

      {/* Info Banner Aturan Harga Snapshot */}
      <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-start gap-3 text-xs text-emerald-900">
        <Info className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">Keamanan Data Harga:</span> Mengubah harga bawaan di katalog hanya berlaku untuk transaksi titip baru. Semua laporan dan catatan kejadian sebelumnya aman karena menggunakan harga snapshot saat transaksi terjadi.
        </div>
      </div>

      {/* Daftar Produk */}
      {(!dimuat || loadError) && (
        <KontenDimuat dimuat={dimuat} error={loadError} teksMemuat="Memuat katalog produk…" onCobaLagi={loadData}>
          {null}
        </KontenDimuat>
      )}
      {!dimuat ? null : produkList.length === 0 ? (
        <Card className="text-center py-12">
          <Package className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-gray-800">Belum Ada Produk</h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1 mb-4">
            Mulai tambahkan produk snack Anda (seperti Kue Bawang, Kacang Tojin, atau Keripik).
          </p>
          <Button
            size="sm"
            onClick={() => {
              setEditingProduk(null);
              setIsProdukModalOpen(true);
            }}
          >
            Tambah Produk Pertama
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {produkList.map((produk) => {
            const varians = varianList.filter((v) => v.produkId === produk.id);

            return (
              <Card key={produk.id} className="flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold text-gray-900">{produk.nama}</h2>
                        <Badge variant={produk.aktif ? 'green' : 'gray'} size="sm">
                          {produk.aktif ? 'Aktif' : 'Non-aktif'}
                        </Badge>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">{produk.kategori}</p>
                    </div>
                    <button
                      onClick={() => {
                        setEditingProduk(produk);
                        setNamaProduk(produk.nama);
                        setKategoriProduk(produk.kategori);
                        setIsProdukModalOpen(true);
                      }}
                      className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                      title="Ubah Produk"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Daftar Varian Kemasan */}
                  <div className="space-y-2 mt-4 pt-3 border-t border-gray-100">
                    <div className="flex items-center justify-between text-xs font-semibold text-gray-500">
                      <span>Varian Kemasan</span>
                      <span>Stok Gudang</span>
                    </div>

                    {varians.length === 0 ? (
                      <p className="text-xs text-gray-400 italic py-2">Belum ada varian kemasan.</p>
                    ) : (
                      varians.map((varian) => {
                        const stok = getStokGudangForVarian(varian.id);
                        return (
                          <div
                            key={varian.id}
                            className="flex items-center justify-between p-2.5 bg-gray-50 rounded-xl text-xs hover:bg-gray-100/70 transition-colors"
                          >
                            <div>
                              <span className="font-semibold text-gray-800">
                                {varian.jenisKemasan} ({varian.isi})
                              </span>
                              <div className="text-emerald-700 font-bold mt-0.5">
                                {formatRupiah(varian.hargaBawaan)}
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-mono font-bold bg-white px-2 py-1 rounded-md border border-gray-200">
                                {stok} bks
                              </span>
                              <button
                                onClick={() => {
                                  setSelectedProdukForVarian(produk);
                                  setEditingVarian(varian);
                                  setJenisKemasan(varian.jenisKemasan);
                                  setIsiKemasan(varian.isi);
                                  setHargaBawaan(String(varian.hargaBawaan));
                                  setIsVarianModalOpen(true);
                                }}
                                className="text-gray-400 hover:text-gray-600"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-gray-100">
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full text-xs flex items-center justify-center gap-1.5"
                    onClick={() => {
                      setSelectedProdukForVarian(produk);
                      setEditingVarian(null);
                      setJenisKemasan('Plastik');
                      setIsiKemasan('250 gram');
                      setHargaBawaan('15000');
                      setIsVarianModalOpen(true);
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Varian Kemasan</span>
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* MODAL TAMBAH/UBAH PRODUK */}
      <Modal
        isOpen={isProdukModalOpen}
        onClose={tutupProduk}
        title={editingProduk ? 'Ubah Produk' : 'Tambah Produk Baru'}
      >
        <form onSubmit={handleSaveProduk} className="space-y-4">
          <Input
            label="Nama Produk"
            required
            placeholder="Contoh: Kue Bawang Renyah"
            value={namaProduk}
            onChange={(e) => setNamaProduk(e.target.value)}
          />

          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
              Kategori
            </label>
            <select
              value={kategoriProduk}
              onChange={(e) => setKategoriProduk(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-200"
            >
              <option value="Snack Gurih">Snack Gurih (Kue Bawang, Kacang, Keripik)</option>
              <option value="Snack Manis">Snack Manis</option>
              <option value="Kue Kering">Kue Kering / Toples</option>
              <option value="Lain-lain">Lain-lain</option>
            </select>
          </div>

          {simpanError && (
            <p role="alert" className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl p-3">
              {simpanError}
            </p>
          )}

          <div className="pt-2 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => tutupProduk()}
              disabled={menyimpan}
            >
              Batal
            </Button>
            <Button type="submit" loading={menyimpan} loadingText="Menyimpan…">Simpan Produk</Button>
          </div>
        </form>
      </Modal>

      {/* MODAL TAMBAH/UBAH VARIAN KEMASAN */}
      <Modal
        isOpen={isVarianModalOpen}
        onClose={tutupVarian}
        title={
          editingVarian
            ? `Ubah Varian Kemasan - ${selectedProdukForVarian?.nama}`
            : `Tambah Varian Kemasan - ${selectedProdukForVarian?.nama}`
        }
      >
        <form onSubmit={handleSaveVarian} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
              Jenis Kemasan
            </label>
            <select
              value={jenisKemasan}
              onChange={(e) => setJenisKemasan(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-200"
            >
              <option value="Plastik">Plastik Standar</option>
              <option value="Standing Pouch">Standing Pouch</option>
              <option value="Kotak / Box">Kotak / Box</option>
              <option value="Toples">Toples</option>
            </select>
          </div>

          <Input
            label="Isi Kemasan"
            required
            placeholder="Contoh: 250 gram atau 500 gram"
            value={isiKemasan}
            onChange={(e) => setIsiKemasan(e.target.value)}
          />

          <Input
            label="Harga Bawaan (Rupiah)"
            type="number"
            required
            placeholder="Contoh: 15000"
            value={hargaBawaan}
            onChange={(e) => setHargaBawaan(e.target.value)}
            helper="Harga standar saat pertama kali titip ke toko (bisa disesuaikan di form titip)"
          />

          {simpanError && (
            <p role="alert" className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl p-3">
              {simpanError}
            </p>
          )}

          <div className="pt-2 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => tutupVarian()}
              disabled={menyimpan}
            >
              Batal
            </Button>
            <Button type="submit" loading={menyimpan} loadingText="Menyimpan…">Simpan Varian</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
