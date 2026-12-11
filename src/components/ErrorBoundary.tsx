import React from 'react';
import { signOut } from 'firebase/auth';
import { AlertTriangle, LogOut, RefreshCw } from 'lucide-react';
import { auth } from '../firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  isPermissionError: boolean;
  errorPath: string | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      isPermissionError: false,
      errorPath: null,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let errorMessage = error?.message || 'Terjadi kesalahan tidak terduga pada aplikasi.';
    let isPermissionError = false;
    let errorPath: string | null = null;

    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        path?: string | null;
        operationType?: string;
      };
      if (parsed && typeof parsed.error === 'string') {
        errorMessage = parsed.error;
        errorPath = parsed.path ?? null;
        isPermissionError =
          parsed.error.toLowerCase().includes('permission') ||
          parsed.error.toLowerCase().includes('insufficient');
      }
    } catch {
      isPermissionError = errorMessage.toLowerCase().includes('permission');
    }

    return {
      hasError: true,
      errorMessage,
      isPermissionError,
      errorPath,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('SIM-SETDIR ErrorBoundary caught:', error, info.componentStack);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch {
      // ignore sign-out errors and force clean reload
    } finally {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#DCE7E6] flex items-center justify-center p-6">
          <div className="w-full max-w-lg bg-white rounded-[24px] p-7 shadow-xl border border-[#FECACA] space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] text-[#C83E3B] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base font-bold text-[#1E2F2D]">
                  {this.state.isPermissionError
                    ? 'Akses Basis Data Ditolak oleh Aturan Keamanan'
                    : 'Terjadi Gangguan Koneksi Basis Data'}
                </h1>
                <p className="text-xs text-[#516663] mt-1 leading-relaxed">
                  {this.state.isPermissionError
                    ? 'Akun Anda tidak memiliki izin untuk operasi Firestore yang diminta, atau profil peran Anda belum terdaftar oleh Super Admin / Sekretaris Direktur.'
                    : 'Sistem mendeteksi kendala saat menyinkronkan data dengan Firebase Firestore.'}
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F7FAF9] border border-[#DCE6E4] text-xs font-mono text-[#394E4B] break-words">
              {this.state.errorPath && (
                <div className="text-[11px] text-[#7B8E8B] mb-1">
                  Path: {this.state.errorPath}
                </div>
              )}
              {this.state.errorMessage}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={this.handleSignOut}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#394E4B] bg-[#F2F6F5] border border-[#D4E0DE] rounded-xl hover:bg-[#E7F0EE] transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar / Ganti Akun</span>
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#3D5552] rounded-xl hover:bg-[#2E423F] transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#F4C74E]" />
                <span>Muat Ulang Aplikasi</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
