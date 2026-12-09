# Skenario Demo Aplikasi: Warisan Mandeh

**Durasi:** 10 menit penuh, atau 8 menit bila bagian bertanda ✂️ dilewati
**Penyaji:** **Penyaji A** mengoperasikan laptop, **Penyaji B** menarasikan. Kalau tampil sendiri, operasikan sambil bicara.
**Posisi dalam presentasi:** dimulai setelah slide 8 (Bukti kualitas); selesai demo, kembali ke slide 9 (Kesimpulan).
**Cerita demo:** satu hari kerja owner, dari produksi sampai laporan, dengan satu pembuktian utama: **harga katalog naik, laporan yang sudah tercatat tidak ikut berubah.**

---

## 1. Persiapan (H-1 atau minimal 1 jam sebelum tampil)

### 1.1 Jalankan aplikasi

```powershell
npm run dev
```

Buka `http://localhost:3000`. Bila Firebase belum dikonfigurasi (tanpa API key di `.env.local`), aplikasi berjalan dalam **Mode Demo / Uji Coba**: halaman login menampilkan email dan kata sandi demo, dan semua data tersimpan di browser (LocalStorage). Mode ini juga jadi cadangan bila internet ruang presentasi tidak stabil.

### 1.2 Data yang disiapkan sebelum demo

Catat data berikut **dengan tanggal kemarin** (kolom tanggal di form boleh diisi tanggal lampau). Tujuannya supaya angka laporan **Harian** saat demo hanya berisi transaksi yang dibuat di depan penonton.

| No | Menu | Isi | Hasil yang diharapkan |
|---|---|---|---|
| 1 | **Katalog Produk** | Produk `Kue Bawang Renyah`, varian `Plastik` isi `250 gram`, harga bawaan `Rp 15.000` | Produk tampil di katalog |
| 2 | **Batch Produksi** | Batch lama: 10 bungkus, kadaluarsa **3 hari lagi** | Batch muncul dengan tanda hampir kadaluarsa |
| 3 | **Toko Mitra** | `Warung Bu Siti`, cara bayar bawaan **Sesuai Laku** | Toko tampil di daftar |
| 4 | **Toko Mitra** | `Toko Barokah`, cara bayar bawaan **Bayar di Awal** | Toko tampil di daftar |
| 5 | **Titip Barang** | Ke `Toko Barokah`: 10 bungkus dari batch lama, uang diterima `Rp 150.000` | Tagihan Toko Barokah = Rp 0 |

### 1.3 Cek terakhir

| Cek | Cara |
|---|---|
| Beranda menampilkan peringatan kadaluarsa | Batch lama (kadaluarsa ≤ 14 hari) tampil di kartu peringatan |
| Browser | Zoom 110–125% agar terbaca dari belakang ruangan; tutup tab lain dan notifikasi |
| Tab kedua (opsional) | DevTools → mode perangkat 360 px, untuk menunjukkan tampilan HP |
| Cadangan | Rekam video demo sekali di H-1, simpan di desktop |

### 1.4 Angka yang akan muncul selama demo

Hafalkan angka ini supaya penyaji bisa langsung menunjuk dan menyebutkannya.

| Kejadian | Angka |
|---|---|
| Produksi baru | 50 bungkus masuk gudang |
| Titip ke Warung Bu Siti (sesuai laku) | 20 bungkus, tagihan **Rp 0** dulu |
| Tarik & ganti di Toko Barokah | 5 bungkus dibuang (**Rp 75.000** barang terbuang), 5 pengganti dikirim, tagihan tetap **Rp 0** |
| Hitung ulang Warung Bu Siti | Laku 14, ditarik 6 ke gudang → tagihan **Rp 210.000** |
| Terima bayar | **Rp 150.000** → sisa tagihan **Rp 60.000** |
| Pengeluaran | Bensin **Rp 25.000** |
| Laporan harian | Kas masuk Rp 150.000 − pengeluaran Rp 25.000 = arus kas bersih **Rp 125.000** |
| Laporan harian, Warung Bu Siti | Hak tagih **Rp 210.000**, sisa tagihan **Rp 60.000** |
| Setelah harga katalog naik ke Rp 18.000 | Hak tagih tetap **Rp 210.000** (bukan Rp 252.000) |
| Stok gudang batch baru di akhir | 50 − 20 − 5 + 6 = **31 bungkus** |

---

## 2. Alur demo menit demi menit

### Babak 1 · Masuk dan melihat kondisi usaha (0:00 – 1:15)

