import React, { useMemo, useState, useEffect } from 'react';
import {
  ClipboardCheck,
  Search,
  UserCheck,
  Calendar,
  FilePenLine,
  Trash2,
  Users,
  X,
  Lock,
  Unlock,
  LogOut,
  ShieldCheck,
  KeyRound,
  Eye,
  EyeOff,
  AlertCircle,
} from 'lucide-react';
import {
  AttendanceStatus,
  GuruMapel,
  Kelas,
  RfidAttendanceLog,
  Siswa,
  GasDatabaseInfo,
} from '../../types';
import { formatLocalDate, normalizeUid } from '../../services/gasDb';
import { M3Dialog } from '../common/M3Dialog';
import { STATUS_META } from './AbsensiView';

interface WaliKelasAbsensiViewProps {
  kelasList: Kelas[];
  siswaList: Siswa[];
  guruList: GuruMapel[];
  absensiList: RfidAttendanceLog[];
  gasInfo?: GasDatabaseInfo | null;
  isAdminMode?: boolean;
  onSaveLog: (log: RfidAttendanceLog) => Promise<void>;
  onDeleteLog: (id: string) => Promise<void>;
  onShowSnackbar: (message: string, type?: 'success' | 'error' | 'info') => void;
  /** True when rendered inside a kiosk overlay/modal */
  isModal?: boolean;
  onClose?: () => void;
}

interface WaliSession {
  namaGuru: string;
  nip: string;
  isAdminBypass?: boolean;
}

function normalizeNip(raw: string): string {
  return String(raw || '').replace(/\s+/g, '').trim().toLowerCase();
}

function isValidTeacherNip(raw: string): boolean {
  const norm = normalizeNip(raw);
  return norm.length >= 3 && norm !== '-';
}

function normalizeTeacherName(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTitlesAndHonorifics(raw: string): string {
  // Remove trailing academic titles after comma (e.g. ", S.Pd., M.Pd.")
  const beforeComma = String(raw || '').split(',')[0] || '';
  return beforeComma
    .toLowerCase()
    .replace(/^(bapak|bpk\.?|ibu|pak|bu|ustadz|ust\.?)\s+/i, '')
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isWaliKelasMatch(kelasWali: string, session: { namaGuru: string; nip: string }): boolean {
  const cleanKelasWali = normalizeTeacherName(kelasWali);
  if (!cleanKelasWali || cleanKelasWali === '-') return false;

  // 1. Exact name match
  if (cleanKelasWali === normalizeTeacherName(session.namaGuru)) {
    return true;
  }

  // 2. NIP match (in case Wali Kelas field stores NIP)
  if (isValidTeacherNip(session.nip) && normalizeNip(kelasWali) === normalizeNip(session.nip)) {
    return true;
  }

  // 3. Core name match without honorifics ("Ibu/Pak") or degree suffixes (", S.Pd.")
  const coreKelas = stripTitlesAndHonorifics(kelasWali);
  const coreGuru = stripTitlesAndHonorifics(session.namaGuru);
  return coreKelas.length >= 3 && coreGuru.length >= 3 && coreKelas === coreGuru;
}

const WALI_STATUS_OPTIONS: {
  status: AttendanceStatus;
  label: string;
  activeClass: string;
  idleClass: string;
}[] = [
  {
    status: 'I',
    label: 'Izin',
    activeClass: 'bg-amber-500 text-white border-amber-500 shadow-xs',
    idleClass:
      'bg-amber-50/70 text-amber-700 border-amber-200 hover:bg-amber-100 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-900',
  },
  {
    status: 'S',
    label: 'Sakit',
    activeClass: 'bg-sky-600 text-white border-sky-600 shadow-xs',
    idleClass:
      'bg-sky-50/70 text-sky-700 border-sky-200 hover:bg-sky-100 dark:bg-sky-950/30 dark:text-sky-300 dark:border-sky-900',
  },
  {
    status: 'A',
    label: 'Alpa',
    activeClass: 'bg-rose-600 text-white border-rose-600 shadow-xs',
    idleClass:
      'bg-rose-50/70 text-rose-700 border-rose-200 hover:bg-rose-100 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-900',
  },
  {
    status: 'D',
    label: 'Dispen',
    activeClass: 'bg-violet-600 text-white border-violet-600 shadow-xs',
    idleClass:
      'bg-violet-50/70 text-violet-700 border-violet-200 hover:bg-violet-100 dark:bg-violet-950/30 dark:text-violet-300 dark:border-violet-900',
  },
];

type FilterStatus = 'all' | 'belum' | 'I' | 'S' | 'A' | 'D' | 'hadir';

function buildKeteranganWithWali(rawNote: string, waliName: string): string {
  const cleanNote = rawNote.trim();
  const cleanWali = waliName.trim();
  if (!cleanWali) return cleanNote;
  const tag = `Wali Kelas: ${cleanWali}`;
  if (cleanNote.toLowerCase().includes('wali kelas:')) {
    return cleanNote;
  }
  return cleanNote ? `${cleanNote} (${tag})` : tag;
}

function stripWaliTag(rawNote: string): string {
  return rawNote
    .replace(/\s*\(Wali Kelas:[^)]*\)\s*/gi, '')
    .replace(/^Wali Kelas:[^)]*$/gi, '')
    .trim();
}

