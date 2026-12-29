/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Lock,
  Moon,
  Sun,
  RefreshCw,
  AlertCircle,
  School,
  ClipboardCheck,
} from 'lucide-react';
import {
  ActiveTab,
  AppSettings,
  DatabaseBackup,
  GasDatabaseInfo,
  GuruMapel,
  Kelas,
  RfidAttendanceLog,
  Siswa,
} from './types';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  buildBackupFromState,
  DEFAULT_SETTINGS,
  enqueuePendingSyncOp,
  getTotalPendingSyncCount,
  mergeAbsensiDelta,
  PendingSyncOp,
  type LoadedGasDatabase,
  type LoadedGasSyncDelta,
} from './services/gasDb';
import {
  flushPendingSyncOpsToSql,
  getSqlMeta,
  loadAllFromSqlApi,
  loadSyncFromSqlApi,
  migrateFromGasToSql,
  restoreSnapshotToSqlApi,
} from './services/sqlDb';
import { auth, logOutFirebase, signInWithGoogle } from './lib/firebase';
import {
  loadFastDatabaseSnapshot,
  loadLocalDatabase,
  saveLocalAbsensi,
  saveLocalDatabaseSnapshot,
  saveLocalGuru,
  saveLocalKelas,
  saveLocalSettings,
  saveLocalSiswa,
} from './services/localDb';
import {
  isAdminSessionActive,
  setAdminSessionActive,
} from './services/localAuth';

import { AdminLoginDialog } from './components/auth/AdminLoginDialog';
import { M3TopAppBar } from './components/common/M3TopAppBar';
import { M3BottomNavigationBar, M3NavigationRail } from './components/common/M3Navigation';
import { M3Snackbar, SnackbarState } from './components/common/M3Snackbar';
import { M3Dialog } from './components/common/M3Dialog';

import { BerandaView } from './components/views/BerandaView';
import { KelasView } from './components/views/KelasView';
import { SiswaView } from './components/views/SiswaView';
import { GuruView } from './components/views/GuruView';
import { AbsensiView } from './components/views/AbsensiView';
import { WaliKelasAbsensiView } from './components/views/WaliKelasAbsensiView';
import { RekapView } from './components/views/RekapView';
import { BackupRestoreView } from './components/views/BackupRestoreView';
import { PengaturanView } from './components/views/PengaturanView';