**1. Login (0:00 – 0:30)**
- **Aksi:** Buka `/login`. ✂️ *Opsional:* ketik kata sandi yang salah dulu, tunjukkan pesan "Email atau kata sandi salah". Lalu isi dengan benar dan klik **Masuk Sekarang**.
- **Ucapan B:** "Hanya akun owner yang bisa masuk. Sesinya berakhir saat browser ditutup atau setelah 10 jam, jadi aman kalau HP tertinggal di toko."

**2. Beranda (0:30 – 1:15)**
- **Aksi:** Tunjuk dari atas ke bawah: sapaan, **Tagihan Terbuka Mitra**, stok **Gudang Pusat** dibanding **Dititip di Toko**, lalu kartu peringatan batch hampir kadaluarsa.
- **Ucapan B:** "Begitu buka aplikasi, owner langsung tahu tiga hal: berapa uang yang belum ditagih, barangnya ada di mana, dan barang mana yang sebentar lagi kadaluarsa. Ini batch yang tiga hari lagi kadaluarsa, dan barangnya ada di Toko Barokah. Nanti kita urus."

---

### Babak 2 · Produksi dan titip barang (1:15 – 3:45)

**3. Batch produksi (1:15 – 2:00)**
- **Aksi:** Buka **Batch Produksi** → **Catat Produksi Baru**. Pilih `Kue Bawang Renyah – Plastik 250 gram`, jumlah `50`, tanggal produksi hari ini, kadaluarsa sebulan lagi → simpan.
- **Ucapan B:** "Setiap kali produksi, owner mencatat jumlah dan tanggal kadaluarsanya. Kadaluarsa dicatat per batch, karena tiap produksi berbeda tanggalnya. Lihat: 50 bungkus masuk gudang."

**4. Toko mitra ✂️ (2:00 – 2:20)**
- **Aksi:** Buka **Toko Mitra**, tunjukkan dua toko dan label cara bayarnya.
- **Ucapan B:** "Setiap toko punya cara bayar bawaan. Warung Bu Siti membayar sesuai yang laku, Toko Barokah membayar di awal."

**5. Titip barang, sesuai laku (2:20 – 3:45)**
- **Aksi:**
  1. Buka **Titip Barang**.
  2. **Toko tujuan:** `Warung Bu Siti`. Tunjukkan cara bayar otomatis terisi **Sesuai laku**.
  3. **Barang yang dititip:** batch yang baru diproduksi, **Jumlah** `20`. Tunjukkan **Harga per bungkus** terisi `Rp 15.000` "Dari katalog."
  4. Klik **Periksa sebelum simpan**, tunjukkan ringkasan dengan keterangan "Ditagih saat Hitung Ulang", lalu klik **Simpan**.
- **Ucapan B:** "Form ini dirancang untuk dipakai di HP sambil berdiri di depan toko. Tidak ada yang tersimpan sebelum owner memeriksa ringkasannya. Perhatikan: harga Rp 15.000 ini **disalin** ke catatan titip. Karena toko ini membayar sesuai laku, tagihannya belum ada. Tagihan baru terbentuk saat kita hitung barang yang laku."

---

### Babak 3 · Di lapangan: tarik, hitung, terima uang (3:45 – 6:30)

**6. Tarik & ganti barang hampir kadaluarsa (3:45 – 4:50)**
- **Aksi:**
  1. Buka **Tarik & Ganti**. **Toko:** `Toko Barokah`.
  2. **Batch lama di toko:** batch yang hampir kadaluarsa, **Jumlah ditarik** `5`, **Dibawa ke** → **Dibuang** (Kadaluarsa atau rusak).
  3. **Kirim pengganti:** batch baru, **Jumlah pengganti** `5`.
  4. Tunjukkan **Tagihan toko** "Gratis untuk toko" → **Periksa sebelum simpan** → **Simpan**.
- **Ucapan B:** "Toko Barokah sudah membayar di awal. Jadi kalau barangnya hampir kadaluarsa, kita tukar baru, dan itu **bukan** pemasukan baru dan **bukan** tagihan baru. Lima bungkus yang dibuang tetap dicatat nilainya, Rp 75.000, supaya owner tahu berapa kerugian dari barang terbuang."

**7. Hitung ulang, sesuai laku (4:50 – 5:50)**
- **Aksi:**
  1. Buka **Hitung Ulang**. **Toko:** `Warung Bu Siti`, pilih batch yang tadi dititip.
  2. Tunjukkan **Di toko sebelum dihitung**: 20.
  3. **Laku sejak hitung terakhir:** `14`. **Ditarik dari toko hari ini:** `6`, **Dibawa ke** → **Gudang** (Masih layak dijual).
  4. Tunjukkan **Tetap di toko** = 0 dan **Tagihan baru** = `Rp 210.000` → **Periksa sebelum simpan** → **Simpan**.
