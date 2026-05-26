# Sistem Penjualan SIN (Master Stokis Pagar Nusa)

Aplikasi ini adalah sistem manajemen penjualan berbasis Google Apps Script (GAS) yang mengintegrasikan frontend HTML/JS dengan Google Sheets sebagai database.

## 📌 Arsitektur Sistem
- **Backend:** Google Apps Script (`Kode.gs`, `helper.gs`).
- **Frontend:** HTML5, Tailwind CSS (via CDN), Vanilla JavaScript.
- **Database:** Google Sheets.
- **Komunikasi:** `google.script.run` (Asynchronous Client-to-Server), WhatsApp API, & PWA Manifest.

## 📂 Struktur File & Tanggung Jawab
- `index.html`: Shell utama, Sidebar (Responsive), Modal, dan Loader.
- `style.html`: Definisi tema Tailwind, animasi, dan logic responsif/auto-hide sidebar.
- `input-penjualan.html`: Form transaksi utama (Autocomplete Customer, Keranjang Belanja).
- `galleryPage` (dalam `index.html`): Antarmuka manajemen foto untuk dashboard.
- `dashboard.html`: Kartu statistik (Omzet, Transaksi, Piutang).
- `rekap-penjualan.html`: Tabel riwayat transaksi terbaru.
- `detail-penjualan.html`: Laporan rincian item per transaksi (berdasarkan nomor nota).
- `tagihan-karyawan.html`: Manajemen piutang dan fitur pelunasan.
- `stok-management.html`: Laporan stok dengan statistik interaktif dan mutasi cepat.
- `pengeluaran.html`: Pencatatan biaya operasional harian.
- `tukar-cash.html`: Manajemen transaksi tukar saldo/cash operasional.
- `po-supplier.html`: Pencatatan pembelian stok baru dari supplier (Purchase Order).
- `master-produk.html`: Pengelolaan katalog produk, harga, poin, dan ambang batas stok minimal.
- `log-stok.html`: Histori lengkap mutasi stok (masuk/keluar) untuk audit trail.
- `settings.html`: Pengaturan identitas toko, footer struk, dan manajemen aktivasi akun user.
- `frontend-js.html`: Manajemen state UI, routing halaman, dan pemanggilan data awal.
- `process-js.html`: **Logic Inti Bisnis** (Validasi input, kalkulasi keranjang, alur simpan penjualan).
- `Kode.gs`: Server-side logic (CRUD, Penomoran Nota, Agregasi Dashboard).
- `helper.gs`: Utilitas akses Spreadsheet.

## 🛠 Logic Bisnis Utama (Guardrails)

### 1. Manajemen Customer
- **Autocomplete:** Input nama memicu filter pada `masterCustomerData`.
- **Auto-Fill:** Jika nama cocok (Exact Match), Jenis Customer terkunci dan foto ditampilkan.
- **Ringkasan Poin:** Nama customer di berbagai tabel (Loyalty, Detail, Log) dapat diklik untuk menampilkan *pop-up* rincian saldo poin.
- **Registrasi:** Jika nama tidak ditemukan saat *change event*, modal registrasi muncul. Data disimpan ke sheet `Master-Pelanggan`.

### 2. Transaksi Penjualan
- **Nota:** Digenerate otomatis dengan format `INV-YYYYMMDD-XXX`.
- **Keranjang:** Mendukung multiple items per satu nomor nota. Tombol **BATAL** akan membersihkan seluruh *state* termasuk foto dan badge customer baru.
- **Modal Pembayaran:** Setelah klik simpan, sistem menampilkan modal kalkulasi untuk menghitung kembalian (Cash/Transfer) atau sisa hutang (Hutang) secara *real-time*.
- **Metode Pembayaran:** 
    - `Cash` / `Transfer`: Status otomatis `Lunas`.
    - `Hutang`: Status otomatis `Belum Lunas` (Masuk ke laporan Piutang).
    - **Pelunasan:** Sistem mendukung pembayaran cicilan (partial payment) di mana status hanya akan berubah menjadi `Lunas` jika sisa hutang mencapai 0.