export default function App() {
  // Admin login state (non-email username & password)
  const [isAdmin, setIsAdmin] = useState<boolean>(() => isAdminSessionActive());
  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState(false);
  const [isWaliKelasModalOpen, setIsWaliKelasModalOpen] = useState(false);
  const [isLogoutDialogOpen, setIsLogoutDialogOpen] = useState(false);

  // Firebase Auth state (required for protected Cloud SQL PostgreSQL API routes)
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);

  // Cloud SQL PostgreSQL Database sync state
  const [gasInfo, setGasInfo] = useState<GasDatabaseInfo>(() => getSqlMeta());
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => getTotalPendingSyncCount());
  const [isSyncing, setIsSyncing] = useState(false);
  const syncInFlightRef = useRef(false);
  const flushInFlightRef = useRef(false);
  const flushTimerRef = useRef<number | null>(null);
  const localMutationVersionRef = useRef(0);
  const remoteLoadedRef = useRef(false);
  const lastAbsensiSyncTsRef = useRef<number>(0);
  const lastMasterSyncTsRef = useRef<number>(0);
  const firebaseUserRef = useRef<FirebaseUser | null>(null);
  firebaseUserRef.current = firebaseUser;

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Live Database State (initialized synchronously from localStorage, then hydrated from full IndexedDB snapshot)
  const [initialLocalDb] = useState(() => loadLocalDatabase());
  const [settings, setSettings] = useState<AppSettings>(() => initialLocalDb.settings || DEFAULT_SETTINGS);
  const [kelasList, setKelasList] = useState<Kelas[]>(() => initialLocalDb.kelas);
  const [siswaList, setSiswaList] = useState<Siswa[]>(() => initialLocalDb.siswa);
  const [guruList, setGuruList] = useState<GuruMapel[]>(() => initialLocalDb.guruMapel);
  const [absensiList, setAbsensiList] = useState<RfidAttendanceLog[]>(() => initialLocalDb.absensiRfid);

  const absensiCountRef = useRef(absensiList.length);
  absensiCountRef.current = absensiList.length;
  const siswaCountRef = useRef(siswaList.length);
  siswaCountRef.current = siswaList.length;

  // Hydrate full non-truncated archive from IndexedDB asynchronously on startup
  useEffect(() => {
    let cancelled = false;
    void loadFastDatabaseSnapshot().then((snapshot) => {
      if (cancelled || !snapshot || localMutationVersionRef.current > 0 || remoteLoadedRef.current) {
        return;
      }
      setSettings(snapshot.settings || DEFAULT_SETTINGS);
      setKelasList(snapshot.kelas);
      setSiswaList(snapshot.siswa);
      setGuruList(snapshot.guruMapel);
      setAbsensiList(snapshot.absensiRfid);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Navigation & UI state (default landing tab is Terminal Tap RFID)
  const [activeTab, setActiveTab] = useState<ActiveTab>('absensi');
  const [prefillRfidUid, setPrefillRfidUid] = useState<string | null>(null);
  const [snackbar, setSnackbar] = useState<SnackbarState>({
    isOpen: false,
    message: '',
    type: 'info',
  });

  const handleShowSnackbar = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'info') => {
      setSnackbar({ isOpen: true, message, type });
    },
    []
  );

  const applyLoadedDatabase = useCallback((dbData: LoadedGasDatabase) => {
    remoteLoadedRef.current = true;
    lastMasterSyncTsRef.current = Date.now();
    lastAbsensiSyncTsRef.current = dbData.info.lastSyncedAt || Date.now();
    setGasInfo(dbData.info);
    setSettings(dbData.settings);
    setKelasList(dbData.kelas);
    setSiswaList(dbData.siswa);
    setGuruList(dbData.guruMapel);
    setAbsensiList(dbData.absensiRfid);
    saveLocalDatabaseSnapshot({
      settings: dbData.settings,
      kelas: dbData.kelas,
      siswa: dbData.siswa,
      guruMapel: dbData.guruMapel,
      absensiRfid: dbData.absensiRfid,
    });
  }, []);

  const applyDeltaDatabase = useCallback((deltaData: LoadedGasSyncDelta) => {
    remoteLoadedRef.current = true;
    lastAbsensiSyncTsRef.current = deltaData.info.lastSyncedAt || Date.now();
    setGasInfo(deltaData.info);

    if (deltaData.settings) {
      setSettings(deltaData.settings);
      saveLocalSettings(deltaData.settings);
    }
    if (deltaData.kelas) {
      lastMasterSyncTsRef.current = Date.now();
      setKelasList(deltaData.kelas);
      saveLocalKelas(deltaData.kelas);
    }
    if (deltaData.siswa) {
      setSiswaList(deltaData.siswa);
      saveLocalSiswa(deltaData.siswa);
    }
    if (deltaData.guruMapel) {
      setGuruList(deltaData.guruMapel);
      saveLocalGuru(deltaData.guruMapel);
    }

    if (!deltaData.delta) {
      setAbsensiList(deltaData.absensiRfid);
      saveLocalAbsensi(deltaData.absensiRfid);
    } else if (deltaData.absensiRfid.length > 0) {
      setAbsensiList((prev) => {
        const merged = mergeAbsensiDelta(prev, deltaData.absensiRfid);
        saveLocalAbsensi(merged);
        return merged;
      });
    }
  }, []);

  const flushQueueNow = useCallback(async (): Promise<number> => {
    if (!firebaseUserRef.current || flushInFlightRef.current) return 0;
    const totalPending = getTotalPendingSyncCount();
    if (totalPending === 0) return 0;
    flushInFlightRef.current = true;
    try {
      const count = await flushPendingSyncOpsToSql();
      setPendingSyncCount(getTotalPendingSyncCount());
      return count;
    } catch {
      setPendingSyncCount(getTotalPendingSyncCount());
      return 0;
    } finally {
      flushInFlightRef.current = false;
    }
  }, []);

  // Coalesce burst writes (rapid RFID taps or 36-student Wali Kelas bulk actions) into 1 batch PostgreSQL transaction
  const scheduleQueueFlush = useCallback(
    (immediate = false) => {
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      const delay = immediate ? 30 : 250;
      flushTimerRef.current = window.setTimeout(() => {
        flushTimerRef.current = null;
        if (!firebaseUserRef.current) return;
        void flushQueueNow().then(() => {
          if (getTotalPendingSyncCount() > 0 && firebaseUserRef.current) {
            scheduleQueueFlush(false);
          }
        });
      }, delay);
    },
    [flushQueueNow]
  );

  const syncSqlDatabase = useCallback(
    async (showToast = false, forceFull = false) => {
      if (!firebaseUserRef.current || syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      setIsSyncing(true);
      try {
        const flushed = await flushPendingSyncOpsToSql();
        setPendingSyncCount(getTotalPendingSyncCount());

        const versionBeforeLoad = localMutationVersionRef.current;

        const needMaster =
          forceFull ||
          !remoteLoadedRef.current ||
          siswaCountRef.current === 0 ||
          Date.now() - lastMasterSyncTsRef.current > 5 * 60 * 1000;

        const sinceTs =
          forceFull || absensiCountRef.current === 0 || lastAbsensiSyncTsRef.current === 0
            ? 0
            : Math.max(0, lastAbsensiSyncTsRef.current - 10000);

        const loaded = await loadSyncFromSqlApi({
          includeMaster: needMaster,
          sinceUpdatedAt: sinceTs,
        });

        if (
          localMutationVersionRef.current === versionBeforeLoad &&
          getTotalPendingSyncCount() === 0
        ) {
          applyDeltaDatabase(loaded);
        } else {
          setGasInfo(loaded.info);
        }

        if (showToast) {
          if (flushed > 0) {
            handleShowSnackbar(
              `${flushed} perubahan berhasil disinkronkan ke database.`,
              'success'
            );
          } else {
            handleShowSnackbar('Data berhasil disinkronkan dengan database.', 'success');
          }
        }
      } catch (err) {
        if (showToast) {
          handleShowSnackbar(
            err instanceof Error ? err.message : 'Gagal menyinkronkan data dengan database.',
            'error'
          );
        }
      } finally {
        syncInFlightRef.current = false;
        setIsSyncing(false);
      }
    },
    [applyDeltaDatabase, handleShowSnackbar]
  );

  // Queue mutation locally first and flush in coalesced batches so rapid scans & bulk updates stay instant
  const syncOrQueueOp = useCallback(
    async (op: PendingSyncOp) => {
      localMutationVersionRef.current += 1;
      const count = enqueuePendingSyncOp(op);
      setPendingSyncCount(count);
      if (!firebaseUserRef.current) return;
      scheduleQueueFlush(count >= 25);
    },
    [scheduleQueueFlush]
  );

  // Automatically sync with PostgreSQL when authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    void syncSqlDatabase(false, true);

    const handleOnline = () => {
      void flushQueueNow().then(() => syncSqlDatabase(false, false));
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncSqlDatabase(false, false);
      } else if (getTotalPendingSyncCount() > 0) {
        void flushQueueNow();
      }
    };
    const handlePageHide = () => {
      if (getTotalPendingSyncCount() > 0) {
        void flushQueueNow();
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);

    const interval = window.setInterval(() => {
      void syncSqlDatabase(false, false);
    }, 30000);

    return () => {
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      window.clearInterval(interval);
    };
  }, [authReady, firebaseUser?.uid, flushQueueNow, syncSqlDatabase]);

  // Safety retry timer for offline/failed queue items
  useEffect(() => {
    if (!firebaseUser || pendingSyncCount === 0 || isSyncing) return;
    const retryTimer = window.setTimeout(() => {
      void flushQueueNow();
    }, 6000);
    return () => window.clearTimeout(retryTimer);
  }, [firebaseUser, pendingSyncCount, isSyncing, flushQueueNow]);

  // Sync dark/light class
  useEffect(() => {
    if (settings.themeMode === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [settings.themeMode]);

  // Sync browser tab favicon with active school logo or default /favicon.ico
  useEffect(() => {
    const iconHref = settings.logoUrl || '/favicon.ico';
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (link) {
      link.href = iconHref;
    }
  }, [settings.logoUrl]);

  const handleGoogleSignIn = async () => {
    try {
      await signInWithGoogle();
      handleShowSnackbar('Berhasil masuk dengan akun Google. Sinkronisasi database aktif.', 'success');
    } catch (err) {
      handleShowSnackbar(
        err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.',
        'error'
      );
    }
  };

  const handleGoogleSignOut = async () => {
    try {
      await logOutFirebase();
      remoteLoadedRef.current = false;
      handleShowSnackbar('Akun Google telah keluar.', 'info');
    } catch {
      handleShowSnackbar('Gagal keluar dari akun Google.', 'error');
    }
  };

  const handleMigrateFromGas = async (secret = '') => {
    if (!firebaseUserRef.current) {
      handleShowSnackbar('Silakan masuk dengan akun Google terlebih dahulu.', 'error');
      return;
    }
    setIsSyncing(true);
    try {
      const migrated = await migrateFromGasToSql(secret);
      applyLoadedDatabase(migrated);
      setPendingSyncCount(0);
      handleShowSnackbar(
        `Migrasi berhasil: ${migrated.kelas.length} kelas, ${migrated.siswa.length} siswa, ${migrated.absensiRfid.length} log absensi tersimpan di PostgreSQL.`,
        'success'
      );
    } catch (err) {
      handleShowSnackbar(
        err instanceof Error ? err.message : 'Gagal memigrasi data dari Google Sheets.',
        'error'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePushLocalToSql = async () => {
    if (!firebaseUserRef.current) {
      handleShowSnackbar('Silakan masuk dengan akun Google terlebih dahulu.', 'error');
      return;
    }
    setIsSyncing(true);
    try {
      const snapshot = buildBackupFromState(
        settings,
        kelasList,
        siswaList,
        guruList,
        absensiList
      );
      await restoreSnapshotToSqlApi(snapshot);
      setPendingSyncCount(0);
      handleShowSnackbar('Seluruh data lokal berhasil dikirim ke database PostgreSQL.', 'success');
    } catch (err) {
      handleShowSnackbar(
        err instanceof Error ? err.message : 'Gagal mengirim data lokal ke database.',
        'error'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSyncNow = async () => {
    if (!firebaseUserRef.current) {
      await handleGoogleSignIn();
      return;
    }
    await syncSqlDatabase(true, true);
  };

  const handleAdminLoginSuccess = (username: string) => {
    setAdminSessionActive(true);
    setIsAdmin(true);
    setIsAdminLoginOpen(false);
    handleShowSnackbar(`Selamat datang, ${username}. Mode Admin aktif.`, 'success');
  };

  const handleAdminLogout = () => {
    setAdminSessionActive(false);
    setIsAdmin(false);
    setIsLogoutDialogOpen(false);
    setActiveTab('absensi');
    handleShowSnackbar('Keluar dari mode Admin. Kembali ke Terminal Tap RFID.', 'info');
  };

  // --- CRUD Handlers (Instant local update + coalesced batch GAS sync) ---
  const handleSaveSettings = async (nextSettings: AppSettings) => {
    saveLocalSettings(nextSettings);
    setSettings(nextSettings);
    await syncOrQueueOp({ type: 'saveSettings', data: nextSettings, ts: Date.now() });
  };

  const handleToggleTheme = async () => {
    const nextMode = settings.themeMode === 'dark' ? 'light' : 'dark';
    const nextSettings = { ...settings, themeMode: nextMode as AppSettings['themeMode'] };
    saveLocalSettings(nextSettings);
    setSettings(nextSettings);
    void syncOrQueueOp({ type: 'saveSettings', data: nextSettings, ts: Date.now() });
  };

  const handleToggleDevice = async () => {
    const nextMode = settings.deviceMode === 'mobile' ? 'responsive' : 'mobile';
    const nextSettings = { ...settings, deviceMode: nextMode as AppSettings['deviceMode'] };
    saveLocalSettings(nextSettings);
    setSettings(nextSettings);
    void syncOrQueueOp({ type: 'saveSettings', data: nextSettings, ts: Date.now() });
  };

  const handleToggleSound = async () => {
    const nextSettings = { ...settings, aktifkanSuaraScan: !settings.aktifkanSuaraScan };
    saveLocalSettings(nextSettings);
    setSettings(nextSettings);
    handleShowSnackbar(
      nextSettings.aktifkanSuaraScan ? 'Suara beep scanner diaktifkan.' : 'Suara beep scanner dimatikan.',
      'info'
    );
    void syncOrQueueOp({ type: 'saveSettings', data: nextSettings, ts: Date.now() });
  };

  const handleSaveKelas = async (data: Omit<Kelas, 'id' | 'createdAt'> & { id?: string }) => {
    const existing = data.id ? kelasList.find((k) => k.id === data.id) : undefined;
    const kelasObj: Kelas = {
      id: existing?.id || `k-${Date.now().toString(36)}`,
      nama: data.nama,
      tingkat: data.tingkat,
      jurusan: data.jurusan,
      waliKelas: data.waliKelas,
      tahunAjaran: data.tahunAjaran,
      createdAt: existing?.createdAt || Date.now(),
    };
    setKelasList((prev) => {
      const idx = prev.findIndex((k) => k.id === kelasObj.id);
      const next =
        idx >= 0
          ? prev.map((k, i) => (i === idx ? kelasObj : k))
          : [...prev, kelasObj];
      saveLocalKelas(next);
      return next;
    });
    handleShowSnackbar(existing ? 'Perubahan kelas disimpan.' : 'Kelas baru ditambahkan.', 'success');
    void syncOrQueueOp({ type: 'saveKelas', data: kelasObj, ts: Date.now() });
  };

  const handleDeleteKelas = async (id: string) => {
    const relatedSiswaIds = siswaList.filter((s) => s.kelasId === id).map((s) => s.id);
    setKelasList((prev) => {
      const next = prev.filter((k) => k.id !== id);
      saveLocalKelas(next);
      return next;
    });
    setSiswaList((prev) => {
      const next = prev.filter((s) => s.kelasId !== id);
      saveLocalSiswa(next);
      return next;
    });
    handleShowSnackbar(`Kelas dan ${relatedSiswaIds.length} siswa terkait dihapus.`, 'info');
    void syncOrQueueOp({ type: 'deleteKelas', id, siswaIds: relatedSiswaIds, ts: Date.now() });
  };

  const handleImportKelas = async (items: Omit<Kelas, 'id' | 'createdAt'>[]) => {
    if (items.length === 0) return;
    const baseTime = Date.now();
    const records: Kelas[] = items.map((item, idx) => ({
      ...item,
      id: `k-${baseTime.toString(36)}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      createdAt: baseTime + idx,
    }));
    setKelasList((prev) => {
      const next = [...prev, ...records];
      saveLocalKelas(next);
      return next;
    });
    handleShowSnackbar(`${records.length} data kelas berhasil diimpor.`, 'success');
    await syncOrQueueOp({ type: 'importKelas', data: records, ts: Date.now() });
  };

  const handleSaveSiswa = async (data: Omit<Siswa, 'id' | 'createdAt'> & { id?: string }) => {
    const existing = data.id ? siswaList.find((s) => s.id === data.id) : undefined;
    const siswaObj: Siswa = {
      id: existing?.id || `s-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      rfidUid: data.rfidUid,
      nisn: data.nisn,
      nis: data.nis,
      namaLengkap: data.namaLengkap,
      jenisKelamin: data.jenisKelamin,
      kelasId: data.kelasId,
      nomorTelepon: data.nomorTelepon,
      statusAktif: data.statusAktif,
      createdAt: existing?.createdAt || Date.now(),
    };
    setSiswaList((prev) => {
      const next = [...prev.filter((s) => s.id !== siswaObj.id), siswaObj].sort((a, b) =>
        a.namaLengkap.localeCompare(b.namaLengkap)
      );
      saveLocalSiswa(next);
      return next;
    });
    handleShowSnackbar(existing ? 'Data siswa diperbarui.' : 'Siswa baru disimpan.', 'success');
    void syncOrQueueOp({ type: 'saveSiswa', data: siswaObj, ts: Date.now() });
  };

  const handleDeleteSiswa = async (id: string) => {
    setSiswaList((prev) => {
      const next = prev.filter((s) => s.id !== id);
      saveLocalSiswa(next);
      return next;
    });
    void syncOrQueueOp({ type: 'deleteSiswa', id, ts: Date.now() });
  };

  const handleImportSiswa = async (items: Omit<Siswa, 'id' | 'createdAt'>[]) => {
    if (items.length === 0) return;
    const baseTime = Date.now();
    const records: Siswa[] = items.map((item, idx) => ({
      ...item,
      id: `s-${baseTime.toString(36)}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      createdAt: baseTime + idx,
    }));
    setSiswaList((prev) => {
      const next = [...prev, ...records].sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap));
      saveLocalSiswa(next);
      return next;
    });
    handleShowSnackbar(`${records.length} data siswa berhasil diimpor.`, 'success');
    await syncOrQueueOp({ type: 'importSiswa', data: records, ts: Date.now() });
  };

  const handleSaveGuru = async (data: Omit<GuruMapel, 'id' | 'createdAt'> & { id?: string }) => {
    const existing = data.id ? guruList.find((g) => g.id === data.id) : undefined;
    const guruObj: GuruMapel = {
      id: existing?.id || `g-${Date.now().toString(36)}`,
      namaGuru: data.namaGuru,
      nip: data.nip,
      mataPelajaran: data.mataPelajaran,
      kontak: data.kontak,
      createdAt: existing?.createdAt || Date.now(),
    };
    setGuruList((prev) => {
      const next = [...prev.filter((g) => g.id !== guruObj.id), guruObj].sort((a, b) =>
        a.namaGuru.localeCompare(b.namaGuru)
      );
      saveLocalGuru(next);
      return next;
    });
    handleShowSnackbar(existing ? 'Data guru diperbarui.' : 'Guru baru ditambahkan.', 'success');
    void syncOrQueueOp({ type: 'saveGuru', data: guruObj, ts: Date.now() });
  };

  const handleDeleteGuru = async (id: string) => {
    setGuruList((prev) => {
      const next = prev.filter((g) => g.id !== id);
      saveLocalGuru(next);
      return next;
    });
    handleShowSnackbar('Data guru dihapus.', 'info');
    void syncOrQueueOp({ type: 'deleteGuru', id, ts: Date.now() });
  };

  const handleImportGuru = async (items: Omit<GuruMapel, 'id' | 'createdAt'>[]) => {
    if (items.length === 0) return;
    const baseTime = Date.now();
    const records: GuruMapel[] = items.map((item, idx) => ({
      ...item,
      id: `g-${baseTime.toString(36)}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      createdAt: baseTime + idx,
    }));
    setGuruList((prev) => {
      const next = [...prev, ...records].sort((a, b) => a.namaGuru.localeCompare(b.namaGuru));
      saveLocalGuru(next);
      return next;
    });
    handleShowSnackbar(`${records.length} data guru berhasil diimpor.`, 'success');
    await syncOrQueueOp({ type: 'importGuru', data: records, ts: Date.now() });
  };

  const handleSaveAbsensiLog = useCallback(
    async (log: RfidAttendanceLog) => {
      // O(N) ordered insertion avoids re-sorting tens of thousands of historical rows on every RFID tap
      setAbsensiList((prev) => {
        const filtered = prev.filter((l) => l.id !== log.id);
        const logTime = log.waktuPulang || log.waktuMasuk || '';
        let insertIdx = 0;
        while (insertIdx < filtered.length) {
          const cur = filtered[insertIdx];
          if (log.tanggal > cur.tanggal) break;
          if (log.tanggal === cur.tanggal) {
            const curTime = cur.waktuPulang || cur.waktuMasuk || '';
            if (logTime >= curTime) break;
          }
          insertIdx += 1;
        }
        const next = [
          ...filtered.slice(0, insertIdx),
          log,
          ...filtered.slice(insertIdx),
        ];
        saveLocalAbsensi(next);
        return next;
      });
      void syncOrQueueOp({ type: 'saveAbsensi', data: log, ts: Date.now() });
    },
    [syncOrQueueOp]
  );

  const handleDeleteAbsensiLog = useCallback(
    async (logId: string) => {
      setAbsensiList((prev) => {
        const next = prev.filter((l) => l.id !== logId);
        saveLocalAbsensi(next);
        return next;
      });
      void syncOrQueueOp({ type: 'deleteAbsensi', id: logId, ts: Date.now() });
    },
    [syncOrQueueOp]
  );

  const handleBindCardToStudent = async (student: Siswa, uid: string) => {
    await handleSaveSiswa({
      id: student.id,
      rfidUid: uid,
      nisn: student.nisn,
      nis: student.nis,
      namaLengkap: student.namaLengkap,
      jenisKelamin: student.jenisKelamin,
      kelasId: student.kelasId,
      nomorTelepon: student.nomorTelepon,
      statusAktif: student.statusAktif,
    });
  };

  const handleRestoreData = async (backup: DatabaseBackup) => {
    const mergedSettings: AppSettings = { ...DEFAULT_SETTINGS, ...(backup.data.settings || {}) };
    const nextKelas = backup.data.kelas || [];
    const nextSiswa = backup.data.siswa || [];
    const nextGuru = backup.data.guruMapel || [];
    const nextAbsensi = backup.data.absensiRfid || [];

    if (firebaseUserRef.current) {
      await restoreSnapshotToSqlApi(backup);
      const reloaded = await loadAllFromSqlApi();
      applyLoadedDatabase(reloaded);
      return;
    }

    setSettings(mergedSettings);
    setKelasList(nextKelas);
    setSiswaList(nextSiswa);
    setGuruList(nextGuru);
    setAbsensiList(nextAbsensi);
    saveLocalDatabaseSnapshot({
      settings: mergedSettings,
      kelas: nextKelas,
      siswa: nextSiswa,
      guruMapel: nextGuru,
      absensiRfid: nextAbsensi,
    });
  };

  // --- DEFAULT PUBLIC VIEW: Direct Terminal Tap RFID + Bottom-Right Footnote "Login Admin" ---
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
        {/* Clean Centered Kiosk Header */}
        <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
          <div className="relative max-w-7xl mx-auto px-14 sm:px-24 py-4 sm:py-5 flex items-center justify-center">
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 text-center sm:text-left min-w-0">
              {settings.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={`Logo ${settings.namaSekolah}`}
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.dataset.fallbackApplied) {
                      img.dataset.fallbackApplied = '1';
                      img.src = '/favicon.ico';
                    }
                  }}
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-contain bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1.5 shadow-sm shrink-0"
                />
              ) : (
                <div
                  title={`Logo ${settings.namaSekolah}`}
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-tr from-blue-700 to-indigo-600 flex items-center justify-center text-white shadow-sm shrink-0"
                >
                  <School className="w-8 h-8 stroke-[2]" />
                </div>
              )}
              <div className="min-w-0">
                <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight">
                  SIHAD (Sistem Informasi Kehadiran)
                </h1>
                <p className="text-sm sm:text-base font-semibold text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                  {settings.namaSekolah}
                </p>
              </div>
            </div>

            <div className="absolute right-3 sm:right-6 top-4 sm:top-1/2 sm:-translate-y-1/2 flex items-center gap-1 shrink-0">
              {firebaseUser && (
                <button
                  type="button"
                  onClick={handleSyncNow}
                  disabled={isSyncing}
                  title="Sinkronkan ulang dari database PostgreSQL"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                  aria-label="Sinkronkan database"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                </button>
              )}
              <button
                type="button"
                onClick={handleToggleTheme}
                title="Ganti Tema Gelap/Terang"
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Ganti Tema"
              >
                {settings.themeMode === 'dark' ? (
                  <Sun className="w-4 h-4 text-amber-500" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Direct Terminal Tap RFID Content */}
        <main className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6">
          <AbsensiView
            settings={settings}
            gasInfo={gasInfo}
            kelasList={kelasList}
            siswaList={siswaList}
            absensiList={absensiList}
            isAdminMode={false}
            onSaveLog={handleSaveAbsensiLog}
            onDeleteLog={handleDeleteAbsensiLog}
            onToggleSound={handleToggleSound}
            onShowSnackbar={handleShowSnackbar}
          />
        </main>

        {/* Static Footer Bar with "Login Admin" Button at Bottom-Right Corner */}
        <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-12 flex items-center justify-between gap-3">
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
              SIHAD &middot; Sistem Informasi Kehadiran &middot; {settings.namaSekolah}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsWaliKelasModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-violet-700 dark:text-violet-200 bg-violet-50 hover:bg-violet-600 hover:text-white dark:bg-violet-950/50 dark:hover:bg-violet-600 border border-violet-200 dark:border-violet-800 transition-colors shrink-0 whitespace-nowrap"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>Input Wali Kelas</span>
              </button>
              <button
                type="button"
                onClick={() => setIsAdminLoginOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-blue-600 hover:text-white dark:bg-slate-800 dark:hover:bg-blue-600 border border-slate-200 dark:border-slate-700 transition-colors shrink-0 whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Login Admin</span>
              </button>
            </div>
          </div>
        </footer>

        {isWaliKelasModalOpen && (
          <WaliKelasAbsensiView
            kelasList={kelasList}
            siswaList={siswaList}
            guruList={guruList}
            absensiList={absensiList}
            gasInfo={gasInfo}
            isAdminMode={false}
            onSaveLog={handleSaveAbsensiLog}
            onDeleteLog={handleDeleteAbsensiLog}
            onShowSnackbar={handleShowSnackbar}
            isModal={true}
            onClose={() => setIsWaliKelasModalOpen(false)}
          />
        )}

        <AdminLoginDialog
          isOpen={isAdminLoginOpen}
          onClose={() => setIsAdminLoginOpen(false)}
          onSuccess={handleAdminLoginSuccess}
        />

        <M3Snackbar
          state={snackbar}
          onClose={() => setSnackbar((prev) => ({ ...prev, isOpen: false }))}
        />
      </div>
    );
  }

  // --- ADMIN WORKSPACE ---
  const storageSubtitle = firebaseUser
    ? 'PostgreSQL Cloud SQL'
    : 'Mode Lokal (Masuk Google untuk sinkronisasi)';

  const titles: Record<ActiveTab, { title: string; subtitle?: string }> = {
    beranda: {
      title: 'SIHAD · Dashboard Admin',
      subtitle: `${settings.namaSekolah} · ${storageSubtitle}`,
    },
    absensi: {
      title: 'Terminal Tap Kartu RFID',
      subtitle: `Masuk/Pulang harian · Batas ${settings.jamBatasMasuk || '07:15'}`,
    },
    wali_kelas: {
      title: 'Input Kehadiran Wali Kelas',
      subtitle: `Izin, Sakit, Alpa & Dispen per kelas · ${storageSubtitle}`,
    },
    rekap: {
      title: 'Rekap & Laporan',
      subtitle: `Statistik harian, mingguan, bulanan · ${storageSubtitle}`,
    },
    siswa: {
      title: 'Data Siswa & Kartu RFID',
      subtitle: `${siswaList.length} siswa · ${siswaList.filter((s) => Boolean(s.rfidUid)).length} punya kartu`,
    },
    kelas: {
      title: 'Manajemen Kelas',
      subtitle: `${kelasList.length} ruang kelas terdaftar`,
    },
    guru: {
      title: 'Guru & Mata Pelajaran',
      subtitle: `${guruList.length} tenaga pendidik`,
    },
    backup: {
      title: 'Backup & Restore',
      subtitle: `Arsip snapshot data · ${storageSubtitle}`,
    },
    pengaturan: {
      title: 'Pengaturan & Database PostgreSQL',
      subtitle: storageSubtitle,
    },
  };

  const currentTabMeta = titles[activeTab];

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors flex justify-center">
      <div
        className={`w-full transition-all duration-300 flex ${
          settings.deviceMode === 'mobile'
            ? 'max-w-md my-0 sm:my-4 sm:rounded-[40px] shadow-2xl border-x sm:border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden min-h-screen sm:min-h-[880px]'
            : 'max-w-7xl min-h-screen bg-white dark:bg-slate-900'
        }`}
      >
        {settings.deviceMode === 'responsive' && (
          <M3NavigationRail
            activeTab={activeTab}
            gasInfo={gasInfo}
            logoUrl={settings.logoUrl}
            onTabChange={(tab) => {
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        <div className="flex-1 flex flex-col min-w-0 min-h-screen relative">
          <M3TopAppBar
            title={currentTabMeta.title}
            subtitle={currentTabMeta.subtitle}
            settings={settings}
            gasInfo={gasInfo}
            activeTab={activeTab}
            isSyncing={isSyncing}
            onSync={gasInfo ? handleSyncNow : undefined}
            onTabChange={(tab) => {
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onThemeToggle={handleToggleTheme}
            onDeviceToggle={handleToggleDevice}
            onLogoutClick={() => setIsLogoutDialogOpen(true)}
          />

          {pendingSyncCount > 0 && activeTab !== 'pengaturan' && (
            <div className="mx-4 sm:mx-6 mt-3 px-4 py-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {firebaseUser ? (
                    <>
                      <strong>{pendingSyncCount} perubahan</strong> menunggu dikirim ke database PostgreSQL.
                    </>
                  ) : (
                    <>
                      <strong>{pendingSyncCount} perubahan</strong> tersimpan lokal. Masuk Google untuk sinkronisasi ke database.
                    </>
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={handleSyncNow}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold shrink-0 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{firebaseUser ? (isSyncing ? 'Menyinkronkan...' : 'Kirim Sekarang') : 'Masuk Google'}</span>
              </button>
            </div>
          )}

          <main className="flex-1 p-4 sm:p-6 overflow-y-auto">
            {activeTab === 'beranda' && (
              <BerandaView
                settings={settings}
                gasInfo={gasInfo}
                kelasList={kelasList}
                siswaList={siswaList}
                guruList={guruList}
                absensiList={absensiList}
                onNavigate={(tab) => {
                  setActiveTab(tab);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            )}

            {activeTab === 'absensi' && (
              <AbsensiView
                settings={settings}
                gasInfo={gasInfo}
                kelasList={kelasList}
                siswaList={siswaList}
                absensiList={absensiList}
                isAdminMode={true}
                onSaveLog={handleSaveAbsensiLog}
                onDeleteLog={handleDeleteAbsensiLog}
                onBindCardToStudent={handleBindCardToStudent}
                onOpenNewStudentWithUid={(uid) => {
                  setPrefillRfidUid(uid);
                  setActiveTab('siswa');
                }}
                onToggleSound={handleToggleSound}
                onShowSnackbar={handleShowSnackbar}
              />
            )}

            {activeTab === 'wali_kelas' && (
              <WaliKelasAbsensiView
                kelasList={kelasList}
                siswaList={siswaList}
                guruList={guruList}
                absensiList={absensiList}
                gasInfo={gasInfo}
                isAdminMode={true}
                onSaveLog={handleSaveAbsensiLog}
                onDeleteLog={handleDeleteAbsensiLog}
                onShowSnackbar={handleShowSnackbar}
                onClose={() => setActiveTab('absensi')}
              />
            )}

            {activeTab === 'rekap' && (
              <RekapView
                settings={settings}
                gasInfo={gasInfo}
                kelasList={kelasList}
                siswaList={siswaList}
                absensiList={absensiList}
                onShowSnackbar={handleShowSnackbar}
              />
            )}

            {activeTab === 'siswa' && (
              <SiswaView
                siswaList={siswaList}
                kelasList={kelasList}
                prefillRfidUid={prefillRfidUid}
                onClearPrefillUid={() => setPrefillRfidUid(null)}
                onSaveSiswa={handleSaveSiswa}
                onDeleteSiswa={handleDeleteSiswa}
                onImportSiswa={handleImportSiswa}
                onShowSnackbar={handleShowSnackbar}
              />
            )}

            {activeTab === 'kelas' && (
              <KelasView
                kelasList={kelasList}
                siswaList={siswaList}
                guruList={guruList}
                onSaveKelas={handleSaveKelas}
                onDeleteKelas={handleDeleteKelas}
                onImportKelas={handleImportKelas}
              />
            )}

            {activeTab === 'guru' && (
              <GuruView
                guruList={guruList}
                onSaveGuru={handleSaveGuru}
                onDeleteGuru={handleDeleteGuru}
                onImportGuru={handleImportGuru}
              />
            )}

            {activeTab === 'backup' && (
              <BackupRestoreView
                settings={settings}
                gasInfo={gasInfo}
                kelasList={kelasList}
                siswaList={siswaList}
                guruList={guruList}
                absensiList={absensiList}
                onRestoreDatabase={handleRestoreData}
                onShowSnackbar={handleShowSnackbar}
              />
            )}

            {activeTab === 'pengaturan' && (
              <PengaturanView
                settings={settings}
                gasInfo={gasInfo}
                firebaseUserEmail={firebaseUser?.email || null}
                pendingSyncCount={pendingSyncCount}
                isSyncing={isSyncing}
                onUpdateSettings={handleSaveSettings}
                onGoogleSignIn={handleGoogleSignIn}
                onGoogleSignOut={handleGoogleSignOut}
                onSyncNow={handleSyncNow}
                onPushLocalToSql={handlePushLocalToSql}
                onMigrateFromGas={handleMigrateFromGas}
                onShowSnackbar={handleShowSnackbar}
              />
            )}
          </main>

          <M3BottomNavigationBar
            activeTab={activeTab}
            onTabChange={(tab) => {
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </div>
      </div>

      <M3Snackbar
        state={snackbar}
        onClose={() => setSnackbar((prev) => ({ ...prev, isOpen: false }))}
      />

      <M3Dialog
        isOpen={isLogoutDialogOpen}
        onClose={() => setIsLogoutDialogOpen(false)}
        title="Keluar dari Mode Admin?"
        subtitle="Kembali ke layar Terminal Tap RFID"
        confirmLabel="Keluar Admin"
        cancelLabel="Batal"
        onConfirm={handleAdminLogout}
        maxWidth="sm"
      >
        <div className="py-1 text-xs text-slate-600 dark:text-slate-400">
          Seluruh data absensi tetap tersimpan aman. Setelah keluar, layar akan kembali ke mode publik <strong>Terminal Tap Kartu RFID</strong> dengan tombol <strong>Login Admin</strong> di pojok kanan bawah.
        </div>
      </M3Dialog>
    </div>
  );
}
