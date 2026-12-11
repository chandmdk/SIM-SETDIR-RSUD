import {
  AuditEntry,
  BudgetTarget,
  DEFAULT_MASTER_UNITS,
  IssueCategory,
  MasterUnit,
  PriorityLevel,
  resolveUnitMapping,
  UnitRequest,
  ValidationStage,
} from '../types';

/**
 * RFC-4180 compliant CSV parser supporting multi-line quoted fields and escaped quotes.
 */
export function parseCSV(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function normalizeInstalasi(raw: string, jabatan: string): string {
  const s = `${raw} ${jabatan}`.toLowerCase();
  if (s.includes('pemulasaraan') || s.includes('jenazah')) return 'Instalasi Pemulasaraan Jenazah';
  if (s.includes('soekarno')) return 'Rawat Inap Zona Soekarno';
  if (s.includes('laboratorium')) return 'Instalasi Laboratorium';
  if (s.includes('nicu') || s.includes('perinatologi')) return 'NICU & Perinatologi';
  if (s.includes('hatta')) return 'Rawat Inap Moh. Hatta';
  if (s.includes('ibs') || (s.includes('bedah') && !s.includes('koor cssd'))) return 'Instalasi Bedah Sentral (IBS)';
  if (s.includes('gizi')) return 'Instalasi Gizi';
  if (s.includes('ponek') || s.includes('vk')) return 'PONEK & VK';
  if (s.includes('syahrir') || s.includes('picu')) return 'Rawat Inap Sutan Syahrir & PICU';
  if (s.includes('humas') || s.includes('pkrs')) return 'Instalasi Humas & PKRS';
  if (s.includes('cssd') || s.includes('loundry') || s.includes('laundry')) return 'Instalasi CSSD & Laundry';
  if (s.includes('radiologi')) return 'Instalasi Radiologi';
  if (s.includes('soekarni') || s.includes('soekarani')) return 'Rawat Inap Soekarni';
  if (s.includes('farmasi')) return 'Instalasi Farmasi';
  if (s.includes('kasir') || s.includes('keuangan')) return 'Kasir & Keuangan';
  if (s.includes('rekam medis') || s.includes('pendaftaran')) return 'Rekam Medis & Pendaftaran';
  if (s.includes('casemix')) return 'Instalasi Casemix';
  if (s.includes('sim rs')) return 'Instalasi SIM RS';
  if (s.includes('gawat darurat') || s.includes('igd')) return 'Instalasi Gawat Darurat (IGD)';
  if (s.includes('fatmawati')) return 'Rawat Inap Fatmawati';
  if (s.includes('rawat jalan')) return 'Instalasi Rawat Jalan';
  if (s.includes('sanitasi') || s.includes('kesling')) return 'Instalasi Sanitasi & Kesling';
  if (s.includes('ipsr')) return 'Instalasi Pemeliharaan Sarana (IPSRS)';
  return raw.trim() || 'Unit Lainnya';
}

function classifyCategory(kendala: string, kebutuhan: string, instalasi: string): IssueCategory {
  const text = `${kendala} ${kebutuhan} ${instalasi}`.toLowerCase();
  if (
    text.includes('nuha') ||
    text.includes('server') ||
    text.includes('pacs') ||
    text.includes('lis') ||
    text.includes('satu sehat') ||
    text.includes('laptop') ||
    text.includes('pc') ||
    text.includes('printer')
  ) {
    if (instalasi.includes('SIM RS') || instalasi.includes('Casemix') || instalasi.includes('Rekam Medis') || instalasi.includes('Rawat Jalan') || instalasi.includes('Radiologi') || instalasi.includes('Humas')) {
      return 'SIM RS & IT';
    }
  }
  if (
    text.includes('dpjp') ||
    text.includes('kebijakan') ||
    text.includes('peraturan') ||
    text.includes('sop') ||
    text.includes('lemari depo') ||
    text.includes('dikunci') ||
    text.includes('stok opname')
  ) {
    if (instalasi.includes('IGD') || instalasi.includes('PONEK') || instalasi.includes('Kasir')) {
      return 'SOP & Kebijakan';
    }
  }
  if (instalasi.includes('Farmasi')) return 'Farmasi & Logistik';
  if (
    text.includes('infus pump') ||
    text.includes('syring') ||
    text.includes('monitor') ||
    text.includes('alkes') ||
    text.includes('ventilator') ||
    text.includes('dopler') ||
    text.includes('ctg') ||
    text.includes('instrumen') ||
    text.includes('koagulasi')
  ) {
    return 'Alkes & Medis';
  }
  if (text.includes('sdm') || text.includes('perawat') || text.includes('bidan') || text.includes('pramumasak')) {
    return 'SDM & Kompetensi';
  }
  return 'Sarpras & Fasilitas';
}

function detectBudgetTarget(masukanKasi: string, masukanKabid: string, kebutuhan: string): BudgetTarget {
  const text = `${masukanKasi} ${masukanKabid} ${kebutuhan}`.toLowerCase();
  if (text.includes('2027') || text.includes('tahun depan') || text.includes('rba')) {
    return 'RBA 2027';
  }
  if (
    text.includes('sudah dibelanjakan') ||
    text.includes('sudah beli') ||
    text.includes('tahun ini') ||
    text.includes('sudah teratasi')
  ) {
    return 'Anggaran 2026';
  }
  if (text.includes('kebijakan direktur') || text.includes('sop') || text.includes('koordinasi')) {
    return 'Non-Anggaran / SOP';
  }
  return 'Evaluasi Anggaran';
}

function detectDirectorPolicyNeed(
  kendala: string,
  kebutuhan: string,
  masukanKasi: string,
  masukanKabid: string
): boolean {
  const text = `${kendala} ${kebutuhan} ${masukanKasi} ${masukanKabid}`.toLowerCase();
  return (
    text.includes('kebijakan direktur') ||
    text.includes('diajukan ke direktur') ||
    text.includes('kebijakan pimpinan') ||
    text.includes('kepdir') ||
    text.includes('perdir') ||
    text.includes('jajaran direksi') ||
    text.includes('ventilator ruang icu') ||
    text.includes('response time igd')
  );
}

function detectPriority(
  butuhKebijakanDirektur: boolean,
  kendala: string,
  kebutuhan: string,
  instalasi: string
): PriorityLevel {
  const text = `${kendala} ${kebutuhan}`.toLowerCase();
  if (
    butuhKebijakanDirektur ||
    text.includes('ventilator') ||
    text.includes('response time') ||
    text.includes('internal server error') ||
    text.includes('cito') ||
    text.includes('lock pengiriman') ||
    text.includes('boc')
  ) {
    return 'Kritis';
  }
  if (
    instalasi.includes('IGD') ||
    instalasi.includes('NICU') ||
    instalasi.includes('PICU') ||
    instalasi.includes('Laboratorium') ||
    instalasi.includes('Farmasi') ||
    text.includes('nuha') ||
    text.includes('sdm')
  ) {
    return 'Tinggi';
  }
  return 'Sedang';
}

function detectInitialStage(
  masukanKasi: string,
  masukanKabid: string,
  butuhKebijakanDirektur: boolean
): ValidationStage {
  const hasKasi = masukanKasi.trim().length > 0;
  const hasKabid = masukanKabid.trim().length > 0;

  if (!hasKasi && !hasKabid) {
    return 'DIAJUKAN_UNIT';
  }
  if (hasKasi && !hasKabid) {
    return 'ANALISIS_KASI';
  }
  if (hasKabid && butuhKebijakanDirektur) {
    return 'VERIFIKASI_SEKRETARIS';
  }
  if (masukanKabid.toLowerCase().includes('sudah teratasi') && !butuhKebijakanDirektur) {
    return 'DISPOSISI_DIREKTUR';
  }
  return 'VALIDASI_KABID';
}

export function normalizeRequestsFromCSV(
  csvText: string,
  masterUnits: MasterUnit[] = DEFAULT_MASTER_UNITS
): UnitRequest[] {
  const rows = parseCSV(csvText);
  if (rows.length < 2) return [];

  const dataRows = rows.slice(1);
  return dataRows.map((cols, index) => {
    const timestamp = (cols[0] ?? '').trim();
    const pelapor = (cols[1] ?? '').trim() || 'Pelapor Unit';
    const tanggal = (cols[2] ?? '').trim() || '30/11/2026';
    const jabatan = (cols[3] ?? '').trim();
    const asalInstalasiRaw = (cols[4] ?? '').trim();
    const kendala = (cols[5] ?? '').trim();
    const kebutuhan = (cols[6] ?? '').trim();
    const namaKasi = (cols[7] ?? '').trim();
    const masukanKasi = (cols[8] ?? '').trim();
    const namaKabid = (cols[9] ?? '').trim();
    const masukanKabid = (cols[10] ?? '').trim();

    const instalasi = normalizeInstalasi(asalInstalasiRaw, jabatan);
    const { bidang, seksi } = resolveUnitMapping(instalasi, masterUnits);
    const kategori = classifyCategory(kendala, kebutuhan, instalasi);
    const targetAnggaran = detectBudgetTarget(masukanKasi, masukanKabid, kebutuhan);
    const butuhKebijakanDirektur = detectDirectorPolicyNeed(
      kendala,
      kebutuhan,
      masukanKasi,
      masukanKabid
    );
    const prioritas = detectPriority(butuhKebijakanDirektur, kendala, kebutuhan, instalasi);
    const stage = detectInitialStage(masukanKasi, masukanKabid, butuhKebijakanDirektur);

    const id = `RSUD-26-${String(index + 1).padStart(3, '0')}`;

    const auditTrail: AuditEntry[] = [
      {
        id: `${id}-a1`,
        timestamp: timestamp || `${tanggal} 09:00:00`,
        actor: pelapor,
        role: 'UNIT',
        action: 'Pengajuan Kendala & Kebutuhan Unit',
        note: `Diajukan dari ${instalasi} (${seksi} · ${bidang}).`,
      },
    ];

    if (masukanKasi) {
      auditTrail.push({
        id: `${id}-a2`,
        timestamp: `${tanggal} 13:15:00`,
        actor: namaKasi || 'Kepala Seksi / Kasubbag Terkait',
        role: 'KASI',
        action: 'Analisis Teknis Kasi/Kasubbag',
        note: masukanKasi.slice(0, 180) + (masukanKasi.length > 180 ? '…' : ''),
      });
    }

    if (masukanKabid) {
      auditTrail.push({
        id: `${id}-a3`,
        timestamp: `${tanggal} 16:00:00`,
        actor: namaKabid || 'Kepala Bidang / Bagian Terkait',
        role: 'KABID',
        action: 'Validasi Kabid/Kabag',
        note: masukanKabid.slice(0, 180) + (masukanKabid.length > 180 ? '…' : ''),
      });
    }

    if (stage === 'VERIFIKASI_SEKRETARIS') {
      auditTrail.push({
        id: `${id}-a4`,
        timestamp: '01/12/2026 08:30:00',
        actor: 'Sekretaris Direktur RSUD',
        role: 'SEKRETARIS',
        action: 'Ditandai Eskalasi Kebijakan Direktur',
        note: 'Teridentifikasi memerlukan arahan/Keputusan Direktur berdasarkan catatan validasi bidang.',
      });
    }

    return {
      id,
      rowNumber: index + 1,
      timestamp,
      tanggal,
      pelapor,
      jabatan,
      asalInstalasiRaw,
      instalasi,
      bidang,
      seksi,
      kendala: kendala || 'Tidak ada catatan kendala tertulis (lihat kolom kebutuhan).',
      kebutuhan: kebutuhan || 'Belum dirinci pada formulir awal.',
      namaKasi: namaKasi || (masukanKasi ? 'Kasi / Kasubbag Terkait' : ''),
      masukanKasi,
      namaKabid: namaKabid || (masukanKabid ? 'Kabid / Kabag Terkait' : ''),
      masukanKabid,
      catatanSekretaris:
        stage === 'VERIFIKASI_SEKRETARIS'
          ? 'Berkas telah diverifikasi Sekretariat; dijadwalkan masuk agenda rapat pimpinan untuk penetapan disposisi Direktur.'
          : '',
      disposisiDirektur: '',
      keputusanDirektur: '',
      kategori,
      targetAnggaran,
      prioritas,
      butuhKebijakanDirektur,
      stage,
      auditTrail,
    };
  });
}

function escapeCSVCell(val: string): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeRequestsToCSV(requests: UnitRequest[]): string {
  const headers = [
    'ID Tiket',
    'Timestamp',
    'Nama',
    'Tanggal',
    'Jabatan',
    'Asal Instalasi',
    'Bidang Pembina',
    'Kategori',
    'Prioritas',
    'Target Anggaran',
    'Tahap Validasi',
    'Kendala',
    'Kebutuhan',
    'Nama Kasi',
    'Masukan Kasi',
    'Nama Kabid',
    'Masukan Kabid',
    'Catatan Sekretaris',
    'Keputusan Direktur',
    'Disposisi Direktur',
  ];

  const lines = [headers.map(escapeCSVCell).join(',')];
  for (const r of requests) {
    lines.push(
      [
        r.id,
        r.timestamp,
        r.pelapor,
        r.tanggal,
        r.jabatan,
        r.instalasi,
        r.bidang,
        r.kategori,
        r.prioritas,
        r.targetAnggaran,
        r.stage,
        r.kendala,
        r.kebutuhan,
        r.namaKasi,
        r.masukanKasi,
        r.namaKabid,
        r.masukanKabid,
        r.catatanSekretaris,
        r.keputusanDirektur,
        r.disposisiDirektur,
      ]
        .map(escapeCSVCell)
        .join(',')
    );
  }
  // Prepend UTF-8 BOM for seamless Indonesian/Excel/Google Sheets opening
  return '\uFEFF' + lines.join('\r\n');
}

export function computeIntegrityChecksum(content: string): string {
  let hash = 2166136261;
  for (let i = 0; i < content.length; i++) {
    hash ^= content.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `FNV1A-${(hash >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
}