### 3. Manajemen Loyalty & Poin (Cashback)
- **Partial Claim:** Mendukung klaim poin sebagian selama saldo masih mencukupi.
- **Status Dinamis:** Menampilkan status "KLAIM SEBAGIAN" jika masih ada sisa saldo setelah klaim.
- **Role-Based Action:** Tombol **Edit** dan **Batal** klaim muncul di samping tombol Klaim utama jika transaksi dilakukan pada hari yang sama.
    - **Edit:** Akses untuk Owner, Admin, dan Administrator.
    - **Batal:** Akses terbatas hanya untuk Owner dan Administrator.

### 4. Manajemen Galeri (Dashboard Visual)
- **Seamless Marquee:** Dashboard menampilkan foto bergerak dari kiri ke kanan secara terus-menerus tanpa putus menggunakan teknik *cloning* data.
- **Manajemen Mandiri:** User dengan akses *Elevated* dapat menambah, melihat, dan menghapus foto langsung melalui menu **Galeri Foto**.
- **Otomatisasi Drive:** Sistem secara otomatis mengubah link sharing Google Drive menjadi *direct thumbnail link* agar gambar dapat dimuat di browser.
- **Preview:** Foto di dashboard dapat diklik untuk menampilkan *pop-up* ukuran besar beserta labelnya.

### 5. Sinkronisasi Data
Sistem mengadopsi strategi **Modular Lazy Loading** untuk efisiensi. Data hanya akan diambil dari server saat benar-benar dibutuhkan oleh modul/halaman yang aktif.
- `refreshAppData(false, moduleName)`: Mengambil data spesifik untuk `moduleName` jika belum ada di cache lokal. Ini adalah mekanisme utama untuk memuat data per halaman.
- `refreshAppData(true)`: Melakukan pengambilan data batch ke server untuk memperbarui Dashboard, Rekap, dan Stok secara instan (misalnya setelah simpan transaksi).
- `clearAppCache()`: (Backend) Memastikan data di `CacheService` dihapus agar data terbaru dari Spreadsheet yang diambil.

### 6. Akses & Routing
- **Role-Based Landing:** 
    - **Administrator/Owner:** Diarahkan ke Dashboard Utama setelah login.
    - **Kasir:** Diarahkan langsung ke halaman Input Penjualan (Dashboard disembunyikan).
- **Session Management:** Menggunakan `sessionStorage` untuk menyimpan role dan nama user. Tombol Logout secara otomatis mereset seluruh state UI (termasuk tombol login) tanpa memerlukan reload halaman penuh.

### 7. Kalkulasi Stok Reaktif
Sistem melakukan kalkulasi mutasi stok harian (Masuk/Keluar) secara reaktif di sisi frontend berdasarkan `listStokLogs`. Hal ini memastikan angka statistik pada dashboard stok (Total Masuk/Keluar) selalu akurat segera setelah terjadi pembaruan stok manual atau PO Supplier.

### 8. Keuangan Operasional & Tukar Cash
- **Pengeluaran:** Mencatat pengeluaran berdasarkan kategori (Operasional, Perlengkapan, Dapur). Mengurangi saldo kas toko di dashboard.
- **Tukar Cash:** Fasilitas bagi customer yang ingin menukar saldo transfer menjadi uang tunai. Sistem mencatat biaya admin (fee) sebagai profit tambahan dan menyesuaikan saldo tunai vs transfer di dashboard secara otomatis.

### 9. Sistem Percetakan Nota (Thermal)
- **Desktop:** Menggunakan teknik *Hidden Iframe* untuk mengirim perintah cetak langsung ke printer thermal tanpa merusak tata letak layar utama.
- **Mobile (PWA):** Terintegrasi dengan protokol `rawbt:` untuk mencetak nota melalui aplikasi RawBT di Android, memastikan struk tetap rapi meski dicetak dari HP.
- **Digital Receipt:** Menyediakan opsi ekspor nota ke format JPG untuk dikirim via WhatsApp.

## 📊 Skema Database (Google Sheets)

### Sheet: `Users`
| Kolom A | Kolom B | Kolom C | Kolom D | Kolom E | Kolom F |
| :--- | :--- | :--- | :--- | :--- | :--- |
| ID User | Nama | User Name | Password | Role | Status |

