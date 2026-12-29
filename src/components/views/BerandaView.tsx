import React from 'react';
import {
  School,
  Users,
  GraduationCap,
  CreditCard,
  Calendar,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  ArrowRight,
  LogOut,
  FileSpreadsheet,
  TrendingUp,
  ClipboardCheck,
} from 'lucide-react';
import {
  ActiveTab,
  AppSettings,
  GuruMapel,
  Kelas,
  RfidAttendanceLog,
  Siswa,
  GasDatabaseInfo,
} from '../../types';
import { formatLocalDate } from '../../services/gasDb';
import { STATUS_META } from './AbsensiView';

interface BerandaViewProps {
  settings: AppSettings;
  gasInfo?: GasDatabaseInfo | null;
  kelasList: Kelas[];
  siswaList: Siswa[];
  guruList: GuruMapel[];
  absensiList: RfidAttendanceLog[];
  onNavigate: (tab: ActiveTab) => void;
}

export const BerandaView: React.FC<BerandaViewProps> = ({
  settings,
  gasInfo,
  kelasList,
  siswaList,
  guruList,
  absensiList,
  onNavigate,
}) => {
  const todayStr = formatLocalDate();
  const todayLogs = absensiList.filter((l) => l.tanggal === todayStr);

  let todayHadir = 0;
  let todayTerlambat = 0;
  let todayIzin = 0;
  let todaySakit = 0;
  let todayAlpa = 0;
  let todayDispen = 0;
  let todayPulang = 0;

  todayLogs.forEach((l) => {
    if (l.status === 'H') todayHadir++;
    else if (l.status === 'T') todayTerlambat++;
    else if (l.status === 'I') todayIzin++;
    else if (l.status === 'S') todaySakit++;
    else if (l.status === 'A') todayAlpa++;
    else if (l.status === 'D') todayDispen++;
    if (l.waktuPulang) todayPulang++;
  });

  const totalPresent = todayHadir + todayTerlambat + todayDispen;
  const totalRecorded = todayLogs.length;
  const attendanceRate = totalRecorded > 0 ? (totalPresent / totalRecorded) * 100 : 0;
  const registeredCards = siswaList.filter((s) => Boolean(s.rfidUid)).length;

  const formattedToday = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-6 pb-20">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-700 p-6 text-white">
        <div className="relative z-10">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs text-blue-100">
            <span>
              {settings.tahunAjaran} · Semester {settings.semester} · Batas masuk {settings.jamBatasMasuk || '07:15'}
            </span>
            <span className="inline-flex items-center gap-1.5 text-white font-medium">
              <Calendar className="w-3.5 h-3.5" />
              {formattedToday}
            </span>
          </div>

          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
            Selamat Datang, {settings.namaPengguna}
          </h2>
          <p className="text-xs sm:text-sm text-blue-100 max-w-2xl mt-1">
            {settings.namaSekolah} · Data absensi kartu RFID dan NIS tersinkron otomatis.
          </p>

          <div className="flex flex-wrap items-center gap-2.5 mt-5">
            <button
              onClick={() => onNavigate('absensi')}
              className="flex items-center gap-2 px-4 py-2.5 bg-white text-blue-700 rounded-xl text-xs sm:text-sm font-bold hover:bg-blue-50 active:scale-95 transition-all"
            >
              <CreditCard className="w-4 h-4" />
              <span>Buka Terminal Tap RFID</span>
            </button>
            <button
              onClick={() => onNavigate('wali_kelas')}
              className="flex items-center gap-2 px-4 py-2.5 bg-blue-800/60 hover:bg-blue-800/80 text-white rounded-xl text-xs sm:text-sm font-semibold border border-white/20 active:scale-95 transition-all"
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>Input Wali Kelas</span>
            </button>
            <button
              onClick={() => onNavigate('rekap')}
              className="flex items-center gap-2 px-4 py-2.5 bg-blue-800/60 hover:bg-blue-800/80 text-white rounded-xl text-xs sm:text-sm font-semibold border border-white/20 active:scale-95 transition-all"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Rekap & Ekspor</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Key Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div
          onClick={() => onNavigate('kelas')}
          className="cursor-pointer group p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 transition-all"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <School className="w-5 h-5" />
            </div>
            <span className="text-[11px] font-semibold text-slate-400 group-hover:text-blue-600 flex items-center">
              Kelola <ArrowRight className="w-3 h-3 ml-0.5" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {kelasList.length}
          </div>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
            Kelas Terdaftar
          </div>
        </div>

        <div
          onClick={() => onNavigate('siswa')}
          className="cursor-pointer group p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 transition-all"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <span className="text-[11px] font-semibold text-slate-400 group-hover:text-indigo-600 flex items-center">
              Kelola <ArrowRight className="w-3 h-3 ml-0.5" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {siswaList.length}
          </div>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
            Siswa · {registeredCards} Punya Kartu
          </div>
        </div>

        <div
          onClick={() => onNavigate('guru')}
          className="cursor-pointer group p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-violet-300 dark:hover:border-violet-700 transition-all"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400 flex items-center justify-center">
              <GraduationCap className="w-5 h-5" />
            </div>
            <span className="text-[11px] font-semibold text-slate-400 group-hover:text-violet-600 flex items-center">
              Kelola <ArrowRight className="w-3 h-3 ml-0.5" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {guruList.length}
          </div>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
            Guru & Mapel
          </div>
        </div>

        <div
          onClick={() => onNavigate('absensi')}
          className="cursor-pointer group p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 transition-all"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CreditCard className="w-5 h-5" />
            </div>
            <span className="text-[11px] font-semibold text-slate-400 group-hover:text-emerald-600 flex items-center">
              Tap RFID <ArrowRight className="w-3 h-3 ml-0.5" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {todayLogs.length}
          </div>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
            Absensi Hari Ini
          </div>
        </div>
      </div>

      {/* Ringkasan Kehadiran Hari Ini */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Ringkasan Tap RFID Hari Ini
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {todayLogs.length > 0
                ? `${todayLogs.length} siswa tercatat · ${todayPulang} sudah tap pulang`
                : 'Belum ada siswa yang tap kartu hari ini.'}
            </p>
          </div>
          {totalRecorded > 0 && (
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              <TrendingUp className="w-4 h-4" />
              <span>{attendanceRate.toFixed(1)}% Hadir, Terlambat & Dispen</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-900/40">
            <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 text-xs font-bold mb-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Hadir</span>
            </div>
            <div className="text-2xl font-extrabold text-emerald-800 dark:text-emerald-200 tabular-nums">
              {todayHadir}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-orange-50/70 dark:bg-orange-950/30 border border-orange-200/60 dark:border-orange-900/40">
            <div className="flex items-center gap-1.5 text-orange-700 dark:text-orange-300 text-xs font-bold mb-1">
              <Clock className="w-3.5 h-3.5" />
              <span>Terlambat</span>
            </div>
            <div className="text-2xl font-extrabold text-orange-800 dark:text-orange-200 tabular-nums">
              {todayTerlambat}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/60 dark:border-indigo-900/40">
            <div className="flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300 text-xs font-bold mb-1">
              <LogOut className="w-3.5 h-3.5" />
              <span>Pulang</span>
            </div>
            <div className="text-2xl font-extrabold text-indigo-800 dark:text-indigo-200 tabular-nums">
              {todayPulang}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-900/40">
            <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300 text-xs font-bold mb-1">
              <Clock className="w-3.5 h-3.5" />
              <span>Izin</span>
            </div>
            <div className="text-2xl font-extrabold text-amber-800 dark:text-amber-200 tabular-nums">
              {todayIzin}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/60 dark:border-sky-900/40">
            <div className="flex items-center gap-1.5 text-sky-700 dark:text-sky-300 text-xs font-bold mb-1">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Sakit</span>
            </div>
            <div className="text-2xl font-extrabold text-sky-800 dark:text-sky-200 tabular-nums">
              {todaySakit}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/60 dark:border-rose-900/40">
            <div className="flex items-center gap-1.5 text-rose-700 dark:text-rose-300 text-xs font-bold mb-1">
              <XCircle className="w-3.5 h-3.5" />
              <span>Alpa</span>
            </div>
            <div className="text-2xl font-extrabold text-rose-800 dark:text-rose-200 tabular-nums">
              {todayAlpa}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-violet-50/70 dark:bg-violet-950/30 border border-violet-200/60 dark:border-violet-900/40">
            <div className="flex items-center gap-1.5 text-violet-700 dark:text-violet-300 text-xs font-bold mb-1">
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Dispen</span>
            </div>
            <div className="text-2xl font-extrabold text-violet-800 dark:text-violet-200 tabular-nums">
              {todayDispen}
            </div>
          </div>
        </div>
      </div>

      {/* Latest Tap Stream */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Aktivitas Tap Kartu Terbaru
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {gasInfo
                ? <>Catatan terbaru tersinkronisasi dengan database (<span className="font-semibold">{gasInfo.label}</span>)</>
                : 'Catatan tap kartu terbaru yang tersimpan di perangkat'}
            </p>
          </div>
          <button
            onClick={() => onNavigate('absensi')}
            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center"
          >
            Terminal RFID <ArrowRight className="w-3.5 h-3.5 ml-1" />
          </button>
        </div>

        {absensiList.length === 0 ? (
          <div className="text-center py-8 px-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40">
            <CreditCard className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Belum ada catatan absensi RFID
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
              Tambahkan kelas dan siswa dengan UID kartu RFID, lalu mulai pindai pada Terminal Tap RFID.
            </p>
            <button
              onClick={() => onNavigate(kelasList.length === 0 ? 'kelas' : siswaList.length === 0 ? 'siswa' : 'absensi')}
              className="mt-3 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold"
            >
              {kelasList.length === 0
                ? 'Tambah Kelas Pertama'
                : siswaList.length === 0
                ? 'Tambah Siswa & Kartu'
                : 'Buka Terminal Tap RFID'}
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {absensiList.slice(0, 8).map((log) => (
              <div key={log.id} className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {log.siswaNama}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {log.kelasNama} · {log.tanggal} · <span className="font-mono">{log.rfidUid || log.sumber}</span>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs tabular-nums">
                  <span className="font-mono text-slate-600 dark:text-slate-300">
                    {log.waktuMasuk || '-'} → {log.waktuPulang || '-'}
                  </span>
                  <span className={`px-2 py-0.5 rounded-md font-semibold border ${STATUS_META[log.status].className}`}>
                    {STATUS_META[log.status].label}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
