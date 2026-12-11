import { UnitRequest } from '../types';

export interface BlueprintSheetSchema {
  sheetName: string;
  purpose: string;
  primaryKey: string;
  columns: string[];
  retentionPolicy: string;
}

export const DATABASE_SCHEMAS: BlueprintSheetSchema[] = [
  {
    sheetName: 'Form Responses 1 (Pengajuan_Unit)',
    purpose: 'Menampung seluruh laporan kendala dan kebutuhan unit dari Google Form + kolom tata kelola eksekutif L–T.',
    primaryKey: 'ID_Tiket (RSUD-26-XXX)',
    columns: [
      'Timestamp', 'Nama', 'Tanggal', 'Jabatan', 'Asal Instalasi',
      'Kendala', 'Kebutuhan', 'Nama Kasi', 'Masukan Kasi', 'Nama Kabid',
      'Masukan Kabid', 'ID_Tiket', 'Bidang_Pembina', 'Kategori_Kendala',
      'Prioritas', 'Target_Anggaran', 'Status_Tahap', 'Catatan_Sekretaris',
      'Keputusan_Direktur', 'Disposisi_Direktur',
    ],
    retentionPolicy: 'Aktif tahun berjalan · Arsip tahunan di Google Drive',
  },
  {
    sheetName: 'Master_Unit_Pejabat',
    purpose: 'Pemetaan instalasi/ruangan ke Bidang Pembina, nama & email Kasi/Kasubbag, serta Kabid/Kabag untuk routing notifikasi otomatis.',
    primaryKey: 'Kode_Unit',
    columns: ['Kode_Unit', 'Nama_Instalasi_Standar', 'Bidang_Pembina', 'Nama_Kasi', 'Email_Kasi', 'Nama_Kabid', 'Email_Kabid'],
    retentionPolicy: 'Diperbarui saat rotasi jabatan / SOTK baru',
  },
  {
    sheetName: 'Log_Validasi (Audit Trail)',
    purpose: 'Jejak audit tak terubah (*append-only*) setiap perubahan status, catatan Kasi/Kabid, verifikasi Sekretaris, dan disposisi Direktur.',
    primaryKey: 'ID_Audit',
    columns: ['ID_Audit', 'Timestamp', 'ID_Tiket', 'Aktor', 'Peran', 'Aksi', 'Ringkasan_Catatan'],
    retentionPolicy: 'Minimum 5 tahun (kebutuhan akreditasi & inspektorat)',
  },
  {
    sheetName: 'Arsip_Dokumen',
    purpose: 'Registri digital Nota Dinas, SOP, Kepdir/Perdir, RBA, dan Berita Acara yang tertaut langsung ke berkas di Google Drive.',
    primaryKey: 'ID_Arsip',
    columns: ['ID_Arsip', 'Nomor_Dokumen', 'Judul', 'Kategori', 'Unit_Terkait', 'Tingkat_Akses', 'Tanggal_Terbit', 'Penanggung_Jawab', 'ID_Tiket_Terkait', 'Link_Drive', 'Status_Dokumen'],
    retentionPolicy: 'Permanen pada folder terkunci Google Drive RSUD',
  },
  {
    sheetName: 'Log_Notifikasi',
    purpose: 'Pencatatan pengiriman notifikasi email/WhatsApp otomatis pada setiap pengajuan baru, eskalasi kebijakan, dan peringatan SLA.',
    primaryKey: 'ID_Notif',
    columns: ['ID_Notif', 'Timestamp', 'ID_Tiket', 'Peristiwa', 'Pesan', 'Target_Peran', 'Prioritas', 'Status_Kirim'],
    retentionPolicy: 'Rotasi per 12 bulan',
  },
  {
    sheetName: 'Log_Backup',
    purpose: 'Riwayat eksekusi backup otomatis terjadwal (snapshot JSON + salinan Spreadsheet) lengkap dengan checksum integritas SHA-256.',
    primaryKey: 'ID_Backup',
    columns: ['ID_Backup', 'Timestamp', 'Pemicu', 'Jumlah_Pengajuan', 'Jumlah_Arsip', 'Checksum', 'File_ID_Drive', 'URL_Drive'],
    retentionPolicy: 'Simpan 30 snapshot harian terakhir + 12 snapshot bulanan',
  },
  {
    sheetName: 'Users_HakAkses (Terproteksi Sekretaris)',
    purpose: 'Menyimpan akun login Username & Password (tanpa hash agar Sekretaris mudah membantu unit yang lupa password), peran RBAC, ruang lingkup unit/bidang, dan status aktif.',
    primaryKey: 'ID_User (USR-XXX)',
    columns: ['ID_User', 'Username', 'Password', 'Nama_Lengkap', 'Jabatan', 'Role', 'Unit_Scope', 'Bidang_Scope', 'Status_Aktif', 'Dibuat_Pada'],
    retentionPolicy: 'Diproteksi khusus pemilik Spreadsheet (Sekretaris Direktur)',
  },
];

