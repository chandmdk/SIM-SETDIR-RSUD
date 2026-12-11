import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
  User,
} from 'lucide-react';
import { FIREBASE_PROJECT_ID } from '../firebase';
import { HospitalNetworkDottedGraphic } from './MedicalIllustrations';

export interface LoginResult {
  error?: string;
  needsEmailPasswordEnable?: boolean;
  needsAuthorizedDomain?: boolean;
}

interface LoginScreenProps {
  authLoading: boolean;
  unregisteredEmail?: string | null;
  unregisteredUid?: string | null;
  inactiveMessage?: string | null;
  onLoginWithPassword: (username: string, password: string) => Promise<LoginResult>;
  onLoginWithGoogle: () => Promise<LoginResult>;
  onSignOutUnregistered?: () => Promise<void>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  authLoading,
  unregisteredEmail,
  unregisteredUid,
  inactiveMessage,
  onLoginWithPassword,
  onLoginWithGoogle,
  onSignOutUnregistered,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsEmailPasswordEnable, setNeedsEmailPasswordEnable] = useState(false);
  const [needsAuthorizedDomain, setNeedsAuthorizedDomain] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  const executeLogin = async () => {
    setError(null);
    setNeedsEmailPasswordEnable(false);
    setNeedsAuthorizedDomain(false);
    if (!username.trim() || !password.trim()) {
      setError('Masukkan username dan kata sandi akun pegawai RSUD Anda.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await onLoginWithPassword(username.trim(), password);
      if (res.error) {
        setError(res.error);
        setNeedsEmailPasswordEnable(Boolean(res.needsEmailPasswordEnable));
        setNeedsAuthorizedDomain(Boolean(res.needsAuthorizedDomain));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void executeLogin();
  };

  const handleGoogleClick = async () => {
    setError(null);
    setNeedsEmailPasswordEnable(false);
    setNeedsAuthorizedDomain(false);
    setGoogleSubmitting(true);
    try {
      const res = await onLoginWithGoogle();
      if (res.error) {
        setError(res.error);
        setNeedsEmailPasswordEnable(Boolean(res.needsEmailPasswordEnable));
        setNeedsAuthorizedDomain(Boolean(res.needsAuthorizedDomain));
      }
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleLoginKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void executeLogin();
    }
  };

  return (
    <div className="min-h-screen bg-[#DCE7E6] relative overflow-hidden flex items-center justify-center p-4 lg:p-8">
      <div
        aria-hidden="true"
        className="hidden lg:block fixed -top-28 -left-28 w-80 h-80 rounded-full bg-[#CA9A24] opacity-90 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="hidden lg:block fixed -bottom-36 -right-28 w-96 h-96 rounded-full bg-[#CEE0DE] pointer-events-none"
      />

      <div className="relative z-10 w-full max-w-4xl bg-white rounded-[28px] shadow-[0_24px_60px_-24px_rgba(30,47,45,0.32)] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left Forest Green Identity Panel */}
        <div className="lg:col-span-5 bg-[#3D5552] text-white p-8 flex flex-col justify-between">
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#344946] border border-[#CA9A24]/60 flex items-center justify-center font-display font-bold text-[#F4C74E] text-sm">
                RS
              </div>
              <div>
                <div className="font-display font-bold text-base tracking-tight">
                  SIM-SETDIR RSUD
                </div>
                <div className="text-[11px] text-[#E6B83C]">
                  Sekretariat Direktur Rumah Sakit
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <h1 className="text-2xl font-display font-bold leading-snug">
                Portal Koordinasi &amp; Validasi Lintas Unit
              </h1>
              <p className="text-xs text-[#DCE7E6] leading-relaxed">
                Terhubung langsung dengan basis data cloud Firebase Firestore secara real-time. Setiap akun memiliki ruang lingkup data terkunci sesuai jenjang organisasi RSUD.
              </p>
            </div>

            <div className="pt-2 space-y-2 text-xs text-[#DCE7E6]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#F4C74E] shrink-0" />
                <span>Aturan keamanan RBAC tervalidasi di server Firestore</span>
              </div>
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#F4C74E] shrink-0" />
                <span>Mendukung Username/Password pegawai &amp; Login Google</span>
              </div>
            </div>
          </div>

          <div className="pt-6">
            <HospitalNetworkDottedGraphic className="w-full h-24" />
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="lg:col-span-7 p-8 lg:p-10 flex flex-col justify-center">
          {authLoading ? (
            <div className="py-12 text-center space-y-3">
              <div className="w-10 h-10 mx-auto rounded-full border-3 border-[#DCE6E4] border-t-[#3D5552] animate-spin" />
              <div className="text-sm font-semibold text-[#1E2F2D]">
                Memeriksa sesi autentikasi Firebase...
              </div>
              <p className="text-xs text-[#7B8E8B]">
                Menyelaraskan profil peran dan ruang lingkup unit RSUD.
              </p>
            </div>
          ) : unregisteredEmail ? (
            <div className="space-y-4">
              <div className="text-xs font-mono font-semibold text-[#B5871B]">
                AKUN BELUM TERDAFTAR DI RBAC RSUD
              </div>
              <h2 className="text-xl font-display font-bold text-[#1E2F2D]">
                Profil Hak Akses Belum Ditetapkan
              </h2>
              <p className="text-xs text-[#516663] leading-relaxed">
                Anda berhasil masuk dengan akun <strong className="font-mono text-[#1E2F2D]">{unregisteredEmail}</strong>, namun Super Admin / Sekretaris Direktur belum mendaftarkan peran (Unit, Kasi, Kabid, atau Direktur) untuk akun ini di Firestore.
              </p>
              {unregisteredUid && (
                <div className="p-3 bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl text-xs font-mono text-[#394E4B]">
                  UID: {unregisteredUid}
                </div>
              )}
              <div className="p-3.5 bg-[#FBF5E6] border border-[#CA9A24]/30 rounded-xl text-xs text-[#516663] leading-relaxed">
                Silakan hubungi <strong>Super Admin</strong> atau <strong>Sekretaris Direktur RSUD</strong> untuk dibuatkan akun pegawai pada menu <em>Kelola Akun</em>, lalu masuk kembali.
              </div>
              {onSignOutUnregistered && (
                <button
                  type="button"
                  onClick={() => void onSignOutUnregistered()}
                  className="inline-flex items-center justify-center gap-2 w-full py-3 px-4 text-xs font-semibold text-white bg-[#3D5552] rounded-xl hover:bg-[#2E423F] transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4 text-[#F4C74E]" />
                  <span>Keluar &amp; Gunakan Akun Lain</span>
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <div className="text-xs font-mono font-semibold text-[#B5871B]">
                  AUTENTIKASI FIREBASE · RSUD
                </div>
                <h2 className="text-xl font-display font-bold text-[#1E2F2D] mt-1">
                  Masuk ke Dashboard SIM-SETDIR
                </h2>
                <p className="text-xs text-[#516663] mt-1">
                  Gunakan username &amp; kata sandi pegawai yang dibuat oleh Super Admin/Sekretaris, atau masuk langsung menggunakan Google.
                </p>
              </div>

              {(error || inactiveMessage) && (
                <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#991B1B] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error || inactiveMessage}</span>
                </div>
              )}

              {needsEmailPasswordEnable && (
                <div className="p-3.5 bg-[#FBF5E6] border border-[#CA9A24]/40 rounded-xl text-xs text-[#394E4B] space-y-1.5 leading-relaxed">
                  <div className="font-bold text-[#1E2F2D]">
                    Langkah 1-Klik Aktifkan Login Username/Password di Firebase Console:
                  </div>
                  <ol className="list-decimal pl-4 space-y-1">
                    <li>
                      Buka Firebase Console proyek <code className="font-mono font-semibold">{FIREBASE_PROJECT_ID}</code>.
                    </li>
                    <li>
                      Pilih menu <strong>Authentication → Sign-in method → Email/Password</strong> lalu aktifkan (<strong>Enable</strong>) dan simpan.
                    </li>
                    <li>
                      Sementara itu, Super Admin dapat langsung masuk memakai tombol <strong>Masuk dengan Google</strong> di bawah.
                    </li>
                  </ol>
                </div>
              )}

              {needsAuthorizedDomain && (
                <div className="p-3.5 bg-[#FBF5E6] border border-[#CA9A24]/40 rounded-xl text-xs text-[#394E4B] space-y-1 leading-relaxed">
                  <div className="font-bold text-[#1E2F2D]">
                    Tambahkan Domain GitHub Pages ke Firebase Console:
                  </div>
                  <p>
                    Buka <strong>Firebase Console → Authentication → Settings → Authorized domains</strong> lalu klik <strong>Add domain</strong> untuk menambahkan domain situs ini (misalnya <code className="font-mono">username.github.io</code>).
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#516663] mb-1">
                  Username Pegawai (atau Email)
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#7B8E8B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    onKeyDown={handleLoginKeyDown}
                    placeholder="Contoh: sekretaris, direktur, kabid.yankes, unit.igd"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl focus:outline-none focus:border-[#3D5552] focus:bg-white font-mono"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-[#516663]">
                    Kata Sandi
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowForgotHelp((v) => !v)}
                    className="text-[11px] font-medium text-[#B5871B] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <HelpCircle className="w-3 h-3" />
                    <span>Lupa kata sandi?</span>
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#7B8E8B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    ref={passwordInputRef}
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={handleLoginKeyDown}
                    placeholder="Masukkan kata sandi lalu tekan Enter"
                    className="w-full pl-10 pr-10 py-2.5 text-sm bg-[#F7FAF9] border border-[#DCE6E4] rounded-xl focus:outline-none focus:border-[#3D5552] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7B8E8B] hover:text-[#1E2F2D] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {showForgotHelp && (
                <div className="p-3.5 bg-[#FBF5E6] border border-[#CA9A24]/30 rounded-xl text-xs text-[#516663] leading-relaxed">
                  <strong className="text-[#1E2F2D]">Bantuan Akses Akun Pegawai:</strong>{' '}
                  Kata sandi dienkripsi penuh oleh Firebase Authentication. Hubungi{' '}
                  <strong>Super Admin</strong> atau <strong>Sekretaris Direktur RSUD</strong> untuk pembaruan akun atau aktivasi akses unit Anda.
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || googleSubmitting}
                className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#3D5552] rounded-xl hover:bg-[#2E423F] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? 'Memverifikasi Akun...' : 'Masuk dengan Username & Sandi'}
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#E6EEEC]" />
                <span className="px-3 text-[11px] font-medium text-[#7B8E8B]">
                  atau masuk cepat (Super Admin / Pejabat)
                </span>
                <div className="flex-grow border-t border-[#E6EEEC]" />
              </div>

              <button
                type="button"
                disabled={submitting || googleSubmitting}
                onClick={() => void handleGoogleClick()}
                className="w-full py-2.5 px-4 text-xs font-semibold text-[#1E2F2D] bg-[#F7FAF9] hover:bg-[#EDF2F1] border border-[#DCE6E4] rounded-xl flex items-center justify-center gap-2.5 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                <span>
                  {googleSubmitting
                    ? 'Menghubungkan ke Google...'
                    : 'Masuk dengan Akun Google (Otomatis Super Admin Pemilik)'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
