import React, { useState } from 'react';
import { Check, Code2, Copy, Download, FileCode, Terminal } from 'lucide-react';
import { APPS_SCRIPT_FILES } from '../data/appsScriptBundle';

export const AppsScriptStudio: React.FC = () => {
  const [activeFileId, setActiveFileId] = useState(APPS_SCRIPT_FILES[0].id);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activeFile =
    APPS_SCRIPT_FILES.find((f) => f.id === activeFileId) ?? APPS_SCRIPT_FILES[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.code);
      setCopiedId(activeFile.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = activeFile.code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedId(activeFile.id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const handleDownloadFile = () => {
    const blob = new Blob([activeFile.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCompleteBundle = () => {
    const combined = APPS_SCRIPT_FILES.map(
      (f) =>
        `================================================================================\n` +
        `FILE: ${f.filename} — ${f.title}\n` +
        `================================================================================\n\n` +
        f.code +
        `\n\n`
    ).join('\n');

    const blob = new Blob([combined], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'SIM-SETDIR_RSUD_Google_Apps_Script_Bundle.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const lines = activeFile.code.split('\n');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#1E2F2D]">
            Paket Kode Google Apps Script Siap Deploy
          </h1>
          <p className="text-sm text-[#516663] mt-0.5">
            Salin dan tempel langsung ke <strong>Google Sheets → Extensions → Apps Script</strong>. Termasuk template <code>Index.html</code> bertema Hijau Hutan &amp; Emas Hangat yang identik dengan dashboard ini.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadCompleteBundle}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#3D5552] rounded-xl hover:bg-[#2E423F] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4 text-[#F4C74E]" />
          <span>Unduh Semua Berkas (.txt)</span>
        </button>
      </div>

      {/* Deployment Steps Strip */}
      <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          ['1. Buka Spreadsheet', 'Gunakan Google Sheet hasil Form Permintaan Kerja (Kolom A–K).'],
          ['2. Salin Code.gs & Index.html', 'Wajib perbarui KEDUA file (Code.gs DAN Index.html) di editor Apps Script agar 8 menu & fitur Edit Akun tampil.'],
          ['3. Simpan Proyek (Ctrl+S)', 'Simpan seluruh perubahan di Google Apps Script Editor.'],
          ['4. Deploy > Versi Baru', 'Klik Deploy > Kelola deployment > Edit (ikon pensil) > Versi: Versi baru > Deploy agar URL Web App terbarui.'],
        ].map(([title, desc], idx) => (
          <div
            key={title}
            className={`rounded-[20px] p-4 ${
              idx === 0
                ? 'bg-[#C8961E] text-white'
                : idx === 1
                ? 'bg-[#3D5552] text-white'
                : 'bg-white text-[#1E2F2D]'
            }`}
          >
            <div
              className={`text-xs font-bold ${
                idx === 0 ? 'text-white' : idx === 1 ? 'text-[#F4C74E]' : 'text-[#3D5552]'
              }`}
            >
              {title}
            </div>
            <p
              className={`text-xs mt-1 leading-relaxed ${
                idx < 2 ? 'text-white/85' : 'text-[#516663]'
              }`}
            >
              {desc}
            </p>
          </div>
        ))}
      </section>

      {/* Code Viewer Card */}
      <section className="bg-white rounded-[22px] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E6EEEC] bg-[#F7FAF9] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#E6EEEC] rounded-xl overflow-x-auto">
            {APPS_SCRIPT_FILES.map((file) => (
              <button
                key={file.id}
                type="button"
                onClick={() => setActiveFileId(file.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeFileId === file.id
                    ? 'bg-[#3D5552] text-white'
                    : 'text-[#516663] hover:text-[#1E2F2D]'
                }`}
              >
                <FileCode
                  className={`w-3.5 h-3.5 ${
                    activeFileId === file.id ? 'text-[#F4C74E]' : 'text-[#3D5552]'
                  }`}
                />
                <span>{file.filename}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#CA9A24] rounded-xl hover:bg-[#B5871B] transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedId === activeFile.id ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Tersalin ke Clipboard</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin {activeFile.filename}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadFile}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#1E2F2D] border border-[#DCE6E4] bg-white rounded-xl hover:bg-[#F4F7F6] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#3D5552]" />
              <span>Unduh</span>
            </button>
          </div>
        </div>

        <div className="px-6 py-3.5 border-b border-[#E6EEEC] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-start gap-2.5">
            <Code2 className="w-4 h-4 text-[#CA9A24] mt-0.5 shrink-0" />
            <div>
              <span className="font-bold text-[#1E2F2D]">{activeFile.title}</span>
              <p className="text-[#7B8E8B] mt-0.5">{activeFile.purpose}</p>
            </div>
          </div>
          <div className="font-mono tabular-nums text-[#7B8E8B] shrink-0 flex items-center gap-1.5">
            <Terminal className="w-3.5 h-3.5" />
            <span>{lines.length} baris</span>
          </div>
        </div>

        {/* Deep Forest Code Block */}
        <div className="bg-[#243432] text-[#E6EEEC] overflow-x-auto max-h-[560px] overflow-y-auto">
          <table className="w-full border-collapse font-mono text-xs leading-relaxed">
            <tbody>
              {lines.map((line, i) => (
                <tr key={i} className="hover:bg-[#2E423F]">
                  <td className="select-none text-right pr-4 pl-4 py-0.5 text-[#7B9490] w-12 align-top tabular-nums border-r border-[#334946]">
                    {i + 1}
                  </td>
                  <td className="pl-4 pr-6 py-0.5 whitespace-pre text-[#F4F7F6]">
                    {line || ' '}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