export const RBAC_MATRIX = [
  {
    role: 'Kepala Unit / Instalasi',
    pengajuan: 'Buat & Lihat Unit Sendiri',
    analisisKasi: 'Lihat',
    validasiKabid: 'Lihat',
    disposisiDirektur: 'Lihat Hasil Disposisi',
    arsip: 'Akses Umum RS',
    backup: 'Tidak Ada Akses',
  },
  {
    role: 'Kepala Seksi / Kasubbag',
    pengajuan: 'Lihat Unit Binaan',
    analisisKasi: 'Input & Edit Analisis',
    validasiKabid: 'Lihat',
    disposisiDirektur: 'Lihat',
    arsip: 'Akses Internal Bidang',
    backup: 'Tidak Ada Akses',
  },
  {
    role: 'Kepala Bagian / Bidang',
    pengajuan: 'Lihat Seluruh Bidang',
    analisisKasi: 'Tinjau & Komentari',
    validasiKabid: 'Validasi & Tentukan RBA',
    disposisiDirektur: 'Lihat & Tindak Lanjut',
    arsip: 'Unggah & Akses Internal Bidang',
    backup: 'Ekspor CSV Bidang',
  },
  {
    role: 'Sekretaris Direktur',
    pengajuan: 'Akses Penuh & Normalisasi',
    analisisKasi: 'Pantau SLA & Pengingat',
    validasiKabid: 'Verifikasi Kelengkapan',
    disposisiDirektur: 'Eskalasi & Rekap Agenda',
    arsip: 'Kelola Penuh & Klasifikasi',
    backup: 'Kelola Jadwal, Restore & Ekspor',
  },
  {
    role: 'Direktur RSUD',
    pengajuan: 'Ringkasan Eksekutif & Detail',
    analisisKasi: 'Lihat',
    validasiKabid: 'Lihat',
    disposisiDirektur: 'Tetapkan Keputusan & Disposisi',
    arsip: 'Akses Penuh (Termasuk Terbatas)',
    backup: 'Lihat Audit & Unduh Laporan',
  },
  {
    role: 'Super Administrator (chandra)',
    pengajuan: 'Akses Penuh Seluruh Unit & Input',
    analisisKasi: 'Isi / Override Lintas Bidang',
    validasiKabid: 'Isi / Override & RBA 2027',
    disposisiDirektur: 'Isi / Override & Eskalasi',
    arsip: 'Kelola Penuh Seluruh Klasifikasi',
    backup: 'Kelola Akun (CRUD Penuh) & Backup Drive',
  },
];

