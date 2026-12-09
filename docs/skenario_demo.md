# Skenario Live Demo Proyek: Warisan Mandeh (Durasi: 5 Menit)

**Total Durasi Demo:** 5 menit (300 detik)  
**URL Lokal:** `http://localhost:3000`  
**Prasyarat:** Jalankan `npm run dev` sebelum sesi dimulai dan buka browser dalam mode Desktop (dapat disiapkan tab kedua dengan DevTools Mobile `360px` jika ingin menunjukkan tampilan HP).

---

## 1. Data Uji Siap Pakai (Dummy Input & Akun Demo)

| Kebutuhan | Data Siap Pakai | Catatan |
|---|---|---|
| **Akun Login (Mode Demo / Lokal)** | Email: `admin123@gmail.com` / Kata Sandi: akun demo lokal | Gunakan mode demo lokal (`isMockFirebase`) jika jaringan internet ruang demo tidak stabil. |
| **Produk & Batch Contoh** | `Kacang Tojin (Toples 1000g)` - Batch tersedia di gudang | Pastikan minimal ada 1 batch dengan stok gudang >= 15 bks. |
| **Toko Mitra Tujuan** | `Toko Berkah` (Model: *Bayar di Awal*) atau `Warung Mandiri` (*Sesuai Laku*) | Sudah tersedia atau bisa dibuat cepat di menu `/mitra`. |
| **Input Titip Multi-Batch** | Qty: `5 bks`, Harga Snapshot: `Rp 35.000`, Bayar Muka: `Rp 100.000` | Input nominal dilengkapi fitur ejaan terbilang otomatis. |

---

## 2. Alur Demo Langkah demi Langkah (Step-by-Step)

### Tahap 1: Login & Beranda Ringkas (0:00 – 0:45 | 45 detik)
1. **Aksi:** Buka `/login`, masukkan email dan kata sandi, lalu klik **Masuk**.
   - **Ucapkan:** *"Kita masuk menggunakan akun pemilik usaha. Sistem membatasi sesi maksimal 10 jam dan otomatis berakhir saat browser ditutup demi keamanan kas."*
2. **Aksi:** Arahkan perhatian ke halaman **Beranda (`/`)**. Tunjukkan kartu sapaan *"Selamat datang, Owner!"*, ringkasan piutang, posisi stok gudang vs toko, dan kartu peringatan kadaluarsa (`<= 14 hari`).
   - **Ucapkan:** *"Begitu masuk, pemilik langsung melihat kondisi usaha hari ini: total piutang berjalan, stok di gudang versus di toko, serta peringatan dini batch yang mendekati kadaluarsa."*

---

### Tahap 2: Distribusi Titip Multi-Batch & Rekap Titipan (0:45 – 2:00 | 75 detik)
1. **Aksi:** Klik menu **Distribusi (`/titip`)** pada sidebar kiri.
   - **Ucapkan:** *"Sekarang kita praktikkan pengiriman barang ke toko mitra menggunakan alur terpandu 3 langkah: Isi, Periksa, dan Selesai."*
2. **Aksi:** Pada tahap **Isi**, pilih toko `Toko Berkah`, pilih batch snack dari gudang, isi jumlah `5`, lalu perhatikan kolom nominal rupiah (`Rp 35.000`) dan bayar di muka (`Rp 100.000`) yang menampilkan teks **terbilang** di bawahnya.
   - **Ucapkan:** *"Perhatikan ada bantuan ejaan terbilang otomatis di bawah angka rupiah untuk mencegah salah ketik angka nol saat input di lapangan."*
3. **Aksi:** Klik **Lanjut ke Periksa**, tinjau ringkasan transaksi, lalu klik **Simpan Catatan** hingga muncul status **Selesai**.
4. **Aksi:** Klik tab kedua **Rekap Titipan** di bagian atas halaman `/titip`.
   - **Ucapkan:** *"Di tab Rekap Titipan ini, admin bisa langsung memantau stok aktif di tiap toko mitra serta daftar titipan per periode, di mana catatan yang dibatalkan otomatis dikecualikan."*

---