- **Ucapan B:** "Ini kasus yang ada di dokumen kebutuhan: titip 20, laku 14, sisa 6. Yang ditagih hanya 14 kali Rp 15.000, yaitu Rp 210.000. Enam bungkus yang tidak laku kembali ke gudang dan tidak pernah ditagih."

**8. Terima bayar (5:50 – 6:30)**
- **Aksi:**
  1. Buka **Terima Bayar**. **Toko yang membayar:** `Warung Bu Siti`. Tunjukkan **Tagihan toko ini sekarang** = Rp 210.000.
  2. **Uang diterima:** ketik `150000`. Tunjukkan titik ribuan otomatis dan teks terbilang di bawahnya.
  3. Tunjukkan **Sisa tagihan setelah bayar** = Rp 60.000 → **Periksa sebelum simpan** → **Simpan**.
- **Ucapan B:** "Bu Siti baru bayar Rp 150.000. Terbilangnya muncul langsung, jadi salah ketik satu nol langsung ketahuan. Sisa Rp 60.000 tetap tercatat sebagai tagihan terbuka."

---

### Babak 4 · Di rumah: pengeluaran, laporan, dan pembuktian (6:30 – 9:00)

**9. Pengeluaran ✂️ (6:30 – 6:55)**
- **Aksi:** Buka **Pengeluaran** → **Catat Pengeluaran**. Kategori **Transportasi & Bensin**, jumlah `25000`, catatan "Bensin antar barang" → simpan.
- **Ucapan B:** "Pengeluaran dicatat nominalnya sendiri, jadi laporan bisa menghitung arus kas bersih."

**10. Laporan harian (6:55 – 7:40)**
- **Aksi:** Buka **Laporan**, pilih tab **Harian** (hari ini). Tunjuk berurutan:
  - Kartu **Pemasukan Kas Riil**: Rp 150.000
  - Kartu **Pengeluaran Operasional**: Rp 25.000
  - Kartu **Arus Kas Bersih**: Rp 125.000
  - **Total Piutang Belum Lunas (Seluruh Toko)**: Rp 60.000
  - Tabel per toko, baris `Warung Bu Siti`: kolom **Hak Tagih Periode Ini** Rp 210.000, **Kas Masuk Periode Ini** Rp 150.000, **Sisa Tagihan Terbuka** Rp 60.000
  - Bagian **Barang Terbuang (Waste)**: 5 bungkus, Rp 75.000
- **Ucapan B:** "Pemasukan dihitung dari uang yang benar-benar diterima, bukan dari tagihan. Yang belum dibayar tampil terpisah sebagai tagihan terbuka. Barang yang dibuang tampil sebagai kerugian, bukan pemasukan. **Ingat angka hak tagih ini: Rp 210.000.**"

**11. Pembuktian harga snapshot (7:40 – 8:25)** ⭐ *puncak demo*
- **Aksi:**
  1. Buka **Katalog Produk**, ubah varian `Plastik 250 gram`: harga bawaan dari `15.000` menjadi `18.000` → **Simpan Varian**.
  2. Tunjukkan kotak **Keamanan Data Harga** di halaman katalog.
  3. Kembali ke **Laporan**, tab **Harian**, klik **Refresh Data**.
  4. Di tabel per toko, tunjuk kolom **Hak Tagih Periode Ini** baris `Warung Bu Siti`: tetap **Rp 210.000**.
- **Ucapan B:** "Ini masalah yang dulu terjadi di buku: harga bahan naik, lalu laporan 15 hari pertama ikut berubah. Sekarang harga kita naikkan ke Rp 18.000. Kalau laporan ikut berubah, hak tagih akan menjadi Rp 252.000. Ternyata tetap **Rp 210.000**, karena setiap catatan menyimpan harganya sendiri. Harga baru hanya berlaku untuk titipan berikutnya."

**12. Audit integritas dan cetak (8:25 – 9:00)**
- **Aksi:**
  1. Di **Laporan**, klik **Audit Ulang Data**, tunggu sampai muncul **Sinkron 100%**.
  2. ✂️ Klik **Cetak / Simpan PDF**, tunjukkan pratinjau cetak, lalu batalkan.
