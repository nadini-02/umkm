# PRD: Aplikasi Pencatatan UMKM Snack (Versi 1)

| | |
|---|---|
| Versi | 1.0 |
| Tanggal | 19 November 2026 |
| Status | Draf, menunggu persetujuan owner |
| Target selesai | 3 hari sejak 19 November 2026 |
| Tech stack | Next.js, Firebase (Authentication + Firestore), Tailwind CSS |

Tanda **[Owner]** = keputusan yang diucapkan owner. Tanda **[Asumsi]** = usulan yang belum disetujui dan boleh diubah.

---

## 1. Ringkasan

Aplikasi web internal untuk UMKM snack (kue bawang, kacang tojin, dan sejenisnya) yang menitipkan produk di banyak toko mitra. Aplikasi mencatat produk, stok per batch produksi beserta kadaluarsanya, penitipan ke toko, pembayaran dari toko, serta pemasukan dan pengeluaran, lalu menyajikan laporan harian, bulanan, dan tahunan.

Nilai utama: **setiap rupiah dan setiap bungkus bisa ditelusuri**, sehingga owner tahu uangnya ada di mana dan berapa yang seharusnya diterima dibanding yang benar-benar diterima.

## 2. Latar belakang dan masalah

- **[Owner]** Saat ini semua dicatat di buku. Owner sering bingung ke mana uangnya hilang.
- **[Owner]** Pernah terjadi laporan berubah sendiri: harga bahan naik di tengah bulan, lalu harga 15 hari pertama ikut terubah ketika harga diperbarui.
- Pembayaran dari toko beragam dan sulit dilacak: ada yang dibayar sesuai barang laku, ada yang dibayar di awal lalu barang kadaluarsa diganti baru.
- Stok tersebar di banyak toko dengan tanggal kadaluarsa berbeda-beda.

## 3. Tujuan, bukan tujuan, anti-tujuan

### Tujuan
1. Menyediakan katalog produk dengan berbagai kemasan (kotak, plastik, dan lainnya).
2. Mencatat mitra (toko titipan) dan setiap penitipan barang.
3. Melacak stok per batch: tanggal kadaluarsa dan lokasi (gudang atau toko tertentu).
4. Mendukung dua model pembayaran mitra secara akurat.
5. Mencatat pemasukan dan pengeluaran.
6. Menyajikan laporan harian, bulanan, dan tahunan yang stabil (tidak berubah karena perubahan harga).

### Bukan tujuan (versi 1)
- Penjualan langsung ke pembeli, misalnya bazar. **[Owner]** Ditunda ke versi berikutnya.
- Banyak pengguna, peran, karyawan, atau portal mitra. **[Owner]** Saat ini hanya owner.
- Hitung harga pokok per produk (HPP). **[Asumsi]** Pengeluaran cukup nominal dan kategori.
- Cloud Functions atau server tambahan. **[Asumsi]**

### Anti-tujuan (dianggap gagal walau fitur jalan)
- Angka stok atau tagihan salah dan tidak bisa ditelusuri sebabnya.
- Laporan periode lalu berubah karena harga diubah.
- Barang yang ditarik (kadaluarsa/penggantian) tercatat sebagai pemasukan.

## 4. Pengguna dan konteks pemakaian

- **Pengguna tunggal: owner.** **[Owner]**
- **Di lapangan memakai HP**, saat mengantar atau menarik barang di toko. **[Owner]**
- **Di rumah memakai laptop**, untuk laporan, katalog, dan pengelolaan data. **[Owner]**
- Pemakaian HP dan laptop seimbang, jadi aplikasi harus **responsif** dan tidak mengorbankan salah satunya. **[Owner]**

## 5. Konsep inti dan aturan bisnis

### 5.1 Pendekatan penyimpanan data
**[Owner]** Memilih pendekatan gabungan: **catatan kejadian** menjadi sumber kebenaran, dan **saldo ringkas** (stok dan tagihan) diperbarui dalam satu transaksi atomik setiap kali ada pencatatan. Layar stok dan tagihan membaca saldo; laporan dan penelusuran membaca catatan kejadian.

