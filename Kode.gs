/**
 * Menu otomatis saat spreadsheet dibuka untuk memudahkan akses admin.
 */
function onOpen() {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('⚙️ Sistem PN')
      .addItem('🔄 Inisialisasi/Update Database', 'initSheetStructure')
      .addItem('🧹 Bersihkan Cache Aplikasi', 'clearAppCache')
      .addSeparator()
      .addItem('📊 Kalkulasi Ulang Poin Customer', 'syncAllCustomerPoints')
      .addToUi();
}

function doGet(e) {
  // Pengaman agar tidak error saat di-Run langsung dari Editor GAS (e akan undefined)
  if (!e || !e.parameter) e = { parameter: {} };

  // Handler untuk Manifest PWA
  if (e.parameter.get === 'manifest') {
    const manifest = {
      "name": "Sistem Penjualan SIN",
      "short_name": "SIN App",
      "description": "Sistem Penjualan Master Stokis Pagar Nusa",
      "start_url": "./",
      "scope": "./",
      "display": "standalone",
      "background_color": "#111827",
      "theme_color": "#3b82f6",
      "orientation": "portrait",
      "icons": [
        {
          "src": "https://cdn-icons-png.flaticon.com/512/3144/3144456.png",
          "sizes": "512x512",
          "type": "image/png",
          "purpose": "any maskable"
        }
      ]
    };
    return ContentService.createTextOutput(JSON.stringify(manifest))
      .setMimeType(ContentService.MimeType.JSON);
  }

  // Handler untuk Service Worker (Minimalis untuk syarat Installable)
  if (e.parameter.get === 'sw') {
    const swContent = "self.addEventListener('fetch', (e) => {});";
    return ContentService.createTextOutput(swContent)
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  return HtmlService.createTemplateFromFile('index')
    .evaluate()
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .setTitle('Rekap Penjualan MS Pagar Nusa');
}

const APP_CONFIG = {
  CACHE_EXPIRE_SHORT : 60,     // 1 menit (Dashboard)
  CACHE_EXPIRE_LONG  : 600,    // 10 menit (Produk/Customer)
  MAX_DASHBOARD_ROWS : 1000    // Limit baris untuk kalkulasi cepat
};

function getCache(key) {
  try {
    const cache = CacheService.getScriptCache();
    const data = cache.get(key);
    return data ? JSON.parse(data) : null;
  } catch(err) { return null; }
}

function setCache(key, value, expire) {
  try {
    const cache = CacheService.getScriptCache();
    cache.put(key, JSON.stringify(value), expire);
  } catch(err) {}
}

function clearAppCache() {
  try {
    const cache = CacheService.getScriptCache();
    // Tambahkan semua modul ke daftar pembersihan cache
    const keys = [
      'dashboard', 'produk', 'customer', 'rekap', 'tagihan', 'settings', 
      'detail', 'loyalty', 'stokLogs', 'logLoyalty', 'logPembayaran', 'pengeluaran', 'tukarCash'
    ];
    cache.removeAll(keys);
    return true;
  } catch(err) { return false; }
}

function getSheet(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  // Jika sheet belum ada, buat otomatis agar aplikasi tidak hang
  if (!sh) sh = ss.insertSheet(name);
  return sh;
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * CONSOLIDATED API - GET
 * Mengambil data aplikasi berdasarkan parameter action.
 */
function getAppData(params) {
  try {
    if (!params) return null;
    const { action, ...args } = params;
    switch (action) {
      case 'module': {
        const m = args.module;
        const res = {};
        if (m === 'initial') {
          return getInitialAppData(args.start, args.end);
        } else if (m === 'dashboard') {
          res.dashboard = getDashboardData();
          res.galery = getGaleryData();
          res.produk = getProduk();
        } else if (m === 'rekap') { res.rekap = getRekapData(); }
        else if (m === 'detail') { res.detail = getDetailPenjualanData(args.start, args.end); }
        else if (m === 'tagihan') { res.tagihan = getTagihanData(args.start, args.end); }
        else if (m === 'produk') { res.produk = getProduk(); }
        else if (m === 'stok' || m === 'stokLogs') { res.produk = getProduk(); res.stokLogs = getStockLogs(); }
        else if (m === 'customer') { res.customer = getMasterCustomers(); }
        else if (m === 'loyalty') { res.loyalty = getLoyaltyData(args.periode || Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM")); }
        else if (m === 'logLoyalty') { res.logLoyalty = getLogKlaimData(); }
        else if (m === 'logPembayaran') { res.logPembayaran = getLogPembayaranHutangData(); }
        else if (m === 'settings') { res.settings = getSettingsData(); }
        else if (m === 'pengeluaran') { res.pengeluaran = getExpensesData(args.start, args.end); }
        else if (m === 'tukarCash') { res.tukarCash = getTukarCashData(args.start, args.end); }
        Logger.log("getAppData: Module '%s' data count: %s", m, res[m] ? res[m].length : 0);
        return res;
      }
      case 'initial': return getInitialAppData(args.start, args.end);
      case 'dashboard': return getDashboardData();
      case 'generateNota': return generateNota();
      case 'generateNoPo': 
        Logger.log("getAppData: Generating PO Number.");
        return generateNoPo();
      case 'getProduk': return getProduk();
      case 'getCustomers': return getMasterCustomers();
      case 'getRekap': return getRekapData();
      case 'getDetail': return getDetailPenjualanData(args.start, args.end);
      case 'getTagihan': return getTagihanData(args.start, args.end);
      case 'getStockLogs': return getStockLogs();
      case 'getLogKlaim': return getLogKlaimData();
      case 'getLogPembayaran': 
        Logger.log("getAppData: Returning Log Pembayaran data. Count: %s", getLogPembayaranHutangData() ? getLogPembayaranHutangData().length : 0);
        return getLogPembayaranHutangData();
      case 'getLoyalty': return getLoyaltyData(args.periode);
      case 'getPoDetails': return getPoDetails(args.noPo);
      case 'getLastPurchasePrice': return getLastPurchasePrice(args.produkNama);
      case 'getSettings': return getSettingsData();
      case 'getUsers': return getUsersListData();
      case 'getExpenses': return getExpensesData(args.start, args.end);
      case 'getTukarCash': return getTukarCashData(args.start, args.end);
      Logger.log("getAppData: Action '%s' completed.", action);
      default: throw new Error("Aksi tidak dikenal: " + action);
    }
  } catch (err) {
    logErrorToSheet(err, "getAppData: " + (params ? params.action : "unknown"));
    throw err;
  }
}

/**
 * FUNGSI BATCH: Mengambil seluruh data aplikasi dalam satu request
 */
function getInitialAppData(start, end) {
  return {
    dashboard: getDashboardData(),
    rekap: getRekapData(),
    detail: getDetailPenjualanData(start, end),
    tagihan: getTagihanData(start, end),
    produk: getProduk(),
    customer: getMasterCustomers(),
    stokLogs: getStockLogs(),
    logLoyalty: getLogKlaimData(),
    logPembayaran: getLogPembayaranHutangData(),
    settings: getSettingsData(),
    galery: getGaleryData()
  };
}

/**
 * CONSOLIDATED API - SAVE
 * Menangani penyimpanan data baru.
 */
function saveData(entity, payload) {
  try {
    validatePayload(entity, payload);
    clearAppCache();
    switch (entity) {
      case 'penjualan': return simpanPenjualan(payload);
      case 'customer': return saveNewCustomer(payload.nama, payload.jenis, payload.kontak, payload.photo);
      case 'produk': return saveMasterProduk(null, payload);
      case 'stokEntry': return saveStockEntry(payload);
      case 'klaimPoin': return klaimPoinData(payload.nama, payload.periode, payload.poin, payload.bonus, payload.admin);
      case 'galeryItem': return saveNewGalleryItem(payload.photo, payload.label, payload.admin);
      case 'poBulk': return bulkSaveStockPo(payload.items, payload.admin, payload.noPo, payload.isEdit, payload.originalDate);
      case 'settings': return saveSettingsData(payload, payload.admin);
      case 'pengeluaran': return saveExpense(payload);
      case 'tukarCash': return saveTukarCash(payload);
      default: throw new Error("Entity simpan tidak dikenal: " + entity);
    }
  } catch (err) {
    logErrorToSheet(err, "saveData: " + entity);
    throw err;
  }
}

/**
 * CONSOLIDATED API - UPDATE
 * Menangani pembaruan data yang sudah ada.
 */
function updateData(entity, payload) {
  try {
    clearAppCache();
    switch (entity) {
      case 'pembayaranTagihan': return updateStatusBayar(payload.nama, payload.nominal, payload.metode, payload.admin);
      case 'customer': return updateCustomerData(payload.oldName, payload.newName, payload.jenis, payload.kontak, payload.photo, payload.status, payload.admin);
      case 'produk': return saveMasterProduk(payload.oldName, payload);
      case 'transaksi': return updateTransaksi(payload.rowIndex, payload.newQty, payload.newHarga, payload.admin);
      case 'klaimPoin': return updateKlaimPoinData(payload);
      case 'pengeluaran': return updateExpense(payload);
      case 'stokLog': return updateStokLog(payload.rowIndex, payload.newQty, payload.newKet, payload.admin);
      case 'tukarCash': return updateTukarCash(payload);
      case 'userStatus': return updateUserStatus(payload.id, payload.status, payload.admin);
      default: throw new Error("Entity update tidak dikenal: " + entity);
    }
  } catch (err) {
    logErrorToSheet(err, "updateData: " + entity);
    throw err;
  }
}

/**
 * CONSOLIDATED API - DELETE
 * Menangani penghapusan data.
 */
function deleteData(entity, payload) {
  clearAppCache(); // Bersihkan cache setiap ada perubahan data
  switch (entity) {
    case 'customer': return deleteCustomerData(payload.nama, payload.admin);
    case 'produk': return deleteMasterProduk(payload.nama, payload.admin);
    case 'klaimPoin': return deleteKlaimPoin(payload);
    case 'galeryItem': return deleteGalleryItem(payload.index, payload.admin);
    case 'pengeluaran': return deleteExpense(payload.rowIndex, payload.admin);
    case 'tukarCash': return deleteTukarCash(payload.rowIndex, payload.admin);
    default: throw new Error("Entity hapus tidak dikenal: " + entity);
  }
}

/**
 * Helper untuk mendapatkan nilai sisa hutang dari sebuah baris data.
 * Mendukung fallback ke kolom Total jika kolom Sisa Hutang (L) masih kosong (data lama).
 */
function getSisaHutangValue(row) {
  const status = row[9];
  const total = Number(row[7]) || 0;
  const sisaVal = (row && row.length > 11) ? row[11] : "";
  
  let sisa = (sisaVal !== "" && sisaVal !== undefined) ? Number(sisaVal) : null;
  return (sisa === null && status === 'Belum Lunas') ? total : (sisa || 0);
}

/**
 * Validasi apakah user memiliki role 'Owner' atau 'Administrator'
 */
function hasElevatedAccess(namaUser) {
  const sh = getSheet('Users');
  const data = sh.getDataRange().getValues();
  // Mencari berdasarkan kolom Nama (Kolom B / Index 1)
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][1]).trim() === namaUser) {
      const role = String(data[i][4]).trim().toLowerCase();
      return role === 'owner' || role === 'administrator' || role === 'admin';
    }
  }
  return false;
}

