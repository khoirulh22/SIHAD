import React, { useState, useRef } from 'react';
import {
  Download,
  Upload,
  FileCheck,
  AlertTriangle,
  ShieldCheck,
  Server,
} from 'lucide-react';
import {
  AppSettings,
  DatabaseBackup,
  GasDatabaseInfo,
  GuruMapel,
  Kelas,
  RfidAttendanceLog,
  Siswa,
} from '../../types';
import { buildBackupFromState } from '../../services/gasDb';
import { M3Dialog } from '../common/M3Dialog';

interface BackupRestoreViewProps {
  settings: AppSettings;
  gasInfo?: GasDatabaseInfo | null;
  kelasList: Kelas[];
  siswaList: Siswa[];
  guruList: GuruMapel[];
  absensiList: RfidAttendanceLog[];
  onRestoreDatabase: (backup: DatabaseBackup) => Promise<void>;
  onShowSnackbar: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const BackupRestoreView: React.FC<BackupRestoreViewProps> = ({
  settings,
  gasInfo,
  kelasList,
  siswaList,
  guruList,
  absensiList,
  onRestoreDatabase,
  onShowSnackbar,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingBackup, setPendingBackup] = useState<DatabaseBackup | null>(null);
  const [isRestoreConfirmOpen, setIsRestoreConfirmOpen] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);

