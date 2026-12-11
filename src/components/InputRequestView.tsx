import React, { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardPlus, Lock, Send } from 'lucide-react';
import {
  BIDANG_LIST,
  BudgetTarget,
  DEFAULT_MASTER_UNITS,
  getSeksiByBidang,
  IssueCategory,
  MasterUnit,
  PriorityLevel,
  resolveUnitMapping,
  UserAccount,
} from '../types';

interface InputRequestViewProps {
  currentUser: UserAccount;
  masterUnits?: MasterUnit[];
  onSubmit: (data: {
    pelapor: string;
    jabatan: string;
    instalasi: string;
    bidang: string;
    seksi: string;
    kategori: IssueCategory;
    prioritas: PriorityLevel;
    targetAnggaran: BudgetTarget;
    kendala: string;
    kebutuhan: string;
    namaKasi: string;
    butuhKebijakanDirektur: boolean;
  }) => void;
}

export const InputRequestView: React.FC<InputRequestViewProps> = ({
  currentUser,
  masterUnits = DEFAULT_MASTER_UNITS,
  onSubmit,
}) => {
  const isUnitLocked =
    currentUser.role === 'UNIT' && currentUser.unitScope !== 'ALL';
  const isBidangLocked =
    (currentUser.role === 'UNIT' ||
      currentUser.role === 'KASI' ||
      currentUser.role === 'KABID') &&
    currentUser.bidangScope !== 'ALL';

  const initialInstalasi = isUnitLocked
    ? currentUser.unitScope
    : masterUnits[0]?.namaUnit || DEFAULT_MASTER_UNITS[0].namaUnit;
  const initialMapping = resolveUnitMapping(initialInstalasi, masterUnits);

  const [pelapor, setPelapor] = useState(currentUser.namaLengkap);
  const [jabatan, setJabatan] = useState(currentUser.jabatan);
  const [instalasi, setInstalasi] = useState(initialInstalasi);
  const [bidang, setBidang] = useState(
    isBidangLocked ? currentUser.bidangScope : initialMapping.bidang
  );
  const [seksi, setSeksi] = useState(
    currentUser.seksiScope && currentUser.seksiScope !== 'ALL'
      ? currentUser.seksiScope
      : initialMapping.seksi
  );
  const [kategori, setKategori] = useState<IssueCategory>('Alkes & Medis');
  const [prioritas, setPrioritas] = useState<PriorityLevel>('Tinggi');
  const [targetAnggaran, setTargetAnggaran] =
    useState<BudgetTarget>('Evaluasi Anggaran');
  const [namaKasi, setNamaKasi] = useState('dr. Dina Sekar');
  const [kendala, setKendala] = useState('');
  const [kebutuhan, setKebutuhan] = useState('');
  const [butuhKebijakanDirektur, setButuhKebijakanDirektur] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);

  useEffect(() => {
    const mapped = resolveUnitMapping(instalasi, masterUnits);
    setBidang(mapped.bidang);
    setSeksi(mapped.seksi);
  }, [instalasi, masterUnits]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pelapor.trim() || !kendala.trim() || !kebutuhan.trim()) return;

    onSubmit({
      pelapor: pelapor.trim(),
      jabatan: jabatan.trim(),
      instalasi,
      bidang,
      seksi,
      kategori,
      prioritas,
      targetAnggaran,
      kendala: kendala.trim(),
      kebutuhan: kebutuhan.trim(),
      namaKasi: namaKasi.trim(),
      butuhKebijakanDirektur,
    });

    setKendala('');
    setKebutuhan('');
    setButuhKebijakanDirektur(false);
    setSubmittedNotice(
      `Pengajuan untuk ${instalasi} (${seksi} · ${bidang}) berhasil dicatat dan notifikasi otomatis telah dikirim ke Kasi terkait serta Sekretaris Direktur.`
    );
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-xl font-bold text-[#1E2F2D]">
          Formulir Input Kendala &amp; Kebutuhan Unit
        </h1>
        <p className="text-sm text-[#516663] mt-0.5">
          Laporkan kendala operasional dan usulan kebutuhan instalasi secara
          terstruktur agar langsung dianalisis Kasi/Kasubbag pada Seksi/Sub
          Bagian terkait dan divalidasi Kabid/Kabag.
        </p>
      </div>

      {submittedNotice && (
        <div className="p-4 bg-white border border-[#16A34A]/35 rounded-2xl flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0 mt-0.5" />
          <div className="text-xs text-[#1E2F2D] leading-relaxed">
            <strong className="font-bold block">
              Pengajuan Berhasil Dikirim
            </strong>
            {submittedNotice}
          </div>
        </div>
      )}

      <section className="bg-white rounded-[22px] overflow-hidden">
        <div className="px-6 py-4 bg-[#3D5552] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ClipboardPlus className="w-4 h-4 text-[#F4C74E]" />
            <span className="text-sm font-bold">
              Data Pengajuan Baru (Terkoneksi Form Responses 1)
            </span>
          </div>
          {isUnitLocked && (
            <span className="inline-flex items-center gap-1 text-[11px] text-[#F4C74E] font-medium">
              <Lock className="w-3 h-3" />
              Unit terkunci sesuai akun
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#516663] mb-1">
                Nama Pelapor
              </label>
              <input
                type="text"
                required
                value={pelapor}
                onChange={(e) => setPelapor(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl focus:outline-none focus:border-[#3D5552] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#516663] mb-1">
                Jabatan
              </label>
              <input
                type="text"
                required
                value={jabatan}
                onChange={(e) => setJabatan(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl focus:outline-none focus:border-[#3D5552] focus:bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#516663] mb-1">
                Asal Unit / Instalasi
              </label>
              <select
                value={instalasi}
                disabled={isUnitLocked}
                onChange={(e) => setInstalasi(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl disabled:opacity-75 disabled:cursor-not-allowed"
              >
                {masterUnits.map((u) => (
                  <option key={u.id} value={u.namaUnit}>
                    {u.namaUnit}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#516663] mb-1">
                Bidang / Bagian Pembina
              </label>
              <select
                value={bidang}
                disabled={isUnitLocked || isBidangLocked}
                onChange={(e) => {
                  const nextB = e.target.value;
                  setBidang(nextB);
                  setSeksi(getSeksiByBidang(nextB)[0]);
                }}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl disabled:opacity-75 disabled:cursor-not-allowed"
              >
                {BIDANG_LIST.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#516663] mb-1">
                Seksi / Sub Bagian
              </label>
              <select
                value={seksi}
                disabled={isUnitLocked}
                onChange={(e) => setSeksi(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl disabled:opacity-75 disabled:cursor-not-allowed"
              >
                {getSeksiByBidang(bidang).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#516663] mb-1">
                Kategori Kendala
              </label>
              <select
                value={kategori}
                onChange={(e) => setKategori(e.target.value as IssueCategory)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl"
              >
                <option value="Alkes & Medis">Alkes &amp; Medis</option>
                <option value="SIM RS & IT">SIM RS &amp; IT</option>
                <option value="SDM & Kompetensi">SDM &amp; Kompetensi</option>
                <option value="Sarpras & Fasilitas">
                  Sarpras &amp; Fasilitas
                </option>
                <option value="SOP & Kebijakan">SOP &amp; Kebijakan</option>
                <option value="Farmasi & Logistik">
                  Farmasi &amp; Logistik
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#516663] mb-1">
                Tingkat Prioritas
              </label>
              <select
                value={prioritas}
                onChange={(e) => setPrioritas(e.target.value as PriorityLevel)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl"
              >
                <option value="Kritis">Kritis (Segera)</option>
                <option value="Tinggi">Tinggi</option>
                <option value="Sedang">Sedang</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#516663] mb-1">
                Kasi / Kasubbag Tujuan
              </label>
              <select
                value={namaKasi}
                onChange={(e) => setNamaKasi(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl"
              >
                <option value="dr. Dina Sekar">dr. Dina Sekar</option>
                <option value="dr. Tuti Susilawati, M.K.M">
                  dr. Tuti Susilawati, M.K.M
                </option>
                <option value="dr. Hatim Alwan, M.K.M">
                  dr. Hatim Alwan, M.K.M
                </option>
                <option value="Sunarya, SKM">Sunarya, SKM</option>
                <option value="dr. Mia">dr. Mia</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#516663] mb-1">
              Uraian Kendala Operasional di Lapangan
            </label>
            <textarea
              rows={4}
              required
              value={kendala}
              onChange={(e) => setKendala(e.target.value)}
              placeholder="Tuliskan rincian kendala nyata di unit Anda serta dampaknya terhadap mutu atau keselamatan pelayanan pasien..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl focus:outline-none focus:border-[#3D5552] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#516663] mb-1">
              Usulan Kebutuhan / Solusi yang Diajukan
            </label>
            <textarea
              rows={4}
              required
              value={kebutuhan}
              onChange={(e) => setKebutuhan(e.target.value)}
              placeholder="Rincikan spesifikasi alat medis/sarpras, jumlah SDM, jadwal pemeliharaan, atau SOP/kebijakan yang diperlukan..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl focus:outline-none focus:border-[#3D5552] focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-xs font-semibold text-[#516663] mb-1">
                Perkiraan Sumber / Target Anggaran
              </label>
              <select
                value={targetAnggaran}
                onChange={(e) =>
                  setTargetAnggaran(e.target.value as BudgetTarget)
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl"
              >
                <option value="Anggaran 2026">Anggaran 2026</option>
                <option value="RBA 2027">RBA 2027</option>
                <option value="Non-Anggaran / SOP">Non-Anggaran / SOP</option>
                <option value="Evaluasi Anggaran">Evaluasi Anggaran</option>
              </select>
            </div>
            <label className="flex items-center gap-2.5 text-xs text-[#516663] pt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={butuhKebijakanDirektur}
                onChange={(e) => setButuhKebijakanDirektur(e.target.checked)}
                className="rounded border-[#CBD5E1]"
              />
              <span>Tandai memerlukan keputusan / SK / SOP Direktur RSUD</span>
            </label>
          </div>

          <div className="pt-4 border-t border-[#E6EEEC] flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#3D5552] rounded-xl hover:bg-[#2E423F] transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4 text-[#F4C74E]" />
              <span>Kirim Pengajuan Kendala &amp; Kebutuhan</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