function getProduk() {
  const cached = getCache('produk');
  if (cached) return cached;

  const sh = getSheet('Data-Produk');
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  const data = sh.getRange(2, 1, lastRow - 1, 8).getValues();
  const result = data.map(r => ({
    id: r[0],
    nama: r[1],
    satuanUtama: r[2] || "Box",
    hargaBox: Number(r[3]) || 0,
    poinPerBox: Number(r[4]) || 0,
    isiPerBox: Number(r[5]) || 1,
    stokSaatIni: Number(r[6]) || 0,
    stokMinimal: Number(r[7]) || 0
  }));

  setCache('produk', result, APP_CONFIG.CACHE_EXPIRE_LONG);
  return result;
}

function saveNewGalleryItem(photo, label, admin) {
  if (!hasElevatedAccess(admin)) throw new Error("Akses Ditolak!");
  const sh = getSheet('galery pagar nusa');
  sh.appendRow([photo, label]);
  return { success: true, message: "Foto baru berhasil ditambahkan ke galeri!" };
}

function deleteGalleryItem(index, admin) {
  if (!hasElevatedAccess(admin)) throw new Error("Akses Ditolak!");
  const sh = getSheet('galery pagar nusa');
  // index + 2 karena index array mulai dari 0 dan row sheet mulai dari 2 (setelah header)
  sh.deleteRow(index + 2);
  return { success: true, message: "Foto berhasil dihapus dari galeri." };
}

/**
 * Mengambil data foto dari sheet 'galery pagar nusa'
 */
function getGaleryData() {
  const sh = getSheet('galery pagar nusa');
  if (!sh) return [];
  
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  
  // Mengambil Kolom A (URL) dan Kolom B (Label)
  const data = sh.getRange(2, 1, lastRow - 1, 2).getValues(); 
  return data.map(r => ({
    photo: String(r[0]).trim(), // URL Foto dari Kolom A
    label: String(r[1]).trim()  // Label dari Kolom B
  }));
}

function getMasterCustomers() {
  const cached = getCache('customer');
  if (cached) return cached;

  const sh = getSheet('Master-Pelanggan');
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  
  const maxCol = Math.max(7, sh.getLastColumn()); // Diperbarui untuk mengakomodasi kolom Total Poin (G)
  const data = sh.getRange(2, 1, lastRow - 1, maxCol).getValues();

  const result = data.map(r => ({
    id: (r[0] && String(r[0]).trim() !== "") ? String(r[0]).trim() : (r[1] ? "ID-" + String(r[1]).trim().substring(0,3).toUpperCase() : "UID"),
    nama: r[1] ? String(r[1]).trim() : (r[0] ? String(r[0]).trim() : "Tanpa Nama"),
    'Type Customer': r[2],
    Kontak: r[3],
    Photo: r[4],
    Status: r[5] || "aktif",
    TotalPoin: Number(r[6]) || 0
  }));

  setCache('customer', result, APP_CONFIG.CACHE_EXPIRE_LONG);
  return result;
}

function generateNota() {
  try {
    const sh = getSheet('Penjualan');
    if (!sh) throw new Error("Sheet Penjualan tidak ditemukan");

    const date = new Date();
    const dateStr = Utilities.formatDate(date, "GMT+7", "yyyyMMdd");
    const monthStr = Utilities.formatDate(date, "GMT+7", "yyyyMM"); // Format: YYYYMM
    const lastRow = sh.getLastRow();
    let counter = 1;
    
    if (lastRow > 1) {
      // Mengambil data dari kolom B (No. Nota) beberapa baris terakhir untuk jaga-jaga ada baris kosong
      const range = sh.getRange(Math.max(2, lastRow - 5), 2, Math.min(6, lastRow), 1).getValues();
      let lastNota = "";
      for (let i = range.length - 1; i >= 0; i--) {
        if (range[i][0]) { lastNota = String(range[i][0]); break; }
      }
      
      if (lastNota) {
        const parts = lastNota.split('-');
        if (parts.length === 3) {
          const lastNotaMonth = parts[1].substring(0, 6); // Mengambil YYYYMM dari YYYYMMDD
          
          // JIKA BULAN SAMA, MAKA COUNTER LANJUT (Meskipun tanggal berbeda)
          if (lastNotaMonth === monthStr) {
            counter = parseInt(parts[2], 10) + 1;
          }
        }
      }
    }
    return "INV-" + dateStr + "-" + counter.toString().padStart(3, '0');
  } catch (e) {
    Logger.log("Error generateNota: " + e.message);
    // Fallback: Jika error, tetap berikan nomor awal agar aplikasi tidak loading terus
    return "INV-" + Utilities.formatDate(new Date(), "GMT+7", "yyyyMMdd") + "-001";
  }
}

function saveNewCustomer(nama, jenis, kontak, photo) {
  const sh = getSheet('Master-Pelanggan');
  const data = sh.getDataRange().getValues();
  
  // Generate ID Pelanggan otomatis (Contoh: PN-0001)
  let lastIdNum = 0;
  if (data.length > 1) {
    const lastId = String(data[data.length - 1][0]);
    const parts = lastId.split('-');
    if (parts.length === 2) lastIdNum = parseInt(parts[1]);
  }
  const newId = "PN-" + String(lastIdNum + 1).padStart(4, '0');
  
  // Struktur baru: ID, Nama, Jenis, Kontak, Photo, Status, Total Poin
  sh.appendRow([
    newId, 
    nama.trim(), 
    jenis, 
    "'" + kontak.trim(), 
    photo, 
    "aktif", // Status default
    0 // Inisialisasi Total Poin ke 0
  ]);
  return { success: true, message: "Customer " + nama.trim() + " berhasil didaftarkan!" };
}

function simpanPenjualan(data) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000); // Tunggu maksimal 10 detik
  } catch (e) {
    throw new Error("Server sibuk, silakan coba lagi dalam beberapa saat.");
  }

  const sh = getSheet('Penjualan');
  let sisaSaldoBayar = Number(data.nominalBayar) || 0;
  const totalNota = data.items.reduce((sum, it) => sum + (it.qty * it.harga), 0);
  const kembalian = Math.max(0, sisaSaldoBayar - totalNota);
  
  const rows = [];
  data.items.forEach((item, index) => {
    const total = item.qty * item.harga;
    const cover = Math.min(sisaSaldoBayar, total);
    const rowSisa = total - cover;
    let status = rowSisa <= 0 ? 'Lunas' : 'Belum Lunas';
    sisaSaldoBayar -= cover;

    // Kembalian hanya dicatat di baris pertama nota untuk menghindari double counting di dashboard
    const rowKembalian = index === 0 ? kembalian : 0;

    rows.push([
      new Date(),
      data.nota,
      data.jenis,
      data.customerNama,
      item.nama,
      item.qty,
      item.harga,
      total,
      data.pembayaran,
      status,
      data.user,
      rowSisa,      // Kolom 12: Sisa Hutang
      rowKembalian  // Kolom 13: Kembalian
    ]);

    // OTOMATIS: Kurangi stok produk
    updateProductStock(item.nama, -Math.abs(item.qty), 'Keluar', 'Penjualan ' + data.nota, data.user);
  });
  
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, 13).setValues(rows); // Mengatur 13 kolom
  SpreadsheetApp.flush(); // Paksa Google mencatat baris baru ke memori permanen sebelum fungsi selesai

  // Jika ada pembayaran awal (DP) pada transaksi hutang, catat ke Log Pembayaran agar muncul di riwayat
  if (data.nominalBayar > 0 && totalNota > data.nominalBayar) {
    const shLogHutang = getSheet('Log-Pembayaran-Hutang');
    shLogHutang.appendRow([new Date(), data.customerNama, data.nominalBayar, data.pembayaran, data.user]);
  }

  // UPDATE SNAPSHOT POIN CUSTOMER
  try {
    const prodList = getProduk();
    let totalPoinTransaksi = 0;
    data.items.forEach(it => {
      // Poin diberikan berdasarkan produk, terlepas dari satuan yang tercatat di transaksi
      // Asumsi poinPerBox sudah disesuaikan dengan satuan utama produk di master data
        const p = prodList.find(x => x.nama === it.nama);
        if (p) totalPoinTransaksi += (Number(it.qty) * p.poinPerBox);
    });
    
    if (totalPoinTransaksi > 0) {
      updateCustomerPointSnapshot(data.customerNama, totalPoinTransaksi);
    }
  } catch (e) { console.error("Gagal update snapshot poin: " + e.message); }

  lock.releaseLock();
  return { success: true, message: "Transaksi " + data.nota + " berhasil disimpan!" };
}

/**
 * Helper untuk memperbarui saldo stok di Data-Produk dan mencatat Log
 */
function updateProductStock(namaProduk, qtyChange, tipe, keterangan, admin) {
  const shP = getSheet('Data-Produk');
  const dataP = shP.getDataRange().getValues();
  
  let shLog = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Log-Stok');
  if (!shLog) {
    // Jika sheet log belum ada, buat otomatis agar tidak error
    shLog = SpreadsheetApp.getActiveSpreadsheet().insertSheet('Log-Stok');
    shLog.appendRow(["Tanggal", "Nama Produk", "Tipe", "Qty", "Keterangan", "Admin", "Saldo Akhir"]);
  }
  
  for (let i = 1; i < dataP.length; i++) {
    if (String(dataP[i][1]).trim() === String(namaProduk).trim()) {
      let currentStok = Number(dataP[i][6]) || 0;
      let newStok = (tipe === 'Opname') ? Number(qtyChange) : (currentStok + Number(qtyChange));
      let selisihLog = (tipe === 'Opname') ? (newStok - currentStok) : qtyChange;

      // Update di Data-Produk (Kolom G / Index 6)
      shP.getRange(i + 1, 7).setValue(newStok);
      
      // Catat di Log-Stok: Mengikuti struktur 9 kolom agar tidak bergeser
      shLog.appendRow([new Date(), namaProduk, tipe, selisihLog, keterangan, admin, newStok, null, null]);
      return true;
    }
  }
  Logger.log("Gagal update stok: Produk '" + namaProduk + "' tidak ditemukan.");
  return false;
}

