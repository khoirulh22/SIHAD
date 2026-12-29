import React from 'react';
import { CreditCard, FileSpreadsheet, ShieldCheck, Smartphone, RefreshCw } from 'lucide-react';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

export const SignedOutLanding: React.FC<SignedOutLandingProps> = ({
  onSignIn,
  isSigningIn,
  notice,
}) => {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-center items-center p-4 sm:p-6 transition-colors">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {/* Left Feature Overview */}
        <div className="lg:col-span-7 p-6 sm:p-10 bg-gradient-to-br from-blue-700 via-blue-600 to-indigo-700 text-white flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-8">
              <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center">
                <CreditCard className="w-6 h-6 text-white" />
              </div>
              <div>
                <div className="text-lg font-bold tracking-tight">SIHAD (Sistem Informasi Kehadiran)</div>
                <div className="text-xs text-blue-100">Database Google Sheets</div>
              </div>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-snug text-balance">
              Absensi siswa harian berbasis tap kartu RFID terhubung langsung ke Google Sheets
            </h1>
            <p className="text-sm text-blue-100 mt-3 leading-relaxed max-w-lg">
              Pindai kartu RFID melalui reader USB/Bluetooth atau NFC ponsel Android. Setiap catatan masuk, terlambat, pulang, izin, sakit, dan alpa otomatis tersimpan rapi di spreadsheet milik Anda.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-8 pt-6 border-t border-white/15 text-xs text-blue-50">
            <div className="flex items-start gap-2.5">
              <Smartphone className="w-4 h-4 shrink-0 mt-0.5 text-blue-200" />
              <div>
                <div className="font-semibold text-white">Reader RFID & Web NFC</div>
                <div className="text-blue-100/90 mt-0.5">Mendukung keyboard-wedge reader dan tap NFC di Chrome Android.</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <FileSpreadsheet className="w-4 h-4 shrink-0 mt-0.5 text-blue-200" />
              <div>
                <div className="font-semibold text-white">Database Milik Anda</div>
                <div className="text-blue-100/90 mt-0.5">Seluruh data kelas, siswa, guru, dan log presensi tersimpan di Google Sheets Anda.</div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sign-In Column */}
        <div className="lg:col-span-5 p-6 sm:p-10 flex flex-col justify-center">
          <div className="space-y-2 mb-6">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              Masuk untuk memulai
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Hubungkan akun Google Anda agar aplikasi dapat membuat atau membaca database spreadsheet absensi dengan izin Anda.
            </p>
          </div>

          {notice && (
            <div className="mb-5 p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
              {notice}
            </div>
          )}

          <button
            type="button"
            onClick={onSignIn}
            disabled={isSigningIn}
            className="gsi-material-button w-full"
          >
            <div className="gsi-material-button-state" />
            <div className="gsi-material-button-content-wrapper">
              {isSigningIn ? (
                <RefreshCw className="w-4 h-4 animate-spin text-slate-600 dark:text-slate-300" />
              ) : (
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </div>
              )}
              <span className="gsi-material-button-contents">
                {isSigningIn ? 'Menghubungkan...' : 'Sign in with Google'}
              </span>
            </div>
          </button>

          <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 flex items-start gap-2.5 text-[11px] text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
            <span>
              Akses hanya digunakan untuk membaca dan mengelola file Google Sheets yang Anda buat atau pilih. Token akses disimpan sementara di memori sesi.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