### 5.2 Jenis kejadian
| Kejadian | Efek |
|---|---|
| Produksi | Batch baru masuk gudang (produk, kemasan, jumlah, tanggal produksi, tanggal kadaluarsa). |
| Titip | Stok pindah gudang ke toko. Menyimpan toko, batch, jumlah, harga satuan saat itu, model bayar. |
| Hitung ulang | Untuk model bayar sesuai laku: mencatat jumlah laku dan sisa; membentuk nilai yang seharusnya diterima. |
| Tarik dan ganti | Untuk model bayar di awal: barang lama ditarik, barang baru dikirim. Tidak ada pemasukan baru. |
| Pembayaran | Uang diterima dari toko; mengurangi tagihan terbuka. |
| Pengeluaran | Nominal, kategori, tanggal, catatan. |
| Koreksi | Membatalkan/memperbaiki kejadian lama lewat kejadian pembalik. |

### 5.3 Dua model pembayaran
- **Model pembayaran bergantung pada toko dan kesepakatan; toko yang biasa bayar di awal kadang bisa bayar di akhir.** **[Owner]** Maka model dipilih **per penitipan**, dengan nilai bawaan dari data toko. **[Asumsi]**
- **Bayar di awal:** saat titip, nilai yang seharusnya diterima langsung terbentuk (jumlah × harga). Owner mengisi uang yang diterima; selisih menjadi tagihan terbuka.
- **Bayar sesuai yang laku:** saat titip belum ada nilai. Nilai terbentuk saat hitung ulang (jumlah laku × harga). Barang tidak laku tidak pernah ditagih.
- Keduanya memakai satu konsep: **nilai seharusnya diterima − uang diterima = tagihan terbuka.**

### 5.4 Aturan pemasukan
**[Asumsi]** Pemasukan dihitung dari uang yang benar-benar diterima (pembayaran). Tagihan terbuka ditampilkan terpisah sebagai piutang.

### 5.5 Aturan harga
- Harga bawaan per varian kemasan disimpan di katalog.
- **Setiap kejadian titip menyalin harga satuan saat itu** ke dalam kejadiannya (harga snapshot). **[Owner]** Laporan memakai harga yang berlaku saat transaksi.
- Mengubah harga di katalog hanya berlaku untuk kejadian baru.
- **[Asumsi]** Harga di form titip dapat diubah sebelum disimpan, sehingga harga berbeda antar toko tidak butuh tabel tambahan.
- Pengeluaran dicatat dengan nominal sendiri, tidak terpengaruh perubahan harga.

### 5.6 Kadaluarsa
- **[Owner]** Kadaluarsa dicatat **per batch produksi**; owner tahu tanggal kadaluarsa tiap produksi.
- Barang sisa yang ditarik dipilih satu per satu: **kembali ke gudang** atau **dibuang** (misalnya kadaluarsa). **[Asumsi]**
- Barang yang dibuang dicatat jumlah dan nilainya (menurut harga saat itu) dan tampil di laporan.

### 5.7 Integritas data
- Tidak ada penghapusan kejadian; kesalahan dikoreksi lewat kejadian pembalik. **[Asumsi]**
- Kejadian yang akan membuat stok negatif ditolak dengan pesan yang jelas.
- Kejadian dan saldo ditulis dalam satu transaksi atomik.

## 6. Kebutuhan fungsional

Prioritas: **P0** wajib di versi 1, **P1** dikerjakan bila waktu cukup.

### 6.1 Autentikasi
| ID | Kebutuhan | Prioritas |
|---|---|---|
| FR-01 | Login dengan satu akun owner (email dan kata sandi) lewat Firebase Authentication. | P0 |
| FR-02 | Semua halaman dan data hanya dapat diakses setelah login; tidak ada pendaftaran umum. | P0 |
| FR-03 | Aturan keamanan Firestore hanya mengizinkan baca dan tulis oleh akun owner. | P0 |

### 6.2 Katalog
| ID | Kebutuhan | Prioritas |
|---|---|---|
| FR-10 | Tambah, ubah, dan nonaktifkan produk (nama, kategori). | P0 |
| FR-11 | Setiap produk punya satu atau lebih varian kemasan (jenis kemasan, isi, harga bawaan). | P0 |
| FR-12 | Mengubah harga bawaan tidak mengubah kejadian yang sudah tercatat. | P0 |
| FR-13 | Tampilan katalog menunjukkan produk, kemasan, harga, dan total stok. | P0 |
| FR-14 | Foto produk. | P1 |

### 6.3 Batch dan stok
| ID | Kebutuhan | Prioritas |
|---|---|---|
| FR-20 | Catat produksi: varian, jumlah, tanggal produksi, tanggal kadaluarsa. | P0 |
| FR-21 | Lihat stok per batch per lokasi (gudang atau tiap toko). | P0 |
| FR-22 | Tandai stok yang hampir kadaluarsa dan yang sudah kadaluarsa beserta lokasinya. | P0 |
| FR-23 | Tolak pencatatan yang membuat stok negatif. | P0 |