### Tahap 3: Rekap Laku & Koreksi Catatan Aman (2:00 – 3:15 | 75 detik)
1. **Aksi:** Buka menu **Koreksi (`/koreksi`)** (atau **Riwayat `/riwayat`** lalu menuju koreksi).
   - **Ucapkan:** *"Bagaimana jika di lapangan terjadi salah ketik jumlah titipan? Karena log transaksi bersifat permanen dan tidak boleh dihapus, kita gunakan fitur Koreksi."*
2. **Aksi:** Pilih catatan titipan yang baru saja dibuat pada Tahap 2 (yang stoknya belum bergerak), lalu demonstrasikan tombol pembatalan/koreksi (atau tunjukkan validasi penolakan pada catatan yang barangnya sudah dipakai transaksi sesudahnya).
   - **Ucapkan:** *"Jika barangnya belum dipakai transaksi lanjutan, sistem mengembalikan stok gudang dan tagihan secara otomatis. Sebaliknya, jika barang sudah sempat dihitung laku atau ditarik, sistem menolak pembatalan dan menyebutkan catatan penghalangnya."*

---

### Tahap 4: Laporan Keuangan FR-62, Audit Integritas, & Cetak PDF (3:15 – 4:30 | 75 detik)
1. **Aksi:** Klik menu **Laporan (`/laporan`)**. Gulir halaman perlahan ke bawah.
   - **Ucapkan:** *"Perhatikan di laptop, menu sidebar kiri tetap diam saat halaman digulir. Di bagian atas terdapat Widget Audit Trail Kriteria 6."*
2. **Aksi:** Klik tombol **Audit Ulang Data**. Tunjukkan animasi verifikasi dan pembaruan *timestamp* WIB (`Sinkron 100%`).
   - **Ucapkan:** *"Ketika tombol Audit Ulang Data diklik, sistem memutar ulang seluruh catatan kejadian dari awal dan mencocokkannya dengan saldo stok serta piutang aktual. Hasilnya sinkron 100 persen."*
3. **Aksi:** Gulir ke bagian **Tabel Rekonsiliasi Piutang & Tagihan Toko Mitra (FR-62)**, lalu coba ubah dropdown filter ke salah satu toko mitra.
4. **Aksi:** Klik tombol **Cetak / Simpan PDF** di pojok kanan atas untuk membuka pratinjau cetak.
   - **Ucapkan:** *"Saat dicetak ke PDF, menu navigasi atas, sidebar, dan menu bawah otomatis disembunyikan sehingga dokumen langsung siap arsip dengan kop resmi UMKM Warisan Mandeh."*

---

### Tahap 5: Penutup Demo (4:30 – 5:00 | 30 detik)
1. **Aksi:** Tutup jendela pratinjau cetak dan kembali ke Beranda (`/`).
   - **Ucapkan:** *"Demikian demonstrasi langsung sistem Warisan Mandeh mulai dari distribusi multi-batch, koreksi aman tanpa merusak audit log, hingga pelaporan keuangan yang terverifikasi otomatis. Kami persilakan apabila Bapak, Ibu, atau rekan-rekan memiliki pertanyaan."*

---

## 3. Rencana Mitigasi Kendala Teknis Saat Demo

| Potensi Kendala | Langkah Mitigasi Cepat |
|---|---|
| **Koneksi Internet / Firebase Lambat atau Terputus** | Pastikan konfigurasi `.env.local` mendukung *Mode Demo Lokal* (`isMockFirebase = true`) sebagai cadangan, sehingga seluruh transaksi dan rekonsiliasi tetap berjalan instan via `localStorage` tanpa internet. |
| **Database Kosong Saat Demo Dimulai** | Minimal 15 menit sebelum tampil, siapkan 2 produk, 2 batch gudang aktif, 2 toko mitra, dan 3 transaksi contoh agar grafik/tabel di Beranda dan Laporan langsung terisi. |
| **Salah Input Saat Live Demo** | Gunakan langsung sebagai momen untuk mendemonstrasikan fitur **Koreksi Catatan (`/koreksi`)** di hadapan audiens. |
| **Server Dev Tiba-Tiba Berhenti / Port 3000 Terpakai** | Jalankan build produksi sebelum presentasi (`npm run build; npm run start`) karena *production server* jauh lebih cepat dan stabil daripada `npm run dev`. |