/**
 * Helper untuk menambah/mengurangi saldo poin di Master-Pelanggan
 */
function updateCustomerPointSnapshot(nama, delta) {
  const sh = getSheet('Master-Pelanggan');
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    // Nama ada di Kolom B (index 1)
    if (String(data[i][1]).trim() === String(nama).trim()) {
      const currentPoin = Number(data[i][6]) || 0; // Kolom G (index 6)
      sh.getRange(i + 1, 7).setValue(currentPoin + delta);
      
      // Bersihkan cache agar data Master Customer yang baru segera terlihat
      const cache = CacheService.getScriptCache();
      cache.remove('customer');
      return true;
    }
  }
  return false;
}

/**
 * Kalkulasi ulang seluruh poin customer berdasarkan histori transaksi dan klaim.
 * Digunakan saat inisialisasi atau migrasi data agar saldo snapshot akurat.
 */
function syncAllCustomerPoints() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const shCust = ss.getSheetByName("Master-Pelanggan");
  const shSales = ss.getSheetByName("Penjualan");
  const shClaims = ss.getSheetByName("Log-Klaim-Poin");
  const poinMap = getPoinMap();

  // Pengaman: Jika sheet tidak ada atau tidak ada data di baris kedua ke bawah, berhenti.
  const lastRowCust = shCust ? shCust.getLastRow() : 0;
  if (!shCust || lastRowCust < 2) return;

  // Ambil data nama customer (Kolom B)
  const custData = shCust.getRange(2, 2, lastRowCust - 1, 1).getValues();
  const scores = {};
  // Simpan dalam format lowercase untuk pencocokan yang lebih fleksibel
  custData.forEach(r => { if(r[0]) scores[String(r[0]).trim().toLowerCase()] = 0; });

  // 1. Hitung poin masuk dari Penjualan (earned)
  if (shSales && shSales.getLastRow() > 1) {
    const salesData = shSales.getRange(2, 4, shSales.getLastRow() - 1, 3).getValues(); // Cust(D), Prod(E), Qty(F)
    salesData.forEach(r => {
      const name = String(r[0]).trim().toLowerCase();
      const prod = String(r[1]).trim().toLowerCase();
      const qty = Number(r[2]) || 0;
      if (scores.hasOwnProperty(name)) {
        scores[name] += (qty * (poinMap[prod] || 0));
      }
    });
  }

  // 2. Hitung poin keluar dari Log-Klaim-Poin (claimed)
  if (shClaims && shClaims.getLastRow() > 1) {
    const claimData = shClaims.getRange(2, 2, shClaims.getLastRow() - 1, 3).getValues(); // Nama(B), Periode(C), Poin(D)
    claimData.forEach(r => {
      const name = String(r[0]).trim().toLowerCase();
      const points = Number(r[2]) || 0;
      if (scores.hasOwnProperty(name)) {
        scores[name] -= points;
      }
    });
  }

  // 3. Tulis hasil kalkulasi ke Kolom G (Total Poin)
  const finalUpdates = custData.map(r => [scores[String(r[0]).trim().toLowerCase()] || 0]);
  shCust.getRange(2, 7, finalUpdates.length, 1).setValues(finalUpdates);
}

function getDashboardData() {
  const cached = getCache('dashboard');
  if (cached) return cached;

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const emptyStats = { transaksi: 0, omzet: 0, cash: 0, transfer: 0, hutang: 0, produkSales: {} };
  const sh = getSheet('Penjualan');
  if (!sh) return { today: emptyStats, month: emptyStats, all: emptyStats };

  const lastRow = sh.getLastRow();

  if (lastRow < 2) {
    return { today: emptyStats, month: emptyStats, all: emptyStats };
  }

  // Ambil data lebih cerdas: Jika transaksi sangat banyak, ambil data sesuai bulan berjalan
  const data = sh.getDataRange().getValues();
  data.shift(); // Hapus header

  const now = new Date();
  const todayStr = Utilities.formatDate(now, "GMT+7", "yyyy-MM-dd");
  const monthStr = Utilities.formatDate(now, "GMT+7", "yyyy-MM");
  
  // Periode Pembanding (Bulan Lalu)
  const prevMonthSameDay = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
  const prevMonthSameDayStr = Utilities.formatDate(prevMonthSameDay, "GMT+7", "yyyy-MM-dd");
  const startPMTD = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const endPMTD = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate(), 23, 59, 59);
  const prevMonthStr = Utilities.formatDate(prevMonthSameDay, "GMT+7", "yyyy-MM");
  
  // Hitung produk yang stoknya kritis (di bawah stok minimal)
  const produkList = getProduk();
  const lowStockCount = produkList.filter(p => p.stokMinimal > 0 && p.stokSaatIni <= p.stokMinimal).length;

  const stats = {
    today: { txSet: new Set(), omzet: 0, cash: 0, transfer: 0, hutang: 0, produkSales: {}, lowStock: lowStockCount, pengeluaran: 0 },
    month: { txSet: new Set(), omzet: 0, cash: 0, transfer: 0, hutang: 0, produkSales: {}, lowStock: lowStockCount, pengeluaran: 0 },
    all: { txSet: new Set(), omzet: 0, cash: 0, transfer: 0, hutang: 0, produkSales: {}, lowStock: lowStockCount, pengeluaran: 0 },
    performance: { prevDayOmzet: 0, pmtdOmzet: 0, stockInToday: 0, stockOutToday: 0 }
  };

  data.forEach(r => {
    const rowDate = new Date(r[0]);
    if (isNaN(rowDate.getTime())) return;
    
    const rowDateStr = Utilities.formatDate(rowDate, "GMT+7", "yyyy-MM-dd");
    const rowMonthStr = Utilities.formatDate(rowDate, "GMT+7", "yyyy-MM");
    const nota = r[1];
    const produk = r[4];
    const status = r[9];
    const qty = parseFloat(r[5]) || 0;
    const total = parseFloat(r[7]) || 0;
    const sisaHutang = getSisaHutangValue(r);
    const method = r[8];
    const kembalian = Number(r[12]) || 0;
    const paidAmount = total - sisaHutang; // Uang yang benar-benar diterima saat transaksi

    // Rekap Semua Waktu
    stats.all.txSet.add(nota);
    stats.all.omzet += total;
    stats.all.produkSales[produk] = (stats.all.produkSales[produk] || 0) + qty;
    
    // Hanya hitung uang masuk dari sheet Penjualan jika status LUNAS.
    // Jika BELUM LUNAS, uang masuk (DP) sekarang diambil dari Log-Pembayaran-Hutang agar sinkron.
    if (status === 'Lunas') {
      if (method === 'Cash') {
        stats.all.cash += paidAmount;
      } else if (method === 'Transfer') {
        stats.all.transfer += (paidAmount + kembalian);
        stats.all.cash -= kembalian;
      }
    }
    stats.all.hutang += sisaHutang;

    // Perbandingan Omzet Tanggal Sama Bulan Lalu
    if (rowDateStr === prevMonthSameDayStr) stats.performance.prevDayOmzet += total;
    // Perbandingan PMTD (Bulan Lalu sampai tanggal yg sama)
    if (rowDate >= startPMTD && rowDate <= endPMTD) stats.performance.pmtdOmzet += total;

    // Rekap Bulan Ini
    if (rowMonthStr === monthStr) {
      stats.month.txSet.add(nota);
      stats.month.omzet += total;
      stats.month.produkSales[produk] = (stats.month.produkSales[produk] || 0) + qty;
      if (status === 'Lunas') {
        if (method === 'Cash') {
          stats.month.cash += paidAmount;
        } else if (method === 'Transfer') {
          stats.month.transfer += (paidAmount + kembalian);
          stats.month.cash -= kembalian;
        }
      }
      stats.month.hutang += sisaHutang;
    }

    // Rekap Hari Ini
    if (rowDateStr === todayStr) {
      stats.today.txSet.add(nota);
      stats.today.omzet += total;
      stats.today.produkSales[produk] = (stats.today.produkSales[produk] || 0) + qty;
      if (status === 'Lunas') {
        if (method === 'Cash') {
          stats.today.cash += paidAmount;
        } else if (method === 'Transfer') {
          stats.today.transfer += (paidAmount + kembalian);
          stats.today.cash -= kembalian;
        }
      }
      stats.today.hutang += sisaHutang;
    }
  });

  // Hitung Mutasi Stok Hari Ini dari Log-Stok
  const shStok = getSheet('Log-Stok');
  if (shStok) {
    const stokData = shStok.getDataRange().getValues();
    stokData.shift();
    stokData.forEach(s => {
      const sDate = new Date(s[0]);
      if (isNaN(sDate.getTime())) return;
      const sDateStr = Utilities.formatDate(sDate, "GMT+7", "yyyy-MM-dd");
      const qty = Number(s[3]) || 0;

      if (sDateStr === todayStr) {
        if (qty > 0) stats.performance.stockInToday += qty;
        else stats.performance.stockOutToday += Math.abs(qty);
      }
    });
  }

  // UPDATE: Hitung pelunasan hutang berdasarkan metode (Cash/Transfer)
  const shLog = getSheet('Log-Pembayaran-Hutang');
  if (shLog && shLog.getLastRow() > 1) {
    const logData = shLog.getRange(2, 1, shLog.getLastRow() - 1, 5).getValues();
    logData.forEach(l => {
      if (!l[0]) return;
      const logDate = new Date(l[0]);
      if (isNaN(logDate.getTime())) return;

      const logNominal = Number(l[2]) || 0;
      const logMetode = String(l[3] || "Cash").trim();
      const logDateStr = Utilities.formatDate(logDate, "GMT+7", "yyyy-MM-dd");
      const logMonthStr = Utilities.formatDate(logDate, "GMT+7", "yyyy-MM");

      if (logMetode === 'Transfer') {
        stats.all.transfer += logNominal;
        if (logMonthStr === monthStr) stats.month.transfer += logNominal;
        if (logDateStr === todayStr) stats.today.transfer += logNominal;
      } else {
        stats.all.cash += logNominal;
        if (logMonthStr === monthStr) stats.month.cash += logNominal;
        if (logDateStr === todayStr) stats.today.cash += logNominal;
      }
    });
  }

  // TUKAR CASH: Logika penyeimbang saldo
  const shTukar = ss.getSheetByName('Log-Tukar-Cash');
  if (shTukar && shTukar.getLastRow() > 1) {
    const tukarData = shTukar.getRange(2, 1, shTukar.getLastRow() - 1, 6).getValues();
    tukarData.forEach(t => {
      if (!t[0]) return;
      const tDate = new Date(t[0]);
      if (isNaN(tDate.getTime())) return;

      const tNominal = Number(t[2]) || 0; // Uang cash yang dikasih keluar
      const tFee = Number(t[3]) || 0;     // Keuntungan toko
      const tMetode = String(t[4] || "Transfer").trim();
      const tDateStr = Utilities.formatDate(tDate, "GMT+7", "yyyy-MM-dd");
      const tMonthStr = Utilities.formatDate(tDate, "GMT+7", "yyyy-MM");

      // 1. Uang Cash Toko berkurang sebesar Nominal yang dikasih ke customer
      stats.all.cash -= tNominal;
      if (tMonthStr === monthStr) stats.month.cash -= tNominal;
      if (tDateStr === todayStr) stats.today.cash -= tNominal;

      // 2. Saldo masuk (Transfer/Lainnya) bertambah sebesar (Nominal + Fee)
      const totalMasuk = tNominal + tFee;
      if (tMetode === 'Transfer') {
        stats.all.transfer += totalMasuk;
        if (tMonthStr === monthStr) stats.month.transfer += totalMasuk;
        if (tDateStr === todayStr) stats.today.transfer += totalMasuk;
      } else {
        stats.all.cash += totalMasuk;
        if (tMonthStr === monthStr) stats.month.cash += totalMasuk;
        if (tDateStr === todayStr) stats.today.cash += totalMasuk;
      }

      // 3. Keuntungan (Fee) masuk ke Omzet
      stats.all.omzet += tFee;
      if (tMonthStr === monthStr) stats.month.omzet += tFee;
      if (tDateStr === todayStr) stats.today.omzet += tFee;
    });
  }

  // SUBTRACTION: Hitung pengeluaran operasional dan kurangi dari saldo terkait
  const shExp = getSheet('Log-Pengeluaran');
  if (shExp && shExp.getLastRow() > 1) {
    const expData = shExp.getRange(2, 1, shExp.getLastRow() - 1, 6).getValues(); // 6 Kolom: Waktu, Kat, Ket, Nominal, Admin, Metode
    expData.forEach(e => {
      if (!e[0]) return;
      const eDate = new Date(e[0]);
      if (isNaN(eDate.getTime())) return;

      const eNominal = Number(e[3]) || 0;
      const eMetode = String(e[5] || "Cash").trim();
      const eDateStr = Utilities.formatDate(eDate, "GMT+7", "yyyy-MM-dd");
      const eMonthStr = Utilities.formatDate(eDate, "GMT+7", "yyyy-MM");

      stats.all.pengeluaran += eNominal;
      if (eMonthStr === monthStr) stats.month.pengeluaran += eNominal;
      if (eDateStr === todayStr) stats.today.pengeluaran += eNominal;

      if (eMetode === 'Transfer') {
        stats.all.transfer -= eNominal;
        if (eMonthStr === monthStr) stats.month.transfer -= eNominal;
        if (eDateStr === todayStr) stats.today.transfer -= eNominal;
      } else {
        stats.all.cash -= eNominal;
        if (eMonthStr === monthStr) stats.month.cash -= eNominal;
        if (eDateStr === todayStr) stats.today.cash -= eNominal;
      }
    });
  }

  // Hitung Status Kapasitas Database untuk skalabilitas
  const shStokLog = getSheet('Log-Stok');
  const stokLastRow = shStokLog ? shStokLog.getLastRow() : 0;
  const dbStatus = {
    isWarning: lastRow > 15000 || stokLastRow > 15000,
    isCritical: lastRow > 18000 || stokLastRow > 18000,
    mainRows: lastRow,
    logRows: stokLastRow,
    limit: 20000 
  };

  const result = {
    today: { transaksi: stats.today.txSet.size, omzet: stats.today.omzet, cash: stats.today.cash, transfer: stats.today.transfer, hutang: stats.today.hutang, produkSales: stats.today.produkSales, lowStock: lowStockCount, pengeluaran: stats.today.pengeluaran },
    month: { transaksi: stats.month.txSet.size, omzet: stats.month.omzet, cash: stats.month.cash, transfer: stats.month.transfer, hutang: stats.month.hutang, produkSales: stats.month.produkSales, lowStock: lowStockCount, pengeluaran: stats.month.pengeluaran },
    all: { transaksi: stats.all.txSet.size, omzet: stats.all.omzet, cash: stats.all.cash, transfer: stats.all.transfer, hutang: stats.all.hutang, produkSales: stats.all.produkSales, lowStock: lowStockCount, pengeluaran: stats.all.pengeluaran },
    performance: stats.performance,
    dbStatus: dbStatus
  };

  setCache('dashboard', result, APP_CONFIG.CACHE_EXPIRE_SHORT);
  return result;
}

