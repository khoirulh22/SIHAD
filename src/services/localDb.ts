import { AppSettings, GuruMapel, Kelas, RfidAttendanceLog, Siswa } from '../types';
import { DEFAULT_SETTINGS, normalizeAbsensiList, normalizeSheetTime } from './gasDb';

const STORAGE_KEYS = {
  SETTINGS: 'sihad_local_settings_v1',
  KELAS: 'sihad_local_kelas_v1',
  SISWA: 'sihad_local_siswa_v1',
  GURU: 'sihad_local_guru_v1',
  ABSENSI: 'sihad_local_absensi_v1',
} as const;

const IDB_NAME = 'sihad_fast_db_v1';
const IDB_VERSION = 1;
const IDB_STORE = 'snapshots';

export interface LocalDatabaseSnapshot {
  settings: AppSettings;
  kelas: Kelas[];
  siswa: Siswa[];
  guruMapel: GuruMapel[];
  absensiRfid: RfidAttendanceLog[];
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors (IndexedDB holds full dataset)
  }
}

// --- Asynchronous IndexedDB layer for high-volume (1,200+ siswa/hari) non-blocking persistence ---
let idbPromise: Promise<IDBDatabase | null> | null = null;

function openFastDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (idbPromise) return idbPromise;

  idbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return idbPromise;
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openFastDb();
  if (!db) return undefined;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openFastDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

// Debounced write timers so rapid RFID taps (1,200/day bursts) coalesce storage serialization
const pendingTimers = new Map<string, number>();

function scheduleStoragePersist<T>(
  storageKey: string,
  idbKey: string,
  value: T,
  mirrorToLocalStorage = true
): void {
  void idbSet(idbKey, value);

  if (!mirrorToLocalStorage) return;

  const existingTimer = pendingTimers.get(storageKey);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
  }

  const timerId = window.setTimeout(() => {
    pendingTimers.delete(storageKey);
    // Only mirror to synchronous localStorage if within safe size (~2,500 items) to prevent main-thread lag/quota overflow
    if (Array.isArray(value) && value.length > 2500) {
      return;
    }
    writeJson(storageKey, value);
  }, 350);

  pendingTimers.set(storageKey, timerId);
}

export function loadLocalDatabase(): LocalDatabaseSnapshot {
  const storedSettings = readJson<Partial<AppSettings>>(STORAGE_KEYS.SETTINGS, {});
  const kelas = readJson<Kelas[]>(STORAGE_KEYS.KELAS, []);
  const siswa = readJson<Siswa[]>(STORAGE_KEYS.SISWA, []);
  const guruMapel = readJson<GuruMapel[]>(STORAGE_KEYS.GURU, []);
  const absensiRfid = readJson<RfidAttendanceLog[]>(STORAGE_KEYS.ABSENSI, []);

  const mergedSettings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...storedSettings,
    jamBatasMasuk: normalizeSheetTime(storedSettings.jamBatasMasuk, DEFAULT_SETTINGS.jamBatasMasuk),
    jamPulangStandar: normalizeSheetTime(storedSettings.jamPulangStandar, DEFAULT_SETTINGS.jamPulangStandar),
  };

  return {
    settings: mergedSettings,
    kelas: Array.isArray(kelas) ? kelas : [],
    siswa: Array.isArray(siswa) ? siswa : [],
    guruMapel: Array.isArray(guruMapel) ? guruMapel : [],
    absensiRfid: normalizeAbsensiList(Array.isArray(absensiRfid) ? absensiRfid : []),
  };
}

export async function loadFastDatabaseSnapshot(): Promise<LocalDatabaseSnapshot | null> {
  try {
    const [settings, kelas, siswa, guruMapel, absensiRfid] = await Promise.all([
      idbGet<Partial<AppSettings>>('settings'),
      idbGet<Kelas[]>('kelas'),
      idbGet<Siswa[]>('siswa'),
      idbGet<GuruMapel[]>('guruMapel'),
      idbGet<RfidAttendanceLog[]>('absensiRfid'),
    ]);

    if (!settings && !kelas && !siswa && !guruMapel && !absensiRfid) {
      return null;
    }

    const fallback = loadLocalDatabase();
    const rawSettings = settings || fallback.settings;
    return {
      settings: {
        ...DEFAULT_SETTINGS,
        ...rawSettings,
        jamBatasMasuk: normalizeSheetTime(rawSettings.jamBatasMasuk, DEFAULT_SETTINGS.jamBatasMasuk),
        jamPulangStandar: normalizeSheetTime(rawSettings.jamPulangStandar, DEFAULT_SETTINGS.jamPulangStandar),
      },
      kelas: Array.isArray(kelas) ? kelas : fallback.kelas,
      siswa: Array.isArray(siswa) ? siswa : fallback.siswa,
      guruMapel: Array.isArray(guruMapel) ? guruMapel : fallback.guruMapel,
      absensiRfid: normalizeAbsensiList(Array.isArray(absensiRfid) ? absensiRfid : fallback.absensiRfid),
    };
  } catch {
    return null;
  }
}

export function saveLocalSettings(settings: AppSettings): void {
  writeJson(STORAGE_KEYS.SETTINGS, settings);
  void idbSet('settings', settings);
}

export function saveLocalKelas(kelas: Kelas[]): void {
  scheduleStoragePersist(STORAGE_KEYS.KELAS, 'kelas', kelas, true);
}

export function saveLocalSiswa(siswa: Siswa[]): void {
  scheduleStoragePersist(STORAGE_KEYS.SISWA, 'siswa', siswa, true);
}

export function saveLocalGuru(guru: GuruMapel[]): void {
  scheduleStoragePersist(STORAGE_KEYS.GURU, 'guruMapel', guru, true);
}

export function saveLocalAbsensi(absensi: RfidAttendanceLog[]): void {
  // Always persist full attendance archive to IndexedDB asynchronously,
  // and keep a light mirror in localStorage when small.
  scheduleStoragePersist(STORAGE_KEYS.ABSENSI, 'absensiRfid', absensi, absensi.length <= 2500);
}

export function saveLocalDatabaseSnapshot(snapshot: LocalDatabaseSnapshot): void {
  saveLocalSettings(snapshot.settings);
  saveLocalKelas(snapshot.kelas);
  saveLocalSiswa(snapshot.siswa);
  saveLocalGuru(snapshot.guruMapel);
  saveLocalAbsensi(snapshot.absensiRfid);
}
