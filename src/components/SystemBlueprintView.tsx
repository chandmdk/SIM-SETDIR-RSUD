import React, { useMemo } from 'react';
import {
  BookOpen,
  Database,
  Download,
  GitBranch,
  Printer,
  Shield,
  Workflow,
} from 'lucide-react';
import {
  DATABASE_SCHEMAS,
  IMPLEMENTATION_ROADMAP,
  RBAC_MATRIX,
  generateBlueprintMarkdown,
} from '../data/systemBlueprint';
import { UnitRequest } from '../types';

interface SystemBlueprintViewProps {
  requests: UnitRequest[];
}

export const SystemBlueprintView: React.FC<SystemBlueprintViewProps> = ({ requests }) => {
  const insights = useMemo(() => {
    const total = requests.length;
    const nuha = requests.filter((r) =>
      `${r.kendala} ${r.kebutuhan}`.toLowerCase().includes('nuha')
    ).length;
    const rba2027 = requests.filter((r) => r.targetAnggaran === 'RBA 2027').length;
    const directorPolicy = requests.filter((r) => r.butuhKebijakanDirektur).length;
    const incompleteValidation = requests.filter(
      (r) => !r.masukanKasi.trim() || !r.masukanKabid.trim()
    ).length;
    return { total, nuha, rba2027, directorPolicy, incompleteValidation };
  }, [requests]);

  const handleDownloadMarkdown = () => {
    const md = generateBlueprintMarkdown(requests);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Dokumen_Perancangan_Sistem_SIM-SETDIR_RSUD.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-bold text-[#1E2F2D]">
            Dokumen Perancangan Sistem (System Design Document)
          </h1>
          <p className="text-sm text-[#516663] mt-0.5">
            Rancangan arsitektur sistematis berbasis Google Apps Script, Google Sheets, dan Google Drive untuk koordinasi Sekretaris Direktur RSUD.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1E2F2D] border border-[#DCE6E4] bg-white rounded-xl hover:bg-[#F7FAF9] cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 text-[#3D5552]" />
            <span>Cetak / PDF</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#3D5552] rounded-xl hover:bg-[#2E423F] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#F4C74E]" />
            <span>Unduh Dokumen (.md)</span>
          </button>
        </div>
      </div>

      {/* Document Cover & Diagnosis */}
      <section className="bg-white rounded-[22px] p-6 space-y-5">
        <div className="border-b border-[#E6EEEC] pb-4">
          <div className="text-xs font-mono font-semibold text-[#B5871B]">
            DOKUMEN PERANCANGAN SISTEM · SIM-SETDIR RSUD
          </div>
          <h2 className="text-lg font-bold text-[#1E2F2D] mt-1">
            Sistem Informasi Koordinasi Kebutuhan Unit &amp; Dashboard Eksekutif Sekretaris Direktur
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#7B8E8B]">
            <span>Penyusun: Sekretariat Direktur Rumah Sakit</span>
            <span aria-hidden="true">·</span>
            <span>Arsitektur: Google Apps Script + Sheets + Drive</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Basis Data Riil: {insights.total} Pengajuan Unit
            </span>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#CA9A24]" />
            <h3 className="text-base font-bold text-[#1E2F2D]">
              01. Latar Belakang &amp; Diagnosis Data Operasional RSUD
            </h3>
          </div>
          <p className="text-sm text-[#394E4B] leading-relaxed">
            Berdasarkan analisis mendalam terhadap{' '}
            <strong className="font-semibold text-[#1E2F2D] tabular-nums">
              {insights.total} pengajuan kendala dan kebutuhan unit
            </strong>{' '}
            pada berkas <em>Permintaan Kerja (Form Responses 1)</em>, alur pelaporan konvensional
            berbasis formulir lepas masih menimbulkan celah pemantauan SLA, ketidakkonsistenan
            penamaan unit, serta lambatnya visibilitas isu lintas bidang di meja Direktur.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[#E6EEEC] rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-[#E6EEEC] bg-[#F7FAF9]">
            <div className="p-4">
              <div className="text-xs text-[#7B8E8B]">Gangguan SIM RS NUHA</div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#3D5552] mt-0.5">
                {insights.nuha} instalasi
              </div>
              <div className="text-[11px] text-[#7B8E8B] mt-0.5">
                Lab, Radiologi, RM, Casemix, RJ, SIM RS
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-[#7B8E8B]">Usulan RBA TA 2027</div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#B5871B] mt-0.5">
                {insights.rba2027} tiket
              </div>
              <div className="text-[11px] text-[#7B8E8B] mt-0.5">
                Alkes monitor, pump, inkubator, LIS, PACS
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-[#7B8E8B]">Kebijakan / Kepdir Direktur</div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#C83E3B] mt-0.5">
                {insights.directorPolicy} agenda
              </div>
              <div className="text-[11px] text-[#7B8E8B] mt-0.5">
                DPJP PONEK, limbah farmasi, Depo IGD, kasir
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-[#7B8E8B]">Validasi Belum Lengkap</div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#1E2F2D] mt-0.5">
                {insights.incompleteValidation} tiket
              </div>
              <div className="text-[11px] text-[#7B8E8B] mt-0.5">
                Contoh: IPSRS ventilator ICU &amp; UPS lantai
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 02. Arsitektur 5 Tingkat */}
      <section className="bg-white rounded-[22px] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Workflow className="w-4 h-4 text-[#CA9A24]" />
          <h3 className="text-base font-bold text-[#1E2F2D]">
            02. Arsitektur Alur Validasi Berjenjang (5 Tingkat Tata Kelola)
          </h3>
        </div>
        <p className="text-sm text-[#516663] leading-relaxed">
          Setiap kebutuhan unit melalui tahapan analisis dan validasi terkunci sebelum masuk tahap implementasi atau keputusan anggaran Direktur. Setiap transisi memicu notifikasi otomatis dan mencatat log audit yang tidak dapat dimodifikasi.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-5 border border-[#E6EEEC] rounded-2xl divide-y md:divide-y-0 md:divide-x divide-[#E6EEEC]">
          {[
            {
              step: 'Tahap 01',
              actor: 'Kepala Unit / Instalasi',
              output: 'Input kendala, kebutuhan & urgensi via Form / Web App.',
              auto: 'Auto: ID Tiket + Notifikasi ke Kasi & Sekretaris',
            },
            {
              step: 'Tahap 02',
              actor: 'Kepala Seksi / Kasubbag',
              output: 'Analisis teknis lapangan, verifikasi stok & rekomendasi Nota Dinas.',
              auto: 'Auto: Eskalasi antrean ke Kabid/Kabag',
            },
            {
              step: 'Tahap 03',
              actor: 'Kepala Bagian / Bidang',
              output: 'Validasi substansi, klasifikasi Anggaran 2026 / RBA 2027 / SOP.',
              auto: 'Auto: Pemberitahuan ke Sekretariat Direktur',
            },
            {
              step: 'Tahap 04',
              actor: 'Sekretaris Direktur',
              output: 'Verifikasi kelengkapan arsip, penetapan prioritas & agenda rapat.',
              auto: 'Auto: Ringkasan eksekutif ke meja Direktur',
            },
            {
              step: 'Tahap 05',
              actor: 'Direktur RSUD',
              output: 'Disposisi resmi, penetapan Kepdir/SOP & pemantauan implementasi.',
              auto: 'Auto: Distribusi disposisi ke unit & arsip Drive',
            },
          ].map((stage) => (
            <div key={stage.step} className="p-4 flex flex-col justify-between gap-2.5">
              <div>
                <div className="font-mono text-[11px] font-bold text-[#B5871B]">
                  {stage.step}
                </div>
                <div className="text-sm font-bold text-[#1E2F2D] mt-0.5">{stage.actor}</div>
                <p className="text-xs text-[#516663] mt-1.5 leading-relaxed">{stage.output}</p>
              </div>
              <div className="pt-2 border-t border-[#E6EEEC] text-[11px] text-[#7B8E8B]">
                {stage.auto}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 03. Skema Database */}
      <section className="bg-white rounded-[22px] overflow-hidden">
        <div className="p-6 border-b border-[#E6EEEC]">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[#CA9A24]" />
            <h3 className="text-base font-bold text-[#1E2F2D]">
              03. Perancangan Basis Data (Skema 7 Tab Google Sheets)
            </h3>
          </div>
          <p className="text-sm text-[#516663] mt-1">
            Mempertahankan struktur kolom A–K pada <code>Form Responses 1</code> agar kompatibel penuh dengan Google Form yang sudah berjalan, ditambah 6 sheet pendukung termasuk <code>Users_HakAkses</code> terproteksi untuk login &amp; hak akses, arsip, notifikasi, audit, dan backup.
          </p>
        </div>

        <div className="divide-y divide-[#EDF2F1]">
          {DATABASE_SCHEMAS.map((schema) => (
            <div key={schema.sheetName} className="p-5 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <div className="font-mono text-sm font-bold text-[#3D5552]">
                  {schema.sheetName}
                </div>
                <div className="text-xs text-[#B5871B] font-mono font-semibold">
                  PK: {schema.primaryKey}
                </div>
              </div>
              <p className="text-xs text-[#516663]">{schema.purpose}</p>
              <div className="text-xs font-mono text-[#1E2F2D] bg-[#F7FAF9] border border-[#E6EEEC] rounded-xl px-3.5 py-2.5 leading-relaxed">
                {schema.columns.join(' | ')}
              </div>
              <div className="text-[11px] text-[#7B8E8B]">
                Kebijakan Retensi: {schema.retentionPolicy}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 04. RBAC Matrix */}
      <section className="bg-white rounded-[22px] overflow-hidden">
        <div className="p-6 border-b border-[#E6EEEC]">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#CA9A24]" />
            <h3 className="text-base font-bold text-[#1E2F2D]">
              04. Matriks Kontrol Akses Berbasis Peran (RBAC) &amp; Keamanan
            </h3>
          </div>
          <p className="text-sm text-[#516663] mt-1">
            Autentikasi menggunakan <code>Username &amp; Password</code> dari tab terproteksi{' '}
            <code>Users_HakAkses</code> (password terbaca khusus Sekretaris Direktur agar mudah membantu unit lupa password) dengan verifikasi sesi server-side{' '}
            <code>CacheService</code> dan penguncian penulisan <code>LockService</code>.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F7FAF9] border-b border-[#E6EEEC] text-[#516663]">
                <th className="py-3.5 px-5 font-semibold">Peran Pengguna</th>
                <th className="py-3.5 px-4 font-semibold">Pengajuan Unit</th>
                <th className="py-3.5 px-4 font-semibold">Analisis Kasi</th>
                <th className="py-3.5 px-4 font-semibold">Validasi Kabid</th>
                <th className="py-3.5 px-4 font-semibold">Disposisi Direktur</th>
                <th className="py-3.5 px-4 font-semibold">Arsip Digital</th>
                <th className="py-3.5 px-5 font-semibold">Backup &amp; Ekspor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2F1]">
              {RBAC_MATRIX.map((row) => (
                <tr key={row.role} className="hover:bg-[#F7FAF9]">
                  <td className="py-3.5 px-5 font-bold text-[#1E2F2D] whitespace-nowrap">
                    {row.role}
                  </td>
                  <td className="py-3.5 px-4 text-[#394E4B]">{row.pengajuan}</td>
                  <td className="py-3.5 px-4 text-[#394E4B]">{row.analisisKasi}</td>
                  <td className="py-3.5 px-4 text-[#394E4B]">{row.validasiKabid}</td>
                  <td className="py-3.5 px-4 text-[#394E4B]">{row.disposisiDirektur}</td>
                  <td className="py-3.5 px-4 text-[#394E4B]">{row.arsip}</td>
                  <td className="py-3.5 px-5 text-[#394E4B]">{row.backup}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 05. Roadmap */}
      <section className="bg-white rounded-[22px] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <GitBranch className="w-4 h-4 text-[#CA9A24]" />
          <h3 className="text-base font-bold text-[#1E2F2D]">
            05. Rencana Implementasi Bertahap (4 Minggu)
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {IMPLEMENTATION_ROADMAP.map((item) => (
            <div
              key={item.phase}
              className="border border-[#E6EEEC] rounded-2xl p-5 bg-[#F7FAF9] space-y-2"
            >
              <div className="font-mono text-xs font-bold text-[#B5871B]">{item.phase}</div>
              <div className="text-sm font-bold text-[#1E2F2D]">{item.title}</div>
              <ul className="space-y-1.5 text-xs text-[#516663] list-disc pl-4 leading-relaxed">
                {item.deliverables.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* 06. Panduan Firebase & Deploy GitHub Pages */}
      <section className="bg-white rounded-[22px] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-[#CA9A24]" />
          <h3 className="text-base font-bold text-[#1E2F2D]">
            06. Panduan Integrasi Firebase &amp; Deploy Otomatis ke GitHub Pages
          </h3>
        </div>
        <p className="text-sm text-[#516663] leading-relaxed">
          Aplikasi ini sudah terhubung langsung ke basis data cloud{' '}
          <strong className="text-[#1E2F2D]">Firebase Firestore</strong> dan dilengkapi alur kerja{' '}
          <code className="font-mono text-xs bg-[#F7FAF9] px-1.5 py-0.5 rounded border border-[#E6EEEC]">
            .github/workflows/deploy.yml
          </code>{' '}
          untuk publikasi otomatis setiap kali kode di-push ke branch <code className="font-mono text-xs">main</code>.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="border border-[#E6EEEC] rounded-2xl p-5 bg-[#F7FAF9] space-y-2">
            <div className="font-mono text-xs font-bold text-[#B5871B]">
              LANGKAH 01 · FIREBASE AUTH
            </div>
            <div className="text-sm font-bold text-[#1E2F2D]">
              Aktifkan Login Username &amp; Sandi
            </div>
            <ol className="space-y-1.5 text-xs text-[#516663] list-decimal pl-4 leading-relaxed">
              <li>
                Buka Firebase Console proyek <code className="font-mono">friendly-reality-9v0ns</code>.
              </li>
              <li>
                Masuk ke menu <strong>Authentication → Sign-in method</strong>.
              </li>
              <li>
                Aktifkan provider <strong>Email/Password</strong> lalu klik <strong>Save</strong> agar pembuatan akun pegawai di menu <em>Kelola Akun</em> langsung aktif.
              </li>
            </ol>
          </div>

          <div className="border border-[#E6EEEC] rounded-2xl p-5 bg-[#F7FAF9] space-y-2">
            <div className="font-mono text-xs font-bold text-[#B5871B]">
              LANGKAH 02 · GITHUB PAGES
            </div>
            <div className="text-sm font-bold text-[#1E2F2D]">
              Push ke GitHub &amp; Aktifkan Actions
            </div>
            <ol className="space-y-1.5 text-xs text-[#516663] list-decimal pl-4 leading-relaxed">
              <li>
                Ekspor proyek ini lalu push ke repositori GitHub pada branch <code className="font-mono">main</code>.
              </li>
              <li>
                Di GitHub buka <strong>Settings → Pages</strong>, ubah <strong>Source</strong> menjadi <strong>GitHub Actions</strong>.
              </li>
              <li>
                GitHub Actions otomatis memasang dependensi (tanpa wajib <code className="font-mono">package-lock.json</code>), menjalankan <code className="font-mono">npm run build</code>, dan menerbitkan web ke <code className="font-mono">https://username.github.io/nama-repo/</code>.
              </li>
            </ol>
          </div>

          <div className="border border-[#E6EEEC] rounded-2xl p-5 bg-[#F7FAF9] space-y-2">
            <div className="font-mono text-xs font-bold text-[#B5871B]">
              LANGKAH 03 · AUTHORIZED DOMAIN
            </div>
            <div className="text-sm font-bold text-[#1E2F2D]">
              Daftarkan Domain GitHub Pages
            </div>
            <ol className="space-y-1.5 text-xs text-[#516663] list-decimal pl-4 leading-relaxed">
              <li>
                Buka <strong>Firebase Console → Authentication → Settings → Authorized domains</strong>.
              </li>
              <li>
                Klik <strong>Add domain</strong> lalu masukkan <code className="font-mono">username.github.io</code> (misalnya <code className="font-mono">chandmdk.github.io</code>) atau domain khusus RSUD Anda.
              </li>
              <li>
                Tinjau kembali <code className="font-mono">firestore.rules</code> sebelum membagikan tautan produksi ke seluruh unit rumah sakit.
              </li>
            </ol>
          </div>
        </div>
      </section>
    </div>
  );
};