### 6.4 Mitra
| ID | Kebutuhan | Prioritas |
|---|---|---|
| FR-30 | Tambah, ubah, dan nonaktifkan mitra (nama toko, kontak, alamat, catatan). | P0 |
| FR-31 | Simpan model bayar bawaan per mitra. | P0 |
| FR-32 | Halaman detail mitra: stok yang sedang dititip, tagihan terbuka, dan riwayat kejadian. | P0 |

### 6.5 Penitipan dan pembayaran
| ID | Kebutuhan | Prioritas |
|---|---|---|
| FR-40 | Catat penitipan: pilih toko, batch, jumlah, harga satuan (bawaan dari katalog, bisa diubah), dan model bayar (bawaan dari toko, bisa diubah). | P0 |
| FR-41 | Harga satuan disalin ke kejadian titip (snapshot). | P0 |
| FR-42 | Model bayar di awal: saat titip, nilai seharusnya diterima terbentuk dan owner mengisi uang diterima; selisih menjadi tagihan terbuka. | P0 |
| FR-43 | Hitung ulang (model bayar sesuai laku): catat jumlah laku dan sisa; sisa dipilih kembali ke gudang atau dibuang; nilai seharusnya diterima terbentuk dari jumlah laku. | P0 |
| FR-44 | Tarik dan ganti (model bayar di awal): catat barang lama yang ditarik (kembali atau dibuang) dan barang baru yang dikirim, tanpa pemasukan baru. | P0 |
| FR-45 | Catat pembayaran dari toko; mengurangi tagihan terbuka toko tersebut. | P0 |
| FR-46 | Tampilkan tagihan terbuka per toko dan total. | P0 |

### 6.6 Keuangan
| ID | Kebutuhan | Prioritas |
|---|---|---|
| FR-50 | Catat pengeluaran: nominal, kategori (bahan baku, kemasan, ongkos kirim, dan lainnya), tanggal, catatan. | P0 |
| FR-51 | Pemasukan terbentuk otomatis dari pembayaran yang diterima. | P0 |
| FR-52 | Kategori pengeluaran dapat ditambah. | P1 |

### 6.7 Laporan
| ID | Kebutuhan | Prioritas |
|---|---|---|
| FR-60 | Satu halaman laporan dengan pilihan rentang harian, bulanan, dan tahunan. | P0 |
| FR-61 | Laporan menampilkan pemasukan, pengeluaran per kategori, dan selisihnya. | P0 |
| FR-62 | Laporan menampilkan nilai seharusnya diterima dibanding uang diterima, dan tagihan terbuka per toko. | P0 |
| FR-63 | Laporan menampilkan barang terbuang (jumlah dan nilai) dan stok yang hampir atau sudah kadaluarsa. | P0 |
| FR-64 | Laporan dihitung dari kejadian dalam rentang tanggal dan memakai harga snapshot, bukan harga katalog. | P0 |
| FR-65 | Tanggal laporan memakai zona waktu WIB (Asia/Jakarta). | P0 |

### 6.8 Koreksi dan riwayat
| ID | Kebutuhan | Prioritas |
|---|---|---|
| FR-70 | Riwayat semua kejadian dengan filter tanggal, jenis, dan toko. | P0 |
| FR-71 | Koreksi kejadian lewat kejadian pembalik yang menunjuk ke kejadian asal; saldo ikut diperbarui. | P1 |

## 7. Model data (Firestore)

Semua uang disimpan sebagai bilangan bulat rupiah. Setiap kejadian menyimpan kunci hari, bulan, dan tahun dalam WIB. **[Asumsi]**

| Koleksi | Isi utama |
|---|---|
| produk | nama, kategori, aktif |
| varian kemasan (per produk) | jenis kemasan, isi, harga bawaan |
| batch | varian, tanggal produksi, tanggal kadaluarsa, jumlah awal |
| mitra | nama toko, kontak, alamat, model bayar bawaan, catatan, aktif |
| kejadian | jenis, tanggal, toko, baris (batch, jumlah, harga snapshot), nominal uang, penunjuk koreksi, catatan |
| saldo stok | jumlah per batch per lokasi |
| saldo tagihan | nilai seharusnya, uang diterima, tagihan terbuka per toko |

## 8. Layar

Satu aplikasi responsif. Halaman lapangan dirancang untuk HP dulu (tombol besar, sedikit ketikan). Halaman rumah dirancang untuk layar lebar.