/**
 * FUNGSI SETUP: Jalankan ini sekali untuk memperbarui struktur Google Sheets
 */
/**
 * Inisialisasi struktur Google Sheets. 
 * Jalankan ini satu kali dari Editor Apps Script.
 */
function initSheetStructure() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  
  const sheets = [
    {
      name: "Users",
      headers: ["ID User", "Nama", "User Name", "Password", "Role", "Status"],
      defaultData: [[1, "Owner", "admin", "admin123", "Owner", "aktif"]]
    },
    {
      name: "Master-Pelanggan",
      headers: ["ID Pelanggan", "Nama", "Type Customer", "Kontak", "Photo", "Status", "Total Poin", "Total Piutang"] // Menambahkan "Total Piutang"
    },
    {
      name: "Data-Produk",
      headers: ["ID Produk", "Nama Produk", "Satuan", "Harga", "Poin", "Isi", "Stok Saat Ini", "Stok Minimal"],
      defaultData: [
        ["prd-001", "KMK", "Box", 72000, 5, 1, 0]
      ]
    },
    {
      name: "Log-Stok",
      headers: ["Tanggal", "Nama Produk", "Tipe", "Qty", "Keterangan", "Admin", "Saldo Akhir", "Harga Beli", "No. PO"]
    },
    {
      name: "Penjualan",
      headers: ["Tanggal", "No. Nota", "Jenis", "Customer", "Produk", "Qty", "Harga", "Total", "Metode", "Status", "Admin", "Sisa Hutang", "Kembalian"]
    },
    {
      name: "Log-Pembayaran-Hutang",
      headers: ["Tanggal", "Nama", "Nominal", "Metode", "Admin"]
    },
    {
      name: "Log-Klaim-Poin",
      headers: ["Waktu", "Nama", "Periode", "Poin", "Bonus", "Admin"]
    },
    {
      name: "System_Logs",
      headers: ["Waktu", "Level", "Context", "Message", "User", "Details"]
    },
    {
      name: "Settings",
      headers: ["Key", "Value", "Description"]
    },
    {
      name: "galery pagar nusa",
      headers: ["Photo URL", "Label"]
    },
    {
      name: "Log-Pengeluaran",
      headers: ["Waktu", "Kategori", "Keterangan", "Nominal", "Admin", "Metode"]
    },
    {
      name: "Log-Tukar-Cash",
      headers: ["Waktu", "Customer", "Nominal Cash", "Biaya Admin", "Metode Masuk", "Admin"]
    }
  ];

  sheets.forEach(config => {
    let sh = ss.getSheetByName(config.name);
    if (!sh) {
      sh = ss.insertSheet(config.name);
    }

    // Migrasi Data-Produk: Tanggulangi pergeseran data
    if (config.name === "Data-Produk") {
      let lastCol = sh.getLastColumn();
      let lastRow = sh.getLastRow();

      // Perbaikan Migrasi: Pastikan Nama (Col B) tidak tertukar dengan ID (Col A)
      if (lastCol !== 7 && lastRow > 1) {
        const oldData = sh.getRange(2, 1, lastRow - 1, lastCol).getValues();
        const newData = oldData.map((row, i) => {
          let id, nama, satuan, harga, poin, isi, stok;
          let minStok = 0;
          
          // Jika data dari format 5 kolom (Nama, Harga, Poin, MinStok, Stok)
          if (lastCol === 5) {
            nama = row[0]; harga = row[1]; poin = row[2]; stok = row[4];
            id = "prd-" + String(i + 1).padStart(3, '0');
            satuan = getSatuanOtomatis(nama); isi = 1;
          } 
          // Jika data dari format 9 kolom sebelumnya
          else if (lastCol === 9) {
            id = row[0]; nama = row[1]; harga = row[2]; satuan = row[4]; isi = row[5]; poin = row[6]; stok = row[8];
          }
          // Fallback umum
          else {
            id = (String(row[0]).startsWith('prd-')) ? row[0] : "prd-" + String(i + 1).padStart(3, '0');
            nama = (id === row[0]) ? (row[1] || "Produk " + (i+1)) : row[0];
            satuan = row[2] || getSatuanOtomatis(nama);
            harga = row[3] || 0; poin = row[4] || 0; isi = row[5] || 1; stok = row[6] || 0; minStok = row[7] || 0;
          }

          return [id, nama, satuan, harga, poin, isi, stok, minStok];
        });
        
        sh.clear();
        sh.getRange(1, 1, 1, config.headers.length).setValues([config.headers]);
        sh.getRange(2, 1, newData.length, 8).setValues(newData);
      }
    }

    sh.getRange(1, 1, 1, config.headers.length).setValues([config.headers])
      .setFontWeight("bold")
      .setBackground("#f3f3f3");
    
    // Tambahkan akun admin default jika sheet Users baru dibuat atau masih kosong
    if (config.defaultData && sh.getLastRow() === 1) {
      sh.getRange(2, 1, config.defaultData.length, config.defaultData[0].length).setValues(config.defaultData);
    }
  });

  const shCust = ss.getSheetByName("Master-Pelanggan");
  if (shCust) {
    const lastRow = shCust.getLastRow();
    if (lastRow > 1) {
      // 1. Pastikan Status terisi 'aktif' jika kosong
      const statusRange = shCust.getRange(2, 6, lastRow - 1, 1);
      const statusValues = statusRange.getValues().map(r => [r[0] || "aktif"]);
      statusRange.setValues(statusValues);
      
      // 2. Sinkronisasi Poin (Hanya dijalankan jika ada data)
      syncAllCustomerPoints();
    }
  }

  // Pastikan Log-Stok memiliki kolom Harga Beli (Kolom H) dan No. PO (Kolom I)
  let logSheet = ss.getSheetByName("Log-Stok");
  if (logSheet && logSheet.getLastColumn() < 8) {
    logSheet.getRange(1, 8).setValue("Harga Beli").setFontWeight("bold").setBackground("#f3f3f3");
  }
  if (logSheet && logSheet.getLastColumn() < 9) {
    logSheet.getRange(1, 9).setValue("No. PO").setFontWeight("bold").setBackground("#f3f3f3");
  }

  return "Struktur Database Berhasil Diperbarui!";
}

