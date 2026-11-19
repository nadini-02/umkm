'use client';

import React, { useState, useEffect } from 'react';
import { getKejadianList, getMitraList } from '@/lib/services/storageService';
import { Kejadian, Mitra, EventType } from '@/types';
import { formatRupiah } from '@/lib/utils/currency';
import { formatDateIndo } from '@/lib/utils/date';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { History, Filter, Store, Calendar, ArrowDownLeft, ArrowUpRight } from 'lucide-react';

export default function RiwayatPage() {
  const [kejadianList, setKejadianList] = useState<Kejadian[]>([]);
  const [mitraList, setMitraList] = useState<Mitra[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [filterJenis, setFilterJenis] = useState<string>('all');
  const [filterToko, setFilterToko] = useState<string>('all');
  const [filterTanggal, setFilterTanggal] = useState<string>('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [k, m] = await Promise.all([getKejadianList(), getMitraList()]);
      setKejadianList(k);
      setMitraList(m);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredKejadian = kejadianList.filter((k) => {
    if (filterJenis !== 'all' && k.jenis !== filterJenis) return false;
    if (filterToko !== 'all' && k.tokoId !== filterToko) return false;
    if (filterTanggal && k.tanggalWib !== filterTanggal) return false;
    return true;
  });

  const getBadgeVariant = (jenis: EventType) => {
    switch (jenis) {
      case 'produksi':
        return 'blue';
      case 'titip':
        return 'green';
      case 'hitung_ulang':
        return 'yellow';
      case 'tarik_ganti':
        return 'gray';
      case 'pembayaran':
        return 'green';
      case 'pengeluaran':
        return 'red';
      case 'koreksi':
        return 'red';
      default:
        return 'gray';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Riwayat Catatan Kejadian</h1>
        <p className="text-xs sm:text-sm text-gray-500">
          Audit trail immutable: setiap perpindahan barang dan uang tersimpan permanen dan tidak dapat dihapus.
        </p>
      </div>

      {/* Filter Bar */}
      <Card className="p-3.5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-gray-600 uppercase tracking-wider">
          <Filter className="w-3.5 h-3.5" />
          <span>Filter Riwayat</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Jenis Kejadian */}
          <div>
            <label className="block text-[11px] font-semibold text-gray-500 mb-1">Jenis Transaksi</label>
            <select
              value={filterJenis}
              onChange={(e) => setFilterJenis(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-200"
            >
              <option value="all">Semua Transaksi</option>
              <option value="produksi">Produksi Batch</option>
              <option value="titip">Titip Barang ke Toko</option>
              <option value="hitung_ulang">Hitung Ulang (Sesuai Laku)</option>
              <option value="tarik_ganti">Tarik & Ganti (Bayar Awal)</option>
              <option value="pembayaran">Penerimaan Pembayaran</option>
              <option value="pengeluaran">Pengeluaran Biaya</option>
              <option value="koreksi">Koreksi Transaksi</option>
            </select>
          </div>

          {/* Toko Mitra */}
          <div>
            <label className="block text-[11px] font-semibold text-gray-500 mb-1">Toko Mitra</label>
            <select
              value={filterToko}
              onChange={(e) => setFilterToko(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-200"
            >
              <option value="all">Semua Toko</option>
              {mitraList.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.namaToko}
                </option>
              ))}
            </select>
          </div>

          {/* Tanggal */}
          <div>
            <label className="block text-[11px] font-semibold text-gray-500 mb-1">Tanggal (WIB)</label>
            <input
              type="date"
              value={filterTanggal}
              onChange={(e) => setFilterTanggal(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-200"
            />
          </div>
        </div>

        {(filterJenis !== 'all' || filterToko !== 'all' || filterTanggal) && (
          <div className="flex justify-end pt-1">
            <button
              onClick={() => {
                setFilterJenis('all');
                setFilterToko('all');
                setFilterTanggal('');
              }}
              className="text-xs text-emerald-700 font-semibold hover:underline"
            >
              Reset Filter
            </button>
          </div>
        )}
      </Card>

      {/* Daftar Kejadian */}
      {loading ? (
        <div className="text-center py-12 text-gray-400">Memuat riwayat transaksi...</div>
      ) : filteredKejadian.length === 0 ? (
        <Card className="text-center py-12">
          <History className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-gray-800">Tidak Ada Transaksi</h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1">
            Belum ada catatan kejadian yang sesuai dengan filter yang dipilih.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredKejadian.map((evt) => (
            <Card key={evt.id} className="space-y-3 hover:border-gray-200 transition-colors">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant={getBadgeVariant(evt.jenis)} size="md">
                    {evt.jenis.replace('_', ' ').toUpperCase()}
                  </Badge>
                  {evt.namaTokoSnapshot && (
                    <span className="text-xs font-bold text-gray-900 flex items-center gap-1">
                      <Store className="w-3.5 h-3.5 text-gray-400" />
                      {evt.namaTokoSnapshot}
                    </span>
                  )}
                  {evt.modelBayar && (
                    <span className="text-[10px] text-gray-400 bg-gray-100 px-2 py-0.5 rounded-md">
                      {evt.modelBayar === 'bayar_di_awal' ? 'Bayar Awal' : 'Sesuai Laku'}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs text-gray-500 self-end sm:self-auto">
                  <Calendar className="w-3.5 h-3.5 text-gray-400" />
                  <span>{formatDateIndo(evt.tanggalWib)}</span>
                </div>
              </div>

              {/* Rincian Baris Barang */}
              {evt.baris && evt.baris.length > 0 && (
                <div className="bg-gray-50 p-2.5 rounded-xl space-y-1.5 text-xs">
                  {evt.baris.map((b, idx) => (
                    <div key={idx} className="flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-gray-800">{b.namaItem}</span>
                        {b.batchId && (
                          <span className="font-mono text-[10px] text-gray-400 ml-1.5">
                            [{b.batchId}]
                          </span>
                        )}
                        {b.statusSisa && (
                          <span
                            className={`ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              b.statusSisa === 'dibuang'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {b.statusSisa === 'dibuang' ? 'Dibuang' : 'Kembali Gudang'}
                          </span>
                        )}
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-gray-900">{b.qty} bks</span>
                        {b.hargaSnapshot > 0 && (
                          <span className="text-gray-500 text-[11px] ml-1">
                            @ {formatRupiah(b.hargaSnapshot)}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Catatan & Nilai Finansial */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-gray-100 text-xs">
                <p className="text-gray-600 italic">{evt.catatan || 'Tanpa catatan'}</p>

                <div className="flex items-center gap-3 shrink-0 self-end sm:self-auto">
                  {evt.nilaiSeharusnya > 0 && (
                    <span className="text-gray-600">
                      Hak Tagih: <span className="font-bold">{formatRupiah(evt.nilaiSeharusnya)}</span>
                    </span>
                  )}
                  {evt.nominalUang > 0 && (
                    <span
                      className={`font-bold flex items-center gap-1 ${
                        evt.jenis === 'pengeluaran' ? 'text-red-600' : 'text-emerald-700'
                      }`}
                    >
                      {evt.jenis === 'pengeluaran' ? (
                        <>
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                          <span>-{formatRupiah(evt.nominalUang)}</span>
                        </>
                      ) : (
                        <>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          <span>+{formatRupiah(evt.nominalUang)}</span>
                        </>
                      )}
                    </span>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