| Layar | Dipakai di | Isi |
|---|---|---|
| Login | Keduanya | Email dan kata sandi |
| Beranda | Keduanya | Tagihan terbuka, stok hampir kadaluarsa |
| Katalog | Laptop | Produk, kemasan, harga |
| Batch produksi | Laptop | Daftar batch, catat produksi |
| Mitra | Keduanya | Daftar dan detail mitra |
| Titip | HP | Form penitipan |
| Hitung ulang | HP | Catat laku dan sisa |
| Tarik dan ganti | HP | Catat penarikan dan penggantian |
| Pembayaran | HP | Catat uang diterima |
| Pengeluaran | Keduanya | Catat dan daftar pengeluaran |
| Laporan | Laptop | Harian, bulanan, tahunan |
| Riwayat kejadian | Laptop | Semua kejadian dengan filter |

## 9. Kebutuhan non-fungsional

- **Responsif:** nyaman di layar HP (sekitar 360 px) sampai laptop.
- **Kecepatan:** layar stok dan tagihan membaca saldo, bukan menghitung ulang dari semua kejadian.
- **Konsistensi:** kejadian dan saldo selalu ditulis atomik.
- **Keamanan:** hanya akun owner; aturan keamanan Firestore diuji.
- **Biaya:** tanpa server tambahan agar tetap ringan untuk UMKM.
- **Bahasa:** antarmuka berbahasa Indonesia; mata uang Rupiah tanpa desimal.

## 10. Kriteria penerimaan utama

1. Mengubah harga katalog hari ini tidak mengubah total laporan periode sebelumnya.
2. Titip 20 bungkus ke toko dengan model "sesuai laku", hitung ulang 14 laku dan 6 sisa: tagihan terbuka = 14 × harga saat titip; 6 sisa tidak ditagih.
3. Titip dengan model "bayar di awal" lalu tarik dan ganti: tidak ada pemasukan baru, stok gudang berkurang untuk barang pengganti.
4. Barang yang dibuang karena kadaluarsa muncul di laporan sebagai barang terbuang, bukan sebagai pemasukan.
5. Pencatatan yang membuat stok negatif ditolak.
6. Saldo stok dan tagihan selalu sama dengan hasil hitung dari seluruh kejadian.
7. Semua halaman bisa dipakai di HP dan di laptop tanpa elemen terpotong.
8. Pengguna yang belum login tidak bisa membaca atau menulis data.

## 11. Rencana 3 hari (saran urutan)

| Hari | Fokus |
|---|---|
| 1 | Setup proyek (Next.js, Tailwind, Firebase), login dan aturan keamanan, katalog dan varian kemasan, mitra, batch produksi. |
| 2 | Titip, hitung ulang, tarik dan ganti, pembayaran, tagihan terbuka, pengeluaran, saldo atomik. |
| 3 | Laporan harian/bulanan/tahunan, beranda, riwayat kejadian, pengujian alur utama, poles tampilan HP dan laptop. |

Bila waktu mepet, tunda dulu: FR-14, FR-52, FR-71.

## 12. Risiko

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Waktu 3 hari sangat ketat | Fitur tidak selesai | Kerjakan P0 berurutan; tunda P1 |
| Saldo dan kejadian tidak sinkron | Angka salah (anti-tujuan) | Satu transaksi atomik; uji dengan kriteria penerimaan 6 |
| Query laporan butuh indeks Firestore | Laporan gagal dimuat | Siapkan indeks sejak awal |
| Zona waktu salah | Transaksi malam hari masuk hari yang salah | Simpan kunci tanggal WIB di tiap kejadian |
| Owner salah input | Data keliru | Koreksi lewat kejadian pembalik (P1); validasi form |

## 13. Di luar versi 1 (berikutnya)

- Penjualan langsung ke pembeli (bazar).
- Banyak pengguna dan peran.
- Hitung HPP per produk.
- Portal atau tampilan tagihan untuk mitra.
- Foto produk dan ekspor laporan.

## 14. Asumsi yang perlu dikonfirmasi owner

1. Model bayar dipilih per penitipan, dengan bawaan dari toko.
2. Pemasukan dihitung dari uang yang benar-benar diterima.
3. Tidak ada penghapusan data; kesalahan dikoreksi lewat pembalik.
4. Sisa barang dipilih kembali ke gudang atau dibuang saat penarikan.
5. Harga di form titip boleh diubah per penitipan.
6. Tanpa Cloud Functions; satu akun owner.