/**
 * Mengambil rincian PO berdasarkan nomor PO
 */
function getPoDetails(noPo) {
  const sh = getSheet('Log-Stok'); if (!sh) return [];
  const data = sh.getDataRange().getValues();
  const items = [];
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][8]) === String(noPo)) {
      items.push({ nama: data[i][1], qty: data[i][3], harga: data[i][7] });
    }
  }
  return items;
}

function getLastPurchasePrice(produkNama) {
  const sh = getSheet('Log-Stok');
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return 0;
  const data = sh.getRange(2, 1, lastRow - 1, 9).getValues();
  for (let i = data.length - 1; i >= 0; i--) {
    if (String(data[i][1]).trim() === String(produkNama).trim() && data[i][7] > 0) {
      return data[i][7];
    }
  }
  return 0;
}

/**
 * Menghasilkan Nomor PO otomatis
 */
function generateNoPo() {
  try {
    const sh = getSheet('Log-Stok');
    if (!sh) return "PO-" + Utilities.formatDate(new Date(), "GMT+7", "yyyyMMdd") + "-001";
    
    const lastRow = sh.getLastRow();
    const date = new Date();
    const dateStr = Utilities.formatDate(date, "GMT+7", "yyyyMMdd");
    const monthStr = Utilities.formatDate(date, "GMT+7", "yyyyMM");
    let counter = 1;

    if (lastRow > 1) {
      // Cek apakah kolom I (9) tersedia, jika tidak kembalikan nomor awal
      if (sh.getLastColumn() < 9) {
        return "PO-" + dateStr + "-001";
      }
      
      const data = sh.getRange(2, 9, lastRow - 1, 1).getValues();
      let lastNoPo = "";
      for (let i = data.length - 1; i >= 0; i--) {
        if (data[i][0] && String(data[i][0]).startsWith("PO-")) {
          lastNoPo = String(data[i][0]);
          break;
        }
      }
      if (lastNoPo) {
        const parts = lastNoPo.split('-');
        if (parts.length === 3 && parts[1].length >= 6) {
          const lastMonth = parts[1].substring(0, 6); // Ambil YYYYMM
          if (lastMonth === monthStr) { counter = parseInt(parts[2], 10) + 1; }
        }
      }
    }
    return "PO-" + dateStr + "-" + counter.toString().padStart(3, '0');
  } catch (e) {
    return "PO-" + Utilities.formatDate(new Date(), "GMT+7", "yyyyMMdd") + "-001";
  }
}

/**
 * Helper untuk menentukan satuan produk secara otomatis berdasarkan nama.
 */
function getSatuanOtomatis(nama) {
  const n = String(nama).toLowerCase();
  if (n.includes('rokok')) return 'Bks';
  const listBox = ['kmk', 'ko', 'turkey', 'jamu'];
  if (listBox.some(item => n.includes(item))) return 'Box';
  return 'Box'; 
}

/**
 * Simpan atau Update Master Produk
 */
function saveMasterProduk(oldName, data) {
  if (!hasElevatedAccess(data.admin)) throw new Error("Akses Ditolak!");
  const sh = getSheet('Data-Produk');
  const values = sh.getDataRange().getValues();
  
  if (oldName) {
    for (let i = 1; i < values.length; i++) {
      if (values[i][1] === oldName) {
        // Update: Nama(B), Satuan(C), Harga(D), Poin(E)
        const satuan = getSatuanOtomatis(data.nama);
        sh.getRange(i + 1, 2).setValue(data.nama);
        sh.getRange(i + 1, 3).setValue(satuan);
        sh.getRange(i + 1, 4).setValue(data.harga);
        sh.getRange(i + 1, 5).setValue(data.poin);
        sh.getRange(i + 1, 8).setValue(data.minStok);
        return { message: "Produk " + data.nama + " berhasil diperbarui!" };
      }
    }
  } else {
    // Generate ID prd-001
    let lastIdNum = 0;
    if (values.length > 1) {
      const lastId = String(values[values.length - 1][0]);
      const parts = lastId.split('-');
      if (parts.length === 2) lastIdNum = parseInt(parts[1]);
    }
    const newId = "prd-" + String(lastIdNum + 1).padStart(3, '0');
    const satuan = getSatuanOtomatis(data.nama);
    const initialStock = Number(data.stokAwal) || 0;

    // Layout Baru: ID, Nama, Satuan, HargaBox, Poin, Isi, Stok, MinStok
    sh.appendRow([newId, data.nama, satuan, data.harga, data.poin, 1, initialStock, data.minStok]);
    
    // Jika ada stok awal, catat ke log stok
    if (initialStock !== 0) {
      const shLog = getSheet('Log-Stok');
      // Sesuaikan ke 9 kolom
      shLog.appendRow([new Date(), data.nama, 'Opname', initialStock, 'Input Stok Awal Barang Baru', data.admin, initialStock, null, null]);
    }
    return { message: "Produk baru berhasil ditambahkan!" };
  }
}

/**
 * Hapus Master Produk
 */
function deleteMasterProduk(nama, admin) {
  if (!hasElevatedAccess(admin)) throw new Error("Akses Ditolak!");
  const sh = getSheet('Data-Produk');
  const values = sh.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (values[i][1] === nama) {
      sh.deleteRow(i + 1);
      return { message: "Produk berhasil dihapus." };
    }
  }
  throw new Error("Produk tidak ditemukan.");
}

/**
 * Mengambil data Log Stok untuk tabel manajemen
 */
function getStockLogs() {
  const sh = getSheet('Log-Stok');
  if (!sh) return [];
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  const data = sh.getRange(2, 1, lastRow - 1, 9).getValues();
  return data.map((r, i) => ({
    tanggal: r[0] instanceof Date ? Utilities.formatDate(r[0], "GMT+7", "dd/MM/yyyy HH:mm") : String(r[0]),
    produk: r[1],
    tipe: r[2],
    qty: r[3],
    keterangan: r[4],
    admin: r[5],
    saldo: r[6],
    hargaBeli: r[7],
    noPo: r[8],
    rowIndex: i + 2
  })).reverse();
}

/**
 * Input pergerakan stok manual (Masuk, Keluar, Opname)
 */
function saveStockEntry(data) {
  if (!hasElevatedAccess(data.admin)) {
    throw new Error("Akses Ditolak: Hanya Admin/Owner yang bisa mengelola stok.");
  }
  const success = updateProductStock(data.produk, data.qty, data.tipe, data.keterangan, data.admin);
  if (!success) throw new Error("Gagal: Produk tidak ditemukan.");
  return { success: true, message: "Perubahan stok " + data.produk + " berhasil dicatat." };
}

function getTagihanData(startDateStr, endDateStr) {
  const sh = getSheet('Penjualan');
  if (!sh) return [];
  const rawData = sh.getDataRange().getValues();
  const data = rawData.length > 1 ? rawData.slice(1) : [];
  
  const startDate = startDateStr ? new Date(startDateStr) : null;
  const endDate = endDateStr ? new Date(endDateStr) : null;
  if (endDate) endDate.setHours(23, 59, 59, 999);
  
  // Ambil data kontak dari Master-Pelanggan
  const shC = getSheet('Master-Pelanggan');
  const dataC = shC.getDataRange().getValues();
  dataC.shift();
  const contactMap = {};
  dataC.forEach(c => { if(c[1]) contactMap[String(c[1]).trim()] = c[3]; }); // Nama -> Kontak (Di-trim agar akurat)

  const hutangMap = {};
  
  data.forEach(r => {
    if (!r[0]) return;
    const rowDate = safeParseDate(r[0]);
    if (isNaN(rowDate.getTime())) return;

    const sisaHutang = getSisaHutangValue(r);
    const status = String(r[9] || "").trim();

    if (status === 'Belum Lunas' && sisaHutang > 0) { // Hanya proses jika status 'Belum Lunas' DAN sisa hutang > 0
      // Filter Tanggal
      if (startDate && rowDate.getTime() < startDate.getTime()) return;
      if (endDate && rowDate.getTime() > endDate.getTime()) return;

      const dateFormatted = Utilities.formatDate(rowDate, "GMT+7", "dd/MM/yyyy");
      const key = r[3] ? String(r[3]).trim() : ""; // Gunakan Nama Customer yang di-trim sebagai Key
      
      if (!hutangMap[key]) {
        hutangMap[key] = {
          nota: "Akumulasi",
          nama: key,
          // Kita simpan tanggal nota tertua sebagai acuan
          tanggal: dateFormatted, 
          total: 0,
          rincian: [],
          Kontak: contactMap[key] || "",
          notaList: []
        };
      }
      hutangMap[key].total += sisaHutang;
      if (!hutangMap[key].notaList.includes(r[1])) hutangMap[key].notaList.push(r[1]);
      hutangMap[key].rincian.push(r[4] + " (" + r[5] + ") [" + r[1] + "]"); // Tambahkan info Qty dan nota di rincian
    }
  });
  
  return Object.values(hutangMap).filter(customer => customer.total > 0); // Pastikan hanya customer dengan total piutang > 0 yang dikembalikan
}

