import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  CreditCard,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  LogOut,
  Volume2,
  VolumeX,
  Nfc,
  Edit2,
  Trash2,
  UserPlus,
  Zap,
  ShieldAlert,
  RefreshCw,
  Hash,
  UserCheck,
} from 'lucide-react';
import {
  AppSettings,
  AttendanceSource,
  AttendanceStatus,
  Kelas,
  RfidAttendanceLog,
  Siswa,
  GasDatabaseInfo,
  TapMode,
} from '../../types';
import {
  formatLocalDate,
  formatLocalTime,
  normalizeUid,
} from '../../services/gasDb';
import { playScanSound } from '../../utils/sound';
import { M3Dialog, M3ConfirmDeleteDialog } from '../common/M3Dialog';

interface NdefReadingEvent extends Event {
  serialNumber?: string;
}

interface NdefReaderLike {
  scan: () => Promise<void>;
  onreading: ((event: NdefReadingEvent) => void) | null;
  onreadingerror: (() => void) | null;
}

interface AbsensiViewProps {
  settings: AppSettings;
  gasInfo?: GasDatabaseInfo | null;
  kelasList: Kelas[];
  siswaList: Siswa[];
  absensiList: RfidAttendanceLog[];
  isAdminMode?: boolean;
  onSaveLog: (log: RfidAttendanceLog) => Promise<void>;
  onDeleteLog: (logId: string) => Promise<void>;
  onBindCardToStudent?: (student: Siswa, uid: string) => Promise<void>;
  onOpenNewStudentWithUid?: (uid: string) => void;
  onToggleSound: () => Promise<void>;
  onShowSnackbar: (message: string, type?: 'success' | 'error' | 'info') => void;
}

interface ScanFeedback {
  kind: 'success' | 'late' | 'checkout' | 'warning' | 'error';
  title: string;
  subtitle: string;
  uid: string;
  time: string;
  studentName?: string;
  kelasName?: string;
  statusLabel?: string;
}

export const STATUS_META: Record<
  AttendanceStatus,
  { label: string; short: string; className: string }
> = {
  H: {
    label: 'Hadir',
    short: 'H',
    className:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900',
  },
  T: {
    label: 'Terlambat',
    short: 'T',
    className:
      'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-900',
  },
  I: {
    label: 'Izin',
    short: 'I',
    className:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900',
  },
  S: {
    label: 'Sakit',
    short: 'S',
    className:
      'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900',
  },
  A: {
    label: 'Alpa',
    short: 'A',
    className:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900',
  },
  D: {
    label: 'Dispen',
    short: 'D',
    className:
      'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-900',
  },
};

