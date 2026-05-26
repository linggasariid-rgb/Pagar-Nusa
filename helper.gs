function getSheet(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(name);
  if (!sh) {
    throw new Error("Sheet '" + name + "' tidak ditemukan! Silakan periksa apakah nama sheet di Google Sheet Anda sudah benar (perhatikan huruf besar/kecil dan spasi).");
  }
  return sh;
}