export const IMPLEMENTATION_ROADMAP = [
  {
    phase: 'Fase 1 · Minggu 1',
    title: 'Standardisasi Data & Inisialisasi Google Sheets',
    deliverables: [
      'Pembersihan 25 entri awal (penyeragaman penulisan nama instalasi seperti Rawat Inap Soekarni, Instalasi Gizi, Farmasi, IGD).',
      'Eksekusi setupDatabaseSheets() untuk membentuk 7 tab database (termasuk Users_HakAkses terproteksi) dan menambahkan kolom manajemen L–T tanpa mengganggu Google Form berjalan.',
      'Pengisian Master_Unit_Pejabat beserta alamat email resmi Kasi/Kasubbag dan Kabid/Kabag.',
    ],
  },
  {
    phase: 'Fase 2 · Minggu 2',
    title: 'Aktivasi Web App Apps Script & Validasi Berjenjang',
    deliverables: [
      'Deploy Code.gs dan Index.html sebagai Web App internal RSUD.',
      'Uji coba alur penuh dari pengajuan unit (misal IPSRS/Ventilator ICU) → Analisis Kasi → Validasi Kabid → Verifikasi Sekretaris → Disposisi Direktur.',
      'Integrasi tautan Arsip Dokumen Digital ke folder Google Drive terkunci (Nota Dinas, SOP, Kepdir/Perdir).',
    ],
  },
  {
    phase: 'Fase 3 · Minggu 3',
    title: 'Otomatisasi Notifikasi SLA & Auto-Backup Google Drive',
    deliverables: [
      'Aktivasi 3 trigger: onFormSubmitNotify (real-time), checkOverdueSLA (08:00 WIB), dan runScheduledDriveBackup (23:00 WIB).',
      'Pengujian pemulihan data (restore drill) dari berkas snapshot JSON & salinan Spreadsheet di Drive.',
      'Opsional: penghubungan webhook WhatsApp internal RS untuk eskalasi tiket prioritas Kritis.',
    ],
  },
  {
    phase: 'Fase 4 · Minggu 4',
    title: 'Sosialisasi Lintas Instalasi & Evaluasi Rapat Pimpinan',
    deliverables: [
      'Bimbingan teknis singkat (30 menit) bagi Kepala Instalasi, Kasi/Kasubbag, dan Kabid/Kabag.',
      'Penggunaan Dashboard Analitik Kebijakan pada rapat pimpinan bulanan untuk percepatan RBA 2027 dan penyelesaian gangguan SIM RS NUHA.',
    ],
  },
];