function updateStatusBayar(nama, nominalBayar, metode, activeUser) {
  if (!hasElevatedAccess(activeUser)) {
    throw new Error("Akses Ditolak: Kasir tidak diperbolehkan melakukan pelunasan hutang customer.");
  }
  const sh = getSheet('Penjualan');
  const data = sh.getDataRange().getValues();
  let sisaBayar = Number(nominalBayar);
  
  for (let i = 1; i < data.length; i++) {
    // Cari baris milik customer tersebut yang statusnya belum lunas
    if (data[i][3] === nama && data[i][9] === 'Belum Lunas' && sisaBayar > 0) {
      const currentSisaRow = getSisaHutangValue(data[i]);
      if (sisaBayar >= currentSisaRow) {
        // Jika bayaran menutup hutang baris ini sepenuhnya
        sh.getRange(i + 1, 10).setValue('Lunas');
        sh.getRange(i + 1, 12).setValue(0);
        sisaBayar -= currentSisaRow;
      } else {
        // Jika bayaran hanya mencicil sebagian baris ini
        sh.getRange(i + 1, 12).setValue(currentSisaRow - sisaBayar);
        sisaBayar = 0;
      }
    }
    if (sisaBayar <= 0) break; 
  }

  // Catat ke Log Pembayaran
  const shLog = getSheet('Log-Pembayaran-Hutang');
  shLog.appendRow([new Date(), nama, nominalBayar, metode, activeUser]);

  return "Pembayaran berhasil diproses.";
}

function getRekapData() {
  SpreadsheetApp.flush(); // Pastikan semua penulisan data sebelumnya sudah selesai diproses
  const sh = getSheet('Penjualan');
  const allData = sh.getDataRange().getValues();
  if (allData.length < 2) return [];
  
  // Ambil data tanpa header dan batasi 500 baris terakhir
  const data = allData.slice(1).slice(-500);
  
  return data.map((r, i) => {
    return {
      tanggal: r[0] instanceof Date ? Utilities.formatDate(r[0], "GMT+7", "dd/MM/yyyy HH:mm") : r[0],
      nota: r[1], jenis: r[2], nama: r[3], produk: r[4], 
      qty: r[5], harga: r[6], total: r[7], bayar: r[8], status: r[9],
      sisa: getSisaHutangValue(r)
    };
  }).reverse(); // Data terbaru di posisi atas
}

function getDetailPenjualanData(startDateStr, endDateStr) {
  SpreadsheetApp.flush();
  const sh = getSheet('Penjualan');
  const allData = sh.getDataRange().getValues();
  if (allData.length < 2) return [];

  const poinMap = getPoinMap();
  
  const startDate = (startDateStr && startDateStr !== "") ? new Date(startDateStr) : null;
  const endDate = (endDateStr && endDateStr !== "") ? new Date(endDateStr) : null;
  if (endDate) endDate.setHours(23, 59, 59, 999);

  // Ambil data (tanpa header)
  let data = allData.slice(1);
  
  // Jika tidak ada filter tanggal, batasi 500 baris terakhir agar aplikasi tetap ringan
  if (!startDate && !endDate) {
    data = data.slice(-500);
  }

  return data
    .filter(r => {
      if (!r[0]) return false;
      const rowDate = r[0] instanceof Date ? r[0] : safeParseDate(r[0]);
      if (isNaN(rowDate.getTime())) return false;

      if (startDate && !isNaN(startDate.getTime()) && rowDate < startDate) return false;
      if (endDate && !isNaN(endDate.getTime()) && rowDate > endDate) return false;
      return true;
    })
    .map((r, i) => {
      const poinPerItem = poinMap[String(r[4]).trim().toLowerCase()] || 0;
      const totalPoin = (Number(r[5]) || 0) * poinPerItem;
      return {
        tanggal: Utilities.formatDate(new Date(r[0]), "GMT+7", "dd/MM/yyyy HH:mm"),
        nota: r[1], jenis: r[2], nama: r[3], produk: r[4], 
        qty: r[5], harga: r[6], total: r[7], bayar: r[8], status: r[9],
        sisa: getSisaHutangValue(r),
        rowIndex: i + 2,
        poin: totalPoin
      };
  }).reverse();
}

/**
 * Helper to get a mapping of product name to points
 */
function getPoinMap() {
  const shP = getSheet('Data-Produk');
  const pData = shP.getDataRange().getValues();
  pData.shift();
  const poinMap = {};
  // MAPPING BARU: Nama Produk (B / Index 1) -> Poin (E / Index 4)
  pData.forEach(p => { if(p[1]) poinMap[String(p[1]).trim().toLowerCase()] = Number(p[4]) || 0; });
  return poinMap;
}

function updateTransaksi(rowIndex, newQty, newHarga, activeUser) {
  if (!hasElevatedAccess(activeUser)) {
    throw new Error("Akses Ditolak: Anda tidak memiliki wewenang untuk mengedit transaksi.");
  }

  const sh = getSheet('Penjualan');
  const rowData = sh.getRange(rowIndex, 1, 1, 12).getValues()[0];
  const produkNama = rowData[4];
  const oldQty = Number(rowData[5]);
  const newTotal = Number(newQty) * Number(newHarga);
  const statusLama = rowData[9];
  
  // Hitung selisih stok: (Stok lama - Stok baru)
  // Jika dulu jual 10, sekarang jadi 8, maka 2 barang harus kembali ke stok (+2)
  const stockAdjustment = oldQty - Number(newQty);
  
  // Update Qty, Harga, Total
  sh.getRange(rowIndex, 6).setValue(newQty);
  sh.getRange(rowIndex, 7).setValue(newHarga);
  sh.getRange(rowIndex, 8).setValue(newTotal);
  
  updateProductStock(produkNama, stockAdjustment, 'Koreksi', 'Edit Transaksi ' + rowData[1], activeUser);

  // Jika status belum lunas, update sisa hutang
  if (statusLama === 'Belum Lunas') {
    sh.getRange(rowIndex, 12).setValue(newTotal);
  }
  
  return "Transaksi berhasil diperbarui.";
}

function loginUser(u, p) {
  try {
    Logger.log("loginUser: Attempting login for user '%s'", u);
    const sh = getSheet('Users');
    if (!sh) throw new Error("Sheet 'Users' tidak ditemukan!");
    
    const data = sh.getDataRange().getValues();
    const inputUser = String(u).trim().toLowerCase();
    const inputPass = String(p).trim();
    Logger.log("loginUser: Input User (trimmed, lowercased): '%s'", inputUser);

    for (let i = 1; i < data.length; i++) {
      var sheetUser = String(data[i][2]).trim().toLowerCase();
      var sheetPass = String(data[i][3]).trim();
      Logger.log("loginUser: Comparing with Sheet User '%s', Sheet Pass '%s'", sheetUser, sheetPass);

      if (sheetUser === inputUser && sheetPass === inputPass) {
        var status = String(data[i][5]).trim().toLowerCase();
        Logger.log("loginUser: User '%s' found. Status: '%s'", inputUser, status);
        if (status !== 'aktif') {
          throw new Error("Akun Anda '" + inputUser + "' sedang dinonaktifkan!");
        }
        return { 
          success: true, 
          user: String(data[i][1]).trim(),
          role: String(data[i][4]).trim() // Kolom E (index 4) adalah Role
        };
      }
    }
    throw new Error("Username atau Password salah!");
  } catch (e) {
    Logger.log("loginUser: Error during login attempt: %s", e.message || e);
    throw e.message || "Terjadi kesalahan server yang tidak diketahui."; // Kirim pesan error asli ke client
  }
}

/**
 * Update data customer di Master-Pelanggan dan sinkronisasi nama di Penjualan.
 */
function updateCustomerData(oldName, newName, jenis, kontak, photo, status, activeUser) {
  if (!hasElevatedAccess(activeUser)) {
    throw new Error("Akses Ditolak: Hanya Owner yang boleh mengubah data Master Customer.");
  }

  const shMaster = getSheet('Master-Pelanggan');
  const dataMaster = shMaster.getDataRange().getValues();
  let found = false;

  // 1. Update di Master-Pelanggan
  for (let i = 1; i < dataMaster.length; i++) {
    if (dataMaster[i][1] === oldName) {
      // Update Kolom Nama(B), Jenis(C), Kontak(D), Photo(E), Status(F)
      shMaster.getRange(i + 1, 2, 1, 5).setValues([[newName.trim(), jenis, "'" + kontak.trim(), photo, status]]);
      found = true;
      break;
    }
  }

  if (!found) throw new Error("Data customer '" + oldName + "' tidak ditemukan.");

  // 2. Jika nama berubah, sinkronisasi histori di sheet Penjualan agar data tetap sinkron
  if (oldName !== newName) {
    const shPenjualan = getSheet('Penjualan');
    const lastRow = shPenjualan.getLastRow();
    if (lastRow > 1) {
      const colCustomer = 4; // Kolom Nama Customer di sheet Penjualan
      const values = shPenjualan.getRange(2, colCustomer, lastRow - 1, 1).getValues();
      const updatedValues = values.map(row => [row[0] === oldName ? newName.trim() : row[0]]);
      shPenjualan.getRange(2, colCustomer, updatedValues.length, 1).setValues(updatedValues);
    }
  }

  return { success: true, message: "Data customer '" + newName + "' berhasil diperbarui!" };
}

/**
 * Hapus data customer dari Master-Pelanggan.
 */
function deleteCustomerData(nama, activeUser) {
  if (!hasElevatedAccess(activeUser)) {
    throw new Error("Akses Ditolak: Hanya Owner yang boleh menghapus data.");
  }

  const sh = getSheet('Master-Pelanggan');
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][1] === nama) {
      sh.deleteRow(i + 1);
      return { success: true, message: "Customer '" + nama + "' berhasil dihapus!" };
    }
  }
  throw new Error("Customer tidak ditemukan.");
}

/**
 * Mengambil riwayat klaim poin dari sheet 'Log-Klaim-Poin'
 */
function getLogKlaimData() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName('Log-Klaim-Poin');
  
  if (!sh) return []; // Jika sheet tidak ada, kembalikan array kosong agar UI tidak error
  
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  
  // Mengambil kolom: Waktu (A), Nama (B), Periode (C), Poin (D), Bonus (E), Admin (F)
  const data = sh.getRange(2, 1, lastRow - 1, 6).getValues();
  const todayStr = Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd");
  
  // Filter baris yang kolom Namanya kosong (mencegah data sampah)
  return data.filter(r => r[1] && String(r[1]).trim() !== "").map((r, i) => {
    const rowDate = r[0] instanceof Date ? r[0] : new Date(r[0]);
    const rowDateStr = !isNaN(rowDate.getTime()) ? Utilities.formatDate(rowDate, "GMT+7", "yyyy-MM-dd") : "";
    return {
    waktu: !isNaN(rowDate.getTime()) ? Utilities.formatDate(rowDate, "GMT+7", "dd/MM/yyyy HH:mm") : String(r[0]),
    nama: r[1],
    periode: String(r[2] || ""),
    poin: r[3],
    bonus: r[4],
    admin: r[5],
    rowIndex: i + 2,
    canEdit: rowDateStr === todayStr
    };
  }).reverse(); // Data terbaru muncul di atas
}