- **Ucapan B:** "Tombol ini menghitung ulang semua stok dan tagihan dari nol berdasarkan seluruh catatan, lalu mencocokkannya dengan saldo yang tampil di layar. Hasilnya sinkron 100 persen. Laporan juga bisa dicetak atau disimpan sebagai PDF."

---

### Babak 5 · Jejak dan koreksi (9:00 – 10:00)

**13. Riwayat dan koreksi (9:00 – 9:45)**
- **Aksi:**
  1. Buka **Riwayat**, filter **Semua Toko Mitra** → `Warung Bu Siti`. Tunjukkan urutan catatan: titip, hitung ulang, terima bayar.
  2. Pada catatan **Terima Bayar**, klik **Batalkan catatan ini**.
  3. Di halaman koreksi, tunjukkan bagian **Yang berubah bila dibatalkan** (tagihan toko kembali Rp 210.000). Isi **Alasan pembatalan**: `salah ketik jumlah` → **Batalkan catatan**.
  4. Kembali ke **Riwayat**: catatan lama masih ada, berlabel **Dibatalkan**, dan ada catatan Koreksi baru.
- **Ucapan B:** "Misalkan owner salah ketik. Di aplikasi ini tidak ada tombol hapus. Yang ada pembatalan: catatan baru yang membalik efeknya. Catatan lama tetap ada, jadi jejaknya tidak hilang."

**14. Koreksi yang ditolak ✂️ (9:45 – 10:00)**
- **Aksi:** Pada catatan **Titip Barang** ke Warung Bu Siti, klik **Batalkan catatan ini**. Tunjukkan pesan **Belum bisa dibatalkan**.
- **Ucapan B:** "Titipan ini sudah dihitung ulang, jadi tidak boleh dibatalkan begitu saja. Aplikasi menolak dan menyebut catatan mana yang menghalangi. Angka stok tidak bisa rusak karena pembatalan."

**Penutup demo**
- **Ucapan B:** "Itu satu hari kerja owner: produksi, titip, tarik, hitung, terima uang, sampai laporan yang tidak berubah diam-diam. Kita kembali ke slide untuk kesimpulan."
- **Aksi:** Kembali ke PowerPoint, slide 9.

---

## 3. Versi 8 menit

Lewati semua bagian bertanda ✂️:

| Dilewati | Hemat |
|---|---|
| Login salah kata sandi | 10 dtk |
| 4 · Toko mitra | 20 dtk |
| 9 · Pengeluaran (arus kas bersih jadi Rp 150.000) | 25 dtk |
| 12 · Cetak PDF | 15 dtk |
| 14 · Koreksi yang ditolak | 15 dtk |
| Ringkas narasi Beranda dan Laporan | ±35 dtk |

Bila pengeluaran dilewati, ucapkan arus kas bersih **Rp 150.000**, bukan Rp 125.000.

---

## 4. Bonus bila ada sisa waktu: tampilan HP (30 dtk)

- **Aksi:** Pindah ke tab kedua (DevTools 360 px), buka **Titip Barang**.
- **Ucapan B:** "Ini tampilan yang dipakai owner di lapangan: menu bawah, tombol besar, satu kolom. Satu kode yang sama untuk HP dan laptop."

---

## 5. Kalau ada yang tidak berjalan

| Masalah | Tindakan |
|---|---|
| Internet putus / Firebase lambat | Pindah ke Mode Demo (LocalStorage) yang datanya sudah disiapkan; kalau belum siap, putar video cadangan |
| Form menolak simpan | Baca pesannya keras-keras. Itu validasi yang disengaja (misal "Melebihi stok di toko"), jadikan bagian dari demo |
| Angka berbeda dari tabel 1.4 | Biasanya karena data persiapan bertanggal hari ini. Pakai tab **Bulanan** dan jelaskan selisihnya dari data persiapan |
| Laporan belum berubah setelah transaksi | Klik **Refresh Data** |
| Salah simpan saat demo | Manfaatkan: batalkan lewat **Riwayat → Batalkan catatan ini**, sekaligus memperagakan Koreksi |
| Waktu habis | Langsung lompat ke langkah 11 (pembuktian harga), lalu tutup |

---

## 6. Pembagian waktu

| Babak | Isi | Waktu |
|---|---|---|
| 1 | Login & Beranda | 1:15 |
| 2 | Produksi & titip | 2:30 |
| 3 | Tarik & ganti, hitung ulang, terima bayar | 2:45 |
| 4 | Pengeluaran, laporan, pembuktian harga, audit | 2:30 |
| 5 | Riwayat & koreksi | 1:00 |
| **Total** | | **10:00** (8:00 tanpa ✂️) |