export const WaliKelasAbsensiView: React.FC<WaliKelasAbsensiViewProps> = ({
  kelasList,
  siswaList,
  guruList,
  absensiList,
  gasInfo,
  isAdminMode = false,
  onSaveLog,
  onDeleteLog,
  onShowSnackbar,
  isModal = false,
  onClose,
}) => {
  const todayStr = formatLocalDate();
  const [selectedKelasId, setSelectedKelasId] = useState<string>(() => kelasList[0]?.id || '');
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<FilterStatus>('all');

  // Password lock state (unlocked using Guru NIP)
  const [waliSession, setWaliSession] = useState<WaliSession | null>(null);
  const [nipInput, setNipInput] = useState<string>('');
  const [showNipPassword, setShowNipPassword] = useState<boolean>(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const isUnlocked = Boolean(waliSession);

  // Note / detailed editor modal
  const [editingStudent, setEditingStudent] = useState<Siswa | null>(null);
  const [editStatus, setEditStatus] = useState<AttendanceStatus>('I');
  const [editKeterangan, setEditKeterangan] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Confirmations
  const [deletingLog, setDeletingLog] = useState<RfidAttendanceLog | null>(null);
  const [isConfirmBulkAlpaOpen, setIsConfirmBulkAlpaOpen] = useState<boolean>(false);

  const validNipTeachers = useMemo(
    () => guruList.filter((g) => isValidTeacherNip(g.nip)),
    [guruList]
  );

  // When a homeroom teacher logs in via NIP, restrict visible classes to ONLY their assigned class(es)
  const visibleKelasList = useMemo(() => {
    if (waliSession && !waliSession.isAdminBypass) {
      return kelasList.filter((k) => isWaliKelasMatch(k.waliKelas, waliSession));
    }
    return kelasList;
  }, [kelasList, waliSession]);

  const selectedKelas = useMemo(
    () => visibleKelasList.find((k) => k.id === selectedKelasId) || null,
    [visibleKelasList, selectedKelasId]
  );

  // Ensure selected kelas stays strictly within visibleKelasList
  useEffect(() => {
    if (visibleKelasList.length === 0) {
      if (selectedKelasId !== '') setSelectedKelasId('');
    } else if (!selectedKelasId || !visibleKelasList.some((k) => k.id === selectedKelasId)) {
      setSelectedKelasId(visibleKelasList[0].id);
    }
  }, [visibleKelasList, selectedKelasId]);

  // Locked homeroom teacher name derived strictly from NIP login or registered class data
  const activeWaliNama = useMemo(() => {
    if (waliSession && !waliSession.isAdminBypass) {
      return waliSession.namaGuru;
    }
    return selectedKelas?.waliKelas || '';
  }, [waliSession, selectedKelas?.waliKelas]);

  const handleLockSession = () => {
    setWaliSession(null);
    setEditingStudent(null);
    setDeletingLog(null);
    setIsConfirmBulkAlpaOpen(false);
    setNipInput('');
    setShowNipPassword(false);
    setUnlockError(null);
    onShowSnackbar('Keluar dari sesi Wali Kelas. Kembali ke tampilan awal.', 'info');
    onClose?.();
  };

  const handleCloseModal = () => {
    setWaliSession(null);
    setNipInput('');
    setUnlockError(null);
    onClose?.();
  };

  const handleUnlockSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanedInput = normalizeNip(nipInput);
    if (!cleanedInput) {
      setUnlockError('Masukkan NIP guru terlebih dahulu.');
      return;
    }

    if (validNipTeachers.length === 0) {
      setUnlockError('Belum ada data guru dengan NIP yang terdaftar. Tambahkan NIP melalui menu Guru.');
      return;
    }

    const matchedGuru = validNipTeachers.find((g) => normalizeNip(g.nip) === cleanedInput);
    if (!matchedGuru) {
      setUnlockError('NIP tidak sesuai dengan data guru yang terdaftar.');
      return;
    }

    setWaliSession({
      namaGuru: matchedGuru.namaGuru,
      nip: matchedGuru.nip,
    });
    setNipInput('');
    setUnlockError(null);
    onShowSnackbar(`Login berhasil. Selamat datang, ${matchedGuru.namaGuru}.`, 'success');
  };

  const classStudents = useMemo(() => {
    if (!selectedKelasId) return [];
    return siswaList
      .filter((s) => s.statusAktif && s.kelasId === selectedKelasId)
      .sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap));
  }, [siswaList, selectedKelasId]);

  const dailyLogByStudentId = useMemo(() => {
    const map = new Map<string, RfidAttendanceLog>();
    absensiList.forEach((l) => {
      if (l.tanggal === selectedDate) {
        map.set(l.siswaId, l);
      }
    });
    return map;
  }, [absensiList, selectedDate]);

  const summary = useMemo(() => {
    let hadir = 0;
    let terlambat = 0;
    let izin = 0;
    let sakit = 0;
    let alpa = 0;
    let dispen = 0;
    let belum = 0;

    classStudents.forEach((s) => {
      const log = dailyLogByStudentId.get(s.id);
      if (!log) belum++;
      else if (log.status === 'H') hadir++;
      else if (log.status === 'T') terlambat++;
      else if (log.status === 'I') izin++;
      else if (log.status === 'S') sakit++;
      else if (log.status === 'A') alpa++;
      else if (log.status === 'D') dispen++;
    });

    return { hadir, terlambat, izin, sakit, alpa, dispen, belum, total: classStudents.length };
  }, [classStudents, dailyLogByStudentId]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return classStudents.filter((s) => {
      if (
        q &&
        !s.namaLengkap.toLowerCase().includes(q) &&
        !(s.nisn || '').toLowerCase().includes(q)
      ) {
        return false;
      }

      const log = dailyLogByStudentId.get(s.id);
      if (filterStatus === 'belum') return !log;
      if (filterStatus === 'hadir') return log?.status === 'H' || log?.status === 'T';
      if (filterStatus === 'I' || filterStatus === 'S' || filterStatus === 'A' || filterStatus === 'D') {
        return log?.status === filterStatus;
      }
      return true;
    });
  }, [classStudents, searchQuery, filterStatus, dailyLogByStudentId]);

  const upsertStudentStatus = async (
    siswa: Siswa,
    status: AttendanceStatus,
    noteText: string
  ) => {
    const existing = dailyLogByStudentId.get(siswa.id);
    const kelasNama = selectedKelas?.nama || '-';
    const isHadirGroup = status === 'H' || status === 'T';

    const log: RfidAttendanceLog = {
      id: existing?.id || `abs-${selectedDate}-${siswa.id}`,
      tanggal: selectedDate,
      waktuMasuk: isHadirGroup ? existing?.waktuMasuk || '' : '',
      waktuPulang: isHadirGroup ? existing?.waktuPulang || '' : '',
      rfidUid: normalizeUid(siswa.rfidUid || existing?.rfidUid || ''),
      siswaId: siswa.id,
      siswaNama: siswa.namaLengkap,
      siswaNisn: siswa.nisn || '',
      kelasId: siswa.kelasId,
      kelasNama,
      jenisKelamin: siswa.jenisKelamin,
      status,
      keterangan: buildKeteranganWithWali(noteText, activeWaliNama),
      sumber: 'Manual',
      updatedAt: Date.now(),
    };

    await onSaveLog(log);
  };

  const handleQuickMark = async (siswa: Siswa, status: AttendanceStatus) => {
    if (!isUnlocked) return;
    const existing = dailyLogByStudentId.get(siswa.id);
    // Keep existing clean note if teacher just switches category quickly
    const existingCleanNote = existing ? stripWaliTag(existing.keterangan) : '';
    try {
      await upsertStudentStatus(siswa, status, existingCleanNote);
      onShowSnackbar(
        `${siswa.namaLengkap} ditandai ${STATUS_META[status].label} (${selectedDate}).`,
        'success'
      );
    } catch (err) {
      onShowSnackbar(`Gagal menyimpan: ${String(err)}`, 'error');
    }
  };

  const openDetailEditor = (siswa: Siswa, preferredStatus?: AttendanceStatus) => {
    if (!isUnlocked) return;
    const existing = dailyLogByStudentId.get(siswa.id);
    setEditingStudent(siswa);
    setEditStatus(
      preferredStatus ||
        (existing && ['I', 'S', 'A', 'D'].includes(existing.status)
          ? existing.status
          : 'I')
    );
    setEditKeterangan(existing ? stripWaliTag(existing.keterangan) : '');
  };

  const handleSaveDetail = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!isUnlocked || !editingStudent) return;
    setIsSaving(true);
    try {
      await upsertStudentStatus(editingStudent, editStatus, editKeterangan);
      onShowSnackbar(
        `Kehadiran ${editingStudent.namaLengkap} disimpan sebagai ${STATUS_META[editStatus].label}.`,
        'success'
      );
      setEditingStudent(null);
    } catch (err) {
      onShowSnackbar(`Gagal menyimpan: ${String(err)}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!isUnlocked || !deletingLog) return;
    try {
      await onDeleteLog(deletingLog.id);
      onShowSnackbar(`Catatan ${deletingLog.siswaNama} dihapus.`, 'info');
    } catch (err) {
      onShowSnackbar(`Gagal menghapus: ${String(err)}`, 'error');
    } finally {
      setDeletingLog(null);
    }
  };

  const handleBulkMarkAlpa = async () => {
    if (!isUnlocked) return;
    const unmarked = classStudents.filter((s) => !dailyLogByStudentId.has(s.id));
    if (unmarked.length === 0) {
      setIsConfirmBulkAlpaOpen(false);
      onShowSnackbar('Semua siswa di kelas ini sudah memiliki catatan kehadiran.', 'info');
      return;
    }

    setIsSaving(true);
    try {
      for (const siswa of unmarked) {
        await upsertStudentStatus(siswa, 'A', 'Belum hadir tanpa keterangan');
      }
      onShowSnackbar(
        `${unmarked.length} siswa yang belum absen ditandai Alpa.`,
        'success'
      );
    } catch (err) {
      onShowSnackbar(`Sebagian data gagal disimpan: ${String(err)}`, 'error');
    } finally {
      setIsSaving(false);
      setIsConfirmBulkAlpaOpen(false);
    }
  };

  const content = (
    <div className={isModal ? 'space-y-4' : 'space-y-5 pb-24'}>
      {/* Header / Control Card */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-tight">
                Input Kehadiran Wali Kelas
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                Catat siswa <strong>Izin</strong>, <strong>Sakit</strong>, <strong>Alpa</strong>, atau{' '}
                <strong>Dispen</strong> · Otomatis tersinkronisasi{' '}
                {gasInfo ? `ke database (${gasInfo.label})` : 'di perangkat'}
              </p>
            </div>
          </div>

          {isModal && onClose && (
            <button
              type="button"
              onClick={handleCloseModal}
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              aria-label="Tutup panel Wali Kelas"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Active Wali Kelas Session Bar */}
        <div className="p-3.5 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                Wali Kelas Aktif · {waliSession?.namaGuru}
              </div>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300/90 font-mono">
                {waliSession?.isAdminBypass
                  ? 'Dibuka dengan akses Admin'
                  : `NIP: ${waliSession?.nip} · Kelas: ${
                      visibleKelasList.length > 0
                        ? visibleKelasList.map((k) => k.nama).join(', ')
                        : 'Belum ditugaskan'
                    }`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLockSession}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 text-xs font-semibold shrink-0 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>

        {/* Selectors */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {waliSession && !waliSession.isAdminBypass ? 'Kelas Anda' : 'Pilih Kelas'}
            </label>
            <select
              value={selectedKelasId}
              disabled={Boolean(waliSession && !waliSession.isAdminBypass && visibleKelasList.length <= 1)}
              onChange={(e) => setSelectedKelasId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-80 focus:outline-none focus:ring-2 focus:ring-violet-500"
            >
              {visibleKelasList.length === 0 ? (
                <option value="">
                  {waliSession && !waliSession.isAdminBypass
                    ? 'Tidak ada kelas yang diampu'
                    : 'Belum ada data kelas'}
                </option>
              ) : (
                visibleKelasList.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
              <UserCheck className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
              <span>Nama Wali Kelas</span>
            </label>
            <div
              title="Nama Wali Kelas terkunci otomatis sesuai data kelas / login NIP"
              className="w-full px-3 py-2 bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2 select-none"
            >
              <span className="truncate font-medium">
                {activeWaliNama || '-'}
              </span>
              <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
              <span>Tanggal Kehadiran</span>
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
            />
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
          {[
            { label: 'Hadir', value: summary.hadir, color: 'text-emerald-700 dark:text-emerald-300', bg: 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/60 dark:border-emerald-900/40' },
            { label: 'Terlambat', value: summary.terlambat, color: 'text-orange-700 dark:text-orange-300', bg: 'bg-orange-50/70 dark:bg-orange-950/30 border-orange-200/60 dark:border-orange-900/40' },
            { label: 'Izin', value: summary.izin, color: 'text-amber-700 dark:text-amber-300', bg: 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/60 dark:border-amber-900/40' },
            { label: 'Sakit', value: summary.sakit, color: 'text-sky-700 dark:text-sky-300', bg: 'bg-sky-50/70 dark:bg-sky-950/30 border-sky-200/60 dark:border-sky-900/40' },
            { label: 'Alpa', value: summary.alpa, color: 'text-rose-700 dark:text-rose-300', bg: 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200/60 dark:border-rose-900/40' },
            { label: 'Dispen', value: summary.dispen, color: 'text-violet-700 dark:text-violet-300', bg: 'bg-violet-50/70 dark:bg-violet-950/30 border-violet-200/60 dark:border-violet-900/40' },
            { label: 'Belum', value: summary.belum, color: 'text-slate-700 dark:text-slate-300', bg: 'bg-slate-100/80 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700' },
          ].map((item) => (
            <div
              key={item.label}
              className={`px-2 py-2 rounded-xl border text-center ${item.bg}`}
            >
              <div className={`text-base sm:text-lg font-extrabold tabular-nums ${item.color}`}>
                {item.value}
              </div>
              <div className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {item.label}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Filter & Bulk Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: `Semua (${summary.total})` },
            { id: 'belum', label: `Belum (${summary.belum})` },
            { id: 'I', label: `Izin (${summary.izin})` },
            { id: 'S', label: `Sakit (${summary.sakit})` },
            { id: 'A', label: `Alpa (${summary.alpa})` },
            { id: 'D', label: `Dispen (${summary.dispen})` },
            { id: 'hadir', label: `Hadir/T (${summary.hadir + summary.terlambat})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterStatus(f.id as FilterStatus)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                filterStatus === f.id
                  ? 'bg-violet-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-52">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari siswa / NISN..."
              className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
            />
          </div>
          {summary.belum > 0 && (
            <button
              type="button"
              onClick={() => setIsConfirmBulkAlpaOpen(true)}
              className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors"
            >
              Tandai Belum → Alpa
            </button>
          )}
        </div>
      </div>

      {/* Student List */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {visibleKelasList.length === 0 ? (
          <div className="text-center py-12 px-4 text-xs text-slate-500">
            <Users className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            {waliSession && !waliSession.isAdminBypass ? (
              <>
                <p className="font-semibold text-slate-700 dark:text-slate-300">
                  Belum ada kelas yang ditugaskan untuk {waliSession.namaGuru}
                </p>
                <p className="mt-1 max-w-md mx-auto">
                  Pastikan kolom <strong>Wali Kelas</strong> pada menu <strong>Kelas</strong> sudah diisi sesuai nama guru ini agar data kelas tampil setelah login NIP.
                </p>
              </>
            ) : (
              <>
                <p className="font-semibold text-slate-700 dark:text-slate-300">
                  Belum ada data kelas terdaftar
                </p>
                <p className="mt-1">Tambahkan data kelas dan siswa terlebih dahulu melalui menu Admin.</p>
              </>
            )}
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="text-center py-10 px-4 text-xs text-slate-500">
            {classStudents.length === 0
              ? 'Belum ada siswa aktif di kelas ini.'
              : 'Tidak ada siswa yang sesuai dengan pencarian atau filter.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredStudents.map((siswa, idx) => {
              const log = dailyLogByStudentId.get(siswa.id);
              const isNonPresent =
                log && ['I', 'S', 'A', 'D'].includes(log.status);

              return (
                <div
                  key={siswa.id}
                  className="p-3.5 sm:px-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="text-[11px] font-mono text-slate-400 w-5 pt-0.5 text-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {siswa.namaLengkap}
                        </span>
                        {log ? (
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${STATUS_META[log.status].className}`}
                          >
                            {STATUS_META[log.status].label}
                            {log.waktuMasuk ? ` · ${log.waktuMasuk}` : ''}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md border text-[10px] font-medium bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700">
                            Belum Absen
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {siswa.jenisKelamin} · NISN {siswa.nisn || '-'}
                        {log?.keterangan ? ` · ${log.keterangan}` : ''}
                      </div>
                    </div>
                  </div>

                  {/* Quick Wali Kelas Status Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5 pl-8 lg:pl-0 shrink-0">
                    {WALI_STATUS_OPTIONS.map((opt) => {
                      const isActive = log?.status === opt.status;
                      return (
                        <button
                          key={opt.status}
                          type="button"
                          onClick={() => handleQuickMark(siswa, opt.status)}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all active:scale-95 ${
                            isActive ? opt.activeClass : opt.idleClass
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => openDetailEditor(siswa)}
                      title="Isi keterangan / alasan kehadiran"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors"
                    >
                      <FilePenLine className="w-3.5 h-3.5" />
                      <span>Keterangan</span>
                    </button>

                    {isNonPresent && log && (
                      <button
                        type="button"
                        onClick={() => setDeletingLog(log)}
                        title="Hapus catatan kehadiran ini"
                        className="w-8 h-8 rounded-xl flex items-center justify-center text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Detailed Note Editor Dialog */}
      {editingStudent && (
        <M3Dialog
          isOpen={true}
          onClose={() => setEditingStudent(null)}
          title="Isi Kehadiran & Keterangan"
          subtitle={`${editingStudent.namaLengkap} · ${selectedKelas?.nama || '-'} · ${selectedDate}`}
          confirmLabel={isSaving ? 'Menyimpan...' : 'Simpan Kehadiran'}
          onConfirm={handleSaveDetail}
          isConfirmDisabled={isSaving}
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Pilih Status Kehadiran
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {WALI_STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.status}
                    type="button"
                    onClick={() => setEditStatus(opt.status)}
                    className={`py-2.5 rounded-xl border font-bold transition-all ${
                      editStatus === opt.status ? opt.activeClass : opt.idleClass
                    }`}
                  >
                    {opt.label} ({opt.status})
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Alasan / Keterangan
              </label>
              <textarea
                rows={3}
                value={editKeterangan}
                onChange={(e) => setEditKeterangan(e.target.value)}
                placeholder={
                  editStatus === 'S'
                    ? 'Contoh: Demam, ada surat keterangan dokter...'
                    : editStatus === 'I'
                    ? 'Contoh: Acara keluarga di luar kota...'
                    : editStatus === 'D'
                    ? 'Contoh: Dispen mengikuti lomba OSN / kegiatan OSIS...'
                    : 'Contoh: Tidak hadir tanpa keterangan...'
                }
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div className="p-3 rounded-xl bg-violet-50/70 dark:bg-violet-950/30 border border-violet-200/70 dark:border-violet-900/50 text-[11px] text-violet-800 dark:text-violet-200">
              Dicatat oleh:{' '}
              <strong>
                {activeWaliNama.trim() || 'Wali Kelas (belum diisi di data kelas)'}
              </strong>{' '}
              · Tanggal <strong>{selectedDate}</strong>.
            </div>
          </div>
        </M3Dialog>
      )}

      {/* Delete Confirmation */}
      <M3Dialog
        isOpen={Boolean(deletingLog)}
        onClose={() => setDeletingLog(null)}
        title="Hapus Catatan Kehadiran?"
        subtitle={deletingLog ? `${deletingLog.siswaNama} · ${selectedDate}` : ''}
        confirmLabel="Hapus"
        isDestructive={true}
        onConfirm={handleConfirmDelete}
        maxWidth="sm"
      >
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Catatan status{' '}
          <strong>{deletingLog ? STATUS_META[deletingLog.status].label : ''}</strong> milik siswa ini
          akan dihapus dari tanggal {selectedDate}.
        </p>
      </M3Dialog>

      {/* Bulk Mark Unmarked as Alpa Confirmation */}
      <M3Dialog
        isOpen={isConfirmBulkAlpaOpen}
        onClose={() => setIsConfirmBulkAlpaOpen(false)}
        title="Tandai Semua Belum Absen sebagai Alpa?"
        subtitle={`${selectedKelas?.nama || ''} · ${selectedDate}`}
        confirmLabel={isSaving ? 'Menyimpan...' : `Tandai ${summary.belum} Siswa Alpa`}
        isDestructive={true}
        onConfirm={handleBulkMarkAlpa}
        isConfirmDisabled={isSaving}
        maxWidth="sm"
      >
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Sebanyak <strong>{summary.belum} siswa</strong> di kelas ini yang belum memiliki catatan
          pada tanggal <strong>{selectedDate}</strong> akan otomatis ditandai sebagai{' '}
          <strong>Alpa</strong> dan disinkronkan ke database.
        </p>
      </M3Dialog>
    </div>
  );

  // AdminLoginDialog-style NIP Login Form
  const loginFormBody = (
    <form onSubmit={handleUnlockSubmit} className="space-y-4">
      {unlockError && (
        <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{unlockError}</span>
        </div>
      )}

      {validNipTeachers.length === 0 && (
        <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Belum ada guru dengan NIP valid pada menu <strong>Guru</strong>. Admin perlu menambahkan NIP guru terlebih dahulu.
          </span>
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
          NIP Wali Kelas / Guru
        </label>
        <div className="relative">
          <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type={showNipPassword ? 'text' : 'password'}
            autoFocus
            autoComplete="off"
            value={nipInput}
            onChange={(e) => {
              setNipInput(e.target.value);
              if (unlockError) setUnlockError(null);
            }}
            placeholder="Masukkan NIP guru..."
            className="w-full pl-10 pr-10 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="button"
            onClick={() => setShowNipPassword((prev) => !prev)}
            aria-label={showNipPassword ? 'Sembunyikan NIP' : 'Lihat NIP'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            {showNipPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="p-3 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/50 text-[11px] text-blue-800 dark:text-blue-200 leading-relaxed">
        Masukkan <strong>NIP</strong> yang terdaftar pada data Guru untuk membuka daftar siswa di kelas Anda.
      </div>

      {isAdminMode && (
        <button
          type="button"
          onClick={() => {
            setWaliSession({
              namaGuru: selectedKelas?.waliKelas || 'Admin SIHAD',
              nip: '-',
              isAdminBypass: true,
            });
            setUnlockError(null);
            onShowSnackbar('Input Wali Kelas dibuka menggunakan akses Admin.', 'info');
          }}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
        >
          <Unlock className="w-3.5 h-3.5" />
          <span>Buka dengan Akses Admin</span>
        </button>
      )}

      <button type="submit" className="hidden" aria-hidden="true" />
    </form>
  );

  // Before NIP login: show AdminLoginDialog-style gate ONLY (no student data revealed yet)
  if (!isUnlocked) {
    if (isModal) {
      return (
        <M3Dialog
          isOpen={true}
          onClose={handleCloseModal}
          title="Login Wali Kelas"
          subtitle="Masuk dengan data NIP guru untuk mengedit kehadiran siswa"
          confirmLabel="Masuk Wali Kelas"
          cancelLabel="Batal"
          onConfirm={() => handleUnlockSubmit()}
          isConfirmDisabled={!nipInput.trim()}
          maxWidth="sm"
        >
          {loginFormBody}
        </M3Dialog>
      );
    }

    return (
      <div className="min-h-[60vh] flex items-center justify-center p-4 pb-24">
        <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-xl border border-slate-200 dark:border-slate-800 space-y-5">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
              Login Wali Kelas
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Masuk dengan data NIP guru untuk mengedit kehadiran siswa
            </p>
          </div>
          {loginFormBody}
          <button
            type="button"
            disabled={!nipInput.trim()}
            onClick={() => handleUnlockSubmit()}
            className="w-full py-2.5 px-5 rounded-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:pointer-events-none text-white text-xs font-semibold shadow-sm transition-all"
          >
            Masuk Wali Kelas
          </button>
        </div>
      </div>
    );
  }

  if (isModal) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-3 sm:p-6">
        <div className="w-full max-w-5xl bg-slate-50 dark:bg-slate-950 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-4 sm:p-6 my-auto max-h-[92vh] overflow-y-auto">
          {content}
        </div>
      </div>
    );
  }

  return content;
};