  const handleExportBackup = () => {
    try {
      const backup = buildBackupFromState(
        settings,
        kelasList,
        siswaList,
        guruList,
        absensiList,
        gasInfo?.url
      );
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const d = new Date();
      const dateTag = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const filename = `SIHAD_RFID_Backup_${dateTag}.eabsensi`;

      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      onShowSnackbar(`Cadangan diekspor: ${filename}`, 'success');
    } catch (err) {
      onShowSnackbar('Gagal mengekspor cadangan: ' + String(err), 'error');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(String(event.target?.result || '')) as DatabaseBackup;
        if (!parsed || !parsed.data || !Array.isArray(parsed.data.kelas) || !Array.isArray(parsed.data.siswa)) {
          throw new Error('Struktur berkas cadangan tidak sesuai format SIHAD.');
        }
        setPendingBackup(parsed);
        setIsRestoreConfirmOpen(true);
      } catch (err) {
        onShowSnackbar(err instanceof Error ? err.message : 'File backup tidak valid.', 'error');
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmRestore = async () => {
    if (!pendingBackup) return;
    setIsRestoring(true);
    try {
      await onRestoreDatabase(pendingBackup);
      onShowSnackbar(
        gasInfo
          ? 'Seluruh data backup berhasil dipulihkan ke perangkat dan database PostgreSQL.'
          : 'Seluruh data backup berhasil dipulihkan ke perangkat.',
        'success'
      );
      setIsRestoreConfirmOpen(false);
      setPendingBackup(null);
    } catch (err) {
      onShowSnackbar(err instanceof Error ? err.message : 'Gagal memulihkan data backup.', 'error');
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="space-y-6 pb-24">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.eabsensi"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Info Banner */}
      <div className="p-5 rounded-3xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/60 flex items-start gap-3.5">
        <ShieldCheck className="w-6 h-6 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
        <div className="text-xs text-blue-900 dark:text-blue-200 space-y-1">
          <p className="font-bold text-sm">
            {gasInfo ? 'Cadangan Ekstra untuk Database PostgreSQL' : 'Backup & Restore Data SIHAD'}
          </p>
          <p className="text-blue-800/90 dark:text-blue-300 leading-relaxed">
            {gasInfo ? (
              <>
                Database Anda tersinkronisasi otomatis ke <strong>{gasInfo.label}</strong>. Gunakan halaman ini untuk mengunduh salinan arsip lokal (.eabsensi) atau memulihkan snapshot ke database.
              </>
            ) : (
              <>
                Unduh arsip lokal (.eabsensi) untuk memindahkan atau mengamankan data kelas, siswa, guru, dan log presensi RFID. Anda juga dapat memulihkan cadangan kapan saja.
              </>
            )}
          </p>
        </div>
      </div>

      {/* Snapshot Summary */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Server className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {gasInfo ? `Database: ${gasInfo.label}` : 'Ringkasan Database Lokal'}
            </h3>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800">
            <span className="text-[11px] text-slate-500">Kelas</span>
            <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">{kelasList.length}</div>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800">
            <span className="text-[11px] text-slate-500">Siswa (RFID)</span>
            <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">{siswaList.length}</div>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800">
            <span className="text-[11px] text-slate-500">Guru & Mapel</span>
            <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">{guruList.length}</div>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800">
            <span className="text-[11px] text-slate-500">Log Absensi RFID</span>
            <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">{absensiList.length}</div>
          </div>
        </div>
      </div>

      {/* Export / Restore Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
          <div>
            <div className="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-3">
              <Download className="w-6 h-6" />
            </div>
            <h4 className="text-base font-bold text-slate-900 dark:text-white">Unduh Snapshot Backup</h4>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Mengekspor seluruh data (Pengaturan, Kelas, Siswa + UID RFID, GuruMapel, dan AbsensiRFID) ke file arsip lokal.
            </p>
          </div>
          <button
            onClick={handleExportBackup}
            className="mt-6 w-full flex items-center justify-center gap-2 py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-bold"
          >
            <Download className="w-4 h-4" />
            <span>Ekspor File .eabsensi</span>
          </button>
        </div>

        <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
          <div>
            <div className="w-12 h-12 rounded-2xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-3">
              <Upload className="w-6 h-6" />
            </div>
            <h4 className="text-base font-bold text-slate-900 dark:text-white">
              {gasInfo ? 'Pulihkan ke Database PostgreSQL' : 'Pulihkan Data Backup'}
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Pilih file .eabsensi atau .json. Sistem memvalidasi isi file dan meminta konfirmasi sebelum menimpa data aktif.
            </p>
          </div>
          <button
            onClick={() => {
              if (fileInputRef.current) {
                fileInputRef.current.value = '';
                fileInputRef.current.click();
              }
            }}
            className="mt-6 w-full flex items-center justify-center gap-2 py-3 px-4 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white rounded-xl text-xs sm:text-sm font-bold"
          >
            <Upload className="w-4 h-4" />
            <span>Pilih File Backup</span>
          </button>
        </div>
      </div>

      {pendingBackup && (
        <M3Dialog
          isOpen={isRestoreConfirmOpen}
          onClose={() => {
            setIsRestoreConfirmOpen(false);
            setPendingBackup(null);
          }}
          title={gasInfo ? 'Timpa Database PostgreSQL dengan Backup?' : 'Pulihkan Data dari File Backup?'}
          subtitle={gasInfo ? `Target: ${gasInfo.label}` : 'Target: Penyimpanan Lokal Perangkat'}
          confirmLabel={isRestoring ? 'Memulihkan...' : 'Ya, Timpa & Pulihkan'}
          cancelLabel="Batal"
          onConfirm={handleConfirmRestore}
          isDestructive
          isConfirmDisabled={isRestoring}
          maxWidth="md"
        >
          <div className="space-y-3 text-xs">
            <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200">
              <FileCheck className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <p className="font-bold">Struktur File Valid</p>
                <p className="text-[11px] opacity-90">
                  Diekspor: {new Date(pendingBackup.timestamp).toLocaleString('id-ID')}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-800 grid grid-cols-2 gap-2 text-[11px]">
              <div>Kelas: <strong>{pendingBackup.data.kelas.length}</strong></div>
              <div>Siswa: <strong>{pendingBackup.data.siswa.length}</strong></div>
              <div>Guru/Mapel: <strong>{pendingBackup.data.guruMapel?.length || 0}</strong></div>
              <div>Log RFID: <strong>{pendingBackup.data.absensiRfid?.length || 0}</strong></div>
            </div>

            <div className="flex items-start gap-2 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                {gasInfo ? (
                  <>
                    Seluruh data Pengaturan, Kelas, Siswa, Guru &amp; Mapel, dan Absensi RFID di <strong>{gasInfo.label}</strong> serta perangkat ini akan digantikan.
                  </>
                ) : (
                  'Seluruh data Pengaturan, Kelas, Siswa, Guru/Mapel, dan Log Presensi RFID pada perangkat ini akan digantikan.'
                )}
              </span>
            </div>
          </div>
        </M3Dialog>
      )}
    </div>
  );
};