export function generateBlueprintMarkdown(requests: UnitRequest[]): string {
  const total = requests.length;
  const nuhaCount = requests.filter((r) =>
    `${r.kendala} ${r.kebutuhan}`.toLowerCase().includes('nuha')
  ).length;
  const rba2027Count = requests.filter((r) => r.targetAnggaran === 'RBA 2027').length;
  const directorPolicyCount = requests.filter((r) => r.butuhKebijakanDirektur).length;
  const unvalidatedCount = requests.filter((r) => !r.masukanKasi || !r.masukanKabid).length;

  return `# DOKUMEN PERANCANGAN SISTEM (SYSTEM DESIGN DOCUMENT)
## SIM-SETDIR RSUD — Sistem Informasi Koordinasi & Dashboard Eksekutif Sekretaris Direktur Rumah Sakit

Tanggal Penyusunan: 02 Desember 2026
Penyusun: Sekretariat Direktur Rumah Sakit
Platform Target: Google Apps Script (Web App HtmlService + Google Sheets + Google Drive + Time/Event Triggers)

---

## 1. Latar Belakang & Analisis Kondisi Eksisting (Berbasis Data Riil)
Berdasarkan pengolahan **${total} laporan kebutuhan dan kendala unit** tertanggal 30/11/2026 dari 20+ instalasi rumah sakit, ditemukan empat tantangan tata kelola utama:
1. **Kendala Sistemik Lintas Unit**: Gangguan server SIM RS NUHA dilaporkan secara berulang oleh **${nuhaCount} instalasi berbeda** (Laboratorium, Radiologi, Rekam Medis & Pendaftaran, Casemix, SIM RS, dan Rawat Jalan).
2. **Ketergantungan Perencanaan Anggaran RBA 2027**: Sebanyak **${rba2027Count} pengajuan** membutuhkan penjadwalan dan pengawalan ketat pada RBA Tahun Anggaran 2027 (terutama pemenuhan Alkes kritis seperti Patient Monitor, Syringe Pump, Infus Pump, Inkubator, LIS, dan PACS).
3. **Eskalasi Kebijakan Strategis Direktur**: Sebanyak **${directorPolicyCount} pengajuan** memerlukan keputusan/regulasi langsung Direktur (Kepdir/Perdir pemusnahan limbah farmasi & minyak gizi, kebijakan jadwal/fee DPJP onsite PONEK VK, kebijakan tarif obat jajaran direksi, dan penegakan SOP Depo IGD).
4. **Celah Kelengkapan Validasi Berjenjang**: Masih terdapat **${unvalidatedCount} pengajuan** yang belum memiliki masukan lengkap Kasi/Kasubbag atau validasi Kabid/Kabag (contoh: laporan IPSRS terkait ventilator ICU dan UPS per lantai), serta variasi penulisan nama instalasi yang menyulitkan rekapitulasi manual.

---

## 2. Arsitektur Sistem & Alur Validasi Berjenjang (5 Tingkat)

\`\`\`
[1. Kepala Unit / Instalasi]
      │  (Google Form / Formulir Dashboard)
      ▼
[2. Kepala Seksi / Kasubbag] ──▶ Analisis Teknis & Rekomendasi Nota Dinas
      │  (Notifikasi Otomatis ke Kabid)
      ▼
[3. Kepala Bagian / Bidang]  ──▶ Validasi Anggaran (2026 / RBA 2027) & Lintas Unit
      │  (Notifikasi Otomatis ke Sekretariat)
      ▼
[4. Sekretaris Direktur]     ──▶ Verifikasi Berkas, Tautan Arsip Digital & Prioritas
      │  (Eskalasi Agenda Pimpinan)
      ▼
[5. Direktur RSUD]           ──▶ Disposisi Resmi, Penetapan SK/SOP & Monitoring Realisasi
\`\`\`

---

## 3. Perancangan Basis Data (Skema 7 Tab Google Sheets)
${DATABASE_SCHEMAS.map(
  (s, i) => `### 3.${i + 1}. ${s.sheetName}
- **Fungsi**: ${s.purpose}
- **Kunci Utama**: ${s.primaryKey}
- **Kolom**: ${s.columns.join(', ')}
- **Kebijakan Retensi**: ${s.retentionPolicy}
`
).join('\n')}

---

## 4. Matriks Hak Akses (RBAC) & Keamanan Data
| Peran | Pengajuan Unit | Analisis Kasi | Validasi Kabid | Disposisi Direktur | Arsip Digital | Backup |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
${RBAC_MATRIX.map(
  (r) =>
    `| ${r.role} | ${r.pengajuan} | ${r.analisisKasi} | ${r.validasiKabid} | ${r.disposisiDirektur} | ${r.arsip} | ${r.backup} |`
).join('\n')}

---

## 5. Spesifikasi Notifikasi Otomatis & Backup Google Drive
- **Trigger Real-Time (\`onFormSubmitNotify\`)**: Memberikan ID tiket otomatis (\`RSUD-26-XXX\`), mengklasifikasikan kategori kendala, dan mengirim notifikasi ke Kasi terkait serta Sekretaris Direktur.
- **Trigger Pengingat SLA (\`checkOverdueSLA\`)**: Berjalan otomatis setiap pukul 08:00 WIB untuk melaporkan tiket yang belum mendapatkan masukan Kasi atau validasi Kabid.
- **Trigger Backup Otomatis (\`runScheduledDriveBackup\`)**: Berjalan setiap malam pukul 23:00 WIB untuk menyimpan snapshot JSON ber-checksum SHA-256 dan salinan utuh Spreadsheet ke folder terkunci \`SIM-SETDIR_Auto_Backup\`.

---

## 6. Rencana Implementasi Bertahap
${IMPLEMENTATION_ROADMAP.map(
  (p) => `### ${p.phase} — ${p.title}
${p.deliverables.map((d) => `- ${d}`).join('\n')}
`
).join('\n')}
`;
}
