import React, { useState, useEffect, useRef } from 'react';
import {
  School,
  User,
  Save,
  Calendar,
  Clock,
  Server,
  RefreshCw,
  ShieldCheck,
  KeyRound,
  Upload,
  Trash2,
  Code2,
  Copy,
  Check,
  UploadCloud,
  Lock,
} from 'lucide-react';
import { AppSettings, GasDatabaseInfo } from '../../types';
import { GAS_BACKEND_TEMPLATE, LOCKED_GAS_URL } from '../../services/gasDb';
import { getAdminUsername, updateAdminCredentials } from '../../services/localAuth';
import { M3Dialog } from '../common/M3Dialog';

interface PengaturanViewProps {
  settings: AppSettings;
  gasInfo: GasDatabaseInfo;
  firebaseUserEmail: string | null;
  pendingSyncCount: number;
  isSyncing: boolean;
  onUpdateSettings: (settings: AppSettings) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onPushLocalToSql: () => Promise<void>;
  onMigrateFromGas: (secret?: string) => Promise<void>;
  onShowSnackbar: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const PengaturanView: React.FC<PengaturanViewProps> = ({
  settings,
  gasInfo,
  firebaseUserEmail,
  pendingSyncCount,
  isSyncing,
  onUpdateSettings,
  onGoogleSignIn,
  onGoogleSignOut,
  onSyncNow,
  onPushLocalToSql,
  onMigrateFromGas,
  onShowSnackbar,
}) => {
  const [formData, setFormData] = useState<AppSettings>(settings);
  const [isSaving, setIsSaving] = useState(false);

  // Migration / backup script modal state
  const [gasSecretInput, setGasSecretInput] = useState<string>('');
  const [isPushConfirmOpen, setIsPushConfirmOpen] = useState(false);
  const [isMigrateConfirmOpen, setIsMigrateConfirmOpen] = useState(false);
  const [isScriptModalOpen, setIsScriptModalOpen] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  // Admin credential change state (no email required)
  const [adminUsername, setAdminUsername] = useState('admin');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [isUpdatingCreds, setIsUpdatingCreds] = useState(false);

  useEffect(() => {
    setFormData(settings);
  }, [settings]);

  useEffect(() => {
    getAdminUsername().then(setAdminUsername).catch(() => {});
  }, []);

  const handleUpdateAdminCreds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      onShowSnackbar('Masukkan kata sandi admin saat ini untuk menyimpan perubahan.', 'error');
      return;
    }
    if (newPassword && newPassword !== confirmNewPassword) {
      onShowSnackbar('Konfirmasi kata sandi baru tidak cocok.', 'error');
      return;
    }
    setIsUpdatingCreds(true);
    try {
      await updateAdminCredentials(currentPassword, adminUsername, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      onShowSnackbar('Akun login admin berhasil diperbarui.', 'success');
    } catch (err) {
      onShowSnackbar(err instanceof Error ? err.message : 'Gagal memperbarui akun admin.', 'error');
    } finally {
      setIsUpdatingCreds(false);
    }
  };