### Sheet: `Master-Pelanggan`
| Kolom A | Kolom B | Kolom C | Kolom D | Kolom E | Kolom F | Kolom G |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| ID Pelanggan | Nama | Type Customer | Kontak | Photo | Status | Total Poin |

### Sheet: `Data-Produk`
| Kolom A | Kolom B | Kolom C | Kolom D | Kolom E |
| :--- | :--- | :--- | :--- | :--- |
| Nama Produk | Harga | Poin | Stok Minimal | Stok Saat Ini |

### Sheet: `Penjualan`
| Kolom 1 | Kolom 2 | Kolom 3 | Kolom 4 | Kolom 5 | Kolom 6 | Kolom 7 | Kolom 8 | Kolom 9 | Kolom 10 | Kolom 11 | Kolom 12 | Kolom 13 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Tanggal | No. Nota | Jenis | Customer | Produk | Qty | Harga | Total | Metode | Status | Admin | Sisa Hutang | Kembalian |

### Sheet: `Log-Stok`
| Kolom A | Kolom B | Kolom C | Kolom D | Kolom E | Kolom F | Kolom G | Kolom H | Kolom I |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Tanggal | Nama Produk | Tipe | Qty | Keterangan | Admin | Saldo Akhir | Harga Beli | No. PO |

### Sheet: `galery pagar nusa`
| Kolom A | Kolom B |
| :--- | :--- |
| Photo URL | Label |

### Sheet: `Log-Pembayaran-Hutang`
| Kolom A | Kolom B | Kolom C | Kolom D | Kolom E |
| :--- | :--- | :--- | :--- | :--- |
| Tanggal | Nama | Nominal | Metode | Admin |

### Sheet: `Log-Klaim-Poin`
| Kolom A | Kolom B | Kolom C | Kolom D | Kolom E | Kolom F |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Waktu | Nama | Periode | Poin | Bonus | Admin |

### Sheet: `Settings`
| Kolom A | Kolom B | Kolom C |
| :--- | :--- | :--- |
| Key | Value | Description |

### Sheet: `Log-Pengeluaran`
| Kolom A | Kolom B | Kolom C | Kolom D | Kolom E | Kolom F |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Waktu | Kategori | Keterangan | Nominal | Admin | Metode |

### Sheet: `Log-Tukar-Cash`
| Kolom A | Kolom B | Kolom C | Kolom D | Kolom E | Kolom F |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Waktu | Customer | Nominal Cash | Biaya Admin | Metode Masuk | Admin |

### Sheet: `System_Logs`
| Kolom A | Kolom B | Kolom C | Kolom D | Kolom E | Kolom F |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Waktu | Level | Context | Message | User | Details |

## 📱 Panduan Responsif
- **PWA (Installable):** Aplikasi dapat diinstal ke layar utama (Home Screen) di Android (Chrome) dan iOS (Safari -> Share -> Add to Home Screen).
- **Desktop:** Sidebar menggunakan fitur *Auto-Hide* (sensor hover 12px di sisi kiri).
- **Mobile/Tablet:** Sidebar tersembunyi. Gunakan tombol Hamburger di pojok kiri atas untuk membuka. Overlay hitam muncul saat sidebar aktif.

## ⚠️ Aturan Pengembangan (Jangan dilanggar)
1. **Jangan duplikasi ID:** Pastikan ID elemen unik lintas file HTML karena semuanya di-include ke dalam satu DOM (`index.html`).
2. **Gunakan `.trim()`:** Selalu bersihkan input nama/kontak sebelum perbandingan atau penyimpanan untuk menghindari duplikasi data akibat spasi tersembunyi.
3. **Validasi Server:** Semua error di server harus dilempar menggunakan `throw new Error()` agar tertangkap oleh `.withFailureHandler()` di frontend.
4. **Tailwind Config:** Jangan hapus `type="text/tailwindcss"` pada tag style agar compiler JIT Tailwind tetap bekerja.
5. **Core Flow Protection:** Jangan mengubah logika pada fungsi `handleLogin`, `handleLogout`, dan `executeSimpan` tanpa melakukan uji coba (testing) menyeluruh, karena merupakan alur paling kritis.
6. **Namespace:** Gunakan prefix unik jika menambah variabel global baru untuk menghindari konflik antar fitur.

---
*Terakhir diperbarui: 26 Mei 2026*