/**
 * Mengambil riwayat pelunasan hutang
 */
function getLogPembayaranHutangData() {
  const sh = getSheet('Log-Pembayaran-Hutang');
  if (!sh) return [];
  
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  
  const data = sh.getRange(2, 1, lastRow - 1, 5).getValues();
  return data
    .filter(r => r[1] && String(r[1]).trim() !== "") // Hanya ambil baris yang ada Nama Customer-nya
    .map(r => ({
      waktu: r[0] instanceof Date ? Utilities.formatDate(r[0], "GMT+7", "dd/MM/yyyy HH:mm") : String(r[0]),
      nama: String(r[1]).trim(),
      nominal: Number(r[2]) || 0,
      metode: String(r[3] || "Cash"),
      admin: String(r[4] || "System")
    })).reverse();
}

/**
 * Mengambil data loyalty berdasarkan akumulasi Qty * Poin Produk
 * Menggunakan logika kumulatif agar sisa poin bulan lalu terbawa ke bulan ini (Rollover).
 */
function getLoyaltyData(periode) {
  const shPenjualan = getSheet('Penjualan');
  const shClaim = getSheet('Log-Klaim-Poin');
  
  const sales = shPenjualan.getDataRange().getValues();
  sales.shift();
  
  const poinMap = getPoinMap();

  const claims = shClaim.getDataRange().getValues();
  claims.shift();

  const loyaltyMap = {};
  
  // Setup range tanggal periode (Optimasi performa dengan objek Date)
  const todayStr = Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd");
  const todayClaims = {};
  const [y, m] = periode.split('-').map(Number);
  const startOfMonth = new Date(y, m - 1, 1);
  const endOfMonth = new Date(y, m, 0, 23, 59, 59);
  
  // 1. Hitung mutasi dari Penjualan
  sales.forEach(r => {
    // Perbaikan: Pastikan parsing tanggal aman dari format Date maupun String manual
    const rowDate = r[0] instanceof Date ? r[0] : safeParseDate(r[0]);
    if (isNaN(rowDate.getTime())) return;
    
    const customer = String(r[3]).trim();
    if (!customer) return;
    
    // Perbaikan: Gunakan trim pada nama produk agar pencocokan poin selalu akurat
    const earned = (Number(r[5]) || 0) * (poinMap[String(r[4]).trim().toLowerCase()] || 0);
    if (earned === 0) return;

    if (!loyaltyMap[customer]) {
      loyaltyMap[customer] = { nama: customer, prevEarned: 0, prevClaimed: 0, currentEarned: 0, currentClaimed: 0, lifetimeClaimed: 0 };
    }

    if (rowDate < startOfMonth) {
      loyaltyMap[customer].prevEarned += earned;
    } else if (rowDate <= endOfMonth) {
      loyaltyMap[customer].currentEarned += earned;
    }
  });

  // 2. Hitung mutasi dari Klaim
  claims.forEach((c, idx) => {
    const rowDate = safeParseDate(c[0]);
    const customer = String(c[1]).trim();
    if (!customer || isNaN(rowDate.getTime())) return;
    
    const amount = Number(c[3]) || 0;
    const rowDateStr = Utilities.formatDate(rowDate, "GMT+7", "yyyy-MM-dd");
    if (rowDateStr === todayStr) todayClaims[customer] = { rowIndex: idx + 2 };

    if (!loyaltyMap[customer]) {
      loyaltyMap[customer] = { nama: customer, prevEarned: 0, prevClaimed: 0, currentEarned: 0, currentClaimed: 0, lifetimeClaimed: 0 };
    }

    loyaltyMap[customer].lifetimeClaimed += amount;
    if (rowDate < startOfMonth) {
      loyaltyMap[customer].prevClaimed += amount;
    } else if (rowDate <= endOfMonth) {
      loyaltyMap[customer].currentClaimed += amount;
    }
  });
  
  return Object.values(loyaltyMap).map(l => {
    const opening = Math.max(0, l.prevEarned - l.prevClaimed);
    const ending = (opening + l.currentEarned) - l.currentClaimed;
    return {
      nama: l.nama,
      openingBalance: Math.round(opening),
      earnedThisMonth: Math.round(l.currentEarned),
      claimedThisMonth: Math.round(l.currentClaimed),
      endingBalance: Math.round(ending),
      lifetimeClaimed: l.lifetimeClaimed,
      todayClaim: todayClaims[l.nama] || null
    };
  }).filter(l => l.openingBalance > 0 || l.earnedThisMonth > 0 || l.lifetimeClaimed > 0);
}

function klaimPoinData(nama, periode, poin, bonus, admin) {
  if (!hasElevatedAccess(admin)) {
    throw new Error("Akses Ditolak: Hanya Owner yang dapat memproses klaim poin.");
  }
  const sh = getSheet('Log-Klaim-Poin');

  // Menghapus validasi duplikasi periode agar satu customer bisa klaim berkali-kali 
  // selama saldo poin masih ada (Partial Claim).
  sh.appendRow([new Date(), nama.trim(), periode.trim(), poin, bonus, admin]);
  
  // UPDATE SNAPSHOT: Kurangi poin
  updateCustomerPointSnapshot(nama, -Math.abs(poin));

  return { success: true, message: "Klaim poin sebesar " + poin + " untuk " + nama + " berhasil dicatat!" };
}

/**
 * Helper untuk memproses tanggal dari spreadsheet secara aman.
 * Mendukung objek Date maupun string (terutama format DD/MM/YYYY).
 */
function safeParseDate(val) {
  if (val instanceof Date) return val;
  if (!val) return new Date(0);
  
  let d = new Date(val);
  if (!isNaN(d.getTime())) return d;
  
  // Tangani format DD/MM/YYYY yang sering muncul dari input manual/copy-paste
  const s = String(val).trim();
  const parts = s.split(/[\/\-\s:]/);
  if (parts.length >= 3) {
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const year = parts[2].length === 2 ? 2000 + parseInt(parts[2], 10) : parseInt(parts[2], 10);
    const hour = parts[3] ? parseInt(parts[3], 10) : 0;
    const min = parts[4] ? parseInt(parts[4], 10) : 0;
    d = new Date(year, month, day, hour, min);
    if (!isNaN(d.getTime())) return d;
  }
  return new Date(0);
}

function updateKlaimPoinData(payload) {
  if (!hasElevatedAccess(payload.admin)) throw new Error("Akses Ditolak!");
  const sh = getSheet('Log-Klaim-Poin');
  const rowIndex = payload.rowIndex;
  const rowData = sh.getRange(rowIndex, 1, 1, 6).getValues()[0];
  
  const rowDate = rowData[0] instanceof Date ? rowData[0] : new Date(rowData[0]);
  const rowDateStr = Utilities.formatDate(rowDate, "GMT+7", "yyyy-MM-dd");
  const todayStr = Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd");

  if (rowDateStr !== todayStr) {
    throw new Error("Maaf, data klaim hanya bisa diedit pada hari yang sama saat input.");
  }
  
  sh.getRange(rowIndex, 4, 1, 2).setValues([[payload.poin, payload.bonus]]);
  return { success: true, message: "Data klaim berhasil diperbarui." };
}

function deleteKlaimPoin(payload) {
  if (!hasElevatedAccess(payload.admin)) throw new Error("Akses Ditolak!");
  const sh = getSheet('Log-Klaim-Poin');
  const rowIndex = payload.rowIndex;
  const rowData = sh.getRange(rowIndex, 1, 1, 6).getValues()[0];
  
  const rowDate = rowData[0] instanceof Date ? rowData[0] : new Date(rowData[0]);
  const rowDateStr = Utilities.formatDate(rowDate, "GMT+7", "yyyy-MM-dd");
  const todayStr = Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd");
  
  if (rowDateStr !== todayStr) {
    throw new Error("Maaf, klaim hanya bisa dibatalkan pada hari yang sama.");
  }
  
  sh.deleteRow(rowIndex);

  // UPDATE SNAPSHOT: Kembalikan poin yang dihapus (Tambah saldo)
  updateCustomerPointSnapshot(rowData[1], Math.abs(rowData[3]));

  return { success: true, message: "Catatan klaim berhasil dihapus. Saldo poin customer telah kembali." };
}

/**
 * Memproses banyak item PO sekaligus ke stok (Optimized Batch Processing)
 */
function bulkSaveStockPo(items, admin, noPo, isEdit, originalDate) {
  if (!hasElevatedAccess(admin)) throw new Error("Akses Ditolak!");
  
  const shP = getSheet('Data-Produk');
  const shL = getSheet('Log-Stok');
  
  // --- LANGKAH 1: JIKA MODE EDIT, REVERT STOK LAMA & HAPUS LOG LAMA ---
  if (isEdit) {
    let dataL = shL.getDataRange().getValues();
    // Berjalan mundur saat menghapus baris agar indeks tidak berantakan
    for (let i = dataL.length - 1; i >= 1; i--) {
      if (String(dataL[i][8]) === String(noPo)) {
        let oldProd = dataL[i][1];
        let oldQty = Number(dataL[i][3]) || 0;
        
        // Revert stok di Data-Produk
        let products = shP.getDataRange().getValues();
        for (let j = 1; j < products.length; j++) {
          if (products[j][1] === oldProd) {
            shP.getRange(j + 1, 7).setValue(Number(products[j][6]) - oldQty);
            break;
          }
        }
        // Hapus baris log lama
        shL.deleteRow(i + 1);
      }
    }
  }

  // --- LANGKAH 2: CATAT DATA PO BARU (RE-APPLY) ---
  const dataP = shP.getDataRange().getValues();
  let logs = [];
  let entryDate = isEdit ? originalDate : new Date();

  items.forEach(item => {
    for (let i = 1; i < dataP.length; i++) {
      if (String(dataP[i][1]).trim() === String(item.nama).trim()) {
        let oldStok = Number(dataP[i][6]) || 0;
        let newStok = oldStok + Number(item.qty);
        dataP[i][6] = newStok;
        logs.push([entryDate, item.nama, 'Masuk', item.qty, 'PO Supplier' + (isEdit ? ' (Edited)' : ''), admin, newStok, item.harga, noPo]);
        break;
      }
    }
  });

  // Perbaikan: Gunakan panjang array kolom (dataP[0].length) agar otomatis 8 kolom sesuai header baru
  shP.getRange(1, 1, dataP.length, dataP[0].length).setValues(dataP);
  if (logs.length > 0) {
    shL.getRange(shL.getLastRow() + 1, 1, logs.length, 9).setValues(logs);
  }

  return { success: true, message: items.length + " produk berhasil masuk ke stok gudang!" };
}