  const handleChange = <K extends keyof AppSettings>(field: K, value: AppSettings[K]) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const logoInputRef = useRef<HTMLInputElement>(null);

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onShowSnackbar('Pilih file gambar (PNG, JPG, WebP, atau SVG).', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const maxDim = 160;
        let width = img.naturalWidth || maxDim;
        let height = img.naturalHeight || maxDim;
        if (width > maxDim || height > maxDim) {
          const scale = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * scale));
          height = Math.max(1, Math.round(height * scale));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          handleChange('logoUrl', dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        let compressed = canvas.toDataURL('image/png');
        if (compressed.length > 45000) {
          compressed = canvas.toDataURL('image/webp', 0.85);
        }
        if (compressed.length > 45000) {
          compressed = canvas.toDataURL('image/jpeg', 0.85);
        }
        handleChange('logoUrl', compressed);
        onShowSnackbar('Logo sekolah dimuat. Klik "Simpan Pengaturan" untuk menerapkan.', 'info');
      };
      img.onerror = () => {
        onShowSnackbar('Gagal membaca gambar logo. Coba file lain.', 'error');
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    try {
      await onUpdateSettings(formData);
      onShowSnackbar(
        firebaseUserEmail
          ? 'Pengaturan disimpan & disinkronkan ke database.'
          : 'Pengaturan disimpan di perangkat.',
        'success'
      );
    } catch (err) {
      onShowSnackbar(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(GAS_BACKEND_TEMPLATE);
      setCopiedScript(true);
      onShowSnackbar('Kode Google Apps Script berhasil disalin.', 'success');
      window.setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      onShowSnackbar('Gagal menyalin otomatis. Silakan blok dan salin manual dari kotak kode.', 'error');
    }
  };

  return (
    <div className="space-y-6 pb-24">
      {/* Header Save Bar */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Pengaturan &amp; Database PostgreSQL
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sinkronisasi database PostgreSQL, migrasi data lama dari Google Sheets, jadwal tap RFID, dan identitas sekolah
          </p>
        </div>
        <button
          onClick={() => handleSave()}
          disabled={isSaving}
          className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs sm:text-sm font-bold"
        >
          <Save className="w-4 h-4" />
          <span>{isSaving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
        </button>
      </div>

      {/* PostgreSQL Database Card */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
            <Server className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <span>Database PostgreSQL (Cloud SQL)</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsScriptModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Arsip Skrip Lama</span>
            </button>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                firebaseUserEmail
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900'
                  : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900'
              }`}
            >
              <Lock className="w-3 h-3" />
              <span>{firebaseUserEmail ? 'Sesi Aktif' : 'Perlu Login Google'}</span>
            </span>
          </div>
        </div>

        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                {firebaseUserEmail ? `Terhubung sebagai ${firebaseUserEmail}` : 'Masuk Google untuk Akses Database'}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                {firebaseUserEmail
                  ? 'Seluruh scan RFID, input NIS, data kelas, siswa, guru, dan rekap otomatis disimpan ke database PostgreSQL secara cepat.'
                  : 'Database dilindungi autentikasi Google. Klik "Masuk dengan Google" agar sinkronisasi otomatis aktif.'}
              </p>
            </div>
            <div className="shrink-0 flex items-center gap-2">
              {firebaseUserEmail ? (
                <button
                  type="button"
                  onClick={() => void onGoogleSignOut()}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Keluar Google
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void onGoogleSignIn()}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                >
                  Masuk dengan Google
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onSyncNow}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsPushConfirmOpen(true)}
              disabled={isSyncing || !firebaseUserEmail}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:hover:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900 text-xs font-semibold disabled:opacity-50"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>Kirim Data Lokal ke PostgreSQL</span>
            </button>

            <button
              type="button"
              onClick={() => setIsMigrateConfirmOpen(true)}
              disabled={isSyncing || !firebaseUserEmail}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Migrasi dari Google Sheets</span>
            </button>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {isSyncing
              ? 'Sedang menyinkronkan data dengan database PostgreSQL...'
              : pendingSyncCount > 0
              ? `${pendingSyncCount} perubahan tertunda dalam antrean lokal akan otomatis dikirim ke database.`
              : `Data tersinkronisasi cepat menggunakan PostgreSQL (mendukung ribuan siswa dan absensi harian).`}
          </p>
        </div>
      </div>

      {/* Push Local Data to PostgreSQL Confirmation */}
      <M3Dialog
        isOpen={isPushConfirmOpen}
        onClose={() => setIsPushConfirmOpen(false)}
        title="Kirim Seluruh Data Lokal ke PostgreSQL?"
        subtitle={gasInfo?.label}
        confirmLabel="Kirim Sekarang"
        cancelLabel="Batal"
        onConfirm={() => {
          setIsPushConfirmOpen(false);
          void onPushLocalToSql();
        }}
        maxWidth="sm"
      >
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          Seluruh data kelas, siswa, guru, log absensi, dan pengaturan yang saat ini tersimpan di perangkat akan ditulis ulang ke database PostgreSQL.
        </p>
      </M3Dialog>

      {/* Migrate from Google Sheets (GAS) Confirmation */}
      <M3Dialog
        isOpen={isMigrateConfirmOpen}
        onClose={() => setIsMigrateConfirmOpen(false)}
        title="Migrasi Data dari Google Sheets?"
        subtitle="Salin seluruh data lama ke PostgreSQL"
        confirmLabel="Mulai Migrasi"
        cancelLabel="Batal"
        onConfirm={() => {
          setIsMigrateConfirmOpen(false);
          void onMigrateFromGas(gasSecretInput);
        }}
        maxWidth="sm"
      >
        <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <p>
            Fitur ini akan membaca seluruh data kelas, siswa, guru, pengaturan, dan riwayat absensi dari URL Google Sheets sebelumnya:
          </p>
          <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono text-[10px] break-all text-slate-700 dark:text-slate-300">
            {LOCKED_GAS_URL}
          </div>
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Token Keamanan GAS (Opsional)
            </label>
            <input
              type="password"
              value={gasSecretInput}
              onChange={(e) => setGasSecretInput(e.target.value)}
              placeholder="Kosongkan jika tanpa API_SECRET"
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>
      </M3Dialog>

      {/* GAS Backend Script Helper Dialog */}
      <M3Dialog
        isOpen={isScriptModalOpen}
        onClose={() => setIsScriptModalOpen(false)}
        title="Kode Backend Google Apps Script (Code.gs)"
        subtitle="Deploy sebagai Aplikasi Web (Akses: Siapa saja)"
        cancelLabel="Tutup"
        confirmLabel={copiedScript ? 'Tersalin!' : 'Salin Kode GAS'}
        onConfirm={handleCopyScript}
        maxWidth="xl"
      >
        <div className="space-y-3 text-xs">
          <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-slate-300 leading-relaxed">
            <li>Buka spreadsheet di browser, lalu klik <strong>Ekstensi &gt; Apps Script</strong>.</li>
            <li>Hapus isi lama, tempel kode baru di bawah ini (sudah mendukung <strong>batchSync &amp; delta loadSync</strong> untuk 1.200+ siswa/hari), lalu simpan.</li>
            <li>Klik <strong>Terapkan &gt; Kelola deployment &gt; Edit (ikon pensil) &gt; Versi Baru &gt; Terapkan</strong> (atau <strong>Deployment Baru &gt; Aplikasi Web</strong> dengan akses <strong>Siapa saja</strong>).</li>
            <li>Jika memakai URL yang terkunci saat ini, cukup perbarui skrip dan buat versi deployment baru agar penulisan massal spreadsheet berjalan jauh lebih cepat.</li>
          </ol>

          <div className="relative">
            <button
              type="button"
              onClick={handleCopyScript}
              className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-semibold"
            >
              {copiedScript ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedScript ? 'Disalin' : 'Salin'}</span>
            </button>
            <pre className="p-3.5 pt-10 rounded-2xl bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-72 leading-relaxed select-text">
              {GAS_BACKEND_TEMPLATE}
            </pre>
          </div>
        </div>
      </M3Dialog>

      {/* Keamanan Akun Admin (Username & Kata Sandi tanpa Email) */}
      <form
        onSubmit={handleUpdateAdminCreds}
        className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-sm">
            <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <span>Akun Login Admin (Tanpa Email)</span>
          </div>
          <button
            type="submit"
            disabled={isUpdatingCreds}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{isUpdatingCreds ? 'Menyimpan...' : 'Perbarui Login Admin'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Username Admin
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={adminUsername}
              onChange={(e) => setAdminUsername(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Kata Sandi Saat Ini <span className="text-red-500">*</span>
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Wajib untuk verifikasi"
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Kata Sandi Baru
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Kosongkan jika tetap"
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Konfirmasi Sandi Baru
            </label>
            <input
              type="password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              placeholder="Ulangi sandi baru"
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
            />
          </div>
        </div>
      </form>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Jadwal & Aturan Tap RFID */}
        <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-sm border-b border-slate-100 dark:border-slate-800 pb-3">
            <Clock className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <span>Aturan Jam Tap Kartu RFID</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Jam Batas Masuk (Status Terlambat)
              </label>
              <input
                type="time"
                value={formData.jamBatasMasuk}
                onChange={(e) => handleChange('jamBatasMasuk', e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Jam Pulang Standar
              </label>
              <input
                type="time"
                value={formData.jamPulangStandar}
                onChange={(e) => handleChange('jamPulangStandar', e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-end">
              <label className="w-full flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Suara Beep Scanner
                </span>
                <input
                  type="checkbox"
                  checked={formData.aktifkanSuaraScan}
                  onChange={(e) => handleChange('aktifkanSuaraScan', e.target.checked)}
                  className="w-4 h-4 accent-blue-600"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Identitas Sekolah */}
        <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-sm border-b border-slate-100 dark:border-slate-800 pb-3">
            <School className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <span>Identitas Sekolah (Header & Kop Laporan PDF)</span>
          </div>

          {/* Logo Sekolah Upload & Preview */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center gap-4">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={handleLogoFileUpload}
              className="hidden"
            />
            {formData.logoUrl ? (
              <img
                src={formData.logoUrl}
                alt="Pratinjau Logo Sekolah"
                className="w-16 h-16 rounded-2xl object-contain bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-1.5 shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <School className="w-8 h-8" />
              </div>
            )}
            <div className="flex-1 min-w-0 space-y-2">
              <div>
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Logo Sekolah
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tampil di samping nama aplikasi pada Terminal Tap RFID dan sidebar Admin.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (logoInputRef.current) {
                      logoInputRef.current.value = '';
                      logoInputRef.current.click();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{formData.logoUrl ? 'Ganti Logo' : 'Unggah Logo'}</span>
                </button>
                {formData.logoUrl && (
                  <button
                    type="button"
                    onClick={() => handleChange('logoUrl', '')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Logo</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nama Sekolah <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.namaSekolah}
                onChange={(e) => handleChange('namaSekolah', e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">NPSN</label>
              <input
                type="text"
                value={formData.npsn}
                onChange={(e) => handleChange('npsn', e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Alamat Lengkap</label>
              <input
                type="text"
                value={formData.alamatSekolah}
                onChange={(e) => handleChange('alamatSekolah', e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Telepon</label>
              <input
                type="text"
                value={formData.teleponSekolah}
                onChange={(e) => handleChange('teleponSekolah', e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Email</label>
              <input
                type="email"
                value={formData.emailSekolah}
                onChange={(e) => handleChange('emailSekolah', e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* Penandatangan & Periode */}
        <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-sm border-b border-slate-100 dark:border-slate-800 pb-3">
            <User className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <span>Operator & Penandatangan Laporan</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Nama Pengguna / Petugas</label>
              <input
                type="text"
                value={formData.namaPengguna}
                onChange={(e) => handleChange('namaPengguna', e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">NIP Pengguna</label>
              <input
                type="text"
                value={formData.nipPengguna}
                onChange={(e) => handleChange('nipPengguna', e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Nama Kepala Sekolah</label>
              <input
                type="text"
                value={formData.kepalaSekolah}
                onChange={(e) => handleChange('kepalaSekolah', e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">NIP Kepala Sekolah</label>
              <input
                type="text"
                value={formData.nipKepalaSekolah}
                onChange={(e) => handleChange('nipKepalaSekolah', e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* Periode Akademik */}
        <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-sm border-b border-slate-100 dark:border-slate-800 pb-3">
            <Calendar className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <span>Periode Akademik</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Tahun Ajaran</label>
              <input
                type="text"
                value={formData.tahunAjaran}
                onChange={(e) => handleChange('tahunAjaran', e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Semester</label>
              <select
                value={formData.semester}
                onChange={(e) => handleChange('semester', e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
              >
                <option value="Ganjil">Semester Ganjil</option>
                <option value="Genap">Semester Genap</option>
              </select>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
