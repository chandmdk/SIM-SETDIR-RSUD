export interface AppsScriptFile {
  id: string;
  filename: string;
  language: 'javascript' | 'html' | 'markdown';
  title: string;
  purpose: string;
  code: string;
}

export const APPS_SCRIPT_FILES: AppsScriptFile[] = [
  {
    id: 'code-gs',
    filename: 'Code.gs',
    language: 'javascript',
    title: 'Backend Utama, Autentikasi RBAC, Auto-Seed 25 Data RSUD & API Web App (Code.gs)',
    purpose:
      'Menangani Web App HtmlService, login Username & Password berbasis tab Users_HakAkses (tanpa hash agar Sekretaris mudah membantu reset lupa password), sesi server-side CacheService, auto-deteksi sheet + pemuat otomatis 25 data riil RSUD jika sheet kosong, validasi berjenjang 5 tingkat ketat per ruang lingkup, arsip digital, dan inisialisasi 7 tab Google Sheets.',
    code: `/**
 * SIM-SETDIR RSUD — Google Apps Script Backend Lengkap (Code.gs)
 * Kompatibel langsung dengan struktur kolom "Form Responses 1" RSUD + 6 Tab Pendukung:
 * 1. Auto-deteksi sheet utama ("Form Responses 1", "Jawaban Formulir 1", atau scan header)
 * 2. Auto-Seed 25 data riil RSUD + 7 Arsip Digital jika sheet utama masih kosong (tidak lagi tampil 0!)
 * 3. Login Username & Password via tab terproteksi "Users_HakAkses" (tanpa hash agar Sekretaris mudah reset)
 * 4. Sesi token server-side melalui CacheService + pembatasan hak akses ketat per Unit / Bidang / Peran
 * 5. Input Kendala & Kebutuhan langsung dari Web App, Validasi 5 Tingkat, Arsip Digital, Notifikasi & Backup Drive
 */

const CONFIG = {
  APP_NAME: 'SIM-SETDIR RSUD',
  MAIN_SHEET: 'Form Responses 1',
  USERS_SHEET: 'Users_HakAkses',
  ARCHIVE_SHEET: 'Arsip_Dokumen',
  NOTIF_SHEET: 'Log_Notifikasi',
  AUDIT_SHEET: 'Log_Validasi',
  BACKUP_SHEET: 'Log_Backup',
  MASTER_SHEET: 'Master_Unit_Pejabat',
  ARCHIVE_FOLDER_NAME: 'SIM-SETDIR_Arsip_Digital',
  BACKUP_FOLDER_NAME: 'SIM-SETDIR_Auto_Backup',
  SESSION_TTL_SECONDS: 21600, // 6 jam sesi aktif di CacheService
  SECRETARY_EMAIL: 'sekretaris.direktur@rsud.go.id',
  DIRECTOR_EMAIL: 'direktur@rsud.go.id',
  WHATSAPP_WEBHOOK_URL: '' // Opsional: isi endpoint Fonnte / Wablas / Gateway internal RS
};

/**
 * Entry point Web App Google Apps Script
 */
function doGet() {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('SIM-SETDIR RSUD — Dashboard Koordinasi Eksekutif')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Deteksi otomatis sheet sumber laporan unit agar tidak tampil 0 data
 */
function findMainSheet_(ss) {
  const candidates = [CONFIG.MAIN_SHEET, 'Jawaban Formulir 1', 'Pengajuan_Unit'];
  for (let i = 0; i < candidates.length; i++) {
    const s = ss.getSheetByName(candidates[i]);
    if (s) return s;
  }

  const allSheets = ss.getSheets();
  const systemSheets = [
    CONFIG.USERS_SHEET, CONFIG.ARCHIVE_SHEET, CONFIG.NOTIF_SHEET,
    CONFIG.AUDIT_SHEET, CONFIG.BACKUP_SHEET, CONFIG.MASTER_SHEET
  ];

  for (let i = 0; i < allSheets.length; i++) {
    const s = allSheets[i];
    if (systemSheets.indexOf(s.getName()) !== -1) continue;
    if (s.getLastRow() >= 1 && s.getLastColumn() >= 5) {
      const headers = s.getRange(1, 1, 1, Math.min(12, s.getLastColumn())).getValues()[0]
        .map(h => String(h || '').toLowerCase());
      const joined = headers.join(' | ');
      if (
        joined.indexOf('instalasi') !== -1 ||
        joined.indexOf('kendala') !== -1 ||
        joined.indexOf('kebutuhan') !== -1
      ) {
        return s;
      }
    }
  }
  return allSheets[0];
}

const MAIN_SHEET_HEADERS_ = [
  'Timestamp', 'Nama', 'Tanggal', 'Jabatan', 'Asal Instalasi',
  'Kendala', 'Kebutuhan', 'Nama Kasi', 'Masukan Kasi', 'Nama Kabid', 'Masukan Kabid',
  'ID_Tiket', 'Bidang_Pembina', 'Kategori_Kendala', 'Prioritas',
  'Target_Anggaran', 'Status_Tahap', 'Catatan_Sekretaris', 'Keputusan_Direktur', 'Disposisi_Direktur',
  'Arah_Direktur'
];

const MAIN_COLUMN_WIDTHS_ = [
  135, 150, 95, 165, 190,
  260, 260, 155, 225, 155, 225,
  110, 215, 145, 95,
  155, 165, 225, 175, 225,
  150
];

const VALID_NEW_BIDANG_ = [
  'Bidang Pelayanan Kesehatan',
  'Bidang Sarana Prasarana dan SDM',
  'Bagian Tata Usaha'
];

/**
 * Perbaikan & perapian otomatis (idempoten, tidak menghapus data):
 * 1. Memulihkan seluruh 21 judul kolom A1:U1 jika ada yang kosong + Freeze Row 1
 * 2. Menyelaraskan kolom M (Bidang_Pembina) dari nama lama ke 3 Bidang/Bagian baru via Master_Unit_Pejabat
 * 3. Mengisi otomatis kolom U (Arah_Direktur) sesuai Status_Tahap jika masih kosong
 * 4. Mengatur lebar 21 kolom proporsional + WrapStrategy.CLIP agar teks tidak meluber
 */
function repairAndFormatMainSheet_(ss) {
  const main = findMainSheet_(ss);

  // 1. Pulihkan seluruh 21 header A1:U1 apabila ada satu pun sel judul yang kosong
  let restoredHeaders = 0;
  if (main.getLastRow() === 0) {
    main.getRange(1, 1, 1, MAIN_SHEET_HEADERS_.length).setValues([MAIN_SHEET_HEADERS_]);
    restoredHeaders = MAIN_SHEET_HEADERS_.length;
  } else {
    const curHeaders = main.getRange(1, 1, 1, MAIN_SHEET_HEADERS_.length).getValues()[0];
    let headerChanged = false;
    const mergedHeaders = MAIN_SHEET_HEADERS_.map((canonical, idx) => {
      const existing = String(curHeaders[idx] || '').trim();
      if (!existing) {
        restoredHeaders++;
        headerChanged = true;
        return canonical;
      }
      return existing;
    });
    if (headerChanged) {
      main.getRange(1, 1, 1, MAIN_SHEET_HEADERS_.length).setValues([mergedHeaders]);
    }
  }

  // Seragamkan gaya baris judul A1:U1 & bekukan baris 1
  const headerRange = main.getRange(1, 1, 1, MAIN_SHEET_HEADERS_.length);
  headerRange
    .setFontWeight('bold')
    .setFontColor('#1E2F2D')
    .setBackground('#EDF2F1')
    .setVerticalAlignment('middle')
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  main.setRowHeight(1, 30);
  main.setFrozenRows(1);

  // 2. Bangun peta unit -> Bidang/Bagian baru dari Master_Unit_Pejabat
  const masterMap = {};
  const masterUnits = readMasterUnits_(ss);
  masterUnits.forEach(u => {
    const key = normalizeUnitName_(u.instalasi).toLowerCase();
    if (key && u.bidang) masterMap[key] = u.bidang;
    const rawKey = String(u.instalasi || '').trim().toLowerCase();
    if (rawKey && u.bidang) masterMap[rawKey] = u.bidang;
  });

  // 3. Migrasikan kolom M (Bidang_Pembina) & isi kolom U (Arah_Direktur) untuk seluruh baris data
  const lastRow = main.getLastRow();
  let migratedBidangCount = 0;
  let filledArahCount = 0;
  let totalRows = 0;

  if (lastRow >= 2) {
    totalRows = lastRow - 1;
    const data = main.getRange(2, 1, totalRows, MAIN_SHEET_HEADERS_.length).getValues();
    const bidangCol = [];
    const arahCol = [];

    data.forEach(r => {
      const hasContent = Boolean(r[1] || r[4] || r[5] || r[6] || r[11]);
      const instRaw = String(r[4] || '').trim();
      const instNorm = normalizeUnitName_(instRaw);
      const curBidang = String(r[12] || '').trim();
      const curStage = String(r[16] || '').trim().toUpperCase();
      const curArah = String(r[20] || '').trim().toUpperCase();

      let nextBidang = curBidang;
      if (hasContent && VALID_NEW_BIDANG_.indexOf(curBidang) === -1) {
        const mapped =
          masterMap[instNorm.toLowerCase()] ||
          masterMap[instRaw.toLowerCase()] ||
          inferBidang_(instNorm || instRaw);
        nextBidang = mapped;
        migratedBidangCount++;
      }
      bidangCol.push([nextBidang]);

      let nextArah = curArah;
      if (
        hasContent &&
        curArah !== 'BELUM_DITENTUKAN' &&
        curArah !== 'PERLU_KEPUTUSAN' &&
        curArah !== 'CUKUP_DIKETAHUI'
      ) {
        nextArah = curStage === 'SELESAI'
          ? 'CUKUP_DIKETAHUI'
          : (curStage === 'VERIFIKASI_SEKRETARIS' || curStage === 'DISPOSISI_DIREKTUR')
            ? 'PERLU_KEPUTUSAN'
            : 'BELUM_DITENTUKAN';
        filledArahCount++;
      }
      arahCol.push([nextArah]);
    });

    if (migratedBidangCount > 0) {
      main.getRange(2, 13, totalRows, 1).setValues(bidangCol);
    }
    if (filledArahCount > 0) {
      main.getRange(2, 21, totalRows, 1).setValues(arahCol);
    }

    // 4. Terapkan Clip & perataan vertikal pada seluruh area data A2:U agar teks tidak meluber
    main.getRange(2, 1, totalRows, MAIN_SHEET_HEADERS_.length)
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP)
      .setVerticalAlignment('middle');
  }

  // 5. Atur lebar 21 kolom secara proporsional
  MAIN_COLUMN_WIDTHS_.forEach((w, idx) => {
    try {
      main.setColumnWidth(idx + 1, w);
    } catch (e) {}
  });

  // 6. Rapikan pula baris judul & mode Clip pada 6 tab pendamping
  [
    CONFIG.USERS_SHEET,
    CONFIG.ARCHIVE_SHEET,
    CONFIG.NOTIF_SHEET,
    CONFIG.AUDIT_SHEET,
    CONFIG.BACKUP_SHEET,
    CONFIG.MASTER_SHEET
  ].forEach(sheetName => {
    const sh = ss.getSheetByName(sheetName);
    if (!sh || sh.getLastRow() < 1 || sh.getLastColumn() < 1) return;
    try {
      sh.getRange(1, 1, 1, sh.getLastColumn())
        .setFontWeight('bold')
        .setFontColor('#1E2F2D')
        .setBackground('#EDF2F1')
        .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
      sh.setFrozenRows(1);
      if (sh.getLastRow() >= 2) {
        sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn())
          .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
      }
    } catch (e) {}
  });

  return {
    sheetName: main.getName(),
    restoredHeaders: restoredHeaders,
    migratedBidangCount: migratedBidangCount,
    filledArahCount: filledArahCount,
    totalRows: totalRows
  };
}

/**
 * Endpoint 1-klik dari Web App (khusus Super Admin / Sekretaris) untuk merapikan & menyinkronkan Sheet
 */
function repairDatabaseSheet(token) {
  const session = requireSession_(token);
  if (session.role !== 'SUPER_ADMIN' && session.role !== 'SEKRETARIS') {
    throw new Error('Hanya Super Admin atau Sekretaris Direktur yang dapat menjalankan perapian database.');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    seedMasterUnitsIfEmpty_(ss);
    cleanupDuplicateSuperAdmins_(ss);
    const report = repairAndFormatMainSheet_(ss);
    logAudit_(
      ss,
      'SYS-REPAIR',
      session.namaLengkap,
      session.role,
      'Perapian Database Sheet',
      'Header dipulihkan: ' + report.restoredHeaders + ', Bidang diperbarui: ' + report.migratedBidangCount + ', Arah Direktur diisi: ' + report.filledArahCount
    );
    return {
      ok: true,
      sheetName: report.sheetName,
      restoredHeaders: report.restoredHeaders,
      migratedBidangCount: report.migratedBidangCount,
      filledArahCount: report.filledArahCount,
      totalRows: report.totalRows
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Inisialisasi otomatis 7 tab database, pemulihan 21 kolom A-U, dan 26 data awal jika sheet kosong.
 * Jalankan sekali melalui menu Apps Script -> pilih setupDatabaseSheets -> Run.
 */
function setupDatabaseSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const main = findMainSheet_(ss);

  // Tab 7: Users_HakAkses (terproteksi khusus pemilik/Sekretaris Direktur)
  const usersSheet = ensureSheet_(ss, CONFIG.USERS_SHEET, [
    'ID_User', 'Username', 'Password', 'Nama_Lengkap', 'Jabatan',
    'Role', 'Unit_Scope', 'Bidang_Scope', 'Status_Aktif', 'Dibuat_Pada'
  ]);
  try {
    const protections = usersSheet.getProtections(SpreadsheetApp.ProtectionType.SHEET);
    if (protections.length === 0) {
      const protection = usersSheet.protect().setDescription('Khusus Sekretaris Direktur - Akun & Password SIM-SETDIR');
      const me = Session.getEffectiveUser();
      protection.addEditor(me);
      protection.removeEditors(protection.getEditors().filter(e => e.getEmail() !== me.getEmail()));
      if (protection.canDomainEdit()) protection.setDomainEdit(false);
    }
  } catch (err) {}

  ensureSheet_(ss, CONFIG.ARCHIVE_SHEET, [
    'ID_Arsip', 'Nomor_Dokumen', 'Judul', 'Kategori', 'Unit_Terkait',
    'Tingkat_Akses', 'Tanggal_Terbit', 'Penanggung_Jawab', 'ID_Tiket_Terkait',
    'Link_Drive', 'Status_Dokumen'
  ]);

  ensureSheet_(ss, CONFIG.NOTIF_SHEET, [
    'ID_Notif', 'Timestamp', 'ID_Tiket', 'Peristiwa', 'Pesan',
    'Target_Peran', 'Prioritas', 'Status_Kirim'
  ]);

  ensureSheet_(ss, CONFIG.AUDIT_SHEET, [
    'ID_Audit', 'Timestamp', 'ID_Tiket', 'Aktor', 'Peran', 'Aksi', 'Catatan'
  ]);

  ensureSheet_(ss, CONFIG.BACKUP_SHEET, [
    'ID_Backup', 'Timestamp', 'Pemicu', 'Jumlah_Pengajuan',
    'Jumlah_Arsip', 'Checksum', 'File_ID_Drive', 'URL_Drive'
  ]);

  ensureSheet_(ss, CONFIG.MASTER_SHEET, [
    'ID_Unit', 'Instalasi', 'Bidang_Pembina', 'Seksi_Subbag',
    'Nama_Kasi', 'Nama_Kabid'
  ]);
  seedMasterUnitsIfEmpty_(ss);
  cleanupDuplicateSuperAdmins_(ss);

  // Jika sheet utama masih kosong (hanya baris header atau kosong total), otomatis isi 26 data awal RSUD
  let seededCount = 0;
  if (main.getLastRow() < 2) {
    seededCount = seedInitialHospitalData_();
  }

  // Pulihkan header A-U, selaraskan Bidang baru + Arah_Direktur, dan rapikan lebar + Clip
  const repairReport = repairAndFormatMainSheet_(ss);

  return {
    ok: true,
    detectedMainSheet: main.getName(),
    seededCount: seededCount,
    repairReport: repairReport,
    message:
      'Seluruh 7 sheet database SIM-SETDIR RSUD siap & rapi (' +
      main.getName() +
      ' — Header dipulihkan: ' + repairReport.restoredHeaders +
      ', Bidang diselaraskan: ' + repairReport.migratedBidangCount +
      ', Arah Direktur diisi: ' + repairReport.filledArahCount + ').'
  };
}

function ensureSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length)
      .setValues([headers])
      .setFontWeight('bold')
      .setBackground('#EDF2F1');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/**
 * Mengisi otomatis 25 data riil pengajuan unit RSUD + 7 arsip digital awal
 * Dapat dipanggil otomatis saat setupDatabaseSheets() atau dari tombol di Web App jika data 0.
 */
function seedInitialHospitalData(token) {
  if (token) {
    const session = requireSession_(token);
    if (session.role !== 'SEKRETARIS') {
      throw new Error('Hanya Sekretaris Direktur yang dapat memuat data awal.');
    }
  }
  const count = seedInitialHospitalData_();
  return { ok: true, count: count };
}

function seedInitialHospitalData_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const main = findMainSheet_(ss);

  if (main.getLastRow() === 0) {
    main.getRange(1, 1, 1, MAIN_SHEET_HEADERS_.length).setValues([MAIN_SHEET_HEADERS_]).setFontWeight('bold').setBackground('#EDF2F1');
  }

  const raw25 = [
    ['30/11/2026 09:02', 'HENDRA S.Pd', '30/11/2026', 'Koordinator Kamar Jenazah', 'Instalasi Pemulasaraan Jenazah', '1. Belum adanya keranda kecil untuk BALITA. 2. Membawa/menjemput jenazah dari Ranap, ICU, IGD terkendala ketika hujan turun.', 'Keranda kecil untuk jenazah Balita & SOP penggunaan ambulans transit jenazah saat hujan.', 'dr. Tuti Susilawati, M.K.M', '1. Untuk kebutuhan keranda kecil unit mortuary bernota dinas ke bidang yankes non medik. 2. Sudah berkoordinasi terkait penggunaan ambulans transit jenazah, akan dituangkan dalam SOP.', 'dr. iin.indriati', '1. Bernota dinas ke bag. sarpras. 2. Sementara belum ada anggaran bisa pakai ambulance dulu.', 'RSUD-26-001', 'Bidang Pelayanan Kesehatan', 'Sarpras & Fasilitas', 'Tinggi', 'Kebijakan Non-Anggaran', 'VALIDASI_KABID', '', '', '', 'BELUM_DITENTUKAN'],
    ['30/11/2026 09:11', 'Mardiana', '30/11/2026', 'Kepala Ruangan', 'Rawat Inap Soekarno', '(1) SDM belum mencukupi (2) Tiang infus belum sesuai jumlah bed (3) Alkes monitor, infus pump, syringe pump kurang (4) Pengunjung di luar jam besuk & anak kecil (5) Penunggu pasien > 2 orang.', 'Penambahan SDM perawat, tiang infus anak, monitor, syringe pump, infus pump, dan kontroling security lt 6.', 'dr. Hatim Alwan, M.K.M & dr. Dina Sekar', 'Point 1: Harap membuat Nota Dinas sesuai kebutuhan real petugas. Point 2 & 3: Pengadaan di tahun 2027.', 'dr. iin.indriati', '1. Maksimalkan dengan petugas yang ada. 2. Sedang dalam proses, sudah dibelanjakan.', 'RSUD-26-002', 'Bidang Pelayanan Kesehatan', 'Alkes & Medis', 'Tinggi', 'RBA 2027', 'VALIDASI_KABID', '', '', '', 'BELUM_DITENTUKAN'],
    ['30/11/2026 09:17', 'dr. Nurlisha Ardhilla, Sp.PK', '30/11/2026', 'Ka. Ins Laboratorium', 'Laboratorium', 'Pengajuan LIS laboratorium untuk mengurangi human error/KNC, penggantian spuit AGD, seringkali SIM RS NUHA error, kebutuhan alat BDRS (agitator, freezer PK, inkubator), penambahan 3 SDM analis 2027, KSO koagulasi semi automatic, wastafel bocor, PME lab 2027.', 'Penganggaran LIS 2027, pelatihan BDRS & mikro, alat BDRS agitator/freezer/inkubator, penambahan 3 analis, KSO koagulasi PT APTT INR Troponin I.', 'dr. Dina Sekar', '1) LIS, agitator, freezer PK & PME lab sudah dianggarkan di RBA 2027. 2) Spuit khusus AGD sudah ditindaklanjuti. 3) Pemeriksaan triple eliminasi dikoordinasikan dengan VK & PONEK.', 'dr. iin.indriati', 'Sudah dijawab dengan lengkap oleh dr. Dina, tinggal tunggu dan kawal realisasi.', 'RSUD-26-003', 'Bidang Pelayanan Kesehatan', 'SIM RS & IT', 'Kritis', 'RBA 2027', 'VALIDASI_KABID', '', '', '', 'BELUM_DITENTUKAN'],
    ['30/11/2026 09:31', 'Zatnika Sari', '30/11/2026', 'Kepala Ruangan', 'NICU - Perinatologi', 'Kekurangan alkes yang sudah diajukan nota dinas sebagian belum terealisasi.', 'Bed side monitor, troli tindakan, meja memandikan bayi, penyediaan air panas untuk memandikan bayi.', 'dr. Dina Sekar', 'Untuk inkubator dan patient monitor sudah dianggarkan di tahun 2027.', 'dr. iin.indriati', 'Tinggal tunggu dan follow up sesuai waktunya.', 'RSUD-26-004', 'Bidang Pelayanan Kesehatan', 'Alkes & Medis', 'Kritis', 'RBA 2027', 'VALIDASI_KABID', '', '', '', 'BELUM_DITENTUKAN'],
    ['30/11/2026 09:32', 'Endah Julia Hasanah', '30/11/2026', 'KaRu Rawat Inap Moh. Hatta', 'Rawat Inap Moh. Hatta', 'Alkes belum lengkap semua dan pengamanan satpam belum kondusif.', 'Syringe pump, infus pump, dan patient monitor.', 'dr. Dina Sekar', 'Nanti dianggarkan di tahun 2027.', 'dr. iin.indriati', 'Sudah masuk perencanaan anggaran 2027.', 'RSUD-26-005', 'Bidang Pelayanan Kesehatan', 'Alkes & Medis', 'Tinggi', 'RBA 2027', 'VALIDASI_KABID', '', '', '', 'BELUM_DITENTUKAN'],
    ['30/11/2026 09:32', 'Asep Saepudin', '30/11/2026', 'Ka. Instalasi Bedah, CSSD & Laundry', 'IBS (Bedah Sentral)', '1. Whiteboard jadwal operasi 2. Jas operasi tidak layak pakai 3. Baju indoor kurang 4. HP on call 5. Screen persiapan pasien & instrumen tambahan.', 'Whiteboard 1, jas operasi 30, HP oncall 1, screen 1, instrumen kom 30, nierbeken 30, baskom besar 4, SC set.', 'dr. Dina Sekar', 'Point 5: SC set, hecting set, partus set sudah dibeli dan sebagian datang serta didistribusikan.', 'dr. iin.indriati', 'Follow up pendistribusian ke CSSD.', 'RSUD-26-006', 'Bidang Pelayanan Kesehatan', 'Alkes & Medis', 'Tinggi', 'Anggaran Berjalan 2026', 'VALIDASI_KABID', '', '', '', 'BELUM_DITENTUKAN'],
    ['30/11/2026 09:35', 'Rekha Raisy', '30/11/2026', 'Koordinator Gizi', 'Instalasi Gizi', 'Watermur belum tersedia (sudah nota dinas), jadwal pembersihan grease trap, alur pembuangan limbah minyak belum ada, wrapping makanan kurang menempel.', 'Tenaga gizi pramumasak & pramusaji, BHP cup plastik & bento, kebijakan pengolahan limbah minyak gizi.', 'dr. Tuti Susilawati, M.K.M', '1. Follow up nota dinas watermur 2. Pembersihan grease trap tiap hari 3. Limbah minyak gizi bernilai ekonomis membutuhkan kebijakan Pimpinan RSUD 4. Wrapping kualitas baik di 2027.', 'dr. iin.indriati', 'Buat form harian kebersihan dapur, disiplin kehadiran, pengecekan alat makan, dan jadwal pembersihan.', 'RSUD-26-007', 'Bidang Pelayanan Kesehatan', 'SOP & Kebijakan', 'Tinggi', 'RBA 2027', 'VERIFIKASI_SEKRETARIS', 'Perlu draf Kepdir pengolahan limbah minyak ekonomis Instalasi Gizi.', '', '', 'PERLU_KEPUTUSAN'],
    ['30/11/2026 09:35', 'Ita Novitasari', '30/11/2026', 'Kepala Ruangan PONEK VK', 'PONEK VK', 'Pasien dialihkan karena dokter tidak bisa cito, perubahan jadwal oncall yang tidak pasti.', 'Perlu kebijakan DPJP onsite saat jadwal oncall.', 'dr. Dina Sekar', 'Membutuhkan kebijakan Direktur.', 'dr. iin.indriati', 'Kebijakan Direktur karena terkait fee DPJP. Bila DPJP piket terlalu lama saat konsulan lapor ke Kasie dan Komite Medik.', 'RSUD-26-008', 'Bidang Pelayanan Kesehatan', 'SOP & Kebijakan', 'Kritis', 'Kebijakan Non-Anggaran', 'VERIFIKASI_SEKRETARIS', 'Diagendakan dalam rapat Komite Medik & Direktur terkait skema fee DPJP onsite PONEK.', '', '', 'PERLU_KEPUTUSAN'],
    ['30/11/2026 09:44', 'Surya Suryana', '30/11/2026', 'Koordinator Sutan Syahrir & PICU', 'PICU & Ranap Sutan Syahrir', 'PICU kurang infus pump, syringe pump, CVC ukuran 2/3/4. Sutan Syahrir: tidak ada satpam jaga ruangan, belum ada patient monitor observasi, kurang SDM perawat.', 'SDM perawat, infus pump, syringe pump, tiang infus portable, patient monitor, manset tensi pediatrik/infant, aksesoris oximeter anak & bayi.', 'dr. Hatim Alwan, M.K.M', 'Untuk SDM ditindaklanjuti tahun 2027. Alkes manset & aksesoris tahun ini, yang lain tahun depan.', 'dr. iin.indriati', 'Terkait SDM disesuaikan, untuk ALKES bertahap pengadaannya.', 'RSUD-26-009', 'Bidang Pelayanan Kesehatan', 'Alkes & Medis', 'Kritis', 'RBA 2027', 'VALIDASI_KABID', '', '', '', 'BELUM_DITENTUKAN'],
    ['30/11/2026 09:44', 'Arif', '30/11/2026', 'Ka. Instalasi Humas & PKRS', 'Humas & PKRS', 'Belum tersedianya laptop khusus untuk mendukung kegiatan mobile.', '2 unit Laptop operasional Humas & PKRS.', 'Sunarya, SKM', 'Mengajukan ke bagian sarpras.', 'Hj. Maesaroh, A.Md.Keb., S.K.M., M.K.M', 'Bernota dinas tujuan ke Sarpras tembusan ke TU.', 'RSUD-26-010', 'Bagian Tata Usaha', 'Sarpras & Fasilitas', 'Sedang', 'Evaluasi Anggaran', 'VALIDASI_KABID', '', '', '', 'BELUM_DITENTUKAN'],
    ['30/11/2026 09:45', 'Isep Saepul Anwar', '30/11/2026', 'Koordinator CSSD & Laundry', 'CSSD & Laundry', 'Fasilitas komputer administrasi laundry dan sirkulasi udara panas di ruang laundry.', '1 set Komputer untuk Laundry (saat ini baru ada printer) dan pemasangan exhaust fan.', 'dr. Dina Sekar', 'Nanti akan berkoordinasi dengan bagian sarpras.', 'dr. iin.indriati', '', 'RSUD-26-011', 'Bidang Pelayanan Kesehatan', 'Sarpras & Fasilitas', 'Sedang', 'Evaluasi Anggaran', 'ANALISIS_KASI', '', '', '', 'BELUM_DITENTUKAN'],
    ['30/11/2026 09:46', 'FAISAL SYAHRIR', '30/11/2026', 'Koordinator Radiologi', 'Radiologi', 'Server PACS NUHA sering terjadi error, belum ada HP ruangan untuk pengiriman PDF hasil Ro/CT pasien BPJS, alat USG masih bergabung dengan poli Obgyn.', 'Tirai dan TV untuk ruang USG radiologi, HP ruangan, sistem PACS yang lebih stabil.', 'dr. Dina Sekar', 'PACS tahun depan sudah dianggarkan, untuk tirai sedang dilakukan pemindahan dari ruangan lain.', 'dr. iin.indriati', 'Follow up untuk anggarannya.', 'RSUD-26-012', 'Bidang Pelayanan Kesehatan', 'SIM RS & IT', 'Kritis', 'RBA 2027', 'VALIDASI_KABID', '', '', '', 'BELUM_DITENTUKAN'],
    ['30/11/2026 09:46', 'Jara Agustina', '30/11/2026', 'Kepala Ruangan', 'Rawat Inap Soekarni', 'Tidak ada troli tindakan keliling, kurang monitor/syringe pump/infus pump, kurang regulator oksigen & oksigen portable 3kg untuk transfer ICU/Radiologi, butuh loker perawat, pulse oximeter sering error.', '1. Troli tindakan 2. Monitor 3. Syringe pump 4. Infus pump 5. Regulator oksigen 6. Oksigen portable 3 kg 7. Loker perawat 8. Pulse oximeter.', 'dr. Dina Sekar', 'Pengadaan Alkes di tahun depan (2027).', 'dr. iin.indriati', 'Sudah dianggarkan di 2027.', 'RSUD-26-013', 'Bidang Pelayanan Kesehatan', 'Alkes & Medis', 'Tinggi', 'RBA 2027', 'VALIDASI_KABID', '', '', '', 'BELUM_DITENTUKAN'],
    ['30/11/2026 09:48', 'apt. Wiwin Wiarsih, S.Far', '30/11/2026', 'Apoteker PJ Instalasi Farmasi', 'Instalasi Farmasi', '(1) Sinkronisasi klaim BPJS kronis (2) Sarpras tangga, printer etiket depo IGD, HP unit belum ada (3) Pengadaan obat ke-lock distributor (4) Kurang palet & kulkas obat gudang (5) Belum ada Kepdir/Perdir pemusnahan limbah farmasi & obat kadaluarsa.', 'Koordinasi Casemix klaim kronis, tangga/printer etiket/HP unit, percepatan pembayaran distributor, palet & kulkas besar gudang, penerbitan Kepdir/Perdir pemusnahan limbah farmasi.', 'dr. Tuti Susilawati, M.K.M', '1. Koordinasi klaim dengan Casemix 2. Tangga, printer etiket, HP unit masuk RBA 2027 3. Percepatan pembayaran obat 4. Nota dinas palet & kulkas 5. Butuh Kepdir/Perdir limbah farmasi.', 'dr. iin.indriati', '1. Kawal pelaporan prolanis bulanan 2. Sudah dianggarkan 2027 3. Koordinasi Keuangan 4. Ajukan Sarpras 5. Regulasi limbah diajukan ke Direktur.', 'RSUD-26-014', 'Bidang Pelayanan Kesehatan', 'SOP & Kebijakan', 'Kritis', 'RBA 2027', 'VERIFIKASI_SEKRETARIS', 'Draf Kepdir Pemusnahan Obat & Limbah Farmasi disiapkan untuk tanda tangan Direktur.', '', '', 'PERLU_KEPUTUSAN'],
    ['30/11/2026 09:49', 'Dian Antati PD', '30/11/2026', 'Bendahara Penerimaan / Koord Kasir', 'Kasir (Keuangan)', '(1) Printer sering kendala koneksi (2) Belum ada kebijakan transaksi pembelian obat oleh jajaran Direksi (3) Pintu pembatas kasir IGD belum terpasang (4) Area penyimpanan berkas kasir kurang memadai.', '(1) Penggantian printer (2) Arahan kebijakan tarif obat jajaran Direksi (normal/diskon/free) (3) Pemasangan pintu akses kasir IGD (4) Perluasan ruang kerja & arsip kasir.', 'Kasubbag Keuangan', '1. Printer sudah teratasi 2. Meminta kejelasan kebijakan Direktur 3. Follow up sarpras 4. Pertimbangkan penataan ruang.', 'Kabag TU & Keuangan', '2. Kebijakan tarif direksi diajukan ke Direktur 3. Koordinasi Sarpras 4. Penataan ruang dipertimbangkan.', 'RSUD-26-015', 'Bagian Tata Usaha', 'SOP & Kebijakan', 'Tinggi', 'Kebijakan Non-Anggaran', 'VERIFIKASI_SEKRETARIS', 'Menunggu arahan Direktur terkait kebijakan transaksi obat internal direksi.', '', '', 'PERLU_KEPUTUSAN'],
    ['30/11/2026 09:51', 'Jara Agustina', '30/11/2026', 'Kepala Ruangan', 'Rawat Inap Soekarni', 'Kotak sampah ruangan terlalu kecil (1 pasien sudah penuh), sehingga CS harus berulang kali membuang sampah setiap shift dan sampah pasien berceceran.', 'Pengadaan kotak sampah kapasitas besar untuk kamar perawatan 4 pasien.', 'dr. Dina Sekar', 'Diusulkan dalam pengadaan perlengkapan ruangan.', 'dr. iin.indriati', 'Minta dianggarkan di 2027.', 'RSUD-26-016', 'Bidang Pelayanan Kesehatan', 'Sarpras & Fasilitas', 'Sedang', 'RBA 2027', 'VALIDASI_KABID', '', '', '', 'BELUM_DITENTUKAN'],
    ['30/11/2026 09:56', 'Khoerul Amri', '30/11/2026', 'Kains Rekam Medis & Pendaftaran', 'Rekam Medis & Pendaftaran', 'Cap dokter baru belum ada, pengisian form edukasi ranap belum lengkap, SatuSehat gagal kirim (NIK/Isolasi/NICU/ICU), rak RM penuh, kendala UHC KK, jaringan Server NUHA sering gangguan saat pendaftaran.', '1) TTE di NUHA 2) Upgrade Server NUHA 3) PKS Disdukcapil integrasi NIK & Akta 4) Cap Dokter Baru & penambahan ambal 8 rak besi Roll O Pack.', 'dr. Tuti Susilawati, M.K.M', '1. Nota dinas cap dokter sudah ke sarpras 2. Koordinasi bidang keperawatan terkait form edukasi 3. Sosialisasi informed consent UHC.', 'dr. iin.indriati', '1. Tinggal tunggu pengiriman 2. Segera didiskusikan 3. Koordinasikan dengan Humas dan MOD.', 'RSUD-26-017', 'Bidang Pelayanan Kesehatan', 'SIM RS & IT', 'Kritis', 'Anggaran Berjalan 2026', 'VALIDASI_KABID', '', '', '', 'BELUM_DITENTUKAN'],
    ['30/11/2026 10:06', 'dr. Dhian Novianti', '30/11/2026', 'Kepala Instalasi Casemix', 'Casemix', '1. Internet dan SIM RS NUHA sering error 2. TTD DPJP/GP di assembling ada yang terlewat 3. Upload berkas klaim IGD belum realtime 4. Berkas GERD-Q Score belum dilampirkan 5. Inputan tindakan belum ada atau double di billing.', '1. Penambahan 1 unit PC 2. Rak file arsip klaim 3. Papan tulis 4. Kapasitas penyimpanan Google Drive 5. Penyediaan E-Materai.', 'Kasi Pelayanan & Casemix', 'Telah dicatat untuk sinkronisasi dengan tim IT dan Sarpras.', 'dr. iin.indriati', '1. Koordinasikan kebutuhan perangkat dengan Sarpras.', 'RSUD-26-018', 'Bagian Tata Usaha', 'SIM RS & IT', 'Tinggi', 'Anggaran Berjalan 2026', 'VALIDASI_KABID', '', '', '', 'BELUM_DITENTUKAN'],
    ['30/11/2026 10:13', 'Rizky Kurniawan', '30/11/2026', 'Kepala Instalasi SIM RS', 'SIM RS', '1. Sering terjadi internal server error pada SIM RS NUHA 2. Perangkat hardware (printer dll) sering error 3. Pemindahan waiting list bayi sehat dari VK ke Fatmawati tidak sinkron antara Monitoring Bed dan Rawat Inap.', '1. Pengadaan/upgrade server disegerakan 2. Himbauan pemeliharaan printer tiap unit 3. Koordinasi manajemen & unit terkait penetapan alur mutasi bed di sistem.', 'dr. Mia', 'Membuat laporan komprehensif gangguan NUHA ke manajemen.', 'Hj. Maesaroh, A.Md.Keb., S.K.M., M.K.M', 'Koordinasi kembali ke Pak Pikar untuk percepatan server & sinkronisasi modul.', 'RSUD-26-019', 'Bidang Sarana Prasarana dan SDM', 'SIM RS & IT', 'Kritis', 'Anggaran Berjalan 2026', 'VERIFIKASI_SEKRETARIS', 'Prioritas Utama: Konsolidasi 6 laporan gangguan Server SIM RS NUHA untuk disposisi Direktur.', '', '', 'PERLU_KEPUTUSAN'],
    ['30/11/2026 10:14', 'dr. Thariq Muslim, M.H.', '30/11/2026', 'Kepala Instalasi Gawat Darurat', 'IGD', 'Lemari OBHP Depo dikunci pada shift 2 dan 3 sehingga menghambat kecepatan tindakan IGD, sedangkan instrumen/syringe pump IGD berada di area tersebut.', 'Diskusi dan kesepakatan alur antara Yanmed, Yan Nonmedik, IGD, dan Instalasi Farmasi terkait akses depo malam.', 'dr. Dina Sekar & dr. Tuti Susilawati, M.K.M', '1. Koordinasi Yanmed & Nonmedik 2. Alkes & stok BMHP awal IGD sudah dipindahkan ke gudang IGD pada shift 2 3. Petugas farmasi mengisi lemari pukul 19.00.', 'dr. iin.indriati', '1. Koordinasi dan Follow Up antara Yanmed dan Nonmedik 2. Sudah teratasi.', 'RSUD-26-020', 'Bidang Pelayanan Kesehatan', 'SOP & Kebijakan', 'Kritis', 'Kebijakan Non-Anggaran', 'VALIDASI_KABID', '', '', '', 'BELUM_DITENTUKAN'],
    ['30/11/2026 10:22', 'Nurhayati', '30/11/2026', 'Koordinator Ruangan', 'Rawat Inap Fatmawati', 'Alat medis & non medis belum lengkap (doppler, CTG, monitor, syringe pump, infus pump, tempat mandi bayi, troli tindakan, wastafel, spoelhoek, lemari linen bersih, loker karyawan).', 'Pemenuhan alkes kebidanan/ranap serta penambahan 4 perawat dan 1 bidan.', 'dr. Hatim Alwan, M.K.M', 'Harap membuat Nota Dinas sesuai dengan kebutuhan real petugas dan daftar alkes prioritas.', 'dr. iin.indriati', '1. Tinggal tunggu realisasi anggaran.', 'RSUD-26-021', 'Bidang Pelayanan Kesehatan', 'Alkes & Medis', 'Tinggi', 'RBA 2027', 'VALIDASI_KABID', '', '', '', 'BELUM_DITENTUKAN'],
    ['30/11/2026 10:33', 'Tita Puspita Dewi', '30/11/2026', 'Ka. Instalasi Rawat Jalan', 'Rawat Jalan', 'SIM RS NUHA sering gangguan sehingga menghambat pelayanan pasien dari mulai input anamnesa sampai pencetakan surat kontrol.', 'PC/laptop untuk input SITB pasien TB Paru, HP/tablet laporan pelayanan rawat jalan, Snellen chart dan buku Ishihara untuk poli MCU.', 'dr. Dina Sekar', 'Untuk Snellen Chart dan buku Ishihara akan dilengkapi di tahun ini.', 'dr. iin.indriati', '1. Akan dikoordinasikan dengan bagian terkait 2. Buat nota dinas resmi.', 'RSUD-26-022', 'Bidang Pelayanan Kesehatan', 'SIM RS & IT', 'Tinggi', 'Anggaran Berjalan 2026', 'VALIDASI_KABID', '', '', '', 'BELUM_DITENTUKAN'],
    ['30/11/2026 10:51', 'Lili Damili, S.Kep', '30/11/2026', 'Kepala Ruangan IGD', 'IGD', 'Pertama: Shift malam lemari depo obat samping nurse station dikunci sehingga berpotensi mengganggu response time IGD < 5 menit. Kedua: Kekurangan obat tidak bisa diinput ulang di RME setelah transaksi ditutup kasir IGD.', 'SOP pendelegasian akses darurat depo malam (batas waktu 2-3 menit), penyediaan paket floor stock harian BMHP di area tindakan IGD, dan perbaikan hak akses koreksi billing RME IGD.', 'dr. Dina Sekar & dr. Tuti Susilawati, M.K.M', '1. Pelayanan depo IGD berjalan pukul 19.00-07.00 2. Pukul 07.00-19.00 dilayani di farmasi sentral 3. Stok pelayanan IGD telah dipenuhi di lemari stok dekat nurse station.', 'dr. iin.indriati', '1. Akan dibuatkan SOP Alur Pelayanan Depo & Floor Stock IGD.', 'RSUD-26-023', 'Bidang Pelayanan Kesehatan', 'SOP & Kebijakan', 'Kritis', 'Kebijakan Non-Anggaran', 'VERIFIKASI_SEKRETARIS', 'Draf SOP Alur Depo Farmasi IGD 24 Jam siap diajukan untuk pengesahan Direktur.', '', '', 'PERLU_KEPUTUSAN'],
    ['30/11/2026 14:42', 'Wildan Kholifatuzzaman', '30/11/2026', 'Koordinator Sanitasi / Kesling', 'Sanitasi & Kesling', '1. Tangki recycle rembes/bocor 2. Tangki balancing IPAL rembes/bocor 3. Belum ada SOP pembawaan jenazah saat hujan & ketentuan bagi warga tidak mampu.', '1. APD lengkap (sarung tangan listrik, goggle, earplug, gas detector, APAR CO2 & wet chemical) 2. Sertifikasi pengelolaan limbah B3, operator IPAL, dan gondola.', 'dr. Tuti Susilawati, M.K.M', '1. Tanggal 1 Desember 2026 PT. Atzi kunjungan pemeliharaan rutin, tangki recycle & balancing koordinasi dengan Sarpras dan IPSRS.', 'dr. iin.indriati', '1. Akan di-follow up oleh Kasi terkait.', 'RSUD-26-024', 'Bidang Pelayanan Kesehatan', 'Sarpras & Fasilitas', 'Tinggi', 'Anggaran Berjalan 2026', 'VALIDASI_KABID', '', '', '', 'BELUM_DITENTUKAN'],
    ['30/11/2026 14:50', 'Fani Eka Martiza', '30/11/2026', 'Koordinator Satu Farmasi', 'Instalasi Farmasi', '1. Stok opname unit masih kurang menjadi perhatian unit saat terjadi selisih SO. 2. Belum terjadi kesepakatan adil antara IGD dan Depo Farmasi IGD terkait tanggung jawab stok bersama.', '1. Partisipasi aktif unit dalam penghitungan stok setelah serah terima. 2. Kesepakatan tertulis & penetapan PJ stok opname obat/BHP dari petugas IGD di setiap shift.', 'dr. Tuti Susilawati, M.K.M', '1. Saat SO dipastikan stok opname sesuai pemakaian 2. Harus ada PJ stok opname obat dan BHP dari petugas IGD di setiap shiftnya.', 'dr. iin.indriati', '1. Koordinasikan kesepakatan bersama Bagian Yanmed.', 'RSUD-26-025', 'Bidang Pelayanan Kesehatan', 'SOP & Kebijakan', 'Tinggi', 'Kebijakan Non-Anggaran', 'VALIDASI_KABID', '', '', '', 'BELUM_DITENTUKAN'],
    ['30/11/2026 21:34', 'Waris', '30/11/2026', 'Kepala IPSRS', 'IPSRS', '1 unit ventilator ruang ICU belum diperbaiki karena kendala ketersediaan spare part vendor dalam masa garansi, serta tarikan jalur listrik ruang panel terlalu jauh tanpa backup UPS per lantai.', '1. SDM tenaga kelistrikan 2. Penambahan 1 unit UPS di setiap lantai untuk backup server panel 3. Pengujian menyeluruh Genset & Panel ATS/AMF 4. Alat kalibrasi phantom ECG.', '', '', '', '', 'RSUD-26-026', 'Bidang Sarana Prasarana dan SDM', 'Sarpras & Fasilitas', 'Kritis', 'Evaluasi Anggaran', 'DIAJUKAN_UNIT', '', '', '', 'BELUM_DITENTUKAN']
  ];

  main.getRange(2, 1, raw25.length, raw25[0].length).setValues(raw25);
  repairAndFormatMainSheet_(ss);

  // Seed 7 Arsip Digital awal jika tab Arsip_Dokumen masih kosong
  const arcSheet = ss.getSheetByName(CONFIG.ARCHIVE_SHEET);
  if (arcSheet && arcSheet.getLastRow() < 2) {
    const initialArchives = [
      ['ARS-2026-001', 'ND/042/SETDIR/XI/2026', 'Nota Dinas Konsolidasi Perbaikan & Upgrade Server SIM RS NUHA Lintas Instalasi', 'Nota Dinas', 'SIM RS, Laboratorium, Radiologi, RM, Casemix, Rawat Jalan', 'Internal Bidang', '30/11/2026', 'Sekretaris Direktur', 'RSUD-26-019', '', 'Review Sekretaris'],
      ['ARS-2026-002', 'SOP/IGD-FRM/018/2026', 'Draf SOP Alur Pelayanan Depo Farmasi IGD 24 Jam & Paket Floor Stock Emergency', 'SOP / Panduan', 'IGD & Instalasi Farmasi', 'Umum RS', '30/11/2026', 'Kabid Pelayanan Medik', 'RSUD-26-023', '', 'Review Sekretaris'],
      ['ARS-2026-003', 'KEPDIR/115/RSUD/XI/2026', 'Rancangan Keputusan Direktur tentang Pedoman Pemusnahan Obat Rusak/Kadaluarsa & Limbah Farmasi', 'Kepdir / Perdir', 'Instalasi Farmasi & Sanitasi', 'Terbatas Direksi', '30/11/2026', 'Sekretaris Direktur', 'RSUD-26-014', '', 'Draf'],
      ['ARS-2026-004', 'RBA/2027/ALKES-01', 'Rekapitulasi Usulan Pengadaan Alkes Prioritas RBA 2027 (Monitor, Syringe Pump, Infus Pump, Inkubator, LIS, PACS)', 'RBA & Anggaran', 'Seluruh Instalasi Rawat Inap, NICU, PICU, Lab, Radiologi', 'Internal Bidang', '30/11/2026', 'Kabid Penunjang & Kabid Yanmed', 'RSUD-26-003', '', 'Disetujui Direktur'],
      ['ARS-2026-005', 'KEPDIR/118/RSUD/XI/2026', 'Telaahan Staf Kebijakan Jadwal & Fee DPJP Onsite PONEK VK 24 Jam', 'Kepdir / Perdir', 'PONEK VK & Komite Medik', 'Terbatas Direksi', '30/11/2026', 'Kabid Pelayanan Medik', 'RSUD-26-008', '', 'Review Sekretaris'],
      ['ARS-2026-006', 'SOP/MORT-AMB/009/2026', 'SOP Penggunaan Ambulans Transit Pemulasaraan Jenazah Saat Cuaca Hujan Deras', 'SOP / Panduan', 'Instalasi Pemulasaraan Jenazah & Sanitasi', 'Umum RS', '30/11/2026', 'Kasi Penunjang Non-Medik', 'RSUD-26-001', '', 'Disetujui Direktur'],
      ['ARS-2026-007', 'BA/IPSRS-ICU/029/2026', 'Berita Acara Klaim Garansi Vendor Ventilator ICU & Usulan UPS Panel Per Lantai', 'Berita Acara', 'IPSRS & ICU', 'Internal Bidang', '30/11/2026', 'Kepala IPSRS', 'RSUD-26-026', '', 'Draf']
    ];
    arcSheet.getRange(2, 1, initialArchives.length, initialArchives[0].length).setValues(initialArchives);
  }

  return raw25.length;
}

/* ============================================================================
 * AUTENTIKASI & HAK AKSES (Users_HakAkses + CacheService Session)
 * ============================================================================ */

function readRawUsers_(ss) {
  const sheet = ensureSheet_(ss, CONFIG.USERS_SHEET, [
    'ID_User', 'Username', 'Password', 'Nama_Lengkap', 'Jabatan',
    'Role', 'Unit_Scope', 'Bidang_Scope', 'Status_Aktif', 'Dibuat_Pada'
  ]);
  if (sheet.getLastRow() < 2) return [];
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 10).getValues();
  return data
    .map((r, idx) => ({
      rowIndex: idx + 2,
      id: String(r[0] || ''),
      username: String(r[1] || '').trim(),
      password: String(r[2] || ''),
      namaLengkap: String(r[3] || '').trim(),
      jabatan: String(r[4] || '').trim(),
      role: String(r[5] || 'UNIT').trim().toUpperCase(),
      unitScope: String(r[6] || '').trim(),
      bidangScope: String(r[7] || '').trim(),
      statusAktif: String(r[8] || 'AKTIF').trim().toUpperCase() === 'AKTIF',
      dibuatPada: formatDate_(r[9])
    }))
    .filter(u => u.username);
}

/**
 * Deduplikasi otomatis akun SUPER_ADMIN di tab Users_HakAkses.
 * - Jika terdapat > 1 SUPER_ADMIN (misal 'admin' dan duplikat 'chandra' ber-ID USR-000),
 *   pertahankan akun 'admin' (atau Super Admin non-'chandra' yang aktif) dan hapus baris duplikat lainnya.
 * - Tidak pernah menambahkan 'chandra' ulang apabila sudah ada 1 akun SUPER_ADMIN.
 */
function cleanupDuplicateSuperAdmins_(ss) {
  const sheet = ss.getSheetByName(CONFIG.USERS_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return [];
  let users = readRawUsers_(ss);
  if (users.length === 0) return users;

  const superAdmins = users.filter(u => u.role === 'SUPER_ADMIN');
  if (superAdmins.length > 1) {
    const keeper =
      superAdmins.find(u => u.username.toLowerCase() === 'admin' && u.statusAktif) ||
      superAdmins.find(u => u.username.toLowerCase() === 'admin') ||
      superAdmins.find(u => u.username.toLowerCase() !== 'chandra' && u.statusAktif) ||
      superAdmins.find(u => u.username.toLowerCase() !== 'chandra') ||
      superAdmins[0];

    const duplicates = superAdmins
      .filter(u => u.rowIndex !== keeper.rowIndex)
      .sort((a, b) => b.rowIndex - a.rowIndex); // Hapus dari baris terbawah agar indeks tidak bergeser

    duplicates.forEach(dup => {
      sheet.deleteRow(dup.rowIndex);
      try {
        logAudit_(ss, dup.id || 'USR-000', 'Sistem SIM-SETDIR', 'SUPER_ADMIN', 'Auto-Hapus Duplikat Super Admin', 'Menghapus duplikat "' + dup.username + '" dan mempertahankan "' + keeper.username + '"');
      } catch (err) {}
    });
    users = readRawUsers_(ss);
  } else if (superAdmins.length === 0) {
    const refPwd = users[0].password || 'admin123';
    const nowStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd/MM/yyyy HH:mm');
    sheet.appendRow([
      'USR-000', 'admin', refPwd, 'Chandra (Super Admin RSUD)',
      'Super Administrator SIM-SETDIR RSUD', 'SUPER_ADMIN',
      'Semua Unit', 'Semua Bidang', 'AKTIF', nowStr
    ]);
    users = readRawUsers_(ss);
  }
  return users;
}

/**
 * Mengecek apakah tab Users_HakAkses masih kosong (butuh Aktivasi Awal)
 * Sekaligus memastikan 7 tab database siap dan akun SUPER_ADMIN tepat 1 akun.
 */
function getAuthBootstrapStatus() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const main = findMainSheet_(ss);
  if (main.getLastRow() < 2) {
    setupDatabaseSheets();
  }
  const users = cleanupDuplicateSuperAdmins_(ss);
  return {
    needsSetup: users.length === 0,
    activeAccounts: users
      .filter(u => u.statusAktif)
      .map(u => ({
        username: u.username,
        namaLengkap: u.namaLengkap,
        jabatan: u.jabatan,
        role: u.role
      }))
  };
}

/**
 * Aktivasi Awal (First-Run Setup) saat Users_HakAkses masih kosong.
 * Selalu membuat tepat 1 akun SUPER_ADMIN sesuai username yang dipilih.
 */
function setupFirstAdmin(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    setupDatabaseSheets();
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const existing = readRawUsers_(ss);
    if (existing.length > 0) {
      return { ok: false, error: 'Akun sudah diinisialisasi. Silakan login menggunakan akun terdaftar.' };
    }

    const username = String(payload.username || 'admin').trim().toLowerCase();
    const password = String(payload.password || '').trim();
    const namaLengkap = String(payload.namaLengkap || 'Chandra (Super Admin RSUD)').trim();

    if (username.length < 3 || password.length < 4) {
      return { ok: false, error: 'Username minimal 3 karakter dan password minimal 4 karakter.' };
    }

    const sheet = ss.getSheetByName(CONFIG.USERS_SHEET);
    const nowStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd/MM/yyyy HH:mm');

    const adminRow = [
      'USR-000', username, password, namaLengkap, 'Super Administrator SIM-SETDIR RSUD',
      'SUPER_ADMIN', 'Semua Unit', 'Semua Bidang', 'AKTIF', nowStr
    ];
    sheet.appendRow(adminRow);

    if (payload.seedDefaultRoles) {
      const defaults = [
        ['USR-001', 'sekretaris', password, 'Sekretaris Direktur RSUD', 'Sekretaris Direktur', 'SEKRETARIS', 'Semua Unit', 'Semua Bidang', 'AKTIF', nowStr],
        ['USR-002', 'direktur', password, 'dr. H. Prabowo, Sp.PD, MARS', 'Direktur RSUD', 'DIREKTUR', 'Semua Unit', 'Semua Bidang', 'AKTIF', nowStr],
        ['USR-003', 'kabid.yankes', password, 'dr. iin.indriati', 'Kepala Bidang Pelayanan Kesehatan', 'KABID', 'Semua Seksi', 'Bidang Pelayanan Kesehatan', 'AKTIF', nowStr],
        ['USR-004', 'kabid.sarpras', password, 'Kabid Sarpras & SDM', 'Kepala Bidang Sarana Prasarana dan SDM', 'KABID', 'Semua Seksi', 'Bidang Sarana Prasarana dan SDM', 'AKTIF', nowStr],
        ['USR-005', 'kabag.tu', password, 'Hj. Maesaroh, A.Md.Keb., S.K.M., M.K.M', 'Kepala Bagian Tata Usaha', 'KABID', 'Semua Seksi', 'Bagian Tata Usaha', 'AKTIF', nowStr],
        ['USR-006', 'kasi.yanmed', password, 'dr. Dina Sekar', 'Kasi Pelayanan Medik dan Penunjang Medik', 'KASI', 'Seksi Pelayanan Medik dan Penunjang Medik', 'Bidang Pelayanan Kesehatan', 'AKTIF', nowStr],
        ['USR-007', 'kasi.keperawatan', password, 'dr. Hatim Alwan, M.K.M', 'Kasi Keperawatan dan Kebidanan', 'KASI', 'Seksi Keperawatan dan Kebidanan', 'Bidang Pelayanan Kesehatan', 'AKTIF', nowStr],
        ['USR-008', 'kasi.nonmedik', password, 'dr. Tuti Susilawati, M.K.M', 'Kasi Pelayanan Non Medik', 'KASI', 'Seksi Pelayanan Non Medik', 'Bidang Pelayanan Kesehatan', 'AKTIF', nowStr],
        ['USR-009', 'unit.igd', password, 'dr. Thariq Muslim, M.H.', 'Kepala Instalasi Gawat Darurat', 'UNIT', 'Instalasi Gawat Darurat (IGD)', 'Bidang Pelayanan Kesehatan', 'AKTIF', nowStr],
        ['USR-010', 'unit.lab', password, 'dr. Nurlisha Ardhilla, Sp.PK', 'Kepala Instalasi Laboratorium', 'UNIT', 'Instalasi Laboratorium', 'Bidang Pelayanan Kesehatan', 'AKTIF', nowStr],
        ['USR-011', 'unit.farmasi', password, 'apt. Wiwin Wiarsih, S.Far', 'Apoteker PJ Instalasi Farmasi', 'UNIT', 'Instalasi Farmasi', 'Bidang Pelayanan Kesehatan', 'AKTIF', nowStr],
        ['USR-012', 'unit.ipsrs', password, 'Waris', 'Kepala Instalasi IPSRS', 'UNIT', 'Instalasi Pemeliharaan Sarana (IPSRS)', 'Bidang Sarana Prasarana dan SDM', 'AKTIF', nowStr]
      ];
      defaults.forEach(r => sheet.appendRow(r));
    }

    const sessionUser = {
      id: 'USR-000',
      username: username,
      namaLengkap: namaLengkap,
      jabatan: 'Super Administrator SIM-SETDIR RSUD',
      role: 'SUPER_ADMIN',
      unitScope: 'Semua Unit',
      bidangScope: 'Semua Bidang'
    };
    const token = createSession_(sessionUser);
    return { ok: true, token: token, user: sessionUser };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Login menggunakan Username & Password dari sheet Users_HakAkses
 */
function loginUser(username, password) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const users = readRawUsers_(ss);
  const uname = String(username || '').trim().toLowerCase();
  const pwd = String(password || '');

  const found = users.find(u => u.username.toLowerCase() === uname);
  if (!found) {
    return { ok: false, error: 'Username tidak terdaftar. Hubungi Sekretaris Direktur.' };
  }
  if (!found.statusAktif) {
    return { ok: false, error: 'Akun ini sedang dinonaktifkan oleh Sekretaris Direktur.' };
  }
  if (found.password !== pwd) {
    return { ok: false, error: 'Password salah. Jika lupa password, hubungi Sekretaris Direktur untuk reset cepat.' };
  }

  const sessionUser = {
    id: found.id,
    username: found.username,
    namaLengkap: found.namaLengkap,
    jabatan: found.jabatan,
    role: found.role,
    unitScope: found.unitScope,
    bidangScope: found.bidangScope
  };
  const token = createSession_(sessionUser);
  return { ok: true, token: token, user: sessionUser };
}

function logoutUser(token) {
  if (token) {
    try {
      CacheService.getScriptCache().remove('SESSION_' + token);
      CacheService.getScriptCache().put('REVOKED_' + token, '1', 21600);
      PropertiesService.getScriptProperties().deleteProperty('SESSION_' + token);
    } catch (e) {}
  }
  return { ok: true };
}

function createSession_(sessionUser) {
  const token = Utilities.getUuid() + '::' + String(sessionUser.username || '').toLowerCase();
  const raw = JSON.stringify(sessionUser);
  CacheService.getScriptCache().put('SESSION_' + token, raw, 21600);
  try {
    PropertiesService.getScriptProperties().setProperty('SESSION_' + token, raw);
  } catch (e) {}
  return token;
}

function requireSession_(token) {
  if (!token) {
    throw new Error('AUTH_REQUIRED: Silakan login terlebih dahulu.');
  }
  const cache = CacheService.getScriptCache();
  if (cache.get('REVOKED_' + token)) {
    throw new Error('AUTH_EXPIRED: Sesi telah berakhir. Silakan login kembali.');
  }
  let raw = cache.get('SESSION_' + token);
  if (raw) {
    // Perpanjang masa aktif sesi setiap kali digunakan (sliding expiration)
    cache.put('SESSION_' + token, raw, 21600);
    return JSON.parse(raw);
  }

  // Fallback 1: Cek PropertiesService agar refresh halaman setelah beberapa jam tetap tidak logout
  try {
    raw = PropertiesService.getScriptProperties().getProperty('SESSION_' + token);
    if (raw) {
      cache.put('SESSION_' + token, raw, 21600);
      return JSON.parse(raw);
    }
  } catch (e) {}

  // Fallback 2: Jika token memuat "::username", cocokkan langsung dengan tab Users_HakAkses
  const parts = String(token).split('::');
  if (parts.length === 2 && parts[1]) {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const users = readRawUsers_(ss);
    const found = users.find(u => u.username.toLowerCase() === parts[1].toLowerCase() && u.statusAktif);
    if (found) {
      const restored = {
        id: found.id,
        username: found.username,
        namaLengkap: found.namaLengkap,
        jabatan: found.jabatan,
        role: found.role,
        unitScope: found.unitScope,
        bidangScope: found.bidangScope
      };
      const restoredRaw = JSON.stringify(restored);
      cache.put('SESSION_' + token, restoredRaw, 21600);
      return restored;
    }
  }

  throw new Error('AUTH_EXPIRED: Sesi login telah berakhir. Silakan login kembali.');
}

/* ============================================================================
 * PENGOLAHAN DATA & ENDPOINT TERPROTEKSI RBAC
 * ============================================================================ */

function buildAllRequests_(ss) {
  const main = findMainSheet_(ss);
  if (main.getLastRow() < 2) {
    return { mainSheetName: main.getName(), requests: [] };
  }
  const values = main.getDataRange().getValues();
  const rows = values.slice(1);

  const requests = rows
    .map((r, idx) => ({ row: r, rowIndex: idx + 2 }))
    .filter(item => item.row[1] || item.row[4] || item.row[5] || item.row[6])
    .map((item, seq) => {
      const r = item.row;
      const id = String(r[11] || '').trim() || ('RSUD-26-' + String(seq + 1).padStart(3, '0'));
      const instalasi = normalizeUnitName_(String(r[4] || '').trim());
      const kendala = String(r[5] || '').trim();
      const kebutuhan = String(r[6] || '').trim();
      const masukanKasi = String(r[8] || '').trim();
      const masukanKabid = String(r[10] || '').trim();
      const status = String(r[16] || '').trim() || inferStage_(masukanKasi, masukanKabid);
      const bidang = String(r[12] || '').trim() || inferBidang_(instalasi);
      const combinedText = (kendala + ' ' + kebutuhan + ' ' + masukanKasi + ' ' + masukanKabid).toLowerCase();
      const targetAnggaran = String(r[15] || '').trim() || inferBudget_(combinedText);
      const butuhKebijakanDirektur =
        combinedText.indexOf('direktur') !== -1 ||
        combinedText.indexOf('kepdir') !== -1 ||
        combinedText.indexOf('perdir') !== -1 ||
        combinedText.indexOf('kebijakan') !== -1 ||
        combinedText.indexOf('dpjp') !== -1;

      const rawArah = String(r[20] || '').trim().toUpperCase();
      const arahDirektur =
        (rawArah === 'PERLU_KEPUTUSAN' || rawArah === 'CUKUP_DIKETAHUI' || rawArah === 'BELUM_DITENTUKAN')
          ? rawArah
          : status === 'SELESAI'
            ? 'CUKUP_DIKETAHUI'
            : (status === 'VERIFIKASI_SEKRETARIS' || status === 'DISPOSISI_DIREKTUR')
              ? 'PERLU_KEPUTUSAN'
              : 'BELUM_DITENTUKAN';

      return {
        rowIndex: item.rowIndex,
        id: id,
        timestamp: formatDate_(r[0]),
        pelapor: String(r[1] || ''),
        tanggal: formatDate_(r[2]),
        jabatan: String(r[3] || ''),
        instalasi: instalasi,
        kendala: kendala,
        kebutuhan: kebutuhan,
        namaKasi: String(r[7] || '').trim(),
        masukanKasi: masukanKasi,
        namaKabid: String(r[9] || '').trim(),
        masukanKabid: masukanKabid,
        bidang: bidang,
        kategori: String(r[13] || '').trim() || classifyCategory_(kendala + ' ' + kebutuhan),
        prioritas: String(r[14] || '').trim() || (butuhKebijakanDirektur ? 'Kritis' : 'Tinggi'),
        targetAnggaran: targetAnggaran,
        butuhKebijakanDirektur: butuhKebijakanDirektur || arahDirektur === 'PERLU_KEPUTUSAN',
        stage: status,
        catatanSekretaris: String(r[17] || ''),
        keputusanDirektur: String(r[18] || ''),
        disposisiDirektur: String(r[19] || ''),
        arahDirektur: arahDirektur
      };
    });

  return { mainSheetName: main.getName(), requests: requests };
}

/**
 * Mengambil seluruh data dashboard sesuai ruang lingkup akun yang login
 */
function getDashboardPayload(token) {
  const session = requireSession_(token);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let built = buildAllRequests_(ss);

  // Jika sheet utama benar-benar kosong (0 baris), otomatis seed 25 data riil RSUD
  if (built.requests.length === 0) {
    seedInitialHospitalData_();
    built = buildAllRequests_(ss);
  }

  let scopedRequests = built.requests;
  if (session.role === 'UNIT') {
    const scope = session.unitScope.toLowerCase();
    scopedRequests = built.requests.filter(r =>
      r.instalasi.toLowerCase().indexOf(scope) !== -1 || scope.indexOf(r.instalasi.toLowerCase()) !== -1
    );
  } else if (session.role === 'KASI') {
    const sScope = String(session.unitScope || '').toLowerCase();
    const bScope = String(session.bidangScope || '').toLowerCase();
    if (sScope && sScope !== 'semua unit' && sScope !== 'semua seksi' && sScope.indexOf('seksi') !== -1 || sScope.indexOf('sub bagian') !== -1) {
      scopedRequests = built.requests.filter(r => inferSeksi_(r.instalasi).toLowerCase() === sScope);
    } else if (bScope && bScope !== 'semua bidang') {
      scopedRequests = built.requests.filter(r => r.bidang.toLowerCase() === bScope);
    }
  } else if (session.role === 'KABID') {
    const bScope = session.bidangScope.toLowerCase();
    if (bScope && bScope !== 'semua bidang') {
      scopedRequests = built.requests.filter(r => r.bidang.toLowerCase() === bScope);
    }
  }

  const allArchives = readSheetObjects_(ss, CONFIG.ARCHIVE_SHEET);
  const isFullExec = session.role === 'SUPER_ADMIN' || session.role === 'SEKRETARIS' || session.role === 'DIREKTUR';
  const isAdminMgr = session.role === 'SUPER_ADMIN' || session.role === 'SEKRETARIS';

  const scopedArchives = allArchives.filter(a => {
    const lvl = String(a.Tingkat_Akses || 'Umum RS');
    if (isFullExec) return true;
    if (session.role === 'UNIT') return lvl === 'Umum RS';
    return lvl === 'Umum RS' || lvl === 'Internal Bidang';
  });

  const visibleIds = {};
  scopedRequests.forEach(r => { visibleIds[r.id] = true; });
  const allNotifs = readSheetObjects_(ss, CONFIG.NOTIF_SHEET).slice(-50).reverse();
  const scopedNotifs = isFullExec
    ? allNotifs
    : allNotifs.filter(n =>
        String(n.Target_Peran || '').indexOf(session.role) !== -1 || visibleIds[n.ID_Tiket]
      );

  const scopedBackups = isFullExec
    ? readSheetObjects_(ss, CONFIG.BACKUP_SHEET).slice(-15).reverse()
    : [];

  const managedUsers = isAdminMgr ? cleanupDuplicateSuperAdmins_(ss) : [];
  seedMasterUnitsIfEmpty_(ss);
  const masterUnits = readMasterUnits_(ss);

  return {
    user: session,
    detectedSheetName: built.mainSheetName,
    totalHospitalRequests: built.requests.length,
    requests: scopedRequests,
    archives: scopedArchives,
    notifications: scopedNotifs,
    backups: scopedBackups,
    users: managedUsers,
    masterUnits: masterUnits
  };
}

/**
 * Menyimpan pengajuan kendala & kebutuhan baru (mengunci instalasi untuk akun UNIT)
 */
function submitNewRequest(token, payload) {
  const session = requireSession_(token);
  if (session.role === 'DIREKTUR') {
    throw new Error('Akun Direktur hanya melakukan peninjauan dan disposisi.');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const main = findMainSheet_(ss);
    const nextNum = Math.max(1, main.getLastRow());
    const ticketId = 'RSUD-26-' + String(nextNum).padStart(3, '0');
    const now = new Date();

    const instalasi = session.role === 'UNIT'
      ? session.unitScope
      : String(payload.instalasi || '').trim();
    const bidang = session.role === 'UNIT'
      ? session.bidangScope
      : String(payload.bidang || inferBidang_(instalasi)).trim();
    const kendala = String(payload.kendala || '').trim();
    const kebutuhan = String(payload.kebutuhan || '').trim();

    if (!instalasi || !kendala || !kebutuhan) {
      throw new Error('Instalasi, kendala, dan kebutuhan wajib diisi.');
    }

    main.appendRow([
      now,
      String(payload.pelapor || session.namaLengkap).trim(),
      Utilities.formatDate(now, 'Asia/Jakarta', 'dd/MM/yyyy'),
      String(payload.jabatan || session.jabatan).trim(),
      instalasi,
      kendala,
      kebutuhan,
      String(payload.namaKasi || '').trim(),
      '',
      String(payload.namaKabid || '').trim(),
      '',
      ticketId,
      bidang,
      String(payload.kategori || classifyCategory_(kendala + ' ' + kebutuhan)),
      String(payload.prioritas || 'Tinggi'),
      String(payload.targetAnggaran || 'Evaluasi Anggaran'),
      'DIAJUKAN_UNIT',
      '',
      '',
      '',
      'BELUM_DITENTUKAN'
    ]);
    try {
      main.getRange(main.getLastRow(), 1, 1, MAIN_SHEET_HEADERS_.length)
        .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP)
        .setVerticalAlignment('middle');
    } catch (e) {}

    logAudit_(ss, ticketId, session.namaLengkap, session.role, 'Pengajuan Baru', kendala.slice(0, 140));
    dispatchNotification_(ss, ticketId, 'Pengajuan Baru Unit (' + instalasi + ')',
      instalasi + ' mengajukan kebutuhan baru: ' + kebutuhan.slice(0, 110),
      'KASI,SEKRETARIS', String(payload.prioritas || 'Tinggi'));

    return { ok: true, ticketId: ticketId };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Validasi berjenjang sesuai peran akun yang login
 */
function saveStageValidation(token, payload) {
  const session = requireSession_(token);
  if (session.role === 'UNIT') {
    throw new Error('Akun Unit tidak memiliki hak akses validasi berjenjang.');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const main = findMainSheet_(ss);
    const row = Number(payload.rowIndex);
    if (!row || row < 2 || row > main.getLastRow()) {
      throw new Error('Baris pengajuan tidak valid.');
    }

    if (session.role === 'KASI' || session.role === 'KABID') {
      const rowInstalasi = normalizeUnitName_(String(main.getRange(row, 5).getValue() || ''));
      const rowBidang = String(main.getRange(row, 13).getValue() || '').trim() || inferBidang_(rowInstalasi);
      if (
        session.bidangScope &&
        session.bidangScope.toLowerCase() !== 'semua bidang' &&
        rowBidang.toLowerCase() !== session.bidangScope.toLowerCase()
      ) {
        throw new Error('Anda hanya dapat memvalidasi pengajuan pada ' + session.bidangScope + '.');
      }
    }

    const note = String(payload.note || '').trim();
    if (!note) throw new Error('Catatan analisis/validasi wajib diisi.');

    const actor = session.namaLengkap;
    const role = session.role === 'SUPER_ADMIN'
      ? String(payload.targetRole || 'SEKRETARIS').toUpperCase()
      : session.role;

    const ticketId = String(payload.ticketId || main.getRange(row, 12).getValue() || ('ROW-' + row));
    const rowInstalasi = normalizeUnitName_(String(main.getRange(row, 5).getValue() || ''));
    if (!main.getRange(1, 21).getValue()) {
      main.getRange(1, 21).setValue('Arah_Direktur').setFontWeight('bold').setBackground('#EDF2F1');
    }

    let autoArchived = false;
    let archiveNumber = '';
    let notifEvent = 'Pembaruan Tahap ' + role;
    let notifMsg = 'Tiket ' + ticketId + ' diperbarui oleh ' + actor + ' (' + session.role + ')';
    let notifTargets = 'SEKRETARIS,DIREKTUR,KABID';
    let notifPriority = 'info';

    if (role === 'KASI') {
      main.getRange(row, 8, 1, 2).setValues([[actor, note]]);
      main.getRange(row, 17).setValue('ANALISIS_KASI');
    } else if (role === 'KABID') {
      main.getRange(row, 10, 1, 2).setValues([[actor, note]]);
      main.getRange(row, 16, 1, 2).setValues([[String(payload.targetAnggaran || 'RBA 2027'), 'VALIDASI_KABID']]);
      notifEvent = 'Validasi Kabid/Kabag Selesai — Siap Rekap Sekretaris';
      notifMsg = 'Tiket ' + ticketId + ' (' + rowInstalasi + ') selesai divalidasi Kabid/Kabag dan masuk antrean Rekap Sekretaris.';
      notifTargets = 'SEKRETARIS,SUPER_ADMIN';
    } else if (role === 'SEKRETARIS') {
      const nextStage = String(payload.nextStage || 'VERIFIKASI_SEKRETARIS');
      const arah = String(
        payload.arahDirektur ||
        (nextStage === 'SELESAI'
          ? 'CUKUP_DIKETAHUI'
          : nextStage === 'VERIFIKASI_SEKRETARIS'
            ? 'PERLU_KEPUTUSAN'
            : 'BELUM_DITENTUKAN')
      );
      main.getRange(row, 15, 1, 4).setValues([[
        String(payload.prioritas || 'Tinggi'),
        String(payload.targetAnggaran || 'Evaluasi Anggaran'),
        nextStage,
        note
      ]]);
      main.getRange(row, 21).setValue(arah);

      if (nextStage === 'SELESAI' || payload.autoArchive) {
        const archiveSheet = ensureSheet_(ss, CONFIG.ARCHIVE_SHEET, [
          'ID_Arsip', 'Nomor_Dokumen', 'Judul', 'Kategori', 'Unit_Terkait',
          'Tingkat_Akses', 'Tanggal_Terbit', 'Penanggung_Jawab', 'ID_Tiket_Terkait',
          'Link_Drive', 'Status_Dokumen'
        ]);
        const existingArchives = archiveSheet.getLastRow() > 1
          ? archiveSheet.getRange(2, 9, archiveSheet.getLastRow() - 1, 1).getValues().map(x => String(x[0] || '').trim())
          : [];
        if (existingArchives.indexOf(ticketId) === -1) {
          const now = new Date();
          const yearStr = Utilities.formatDate(now, 'Asia/Jakarta', 'yyyy');
          const seqStr = String(Math.max(1, archiveSheet.getLastRow())).padStart(3, '0');
          const archiveId = 'ARS-' + Utilities.formatDate(now, 'Asia/Jakarta', 'yyyyMMdd-HHmmss');
          archiveNumber = 'BA-SETDIR/' + yearStr + '/' + seqStr;
          const judulArsip = String(payload.judulArsip || '').trim() || ('Arsip Penyelesaian Usulan ' + rowInstalasi + ' (' + ticketId + ')');
          archiveSheet.appendRow([
            archiveId,
            archiveNumber,
            judulArsip,
            'Berita Acara',
            rowInstalasi || 'Lintas Unit RSUD',
            'Internal Bidang',
            Utilities.formatDate(now, 'Asia/Jakarta', 'yyyy-MM-dd'),
            actor,
            ticketId,
            '',
            'Disetujui Direktur'
          ]);
          autoArchived = true;
        }
        notifEvent = 'Usulan Selesai & Diarsipkan Sekretaris';
        notifMsg = 'Tiket ' + ticketId + ' (' + rowInstalasi + ') ditandai Selesai (Cukup Diketahui Direktur · Hanya Lihat)' + (archiveNumber ? ' dan tercatat ke Arsip Digital ' + archiveNumber : '') + '.';
        notifTargets = 'DIREKTUR,KABID,UNIT';
      } else if (nextStage === 'VERIFIKASI_SEKRETARIS') {
        notifEvent = 'Eskalasi Membutuhkan Keputusan Direktur';
        notifMsg = 'Sekretaris mengajukan tiket ' + ticketId + ' (' + rowInstalasi + ') ke tab Perlu Keputusan Direktur untuk mendapatkan arahan/disposisi.';
        notifTargets = 'DIREKTUR,KABID';
        notifPriority = 'Kritis';
      } else {
        notifEvent = 'Pengembalian Berkas oleh Sekretaris';
        notifMsg = 'Tiket ' + ticketId + ' (' + rowInstalasi + ') dikembalikan ke Bidang/Seksi untuk dilengkapi.';
        notifTargets = 'KASI,KABID';
      }
    } else if (role === 'DIREKTUR') {
      const nextStage = String(payload.nextStage || 'DISPOSISI_DIREKTUR');
      main.getRange(row, 17).setValue(nextStage);
      main.getRange(row, 19, 1, 2).setValues([[String(payload.keputusan || 'Disetujui'), note]]);
      main.getRange(row, 21).setValue(nextStage === 'SELESAI' ? 'CUKUP_DIKETAHUI' : 'PERLU_KEPUTUSAN');
      notifEvent = 'Disposisi Resmi Direktur RSUD';
      notifMsg = 'Direktur menetapkan keputusan "' + String(payload.keputusan || 'Disetujui') + '" pada tiket ' + ticketId + ' (' + rowInstalasi + ').';
      notifTargets = 'SEKRETARIS,KABID,KASI,UNIT';
    }

    logAudit_(ss, ticketId, actor, session.role, 'Validasi ' + role, note);
    dispatchNotification_(ss, ticketId, notifEvent, notifMsg, notifTargets, notifPriority);

    return { ok: true, autoArchived: autoArchived, archiveNumber: archiveNumber };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Mengunggah/mencatat Arsip Digital ke folder Google Drive (Kabid, Sekretaris, Direktur, Super Admin)
 */
function registerArchiveDocument(token, doc) {
  const session = requireSession_(token);
  if (session.role === 'UNIT' || session.role === 'KASI') {
    throw new Error('Hanya Kabid, Sekretaris Direktur, Direktur, atau Super Admin yang dapat mendaftarkan arsip.');
  }

  const tingkatAkses = String(doc.tingkatAkses || 'Umum RS');
  if (session.role === 'KABID' && tingkatAkses === 'Terbatas Direksi') {
    throw new Error('Klasifikasi Terbatas Direksi hanya dapat didaftarkan oleh Sekretaris, Direktur, atau Super Admin.');
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureSheet_(ss, CONFIG.ARCHIVE_SHEET, [
    'ID_Arsip', 'Nomor_Dokumen', 'Judul', 'Kategori', 'Unit_Terkait',
    'Tingkat_Akses', 'Tanggal_Terbit', 'Penanggung_Jawab', 'ID_Tiket_Terkait',
    'Link_Drive', 'Status_Dokumen'
  ]);
  const folder = getOrCreateFolder_(CONFIG.ARCHIVE_FOLDER_NAME);
  let fileUrl = String(doc.externalUrl || '').trim();

  if (doc.base64Content && doc.fileName) {
    const blob = Utilities.newBlob(
      Utilities.base64Decode(doc.base64Content),
      doc.mimeType || 'application/pdf',
      doc.fileName
    );
    const file = folder.createFile(blob);
    fileUrl = file.getUrl();
  }

  const archiveId = 'ARS-' + Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyyMMdd-HHmm');
  sheet.appendRow([
    archiveId,
    String(doc.nomorDokumen || '').trim(),
    String(doc.judul || '').trim(),
    String(doc.kategori || 'Nota Dinas'),
    String(doc.unitTerkait || session.unitScope || 'Lintas Unit'),
    tingkatAkses,
    Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd/MM/yyyy'),
    String(doc.penanggungJawab || session.namaLengkap),
    String(doc.linkedRequestId || ''),
    fileUrl,
    (session.role === 'DIREKTUR' || session.role === 'SUPER_ADMIN') ? 'Disetujui Direktur' : 'Review Sekretaris'
  ]);

  logAudit_(ss, archiveId, session.namaLengkap, session.role, 'Tambah Arsip', String(doc.judul || ''));
  return { ok: true, archiveId: archiveId, fileUrl: fileUrl };
}

/**
 * Manajemen Akun Lengkap (Buat, Edit Penuh, Reset Password, Status & Hapus)
 * Diakses oleh SUPER_ADMIN (maksimal 1 akun) dan SEKRETARIS DIREKTUR
 */
function manageUserAccount(token, action, data) {
  const session = requireSession_(token);
  if (session.role !== 'SUPER_ADMIN' && session.role !== 'SEKRETARIS') {
    throw new Error('Hanya Super Admin atau Sekretaris Direktur yang dapat mengelola akun & hak akses.');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(CONFIG.USERS_SHEET);
    const users = cleanupDuplicateSuperAdmins_(ss);

    if (action === 'create') {
      const uname = String(data.username || '').trim().toLowerCase();
      const pwd = String(data.password || '').trim();
      if (uname.length < 3 || pwd.length < 4) {
        throw new Error('Username minimal 3 karakter dan password minimal 4 karakter.');
      }
      if (users.some(u => u.username.toLowerCase() === uname)) {
        throw new Error('Username "' + uname + '" sudah digunakan.');
      }
      const roleVal = String(data.role || 'UNIT').toUpperCase();
      if (roleVal === 'SUPER_ADMIN' && users.some(u => u.role === 'SUPER_ADMIN')) {
        throw new Error('Sistem dikunci hanya untuk 1 akun Super Admin.');
      }
      let maxNum = 0;
      users.forEach(u => {
        const m = /^USR-(\d+)$/i.exec(String(u.id || ''));
        if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
      });
      const newId = 'USR-' + String(maxNum + 1).padStart(3, '0');
      const nowStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd/MM/yyyy HH:mm');
      const isGlobal = roleVal === 'SUPER_ADMIN' || roleVal === 'SEKRETARIS' || roleVal === 'DIREKTUR';
      sheet.appendRow([
        newId,
        uname,
        pwd,
        String(data.namaLengkap || '').trim(),
        String(data.jabatan || '').trim(),
        roleVal,
        isGlobal ? 'Semua Unit' : String(data.unitScope || 'Instalasi Gawat Darurat (IGD)'),
        isGlobal ? 'Semua Bidang' : String(data.bidangScope || 'Bidang Pelayanan Kesehatan'),
        data.statusAktif === false ? 'NONAKTIF' : 'AKTIF',
        nowStr
      ]);
      logAudit_(ss, newId, session.namaLengkap, session.role, 'Tambah Akun', uname + ' (' + roleVal + ')');
      return { ok: true, userId: newId };
    }

    const origUname = String(data.originalUsername || '').trim().toLowerCase();
    const target =
      (origUname ? users.find(u => u.id === data.id && u.username.toLowerCase() === origUname) : null) ||
      (origUname ? users.find(u => u.username.toLowerCase() === origUname) : null) ||
      users.find(u => u.id === data.id);
    if (!target) throw new Error('Akun tidak ditemukan.');

    if (action === 'update_full') {
      const uname = String(data.username || target.username).trim().toLowerCase();
      const pwd = String(data.password || target.password).trim();
      const nama = String(data.namaLengkap || target.namaLengkap).trim();
      const jab = String(data.jabatan || target.jabatan).trim();
      const roleVal = String(data.role || target.role).toUpperCase();
      if (uname.length < 3 || pwd.length < 4) {
        throw new Error('Username minimal 3 karakter dan password minimal 4 karakter.');
      }
      if (users.some(u => u.rowIndex !== target.rowIndex && u.username.toLowerCase() === uname)) {
        throw new Error('Username "' + uname + '" sudah digunakan oleh akun lain.');
      }
      if (roleVal === 'SUPER_ADMIN' && users.some(u => u.rowIndex !== target.rowIndex && u.role === 'SUPER_ADMIN')) {
        throw new Error('Sistem dikunci hanya untuk 1 akun Super Admin.');
      }
      const isGlobal = roleVal === 'SUPER_ADMIN' || roleVal === 'SEKRETARIS' || roleVal === 'DIREKTUR';
      const uScope = isGlobal ? 'Semua Unit' : String(data.unitScope || target.unitScope || 'Instalasi Gawat Darurat (IGD)').trim();
      const bScope = isGlobal ? 'Semua Bidang' : String(data.bidangScope || target.bidangScope || 'Bidang Pelayanan Kesehatan').trim();
      const isSelf = target.username.toLowerCase() === session.username.toLowerCase();
      const statusStr = isSelf ? 'AKTIF' : (data.statusAktif === false ? 'NONAKTIF' : 'AKTIF');

      sheet.getRange(target.rowIndex, 2, 1, 8).setValues([[
        uname, pwd, nama, jab, roleVal, uScope, bScope, statusStr
      ]]);
      logAudit_(ss, target.id, session.namaLengkap, session.role, 'Edit Akun Lengkap', uname + ' -> ' + roleVal + ' (' + uScope + ')');
      return { ok: true };
    }

    if (action === 'reset_password') {
      const newPwd = String(data.newPassword || '').trim();
      if (newPwd.length < 4) throw new Error('Password baru minimal 4 karakter.');
      sheet.getRange(target.rowIndex, 3).setValue(newPwd);
      logAudit_(ss, target.id, session.namaLengkap, session.role, 'Reset Password', target.username);
      return { ok: true };
    }

    if (action === 'toggle_active') {
      if (target.username.toLowerCase() === session.username.toLowerCase()) {
        throw new Error('Tidak dapat menonaktifkan akun Anda sendiri.');
      }
      const nextStatus = target.statusAktif ? 'NONAKTIF' : 'AKTIF';
      sheet.getRange(target.rowIndex, 9).setValue(nextStatus);
      logAudit_(ss, target.id, session.namaLengkap, session.role, 'Ubah Status Akun', target.username + ' -> ' + nextStatus);
      return { ok: true, statusAktif: nextStatus === 'AKTIF' };
    }

    if (action === 'delete') {
      if (target.username.toLowerCase() === session.username.toLowerCase()) {
        throw new Error('Tidak dapat menghapus akun yang sedang Anda gunakan.');
      }
      sheet.deleteRow(target.rowIndex);
      logAudit_(ss, target.id, session.namaLengkap, session.role, 'Hapus Akun', target.username);
      return { ok: true };
    }

    throw new Error('Aksi kelola akun tidak dikenali.');
  } finally {
    lock.releaseLock();
  }
}

/**
 * Manajemen Master Unit & Pemetaan Struktur 3 Bidang/Bagian & 8 Seksi/Sub Bagian (Master_Unit_Pejabat)
 * Diakses oleh SUPER_ADMIN dan SEKRETARIS DIREKTUR
 */
function manageMasterUnit(token, action, data) {
  const session = requireSession_(token);
  if (session.role !== 'SUPER_ADMIN' && session.role !== 'SEKRETARIS') {
    throw new Error('Hanya Super Admin atau Sekretaris Direktur yang dapat mengelola Master Unit.');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    seedMasterUnitsIfEmpty_(ss);
    const sheet = ss.getSheetByName(CONFIG.MASTER_SHEET);
    const units = readMasterUnits_(ss);

    if (action === 'create') {
      const namaUnit = String(data.namaUnit || '').trim();
      const bidang = String(data.bidang || 'Bidang Pelayanan Kesehatan').trim();
      const seksi = String(data.seksi || 'Seksi Pelayanan Medik dan Penunjang Medik').trim();
      if (namaUnit.length < 3) throw new Error('Nama unit minimal 3 karakter.');
      if (units.some(u => u.namaUnit.toLowerCase() === namaUnit.toLowerCase())) {
        throw new Error('Unit "' + namaUnit + '" sudah terdaftar.');
      }
      let maxNum = 0;
      units.forEach(u => {
        const m = /^UNT-(\d+)$/i.exec(String(u.id || ''));
        if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
      });
      const newId = 'UNT-' + String(maxNum + 1).padStart(3, '0');
      sheet.appendRow([newId, namaUnit, bidang, seksi, '', '']);
      logAudit_(ss, newId, session.namaLengkap, session.role, 'Tambah Master Unit', namaUnit + ' -> ' + seksi + ' (' + bidang + ')');
      return { ok: true, id: newId };
    }

    const target = units.find(u => u.id === data.id);
    if (!target) throw new Error('Data unit tidak ditemukan.');

    if (action === 'update') {
      const namaUnit = String(data.namaUnit || target.namaUnit).trim();
      const bidang = String(data.bidang || target.bidang).trim();
      const seksi = String(data.seksi || target.seksi).trim();
      if (namaUnit.length < 3) throw new Error('Nama unit minimal 3 karakter.');
      if (units.some(u => u.rowIndex !== target.rowIndex && u.namaUnit.toLowerCase() === namaUnit.toLowerCase())) {
        throw new Error('Nama unit "' + namaUnit + '" sudah dipakai unit lain.');
      }
      sheet.getRange(target.rowIndex, 2, 1, 3).setValues([[namaUnit, bidang, seksi]]);
      logAudit_(ss, target.id, session.namaLengkap, session.role, 'Edit Pemetaan Unit', namaUnit + ' -> ' + seksi + ' (' + bidang + ')');
      return { ok: true };
    }

    if (action === 'delete') {
      sheet.deleteRow(target.rowIndex);
      logAudit_(ss, target.id, session.namaLengkap, session.role, 'Hapus Master Unit', target.namaUnit);
      return { ok: true };
    }

    throw new Error('Aksi Master Unit tidak dikenali.');
  } finally {
    lock.releaseLock();
  }
}

function seedMasterUnitsIfEmpty_(ss) {
  const sheet = ensureSheet_(ss, CONFIG.MASTER_SHEET, [
    'ID_Unit', 'Instalasi', 'Bidang_Pembina', 'Seksi_Subbag',
    'Nama_Kasi', 'Nama_Kabid'
  ]);
  if (sheet.getLastRow() >= 2) return;
  const defaults = [
    ['UNT-001', 'Instalasi Gawat Darurat (IGD)', 'Bidang Pelayanan Kesehatan', 'Seksi Pelayanan Medik dan Penunjang Medik', 'dr. Dina Sekar', 'dr. iin.indriati'],
    ['UNT-002', 'Instalasi Bedah Sentral (IBS)', 'Bidang Pelayanan Kesehatan', 'Seksi Pelayanan Medik dan Penunjang Medik', 'dr. Dina Sekar', 'dr. iin.indriati'],
    ['UNT-003', 'Instalasi Rawat Jalan', 'Bidang Pelayanan Kesehatan', 'Seksi Pelayanan Medik dan Penunjang Medik', 'dr. Dina Sekar', 'dr. iin.indriati'],
    ['UNT-004', 'Instalasi Farmasi', 'Bidang Pelayanan Kesehatan', 'Seksi Pelayanan Medik dan Penunjang Medik', 'dr. Dina Sekar', 'dr. iin.indriati'],
    ['UNT-005', 'Instalasi Laboratorium', 'Bidang Pelayanan Kesehatan', 'Seksi Pelayanan Medik dan Penunjang Medik', 'dr. Dina Sekar', 'dr. iin.indriati'],
    ['UNT-006', 'Instalasi Radiologi', 'Bidang Pelayanan Kesehatan', 'Seksi Pelayanan Medik dan Penunjang Medik', 'dr. Dina Sekar', 'dr. iin.indriati'],
    ['UNT-007', 'Rekam Medis & Pendaftaran', 'Bidang Pelayanan Kesehatan', 'Seksi Pelayanan Medik dan Penunjang Medik', 'dr. Dina Sekar', 'dr. iin.indriati'],
    ['UNT-008', 'NICU & Perinatologi', 'Bidang Pelayanan Kesehatan', 'Seksi Keperawatan dan Kebidanan', 'dr. Hatim Alwan, M.K.M', 'dr. iin.indriati'],
    ['UNT-009', 'PONEK & VK', 'Bidang Pelayanan Kesehatan', 'Seksi Keperawatan dan Kebidanan', 'dr. Hatim Alwan, M.K.M', 'dr. iin.indriati'],
    ['UNT-010', 'Rawat Inap Zona Soekarno', 'Bidang Pelayanan Kesehatan', 'Seksi Keperawatan dan Kebidanan', 'dr. Hatim Alwan, M.K.M', 'dr. iin.indriati'],
    ['UNT-011', 'Rawat Inap Moh. Hatta', 'Bidang Pelayanan Kesehatan', 'Seksi Keperawatan dan Kebidanan', 'dr. Hatim Alwan, M.K.M', 'dr. iin.indriati'],
    ['UNT-012', 'Rawat Inap Sutan Syahrir & PICU', 'Bidang Pelayanan Kesehatan', 'Seksi Keperawatan dan Kebidanan', 'dr. Hatim Alwan, M.K.M', 'dr. iin.indriati'],
    ['UNT-013', 'Rawat Inap Soekarni', 'Bidang Pelayanan Kesehatan', 'Seksi Keperawatan dan Kebidanan', 'dr. Hatim Alwan, M.K.M', 'dr. iin.indriati'],
    ['UNT-014', 'Rawat Inap Fatmawati', 'Bidang Pelayanan Kesehatan', 'Seksi Keperawatan dan Kebidanan', 'dr. Hatim Alwan, M.K.M', 'dr. iin.indriati'],
    ['UNT-015', 'Instalasi Gizi', 'Bidang Pelayanan Kesehatan', 'Seksi Pelayanan Non Medik', 'dr. Tuti Susilawati, M.K.M', 'dr. iin.indriati'],
    ['UNT-016', 'Instalasi CSSD & Laundry', 'Bidang Pelayanan Kesehatan', 'Seksi Pelayanan Non Medik', 'dr. Tuti Susilawati, M.K.M', 'dr. iin.indriati'],
    ['UNT-017', 'Instalasi Sanitasi & Kesling', 'Bidang Pelayanan Kesehatan', 'Seksi Pelayanan Non Medik', 'dr. Tuti Susilawati, M.K.M', 'dr. iin.indriati'],
    ['UNT-018', 'Instalasi Pemulasaraan Jenazah', 'Bidang Pelayanan Kesehatan', 'Seksi Pelayanan Non Medik', 'dr. Tuti Susilawati, M.K.M', 'dr. iin.indriati'],
    ['UNT-019', 'Instalasi Pemeliharaan Sarana (IPSRS)', 'Bidang Sarana Prasarana dan SDM', 'Seksi Sarana Prasarana', 'Kasi Sarpras', 'Kabid Sarpras & SDM'],
    ['UNT-020', 'Instalasi SIM RS', 'Bidang Sarana Prasarana dan SDM', 'Seksi Sarana Prasarana', 'dr. Mia', 'Kabid Sarpras & SDM'],
    ['UNT-021', 'Unit Pengembangan SDM & Diklat', 'Bidang Sarana Prasarana dan SDM', 'Seksi SDM', 'Kasi SDM', 'Kabid Sarpras & SDM'],
    ['UNT-022', 'Instalasi Humas & PKRS', 'Bagian Tata Usaha', 'Sub Bagian Umum dan Kepegawaian', 'Sunarya, SKM', 'Hj. Maesaroh, M.K.M'],
    ['UNT-023', 'Unit Perencanaan & Evaluasi RBA', 'Bagian Tata Usaha', 'Sub Bagian Perencanaan', 'Kasubbag Perencanaan', 'Hj. Maesaroh, M.K.M'],
    ['UNT-024', 'Kasir & Keuangan', 'Bagian Tata Usaha', 'Sub Bagian Keuangan', 'Kasubbag Keuangan', 'Hj. Maesaroh, M.K.M'],
    ['UNT-025', 'Instalasi Casemix', 'Bagian Tata Usaha', 'Sub Bagian Keuangan', 'Kasubbag Keuangan', 'Hj. Maesaroh, M.K.M']
  ];
  sheet.getRange(2, 1, defaults.length, defaults[0].length).setValues(defaults);
}

function readMasterUnits_(ss) {
  const sheet = ss.getSheetByName(CONFIG.MASTER_SHEET);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 4).getValues();
  return data.map((r, idx) => ({
    rowIndex: idx + 2,
    id: String(r[0] || ('UNT-' + String(idx + 1).padStart(3, '0'))),
    namaUnit: String(r[1] || '').trim(),
    bidang: String(r[2] || 'Bidang Pelayanan Kesehatan').trim(),
    seksi: String(r[3] || 'Seksi Pelayanan Medik dan Penunjang Medik').trim()
  })).filter(u => u.namaUnit);
}

/**
 * Backup Drive manual melalui Web App (SUPER_ADMIN & SEKRETARIS DIREKTUR)
 */
function runManualBackup(token) {
  const session = requireSession_(token);
  if (session.role !== 'SUPER_ADMIN' && session.role !== 'SEKRETARIS') {
    throw new Error('Hanya Super Admin atau Sekretaris Direktur yang dapat menjalankan backup manual.');
  }
  return runScheduledDriveBackup('Manual oleh ' + session.namaLengkap);
}

/* ============================================================================
 * FUNGSI PEMBANTU NORMALISASI & FORMAT
 * ============================================================================ */

function normalizeUnitName_(raw) {
  const s = String(raw || '').trim();
  const l = s.toLowerCase();
  if (!s) return 'Unit RSUD';
  if (l.indexOf('soekarni') !== -1 || l.indexOf('soekarani') !== -1) return 'Rawat Inap Soekarni';
  if (l.indexOf('soekarno') !== -1) return 'Rawat Inap Zona Soekarno';
  if (l.indexOf('hatta') !== -1) return 'Rawat Inap Moh. Hatta';
  if (l.indexOf('fatmawati') !== -1) return 'Rawat Inap Fatmawati';
  if (l.indexOf('syahrir') !== -1 || l.indexOf('picu') !== -1) return 'Rawat Inap Sutan Syahrir & PICU';
  if (l.indexOf('nicu') !== -1 || l.indexOf('perina') !== -1) return 'NICU & Perinatologi';
  if (l.indexOf('ponek') !== -1 || l === 'vk') return 'PONEK & VK';
  if (l.indexOf('ibs') !== -1 || l.indexOf('bedah') !== -1) return 'Instalasi Bedah Sentral (IBS)';
  if (l.indexOf('gizi') !== -1) return 'Instalasi Gizi';
  if (l.indexOf('farmasi') !== -1) return 'Instalasi Farmasi';
  if (l.indexOf('igd') !== -1 || l.indexOf('gawat darurat') !== -1) return 'Instalasi Gawat Darurat (IGD)';
  if (l.indexOf('lab') !== -1) return 'Instalasi Laboratorium';
  if (l.indexOf('radio') !== -1) return 'Instalasi Radiologi';
  if (l.indexOf('ipsr') !== -1) return 'Instalasi Pemeliharaan Sarana (IPSRS)';
  if (l.indexOf('rekam') !== -1) return 'Rekam Medis & Pendaftaran';
  if (l.indexOf('sim rs') !== -1 || l.indexOf('simrs') !== -1) return 'Instalasi SIM RS';
  if (l.indexOf('jenazah') !== -1) return 'Instalasi Pemulasaraan Jenazah';
  if (l.indexOf('sanitasi') !== -1 || l.indexOf('kesling') !== -1) return 'Instalasi Sanitasi & Kesling';
  if (l.indexOf('cssd') !== -1 || l.indexOf('loundry') !== -1) return 'Instalasi CSSD & Laundry';
  if (l.indexOf('kasir') !== -1) return 'Kasir & Keuangan';
  if (l.indexOf('rawat jalan') !== -1) return 'Instalasi Rawat Jalan';
  if (l.indexOf('humas') !== -1) return 'Instalasi Humas & PKRS';
  if (l.indexOf('casemix') !== -1) return 'Instalasi Casemix';
  return s;
}

function inferSeksi_(unit) {
  const u = String(unit || '').toLowerCase();
  if (u.indexOf('ipsrs') !== -1 || u.indexOf('sarana') !== -1 || u.indexOf('sim rs') !== -1) return 'Seksi Sarana Prasarana';
  if (u.indexOf('sdm') !== -1 || u.indexOf('diklat') !== -1) return 'Seksi SDM';
  if (u.indexOf('kasir') !== -1 || u.indexOf('keuangan') !== -1 || u.indexOf('casemix') !== -1) return 'Sub Bagian Keuangan';
  if (u.indexOf('perencanaan') !== -1 || u.indexOf('rba') !== -1) return 'Sub Bagian Perencanaan';
  if (u.indexOf('humas') !== -1 || u.indexOf('umum') !== -1 || u.indexOf('kepegawaian') !== -1) return 'Sub Bagian Umum dan Kepegawaian';
  if (u.indexOf('gizi') !== -1 || u.indexOf('cssd') !== -1 || u.indexOf('laundry') !== -1 || u.indexOf('sanitasi') !== -1 || u.indexOf('jenazah') !== -1) return 'Seksi Pelayanan Non Medik';
  if (u.indexOf('rawat inap') !== -1 || u.indexOf('ranap') !== -1 || u.indexOf('nicu') !== -1 || u.indexOf('picu') !== -1 || u.indexOf('ponek') !== -1 || u.indexOf('vk') !== -1) return 'Seksi Keperawatan dan Kebidanan';
  return 'Seksi Pelayanan Medik dan Penunjang Medik';
}

function inferBidang_(unit) {
  const seksi = inferSeksi_(unit);
  if (seksi.indexOf('Sarana Prasarana') !== -1 || seksi.indexOf('Seksi SDM') !== -1) {
    return 'Bidang Sarana Prasarana dan SDM';
  }
  if (seksi.indexOf('Sub Bagian') !== -1) {
    return 'Bagian Tata Usaha';
  }
  return 'Bidang Pelayanan Kesehatan';
}

function inferBudget_(text) {
  const t = String(text || '').toLowerCase();
  if (t.indexOf('2027') !== -1) return 'RBA 2027';
  if (t.indexOf('2026') !== -1 || t.indexOf('tahun ini') !== -1 || t.indexOf('dibelanjakan') !== -1 || t.indexOf('sudah beli') !== -1) return 'Anggaran Berjalan 2026';
  if (t.indexOf('sop') !== -1 || t.indexOf('kebijakan') !== -1 || t.indexOf('direktur') !== -1) return 'Kebijakan Non-Anggaran';
  return 'Evaluasi Anggaran';
}

function inferStage_(kasi, kabid) {
  if (!kasi && !kabid) return 'DIAJUKAN_UNIT';
  if (kasi && !kabid) return 'ANALISIS_KASI';
  return 'VALIDASI_KABID';
}

function classifyCategory_(text) {
  const t = String(text || '').toLowerCase();
  if (t.indexOf('nuha') !== -1 || t.indexOf('server') !== -1 || t.indexOf('pacs') !== -1 || t.indexOf('lis') !== -1) return 'SIM RS & IT';
  if (t.indexOf('monitor') !== -1 || t.indexOf('pump') !== -1 || t.indexOf('alkes') !== -1 || t.indexOf('ventilator') !== -1 || t.indexOf('inkubator') !== -1) return 'Alkes & Medis';
  if (t.indexOf('sdm') !== -1 || t.indexOf('perawat') !== -1 || t.indexOf('tenaga') !== -1) return 'SDM & Kompetensi';
  if (t.indexOf('sop') !== -1 || t.indexOf('kebijakan') !== -1 || t.indexOf('dpjp') !== -1 || t.indexOf('kepdir') !== -1) return 'SOP & Kebijakan';
  return 'Sarpras & Fasilitas';
}

function formatDate_(v) {
  if (v instanceof Date) {
    return Utilities.formatDate(v, 'Asia/Jakarta', 'dd/MM/yyyy HH:mm');
  }
  return String(v || '');
}

function readSheetObjects_(ss, name) {
  const sheet = ss.getSheetByName(name);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  return data.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, i) => { obj[h] = formatDate_(row[i]); });
    return obj;
  });
}

function logAudit_(ss, ticketId, actor, role, action, note) {
  const sheet = ss.getSheetByName(CONFIG.AUDIT_SHEET);
  if (!sheet) return;
  sheet.appendRow([
    'AUD-' + Date.now(),
    Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd/MM/yyyy HH:mm:ss'),
    ticketId, actor, role, action, note
  ]);
}

function getOrCreateFolder_(name) {
  const it = DriveApp.getFoldersByName(name);
  return it.hasNext() ? it.next() : DriveApp.createFolder(name);
}
`,
  },
  {
    id: 'trigger-backup-gs',
    filename: 'TriggerBackup.gs',
    language: 'javascript',
    title: 'Notifikasi Otomatis & Auto-Backup Google Drive (TriggerBackup.gs)',
    purpose:
      'Mengelola trigger otomatis saat Google Form masuk, pengiriman email/WhatsApp alert kepada Kasi/Kabid/Sekretaris, pengingat SLA 08:00 WIB, serta backup otomatis terjadwal (JSON + Salinan Spreadsheet) pukul 23:00 WIB ke Google Drive tanpa memerlukan sesi login interaktif.',
    code: `/**
 * SIM-SETDIR RSUD — Mesin Notifikasi Otomatis & Backup Terjadwal (TriggerBackup.gs)
 * Menggunakan fungsi internal buildAllRequests_(ss) agar trigger terjadwal tetap berjalan
 * aman tanpa memerlukan token sesi Web App.
 */

function installAllTriggers() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));

  ScriptApp.newTrigger('onFormSubmitNotify')
    .forSpreadsheet(ss)
    .onFormSubmit()
    .create();

  ScriptApp.newTrigger('runScheduledDriveBackup')
    .timeBased()
    .everyDays(1)
    .atHour(23)
    .create();

  ScriptApp.newTrigger('checkOverdueSLA')
    .timeBased()
    .everyDays(1)
    .atHour(8)
    .create();

  return { ok: true, message: '3 Trigger otomatis (Form Submit, Backup 23:00, SLA 08:00) aktif.' };
}

/**
 * Trigger otomatis saat Google Form menerima laporan baru dari unit RS
 */
function onFormSubmitNotify(e) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = e && e.range ? e.range.getSheet() : findMainSheet_(ss);
  const row = e && e.range ? e.range.getRow() : sheet.getLastRow();
  const vals = sheet.getRange(row, 1, 1, 11).getValues()[0];

  const pelapor = vals[1];
  const instalasi = normalizeUnitName_(vals[4]);
  const kendala = String(vals[5] || '');
  const kebutuhan = String(vals[6] || '');
  const ticketId = 'RSUD-26-' + String(Math.max(1, row - 1)).padStart(3, '0');

  sheet.getRange(row, 12, 1, 10).setValues([[
    ticketId,
    inferBidang_(instalasi),
    classifyCategory_(kendala + ' ' + kebutuhan),
    'Tinggi',
    inferBudget_(kebutuhan),
    'DIAJUKAN_UNIT',
    '',
    '',
    '',
    'BELUM_DITENTUKAN'
  ]]);
  try {
    sheet.getRange(row, 1, 1, 21)
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP)
      .setVerticalAlignment('middle');
  } catch (err) {}

  const subject = '[SIM-SETDIR RSUD] Pengajuan Baru ' + ticketId + ' — ' + instalasi;
  const body = [
    'Yth. Sekretaris Direktur & Kepala Seksi Terkait,',
    '',
    'Terdapat pengajuan kendala/kebutuhan baru dari unit rumah sakit:',
    '• ID Tiket   : ' + ticketId,
    '• Instalasi  : ' + instalasi,
    '• Pelapor    : ' + pelapor + ' (' + vals[3] + ')',
    '• Kendala    : ' + kendala,
    '• Kebutuhan  : ' + kebutuhan,
    '',
    'Mohon segera dilakukan analisis Kasi/Kasubbag dan validasi Kabid/Kabag melalui dashboard SIM-SETDIR RSUD.'
  ].join('\\n');

  dispatchNotification_(ss, ticketId, subject, body, 'KASI,SEKRETARIS', 'Tinggi');
}

/**
 * Pengirim notifikasi terpadu (Log Sheet + Email + Webhook WhatsApp opsional)
 */
function dispatchNotification_(ss, ticketId, title, message, targetRoles, priority) {
  let statusKirim = 'Tercatat di Log';

  try {
    if (CONFIG.SECRETARY_EMAIL) {
      MailApp.sendEmail({
        to: CONFIG.SECRETARY_EMAIL,
        subject: title,
        body: message
      });
      statusKirim = 'Terkirim via Email';
    }
  } catch (err) {
    statusKirim = 'Log Only (' + err.message + ')';
  }

  if (CONFIG.WHATSAPP_WEBHOOK_URL) {
    try {
      UrlFetchApp.fetch(CONFIG.WHATSAPP_WEBHOOK_URL, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({ ticketId: ticketId, title: title, message: message, priority: priority }),
        muteHttpExceptions: true
      });
      statusKirim += ' + WA';
    } catch (e) {}
  }

  const notifSheet = ss.getSheetByName(CONFIG.NOTIF_SHEET);
  if (notifSheet) {
    notifSheet.appendRow([
      'NTF-' + Date.now(),
      Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd/MM/yyyy HH:mm:ss'),
      ticketId, title, message, targetRoles, priority, statusKirim
    ]);
  }
}

/**
 * Pengingat harian SLA pukul 08:00 WIB
 */
function checkOverdueSLA() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const built = buildAllRequests_(ss);
  const pendingKasi = built.requests.filter(r => !r.masukanKasi);
  const pendingKabid = built.requests.filter(r => r.masukanKasi && !r.masukanKabid);

  if (pendingKasi.length === 0 && pendingKabid.length === 0) return;

  const summary = [
    'Rekap Harian Pengingat Validasi SIM-SETDIR RSUD:',
    '• Menunggu Analisis Kasi/Kasubbag : ' + pendingKasi.length + ' tiket',
    '• Menunggu Validasi Kabid/Kabag   : ' + pendingKabid.length + ' tiket',
    '',
    'Daftar Tiket Belum Tervalidasi:',
    ...pendingKasi.map(r => '- [KASI] ' + r.id + ' (' + r.instalasi + ')'),
    ...pendingKabid.map(r => '- [KABID] ' + r.id + ' (' + r.instalasi + ')')
  ].join('\\n');

  dispatchNotification_(
    ss,
    'SLA-DAILY',
    '[SLA Harian] ' + (pendingKasi.length + pendingKabid.length) + ' Pengajuan Menunggu Validasi',
    summary,
    'KASI,KABID,SEKRETARIS',
    'warning'
  );
}

/**
 * Backup Otomatis Terjadwal ke Folder Google Drive (Snapshot JSON + Salinan Spreadsheet)
 */
function runScheduledDriveBackup(triggerLabel) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const folder = getOrCreateFolder_(CONFIG.BACKUP_FOLDER_NAME);
  const stamp = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyyMMdd_HHmm');
  const built = buildAllRequests_(ss);
  const archives = readSheetObjects_(ss, CONFIG.ARCHIVE_SHEET);

  const jsonText = JSON.stringify({
    exportedAt: new Date().toISOString(),
    app: CONFIG.APP_NAME,
    sourceSheet: built.mainSheetName,
    requests: built.requests,
    archives: archives
  }, null, 2);

  const jsonFile = folder.createFile('SIM-SETDIR_Backup_' + stamp + '.json', jsonText, MimeType.PLAIN_TEXT);
  DriveApp.getFileById(ss.getId()).makeCopy('SIM-SETDIR_SheetCopy_' + stamp, folder);

  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, jsonText);
  const checksum = digest.slice(0, 6).map(b => ('0' + (b & 0xFF).toString(16)).slice(-2)).join('').toUpperCase();

  const backupSheet = ss.getSheetByName(CONFIG.BACKUP_SHEET);
  if (backupSheet) {
    backupSheet.appendRow([
      'BKP-' + stamp,
      Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd/MM/yyyy HH:mm:ss'),
      triggerLabel || 'Otomatis Terjadwal',
      built.requests.length,
      archives.length,
      'SHA256-' + checksum,
      jsonFile.getId(),
      jsonFile.getUrl()
    ]);
  }

  return { ok: true, fileUrl: jsonFile.getUrl(), checksum: 'SHA256-' + checksum };
}
`,
  },
  {
    id: 'index-html',
    filename: 'Index.html',
    language: 'html',
    title: 'Antarmuka Web App Identik 1:1: Login, RBAC, Bento Ilustrasi Medis, Input Unit & Kelola Akun (Index.html)',
    purpose:
      'Template HTML lengkap untuk Google Apps Script HtmlService yang 100% identik dengan Web Preview: memiliki Gerbang Login/Aktivasi Awal, 3 Kartu Sorotan berilustrasi SVG Medis (Monitor EKG, Gedung RS, Jaringan Unit), Kartu Tiket Prioritas (.ticket-divider), 3 Grafik Bento Chart.js, Tabel 25+ Unit, Formulir Input Kendala & Kebutuhan, Modal Validasi 5 Tingkat, Arsip Digital, Kelola Akun + Reset Password 1-Klik, Backup Drive, dan Dokumen Perancangan Sistem.',
    code: `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>SIM-SETDIR RSUD — Dashboard Koordinasi Eksekutif</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
  <style>
    body { font-family: 'DM Sans', sans-serif; background: #DCE7E6; color: #1E2F2D; }
    h1, h2, h3, h4 { font-family: 'Plus Jakarta Sans', sans-serif; }
    .mono { font-family: 'JetBrains Mono', monospace; font-variant-numeric: tabular-nums; }
    .nav-active {
      position: relative; background: #EDF2F1; color: #3D5552;
      border-top-left-radius: 9999px; border-bottom-left-radius: 9999px;
    }
    .nav-active::before, .nav-active::after {
      content: ""; position: absolute; right: 0; width: 22px; height: 22px; pointer-events: none; z-index: 10;
    }
    .nav-active::before { top: -22px; border-bottom-right-radius: 22px; box-shadow: 11px 11px 0 11px #EDF2F1; }
    .nav-active::after { bottom: -22px; border-top-right-radius: 22px; box-shadow: 11px -11px 0 11px #EDF2F1; }
    .ticket-divider { position: relative; border-bottom: 1.5px dashed #DCE6E4; }
    .ticket-divider::before, .ticket-divider::after {
      content: ""; position: absolute; bottom: -10px; width: 20px; height: 20px; border-radius: 9999px; background-color: #EDF2F1; z-index: 5;
    }
    .ticket-divider::before { left: -34px; }
    .ticket-divider::after { right: -34px; }
  </style>
</head>
<body class="min-h-screen p-2 sm:p-4 lg:p-5">
  <!-- Lingkaran Dekoratif Emas Latar Belakang (Identik Referensi) -->
  <div class="fixed -top-24 -left-20 w-80 h-80 rounded-full bg-[#CA9A24] opacity-90 pointer-events-none z-0 hidden lg:block"></div>

  <!-- Toast Notifikasi -->
  <div id="toast" class="hidden fixed bottom-5 right-5 z-50 max-w-sm bg-[#3D5552] text-white text-xs px-4 py-3 rounded-2xl shadow-xl border border-[#CA9A24]/40"></div>

  <!-- ==================== LAYAR LOGIN / AKTIVASI AWAL ==================== -->
  <div id="authScreen" class="relative z-10 max-w-4xl mx-auto min-h-[calc(100vh-2.5rem)] flex items-center justify-center">
    <div class="w-full bg-white rounded-[28px] shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
      <!-- Panel Kiri Hijau Hutan -->
      <div class="md:col-span-5 bg-[#3D5552] text-white p-8 flex flex-col justify-between">
        <div>
          <div class="w-16 h-16 rounded-2xl bg-[#344946] border-2 border-[#CA9A24] flex items-center justify-center font-bold text-xl text-[#F4C74E] shadow-md">
            RS
          </div>
          <div class="mt-5 text-[11px] font-semibold tracking-wider uppercase text-[#E6B83C]">Sekretariat Direktur RSUD</div>
          <h1 class="mt-1.5 text-2xl font-bold leading-snug">SIM-SETDIR RSUD</h1>
          <p class="mt-3 text-xs text-[#DCE7E6] leading-relaxed">
            Dashboard Koordinasi Kebutuhan &amp; Kendala Unit Rumah Sakit dengan validasi berjenjang 5 tingkat (Unit → Kasi → Kabid → Sekretaris → Direktur) dan pembatasan hak akses ketat per instalasi/bidang.
          </p>
        </div>
        <div class="mt-8 pt-5 border-t border-white/10 text-[11px] text-[#B8CBC8] space-y-1.5">
          <div class="text-[#F4C74E] font-semibold">Bantuan Lupa Password Unit</div>
          <p>Password disimpan pada tab terproteksi <code>Users_HakAkses</code> tanpa hash agar Sekretaris Direktur dapat langsung melihat atau mereset password unit dalam 1 klik.</p>
        </div>
      </div>

      <!-- Panel Kanan Form -->
      <div class="md:col-span-7 p-8 bg-[#EDF2F1]/60 flex flex-col justify-center">
        <div id="authLoading" class="text-center py-12 text-xs text-[#516663]">
          Memuat database 7 tab &amp; konfigurasi akun Users_HakAkses...
        </div>

        <!-- Form Aktivasi Pertama (jika Users_HakAkses kosong) -->
        <form id="setupForm" onsubmit="handleSetupSubmit(event)" class="hidden space-y-4">
          <div>
            <span class="text-[11px] font-bold uppercase text-[#B5871B]">Aktivasi Pertama Kali</span>
            <h2 class="text-lg font-bold text-[#1E2F2D] mt-0.5">Buat Akun Super Admin Tunggal &amp; Unit</h2>
            <p class="text-xs text-[#516663] mt-1">
              Sheet <code>Users_HakAkses</code> masih kosong. Tetapkan username &amp; password untuk <strong>1 akun Super Admin</strong> (sekaligus memuat 25 data riil pengajuan unit RSUD).
            </p>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-[#1E2F2D] mb-1">Username Super Admin</label>
              <input id="setupUser" required value="admin" onkeydown="if(event.key==='Enter'){event.preventDefault();handleSetupSubmit(event);}" class="w-full px-3.5 py-2.5 text-xs bg-white border border-[#DCE6E4] rounded-xl" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-[#1E2F2D] mb-1">Nama Lengkap</label>
              <input id="setupName" required value="Chandra (Super Admin RSUD)" onkeydown="if(event.key==='Enter'){event.preventDefault();handleSetupSubmit(event);}" class="w-full px-3.5 py-2.5 text-xs bg-white border border-[#DCE6E4] rounded-xl" />
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-[#1E2F2D] mb-1">Password Awal</label>
              <input id="setupPass" type="password" required minlength="4" onkeydown="if(event.key==='Enter'){event.preventDefault();handleSetupSubmit(event);}" placeholder="Minimal 4 karakter (misal: admin123)" class="w-full px-3.5 py-2.5 text-xs bg-white border border-[#DCE6E4] rounded-xl" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-[#1E2F2D] mb-1">Konfirmasi Password</label>
              <input id="setupPass2" type="password" required minlength="4" onkeydown="if(event.key==='Enter'){event.preventDefault();handleSetupSubmit(event);}" placeholder="Ulangi password lalu tekan Enter" class="w-full px-3.5 py-2.5 text-xs bg-white border border-[#DCE6E4] rounded-xl" />
            </div>
          </div>
          <label class="flex items-start gap-2.5 text-xs text-[#394E4B] bg-white p-3.5 rounded-xl border border-[#DCE6E4]">
            <input id="setupSeed" type="checkbox" checked class="mt-0.5" />
            <span>Sekaligus buat akun awal lintas peran (Sekretaris, Direktur, Kabid/Kabag, Kasi/Kasubbag, serta Unit IGD, Lab, Farmasi, IPSRS) dengan password yang sama.</span>
          </label>
          <div id="setupErr" class="hidden text-xs text-[#C83E3B] font-semibold"></div>
          <button id="setupSubmitBtn" type="submit" class="w-full py-3 text-xs font-bold text-white bg-[#3D5552] hover:bg-[#2E423F] rounded-xl shadow">
            Aktifkan Sistem &amp; Masuk Dashboard (Tekan Enter)
          </button>
        </form>

        <!-- Form Login Reguler -->
        <form id="loginForm" onsubmit="handleLoginSubmit(event)" class="hidden space-y-4">
          <div>
            <span class="text-[11px] font-bold uppercase text-[#B5871B]">Portal Koordinasi Internal RSUD</span>
            <h2 class="text-lg font-bold text-[#1E2F2D] mt-0.5">Masuk ke Dashboard SIM-SETDIR</h2>
            <p class="text-xs text-[#516663] mt-1">
              Menu dan visibilitas data otomatis mengikuti hak akses akun instalasi/bidang Anda. Sesi tetap tersimpan meskipun halaman di-refresh.
            </p>
          </div>
          <div>
            <label class="block text-xs font-semibold text-[#1E2F2D] mb-1">Username</label>
            <input id="loginUser" required onkeydown="if(event.key==='Enter'){event.preventDefault();handleLoginSubmit(event);}" placeholder="Contoh: admin / sekdir / direktur / unit.igd" class="w-full px-3.5 py-2.5 text-xs bg-white border border-[#DCE6E4] rounded-xl" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-[#1E2F2D] mb-1">Password</label>
            <input id="loginPass" type="password" required onkeydown="if(event.key==='Enter'){event.preventDefault();handleLoginSubmit(event);}" placeholder="Masukkan password lalu tekan Enter" class="w-full px-3.5 py-2.5 text-xs bg-white border border-[#DCE6E4] rounded-xl" />
          </div>
          <div id="loginErr" class="hidden text-xs text-[#C83E3B] font-semibold"></div>
          <button id="loginBtn" type="submit" class="w-full py-3 text-xs font-bold text-white bg-[#3D5552] hover:bg-[#2E423F] rounded-xl shadow">
            Masuk Dashboard (Tekan Enter)
          </button>
          <div id="quickUserList" class="pt-3 border-t border-[#DCE6E4]"></div>
        </form>
      </div>
    </div>
  </div>

  <!-- ==================== SHELL UTAMA DASHBOARD ==================== -->
  <div id="appShell" class="hidden relative z-10 max-w-[1440px] mx-auto min-h-[calc(100vh-2.5rem)] bg-[#EDF2F1] rounded-[28px] shadow-[0_24px_60px_rgba(32,52,49,0.16)] flex flex-col lg:flex-row overflow-hidden">
    <!-- Bilah Sisi Hijau Hutan (#3D5552) -->
    <aside class="w-full lg:w-64 bg-[#3D5552] text-white flex flex-col justify-between shrink-0 select-none">
      <div>
        <!-- Blok Profil Atas (#344946) -->
        <div class="bg-[#344946] px-6 pt-8 pb-6 text-center">
          <div class="relative w-20 h-20 mx-auto">
            <svg viewBox="0 0 88 88" class="w-20 h-20 -rotate-45">
              <circle cx="44" cy="44" r="40" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2.5"></circle>
              <circle cx="44" cy="44" r="40" fill="none" stroke="#CA9A24" stroke-width="2.8" stroke-dasharray="195 260" stroke-linecap="round"></circle>
            </svg>
            <div class="absolute inset-2 rounded-full bg-[#293B39] flex flex-col items-center justify-center text-[#F4C74E]">
              <span id="avatarInitials" class="text-base font-bold tracking-wider">SD</span>
              <span class="text-[9px] font-mono uppercase tracking-widest text-[#DCE7E6]/80">RSUD</span>
            </div>
          </div>
          <h2 id="sidebarUserName" class="mt-3 text-[15px] font-bold tracking-wide text-white uppercase truncate">Sekretaris Direktur</h2>
          <p id="sidebarUserRole" class="text-xs text-[#B8CBC8] mt-0.5 truncate">SIM-SETDIR RSUD</p>
          <div id="sidebarScope" class="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#293B39] text-[11px] font-medium text-[#E6B83C]">
            Semua Unit RSUD
          </div>
          <button id="sidebarManageUsersBtn" type="button" onclick="switchView('akun')" class="hidden mt-3 w-full py-1.5 px-3 rounded-xl bg-[#CA9A24] hover:bg-[#B5871B] text-[11px] font-bold text-white shadow transition-colors">
            Kelola &amp; Edit Akun
          </button>
        </div>

        <!-- Menu Navigasi dengan Lekukan Aktif -->
        <nav id="sidebarNav" class="mt-5 pl-4 space-y-1 text-xs font-semibold"></nav>
      </div>

      <!-- Footer Bilah Sisi: Unit Aktif + Peta Jaringan Medis + Logout -->
      <div class="px-6 pt-5 pb-6 space-y-4">
        <div>
          <div class="text-[11px] font-semibold uppercase tracking-wider text-[#E6B83C]">Unit Terhubung</div>
          <div class="mt-2.5 flex items-center">
            <div class="w-8 h-8 rounded-full bg-[#2B3E3C] border-2 border-[#3D5552] flex items-center justify-center text-[10px] font-bold">IGD</div>
            <div class="-ml-2 w-8 h-8 rounded-full bg-[#2B3E3C] border-2 border-[#3D5552] flex items-center justify-center text-[10px] font-bold">LAB</div>
            <div class="-ml-2 w-8 h-8 rounded-full bg-[#2B3E3C] border-2 border-[#3D5552] flex items-center justify-center text-[10px] font-bold">FRM</div>
            <div class="-ml-2 w-8 h-8 rounded-full bg-[#2B3E3C] border-2 border-[#3D5552] flex items-center justify-center text-[10px] font-bold">ICU</div>
            <div class="-ml-2 w-9 h-9 rounded-full bg-[#CA9A24] border-2 border-[#3D5552] flex items-center justify-center text-[11px] font-bold text-white shadow-sm">+21</div>
          </div>
        </div>

        <!-- Ilustrasi Jaringan Unit RSUD -->
        <div class="pt-1">
          <svg viewBox="0 0 210 76" fill="none" class="w-full h-16 opacity-90">
            <circle cx="30" cy="24" r="2" fill="#DCE7E6" fill-opacity="0.35"/><circle cx="52" cy="18" r="2" fill="#DCE7E6" fill-opacity="0.35"/><circle cx="74" cy="28" r="2" fill="#DCE7E6" fill-opacity="0.35"/><circle cx="96" cy="20" r="2" fill="#DCE7E6" fill-opacity="0.35"/><circle cx="118" cy="30" r="2" fill="#DCE7E6" fill-opacity="0.35"/><circle cx="140" cy="22" r="2" fill="#DCE7E6" fill-opacity="0.35"/><circle cx="162" cy="28" r="2" fill="#DCE7E6" fill-opacity="0.35"/><circle cx="42" cy="48" r="2" fill="#DCE7E6" fill-opacity="0.35"/><circle cx="84" cy="54" r="2" fill="#DCE7E6" fill-opacity="0.35"/><circle cx="128" cy="52" r="2" fill="#DCE7E6" fill-opacity="0.35"/><circle cx="168" cy="50" r="2" fill="#DCE7E6" fill-opacity="0.35"/>
            <path d="M34 30 Q72 8 108 36" stroke="#CA9A24" stroke-width="1.4" stroke-dasharray="3 2.5"/>
            <path d="M52 58 Q82 34 108 36" stroke="#CA9A24" stroke-width="1.4"/>
            <path d="M108 36 Q144 12 176 28" stroke="#CA9A24" stroke-width="1.4"/>
            <path d="M108 36 Q142 54 172 58" stroke="#CA9A24" stroke-width="1.4" stroke-dasharray="3 2.5"/>
            <circle cx="34" cy="30" r="3" fill="#E6B83C"/><circle cx="52" cy="58" r="2.8" fill="#E6B83C"/><circle cx="176" cy="28" r="3" fill="#E6B83C"/><circle cx="172" cy="58" r="2.8" fill="#E6B83C"/>
            <circle cx="108" cy="36" r="7" fill="#CA9A24" fill-opacity="0.25"/><circle cx="108" cy="36" r="4" fill="#F2C94C" stroke="#FFFFFF" stroke-width="1.2"/>
          </svg>
        </div>

        <button onclick="handleLogout()" class="w-full py-2.5 px-3.5 rounded-xl bg-[#344946] hover:bg-[#293B39] text-xs font-semibold text-[#F4C74E] transition-colors">
          Keluar Sesi (Logout)
        </button>
      </div>
    </aside>

    <!-- Area Kerja Utama (#EDF2F1) -->
    <main class="flex-1 flex flex-col min-w-0">
      <header class="px-6 lg:px-8 pt-5 pb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div class="text-sm text-[#516663]">SIM-SETDIR RSUD / <span id="headerTitle" class="font-bold text-[#1E2F2D]">Ikhtisar &amp; Unit</span></div>
          <div id="sheetInfoLine" class="text-[11px] text-[#7B8E8B] mt-0.5"></div>
        </div>
        <div class="flex flex-wrap items-center gap-2.5">
          <span id="headerRoleBadge" class="px-3 py-1.5 rounded-xl bg-white border border-[#DCE6E4] text-xs font-semibold text-[#1E2F2D]"></span>
          <button onclick="switchView('notifikasi')" class="px-3 py-1.5 text-xs font-semibold text-[#1E2F2D] bg-white border border-[#DCE6E4] rounded-xl hover:bg-[#F7FAF9]">
            Notifikasi (<span id="notifCountBadge" class="mono font-bold text-[#B5871B]">0</span>)
          </button>
          <button id="topManageUsersBtn" onclick="switchView('akun')" class="hidden px-3.5 py-2 text-xs font-bold text-white bg-[#CA9A24] hover:bg-[#B5871B] rounded-xl shadow-sm">
            Kelola &amp; Edit Akun
          </button>
          <button id="topInputBtn" onclick="switchView('input')" class="px-3.5 py-2 text-xs font-semibold text-white bg-[#3D5552] rounded-xl hover:bg-[#2E423F] shadow-sm">
            + Input Pengajuan Unit
          </button>
        </div>
      </header>

      <div class="px-6 lg:px-8 pb-8 pt-2 space-y-6 flex-1 overflow-y-auto">
        <!-- ==================== VIEW 1: IKHTISAR & UNIT (BENTO LENGKAP) ==================== -->
        <section id="view-ikhtisar" class="space-y-6">
          <!-- Baris 1: 3 Kartu Sorotan Atas dengan Ilustrasi Medis SVG -->
          <div id="heroCardsGrid" class="grid grid-cols-1 md:grid-cols-3 gap-5"></div>

          <!-- Baris 2: Bento Tengah (Kartu Tiket Prioritas 7 Kolom + Grafik Batang 5 Kolom) -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div class="lg:col-span-7 bg-white rounded-[24px] p-6 shadow-sm flex flex-col justify-between">
              <div>
                <div class="flex items-center justify-between gap-3">
                  <div>
                    <h2 class="text-base font-bold text-[#1E2F2D]">Antrean Prioritas Koordinasi Unit</h2>
                    <p class="text-xs text-[#7B8E8B] mt-0.5">Ikhtisar pengajuan kritis &amp; eskalasi kebijakan Direktur</p>
                  </div>
                  <span id="criticalPillCount" class="text-xs font-semibold text-[#3D5552] bg-[#EDF2F1] px-3 py-1.5 rounded-xl mono">0 Kritis</span>
                </div>
                <div class="mt-4 pb-2.5 border-b border-[#EDF2F1] grid grid-cols-12 text-[11px] font-semibold text-[#7B8E8B]">
                  <div class="col-span-5">Instalasi &amp; Pelapor</div>
                  <div class="col-span-3">Bidang / Kategori</div>
                  <div class="col-span-2 text-center">Skor SLA</div>
                  <div class="col-span-2 text-right">Target</div>
                </div>
                <div id="priorityTicketsList" class="divide-y-0"></div>
              </div>
              <div class="mt-3 pt-3 border-t border-[#EDF2F1] flex items-center justify-between text-xs text-[#516663]">
                <span id="incompleteValidInfo">Menunggu kelengkapan validasi Kasi/Kabid</span>
                <span class="font-semibold text-[#3D5552]">Klik baris untuk detail &amp; validasi →</span>
              </div>
            </div>

            <div class="lg:col-span-5 bg-white rounded-[24px] p-6 shadow-sm flex flex-col justify-between">
              <div>
                <h2 class="text-base font-bold text-[#1E2F2D]">Statistik Beban Bidang</h2>
                <p class="text-xs text-[#7B8E8B] mt-0.5">Perbandingan tiket tervalidasi vs antrean analisis</p>
              </div>
              <div class="my-3">
                <canvas id="bentoBarChart" height="190"></canvas>
              </div>
              <div class="flex items-center justify-between text-[11px] text-[#516663] pt-2 border-t border-[#EDF2F1]">
                <span>Hijau Hutan: Tervalidasi Kabid/Sekdir</span>
                <span>Emas: Menunggu Analisis</span>
              </div>
            </div>
          </div>

          <!-- Baris 3: Bento Kedua (Donat Proporsi Kategori 4 Kolom + Kurva Tren 8 Kolom) -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div class="lg:col-span-4 bg-white rounded-[24px] p-6 shadow-sm flex flex-col justify-between">
              <div>
                <h2 class="text-base font-bold text-[#1E2F2D]">Proporsi Kategori</h2>
                <p class="text-xs text-[#7B8E8B] mt-0.5">Distribusi kendala lintas instalasi</p>
              </div>
              <div class="my-3">
                <canvas id="bentoDonutChart" height="200"></canvas>
              </div>
            </div>

            <div class="lg:col-span-8 bg-white rounded-[24px] p-6 shadow-sm flex flex-col justify-between">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 class="text-base font-bold text-[#1E2F2D]">Jadwal Koordinasi &amp; Proyeksi RBA</h2>
                  <p class="text-xs text-[#7B8E8B] mt-0.5">Kurva akumulasi penyelesaian kendala unit menuju RBA 2027</p>
                </div>
                <span class="px-3 py-1 rounded-full bg-[#3D5552] text-white text-[11px] font-bold mono">Target SLA 95%</span>
              </div>
              <div class="my-3">
                <canvas id="bentoLineChart" height="150"></canvas>
              </div>
            </div>
          </div>

          <!-- Baris 4: Tabel Lengkap Seluruh Pengajuan Unit -->
          <div class="bg-white rounded-[24px] shadow-sm overflow-hidden">
            <div class="px-6 py-4 border-b border-[#E6EEEC] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 class="text-sm font-bold text-[#1E2F2D]">Tabel Lengkap Laporan Kinerja, Kendala &amp; Kebutuhan Unit</h2>
                <p id="tableScopeNote" class="text-[11px] text-[#7B8E8B] mt-0.5"></p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <select id="filterCat" onchange="renderTable()" class="text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl px-3 py-2">
                  <option value="ALL">Semua Kategori</option>
                  <option value="Alkes & Medis">Alkes &amp; Medis</option>
                  <option value="SIM RS & IT">SIM RS &amp; IT</option>
                  <option value="Sarpras & Fasilitas">Sarpras &amp; Fasilitas</option>
                  <option value="SDM & Kompetensi">SDM &amp; Kompetensi</option>
                  <option value="SOP & Kebijakan">SOP &amp; Kebijakan</option>
                </select>
                <input id="searchBox" oninput="renderTable()" placeholder="Cari instalasi, pelapor, kendala..." class="text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl px-3.5 py-2 w-64" />
              </div>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead class="bg-[#F7FAF9] border-b border-[#E6EEEC] text-[#516663]">
                  <tr>
                    <th class="px-5 py-3.5 font-semibold">ID &amp; Tanggal</th>
                    <th class="px-4 py-3.5 font-semibold">Instalasi &amp; Pelapor</th>
                    <th class="px-4 py-3.5 font-semibold">Ringkasan Kendala &amp; Kebutuhan</th>
                    <th class="px-4 py-3.5 font-semibold">Kategori &amp; Anggaran</th>
                    <th class="px-4 py-3.5 font-semibold">Tahap Validasi</th>
                    <th class="px-5 py-3.5 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody id="tableBody" class="divide-y divide-[#EDF2F1]"></tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- ==================== VIEW 1B: REKAP & TINJAUAN SEKRETARIS / AGENDA DIREKTUR ==================== -->
        <section id="view-rekap" class="hidden space-y-5">
          <div class="bg-white rounded-[22px] border border-[#E6EEEC] p-6">
            <div class="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div id="rekapEyebrow" class="text-[11px] font-bold uppercase tracking-wider text-[#B5871B]">Rekap &amp; Penentuan Jalur Sekretaris Direktur</div>
                <h2 id="rekapHeading" class="text-lg font-bold text-[#1E2F2D] mt-0.5">Tinjauan Hasil Validasi Kepala Bidang / Kepala Bagian</h2>
                <p id="rekapSubtitle" class="text-xs text-[#516663] mt-1 max-w-2xl">
                  Tinjau usulan yang telah divalidasi Kabid/Kabag untuk menentukan apakah cukup diselesaikan ke Arsip Digital (Hanya Lihat Direktur) atau perlu diajukan untuk mendapatkan keputusan/jawaban Direktur.
                </p>
              </div>
              <button type="button" onclick="exportRekapCsv()" class="px-3.5 py-2 text-xs font-semibold text-[#1E2F2D] bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl hover:bg-[#EDF2F1]">
                Unduh Rekap CSV
              </button>
            </div>

            <!-- Baris Metrik Ringkas -->
            <div id="rekapStatsGrid" class="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3"></div>
          </div>

          <!-- Bilah Tab Segmented & Filter -->
          <div class="bg-white rounded-[22px] border border-[#E6EEEC] overflow-hidden">
            <div class="px-5 py-4 border-b border-[#E6EEEC] flex flex-wrap items-center justify-between gap-3">
              <div id="rekapTabsWrap" class="inline-flex flex-wrap items-center gap-1.5 bg-[#EDF2F1] p-1 rounded-xl"></div>
              <div class="flex flex-wrap items-center gap-2">
                <select id="rekapFilterBidang" onchange="renderRekapView()" class="text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl px-3 py-2">
                  <option value="ALL">Semua Bidang / Bagian</option>
                  <option value="Bidang Pelayanan Kesehatan">Bidang Pelayanan Kesehatan</option>
                  <option value="Bidang Sarana Prasarana dan SDM">Bidang Sarana Prasarana dan SDM</option>
                  <option value="Bagian Tata Usaha">Bagian Tata Usaha</option>
                </select>
                <input id="rekapSearchBox" oninput="renderRekapView()" placeholder="Cari ID, instalasi, usulan..." class="text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl px-3.5 py-2 w-56" />
              </div>
            </div>
            <div id="rekapListContainer" class="divide-y divide-[#EDF2F1]"></div>
          </div>
        </section>

        <!-- ==================== VIEW 2: INPUT KENDALA & KEBUTUHAN ==================== -->
        <section id="view-input" class="hidden">
          <div class="bg-white rounded-[24px] p-6 shadow-sm max-w-4xl">
            <div class="border-b border-[#E6EEEC] pb-4">
              <span class="text-[11px] font-bold uppercase text-[#B5871B]">Formulir Pelaporan Resmi Unit</span>
              <h2 class="text-lg font-bold text-[#1E2F2D] mt-0.5">Input Kendala &amp; Kebutuhan Unit Rumah Sakit</h2>
              <p class="text-xs text-[#516663] mt-1">
                Setiap laporan yang dikirim langsung tercatat di Google Sheets utama dan diteruskan secara berjenjang ke Kasi/Kasubbag, Kabid/Kabag, Sekretaris Direktur, hingga Direktur RSUD.
              </p>
            </div>
            <form id="inputRequestForm" onsubmit="handleCreateRequest(event)" class="mt-5 space-y-4">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label class="block text-xs font-semibold text-[#1E2F2D] mb-1">Asal Instalasi / Unit *</label>
                  <input id="reqInstalasi" required placeholder="Contoh: IGD / Laboratorium / Rawat Inap Soekarni" class="w-full px-3.5 py-2.5 text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl" />
                </div>
                <div>
                  <label class="block text-xs font-semibold text-[#1E2F2D] mb-1">Bidang / Bagian Pembina *</label>
                  <select id="reqBidang" class="w-full px-3.5 py-2.5 text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl">
                    <option value="Bidang Pelayanan Kesehatan">Bidang Pelayanan Kesehatan</option>
                    <option value="Bidang Sarana Prasarana dan SDM">Bidang Sarana Prasarana dan SDM</option>
                    <option value="Bagian Tata Usaha">Bagian Tata Usaha</option>
                  </select>
                </div>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label class="block text-xs font-semibold text-[#1E2F2D] mb-1">Nama Pelapor *</label>
                  <input id="reqPelapor" required class="w-full px-3.5 py-2.5 text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl" />
                </div>
                <div>
                  <label class="block text-xs font-semibold text-[#1E2F2D] mb-1">Jabatan Pelapor *</label>
                  <input id="reqJabatan" required class="w-full px-3.5 py-2.5 text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl" />
                </div>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label class="block text-xs font-semibold text-[#1E2F2D] mb-1">Kategori Kendala</label>
                  <select id="reqKategori" class="w-full px-3.5 py-2.5 text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl">
                    <option value="Alkes & Medis">Alkes &amp; Medis</option>
                    <option value="SIM RS & IT">SIM RS &amp; IT</option>
                    <option value="Sarpras & Fasilitas">Sarpras &amp; Fasilitas</option>
                    <option value="SDM & Kompetensi">SDM &amp; Kompetensi</option>
                    <option value="SOP & Kebijakan">SOP &amp; Kebijakan</option>
                  </select>
                </div>
                <div>
                  <label class="block text-xs font-semibold text-[#1E2F2D] mb-1">Tingkat Prioritas</label>
                  <select id="reqPrioritas" class="w-full px-3.5 py-2.5 text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl">
                    <option value="Kritis">Kritis (Gangguan Layanan/Emergency)</option>
                    <option value="Tinggi" selected>Tinggi</option>
                    <option value="Sedang">Sedang</option>
                    <option value="Rutin">Rutin</option>
                  </select>
                </div>
                <div>
                  <label class="block text-xs font-semibold text-[#1E2F2D] mb-1">Target Anggaran / Regulasi</label>
                  <select id="reqAnggaran" class="w-full px-3.5 py-2.5 text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl">
                    <option value="Anggaran Berjalan 2026">Anggaran Berjalan 2026</option>
                    <option value="RBA 2027">RBA 2027</option>
                    <option value="Kebijakan Non-Anggaran">Kebijakan Non-Anggaran (SOP/Kepdir)</option>
                    <option value="Evaluasi Anggaran">Evaluasi Anggaran</option>
                  </select>
                </div>
              </div>
              <div>
                <label class="block text-xs font-semibold text-[#1E2F2D] mb-1">Uraian Kendala di Lapangan *</label>
                <textarea id="reqKendala" required rows="3" placeholder="Jelaskan kendala operasional, kerusakan alkes, gangguan SIM RS NUHA, atau hambatan SOP..." class="w-full px-3.5 py-2.5 text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl"></textarea>
              </div>
              <div>
                <label class="block text-xs font-semibold text-[#1E2F2D] mb-1">Rincian Kebutuhan / Usulan Tindak Lanjut *</label>
                <textarea id="reqKebutuhan" required rows="3" placeholder="Jelaskan spesifikasi alat kesehatan, jumlah SDM, perbaikan sarpras, atau dukungan Kepdir/SOP..." class="w-full px-3.5 py-2.5 text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl"></textarea>
              </div>
              <div class="pt-2 flex justify-end gap-3">
                <button type="button" onclick="switchView('ikhtisar')" class="px-4 py-2.5 text-xs font-semibold text-[#516663] border border-[#DCE6E4] rounded-xl">Batal</button>
                <button id="submitReqBtn" type="submit" class="px-5 py-2.5 text-xs font-bold text-white bg-[#3D5552] hover:bg-[#2E423F] rounded-xl shadow">
                  Kirim Pengajuan ke Kasi &amp; Sekretaris
                </button>
              </div>
            </form>
          </div>
        </section>

        <!-- ==================== VIEW 3: ANALITIK KEBIJAKAN ==================== -->
        <section id="view-analitik" class="hidden space-y-6">
          <div id="policyHighlightCards" class="grid grid-cols-1 md:grid-cols-3 gap-5"></div>
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div class="lg:col-span-5 bg-white rounded-[24px] p-6 shadow-sm">
              <h2 class="text-sm font-bold text-[#1E2F2D] mb-3">Distribusi Target Anggaran &amp; RBA 2027</h2>
              <canvas id="analyticsBudgetChart" height="210"></canvas>
            </div>
            <div class="lg:col-span-7 bg-white rounded-[24px] p-6 shadow-sm">
              <h2 class="text-sm font-bold text-[#1E2F2D] mb-3">Rekapitulasi Eskalasi Kebijakan Strategis Direktur</h2>
              <div id="policyEscalationList" class="space-y-3 text-xs max-h-[340px] overflow-y-auto"></div>
            </div>
          </div>
        </section>

        <!-- ==================== VIEW 4: ARSIP DIGITAL ==================== -->
        <section id="view-arsip" class="hidden space-y-5">
          <div id="archiveFormBox" class="hidden bg-white rounded-[24px] p-6 shadow-sm">
            <h2 class="text-sm font-bold text-[#1E2F2D]">Registri Dokumen Arsip Digital Baru</h2>
            <p class="text-xs text-[#516663] mt-0.5">Catat Nota Dinas, SOP, Kepdir/Perdir, atau RBA dan tautkan ke Google Drive RSUD.</p>
            <form onsubmit="handleAddArchive(event)" class="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <input id="arcNo" required placeholder="Nomor Dokumen (misal: ND/445/XII/2026)" class="px-3 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl" />
              <input id="arcJudul" required placeholder="Judul Dokumen / SOP / Kepdir" class="px-3 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl sm:col-span-2" />
              <select id="arcKat" class="px-3 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl">
                <option value="Nota Dinas">Nota Dinas</option>
                <option value="SOP / Panduan">SOP / Panduan</option>
                <option value="Kepdir / Perdir">Kepdir / Perdir</option>
                <option value="RBA & Anggaran">RBA &amp; Anggaran</option>
                <option value="Berita Acara">Berita Acara</option>
              </select>
              <select id="arcAkses" class="px-3 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl">
                <option value="Umum RS">Umum RS</option>
                <option value="Internal Bidang">Internal Bidang</option>
                <option value="Terbatas Direksi">Terbatas Direksi</option>
              </select>
              <input id="arcUrl" placeholder="Tautan Google Drive (opsional)" class="px-3 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl" />
              <div class="sm:col-span-3 flex justify-end">
                <button type="submit" class="px-4 py-2 font-bold text-white bg-[#3D5552] rounded-xl hover:bg-[#2E423F]">Simpan ke Arsip Digital</button>
              </div>
            </form>
          </div>

          <div class="bg-white rounded-[24px] shadow-sm overflow-hidden">
            <div class="px-6 py-4 border-b border-[#E6EEEC] flex items-center justify-between">
              <h2 class="text-sm font-bold text-[#1E2F2D]">Repositori Arsip Dokumen Digital RSUD</h2>
              <span id="archiveCountLabel" class="text-xs font-mono text-[#7B8E8B]"></span>
            </div>
            <div id="archiveList" class="divide-y divide-[#EDF2F1] text-xs"></div>
          </div>
        </section>

        <!-- ==================== VIEW 5: NOTIFIKASI ==================== -->
        <section id="view-notifikasi" class="hidden bg-white rounded-[24px] shadow-sm overflow-hidden">
          <div class="px-6 py-4 border-b border-[#E6EEEC]">
            <h2 class="text-sm font-bold text-[#1E2F2D]">Pusat Notifikasi Otomatis &amp; Pengingat SLA</h2>
            <p class="text-xs text-[#7B8E8B] mt-0.5">Mencatat riwayat notifikasi pengajuan baru dan pembaruan validasi berjenjang.</p>
          </div>
          <div id="notifList" class="divide-y divide-[#EDF2F1] text-xs"></div>
        </section>

        <!-- ==================== VIEW 6: KELOLA AKUN, HAK AKSES & STRUKTUR MASTER UNIT ==================== -->
        <section id="view-akun" class="hidden space-y-5">
          <div class="bg-white rounded-[24px] p-6 shadow-sm">
            <h2 class="text-sm font-bold text-[#1E2F2D]">Buat Akun Pengguna Baru &amp; Atur Hak Akses (Tab Users_HakAkses)</h2>
            <p class="text-xs text-[#516663] mt-0.5">Kasi/Kasubbag dibatasi per Seksi/Sub Bagian, Kabid/Kabag dibatasi per Bidang/Bagian, dan Unit dikunci ke unitnya.</p>
            <form onsubmit="handleCreateUser(event)" class="mt-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <input id="uUsername" required placeholder="Username (misal: unit.icu)" class="px-3 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl" />
              <input id="uPassword" required placeholder="Password awal" class="px-3 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl" />
              <input id="uNama" required placeholder="Nama Lengkap Pejabat/KaRu" class="px-3 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl" />
              <input id="uJabatan" required placeholder="Jabatan" class="px-3 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl" />
              <select id="uRole" class="px-3 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl">
                <option value="UNIT">Kepala Unit / Instalasi (UNIT)</option>
                <option value="KASI">Kepala Seksi / Kasubbag (KASI)</option>
                <option value="KABID">Kepala Bagian / Bidang (KABID)</option>
                <option value="DIREKTUR">Direktur RSUD (DIREKTUR)</option>
                <option value="SEKRETARIS">Sekretaris Direktur (SEKRETARIS)</option>
                <option value="SUPER_ADMIN">Super Administrator (SUPER_ADMIN)</option>
              </select>
              <input id="uUnit" placeholder="Unit atau Seksi/Sub Bagian" value="Instalasi Gawat Darurat (IGD)" class="px-3 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl" />
              <select id="uBidang" class="px-3 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl">
                <option value="Bidang Pelayanan Kesehatan">Bidang Pelayanan Kesehatan</option>
                <option value="Bidang Sarana Prasarana dan SDM">Bidang Sarana Prasarana dan SDM</option>
                <option value="Bagian Tata Usaha">Bagian Tata Usaha</option>
                <option value="Semua Bidang">Semua Bidang</option>
              </select>
              <button type="submit" class="px-4 py-2.5 font-bold text-white bg-[#3D5552] rounded-xl hover:bg-[#2E423F]">+ Buat Akun</button>
            </form>
          </div>

          <div class="bg-white rounded-[24px] shadow-sm overflow-hidden">
            <div class="px-6 py-4 border-b border-[#E6EEEC]">
              <h2 class="text-sm font-bold text-[#1E2F2D]">Daftar Akun, Edit Hak Akses Lengkap &amp; Reset Password 1-Klik</h2>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead class="bg-[#F7FAF9] border-b border-[#E6EEEC] text-[#516663]">
                  <tr>
                    <th class="px-5 py-3.5 font-semibold">Username &amp; Nama</th>
                    <th class="px-4 py-3.5 font-semibold">Peran &amp; Ruang Lingkup</th>
                    <th class="px-4 py-3.5 font-semibold">Password (Tanpa Hash)</th>
                    <th class="px-4 py-3.5 font-semibold">Status</th>
                    <th class="px-5 py-3.5 font-semibold text-right">Aksi Kelola &amp; Edit</th>
                  </tr>
                </thead>
                <tbody id="userTableBody" class="divide-y divide-[#EDF2F1]"></tbody>
              </table>
            </div>
          </div>

          <!-- KELOLA STRUKTUR ORGANISASI (3 BIDANG & 8 SEKSI) & MASTER UNIT -->
          <div class="bg-white rounded-[24px] p-6 shadow-sm space-y-4">
            <div>
              <h2 class="text-sm font-bold text-[#1E2F2D]">Kelola Struktur Organisasi &amp; Tambah Unit Baru (Tab Master_Unit_Pejabat)</h2>
              <p class="text-xs text-[#516663] mt-0.5">Tambahkan Unit/Instalasi baru dan tetapkan masuk ke Bidang/Bagian serta Seksi/Sub Bagian mana.</p>
            </div>
            <form onsubmit="handleCreateMasterUnit(event)" class="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <input id="muNama" required placeholder="Nama Unit / Instalasi Baru" class="px-3 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl" />
              <select id="muBidang" onchange="syncMasterUnitSeksiOptions()" class="px-3 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl">
                <option value="Bidang Pelayanan Kesehatan">Bidang Pelayanan Kesehatan</option>
                <option value="Bidang Sarana Prasarana dan SDM">Bidang Sarana Prasarana dan SDM</option>
                <option value="Bagian Tata Usaha">Bagian Tata Usaha</option>
              </select>
              <select id="muSeksi" class="px-3 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl">
                <option value="Seksi Pelayanan Medik dan Penunjang Medik">Seksi Pelayanan Medik dan Penunjang Medik</option>
                <option value="Seksi Keperawatan dan Kebidanan">Seksi Keperawatan dan Kebidanan</option>
                <option value="Seksi Pelayanan Non Medik">Seksi Pelayanan Non Medik</option>
              </select>
              <button type="submit" class="px-4 py-2.5 font-bold text-white bg-[#3D5552] rounded-xl hover:bg-[#2E423F]">+ Tambah Unit ke Struktur</button>
            </form>
            <div class="overflow-x-auto border border-[#E6EEEC] rounded-xl">
              <table class="w-full text-left text-xs">
                <thead class="bg-[#F7FAF9] border-b border-[#E6EEEC] text-[#516663]">
                  <tr>
                    <th class="px-4 py-3 font-semibold">Kode</th>
                    <th class="px-4 py-3 font-semibold">Nama Unit / Instalasi</th>
                    <th class="px-4 py-3 font-semibold">Seksi / Sub Bagian</th>
                    <th class="px-4 py-3 font-semibold">Bidang / Bagian</th>
                    <th class="px-4 py-3 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody id="masterUnitTableBody" class="divide-y divide-[#EDF2F1]"></tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- ==================== VIEW 7: BACKUP & EKSPOR DATA ==================== -->
        <section id="view-backup" class="hidden space-y-5">
          <div class="bg-white rounded-[24px] p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 class="text-sm font-bold text-[#1E2F2D]">Backup Otomatis Google Drive &amp; Ekspor CSV/JSON</h2>
              <p class="text-xs text-[#516663] mt-1">Menyimpan snapshot JSON ber-checksum SHA-256 dan salinan utuh Spreadsheet ke folder Google Drive <code>SIM-SETDIR_Auto_Backup</code>.</p>
            </div>
            <div class="flex flex-wrap items-center gap-2.5">
              <button onclick="exportLocalCSV()" class="px-4 py-2.5 text-xs font-semibold text-[#1E2F2D] bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl hover:bg-white">
                Unduh Rekap CSV
              </button>
              <button onclick="exportLocalJSON()" class="px-4 py-2.5 text-xs font-semibold text-[#1E2F2D] bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl hover:bg-white">
                Unduh Snapshot JSON
              </button>
              <button id="manualBackupBtn" onclick="triggerManualBackup()" class="hidden px-4 py-2.5 text-xs font-bold text-white bg-[#3D5552] rounded-xl hover:bg-[#2E423F]">
                Jalankan Backup Drive Sekarang
              </button>
            </div>
          </div>
          <div id="repairSheetCard" class="hidden bg-white rounded-[24px] border border-[#E6EEEC] p-6 flex flex-wrap items-center justify-between gap-4">
            <div class="max-w-2xl">
              <h2 class="text-sm font-bold text-[#1E2F2D]">Pemeliharaan &amp; Perapian Database Google Sheets</h2>
              <p class="text-xs text-[#516663] mt-1">
                Memulihkan seluruh 21 judul kolom A–U, menyelaraskan kolom Bidang_Pembina ke struktur 3 Bidang/Bagian baru, mengisi kolom Arah_Direktur, mengatur lebar kolom proporsional, menerapkan mode potong rapi (Clip) agar teks tidak meluber, serta membekukan baris judul — tanpa menghapus data pengajuan yang sudah ada.
              </p>
            </div>
            <button id="repairSheetBtn" type="button" onclick="triggerRepairDatabaseSheet()" class="px-4 py-2.5 text-xs font-bold text-white bg-[#2E5949] hover:bg-[#23473A] rounded-xl shrink-0">
              Rapikan Header &amp; Sinkronkan Sheet
            </button>
          </div>
          <div class="bg-white rounded-[24px] shadow-sm overflow-hidden">
            <div class="px-6 py-4 border-b border-[#E6EEEC]">
              <h2 class="text-sm font-bold text-[#1E2F2D]">Riwayat Backup Google Drive Tercatat</h2>
            </div>
            <div id="backupList" class="divide-y divide-[#EDF2F1] text-xs"></div>
          </div>
        </section>

        <!-- ==================== VIEW 8: PERANCANGAN SISTEM ==================== -->
        <section id="view-blueprint" class="hidden space-y-5">
          <div class="bg-white rounded-[24px] p-6 shadow-sm space-y-4">
            <div class="border-b border-[#E6EEEC] pb-3">
              <span class="text-xs font-mono font-bold text-[#B5871B]">SYSTEM DESIGN DOCUMENT · SIM-SETDIR RSUD</span>
              <h2 class="text-lg font-bold text-[#1E2F2D] mt-0.5">Arsitektur Validasi Berjenjang 5 Tingkat &amp; Skema 7 Tab Google Sheets</h2>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-5 gap-3 text-xs">
              <div class="p-3.5 rounded-xl bg-[#F7FAF9] border border-[#E6EEEC]"><strong class="text-[#B5871B]">01. Kepala Unit</strong><p class="mt-1 text-[#516663]">Input kendala &amp; kebutuhan unit via Form/Dashboard.</p></div>
              <div class="p-3.5 rounded-xl bg-[#F7FAF9] border border-[#E6EEEC]"><strong class="text-[#B5871B]">02. Kasi / Kasubbag</strong><p class="mt-1 text-[#516663]">Analisis teknis lapangan &amp; rekomendasi Nota Dinas.</p></div>
              <div class="p-3.5 rounded-xl bg-[#F7FAF9] border border-[#E6EEEC]"><strong class="text-[#B5871B]">03. Kabid / Kabag</strong><p class="mt-1 text-[#516663]">Validasi substansi &amp; penentuan RBA 2027 / Anggaran 2026.</p></div>
              <div class="p-3.5 rounded-xl bg-[#F7FAF9] border border-[#E6EEEC]"><strong class="text-[#B5871B]">04. Sekretaris Direktur</strong><p class="mt-1 text-[#516663]">Verifikasi kelengkapan arsip, prioritas &amp; agenda rapat.</p></div>
              <div class="p-3.5 rounded-xl bg-[#F7FAF9] border border-[#E6EEEC]"><strong class="text-[#B5871B]">05. Direktur RSUD</strong><p class="mt-1 text-[#516663]">Disposisi resmi, penetapan Kepdir/SOP &amp; monitoring.</p></div>
            </div>
            <div class="text-xs text-[#394E4B] space-y-2 pt-2">
              <div class="font-bold text-[#1E2F2D]">7 Tab Basis Data Google Sheets:</div>
              <p class="mono bg-[#F7FAF9] p-3 rounded-xl border border-[#E6EEEC]">
                1. Form Responses 1 (Kolom A–K + L–U termasuk Arah_Direktur) &nbsp;|&nbsp; 2. Users_HakAkses (Terproteksi Sekretaris) &nbsp;|&nbsp; 3. Arsip_Dokumen &nbsp;|&nbsp; 4. Log_Notifikasi &nbsp;|&nbsp; 5. Log_Validasi &nbsp;|&nbsp; 6. Log_Backup &nbsp;|&nbsp; 7. Master_Unit_Pejabat
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  </div>

  <!-- ==================== MODAL DETAIL & VALIDASI BERJENJANG ==================== -->
  <div id="detailModal" class="hidden fixed inset-0 z-40 bg-[#1E2F2D]/50 flex items-center justify-center p-4">
    <div class="bg-white rounded-[24px] max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl">
      <div class="flex items-start justify-between gap-4 border-b border-[#E6EEEC] pb-3">
        <div>
          <div id="mTicketId" class="mono text-xs font-bold text-[#B5871B]"></div>
          <h3 id="mInstalasi" class="text-base font-bold text-[#1E2F2D]"></h3>
        </div>
        <button onclick="closeDetailModal()" class="text-xs font-bold text-[#7B8E8B] hover:text-[#1E2F2D]">Tutup ✕</button>
      </div>
      <div id="mBody" class="space-y-3 text-xs text-[#394E4B]"></div>
      <div id="mDirectorReadonlyBox" class="hidden pt-3 border-t border-[#E6EEEC]">
        <div class="p-4 rounded-xl bg-[#EEF6F3] border border-[#CBE0D9] space-y-2.5 text-xs">
          <div class="font-bold text-[#2E5949]">Cukup Diketahui Direktur · Hanya Lihat (Tidak Perlu Jawaban)</div>
          <p id="mDirectorReadonlyText" class="text-[#394E4B] leading-relaxed">
            Usulan ini telah ditinjau oleh Sekretaris Direktur dan dinyatakan selesai serta tercatat dalam Arsip Digital RSUD.
          </p>
          <div id="mDirectorLinkedArchive" class="hidden text-[11px] font-semibold text-[#2E5949] mono"></div>
          <div class="pt-1">
            <button type="button" onclick="unlockDirectorOptionalForm()" class="px-3 py-1.5 text-[11px] font-semibold text-[#2E5949] bg-white border border-[#CBE0D9] rounded-lg hover:bg-[#F7FAF9]">
              Tambahkan Catatan / Arahan Tambahan (Opsional)
            </button>
          </div>
        </div>
      </div>
      <form id="mValidateForm" onsubmit="handleSaveValidation(event)" class="hidden pt-3 border-t border-[#E6EEEC] space-y-3">
        <div class="text-xs font-bold text-[#3D5552]" id="mFormHeading"></div>
        <div id="mExtraFields" class="grid grid-cols-1 sm:grid-cols-2 gap-3"></div>
        <textarea id="mNote" required rows="3" placeholder="Tuliskan catatan analisis / validasi / disposisi..." class="w-full px-3.5 py-2.5 text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl"></textarea>
        <div class="flex justify-end gap-2">
          <button type="button" onclick="closeDetailModal()" class="px-4 py-2 text-xs font-semibold text-[#516663] border border-[#DCE6E4] rounded-xl">Batal</button>
          <button type="submit" id="mSubmitBtn" class="px-4 py-2 text-xs font-bold text-white bg-[#3D5552] rounded-xl">Simpan Validasi</button>
        </div>
      </form>
    </div>
  </div>

  <!-- ==================== MODAL RESET PASSWORD 1-KLIK ==================== -->
  <div id="resetPwdModal" class="hidden fixed inset-0 z-50 bg-[#1E2F2D]/50 flex items-center justify-center p-4">
    <div class="bg-white rounded-[24px] max-w-md w-full p-6 space-y-4 shadow-2xl">
      <h3 class="text-sm font-bold text-[#1E2F2D]">Reset Password Akun</h3>
      <p id="rpInfo" class="text-xs text-[#516663]"></p>
      <form onsubmit="handleConfirmResetPwd(event)" class="space-y-3">
        <input id="rpUserId" type="hidden" />
        <input id="rpNewPwd" required minlength="4" placeholder="Masukkan password baru (min. 4 karakter)" class="w-full px-3.5 py-2.5 text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl" />
        <div class="flex justify-end gap-2">
          <button type="button" onclick="document.getElementById('resetPwdModal').classList.add('hidden')" class="px-4 py-2 text-xs text-[#516663] border border-[#DCE6E4] rounded-xl">Batal</button>
          <button type="submit" class="px-4 py-2 text-xs font-bold text-white bg-[#3D5552] rounded-xl">Simpan Password Baru</button>
        </div>
      </form>
    </div>
  </div>

  <!-- ==================== MODAL EDIT AKUN & HAK AKSES LENGKAP ==================== -->
  <div id="editUserModal" class="hidden fixed inset-0 z-50 bg-[#1E2F2D]/50 flex items-center justify-center p-4">
    <div class="bg-white rounded-[24px] max-w-xl w-full p-6 space-y-4 shadow-2xl">
      <div class="flex items-center justify-between border-b border-[#E6EEEC] pb-3">
        <div>
          <span class="text-[11px] font-bold uppercase text-[#B5871B]">Edit Akun &amp; Hak Akses</span>
          <h3 class="text-sm font-bold text-[#1E2F2D]">Perbarui Data Pengguna &amp; Ruang Lingkup RBAC</h3>
        </div>
        <button type="button" onclick="document.getElementById('editUserModal').classList.add('hidden')" class="text-xs font-bold text-[#7B8E8B]">Tutup ✕</button>
      </div>
      <form onsubmit="handleConfirmEditUser(event)" class="space-y-3 text-xs">
        <input id="euId" type="hidden" />
        <input id="euOrigUsername" type="hidden" />
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block font-semibold text-[#1E2F2D] mb-1">Username Login *</label>
            <input id="euUsername" required minlength="3" class="w-full px-3.5 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl font-mono" />
          </div>
          <div>
            <label class="block font-semibold text-[#1E2F2D] mb-1">Password (Terbaca) *</label>
            <input id="euPassword" required minlength="4" class="w-full px-3.5 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl font-mono" />
          </div>
          <div>
            <label class="block font-semibold text-[#1E2F2D] mb-1">Nama Lengkap *</label>
            <input id="euNama" required class="w-full px-3.5 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl" />
          </div>
          <div>
            <label class="block font-semibold text-[#1E2F2D] mb-1">Jabatan *</label>
            <input id="euJabatan" required class="w-full px-3.5 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl" />
          </div>
          <div>
            <label class="block font-semibold text-[#1E2F2D] mb-1">Peran Hak Akses (Role) *</label>
            <select id="euRole" class="w-full px-3.5 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl">
              <option id="euRoleSuperOpt" value="SUPER_ADMIN">Super Administrator (SUPER_ADMIN)</option>
              <option value="SEKRETARIS">Sekretaris Direktur (SEKRETARIS)</option>
              <option value="DIREKTUR">Direktur RSUD (DIREKTUR)</option>
              <option value="KABID">Kepala Bagian / Bidang (KABID)</option>
              <option value="KASI">Kepala Seksi / Kasubbag (KASI)</option>
              <option value="UNIT">Kepala Unit / Instalasi (UNIT)</option>
            </select>
          </div>
          <div>
            <label class="block font-semibold text-[#1E2F2D] mb-1">Status Akun</label>
            <select id="euStatus" class="w-full px-3.5 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl">
              <option value="AKTIF">AKTIF (Dapat Login)</option>
              <option value="NONAKTIF">NONAKTIF (Login Diblokir)</option>
            </select>
          </div>
          <div>
            <label class="block font-semibold text-[#1E2F2D] mb-1">Ruang Lingkup Unit / Seksi (Unit/Seksi Scope)</label>
            <input id="euUnit" class="w-full px-3.5 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl" />
          </div>
          <div>
            <label class="block font-semibold text-[#1E2F2D] mb-1">Ruang Lingkup Bidang/Bagian (Bidang Scope)</label>
            <select id="euBidang" class="w-full px-3.5 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl">
              <option value="Bidang Pelayanan Kesehatan">Bidang Pelayanan Kesehatan</option>
              <option value="Bidang Sarana Prasarana dan SDM">Bidang Sarana Prasarana dan SDM</option>
              <option value="Bagian Tata Usaha">Bagian Tata Usaha</option>
              <option value="Semua Bidang">Semua Bidang</option>
            </select>
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-2">
          <button type="button" onclick="document.getElementById('editUserModal').classList.add('hidden')" class="px-4 py-2 text-xs text-[#516663] border border-[#DCE6E4] rounded-xl">Batal</button>
          <button type="submit" class="px-4 py-2 text-xs font-bold text-white bg-[#3D5552] rounded-xl">Simpan Perubahan Akun</button>
        </div>
      </form>
    </div>
  </div>

  <!-- ==================== MODAL EDIT MASTER UNIT & PEMETAAN BIDANG/SEKSI ==================== -->
  <div id="editMasterUnitModal" class="hidden fixed inset-0 z-50 bg-[#1E2F2D]/50 flex items-center justify-center p-4">
    <div class="bg-white rounded-[24px] max-w-lg w-full p-6 space-y-4 shadow-2xl">
      <div class="flex items-center justify-between border-b border-[#E6EEEC] pb-3">
        <div>
          <span id="emuCodeBadge" class="mono text-[11px] font-bold uppercase text-[#B5871B]">UNT-001</span>
          <h3 class="text-sm font-bold text-[#1E2F2D]">Edit Pemetaan Unit / Instalasi</h3>
        </div>
        <button type="button" onclick="document.getElementById('editMasterUnitModal').classList.add('hidden')" class="text-xs font-bold text-[#7B8E8B]">Tutup ✕</button>
      </div>
      <form onsubmit="handleConfirmEditMasterUnit(event)" class="space-y-3 text-xs">
        <input id="emuId" type="hidden" />
        <div>
          <label class="block font-semibold text-[#1E2F2D] mb-1">Nama Unit / Instalasi *</label>
          <input id="emuNama" required minlength="3" class="w-full px-3.5 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl" />
        </div>
        <div>
          <label class="block font-semibold text-[#1E2F2D] mb-1">Bidang / Bagian *</label>
          <select id="emuBidang" onchange="syncEditMasterUnitSeksiOptions()" class="w-full px-3.5 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl">
            <option value="Bidang Pelayanan Kesehatan">Bidang Pelayanan Kesehatan</option>
            <option value="Bidang Sarana Prasarana dan SDM">Bidang Sarana Prasarana dan SDM</option>
            <option value="Bagian Tata Usaha">Bagian Tata Usaha</option>
          </select>
        </div>
        <div>
          <label class="block font-semibold text-[#1E2F2D] mb-1">Seksi / Sub Bagian *</label>
          <select id="emuSeksi" class="w-full px-3.5 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl"></select>
        </div>
        <div class="flex justify-end gap-2 pt-2">
          <button type="button" onclick="document.getElementById('editMasterUnitModal').classList.add('hidden')" class="px-4 py-2 text-xs text-[#516663] border border-[#DCE6E4] rounded-xl">Batal</button>
          <button type="submit" class="px-4 py-2 text-xs font-bold text-white bg-[#3D5552] rounded-xl hover:bg-[#2E423F]">Simpan Perubahan Unit</button>
        </div>
      </form>
    </div>
  </div>

  <!-- ==================== MODAL TINDAK LANJUT CEPAT SEKRETARIS (2 JALUR) ==================== -->
  <div id="secretaryTriageModal" class="hidden fixed inset-0 z-50 bg-[#1E2F2D]/50 flex items-center justify-center p-4">
    <div class="bg-white rounded-[24px] max-w-lg w-full p-6 space-y-4 shadow-2xl">
      <div class="flex items-start justify-between gap-3 border-b border-[#E6EEEC] pb-3">
        <div>
          <span id="stBadge" class="mono text-[11px] font-bold uppercase text-[#B5871B]"></span>
          <h3 id="stTitle" class="text-sm font-bold text-[#1E2F2D] mt-0.5"></h3>
          <p id="stSub" class="text-[11px] text-[#516663] mt-0.5"></p>
        </div>
        <button type="button" onclick="closeSecretaryTriageModal()" class="text-xs font-bold text-[#7B8E8B]">Tutup ✕</button>
      </div>
      <form onsubmit="handleConfirmSecretaryTriage(event)" class="space-y-3 text-xs">
        <input id="stRowIndex" type="hidden" />
        <input id="stMode" type="hidden" />
        <div id="stArchiveTitleWrap" class="hidden">
          <label class="block font-semibold text-[#1E2F2D] mb-1">Judul Dokumen Arsip Digital Otomatis *</label>
          <input id="stArchiveTitle" class="w-full px-3.5 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl" />
          <div class="text-[11px] text-[#516663] mt-1">Sistem akan otomatis mencatat berita acara ke tab Arsip_Dokumen dan menandai tiket ini <strong>Cukup Diketahui Direktur (Hanya Lihat)</strong>.</div>
        </div>
        <div id="stEscalateInfo" class="hidden p-3 rounded-xl bg-[#FBF5E6] border border-[#E5C97B] text-[#6E500A]">
          Tiket akan masuk ke tab <strong>Perlu Keputusan Direktur</strong> agar Direktur RSUD dapat meninjau dan memberikan jawaban/disposisi resmi.
        </div>
        <div>
          <label class="block font-semibold text-[#1E2F2D] mb-1">Ringkasan Tinjauan Sekretaris *</label>
          <textarea id="stNote" required rows="3" placeholder="Tuliskan ringkasan hasil tinjauan Sekretaris Direktur..." class="w-full px-3.5 py-2.5 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl"></textarea>
        </div>
        <div class="flex justify-end gap-2 pt-2">
          <button type="button" onclick="closeSecretaryTriageModal()" class="px-4 py-2 text-xs text-[#516663] border border-[#DCE6E4] rounded-xl">Batal</button>
          <button type="submit" id="stSubmitBtn" class="px-4 py-2 text-xs font-bold text-white bg-[#3D5552] rounded-xl">Konfirmasi</button>
        </div>
      </form>
    </div>
  </div>

  <script>
    let AUTH_TOKEN = null;
    let CURRENT_USER = null;
    let STATE = { requests: [], archives: [], notifications: [], backups: [], users: [], detectedSheetName: '' };
    let CURRENT_VIEW = 'ikhtisar';
    let REKAP_TAB = 'menunggu_tinjauan';
    let ACTIVE_TICKET = null;
    let REVEALED_IDS = {};
    let barInst = null, donutInst = null, lineInst = null, budgetInst = null;

    const FULL_EXEC_MENUS = ['ikhtisar', 'rekap', 'input', 'analitik', 'arsip', 'notifikasi', 'akun', 'backup', 'blueprint'];
    const ROLE_MENUS = {
      UNIT: ['ikhtisar', 'input', 'arsip', 'notifikasi'],
      KASI: ['ikhtisar', 'input', 'analitik', 'arsip', 'notifikasi'],
      KABID: ['ikhtisar', 'input', 'analitik', 'arsip', 'notifikasi'],
      SEKRETARIS: FULL_EXEC_MENUS,
      DIREKTUR: ['ikhtisar', 'rekap', 'analitik', 'arsip', 'notifikasi', 'backup', 'blueprint'],
      SUPER_ADMIN: FULL_EXEC_MENUS
    };

    function getAllowedMenus(rawRole) {
      const r = String(rawRole || '').trim().toUpperCase().replace(/[\\s-]+/g, '_');
      if (r.indexOf('SUPER') !== -1 || r.indexOf('ADMIN') !== -1 || r.indexOf('SEKRETARIS') !== -1 || r.indexOf('SEKDIR') !== -1) {
        return FULL_EXEC_MENUS;
      }
      if (ROLE_MENUS[r]) return ROLE_MENUS[r];
      return FULL_EXEC_MENUS;
    }

    const MENU_LABELS = {
      ikhtisar: 'Ikhtisar & Unit',
      rekap: 'Rekap & Tinjauan',
      input: 'Input Kendala & Kebutuhan',
      analitik: 'Analitik Kebijakan',
      arsip: 'Arsip Digital',
      notifikasi: 'Pusat Notifikasi',
      akun: 'Kelola Akun & Hak Akses',
      backup: 'Backup & Ekspor',
      blueprint: 'Perancangan Sistem'
    };

    function getMenuLabel(id) {
      if (id === 'rekap' && CURRENT_USER && CURRENT_USER.role === 'DIREKTUR') {
        return 'Agenda Direktur';
      }
      return MENU_LABELS[id] || id;
    }

    function resolveArahDirektur(r) {
      if (r && (r.arahDirektur === 'PERLU_KEPUTUSAN' || r.arahDirektur === 'CUKUP_DIKETAHUI' || r.arahDirektur === 'BELUM_DITENTUKAN')) {
        return r.arahDirektur;
      }
      if (!r) return 'BELUM_DITENTUKAN';
      if (r.stage === 'SELESAI') return 'CUKUP_DIKETAHUI';
      if (r.stage === 'VERIFIKASI_SEKRETARIS' || r.stage === 'DISPOSISI_DIREKTUR') return 'PERLU_KEPUTUSAN';
      return 'BELUM_DITENTUKAN';
    }

    const SVG_WAVE = '<svg viewBox="0 0 320 120" fill="none" preserveAspectRatio="none" class="absolute inset-0 w-full h-full pointer-events-none"><path d="M-10 38C45 12 95 66 155 34C215 2 260 44 330 22" stroke="rgba(255,255,255,0.16)" stroke-width="1.2"/><path d="M-10 66C55 36 112 92 178 58C234 28 274 72 330 50" stroke="rgba(255,255,255,0.16)" stroke-width="1.1"/><path d="M-10 96C62 70 126 112 192 84C244 62 282 96 330 78" stroke="rgba(255,255,255,0.16)" stroke-width="1"/></svg>';
    const SVG_MONITOR = '<svg viewBox="0 0 112 80" fill="none" class="w-24 h-[70px] shrink-0"><ellipse cx="58" cy="70" rx="34" ry="6" fill="rgba(45,66,63,0.22)"/><rect x="20" y="14" width="68" height="44" rx="10" fill="#FFFFFF"/><rect x="26" y="20" width="44" height="32" rx="6" fill="#2F4441"/><path d="M29 38H37L41 28L46 46L51 33L55 38H67" stroke="#F4C74E" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="79" cy="29" r="4.5" fill="#CA9A24"/><rect x="74" y="38" width="10" height="3" rx="1.5" fill="#DCE7E6"/><rect x="74" y="44" width="10" height="3" rx="1.5" fill="#DCE7E6"/><path d="M48 58H60L64 66H44L48 58Z" fill="#E8EFEE"/><circle cx="88" cy="18" r="11" fill="#3D5552" stroke="#FFFFFF" stroke-width="2.2"/><path d="M88 13V23M83 18H93" stroke="#F4C74E" stroke-width="2.6" stroke-linecap="round"/></svg>';
    const SVG_HOSPITAL = '<svg viewBox="0 0 112 80" fill="none" class="w-24 h-[70px] shrink-0"><ellipse cx="56" cy="70" rx="36" ry="6" fill="rgba(18,28,27,0.28)"/><rect x="16" y="34" width="22" height="32" rx="5" fill="#DCE7E6"/><rect x="74" y="34" width="22" height="32" rx="5" fill="#DCE7E6"/><rect x="34" y="16" width="44" height="50" rx="7" fill="#FFFFFF"/><rect x="44" y="10" width="24" height="10" rx="4" fill="#CA9A24"/><path d="M56 12.5V17.5M53.5 15H58.5" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/><rect x="41" y="25" width="7" height="7" rx="1.5" fill="#506B68"/><rect x="52.5" y="25" width="7" height="7" rx="1.5" fill="#506B68"/><rect x="64" y="25" width="7" height="7" rx="1.5" fill="#506B68"/><rect x="41" y="36" width="7" height="7" rx="1.5" fill="#506B68"/><rect x="52.5" y="36" width="7" height="7" rx="1.5" fill="#CA9A24"/><rect x="64" y="36" width="7" height="7" rx="1.5" fill="#506B68"/><path d="M49 66V52C49 50.3 50.3 49 52 49H60C61.7 49 63 50.3 63 52V66H49Z" fill="#3D5552"/></svg>';
    const SVG_NET = '<svg viewBox="0 0 150 76" fill="none" class="w-32 h-[72px] shrink-0"><circle cx="24" cy="24" r="2" fill="#DCE7E6" fill-opacity="0.35"/><circle cx="48" cy="18" r="2" fill="#DCE7E6" fill-opacity="0.35"/><circle cx="72" cy="28" r="2" fill="#DCE7E6" fill-opacity="0.35"/><circle cx="96" cy="20" r="2" fill="#DCE7E6" fill-opacity="0.35"/><circle cx="120" cy="30" r="2" fill="#DCE7E6" fill-opacity="0.35"/><circle cx="36" cy="52" r="2" fill="#DCE7E6" fill-opacity="0.35"/><circle cx="80" cy="56" r="2" fill="#DCE7E6" fill-opacity="0.35"/><circle cx="118" cy="52" r="2" fill="#DCE7E6" fill-opacity="0.35"/><path d="M24 28 Q54 8 80 38" stroke="#CA9A24" stroke-width="1.4" stroke-dasharray="3 2.5"/><path d="M36 56 Q60 36 80 38" stroke="#CA9A24" stroke-width="1.4"/><path d="M80 38 Q106 14 130 28" stroke="#CA9A24" stroke-width="1.4"/><path d="M80 38 Q104 54 126 58" stroke="#CA9A24" stroke-width="1.4" stroke-dasharray="3 2.5"/><circle cx="24" cy="28" r="3" fill="#E6B83C"/><circle cx="36" cy="56" r="2.8" fill="#E6B83C"/><circle cx="130" cy="28" r="3" fill="#E6B83C"/><circle cx="126" cy="58" r="2.8" fill="#E6B83C"/><circle cx="80" cy="38" r="6" fill="#CA9A24" fill-opacity="0.28"/><circle cx="80" cy="38" r="3.5" fill="#F2C94C" stroke="#FFFFFF" stroke-width="1.2"/></svg>';

    function esc(s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function showToast(msg) {
      const t = document.getElementById('toast');
      t.textContent = msg;
      t.classList.remove('hidden');
      setTimeout(() => t.classList.add('hidden'), 3600);
    }

    const GAS_SESSION_KEY = 'SIM_SETDIR_GAS_SESSION_V2';

    function saveLocalSession(token, user, viewId) {
      try {
        localStorage.setItem(GAS_SESSION_KEY, JSON.stringify({
          token: token,
          user: user,
          view: viewId || CURRENT_VIEW || 'ikhtisar'
        }));
      } catch (e) {}
    }

    function clearLocalSession() {
      try {
        localStorage.removeItem(GAS_SESSION_KEY);
      } catch (e) {}
    }

    function selectQuickUser(uname) {
      const uEl = document.getElementById('loginUser');
      const pEl = document.getElementById('loginPass');
      if (uEl) uEl.value = uname;
      if (pEl) pEl.focus();
    }

    function initAuth() {
      // 1. Cek apakah ada sesi login aktif di localStorage agar refresh halaman TIDAK logout
      try {
        const savedRaw = localStorage.getItem(GAS_SESSION_KEY);
        if (savedRaw) {
          const saved = JSON.parse(savedRaw);
          if (saved && saved.token && saved.user && saved.user.username) {
            onAuthSuccess(saved.token, saved.user, saved.view || 'ikhtisar');
            return;
          }
        }
      } catch (e) {}

      // 2. Jika belum ada sesi tersimpan, tampilkan layar login / aktivasi awal
      google.script.run.withSuccessHandler(res => {
        document.getElementById('authLoading').classList.add('hidden');
        if (res.needsSetup) {
          document.getElementById('setupForm').classList.remove('hidden');
        } else {
          document.getElementById('loginForm').classList.remove('hidden');
          const list = document.getElementById('quickUserList');
          if (res.activeAccounts && res.activeAccounts.length) {
            list.innerHTML = '<div class="text-[11px] font-semibold text-[#516663] mb-2">Akun Terdaftar (klik chip untuk mengisi username):</div>' +
              '<div class="flex flex-wrap gap-1.5">' +
              res.activeAccounts.slice(0, 12).map(a =>
                '<button type="button" onclick="selectQuickUser(\\'' + esc(a.username) + '\\')" ' +
                'class="px-2.5 py-1 text-[11px] bg-white border border-[#DCE6E4] rounded-lg hover:border-[#CA9A24]">' +
                '<strong>' + esc(a.username) + '</strong> · ' + esc(a.role) + '</button>'
              ).join('') + '</div>';
          }
        }
      }).withFailureHandler(err => {
        document.getElementById('authLoading').textContent = 'Gagal memuat: ' + err.message;
      }).getAuthBootstrapStatus();
    }

    function handleSetupSubmit(e) {
      if (e && e.preventDefault) e.preventDefault();
      const p1 = document.getElementById('setupPass').value;
      const p2 = document.getElementById('setupPass2').value;
      const errEl = document.getElementById('setupErr');
      if (p1 !== p2) {
        errEl.textContent = 'Konfirmasi password tidak cocok.';
        errEl.classList.remove('hidden');
        return;
      }
      errEl.classList.add('hidden');
      document.getElementById('setupSubmitBtn').textContent = 'Mengaktifkan database & 25 data RSUD...';
      google.script.run.withSuccessHandler(res => {
        document.getElementById('setupSubmitBtn').textContent = 'Aktifkan Sistem & Masuk Dashboard (Tekan Enter)';
        if (!res.ok) {
          errEl.textContent = res.error;
          errEl.classList.remove('hidden');
          return;
        }
        onAuthSuccess(res.token, res.user, 'ikhtisar');
      }).setupFirstAdmin({
        username: document.getElementById('setupUser').value,
        namaLengkap: document.getElementById('setupName').value,
        password: p1,
        seedDefaultRoles: document.getElementById('setupSeed').checked
      });
    }

    function handleLoginSubmit(e) {
      if (e && e.preventDefault) e.preventDefault();
      const uVal = (document.getElementById('loginUser').value || '').trim();
      const pVal = document.getElementById('loginPass').value || '';
      const errEl = document.getElementById('loginErr');
      if (!uVal || !pVal) {
        errEl.textContent = 'Masukkan username dan password akun Anda.';
        errEl.classList.remove('hidden');
        return;
      }
      errEl.classList.add('hidden');
      document.getElementById('loginBtn').textContent = 'Memverifikasi akun...';
      google.script.run.withSuccessHandler(res => {
        document.getElementById('loginBtn').textContent = 'Masuk Dashboard (Tekan Enter)';
        if (!res.ok) {
          errEl.textContent = res.error;
          errEl.classList.remove('hidden');
          return;
        }
        onAuthSuccess(res.token, res.user, 'ikhtisar');
      }).withFailureHandler(err => {
        document.getElementById('loginBtn').textContent = 'Masuk Dashboard (Tekan Enter)';
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
      }).loginUser(uVal, pVal);
    }

    function onAuthSuccess(token, user, initialView) {
      AUTH_TOKEN = token;
      CURRENT_USER = user;
      const targetView = initialView || 'ikhtisar';
      saveLocalSession(token, user, targetView);

      document.getElementById('authScreen').classList.add('hidden');
      document.getElementById('appShell').classList.remove('hidden');

      const cleanName = String(user.namaLengkap || 'RS').replace(/[^a-zA-Z0-9\\s]/g, ' ').trim();
      const initials = cleanName.split(/\\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'RS';
      document.getElementById('avatarInitials').textContent = initials;
      document.getElementById('sidebarUserName').textContent = user.namaLengkap;
      document.getElementById('sidebarUserRole').textContent = user.jabatan;
      const scopeLabel = user.role === 'UNIT' ? 'Unit: ' + user.unitScope : 'Lingkup: ' + user.bidangScope;
      document.getElementById('sidebarScope').textContent = scopeLabel;
      document.getElementById('headerRoleBadge').textContent = user.role + ' · ' + scopeLabel;

      const isMgr = user.role === 'SUPER_ADMIN' || user.role === 'SEKRETARIS' || String(user.role || '').toUpperCase().indexOf('ADMIN') !== -1;
      document.getElementById('topInputBtn').classList.toggle('hidden', user.role === 'DIREKTUR');
      document.getElementById('topManageUsersBtn').classList.toggle('hidden', !isMgr);
      document.getElementById('sidebarManageUsersBtn').classList.toggle('hidden', !isMgr);
      document.getElementById('archiveFormBox').classList.toggle('hidden', user.role === 'UNIT' || user.role === 'KASI');
      document.getElementById('manualBackupBtn').classList.toggle('hidden', !isMgr);
      const repairCard = document.getElementById('repairSheetCard');
      if (repairCard) repairCard.classList.toggle('hidden', !isMgr);

      prefillInputForm();
      renderSidebarNav();
      switchView(targetView);
      loadDashboard();
    }

    function handleLogout() {
      const tok = AUTH_TOKEN;
      AUTH_TOKEN = null;
      CURRENT_USER = null;
      clearLocalSession();
      if (tok) google.script.run.logoutUser(tok);
      document.getElementById('appShell').classList.add('hidden');
      document.getElementById('authScreen').classList.remove('hidden');
      document.getElementById('loginPass').value = '';
      initAuth();
      showToast('Anda telah keluar dari sesi SIM-SETDIR.');
    }

    function prefillInputForm() {
      const u = CURRENT_USER;
      const instEl = document.getElementById('reqInstalasi');
      const bidEl = document.getElementById('reqBidang');
      document.getElementById('reqPelapor').value = u.namaLengkap || '';
      document.getElementById('reqJabatan').value = u.jabatan || '';
      if (u.role === 'UNIT') {
        instEl.value = u.unitScope || '';
        instEl.readOnly = true;
        bidEl.value = u.bidangScope || 'Bidang Pelayanan Medik';
        bidEl.disabled = true;
      } else {
        instEl.value = '';
        instEl.readOnly = false;
        bidEl.disabled = false;
      }
    }

    function renderSidebarNav() {
      const allowed = getAllowedMenus(CURRENT_USER && CURRENT_USER.role);
      document.getElementById('sidebarNav').innerHTML = allowed.map(id => {
        const cls = id === CURRENT_VIEW
          ? 'nav-active w-full text-left px-4 py-3 font-bold'
          : 'w-full text-left px-4 py-3 text-[#DCE7E6] hover:text-white rounded-l-full';
        return '<button type="button" onclick="switchView(\\'' + id + '\\')" class="' + cls + '">' + esc(getMenuLabel(id)) + '</button>';
      }).join('');
    }

    function switchView(viewId) {
      const allowed = getAllowedMenus(CURRENT_USER && CURRENT_USER.role);
      const safeId = allowed.indexOf(viewId) !== -1 ? viewId : 'ikhtisar';
      CURRENT_VIEW = safeId;
      if (AUTH_TOKEN && CURRENT_USER) {
        saveLocalSession(AUTH_TOKEN, CURRENT_USER, safeId);
      }
      document.getElementById('headerTitle').textContent = getMenuLabel(safeId);
      ['ikhtisar', 'rekap', 'input', 'analitik', 'arsip', 'notifikasi', 'akun', 'backup', 'blueprint'].forEach(id => {
        const el = document.getElementById('view-' + id);
        if (el) el.classList.toggle('hidden', id !== safeId);
      });
      renderSidebarNav();
      if (safeId === 'ikhtisar') renderBentoCharts();
      if (safeId === 'rekap') renderRekapView();
      if (safeId === 'analitik') renderAnalyticsView();
      if (safeId === 'akun') renderUsers();
    }

    function loadDashboard() {
      if (!AUTH_TOKEN) return;
      google.script.run.withSuccessHandler(res => {
        STATE = res;
        if (res.user) {
          CURRENT_USER = res.user;
          saveLocalSession(AUTH_TOKEN, CURRENT_USER, CURRENT_VIEW);
        }
        document.getElementById('notifCountBadge').textContent = (res.notifications || []).length;
        document.getElementById('sheetInfoLine').textContent =
          'Sheet aktif: ' + res.detectedSheetName + ' · Menampilkan ' + res.requests.length + ' pengajuan sesuai hak akses Anda';
        document.getElementById('tableScopeNote').textContent =
          CURRENT_USER.role === 'UNIT'
            ? 'Ruang Lingkup Terkunci: Hanya menampilkan pengajuan instalasi ' + CURRENT_USER.unitScope
            : (CURRENT_USER.role === 'KASI' || CURRENT_USER.role === 'KABID')
              ? 'Ruang Lingkup Bidang: Menampilkan pengajuan pada ' + CURRENT_USER.bidangScope
              : 'Akses Eksekutif Penuh: Menampilkan seluruh ' + res.requests.length + ' pengajuan unit RSUD';
        renderHeroAndBento();
        renderTable();
        renderRekapView();
        renderArchives();
        renderNotifs();
        renderUsers();
        renderBackups();
        if (CURRENT_VIEW === 'analitik') renderAnalyticsView();
      }).withFailureHandler(err => {
        showToast(err.message);
        if (String(err.message).indexOf('AUTH_') !== -1) handleLogout();
      }).getDashboardPayload(AUTH_TOKEN);
    }

    function renderHeroAndBento() {
      const reqs = STATE.requests;
      const total = reqs.length;
      const policyCount = reqs.filter(r => r.butuhKebijakanDirektur || r.prioritas === 'Kritis').length;
      const rba2027 = reqs.filter(r => r.targetAnggaran === 'RBA 2027').length;
      const uniqueUnits = {};
      reqs.forEach(r => { uniqueUnits[r.instalasi] = true; });
      const unitCount = Object.keys(uniqueUnits).length;

      document.getElementById('heroCardsGrid').innerHTML =
        '<div class="relative overflow-hidden rounded-[22px] bg-[#C8961E] text-white px-6 py-5 shadow-md flex items-center justify-between gap-3">' +
          SVG_WAVE +
          '<div class="relative z-10"><div class="text-xs font-medium text-white/90">Eskalasi &amp; Prioritas Kritis</div>' +
          '<div class="mt-1.5 text-3xl font-bold mono">' + policyCount + ' <span class="text-sm font-normal opacity-90">Tiket</span></div>' +
          '<div class="mt-2 text-[11px] text-white/90">Kebijakan Direktur, Alkes &amp; Server NUHA</div></div>' +
          '<div class="relative z-10">' + SVG_MONITOR + '</div>' +
        '</div>' +
        '<div class="relative overflow-hidden rounded-[22px] bg-[#3D5552] text-white px-6 py-5 shadow-md flex items-center justify-between gap-3">' +
          SVG_WAVE +
          '<div class="relative z-10"><div class="text-xs font-medium text-[#DCE7E6]">Alokasi RBA 2027</div>' +
          '<div class="mt-1.5 text-3xl font-bold mono">' + rba2027 + ' <span class="text-sm font-normal text-[#E6B83C]">Usulan</span></div>' +
          '<div class="mt-2 text-[11px] text-[#DCE7E6]/85">Monitor, Pump, Inkubator, LIS &amp; PACS</div></div>' +
          '<div class="relative z-10">' + SVG_HOSPITAL + '</div>' +
        '</div>' +
        '<div class="relative overflow-hidden rounded-[22px] bg-[#3D5552] text-white px-6 py-5 shadow-md flex items-center justify-between gap-3">' +
          '<div class="relative z-10"><div class="text-xs font-medium text-[#DCE7E6]">Total Pengajuan Unit</div>' +
          '<div class="mt-1.5 text-3xl font-bold mono">' + total + '</div>' +
          '<div class="mt-2 text-[11px] text-[#E6B83C] font-medium">' + unitCount + ' Instalasi RSUD Aktif</div></div>' +
          '<div class="relative z-10">' + SVG_NET + '</div>' +
        '</div>';

      // Render 4 Tiket Prioritas bergaya potongan tiket (.ticket-divider)
      const criticalCount = reqs.filter(r => r.prioritas === 'Kritis').length;
      document.getElementById('criticalPillCount').textContent = criticalCount + ' Prioritas Kritis';
      const unval = reqs.filter(r => !r.masukanKasi || !r.masukanKabid).length;
      document.getElementById('incompleteValidInfo').textContent = unval + ' pengajuan menunggu kelengkapan validasi Kasi/Kabid';

      const top4 = reqs.slice(0, 4);
      document.getElementById('priorityTicketsList').innerHTML = top4.map((r, i) => {
        const initials = r.instalasi.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase();
        const sla = r.masukanKasi && r.masukanKabid ? '95%' : r.masukanKasi ? '65%' : '35%';
        const divCls = i < top4.length - 1 ? 'ticket-divider' : '';
        return '<div onclick="openDetailModal(' + r.rowIndex + ')" class="w-full text-left py-3.5 grid grid-cols-12 items-center gap-2 hover:bg-[#F7FAF9] rounded-xl px-2 cursor-pointer ' + divCls + '">' +
          '<div class="col-span-5 flex items-center gap-3 min-w-0">' +
            '<div class="w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-xs font-bold ' + (i % 2 === 0 ? 'bg-[#3D5552] text-[#F4C74E]' : 'bg-[#CA9A24] text-white') + '">' + esc(initials) + '</div>' +
            '<div class="min-w-0"><div class="text-xs font-bold text-[#1E2F2D] truncate">' + esc(r.instalasi) + '</div><div class="text-[11px] text-[#7B8E8B] truncate">' + esc(r.pelapor) + ' · ' + esc(r.id) + '</div></div>' +
          '</div>' +
          '<div class="col-span-3 pr-2"><div class="text-xs font-medium text-[#394E4B] truncate">' + esc(r.kategori) + '</div><div class="text-[10px] text-[#7B8E8B] truncate">' + esc(r.stage) + '</div></div>' +
          '<div class="col-span-2 flex justify-center"><span class="w-8 h-8 rounded-full bg-[#CA9A24] text-white text-[11px] font-bold mono flex items-center justify-center">' + sla + '</span></div>' +
          '<div class="col-span-2 text-right"><div class="text-xs font-bold mono text-[#1E2F2D]">' + (r.targetAnggaran === 'RBA 2027' ? 'RBA 27' : 'TA 2026') + '</div><div class="text-[10px] text-[#7B8E8B]">' + esc(r.prioritas) + '</div></div>' +
        '</div>';
      }).join('');

      renderBentoCharts();
    }

    function renderBentoCharts() {
      if (CURRENT_VIEW !== 'ikhtisar') return;
      const reqs = STATE.requests;

      // 1. Bento Bar Chart per Bidang
      const bidangMap = {};
      reqs.forEach(r => {
        const b = r.bidang.replace('Bidang ', '').replace('Bagian ', '');
        if (!bidangMap[b]) bidangMap[b] = { valid: 0, wait: 0 };
        if (r.masukanKasi && r.masukanKabid) bidangMap[b].valid++;
        else bidangMap[b].wait++;
      });
      const bLabels = Object.keys(bidangMap);
      if (barInst) barInst.destroy();
      barInst = new Chart(document.getElementById('bentoBarChart'), {
        type: 'bar',
        data: {
          labels: bLabels,
          datasets: [
            { label: 'Tervalidasi', data: bLabels.map(k => bidangMap[k].valid), backgroundColor: '#3D5552', borderRadius: 6, barThickness: 12 },
            { label: 'Menunggu', data: bLabels.map(k => bidangMap[k].wait), backgroundColor: '#CA9A24', borderRadius: 6, barThickness: 12 }
          ]
        },
        options: { plugins: { legend: { display: false } }, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } } }
      });

      // 2. Bento Donut Chart Kategori
      const cats = {};
      reqs.forEach(r => { cats[r.kategori] = (cats[r.kategori] || 0) + 1; });
      if (donutInst) donutInst.destroy();
      donutInst = new Chart(document.getElementById('bentoDonutChart'), {
        type: 'doughnut',
        data: {
          labels: Object.keys(cats),
          datasets: [{ data: Object.values(cats), backgroundColor: ['#3D5552','#CA9A24','#14A89A','#1985A1','#6D8A86'], borderWidth: 0 }]
        },
        options: { cutout: '66%', plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } } }
      });

      // 3. Bento Line Chart Kurva Koordinasi
      if (lineInst) lineInst.destroy();
      lineInst = new Chart(document.getElementById('bentoLineChart'), {
        type: 'line',
        data: {
          labels: ['Minggu 1', 'Minggu 2', 'Minggu 3', 'Minggu 4', 'Target RBA'],
          datasets: [
            { label: 'Pengajuan Masuk', data: [6, 12, 19, reqs.length, reqs.length], borderColor: '#3D5552', backgroundColor: 'rgba(61,85,82,0.12)', fill: true, tension: 0.4 },
            { label: 'Tervalidasi Kabid', data: [4, 9, 15, reqs.filter(r => r.masukanKabid).length, reqs.length], borderColor: '#CA9A24', backgroundColor: 'rgba(202,154,36,0.14)', fill: true, tension: 0.4 }
          ]
        },
        options: { plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } }, scales: { y: { beginAtZero: true } } }
      });
    }

    function renderTable() {
      const q = (document.getElementById('searchBox').value || '').toLowerCase();
      const cat = document.getElementById('filterCat').value;
      const filtered = STATE.requests.filter(r => {
        if (cat !== 'ALL' && r.kategori !== cat) return false;
        return (r.instalasi + ' ' + r.pelapor + ' ' + r.kendala + ' ' + r.kebutuhan + ' ' + r.id).toLowerCase().indexOf(q) !== -1;
      });
      if (filtered.length === 0) {
        document.getElementById('tableBody').innerHTML =
          '<tr><td colspan="6" class="px-6 py-10 text-center text-[#7B8E8B]">Tidak ada pengajuan yang cocok dengan filter pada ruang lingkup Anda.</td></tr>';
        return;
      }
      document.getElementById('tableBody').innerHTML = filtered.map(r =>
        '<tr class="hover:bg-[#F7FAF9]">' +
        '<td class="px-5 py-3.5 mono font-bold text-[#3D5552]">' + esc(r.id) + '<div class="text-[#7B8E8B] font-normal text-[11px]">' + esc(r.tanggal) + '</div></td>' +
        '<td class="px-4 py-3.5"><div class="font-bold text-[#1E2F2D]">' + esc(r.instalasi) + '</div><div class="text-[#516663] text-[11px]">' + esc(r.pelapor) + ' · ' + esc(r.jabatan) + '</div></td>' +
        '<td class="px-4 py-3.5 text-[#394E4B] max-w-md"><div class="font-medium text-[#1E2F2D]">' + esc(r.kendala.slice(0, 95)) + (r.kendala.length > 95 ? '...' : '') + '</div><div class="text-[#516663] text-[11px] mt-0.5">Kebutuhan: ' + esc(r.kebutuhan.slice(0, 95)) + '</div></td>' +
        '<td class="px-4 py-3.5"><div class="font-semibold text-[#1E2F2D]">' + esc(r.kategori) + '</div><div class="text-[11px] text-[#B5871B] font-semibold">' + esc(r.targetAnggaran) + '</div></td>' +
        '<td class="px-4 py-3.5"><span class="px-2.5 py-1 rounded-lg bg-[#EDF2F1] text-[#3D5552] font-bold text-[11px]">' + esc(r.stage) + '</span></td>' +
        '<td class="px-5 py-3.5 text-right"><button onclick="openDetailModal(' + r.rowIndex + ')" class="px-3.5 py-1.5 bg-[#3D5552] text-white rounded-xl text-xs font-semibold hover:bg-[#2E423F]">Tinjau &amp; Validasi</button></td>' +
        '</tr>'
      ).join('');
    }

    function renderAnalyticsView() {
      const reqs = STATE.requests;
      const nuha = reqs.filter(r => (r.kendala + ' ' + r.kebutuhan).toLowerCase().indexOf('nuha') !== -1).length;
      const rba = reqs.filter(r => r.targetAnggaran === 'RBA 2027').length;
      const dir = reqs.filter(r => r.butuhKebijakanDirektur).length;

      document.getElementById('policyHighlightCards').innerHTML =
        '<div class="bg-[#3D5552] text-white rounded-[22px] p-5"><div class="text-xs text-[#E6B83C] font-bold">ISU SISTEMIK SIM RS NUHA</div><div class="text-2xl font-bold mono mt-1">' + nuha + ' Instalasi</div><p class="text-xs text-[#DCE7E6] mt-1">Lab, Radiologi, RM, Casemix, SIM RS, Rawat Jalan melaporkan gangguan server NUHA.</p></div>' +
        '<div class="bg-[#C8961E] text-white rounded-[22px] p-5"><div class="text-xs font-bold">KONSOLIDASI RBA TA 2027</div><div class="text-2xl font-bold mono mt-1">' + rba + ' Paket Usulan</div><p class="text-xs text-white/90 mt-1">Alkes kritis (Monitor, Syringe/Infus Pump, Inkubator), LIS Lab, dan PACS Radiologi.</p></div>' +
        '<div class="bg-white text-[#1E2F2D] rounded-[22px] p-5 border border-[#DCE6E4]"><div class="text-xs text-[#B5871B] font-bold">AGENDA KEBIJAKAN DIREKTUR</div><div class="text-2xl font-bold mono mt-1">' + dir + ' Regulasi / SK</div><p class="text-xs text-[#516663] mt-1">DPJP Onsite PONEK VK, Kepdir Limbah Farmasi &amp; Minyak Gizi, SOP Depo IGD 24 Jam.</p></div>';

      const bMap = {};
      reqs.forEach(r => { bMap[r.targetAnggaran] = (bMap[r.targetAnggaran] || 0) + 1; });
      if (budgetInst) budgetInst.destroy();
      budgetInst = new Chart(document.getElementById('analyticsBudgetChart'), {
        type: 'doughnut',
        data: {
          labels: Object.keys(bMap),
          datasets: [{ data: Object.values(bMap), backgroundColor: ['#CA9A24','#3D5552','#14A89A','#6D8A86'], borderWidth: 0 }]
        },
        options: { cutout: '62%', plugins: { legend: { position: 'bottom' } } }
      });

      const dirReqs = reqs.filter(r => r.butuhKebijakanDirektur || r.prioritas === 'Kritis');
      document.getElementById('policyEscalationList').innerHTML = dirReqs.map(r =>
        '<div onclick="openDetailModal(' + r.rowIndex + ')" class="p-3.5 rounded-xl bg-[#F7FAF9] border border-[#E6EEEC] hover:border-[#CA9A24] cursor-pointer">' +
          '<div class="flex items-center justify-between"><strong class="text-[#1E2F2D]">' + esc(r.instalasi) + ' (' + esc(r.id) + ')</strong><span class="text-[11px] font-bold text-[#B5871B]">' + esc(r.targetAnggaran) + '</span></div>' +
          '<p class="text-[#516663] mt-1">' + esc(r.kebutuhan.slice(0, 140)) + '</p>' +
        '</div>'
      ).join('');
    }

    function setRekapTab(tabId) {
      REKAP_TAB = tabId;
      renderRekapView();
    }

    function renderRekapView() {
      const container = document.getElementById('rekapListContainer');
      if (!container || !CURRENT_USER) return;
      const isDir = CURRENT_USER.role === 'DIREKTUR';
      const isSecOrAdmin = CURRENT_USER.role === 'SEKRETARIS' || CURRENT_USER.role === 'SUPER_ADMIN';

      if (isDir && REKAP_TAB === 'menunggu_tinjauan') {
        REKAP_TAB = 'perlu_keputusan';
      }

      document.getElementById('rekapEyebrow').textContent = isDir
        ? 'Agenda Keputusan & Monitoring Direktur RSUD'
        : 'Rekap & Penentuan Jalur Sekretaris Direktur';
      document.getElementById('rekapHeading').textContent = isDir
        ? 'Pemisahan Usulan: Perlu Keputusan vs Cukup Diketahui'
        : 'Tinjauan Hasil Validasi Kepala Bidang / Kepala Bagian';
      document.getElementById('rekapSubtitle').textContent = isDir
        ? 'Tab pertama memuat usulan yang membutuhkan keputusan/jawaban Direktur. Tab kedua memuat usulan yang telah selesai dikerjakan & diarsipkan oleh Sekretaris (cukup dilihat tanpa perlu jawaban).'
        : 'Tinjau usulan berstatus Validasi Kabid/Kabag untuk memutuskan apakah langsung diarsipkan sebagai selesai (Cukup Diketahui Direktur) atau diajukan ke Direktur untuk keputusan.';

      const reqs = STATE.requests || [];
      const waitingList = reqs.filter(r => r.stage === 'VALIDASI_KABID');
      const needDecisionList = reqs.filter(r => {
        const arah = resolveArahDirektur(r);
        return arah === 'PERLU_KEPUTUSAN' || r.stage === 'VERIFIKASI_SEKRETARIS' || r.stage === 'DISPOSISI_DIREKTUR';
      });
      const fyiList = reqs.filter(r => {
        const arah = resolveArahDirektur(r);
        return arah === 'CUKUP_DIKETAHUI' || r.stage === 'SELESAI';
      });

      const statsEl = document.getElementById('rekapStatsGrid');
      if (isDir) {
        statsEl.className = 'mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3';
        statsEl.innerHTML =
          '<div class="p-4 rounded-xl bg-[#FBF5E6] border border-[#E5C97B]">' +
            '<div class="text-[11px] font-semibold uppercase tracking-wide text-[#8C6512]">Perlu Keputusan Direktur</div>' +
            '<div class="mt-1 text-2xl font-bold mono text-[#1E2F2D]">' + needDecisionList.length + ' <span class="text-xs font-normal text-[#516663]">usulan menunggu / dalam disposisi</span></div>' +
          '</div>' +
          '<div class="p-4 rounded-xl bg-[#EEF6F3] border border-[#CBE0D9]">' +
            '<div class="text-[11px] font-semibold uppercase tracking-wide text-[#2E5949]">Cukup Diketahui · Arsip Selesai</div>' +
            '<div class="mt-1 text-2xl font-bold mono text-[#1E2F2D]">' + fyiList.length + ' <span class="text-xs font-normal text-[#516663]">usulan selesai (Hanya Lihat)</span></div>' +
          '</div>';
      } else {
        statsEl.className = 'mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3';
        statsEl.innerHTML =
          '<div class="p-4 rounded-xl bg-[#F7FAF9] border border-[#DCE6E4]">' +
            '<div class="text-[11px] font-semibold uppercase tracking-wide text-[#516663]">Menunggu Tinjauan Sekretaris</div>' +
            '<div class="mt-1 text-2xl font-bold mono text-[#1E2F2D]">' + waitingList.length + ' <span class="text-xs font-normal text-[#516663]">usulan validasi Kabid</span></div>' +
          '</div>' +
          '<div class="p-4 rounded-xl bg-[#FBF5E6] border border-[#E5C97B]">' +
            '<div class="text-[11px] font-semibold uppercase tracking-wide text-[#8C6512]">Perlu Keputusan Direktur</div>' +
            '<div class="mt-1 text-2xl font-bold mono text-[#1E2F2D]">' + needDecisionList.length + ' <span class="text-xs font-normal text-[#516663]">diajukan ke Direktur</span></div>' +
          '</div>' +
          '<div class="p-4 rounded-xl bg-[#EEF6F3] border border-[#CBE0D9]">' +
            '<div class="text-[11px] font-semibold uppercase tracking-wide text-[#2E5949]">Cukup Diketahui · Arsip Selesai</div>' +
            '<div class="mt-1 text-2xl font-bold mono text-[#1E2F2D]">' + fyiList.length + ' <span class="text-xs font-normal text-[#516663]">selesai &amp; terarsip</span></div>' +
          '</div>';
      }

      const tabs = isDir
        ? [
            { id: 'perlu_keputusan', label: 'Perlu Keputusan Direktur', count: needDecisionList.length },
            { id: 'cukup_diketahui', label: 'Cukup Diketahui / Arsip Selesai', count: fyiList.length }
          ]
        : [
            { id: 'menunggu_tinjauan', label: 'Menunggu Tinjauan', count: waitingList.length },
            { id: 'perlu_keputusan', label: 'Perlu Keputusan Direktur', count: needDecisionList.length },
            { id: 'cukup_diketahui', label: 'Cukup Diketahui / Arsip Selesai', count: fyiList.length }
          ];

      document.getElementById('rekapTabsWrap').innerHTML = tabs.map(t => {
        const active = t.id === REKAP_TAB;
        return '<button type="button" onclick="setRekapTab(\\'' + t.id + '\\')" class="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ' +
          (active ? 'bg-white text-[#1E2F2D] shadow-sm' : 'text-[#516663] hover:text-[#1E2F2D]') + '">' +
          esc(t.label) + ' <span class="mono ml-1 text-[11px] ' + (active ? 'text-[#B5871B]' : 'text-[#7B8E8B]') + '">(' + t.count + ')</span></button>';
      }).join('');

      const activePool = REKAP_TAB === 'menunggu_tinjauan'
        ? waitingList
        : REKAP_TAB === 'perlu_keputusan'
          ? needDecisionList
          : fyiList;

      const fBidang = (document.getElementById('rekapFilterBidang') && document.getElementById('rekapFilterBidang').value) || 'ALL';
      const q = ((document.getElementById('rekapSearchBox') && document.getElementById('rekapSearchBox').value) || '').toLowerCase();

      const filtered = activePool.filter(r => {
        if (fBidang !== 'ALL' && r.bidang !== fBidang) return false;
        if (!q) return true;
        return (r.id + ' ' + r.instalasi + ' ' + r.pelapor + ' ' + r.kendala + ' ' + r.kebutuhan + ' ' + r.masukanKabid).toLowerCase().indexOf(q) !== -1;
      });

      if (!filtered.length) {
        container.innerHTML = '<div class="px-6 py-10 text-center text-xs text-[#7B8E8B]">Tidak ada usulan pada tab dan filter ini.</div>';
        return;
      }

      const archByTicket = {};
      (STATE.archives || []).forEach(a => {
        if (a.ID_Tiket_Terkait) archByTicket[String(a.ID_Tiket_Terkait).trim()] = a;
      });

      container.innerHTML = filtered.map(r => {
        const linked = archByTicket[r.id];
        const statusLine = REKAP_TAB === 'menunggu_tinjauan'
          ? '<span class="text-[#3D5552] font-semibold">Validasi Kabid/Kabag · Siap Ditinjau Sekretaris</span>'
          : REKAP_TAB === 'perlu_keputusan'
            ? (r.disposisiDirektur
                ? '<span class="text-[#2E5949] font-semibold">Sudah Didisposisi Direktur (' + esc(r.keputusanDirektur || 'Selesai') + ')</span>'
                : '<span class="text-[#8C6512] font-semibold">Membutuhkan Keputusan / Jawaban Direktur</span>')
            : '<span class="text-[#2E5949] font-semibold">Hanya Lihat · Tidak Perlu Jawaban Direktur</span>' +
              (linked ? ' · <span class="mono text-[#3D5552]">Arsip ' + esc(linked.Nomor_Dokumen) + '</span>' : '');

        let actionBtns = '';
        if (REKAP_TAB === 'menunggu_tinjauan' && isSecOrAdmin) {
          actionBtns =
            '<button type="button" onclick="openSecretaryTriageModal(' + r.rowIndex + ', \\'ARSIP\\')" class="px-3 py-1.5 text-xs font-semibold text-white bg-[#2E5949] hover:bg-[#23473A] rounded-lg">Selesai &amp; Arsipkan</button>' +
            '<button type="button" onclick="openSecretaryTriageModal(' + r.rowIndex + ', \\'DIREKTUR\\')" class="px-3 py-1.5 text-xs font-semibold text-white bg-[#C8961E] hover:bg-[#B08116] rounded-lg">Ajukan ke Direktur</button>' +
            '<button type="button" onclick="openDetailModal(' + r.rowIndex + ')" class="px-3 py-1.5 text-xs font-semibold text-[#3D5552] bg-[#EDF2F1] hover:bg-[#DCE6E4] rounded-lg">Detail</button>';
        } else if (REKAP_TAB === 'perlu_keputusan' && isDir) {
          actionBtns =
            '<button type="button" onclick="openDetailModal(' + r.rowIndex + ')" class="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#C8961E] hover:bg-[#B08116] rounded-lg">' +
              (r.disposisiDirektur ? 'Lihat / Ubah Disposisi' : 'Beri Keputusan &amp; Disposisi') +
            '</button>';
        } else if (REKAP_TAB === 'cukup_diketahui') {
          actionBtns =
            '<button type="button" onclick="openDetailModal(' + r.rowIndex + ')" class="px-3.5 py-1.5 text-xs font-semibold text-[#2E5949] bg-[#EEF6F3] border border-[#CBE0D9] hover:bg-[#E1EFEA] rounded-lg">Lihat Ringkasan &amp; Arsip (Hanya Lihat)</button>';
        } else {
          actionBtns =
            '<button type="button" onclick="openDetailModal(' + r.rowIndex + ')" class="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#3D5552] hover:bg-[#2E423F] rounded-lg">Buka Detail Tiket</button>';
        }

        return '<div class="px-5 py-4 hover:bg-[#F7FAF9] flex flex-col lg:flex-row lg:items-center justify-between gap-4">' +
          '<div class="space-y-1 min-w-0 flex-1">' +
            '<div class="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px]">' +
              '<span class="mono font-bold text-[#3D5552]">' + esc(r.id) + '</span>' +
              '<span class="text-[#7B8E8B]">·</span>' +
              '<span class="font-semibold text-[#1E2F2D]">' + esc(r.instalasi) + '</span>' +
              '<span class="text-[#7B8E8B]">·</span>' +
              '<span class="text-[#516663]">' + esc(r.bidang) + '</span>' +
              '<span class="text-[#7B8E8B]">·</span>' +
              '<span class="text-[#B5871B] font-semibold">' + esc(r.targetAnggaran) + '</span>' +
            '</div>' +
            '<div class="text-xs font-semibold text-[#1E2F2D]">' + esc(r.kebutuhan.slice(0, 140)) + (r.kebutuhan.length > 140 ? '...' : '') + '</div>' +
            '<div class="text-[11px] text-[#516663]">Validasi Kabid (' + esc(r.namaKabid || '-') + '): ' + esc((r.masukanKabid || 'Sudah tervalidasi').slice(0, 150)) + '</div>' +
            (r.catatanSekretaris ? '<div class="text-[11px] text-[#394E4B]">Catatan Sekretaris: ' + esc(r.catatanSekretaris.slice(0, 150)) + '</div>' : '') +
            '<div class="text-[11px] pt-0.5">' + statusLine + '</div>' +
          '</div>' +
          '<div class="flex flex-wrap items-center gap-2 shrink-0">' + actionBtns + '</div>' +
        '</div>';
      }).join('');
    }

    function openSecretaryTriageModal(rowIndex, mode) {
      const r = (STATE.requests || []).find(x => x.rowIndex === rowIndex);
      if (!r) return;
      document.getElementById('stRowIndex').value = rowIndex;
      document.getElementById('stMode').value = mode;
      document.getElementById('stBadge').textContent = r.id + ' · ' + r.instalasi;
      document.getElementById('stSub').textContent = 'Validasi Kabid: ' + (r.masukanKabid || 'Sudah disetujui bidang').slice(0, 120);
      if (mode === 'ARSIP') {
        document.getElementById('stTitle').textContent = 'Selesaikan & Catat Otomatis ke Arsip Digital';
        document.getElementById('stArchiveTitleWrap').classList.remove('hidden');
        document.getElementById('stEscalateInfo').classList.add('hidden');
        document.getElementById('stArchiveTitle').value = 'Berita Acara Penyelesaian Usulan ' + r.instalasi + ' (' + r.id + ')';
        document.getElementById('stNote').value = 'Hasil validasi Kabid/Kabag sudah lengkap dan pengerjaan/tindak lanjut dinyatakan selesai. Diarsipkan untuk diketahui Direktur.';
        document.getElementById('stSubmitBtn').textContent = 'Selesai & Arsipkan Otomatis';
        document.getElementById('stSubmitBtn').className = 'px-4 py-2 text-xs font-bold text-white bg-[#2E5949] hover:bg-[#23473A] rounded-xl';
      } else {
        document.getElementById('stTitle').textContent = 'Ajukan Usulan ke Tab Perlu Keputusan Direktur';
        document.getElementById('stArchiveTitleWrap').classList.add('hidden');
        document.getElementById('stEscalateInfo').classList.remove('hidden');
        document.getElementById('stNote').value = 'Hasil validasi Kabid/Kabag telah direkap. Diperlukan keputusan/disposisi resmi Direktur RSUD.';
        document.getElementById('stSubmitBtn').textContent = 'Ajukan ke Direktur';
        document.getElementById('stSubmitBtn').className = 'px-4 py-2 text-xs font-bold text-white bg-[#C8961E] hover:bg-[#B08116] rounded-xl';
      }
      document.getElementById('secretaryTriageModal').classList.remove('hidden');
    }

    function closeSecretaryTriageModal() {
      document.getElementById('secretaryTriageModal').classList.add('hidden');
    }

    function handleConfirmSecretaryTriage(e) {
      e.preventDefault();
      const rowIndex = Number(document.getElementById('stRowIndex').value);
      const mode = document.getElementById('stMode').value;
      const r = (STATE.requests || []).find(x => x.rowIndex === rowIndex);
      if (!r) return;
      const payload = {
        rowIndex: r.rowIndex,
        ticketId: r.id,
        targetRole: 'SEKRETARIS',
        prioritas: r.prioritas || 'Tinggi',
        targetAnggaran: r.targetAnggaran || 'Evaluasi Anggaran',
        nextStage: mode === 'ARSIP' ? 'SELESAI' : 'VERIFIKASI_SEKRETARIS',
        arahDirektur: mode === 'ARSIP' ? 'CUKUP_DIKETAHUI' : 'PERLU_KEPUTUSAN',
        autoArchive: mode === 'ARSIP',
        judulArsip: mode === 'ARSIP' ? (document.getElementById('stArchiveTitle').value || '').trim() : '',
        note: (document.getElementById('stNote').value || '').trim()
      };
      google.script.run.withSuccessHandler(res => {
        closeSecretaryTriageModal();
        if (mode === 'ARSIP') {
          showToast(res && res.archiveNumber ? ('Usulan selesai & diarsipkan otomatis (' + res.archiveNumber + ').') : 'Usulan ditandai Selesai (Cukup Diketahui Direktur).');
        } else {
          showToast('Usulan berhasil diajukan ke tab Perlu Keputusan Direktur.');
        }
        loadDashboard();
      }).withFailureHandler(err => showToast(err.message))
        .saveStageValidation(AUTH_TOKEN, payload);
    }

    function exportRekapCsv() {
      const reqs = STATE.requests || [];
      const rows = [['ID_Tiket', 'Tanggal', 'Instalasi', 'Bidang', 'Status_Tahap', 'Arah_Direktur', 'Target_Anggaran', 'Kebutuhan', 'Validasi_Kabid', 'Catatan_Sekretaris', 'Keputusan_Direktur']];
      reqs.forEach(r => {
        rows.push([
          r.id, r.tanggal, r.instalasi, r.bidang, r.stage, resolveArahDirektur(r),
          r.targetAnggaran, r.kebutuhan, r.masukanKabid, r.catatanSekretaris, r.keputusanDirektur
        ]);
      });
      const csv = rows.map(cols => cols.map(c => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(',')).join('\\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Rekap_Tinjauan_Sekretaris_RSUD.csv';
      a.click();
      URL.revokeObjectURL(url);
    }

    function syncSekretarisStageFields() {
      const stageEl = document.getElementById('mNextStage');
      const wrap = document.getElementById('mJudulArsipWrap');
      if (!stageEl || !wrap) return;
      wrap.classList.toggle('hidden', stageEl.value !== 'SELESAI');
    }

    function unlockDirectorOptionalForm() {
      const ro = document.getElementById('mDirectorReadonlyBox');
      const form = document.getElementById('mValidateForm');
      if (ro) ro.classList.add('hidden');
      if (form) form.classList.remove('hidden');
    }

    function openDetailModal(rowIndex) {
      const r = STATE.requests.find(x => x.rowIndex === rowIndex);
      if (!r) return;
      ACTIVE_TICKET = r;
      const arah = resolveArahDirektur(r);
      const linkedArchive = (STATE.archives || []).find(a => String(a.ID_Tiket_Terkait || '').trim() === r.id);

      document.getElementById('mTicketId').textContent = r.id + ' · ' + r.bidang + ' · Prioritas ' + r.prioritas;
      document.getElementById('mInstalasi').textContent = r.instalasi + ' — ' + r.pelapor + ' (' + r.jabatan + ')';
      document.getElementById('mBody').innerHTML =
        '<div class="p-3.5 bg-[#F7FAF9] rounded-xl"><strong>Kendala Unit:</strong><div class="mt-1 leading-relaxed">' + esc(r.kendala) + '</div></div>' +
        '<div class="p-3.5 bg-[#F7FAF9] rounded-xl"><strong>Kebutuhan / Usulan:</strong><div class="mt-1 leading-relaxed">' + esc(r.kebutuhan) + '</div></div>' +
        '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
          '<div class="p-3 border border-[#E6EEEC] rounded-xl"><strong>Analisis Kasi (' + esc(r.namaKasi || '-') + '):</strong><div class="mt-1 text-[#516663]">' + esc(r.masukanKasi || 'Belum ada analisis Kasi') + '</div></div>' +
          '<div class="p-3 border border-[#E6EEEC] rounded-xl"><strong>Validasi Kabid (' + esc(r.namaKabid || '-') + '):</strong><div class="mt-1 text-[#516663]">' + esc(r.masukanKabid || 'Belum divalidasi Kabid') + '</div></div>' +
        '</div>' +
        (r.catatanSekretaris ? '<div class="p-3 border border-[#CA9A24]/40 bg-[#FBF5E6]/50 rounded-xl"><strong>Tinjauan Sekretaris Direktur:</strong> ' + esc(r.catatanSekretaris) + '</div>' : '') +
        (linkedArchive ? '<div class="p-3 border border-[#CBE0D9] bg-[#EEF6F3] rounded-xl text-[#2E5949]"><strong>Arsip Digital Terkait:</strong> <span class="mono font-bold">' + esc(linkedArchive.Nomor_Dokumen) + '</span> — ' + esc(linkedArchive.Judul) + '</div>' : '') +
        (r.disposisiDirektur ? '<div class="p-3 border border-[#3D5552]/30 bg-[#EDF2F1] rounded-xl"><strong>Disposisi Direktur (' + esc(r.keputusanDirektur) + '):</strong> ' + esc(r.disposisiDirektur) + '</div>' : '');

      const form = document.getElementById('mValidateForm');
      const extra = document.getElementById('mExtraFields');
      const roBox = document.getElementById('mDirectorReadonlyBox');
      document.getElementById('mNote').value = '';
      if (roBox) roBox.classList.add('hidden');

      if (CURRENT_USER.role === 'UNIT') {
        form.classList.add('hidden');
      } else {
        form.classList.remove('hidden');
        document.getElementById('mFormHeading').textContent = 'Input Validasi & Tindak Lanjut — ' + CURRENT_USER.namaLengkap + ' (' + CURRENT_USER.role + ')';
        if (CURRENT_USER.role === 'SUPER_ADMIN') {
          extra.innerHTML =
            '<select id="mTargetRole" class="px-3 py-2 text-xs bg-[#FBF5E6] border border-[#CA9A24] font-semibold text-[#1E2F2D] rounded-xl sm:col-span-2">' +
              '<option value="SEKRETARIS" selected>Mode Super Admin: Rekap &amp; Tinjauan Sekretaris Direktur</option>' +
              '<option value="KASI">Mode Super Admin: Isi Analisis sebagai Kasi / Kasubbag</option>' +
              '<option value="KABID">Mode Super Admin: Isi Validasi sebagai Kabid / Kabag</option>' +
              '<option value="DIREKTUR">Mode Super Admin: Isi Disposisi sebagai Direktur RSUD</option>' +
            '</select>' +
            '<select id="mNextStage" onchange="syncSekretarisStageFields()" class="px-3 py-2 text-xs bg-[#F7FAF9] border border-[#DCE6E4] font-semibold text-[#1E2F2D] rounded-xl sm:col-span-2">' +
              '<option value="VERIFIKASI_SEKRETARIS"' + (arah === 'PERLU_KEPUTUSAN' ? ' selected' : '') + '>Eskalasi: Membutuhkan Keputusan / Jawaban Direktur</option>' +
              '<option value="SELESAI"' + (arah === 'CUKUP_DIKETAHUI' || r.stage === 'SELESAI' ? ' selected' : '') + '>Selesai &amp; Otomatis Arsip Digital (Cukup Diketahui Direktur · Hanya Lihat)</option>' +
              '<option value="ANALISIS_KASI">Kembalikan ke Kasi / Kabid untuk Dilengkapi</option>' +
            '</select>' +
            '<div id="mJudulArsipWrap" class="hidden sm:col-span-2">' +
              '<input id="mJudulArsip" value="' + esc('Berita Acara Penyelesaian Usulan ' + r.instalasi + ' (' + r.id + ')') + '" placeholder="Judul dokumen Arsip Digital otomatis..." class="w-full px-3 py-2 text-xs bg-[#EEF6F3] border border-[#CBE0D9] rounded-xl" />' +
            '</div>' +
            '<select id="mBudget" class="px-3 py-2 text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl">' +
              '<option value="Anggaran Berjalan 2026">Anggaran Berjalan 2026</option>' +
              '<option value="RBA 2027" selected>RBA 2027</option>' +
              '<option value="Kebijakan Non-Anggaran">Kebijakan Non-Anggaran</option>' +
            '</select>' +
            '<select id="mPriority" class="px-3 py-2 text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl">' +
              '<option value="Kritis">Prioritas: Kritis</option><option value="Tinggi" selected>Prioritas: Tinggi</option><option value="Sedang">Prioritas: Sedang</option>' +
            '</select>' +
            '<select id="mKeputusan" class="px-3 py-2 text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl sm:col-span-2">' +
              '<option value="Disetujui - Lanjut Implementasi">Keputusan Direktur: Disetujui - Lanjut Implementasi</option>' +
              '<option value="Disetujui Masuk RBA 2027">Keputusan Direktur: Disetujui Masuk RBA 2027</option>' +
              '<option value="Perlu Rapat Koordinasi">Keputusan Direktur: Perlu Rapat Koordinasi</option>' +
              '<option value="Ditunda / Revisi">Keputusan Direktur: Ditunda / Revisi</option>' +
            '</select>';
          syncSekretarisStageFields();
        } else if (CURRENT_USER.role === 'SEKRETARIS') {
          extra.innerHTML =
            '<select id="mNextStage" onchange="syncSekretarisStageFields()" class="px-3 py-2 text-xs bg-[#FBF5E6] border border-[#CA9A24] font-semibold text-[#1E2F2D] rounded-xl sm:col-span-2">' +
              '<option value="SELESAI"' + (arah === 'CUKUP_DIKETAHUI' || r.stage === 'SELESAI' ? ' selected' : '') + '>Selesai &amp; Otomatis Arsip Digital (Cukup Diketahui Direktur · Hanya Lihat)</option>' +
              '<option value="VERIFIKASI_SEKRETARIS"' + (arah !== 'CUKUP_DIKETAHUI' && r.stage !== 'SELESAI' ? ' selected' : '') + '>Eskalasi: Membutuhkan Keputusan / Jawaban Direktur</option>' +
              '<option value="ANALISIS_KASI">Kembalikan ke Kasi / Kabid untuk Dilengkapi</option>' +
            '</select>' +
            '<div id="mJudulArsipWrap" class="hidden sm:col-span-2">' +
              '<input id="mJudulArsip" value="' + esc('Berita Acara Penyelesaian Usulan ' + r.instalasi + ' (' + r.id + ')') + '" placeholder="Judul dokumen Arsip Digital otomatis..." class="w-full px-3 py-2 text-xs bg-[#EEF6F3] border border-[#CBE0D9] rounded-xl" />' +
            '</div>' +
            '<select id="mBudget" class="px-3 py-2 text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl">' +
              '<option value="Anggaran Berjalan 2026">Anggaran Berjalan 2026</option>' +
              '<option value="RBA 2027" selected>RBA 2027</option>' +
              '<option value="Kebijakan Non-Anggaran">Kebijakan Non-Anggaran</option>' +
            '</select>' +
            '<select id="mPriority" class="px-3 py-2 text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl">' +
              '<option value="Kritis">Prioritas: Kritis</option><option value="Tinggi" selected>Prioritas: Tinggi</option><option value="Sedang">Prioritas: Sedang</option>' +
            '</select>';
          syncSekretarisStageFields();
        } else if (CURRENT_USER.role === 'KABID') {
          extra.innerHTML =
            '<select id="mBudget" class="px-3 py-2 text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl sm:col-span-2">' +
              '<option value="Anggaran Berjalan 2026">Anggaran Berjalan 2026</option>' +
              '<option value="RBA 2027" selected>RBA 2027</option>' +
              '<option value="Kebijakan Non-Anggaran">Kebijakan Non-Anggaran</option>' +
            '</select>';
        } else if (CURRENT_USER.role === 'DIREKTUR') {
          extra.innerHTML =
            '<select id="mKeputusan" class="px-3 py-2 text-xs bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl sm:col-span-2">' +
              '<option value="Disetujui - Lanjut Implementasi">Disetujui - Lanjut Implementasi</option>' +
              '<option value="Disetujui Masuk RBA 2027">Disetujui Masuk RBA 2027</option>' +
              '<option value="Perlu Rapat Koordinasi">Perlu Rapat Koordinasi</option>' +
              '<option value="Ditunda / Revisi">Ditunda / Revisi</option>' +
            '</select>';
          if (arah === 'CUKUP_DIKETAHUI' || r.stage === 'SELESAI') {
            form.classList.add('hidden');
            if (roBox) {
              roBox.classList.remove('hidden');
              const linkEl = document.getElementById('mDirectorLinkedArchive');
              if (linkEl) {
                if (linkedArchive) {
                  linkEl.textContent = 'Arsip Digital: ' + linkedArchive.Nomor_Dokumen + ' — ' + linkedArchive.Judul;
                  linkEl.classList.remove('hidden');
                } else {
                  linkEl.classList.add('hidden');
                }
              }
            }
          }
        } else {
          extra.innerHTML = '';
        }
      }
      document.getElementById('detailModal').classList.remove('hidden');
    }

    function closeDetailModal() {
      document.getElementById('detailModal').classList.add('hidden');
      ACTIVE_TICKET = null;
    }

    function handleSaveValidation(e) {
      e.preventDefault();
      if (!ACTIVE_TICKET) return;
      const targetRole = document.getElementById('mTargetRole') ? document.getElementById('mTargetRole').value : CURRENT_USER.role;
      const nextStageEl = document.getElementById('mNextStage');
      const nextStageVal = nextStageEl ? nextStageEl.value : (targetRole === 'DIREKTUR' ? 'DISPOSISI_DIREKTUR' : 'VERIFIKASI_SEKRETARIS');
      const isSecAutoArchive = targetRole === 'SEKRETARIS' && nextStageVal === 'SELESAI';
      const payload = {
        rowIndex: ACTIVE_TICKET.rowIndex,
        ticketId: ACTIVE_TICKET.id,
        note: document.getElementById('mNote').value,
        targetRole: targetRole,
        nextStage: nextStageVal,
        arahDirektur: targetRole === 'SEKRETARIS'
          ? (nextStageVal === 'SELESAI' ? 'CUKUP_DIKETAHUI' : nextStageVal === 'VERIFIKASI_SEKRETARIS' ? 'PERLU_KEPUTUSAN' : 'BELUM_DITENTUKAN')
          : undefined,
        autoArchive: isSecAutoArchive,
        judulArsip: isSecAutoArchive && document.getElementById('mJudulArsip') ? document.getElementById('mJudulArsip').value : '',
        targetAnggaran: document.getElementById('mBudget') ? document.getElementById('mBudget').value : ACTIVE_TICKET.targetAnggaran,
        prioritas: document.getElementById('mPriority') ? document.getElementById('mPriority').value : ACTIVE_TICKET.prioritas,
        keputusan: document.getElementById('mKeputusan') ? document.getElementById('mKeputusan').value : ''
      };
      google.script.run.withSuccessHandler(res => {
        closeDetailModal();
        if (res && res.autoArchived && res.archiveNumber) {
          showToast('Tersimpan! Usulan selesai & tercatat otomatis di Arsip Digital (' + res.archiveNumber + ').');
        } else {
          showToast('Validasi berhasil disimpan ke Google Sheets.');
        }
        loadDashboard();
      }).withFailureHandler(err => showToast(err.message))
        .saveStageValidation(AUTH_TOKEN, payload);
    }

    function handleCreateRequest(e) {
      e.preventDefault();
      const payload = {
        instalasi: document.getElementById('reqInstalasi').value,
        bidang: document.getElementById('reqBidang').value,
        pelapor: document.getElementById('reqPelapor').value,
        jabatan: document.getElementById('reqJabatan').value,
        kategori: document.getElementById('reqKategori').value,
        prioritas: document.getElementById('reqPrioritas').value,
        targetAnggaran: document.getElementById('reqAnggaran').value,
        kendala: document.getElementById('reqKendala').value,
        kebutuhan: document.getElementById('reqKebutuhan').value
      };
      google.script.run.withSuccessHandler(res => {
        document.getElementById('reqKendala').value = '';
        document.getElementById('reqKebutuhan').value = '';
        showToast('Pengajuan ' + res.ticketId + ' berhasil dikirim.');
        switchView('ikhtisar');
        loadDashboard();
      }).withFailureHandler(err => showToast(err.message))
        .submitNewRequest(AUTH_TOKEN, payload);
    }

    function renderArchives() {
      const el = document.getElementById('archiveList');
      document.getElementById('archiveCountLabel').textContent = STATE.archives.length + ' dokumen';
      if (!STATE.archives.length) {
        el.innerHTML = '<div class="p-8 text-center text-[#7B8E8B]">Belum ada dokumen arsip pada tingkat akses Anda.</div>';
        return;
      }
      el.innerHTML = STATE.archives.map(a =>
        '<div class="px-6 py-4 flex flex-wrap items-center justify-between gap-2 hover:bg-[#F7FAF9]">' +
          '<div><div class="font-bold text-[#1E2F2D]">' + esc(a.Judul) + '</div>' +
          '<div class="text-[#516663] mt-0.5"><span class="mono font-semibold text-[#3D5552]">' + esc(a.Nomor_Dokumen) + '</span> · ' + esc(a.Kategori) + ' · Unit: ' + esc(a.Unit_Terkait) + ' · Akses: <strong class="text-[#B5871B]">' + esc(a.Tingkat_Akses) + '</strong></div></div>' +
          (a.Link_Drive ? '<a href="' + esc(a.Link_Drive) + '" target="_blank" rel="noopener" class="px-3 py-1.5 bg-[#EDF2F1] text-[#3D5552] font-semibold rounded-lg">Buka Drive</a>' : '<span class="px-2.5 py-1 rounded-lg bg-[#EDF2F1] text-[#3D5552] font-semibold">' + esc(a.Status_Dokumen || 'Terdaftar') + '</span>') +
        '</div>'
      ).join('');
    }

    function handleAddArchive(e) {
      e.preventDefault();
      google.script.run.withSuccessHandler(res => {
        document.getElementById('arcNo').value = '';
        document.getElementById('arcJudul').value = '';
        document.getElementById('arcUrl').value = '';
        showToast('Arsip ' + res.archiveId + ' berhasil disimpan.');
        loadDashboard();
      }).withFailureHandler(err => showToast(err.message)).registerArchiveDocument(AUTH_TOKEN, {
        nomorDokumen: document.getElementById('arcNo').value,
        judul: document.getElementById('arcJudul').value,
        kategori: document.getElementById('arcKat').value,
        tingkatAkses: document.getElementById('arcAkses').value,
        externalUrl: document.getElementById('arcUrl').value
      });
    }

    function renderNotifs() {
      const el = document.getElementById('notifList');
      if (!STATE.notifications.length) {
        el.innerHTML = '<div class="p-8 text-center text-[#7B8E8B]">Belum ada notifikasi tercatat.</div>';
        return;
      }
      el.innerHTML = STATE.notifications.map(n =>
        '<div class="px-6 py-3.5 hover:bg-[#F7FAF9]">' +
          '<div class="flex items-center justify-between gap-2"><strong class="text-[#1E2F2D]">' + esc(n.Peristiwa) + ' (' + esc(n.ID_Tiket) + ')</strong><span class="mono text-[11px] text-[#7B8E8B]">' + esc(n.Timestamp) + '</span></div>' +
          '<div class="text-[#516663] mt-1">' + esc(n.Pesan) + '</div>' +
        '</div>'
      ).join('');
    }

    const ORG_SEKSI_MAP = {
      'Bidang Pelayanan Kesehatan': [
        'Seksi Pelayanan Medik dan Penunjang Medik',
        'Seksi Keperawatan dan Kebidanan',
        'Seksi Pelayanan Non Medik'
      ],
      'Bidang Sarana Prasarana dan SDM': [
        'Seksi Sarana Prasarana',
        'Seksi SDM'
      ],
      'Bagian Tata Usaha': [
        'Sub Bagian Umum dan Kepegawaian',
        'Sub Bagian Perencanaan',
        'Sub Bagian Keuangan'
      ]
    };

    function syncMasterUnitSeksiOptions() {
      const b = document.getElementById('muBidang').value;
      const list = ORG_SEKSI_MAP[b] || ORG_SEKSI_MAP['Bidang Pelayanan Kesehatan'];
      document.getElementById('muSeksi').innerHTML = list.map(s => '<option value="' + esc(s) + '">' + esc(s) + '</option>').join('');
    }

    function syncEditMasterUnitSeksiOptions(selectedSeksi) {
      const b = document.getElementById('emuBidang').value;
      const list = ORG_SEKSI_MAP[b] || ORG_SEKSI_MAP['Bidang Pelayanan Kesehatan'];
      const el = document.getElementById('emuSeksi');
      el.innerHTML = list.map(s => '<option value="' + esc(s) + '">' + esc(s) + '</option>').join('');
      if (selectedSeksi && list.indexOf(selectedSeksi) !== -1) {
        el.value = selectedSeksi;
      }
    }

    function renderMasterUnits() {
      const tbody = document.getElementById('masterUnitTableBody');
      if (!tbody) return;
      const units = STATE.masterUnits || [];
      tbody.innerHTML = units.map(u =>
        '<tr class="hover:bg-[#F7FAF9]">' +
          '<td class="px-4 py-2.5 mono font-semibold text-[#7B8E8B]">' + esc(u.id) + '</td>' +
          '<td class="px-4 py-2.5 font-bold text-[#1E2F2D]">' + esc(u.namaUnit) + '</td>' +
          '<td class="px-4 py-2.5 font-semibold text-[#3D5552]">' + esc(u.seksi) + '</td>' +
          '<td class="px-4 py-2.5 text-[#516663]">' + esc(u.bidang) + '</td>' +
          '<td class="px-4 py-2.5 text-right whitespace-nowrap space-x-1.5">' +
            '<button type="button" onclick="openEditMasterUnit(\\'' + esc(u.id) + '\\')" class="px-2.5 py-1 bg-[#3D5552] text-white rounded-lg font-semibold hover:bg-[#2E423F]">Edit</button>' +
            '<button type="button" onclick="deleteMasterUnitRow(\\'' + esc(u.id) + '\\',\\'' + esc(u.namaUnit) + '\\')" class="px-2.5 py-1 border border-[#C83E3B]/30 text-[#C83E3B] rounded-lg font-semibold hover:bg-[#FEF2F2]">Hapus</button>' +
          '</td>' +
        '</tr>'
      ).join('');
    }

    function openEditMasterUnit(id) {
      const u = (STATE.masterUnits || []).find(x => x.id === id);
      if (!u) return;
      document.getElementById('emuId').value = u.id;
      document.getElementById('emuCodeBadge').textContent = u.id;
      document.getElementById('emuNama').value = u.namaUnit;
      const bidangEl = document.getElementById('emuBidang');
      bidangEl.value = ORG_SEKSI_MAP[u.bidang] ? u.bidang : 'Bidang Pelayanan Kesehatan';
      syncEditMasterUnitSeksiOptions(u.seksi);
      document.getElementById('editMasterUnitModal').classList.remove('hidden');
    }

    function handleConfirmEditMasterUnit(e) {
      e.preventDefault();
      google.script.run.withSuccessHandler(() => {
        document.getElementById('editMasterUnitModal').classList.add('hidden');
        showToast('Pemetaan Unit/Instalasi berhasil diperbarui di Master_Unit_Pejabat.');
        loadDashboard();
      }).withFailureHandler(err => showToast(err.message)).manageMasterUnit(AUTH_TOKEN, 'update', {
        id: document.getElementById('emuId').value,
        namaUnit: document.getElementById('emuNama').value,
        bidang: document.getElementById('emuBidang').value,
        seksi: document.getElementById('emuSeksi').value
      });
    }

    function handleCreateMasterUnit(e) {
      e.preventDefault();
      google.script.run.withSuccessHandler(() => {
        document.getElementById('muNama').value = '';
        showToast('Unit baru berhasil ditambahkan ke Master_Unit_Pejabat.');
        loadDashboard();
      }).withFailureHandler(err => showToast(err.message)).manageMasterUnit(AUTH_TOKEN, 'create', {
        namaUnit: document.getElementById('muNama').value,
        bidang: document.getElementById('muBidang').value,
        seksi: document.getElementById('muSeksi').value
      });
    }

    function deleteMasterUnitRow(id, namaUnit) {
      google.script.run.withSuccessHandler(() => {
        showToast('Unit "' + namaUnit + '" dihapus.');
        loadDashboard();
      }).withFailureHandler(err => showToast(err.message)).manageMasterUnit(AUTH_TOKEN, 'delete', { id: id });
    }

    function renderUsers() {
      renderMasterUnits();
      const users = STATE.users || [];
      const hasSuperAdmin = users.some(x => x.role === 'SUPER_ADMIN');
      const uRoleSelect = document.getElementById('uRole');
      if (uRoleSelect) {
        const superOpt = Array.from(uRoleSelect.options).find(o => o.value === 'SUPER_ADMIN');
        if (superOpt) {
          superOpt.disabled = hasSuperAdmin;
          superOpt.textContent = hasSuperAdmin
            ? 'Super Administrator (SUPER_ADMIN) — Sudah Terisi (Maks. 1)'
            : 'Super Administrator (SUPER_ADMIN)';
        }
        if (hasSuperAdmin && uRoleSelect.value === 'SUPER_ADMIN') {
          uRoleSelect.value = 'UNIT';
        }
      }
      const tbody = document.getElementById('userTableBody');
      if (!users.length) {
        tbody.innerHTML = '';
        return;
      }
      tbody.innerHTML = users.map(u => {
        const key = u.id + '::' + u.username;
        const shown = !!REVEALED_IDS[key];
        const isSelf = CURRENT_USER && u.username.toLowerCase() === String(CURRENT_USER.username || '').toLowerCase();
        return '<tr class="hover:bg-[#F7FAF9]">' +
          '<td class="px-5 py-3.5"><div class="font-bold text-[#1E2F2D]">' + esc(u.username) + '</div><div class="text-[#516663]">' + esc(u.namaLengkap) + ' · ' + esc(u.jabatan) + '</div></td>' +
          '<td class="px-4 py-3.5"><span class="font-semibold text-[#3D5552]">' + esc(u.role) + '</span><div class="text-[11px] text-[#7B8E8B]">' + esc(u.unitScope) + ' · ' + esc(u.bidangScope) + '</div></td>' +
          '<td class="px-4 py-3.5 mono">' + (shown ? esc(u.password) : '••••••••') +
            ' <button onclick="toggleReveal(\\'' + esc(key) + '\\')" class="ml-2 text-[11px] font-sans font-semibold text-[#B5871B] underline">' + (shown ? 'Sembunyikan' : 'Lihat Password') + '</button></td>' +
          '<td class="px-4 py-3.5 font-semibold ' + (u.statusAktif ? 'text-[#3D5552]' : 'text-[#C83E3B]') + '">' + (u.statusAktif ? 'AKTIF' : 'NONAKTIF') + '</td>' +
          '<td class="px-5 py-3.5 text-right space-x-1.5">' +
            '<button onclick="openEditUser(\\'' + esc(u.id) + '\\',\\'' + esc(u.username) + '\\')" class="px-2.5 py-1 bg-[#3D5552] text-white rounded-lg font-semibold">Edit Akun</button>' +
            '<button onclick="openResetPwd(\\'' + esc(u.id) + '\\',\\'' + esc(u.username) + '\\')" class="px-2.5 py-1 bg-[#CA9A24] text-white rounded-lg font-semibold">Reset Password</button>' +
            '<button onclick="toggleUserActive(\\'' + esc(u.id) + '\\',\\'' + esc(u.username) + '\\')" class="px-2.5 py-1 border border-[#DCE6E4] rounded-lg">' + (u.statusAktif ? 'Nonaktifkan' : 'Aktifkan') + '</button>' +
            (isSelf ? '' : '<button onclick="deleteUserAccount(\\'' + esc(u.id) + '\\',\\'' + esc(u.username) + '\\')" class="px-2.5 py-1 border border-[#C83E3B]/30 text-[#C83E3B] rounded-lg font-semibold">Hapus</button>') +
          '</td></tr>';
      }).join('');
    }

    function toggleReveal(key) {
      REVEALED_IDS[key] = !REVEALED_IDS[key];
      renderUsers();
    }

    function openEditUser(id, username) {
      const users = STATE.users || [];
      const u = users.find(x => x.id === id && x.username === username) || users.find(x => x.id === id);
      if (!u) return;
      document.getElementById('euId').value = u.id;
      document.getElementById('euOrigUsername').value = u.username;
      document.getElementById('euUsername').value = u.username;
      document.getElementById('euPassword').value = u.password;
      document.getElementById('euNama').value = u.namaLengkap;
      document.getElementById('euJabatan').value = u.jabatan;
      document.getElementById('euRole').value = u.role;
      const superOpt = document.getElementById('euRoleSuperOpt');
      if (superOpt) {
        const takenByOther = users.some(x => x.role === 'SUPER_ADMIN' && x.username.toLowerCase() !== u.username.toLowerCase());
        superOpt.disabled = takenByOther;
        superOpt.textContent = takenByOther
          ? 'Super Administrator (SUPER_ADMIN) — Sudah Terisi (Maks. 1)'
          : 'Super Administrator (SUPER_ADMIN)';
      }
      document.getElementById('euUnit').value = u.unitScope;
      document.getElementById('euBidang').value = u.bidangScope || 'Semua Bidang';
      document.getElementById('euStatus').value = u.statusAktif ? 'AKTIF' : 'NONAKTIF';
      document.getElementById('editUserModal').classList.remove('hidden');
    }

    function handleConfirmEditUser(e) {
      e.preventDefault();
      google.script.run.withSuccessHandler(() => {
        document.getElementById('editUserModal').classList.add('hidden');
        showToast('Perubahan akun & hak akses berhasil disimpan.');
        loadDashboard();
      }).withFailureHandler(err => showToast(err.message)).manageUserAccount(AUTH_TOKEN, 'update_full', {
        id: document.getElementById('euId').value,
        originalUsername: document.getElementById('euOrigUsername').value,
        username: document.getElementById('euUsername').value,
        password: document.getElementById('euPassword').value,
        namaLengkap: document.getElementById('euNama').value,
        jabatan: document.getElementById('euJabatan').value,
        role: document.getElementById('euRole').value,
        unitScope: document.getElementById('euUnit').value,
        bidangScope: document.getElementById('euBidang').value,
        statusAktif: document.getElementById('euStatus').value === 'AKTIF'
      });
    }

    function deleteUserAccount(id, username) {
      google.script.run.withSuccessHandler(() => {
        showToast('Akun "' + username + '" telah dihapus.');
        loadDashboard();
      }).withFailureHandler(err => showToast(err.message)).manageUserAccount(AUTH_TOKEN, 'delete', { id: id, originalUsername: username });
    }

    function handleCreateUser(e) {
      e.preventDefault();
      google.script.run.withSuccessHandler(() => {
        document.getElementById('uUsername').value = '';
        document.getElementById('uPassword').value = '';
        document.getElementById('uNama').value = '';
        document.getElementById('uJabatan').value = '';
        showToast('Akun baru berhasil ditambahkan ke Users_HakAkses.');
        loadDashboard();
      }).withFailureHandler(err => showToast(err.message)).manageUserAccount(AUTH_TOKEN, 'create', {
        username: document.getElementById('uUsername').value,
        password: document.getElementById('uPassword').value,
        namaLengkap: document.getElementById('uNama').value,
        jabatan: document.getElementById('uJabatan').value,
        role: document.getElementById('uRole').value,
        unitScope: document.getElementById('uUnit').value,
        bidangScope: document.getElementById('uBidang').value
      });
    }

    function openResetPwd(id, username) {
      document.getElementById('rpUserId').value = id;
      document.getElementById('rpUserId').setAttribute('data-username', username || '');
      document.getElementById('rpInfo').textContent = 'Tetapkan password baru untuk akun "' + username + '".';
      document.getElementById('rpNewPwd').value = '';
      document.getElementById('resetPwdModal').classList.remove('hidden');
    }

    function handleConfirmResetPwd(e) {
      e.preventDefault();
      google.script.run.withSuccessHandler(() => {
        document.getElementById('resetPwdModal').classList.add('hidden');
        showToast('Password akun berhasil direset.');
        loadDashboard();
      }).withFailureHandler(err => showToast(err.message)).manageUserAccount(AUTH_TOKEN, 'reset_password', {
        id: document.getElementById('rpUserId').value,
        originalUsername: document.getElementById('rpUserId').getAttribute('data-username') || '',
        newPassword: document.getElementById('rpNewPwd').value
      });
    }

    function toggleUserActive(id, username) {
      google.script.run.withSuccessHandler(() => {
        showToast('Status aktif akun diperbarui.');
        loadDashboard();
      }).withFailureHandler(err => showToast(err.message)).manageUserAccount(AUTH_TOKEN, 'toggle_active', { id: id, originalUsername: username });
    }

    function renderBackups() {
      const el = document.getElementById('backupList');
      if (!STATE.backups.length) {
        el.innerHTML = '<div class="p-8 text-center text-[#7B8E8B]">Belum ada riwayat backup Google Drive. Klik tombol Jalankan Backup Drive Sekarang.</div>';
        return;
      }
      el.innerHTML = STATE.backups.map(b =>
        '<div class="px-6 py-3.5 flex flex-wrap items-center justify-between gap-2">' +
          '<div><strong class="mono text-[#3D5552]">' + esc(b.ID_Backup) + '</strong> · ' + esc(b.Timestamp) + ' · ' + esc(b.Pemicu) +
          '<div class="text-[#7B8E8B] mt-0.5">' + esc(b.Jumlah_Pengajuan) + ' pengajuan · Checksum: ' + esc(b.Checksum) + '</div></div>' +
          (b.URL_Drive ? '<a href="' + esc(b.URL_Drive) + '" target="_blank" rel="noopener" class="px-3 py-1.5 bg-[#EDF2F1] text-[#3D5552] font-semibold rounded-lg">Buka Drive</a>' : '') +
        '</div>'
      ).join('');
    }

    function triggerManualBackup() {
      showToast('Menjalankan backup ke Google Drive...');
      google.script.run.withSuccessHandler(res => {
        showToast('Backup Drive berhasil! Checksum: ' + res.checksum);
        loadDashboard();
      }).withFailureHandler(err => showToast(err.message)).runManualBackup(AUTH_TOKEN);
    }

    function triggerRepairDatabaseSheet() {
      const btn = document.getElementById('repairSheetBtn');
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Merapikan database sheet...';
      }
      google.script.run.withSuccessHandler(res => {
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'Rapikan Header & Sinkronkan Sheet';
        }
        showToast(
          'Sheet ' + res.sheetName + ' dirapikan: ' +
          res.restoredHeaders + ' header dipulihkan, ' +
          res.migratedBidangCount + ' Bidang diselaraskan, ' +
          res.filledArahCount + ' Arah Direktur diisi.'
        );
        loadDashboard();
      }).withFailureHandler(err => {
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'Rapikan Header & Sinkronkan Sheet';
        }
        showToast(err.message);
      }).repairDatabaseSheet(AUTH_TOKEN);
    }

    function exportLocalCSV() {
      const headers = ['ID_Tiket','Tanggal','Instalasi','Pelapor','Jabatan','Bidang','Kategori','Prioritas','Target_Anggaran','Status_Tahap','Kendala','Kebutuhan','Masukan_Kasi','Masukan_Kabid','Catatan_Sekretaris','Disposisi_Direktur'];
      const rows = STATE.requests.map(r => [r.id,r.tanggal,r.instalasi,r.pelapor,r.jabatan,r.bidang,r.kategori,r.prioritas,r.targetAnggaran,r.stage,r.kendala,r.kebutuhan,r.masukanKasi,r.masukanKabid,r.catatanSekretaris,r.disposisiDirektur].map(v => '"' + String(v || '').replace(/"/g, '""') + '"').join(','));
      const blob = new Blob(['\\uFEFF' + headers.join(',') + '\\n' + rows.join('\\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'SIM-SETDIR_RSUD_Rekap.csv';
      a.click();
    }

    function exportLocalJSON() {
      const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), requests: STATE.requests, archives: STATE.archives }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'SIM-SETDIR_RSUD_Snapshot.json';
      a.click();
    }

    window.onload = initAuth;
  </script>
</body>
</html>
`,
  },
  {
    id: 'panduan-deploy',
    filename: 'Panduan_Deploy.md',
    language: 'markdown',
    title: 'Panduan Pembaruan Deploy Google Apps Script (Penting: Buat New Version)',
    purpose:
      'Langkah memperbarui Code.gs, TriggerBackup.gs, dan Index.html pada Google Apps Script serta cara memilih "New version" pada Manage Deployments agar tampilan baru langsung aktif.',
    code: `# Panduan Deploy & Update Versi SIM-SETDIR RSUD (Google Apps Script)

## PENTING: Mengapa Tampilan Web App Google Apps Script Belum Berubah Setelah Paste Kode?
Pada Google Apps Script, menempelkan kode baru dan menekan **Save (Ctrl+S)** belum memperbarui URL Web App \`/exec\` sampai Anda menerbitkan **New Version (Versi Baru)**. Ikuti langkah cepat di bawah ini:

---

## 1. Salin 3 Berkas Kode Terbaru dari Panel Ini
1. Buka **Google Sheets → Extensions → Apps Script**.
2. Ganti seluruh isi berkas **\`Code.gs\`** dengan kode \`Code.gs\` terbaru dari tab di atas.
3. Ganti seluruh isi berkas **\`TriggerBackup.gs\`** dengan kode \`TriggerBackup.gs\` terbaru.
4. Ganti seluruh isi berkas **\`Index.html\`** dengan kode \`Index.html\` terbaru.
5. Tekan **Ctrl + S** (Simpan semua berkas).

## 2. Jalankan \`setupDatabaseSheets\` Sekali (Otomatis Merapikan Sheet Eksisting)
1. Pada bilah atas editor Apps Script, pilih fungsi **\`setupDatabaseSheets\`** lalu klik **Run**.
2. Fungsi ini aman dijalankan pada sheet yang sudah berisi data dan akan otomatis:
   - Memulihkan seluruh **21 judul kolom \`A1–U1\`** (termasuk \`Arah_Direktur\`), membekukan baris 1, mengatur lebar kolom proporsional, dan mengaktifkan mode **Clip** agar teks tidak meluber menimpa kolom sebelahnya.
   - Menyelaraskan kolom **\`Bidang_Pembina\`** pada seluruh baris eksisting ke struktur **3 Bidang/Bagian baru** tanpa menghapus data.
   - Membuat 7 tab database (termasuk tab **\`Users_HakAkses\`** yang diproteksi khusus pemilik Spreadsheet) dan mengisi 26 data awal RSUD jika sheet masih kosong.

## 3. Terbitkan Versi Baru (*New Version*) Web App
1. Klik tombol **Deploy** (di kanan atas) → pilih **Manage deployments (Kelola deployment)**.
2. Klik ikon **Pensil (Edit)** di pojok kanan atas deployment aktif Anda.
3. Pada dropdown **Version (Versi)**, pilih **New version (Versi baru)**.
4. Klik tombol **Deploy**.
5. Anda juga dapat menekan tombol **Rapikan Header & Sinkronkan Sheet** kapan saja dari menu **Backup & Ekspor** (khusus akun Super Admin / Sekretaris Direktur).
`,
  },
];