/**
 * Mendaftarkan user baru ke sistem dengan status 'nonaktif'
 */
function registerNewUser(fullName, username, password) {
  const sh = getSheet('Users');
  const data = sh.getDataRange().getValues();
  
  // Cek apakah username sudah ada
  const lowerUser = username.trim().toLowerCase();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][2]).trim().toLowerCase() === lowerUser) {
      throw new Error("Username '" + username + "' sudah digunakan. Silahkan pilih yang lain.");
    }
  }
  
  const lastId = data.length > 1 ? (Number(data[data.length-1][0]) || 0) : 0;
  const newId = lastId + 1;
  
  sh.appendRow([
    newId,
    fullName.trim(),
    lowerUser,
    password.trim(),
    'Kasir', // Role default untuk pendaftaran mandiri
    'nonaktif' // Akun tidak bisa digunakan sebelum di-aktifkan oleh Owner
  ]);
  
  return { success: true, message: "Pendaftaran berhasil! Silahkan hubungi Owner untuk aktivasi akun Anda." };
}

/**
 * Memperbarui baris log stok dan menyesuaikan saldo produk terkait
 */
function updateStokLog(rowIndex, newQty, newKet, admin) {
  if (!hasElevatedAccess(admin)) throw new Error("Akses Ditolak!");
  const sh = getSheet('Log-Stok');
  const rowData = sh.getRange(rowIndex, 1, 1, 9).getValues()[0];
  const produk = rowData[1];
  const oldQty = Number(rowData[3]);
  const tipe = rowData[2];
  
  const diff = Number(newQty) - oldQty;
  
  sh.getRange(rowIndex, 4).setValue(newQty);
  sh.getRange(rowIndex, 5).setValue(newKet);
  
  if (tipe === 'Opname') {
    updateProductStock(produk, newQty, 'Opname', 'Koreksi Opname: ' + newKet, admin);
  } else {
    updateProductStock(produk, diff, 'Koreksi', 'Edit Log: ' + newKet, admin);
  }
  return { success: true, message: "Log berhasil diperbarui dan stok disesuaikan." };
}

/**
 * Mencatat error ke sheet System_Logs secara otomatis.
 */
function logErrorToSheet(error, context) {
  try {
    const sh = getSheet('System_Logs');
    const user = "System"; // Bisa diimprovisasi dengan mengambil data user aktif jika tersedia
    
    const msg = error ? (error.message || String(error)) : "Unknown Error (Null/Undefined)";
    const stack = (error && error.stack) ? error.stack : "No stack trace";

    sh.appendRow([
      new Date(), 
      "ERROR", 
      context, 
      msg, 
      user, 
      stack
    ]);
  } catch (e) {
    console.error("Critical Failure in Logging:", e);
  }
}

/**
 * Validasi skema data sederhana sebelum diproses.
 */
function validatePayload(entity, payload) {
  if (!payload) throw new Error("Payload data kosong.");
  
  if (entity === 'penjualan') {
    if (!payload.customerNama) throw new Error("Nama customer wajib diisi.");
    if (!payload.items || payload.items.length === 0) throw new Error("Keranjang belanja tidak boleh kosong.");
    payload.items.forEach(it => {
      if (it.qty <= 0) throw new Error("Qty produk " + it.nama + " tidak valid.");
    });
  }
}

/**
 * Manajemen Pengaturan Aplikasi
 */
function getSettingsData() {
  const sh = getSheet('Settings');
  const data = sh.getDataRange().getValues();
  const settings = {};
  // Default fallback jika kosong
  settings.shop_name = "MS Pagar Nusa";
  settings.shop_address = "Jln. Sukamulya No. 59 Bandung";
  settings.shop_wa = "628123456789";
  settings.receipt_footer = "Hatur Nuhun";

  if (data.length > 1) {
    data.slice(1).forEach(r => { if(r[0]) settings[r[0]] = r[1]; });
  }
  return settings;
}

function saveSettingsData(payload, admin) {
  if (!hasElevatedAccess(admin)) throw new Error("Akses Ditolak!");
  const sh = getSheet('Settings');
  sh.clearContents();
  const rows = [["Key", "Value", "Description"]];
  Object.keys(payload).forEach(key => {
    if (key !== 'admin') rows.push([key, payload[key], ""]);
  });
  sh.getRange(1, 1, rows.length, 3).setValues(rows);
  return { success: true, message: "Pengaturan berhasil diperbarui." };
}

/**
 * Manajemen User untuk Halaman Setting
 */
function getUsersListData() {
  const sh = getSheet('Users');
  const data = sh.getDataRange().getValues();
  data.shift();
  return data.map(r => ({
    id: r[0],
    nama: r[1],
    username: r[2],
    role: r[4],
    status: r[5]
  }));
}

function updateUserStatus(id, status, admin) {
  if (!hasElevatedAccess(admin)) throw new Error("Akses Ditolak!");
  const sh = getSheet('Users');
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) {
      // PENGAMAN: Mencegah Admin/Owner menonaktifkan akun sendiri
      if (String(data[i][1]).trim() === admin.trim() && status !== 'aktif') {
        throw new Error("Demi keamanan, Anda tidak diperbolehkan menonaktifkan akun Anda sendiri.");
      }
      
      sh.getRange(i + 1, 6).setValue(status);
      return { success: true, message: "Status user " + data[i][1] + " diubah menjadi " + status };
    }
  }
  throw new Error("User tidak ditemukan.");
}

/**
 * Mengambil data pengeluaran operasional
 */
function getExpensesData(startDateStr, endDateStr) {
  const sh = getSheet('Log-Pengeluaran');
  if (!sh) return [];
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  
  const data = sh.getRange(2, 1, lastRow - 1, 6).getValues();
  const startDate = startDateStr ? new Date(startDateStr) : null;
  const endDate = endDateStr ? new Date(endDateStr) : null;
  if (endDate) endDate.setHours(23, 59, 59, 999);

  return data
    .filter(r => {
      const rowDate = new Date(r[0]);
      if (startDate && rowDate < startDate) return false;
      if (endDate && rowDate > endDate) return false;
      return true;
    })
    .map((r, i) => ({
      waktu: r[0] instanceof Date ? Utilities.formatDate(r[0], "GMT+7", "dd/MM/yyyy HH:mm") : String(r[0]),
      kategori: r[1],
      keterangan: r[2],
      nominal: Number(r[3]) || 0,
      admin: r[4],
      metode: r[5] || "Cash",
      rowIndex: i + 2
    })).reverse();
}

function saveExpense(data) {
  if (!hasElevatedAccess(data.admin)) throw new Error("Akses Ditolak!");
  const sh = getSheet('Log-Pengeluaran');
  sh.appendRow([new Date(), data.kategori, data.keterangan, data.nominal, data.admin, data.metode]);
  return { success: true, message: "Pengeluaran " + data.kategori + " berhasil dicatat!" };
}

function updateExpense(payload) {
  if (!hasElevatedAccess(payload.admin)) throw new Error("Akses Ditolak!");
  const sh = getSheet('Log-Pengeluaran');
  // Update Kategori, Keterangan, Nominal, dan Metode (Kolom B, C, D, F)
  // E (Admin) dilewati agar admin penginput asli tetap tercatat, atau diupdate jika mau.
  sh.getRange(payload.rowIndex, 2).setValue(payload.kategori);
  sh.getRange(payload.rowIndex, 3).setValue(payload.keterangan);
  sh.getRange(payload.rowIndex, 4).setValue(payload.nominal);
  sh.getRange(payload.rowIndex, 6).setValue(payload.metode);
  return { success: true, message: "Pengeluaran berhasil diperbarui." };
}

function deleteExpense(rowIndex, admin) {
  if (!hasElevatedAccess(admin)) throw new Error("Akses Ditolak!");
  const sh = getSheet('Log-Pengeluaran');
  sh.deleteRow(rowIndex);
  return { success: true, message: "Catatan pengeluaran berhasil dihapus." };
}

/**
 * Manajemen Fitur Tukar Cash
 */
function getTukarCashData(startDateStr, endDateStr) {
  const sh = getSheet('Log-Tukar-Cash');
  if (!sh) return [];
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  
  const data = sh.getRange(2, 1, lastRow - 1, 6).getValues();
  const startDate = startDateStr ? new Date(startDateStr) : null;
  const endDate = endDateStr ? new Date(endDateStr) : null;
  if (endDate) endDate.setHours(23, 59, 59, 999);

  return data
    .filter(r => {
      const rowDate = new Date(r[0]);
      if (startDate && rowDate < startDate) return false;
      if (endDate && rowDate > endDate) return false;
      return true;
    })
    .map((r, i) => ({
      waktu: r[0] instanceof Date ? Utilities.formatDate(r[0], "GMT+7", "dd/MM/yyyy HH:mm") : String(r[0]),
      customer: r[1],
      nominal: Number(r[2]) || 0,
      fee: Number(r[3]) || 0,
      metode: r[4] || "Transfer",
      admin: r[5],
      rowIndex: i + 2
    })).reverse();
}

function saveTukarCash(data) {
  const sh = getSheet('Log-Tukar-Cash');
  sh.appendRow([new Date(), data.customer, data.nominal, data.fee, data.metode, data.admin]);
  return { success: true, message: "Tukar Cash untuk " + data.customer + " berhasil dicatat!" };
}

function updateTukarCash(payload) {
  if (!hasElevatedAccess(payload.admin)) throw new Error("Akses Ditolak!");
  const sh = getSheet('Log-Tukar-Cash');
  sh.getRange(payload.rowIndex, 2, 1, 4).setValues([[payload.customer, payload.nominal, payload.fee, payload.metode]]);
  return { success: true, message: "Data tukar cash berhasil diperbarui." };
}

function deleteTukarCash(rowIndex, admin) {
  if (!hasElevatedAccess(admin)) throw new Error("Akses Ditolak!");
  const sh = getSheet('Log-Tukar-Cash');
  sh.deleteRow(rowIndex);
  return { success: true, message: "Catatan tukar cash berhasil dihapus." };
}

/**
 * Placeholder untuk menghindari error jika ada trigger yang mencari fungsi ini.
 */
function myFunction() {
  console.warn("Fungsi 'myFunction' dipanggil. Jika ini berasal dari trigger, silakan hapus trigger tersebut di menu 'Triggers' pada Editor Apps Script.");
}