export const AbsensiView: React.FC<AbsensiViewProps> = ({
  settings,
  gasInfo,
  kelasList,
  siswaList,
  absensiList,
  isAdminMode = true,
  onSaveLog,
  onDeleteLog,
  onBindCardToStudent,
  onOpenNewStudentWithUid,
  onToggleSound,
  onShowSnackbar,
}) => {
  const storageLabel = gasInfo ? `Server GAS (${gasInfo.label})` : 'Penyimpanan Lokal Perangkat';
  const todayStr = formatLocalDate();
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [tapMode] = useState<TapMode>('auto');
  const [subTab, setSubTab] = useState<'terminal' | 'manual' | 'riwayat'>('terminal');
  const [clock, setClock] = useState<string>(formatLocalTime());

  // Reader input state
  const [terminalMode, setTerminalMode] = useState<'rfid' | 'nis'>('rfid');
  const [uidInput, setUidInput] = useState('');
  const uidInputRef = useRef<HTMLInputElement>(null);
  const [nisInput, setNisInput] = useState('');
  const nisInputRef = useRef<HTMLInputElement>(null);
  const autoSubmitTimerRef = useRef<number | null>(null);
  const lastKeyTimeRef = useRef<number>(0);
  const burstCountRef = useRef<number>(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [nfcStatus, setNfcStatus] = useState<'idle' | 'scanning' | 'unsupported' | 'error'>('idle');
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);

  // Auto-save scanned cards directly without requiring clicks or confirmation dialogs
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(true);
  const [showAutoSaveConfirm, setShowAutoSaveConfirm] = useState(false);
  const [pendingTapConfirm, setPendingTapConfirm] = useState<{
    log: RfidAttendanceLog;
    actionLabel: string;
    studentName: string;
    kelasName: string;
  } | null>(null);

  // Unknown card binding dialog
  const [unknownUid, setUnknownUid] = useState<string | null>(null);
  const [bindStudentId, setBindStudentId] = useState<string>('');

  // Quick list / table search & filters
  const [tableSearch, setTableSearch] = useState('');
  const [quickTapSearch, setQuickTapSearch] = useState('');
  const [quickTapKelasId, setQuickTapKelasId] = useState<string>('');
  const [kelasFilter, setKelasFilter] = useState<string>('all');

  // Manual edit modal
  const [editingLog, setEditingLog] = useState<RfidAttendanceLog | null>(null);
  const [manualStudent, setManualStudent] = useState<Siswa | null>(null);
  const [manualStatus, setManualStatus] = useState<AttendanceStatus>('I');
  const [manualMasuk, setManualMasuk] = useState('');
  const [manualPulang, setManualPulang] = useState('');
  const [manualKeterangan, setManualKeterangan] = useState('');

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState<RfidAttendanceLog | null>(null);

  const prevTodayRef = useRef<string>(todayStr);

  // Live clock + automatic date rollover at midnight
  useEffect(() => {
    const timer = setInterval(() => {
      setClock(formatLocalTime());
      const currentDay = formatLocalDate();
      if (currentDay !== prevTodayRef.current) {
        setSelectedDate((prev) => (prev === prevTodayRef.current ? currentDay : prev));
        prevTodayRef.current = currentDay;
      }
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Check Web NFC support
  useEffect(() => {
    if (!('NDEFReader' in window)) {
      setNfcStatus('unsupported');
    }
  }, []);

  const kelasMap = useMemo(() => {
    const map = new Map<string, Kelas>();
    kelasList.forEach((k) => map.set(k.id, k));
    return map;
  }, [kelasList]);

  // O(1) student lookup indices for 1,200+ student RFID/NIS scans
  const studentByUidMap = useMemo(() => {
    const map = new Map<string, Siswa>();
    for (let i = 0; i < siswaList.length; i++) {
      const s = siswaList[i];
      const uid = normalizeUid(s.rfidUid || '');
      if (uid) map.set(uid, s);
    }
    return map;
  }, [siswaList]);

  const studentByNisMap = useMemo(() => {
    const map = new Map<string, Siswa>();
    for (let i = 0; i < siswaList.length; i++) {
      const s = siswaList[i];
      const nis = String(s.nis || '').trim().toLowerCase();
      if (nis) map.set(nis, s);
    }
    return map;
  }, [siswaList]);

  // Daily logs for selected date
  const dailyLogs = useMemo(() => {
    return absensiList.filter((l) => l.tanggal === selectedDate);
  }, [absensiList, selectedDate]);

  const dailyLogByStudentId = useMemo(() => {
    const map = new Map<string, RfidAttendanceLog>();
    dailyLogs.forEach((l) => map.set(l.siswaId, l));
    return map;
  }, [dailyLogs]);

  // Daily summary counts
  const stats = useMemo(() => {
    let hadir = 0;
    let terlambat = 0;
    let izin = 0;
    let sakit = 0;
    let alpa = 0;
    let dispen = 0;
    let pulang = 0;

    dailyLogs.forEach((l) => {
      if (l.status === 'H') hadir++;
      else if (l.status === 'T') terlambat++;
      else if (l.status === 'I') izin++;
      else if (l.status === 'S') sakit++;
      else if (l.status === 'A') alpa++;
      else if (l.status === 'D') dispen++;
      if (l.waktuPulang) pulang++;
    });

    return { hadir, terlambat, izin, sakit, alpa, dispen, pulang, total: dailyLogs.length };
  }, [dailyLogs]);

  // Determine late status based on Jam Batas Masuk setting (HH:mm)
  const evaluateArrivalStatus = useCallback(
    (timeStr: string): AttendanceStatus => {
      const batas = settings.jamBatasMasuk || '07:15';
      const currentHHMM = timeStr.slice(0, 5);
      return currentHHMM > batas ? 'T' : 'H';
    },
    [settings.jamBatasMasuk]
  );

  // Execute write to database
  const commitLogSave = useCallback(
    async (
      log: RfidAttendanceLog,
      actionKind: 'success' | 'late' | 'checkout',
      feedbackCode?: string
    ) => {
      setIsProcessing(true);
      try {
        await onSaveLog(log);
        if (settings.aktifkanSuaraScan) playScanSound(actionKind);

        const label =
          actionKind === 'checkout'
            ? 'Pulang tercatat'
            : actionKind === 'late'
            ? 'Masuk (Terlambat)'
            : 'Masuk (Hadir)';

        setFeedback({
          kind: actionKind,
          title: log.siswaNama,
          subtitle: `${log.kelasNama} · ${label}${log.sumber === 'NIS' ? ' (Via NIS)' : ''}${
            gasInfo ? ' ke Database' : ''
          }`,
          uid: feedbackCode || log.rfidUid || (log.sumber === 'NIS' ? 'Tanpa Kartu' : '-'),
          time: actionKind === 'checkout' ? log.waktuPulang : log.waktuMasuk,
          studentName: log.siswaNama,
          kelasName: log.kelasNama,
          statusLabel: label,
        });
        onShowSnackbar(
          `${log.siswaNama}: ${label} (${actionKind === 'checkout' ? log.waktuPulang : log.waktuMasuk})`,
          'success'
        );
      } catch (err) {
        if (settings.aktifkanSuaraScan) playScanSound('error');
        onShowSnackbar(err instanceof Error ? err.message : 'Gagal menyimpan ke database.', 'error');
      } finally {
        setIsProcessing(false);
        setPendingTapConfirm(null);
      }
    },
    [gasInfo, onSaveLog, onShowSnackbar, settings.aktifkanSuaraScan]
  );

  // Core Attendance Processor (shared by RFID, Web NFC, Quick Tap, and NIS Input)
  const processStudentAttendance = useCallback(
    async (
      student: Siswa,
      source: AttendanceSource,
      displayCode: string,
      defaultNote = ''
    ) => {
      const nowTime = formatLocalTime();
      const kelas = kelasMap.get(student.kelasId);
      const kelasNama = kelas ? kelas.nama : 'Tanpa Kelas';
      const existing = dailyLogByStudentId.get(student.id);
      const cardUid = normalizeUid(student.rfidUid || '');

      let nextLog: RfidAttendanceLog;
      let actionKind: 'success' | 'late' | 'checkout' = 'success';
      let actionLabel = 'Catat Masuk';

      if (tapMode === 'masuk' || (!existing && tapMode === 'auto')) {
        if (existing && existing.waktuMasuk && tapMode === 'masuk') {
          if (settings.aktifkanSuaraScan) playScanSound('error');
          setFeedback({
            kind: 'warning',
            title: `${student.namaLengkap} sudah absen masuk`,
            subtitle: `Tercatat masuk pukul ${existing.waktuMasuk} di tanggal ${selectedDate}.`,
            uid: displayCode,
            time: existing.waktuMasuk,
            kelasName: kelasNama,
          });
          onShowSnackbar(`${student.namaLengkap} sudah tercatat masuk hari ini.`, 'info');
          return;
        }

        const arrivalStatus = evaluateArrivalStatus(nowTime);
        actionKind = arrivalStatus === 'T' ? 'late' : 'success';
        actionLabel = arrivalStatus === 'T' ? 'Catat Masuk (Terlambat)' : 'Catat Masuk (Hadir)';

        const lateText = `Melewati batas ${settings.jamBatasMasuk || '07:15'}`;
        const combinedNote =
          arrivalStatus === 'T'
            ? defaultNote
              ? `${lateText} · ${defaultNote}`
              : lateText
            : defaultNote || existing?.keterangan || '';

        nextLog = {
          id: existing?.id || `rfid-${selectedDate}-${student.id}`,
          tanggal: selectedDate,
          waktuMasuk: nowTime,
          waktuPulang: existing?.waktuPulang || '',
          rfidUid: cardUid,
          siswaId: student.id,
          siswaNama: student.namaLengkap,
          siswaNisn: student.nisn,
          kelasId: student.kelasId,
          kelasNama,
          jenisKelamin: student.jenisKelamin,
          status: arrivalStatus,
          keterangan: combinedNote,
          sumber: source,
          updatedAt: Date.now(),
        };
      } else if (tapMode === 'pulang' || (existing && tapMode === 'auto')) {
        if (!existing) {
          const arrivalStatus = evaluateArrivalStatus(nowTime);
          actionKind = 'checkout';
          actionLabel = 'Catat Pulang (Belum Ada Jam Masuk)';
          nextLog = {
            id: `rfid-${selectedDate}-${student.id}`,
            tanggal: selectedDate,
            waktuMasuk: '',
            waktuPulang: nowTime,
            rfidUid: cardUid,
            siswaId: student.id,
            siswaNama: student.namaLengkap,
            siswaNisn: student.nisn,
            kelasId: student.kelasId,
            kelasNama,
            jenisKelamin: student.jenisKelamin,
            status: arrivalStatus,
            keterangan: defaultNote ? `Langsung tap pulang · ${defaultNote}` : 'Langsung tap pulang',
            sumber: source,
            updatedAt: Date.now(),
          };
        } else {
          if (existing.waktuPulang) {
            if (settings.aktifkanSuaraScan) playScanSound('error');
            setFeedback({
              kind: 'warning',
              title: `${student.namaLengkap} sudah absen pulang`,
              subtitle: `Masuk ${existing.waktuMasuk || '-'} · Pulang ${existing.waktuPulang}`,
              uid: displayCode,
              time: existing.waktuPulang,
              kelasName: kelasNama,
            });
            onShowSnackbar(`${student.namaLengkap} sudah tercatat pulang hari ini.`, 'info');
            return;
          }

          actionKind = 'checkout';
          actionLabel = 'Catat Pulang';
          nextLog = {
            ...existing,
            waktuPulang: nowTime,
            rfidUid: cardUid || existing.rfidUid,
            keterangan:
              defaultNote && !existing.keterangan.includes(defaultNote)
                ? existing.keterangan
                  ? `${existing.keterangan} · ${defaultNote}`
                  : defaultNote
                : existing.keterangan,
            sumber: source,
            updatedAt: Date.now(),
          };
        }
      } else {
        return;
      }

      if (autoSaveEnabled) {
        await commitLogSave(nextLog, actionKind, displayCode);
      } else {
        setPendingTapConfirm({
          log: nextLog,
          actionLabel,
          studentName: student.namaLengkap,
          kelasName: kelasNama,
        });
      }
    },
    [
      autoSaveEnabled,
      commitLogSave,
      dailyLogByStudentId,
      evaluateArrivalStatus,
      kelasMap,
      onShowSnackbar,
      selectedDate,
      settings.aktifkanSuaraScan,
      settings.jamBatasMasuk,
      tapMode,
    ]
  );

  // Core RFID Tap Handler (shared by USB reader, Web NFC, and quick tap button)
  const processRfidTap = useCallback(
    async (rawUid: string, source: AttendanceSource = 'RFID') => {
      const uid = normalizeUid(rawUid);
      if (!uid) return;

      const nowTime = formatLocalTime();
      const student = studentByUidMap.get(uid);

      if (!student) {
        if (settings.aktifkanSuaraScan) playScanSound('error');
        setFeedback({
          kind: 'error',
          title: 'Kartu RFID Belum Terdaftar',
          subtitle: isAdminMode
            ? `UID ${uid} belum terhubung ke data siswa mana pun.`
            : `UID ${uid} belum terdaftar. Silakan hubungi Admin.`,
          uid,
          time: nowTime,
        });
        if (isAdminMode) {
          setUnknownUid(uid);
          setBindStudentId('');
        } else {
          onShowSnackbar(`Kartu ${uid} belum terdaftar. Hubungi Admin.`, 'error');
        }
        return;
      }

      await processStudentAttendance(student, source, uid);
    },
    [isAdminMode, onShowSnackbar, processStudentAttendance, settings.aktifkanSuaraScan, studentByUidMap]
  );

  // NIS Attendance Handler (fallback when student forgot / does not bring card)
  const processNisAttendance = useCallback(
    async (rawNis: string) => {
      const cleanNis = rawNis.trim();
      if (!cleanNis || isProcessing) return;

      const nowTime = formatLocalTime();
      const student = studentByNisMap.get(cleanNis.toLowerCase());

      if (!student) {
        if (settings.aktifkanSuaraScan) playScanSound('error');
        setFeedback({
          kind: 'error',
          title: 'NIS Tidak Ditemukan',
          subtitle: `Nomor Induk Siswa "${cleanNis}" tidak terdaftar pada data siswa.`,
          uid: `NIS ${cleanNis}`,
          time: nowTime,
        });
        onShowSnackbar(`NIS "${cleanNis}" tidak ditemukan di data siswa.`, 'error');
        return;
      }

      await processStudentAttendance(
        student,
        'NIS',
        `NIS ${student.nis}`,
        `Tanpa kartu (NIS: ${student.nis})`
      );
    },
    [isProcessing, onShowSnackbar, processStudentAttendance, settings.aktifkanSuaraScan, studentByNisMap]
  );

  useEffect(() => {
    return () => {
      if (autoSubmitTimerRef.current !== null) {
        window.clearTimeout(autoSubmitTimerRef.current);
      }
    };
  }, []);

  const triggerScanSubmission = useCallback(
    async (rawCode: string) => {
      if (autoSubmitTimerRef.current !== null) {
        window.clearTimeout(autoSubmitTimerRef.current);
        autoSubmitTimerRef.current = null;
      }
      burstCountRef.current = 0;
      const code = rawCode.trim();
      if (!code || isProcessing) return;
      setUidInput('');
      await processRfidTap(code, 'RFID');
      uidInputRef.current?.focus();
    },
    [isProcessing, processRfidTap]
  );

  const handleUidInputChange = (nextValue: string) => {
    const now = Date.now();
    const gap = now - lastKeyTimeRef.current;
    lastKeyTimeRef.current = now;

    if (nextValue.length <= 1) {
      burstCountRef.current = 0;
    } else if (gap < 80) {
      burstCountRef.current += 1;
    } else {
      burstCountRef.current = 0;
    }

    setUidInput(nextValue);

    if (autoSubmitTimerRef.current !== null) {
      window.clearTimeout(autoSubmitTimerRef.current);
      autoSubmitTimerRef.current = null;
    }

    const normalized = normalizeUid(nextValue);
    if (!normalized || isProcessing) return;

    // Auto-save immediately on exact match with a registered student card UID
    if (studentByUidMap.has(normalized)) {
      autoSubmitTimerRef.current = window.setTimeout(() => {
        triggerScanSubmission(nextValue);
      }, 120);
      return;
    }

    // Auto-submit fast USB/Bluetooth RFID reader bursts even when reader omits Enter
    if (burstCountRef.current >= 5 && normalized.length >= 6) {
      autoSubmitTimerRef.current = window.setTimeout(() => {
        triggerScanSubmission(nextValue);
      }, 250);
    }
  };

  // Submit handler for USB/Keyboard RFID Reader sending Enter
  const handleReaderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await triggerScanSubmission(uidInput);
  };

  // Start Web NFC Scan (Android Chrome)
  const handleStartWebNfc = async () => {
    if (!('NDEFReader' in window)) {
      setNfcStatus('unsupported');
      onShowSnackbar('Web NFC tidak didukung di browser ini. Gunakan Chrome Android atau RFID Reader USB.', 'info');
      return;
    }

    try {
      const NDEFReaderCtor = (window as unknown as { NDEFReader: new () => NdefReaderLike }).NDEFReader;
      const ndef = new NDEFReaderCtor();
      await ndef.scan();
      setNfcStatus('scanning');
      onShowSnackbar('Sensor NFC aktif. Tempelkan kartu RFID/NFC ke belakang ponsel.', 'success');

      ndef.onreading = (event) => {
        if (event.serialNumber) {
          processRfidTap(event.serialNumber, 'NFC');
        }
      };
      ndef.onreadingerror = () => {
        if (settings.aktifkanSuaraScan) playScanSound('error');
        onShowSnackbar('Gagal membaca tag NFC. Coba tempelkan ulang kartu.', 'error');
      };
    } catch {
      setNfcStatus('error');
      onShowSnackbar('Izin NFC ditolak atau NFC ponsel belum aktif.', 'error');
    }
  };

  // Bind unknown card to existing student
  const handleConfirmBindCard = async () => {
    if (!unknownUid || !bindStudentId || !onBindCardToStudent) return;
    const targetStudent = siswaList.find((s) => s.id === bindStudentId);
    if (!targetStudent) return;

    setIsProcessing(true);
    try {
      await onBindCardToStudent(targetStudent, unknownUid);
      setUnknownUid(null);
      setBindStudentId('');
      onShowSnackbar(`Kartu ${unknownUid} berhasil dihubungkan ke ${targetStudent.namaLengkap}.`, 'success');
    } catch (err) {
      onShowSnackbar(err instanceof Error ? err.message : 'Gagal menyimpan kartu ke siswa.', 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  // Open manual attendance editor
  const openManualModal = (student: Siswa) => {
    const existing = dailyLogByStudentId.get(student.id);
    setManualStudent(student);
    setEditingLog(existing || null);
    setManualStatus(existing?.status || 'I');
    setManualMasuk(existing?.waktuMasuk || '');
    setManualPulang(existing?.waktuPulang || '');
    setManualKeterangan(existing?.keterangan || '');
  };

  const handleSaveManual = async () => {
    if (!manualStudent) return;
    const kelas = kelasMap.get(manualStudent.kelasId);
    const log: RfidAttendanceLog = {
      id: editingLog?.id || `rfid-${selectedDate}-${manualStudent.id}`,
      tanggal: selectedDate,
      waktuMasuk: manualStatus === 'H' || manualStatus === 'T' ? manualMasuk || formatLocalTime() : '',
      waktuPulang: manualPulang,
      rfidUid: manualStudent.rfidUid || '',
      siswaId: manualStudent.id,
      siswaNama: manualStudent.namaLengkap,
      siswaNisn: manualStudent.nisn,
      kelasId: manualStudent.kelasId,
      kelasNama: kelas ? kelas.nama : 'Tanpa Kelas',
      jenisKelamin: manualStudent.jenisKelamin,
      status: manualStatus,
      keterangan: manualKeterangan.trim(),
      sumber: 'Manual',
      updatedAt: Date.now(),
    };

    setIsProcessing(true);
    try {
      await onSaveLog(log);
      setManualStudent(null);
      setEditingLog(null);
      onShowSnackbar(`Absensi manual ${log.siswaNama} disimpan.`, 'success');
    } catch (err) {
      onShowSnackbar(err instanceof Error ? err.message : 'Gagal menyimpan absensi manual.', 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  // Live preview & suggestions for NIS input
  const matchedNisStudent = useMemo(() => {
    const q = nisInput.trim().toLowerCase();
    if (!q) return null;
    return studentByNisMap.get(q) || null;
  }, [nisInput, studentByNisMap]);

  const nisSuggestions = useMemo(() => {
    const q = nisInput.trim().toLowerCase();
    if (q.length < 2 || matchedNisStudent) return [];
    return siswaList
      .filter((s) => String(s.nis || '').trim().toLowerCase().includes(q))
      .slice(0, 4);
  }, [matchedNisStudent, nisInput, siswaList]);

  const handleNisSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = nisInput.trim();
    if (!code || isProcessing) return;
    setNisInput('');
    await processNisAttendance(code);
    nisInputRef.current?.focus();
  };

  // Filtered students for Quick Tap (only populated after a class is selected)
  const quickTapStudents = useMemo(() => {
    if (!quickTapKelasId) return [];
    const q = quickTapSearch.toLowerCase();
    return siswaList.filter((s) => {
      if (s.kelasId !== quickTapKelasId) return false;
      if (!q) return true;
      return (
        s.namaLengkap.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        s.nisn.includes(q) ||
        s.rfidUid.toLowerCase().includes(q)
      );
    });
  }, [siswaList, quickTapKelasId, quickTapSearch]);

  // Filtered students for Manual tab
  const filteredStudents = useMemo(() => {
    const q = quickTapSearch.toLowerCase();
    return siswaList.filter((s) => {
      if (kelasFilter !== 'all' && s.kelasId !== kelasFilter) return false;
      if (!q) return true;
      return (
        s.namaLengkap.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        s.nisn.includes(q) ||
        s.rfidUid.toLowerCase().includes(q)
      );
    });
  }, [siswaList, kelasFilter, quickTapSearch]);

  // Filtered daily log table
  const filteredDailyLogs = useMemo(() => {
    const q = tableSearch.toLowerCase();
    return dailyLogs.filter((l) => {
      if (kelasFilter !== 'all' && l.kelasId !== kelasFilter) return false;
      if (!q) return true;
      return (
        l.siswaNama.toLowerCase().includes(q) ||
        l.siswaNisn.includes(q) ||
        l.rfidUid.toLowerCase().includes(q) ||
        l.kelasNama.toLowerCase().includes(q)
      );
    });
  }, [dailyLogs, kelasFilter, tableSearch]);

  const studentsWithCards = useMemo(() => siswaList.filter((s) => Boolean(s.rfidUid)).length, [siswaList]);
  const studentsWithoutCards = useMemo(() => siswaList.filter((s) => !s.rfidUid), [siswaList]);

  return (
    <div className={`space-y-5 ${isAdminMode ? 'pb-24 md:pb-6' : 'pb-2'}`}>
      {subTab === 'terminal' && (
        <div className="space-y-5">
          {/* Main RFID Scanner Terminal */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-7 p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-5">
              {/* Top Clock & Schedule Metadata */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-slate-900 dark:text-white tracking-tight">
                    {clock}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Batas masuk {settings.jamBatasMasuk || '07:15'} · Pulang {settings.jamPulangStandar || '15:00'} · {studentsWithCards}/{siswaList.length} siswa punya kartu
                  </div>
                </div>
              </div>

              {/* Input Mode Switcher: Scan Kartu RFID vs Input NIS (Lupa/Tanpa Kartu) */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setTerminalMode('rfid');
                    window.setTimeout(() => uidInputRef.current?.focus(), 40);
                  }}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-bold transition-colors ${
                    terminalMode === 'rfid'
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <CreditCard className="w-4 h-4 shrink-0" />
                  <span>Scan Kartu RFID</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTerminalMode('nis');
                    window.setTimeout(() => nisInputRef.current?.focus(), 40);
                  }}
                  className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-bold transition-colors ${
                    terminalMode === 'nis'
                      ? 'bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Hash className="w-4 h-4 shrink-0" />
                  <span>Input NIS (Tanpa Kartu)</span>
                </button>
              </div>

              {/* Card Reader Input Zone OR NIS Input Zone */}
              {terminalMode === 'rfid' ? (
                <form onSubmit={handleReaderSubmit} className="space-y-3">
                  <div
                    onClick={() => uidInputRef.current?.focus()}
                    className="cursor-text p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-dashed border-blue-300 dark:border-blue-800 flex flex-col items-center text-center gap-3 transition-colors hover:bg-blue-50/40 dark:hover:bg-blue-950/20"
                  >
                    <div className="relative flex items-center justify-center w-16 h-16">
                      <div className="absolute inset-0 rounded-2xl border-2 border-blue-500/30 animate-rfid-ring" />
                      <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
                        {isProcessing ? (
                          <RefreshCw className="w-7 h-7 animate-spin" />
                        ) : (
                          <CreditCard className="w-7 h-7" />
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        Tempelkan Kartu RFID ke Reader
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Kehadiran otomatis tersimpan segera setelah kartu di-scan (tanpa perlu klik tombol).
                      </p>
                    </div>

                    <div className="w-full max-w-sm mt-1">
                      <input
                        ref={uidInputRef}
                        type="text"
                        autoFocus
                        value={uidInput}
                        onChange={(e) => handleUidInputChange(e.target.value)}
                        placeholder="Menunggu scan kartu RFID..."
                        className="w-full px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono uppercase text-center text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleNisSubmit} className="space-y-3">
                  <div
                    onClick={() => nisInputRef.current?.focus()}
                    className="cursor-text p-5 rounded-2xl bg-violet-50/50 dark:bg-violet-950/20 border border-dashed border-violet-300 dark:border-violet-800 flex flex-col items-center text-center gap-3 transition-colors"
                  >
                    <div className="w-14 h-14 rounded-2xl bg-violet-600 text-white flex items-center justify-center shadow-sm">
                      {isProcessing ? (
                        <RefreshCw className="w-7 h-7 animate-spin" />
                      ) : (
                        <UserCheck className="w-7 h-7" />
                      )}
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        Input Kehadiran Melalui NIS
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Antisipasi jika siswa lupa atau tidak membawa kartu RFID. Ketik NIS lalu tekan Enter atau klik Catat.
                      </p>
                    </div>

                    <div className="w-full max-w-md flex flex-col sm:flex-row gap-2 mt-1">
                      <input
                        ref={nisInputRef}
                        type="text"
                        inputMode="numeric"
                        value={nisInput}
                        onChange={(e) => setNisInput(e.target.value)}
                        placeholder="Masukkan NIS siswa (contoh: 13876)..."
                        className="flex-1 px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono text-center sm:text-left text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                      />
                      <button
                        type="submit"
                        disabled={!nisInput.trim() || isProcessing}
                        className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold shrink-0 whitespace-nowrap"
                      >
                        Catat Kehadiran
                      </button>
                    </div>

                    {matchedNisStudent && (
                      <div className="w-full max-w-md p-3 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-left flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {matchedNisStudent.namaLengkap}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {kelasMap.get(matchedNisStudent.kelasId)?.nama || 'Tanpa Kelas'} · NIS {matchedNisStudent.nis}
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold shrink-0">
                          {(() => {
                            const existing = dailyLogByStudentId.get(matchedNisStudent.id);
                            if (tapMode === 'masuk') return existing?.waktuMasuk ? 'Sudah Masuk' : 'Siap Masuk';
                            if (tapMode === 'pulang') return existing?.waktuPulang ? 'Sudah Pulang' : 'Siap Pulang';
                            if (!existing) return 'Siap Masuk';
                            return existing.waktuPulang ? 'Sudah Pulang' : 'Siap Pulang';
                          })()}
                        </span>
                      </div>
                    )}

                    {nisSuggestions.length > 0 && (
                      <div className="w-full max-w-md space-y-1 text-left">
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1">
                          Saran siswa sesuai NIS:
                        </div>
                        {nisSuggestions.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setNisInput('');
                              void processNisAttendance(s.nis);
                              nisInputRef.current?.focus();
                            }}
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-violet-50 dark:hover:bg-violet-950/40 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs transition-colors"
                          >
                            <span className="font-semibold text-slate-900 dark:text-white truncate">
                              {s.namaLengkap} ({kelasMap.get(s.kelasId)?.nama || 'Tanpa Kelas'})
                            </span>
                            <span className="font-mono text-violet-700 dark:text-violet-300 font-bold shrink-0">
                              NIS {s.nis}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </form>
              )}

              {/* Reader Controls: Web NFC + Auto-save toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleStartWebNfc}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    nfcStatus === 'scanning'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-300'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Nfc className="w-4 h-4" />
                  <span>
                    {nfcStatus === 'scanning'
                      ? 'Sensor NFC Aktif'
                      : nfcStatus === 'unsupported'
                      ? 'NFC (Khusus Chrome Android)'
                      : 'Aktifkan NFC Ponsel'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (autoSaveEnabled) {
                      setAutoSaveEnabled(false);
                      onShowSnackbar('Mode konfirmasi sebelum simpan diaktifkan kembali.', 'info');
                    } else {
                      setShowAutoSaveConfirm(true);
                    }
                  }}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    autoSaveEnabled
                      ? 'bg-amber-50 border-amber-300 text-amber-800 dark:bg-amber-950/50 dark:border-amber-800 dark:text-amber-300'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Zap className="w-4 h-4" />
                  <span>
                    {autoSaveEnabled ? 'Simpan Otomatis: Aktif' : 'Aktifkan Mode Kiosk Cepat'}
                  </span>
                </button>
              </div>
            </div>

            {/* Right: Last Tap Feedback Card */}
            <div className="lg:col-span-5 p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">
                  Hasil Pemindaian Terakhir
                </h3>

                {feedback ? (
                  <div
                    className={`p-5 rounded-2xl border space-y-3 ${
                      feedback.kind === 'success'
                        ? 'bg-emerald-50/70 border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-900'
                        : feedback.kind === 'checkout'
                        ? 'bg-indigo-50/70 border-indigo-200 dark:bg-indigo-950/30 dark:border-indigo-900'
                        : feedback.kind === 'late' || feedback.kind === 'warning'
                        ? 'bg-orange-50/70 border-orange-200 dark:bg-orange-950/30 dark:border-orange-900'
                        : 'bg-rose-50/70 border-rose-200 dark:bg-rose-950/30 dark:border-rose-900'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="shrink-0 mt-0.5">
                        {feedback.kind === 'success' && <CheckCircle2 className="w-6 h-6 text-emerald-600" />}
                        {feedback.kind === 'checkout' && <LogOut className="w-6 h-6 text-indigo-600" />}
                        {(feedback.kind === 'late' || feedback.kind === 'warning') && (
                          <Clock className="w-6 h-6 text-orange-600" />
                        )}
                        {feedback.kind === 'error' && <XCircle className="w-6 h-6 text-rose-600" />}
                      </div>
                      <div className="min-w-0">
                        <div className="text-base font-bold text-slate-900 dark:text-white break-words">
                          {feedback.title}
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 mt-1">
                          {feedback.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-black/5 dark:border-white/10 flex items-center justify-between text-xs font-mono text-slate-600 dark:text-slate-300">
                      <span>ID: {feedback.uid}</span>
                      <span>{feedback.time}</span>
                    </div>
                  </div>
                ) : (
                  <div className="p-8 rounded-2xl bg-slate-50 dark:bg-slate-800/50 text-center space-y-2">
                    <CreditCard className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                      Menunggu tap kartu
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Status siswa dan waktu masuk/pulang akan tampil di sini segera setelah kartu dipindai.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Quick Tap Student Directory (also works without hardware reader) */}
          <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Daftar Kartu Siswa (Tap Cepat)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pilih siswa untuk mensimulasikan tap kartu atau mencatat kehadiran langsung dari daftar.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-56">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={quickTapSearch}
                    onChange={(e) => setQuickTapSearch(e.target.value)}
                    placeholder="Cari nama / NIS / UID..."
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <select
                  value={quickTapKelasId}
                  onChange={(e) => setQuickTapKelasId(e.target.value)}
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200"
                >
                  <option value="">-- Pilih Kelas --</option>
                  {kelasList.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!quickTapKelasId ? (
              <div className="text-center py-8 text-xs text-slate-500 dark:text-slate-400">
                Pilih kelas terlebih dahulu untuk menampilkan daftar nama siswa.
              </div>
            ) : quickTapStudents.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-500 dark:text-slate-400">
                Belum ada siswa yang sesuai di kelas ini. Tambahkan data siswa beserta UID kartu RFID di menu Siswa.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {quickTapStudents.map((s) => {
                  const kelas = kelasMap.get(s.kelasId);
                  const log = dailyLogByStudentId.get(s.id);

                  return (
                    <div
                      key={s.id}
                      className="p-3.5 rounded-2xl bg-slate-50/70 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {s.namaLengkap}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {kelas ? kelas.nama : 'Tanpa Kelas'}
                          {s.nis ? ` · NIS ${s.nis}` : ''}
                          {' · '}
                          <span className="font-mono">{s.rfidUid || 'Belum ada kartu'}</span>
                        </div>
                        {log && (
                          <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium mt-0.5">
                            {STATUS_META[log.status].label} · Masuk {log.waktuMasuk || '-'}
                            {log.waktuPulang ? ` · Pulang ${log.waktuPulang}` : ''}
                          </div>
                        )}
                      </div>

                      {s.rfidUid ? (
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => processRfidTap(s.rfidUid, 'RFID')}
                          className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold shrink-0 whitespace-nowrap"
                        >
                          {log && !log.waktuPulang && tapMode !== 'masuk' ? 'Tap Pulang' : 'Tap Kartu'}
                        </button>
                      ) : s.nis ? (
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => processNisAttendance(s.nis)}
                          className="px-3 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white text-xs font-semibold shrink-0 whitespace-nowrap"
                        >
                          {log && !log.waktuPulang && tapMode !== 'masuk' ? 'Pulang NIS' : 'Hadir NIS'}
                        </button>
                      ) : isAdminMode ? (
                        <button
                          type="button"
                          onClick={() => openManualModal(s)}
                          className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold shrink-0 whitespace-nowrap"
                        >
                          Manual
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400 shrink-0 whitespace-nowrap">
                          Tanpa kartu
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'manual' && (
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Input Kehadiran Manual (Izin / Sakit / Alpa / Dispen / Lupa Kartu)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Catat atau ubah status kehadiran siswa pada tanggal {selectedDate}.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={quickTapSearch}
                  onChange={(e) => setQuickTapSearch(e.target.value)}
                  placeholder="Cari nama siswa..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <select
                value={kelasFilter}
                onChange={(e) => setKelasFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="all">Semua Kelas</option>
                {kelasList.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredStudents.length === 0 ? (
            <div className="text-center py-10 text-xs text-slate-500 dark:text-slate-400">
              Belum ada data siswa yang terdaftar.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredStudents.map((s) => {
                const kelas = kelasMap.get(s.kelasId);
                const log = dailyLogByStudentId.get(s.id);
                return (
                  <div key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {s.namaLengkap}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {kelas ? kelas.nama : 'Tanpa Kelas'} · NISN {s.nisn || '-'} ·{' '}
                        <span className="font-mono">{s.rfidUid || 'Tanpa kartu'}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {log ? (
                        <span
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${STATUS_META[log.status].className}`}
                        >
                          {STATUS_META[log.status].label}
                          {log.waktuMasuk ? ` (${log.waktuMasuk.slice(0, 5)})` : ''}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Belum tercatat</span>
                      )}

                      <button
                        onClick={() => openManualModal(s)}
                        className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
                      >
                        {log ? 'Ubah' : 'Isi Status'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === 'riwayat' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Log Kehadiran Harian ({selectedDate})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {gasInfo
                  ? <>Disinkronkan otomatis ke database (<span className="font-semibold">{gasInfo.label}</span>)</>
                  : 'Tersimpan di penyimpanan lokal perangkat'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder="Cari nama / UID..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <select
                value={kelasFilter}
                onChange={(e) => setKelasFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="all">Semua Kelas</option>
                {kelasList.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredDailyLogs.length === 0 ? (
            <div className="text-center py-12 px-4">
              <AlertCircle className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Belum ada catatan absensi pada {selectedDate}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Mulai pindai kartu RFID pada tab Terminal Tap RFID.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-bold">
                  <tr>
                    <th className="py-3 px-4">Siswa & Kelas</th>
                    <th className="py-3 px-3">UID Kartu</th>
                    <th className="py-3 px-3 text-center">Masuk</th>
                    <th className="py-3 px-3 text-center">Pulang</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-3">Sumber / Ket</th>
                    {isAdminMode && <th className="py-3 px-4 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredDailyLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{log.siswaNama}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {log.kelasNama} · {log.siswaNisn || '-'}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                        {log.rfidUid || '-'}
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {log.waktuMasuk || '-'}
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {log.waktuPulang || '-'}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md font-semibold border ${STATUS_META[log.status].className}`}
                        >
                          {STATUS_META[log.status].label}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-400">
                        <span>{log.sumber}</span>
                        {log.keterangan ? ` · ${log.keterangan}` : ''}
                      </td>
                      {isAdminMode && (
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => {
                                const student = siswaList.find((s) => s.id === log.siswaId);
                                if (student) openManualModal(student);
                              }}
                              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800"
                              title="Ubah Absensi"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setDeleteTarget(log)}
                              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-800"
                              title="Hapus Baris"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Mode Switcher Bar (moved to bottom) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl gap-1">
          {[
            { id: 'terminal', label: 'Terminal Tap RFID' },
            ...(isAdminMode ? [{ id: 'manual', label: 'Input Manual' }] : []),
            { id: 'riwayat', label: `Log Harian (${dailyLogs.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id as typeof subTab)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                subTab === t.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            onClick={onToggleSound}
            title={settings.aktifkanSuaraScan ? 'Matikan suara beep' : 'Aktifkan suara beep'}
            className="w-9 h-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {settings.aktifkanSuaraScan ? (
              <Volume2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Daily Summary Strip (moved to bottom) */}
      <div className="grid grid-cols-4 sm:grid-cols-7 gap-2.5">
        {[
          { label: 'Hadir', value: stats.hadir, color: 'text-emerald-700 dark:text-emerald-400' },
          { label: 'Terlambat', value: stats.terlambat, color: 'text-orange-700 dark:text-orange-400' },
          { label: 'Pulang', value: stats.pulang, color: 'text-indigo-700 dark:text-indigo-400' },
          { label: 'Izin', value: stats.izin, color: 'text-amber-700 dark:text-amber-400' },
          { label: 'Sakit', value: stats.sakit, color: 'text-sky-700 dark:text-sky-400' },
          { label: 'Alpa', value: stats.alpa, color: 'text-rose-700 dark:text-rose-400' },
          { label: 'Dispen', value: stats.dispen, color: 'text-violet-700 dark:text-violet-400' },
        ].map((item) => (
          <div
            key={item.label}
            className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center"
          >
            <div className={`text-xl font-bold tabular-nums ${item.color}`}>{item.value}</div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{item.label}</div>
          </div>
        ))}
      </div>

      {/* Confirm individual RFID tap before saving to database */}
      {pendingTapConfirm && (
        <M3Dialog
          isOpen={true}
          onClose={() => setPendingTapConfirm(null)}
          title="Konfirmasi Simpan Presensi"
          subtitle={gasInfo ? `${gasInfo.label} · Database` : 'Penyimpanan Lokal Perangkat'}
          confirmLabel={isProcessing ? 'Menyimpan...' : pendingTapConfirm.actionLabel}
          cancelLabel="Batal"
          onConfirm={() => {
            const kind =
              pendingTapConfirm.log.waktuPulang && pendingTapConfirm.actionLabel.includes('Pulang')
                ? 'checkout'
                : pendingTapConfirm.log.status === 'T'
                ? 'late'
                : 'success';
            commitLogSave(pendingTapConfirm.log, kind);
          }}
          isConfirmDisabled={isProcessing}
          maxWidth="sm"
        >
          <div className="space-y-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 space-y-1.5">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {pendingTapConfirm.studentName}
              </div>
              <div className="text-slate-600 dark:text-slate-400">
                Kelas: {pendingTapConfirm.kelasName} · Tanggal: {pendingTapConfirm.log.tanggal}
              </div>
              <div className="font-mono text-slate-600 dark:text-slate-300">
                UID: {pendingTapConfirm.log.rfidUid}
              </div>
              <div className="pt-1 flex items-center justify-between font-medium text-slate-800 dark:text-slate-200">
                <span>Masuk: {pendingTapConfirm.log.waktuMasuk || '-'}</span>
                <span>Pulang: {pendingTapConfirm.log.waktuPulang || '-'}</span>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Tip: Aktifkan <strong>Mode Kiosk Cepat</strong> agar setiap tap kartu langsung tersimpan tanpa dialog konfirmasi berulang.
            </p>
          </div>
        </M3Dialog>
      )}

      {/* Confirm enabling Auto-Save Kiosk Mode */}
      <M3Dialog
        isOpen={showAutoSaveConfirm}
        onClose={() => setShowAutoSaveConfirm(false)}
        title="Aktifkan Mode Kiosk Cepat?"
        subtitle="Simpan otomatis setiap tap kartu RFID"
        confirmLabel="Ya, Aktifkan Simpan Otomatis"
        cancelLabel="Batal"
          onConfirm={() => {
          setAutoSaveEnabled(true);
          setShowAutoSaveConfirm(false);
          onShowSnackbar('Mode Kiosk Cepat aktif. Setiap tap kartu langsung disimpan ke database.', 'success');
          uidInputRef.current?.focus();
        }}
        maxWidth="sm"
      >
        <div className="flex items-start gap-3 text-xs text-slate-700 dark:text-slate-300">
          <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Saat diaktifkan, setiap pemindaian kartu RFID yang terdaftar akan langsung menambah atau memperbarui baris kehadiran pada{' '}
            <strong>{storageLabel}</strong> selama sesi ini. Anda dapat mematikannya kapan saja.
          </p>
        </div>
      </M3Dialog>

      {/* Unknown RFID Card Dialog */}
      {unknownUid && (
        <M3Dialog
          isOpen={true}
          onClose={() => setUnknownUid(null)}
          title="Kartu RFID Belum Terdaftar"
          subtitle={`UID terdeteksi: ${unknownUid}`}
          confirmLabel={isProcessing ? 'Menyimpan...' : 'Hubungkan ke Siswa'}
          cancelLabel="Tutup"
          onConfirm={handleConfirmBindCard}
          isConfirmDisabled={!bindStudentId || isProcessing}
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            <p className="text-slate-600 dark:text-slate-400">
              Pilih siswa yang belum memiliki kartu untuk langsung menghubungkan UID{' '}
              <span className="font-mono font-semibold text-slate-900 dark:text-white">{unknownUid}</span>, atau buat data siswa baru.
            </p>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Hubungkan ke Siswa Terdaftar
              </label>
              <select
                value={bindStudentId}
                onChange={(e) => setBindStudentId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white"
              >
                <option value="">-- Pilih siswa --</option>
                {(studentsWithoutCards.length > 0 ? studentsWithoutCards : siswaList).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.namaLengkap} ({kelasMap.get(s.kelasId)?.nama || 'Tanpa Kelas'})
                    {s.rfidUid ? ` · UID lama: ${s.rfidUid}` : ''}
                  </option>
                ))}
              </select>
            </div>

            {onOpenNewStudentWithUid && (
              <button
                type="button"
                onClick={() => {
                  const uid = unknownUid;
                  setUnknownUid(null);
                  onOpenNewStudentWithUid(uid);
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold hover:bg-blue-100"
              >
                <UserPlus className="w-4 h-4" />
                <span>Tambah Siswa Baru dengan UID Ini</span>
              </button>
            )}
          </div>
        </M3Dialog>
      )}

      {/* Manual Edit / Insert Dialog */}
      {manualStudent && (
        <M3Dialog
          isOpen={true}
          onClose={() => {
            setManualStudent(null);
            setEditingLog(null);
          }}
          title={editingLog ? 'Ubah Catatan Kehadiran' : 'Catat Kehadiran Manual'}
          subtitle={`${manualStudent.namaLengkap} · ${selectedDate}`}
          confirmLabel={isProcessing ? 'Menyimpan...' : 'Simpan Kehadiran'}
          onConfirm={handleSaveManual}
          isConfirmDisabled={isProcessing}
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Status Kehadiran
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {(['H', 'T', 'I', 'S', 'A', 'D'] as AttendanceStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setManualStatus(st)}
                    className={`py-2 rounded-xl font-semibold border transition-colors ${
                      manualStatus === st
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {STATUS_META[st].label}
                  </button>
                ))}
              </div>
            </div>

            {(manualStatus === 'H' || manualStatus === 'T') && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Waktu Masuk
                  </label>
                  <input
                    type="text"
                    placeholder="07:05:00"
                    value={manualMasuk}
                    onChange={(e) => setManualMasuk(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Waktu Pulang
                  </label>
                  <input
                    type="text"
                    placeholder="15:00:00"
                    value={manualPulang}
                    onChange={(e) => setManualPulang(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Keterangan
              </label>
              <input
                type="text"
                placeholder="Contoh: Surat dokter, lupa membawa kartu..."
                value={manualKeterangan}
                onChange={(e) => setManualKeterangan(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </M3Dialog>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <M3ConfirmDeleteDialog
          isOpen={true}
          onClose={() => setDeleteTarget(null)}
          onConfirm={async () => {
            try {
              await onDeleteLog(deleteTarget.id);
              onShowSnackbar('Catatan absensi berhasil dihapus.', 'info');
            } catch (err) {
              onShowSnackbar(err instanceof Error ? err.message : 'Gagal menghapus catatan.', 'error');
            } finally {
              setDeleteTarget(null);
            }
          }}
          title="Hapus Baris Absensi?"
          message="Baris kehadiran berikut akan dihapus permanen dari database absensi."
          itemName={`${deleteTarget.siswaNama} · ${deleteTarget.tanggal} · Masuk: ${deleteTarget.waktuMasuk || '-'}`}
        />
      )}
    </div>
  );
};
