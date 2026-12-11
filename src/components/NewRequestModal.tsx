import React, { useEffect, useState } from 'react';
import { Lock, X } from 'lucide-react';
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

interface NewRequestModalProps {
  open: boolean;
  currentUser: UserAccount;
  masterUnits?: MasterUnit[];
  onClose: () => void;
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

export const NewRequestModal: React.FC<NewRequestModalProps> = ({
  open,
  currentUser,
  masterUnits = DEFAULT_MASTER_UNITS,
  onClose,
  onSubmit,
}) => {
  const isUnitLocked =
    currentUser.role === 'UNIT' && currentUser.unitScope !== 'ALL';
  const isBidangLocked =
    (currentUser.role === 'UNIT' ||
      currentUser.role === 'KASI' ||
      currentUser.role === 'KABID') &&
    currentUser.bidangScope !== 'ALL';

  const defaultUnit = isUnitLocked
    ? currentUser.unitScope
    : masterUnits[0]?.namaUnit || DEFAULT_MASTER_UNITS[0].namaUnit;
  const initialMap = resolveUnitMapping(defaultUnit, masterUnits);

  const [pelapor, setPelapor] = useState(currentUser.namaLengkap);
  const [jabatan, setJabatan] = useState(currentUser.jabatan);
  const [instalasi, setInstalasi] = useState(defaultUnit);
  const [bidang, setBidang] = useState(
    isBidangLocked ? currentUser.bidangScope : initialMap.bidang
  );
  const [seksi, setSeksi] = useState(
    currentUser.seksiScope && currentUser.seksiScope !== 'ALL'
      ? currentUser.seksiScope
      : initialMap.seksi
  );
  const [kategori, setKategori] = useState<IssueCategory>('Alkes & Medis');
  const [prioritas, setPrioritas] = useState<PriorityLevel>('Tinggi');
  const [targetAnggaran, setTargetAnggaran] =
    useState<BudgetTarget>('Evaluasi Anggaran');
  const [namaKasi, setNamaKasi] = useState('dr. Dina Sekar');
  const [kendala, setKendala] = useState('');
  const [kebutuhan, setKebutuhan] = useState('');
  const [butuhKebijakanDirektur, setButuhKebijakanDirektur] = useState(false);

  useEffect(() => {
    setPelapor(currentUser.namaLengkap);
    setJabatan(currentUser.jabatan);
    if (isUnitLocked) {
      setInstalasi(currentUser.unitScope);
    }
  }, [currentUser, isUnitLocked]);

  useEffect(() => {
    const mapped = resolveUnitMapping(instalasi, masterUnits);
    setBidang(mapped.bidang);
    setSeksi(mapped.seksi);
  }, [instalasi, masterUnits]);

  if (!open) return null;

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
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E2F2D]/45 backdrop-blur-[1px]">
      <div
        className="w-full max-w-2xl bg-white rounded-[24px] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-label="Formulir Input Kendala & Kebutuhan Unit"
      >
        <div className="px-6 py-4 bg-[#3D5552] text-white flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold">
              Input Kendala &amp; Kebutuhan Unit Baru
            </h2>
            <p className="text-xs text-[#DCE7E6] mt-0.5">
              Otomatis memetakan Unit ke Seksi/Sub Bagian &amp; Bidang/Bagian
              terkait.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#DCE7E6] hover:text-white hover:bg-white/10 rounded-xl cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-6 overflow-y-auto space-y-4"
        >
          {isUnitLocked && (
            <div className="px-3.5 py-2.5 bg-[#FBF5E6] border border-[#CA9A24]/30 rounded-xl text-xs text-[#516663] flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-[#B5871B] shrink-0" />
              <span>
                Instalasi otomatis dikunci ke{' '}
                <strong>{currentUser.unitScope}</strong> ({seksi} · {bidang})
                sesuai hak akses akun Anda.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#516663] mb-1">
                Nama Pelapor
              </label>
              <input
                type="text"
                required
                value={pelapor}
                onChange={(e) => setPelapor(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl focus:outline-none focus:border-[#3D5552] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#516663] mb-1">
                Jabatan
              </label>
              <input
                type="text"
                required
                value={jabatan}
                onChange={(e) => setJabatan(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl focus:outline-none focus:border-[#3D5552] focus:bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#516663] mb-1">
                Asal Unit / Instalasi
              </label>
              <select
                value={instalasi}
                disabled={isUnitLocked}
                onChange={(e) => setInstalasi(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl disabled:opacity-75"
              >
                {masterUnits.map((u) => (
                  <option key={u.id} value={u.namaUnit}>
                    {u.namaUnit}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#516663] mb-1">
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
                className="w-full px-3 py-2 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl disabled:opacity-75"
              >
                {BIDANG_LIST.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#516663] mb-1">
                Seksi / Sub Bagian
              </label>
              <select
                value={seksi}
                disabled={isUnitLocked}
                onChange={(e) => setSeksi(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl disabled:opacity-75"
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
              <label className="block text-xs font-medium text-[#516663] mb-1">
                Kategori
              </label>
              <select
                value={kategori}
                onChange={(e) => setKategori(e.target.value as IssueCategory)}
                className="w-full px-3 py-2 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl"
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
              <label className="block text-xs font-medium text-[#516663] mb-1">
                Prioritas
              </label>
              <select
                value={prioritas}
                onChange={(e) => setPrioritas(e.target.value as PriorityLevel)}
                className="w-full px-3 py-2 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl"
              >
                <option value="Kritis">Kritis</option>
                <option value="Tinggi">Tinggi</option>
                <option value="Sedang">Sedang</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#516663] mb-1">
                Kasi / Kasubbag Tujuan
              </label>
              <select
                value={namaKasi}
                onChange={(e) => setNamaKasi(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl"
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
            <label className="block text-xs font-medium text-[#516663] mb-1">
              Uraian Kendala Operasional
            </label>
            <textarea
              rows={3}
              required
              value={kendala}
              onChange={(e) => setKendala(e.target.value)}
              placeholder="Jelaskan kendala nyata di lapangan serta dampaknya terhadap pelayanan pasien..."
              className="w-full px-3 py-2 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl focus:outline-none focus:border-[#3D5552] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#516663] mb-1">
              Usulan Kebutuhan / Tindak Lanjut
            </label>
            <textarea
              rows={3}
              required
              value={kebutuhan}
              onChange={(e) => setKebutuhan(e.target.value)}
              placeholder="Rincikan spesifikasi alat, jumlah SDM, atau kebijakan/SOP yang diperlukan..."
              className="w-full px-3 py-2 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl focus:outline-none focus:border-[#3D5552] focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-xs font-medium text-[#516663] mb-1">
                Perkiraan Target Anggaran
              </label>
              <select
                value={targetAnggaran}
                onChange={(e) =>
                  setTargetAnggaran(e.target.value as BudgetTarget)
                }
                className="w-full px-3 py-2 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl"
              >
                <option value="Anggaran 2026">Anggaran 2026</option>
                <option value="RBA 2027">RBA 2027</option>
                <option value="Non-Anggaran / SOP">Non-Anggaran / SOP</option>
                <option value="Evaluasi Anggaran">Evaluasi Anggaran</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#516663] pt-4 cursor-pointer">
              <input
                type="checkbox"
                checked={butuhKebijakanDirektur}
                onChange={(e) => setButuhKebijakanDirektur(e.target.checked)}
                className="rounded border-[#CBD5E1]"
              />
              Tandai memerlukan kebijakan / SK Direktur
            </label>
          </div>

          <div className="pt-3 border-t border-[#E6EEEC] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#516663] border border-[#DCE6E4] rounded-xl hover:bg-[#F7FAF9] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 text-xs font-semibold text-white bg-[#3D5552] rounded-xl hover:bg-[#2E423F] cursor-pointer"
            >
              Kirim Pengajuan ke Kasi &amp; Sekretariat
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
