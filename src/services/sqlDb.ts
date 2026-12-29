import { authFetch } from '../lib/firebase';
import type {
  AppSettings,
  DatabaseBackup,
  GasDatabaseInfo,
  GuruMapel,
  Kelas,
  RfidAttendanceLog,
  Siswa,
} from '../types';
import {
  clearPendingAbsensiLogs,
  DEFAULT_SETTINGS,
  enqueuePendingSyncOp,
  getPendingAbsensiLogs,
  getPendingSyncOps,
  LOCKED_GAS_URL,
  loadAllFromGas,
  normalizeSheetTime,
  type LoadedGasDatabase,
  type LoadedGasSyncDelta,
  type PendingSyncOp,
} from './gasDb';

const STORAGE_KEY_PENDING_OPS = 'sihad_pending_sync_ops_v1';
const STORAGE_KEY_SQL_META = 'sihad_sql_meta_v1';
const BATCH_CHUNK_SIZE = 200;

function savePendingOps(ops: PendingSyncOp[]): void {
  try {
    if (ops.length === 0) {
      localStorage.removeItem(STORAGE_KEY_PENDING_OPS);
    } else {
      localStorage.setItem(STORAGE_KEY_PENDING_OPS, JSON.stringify(ops));
    }
  } catch {
    // ignore storage errors
  }
}

export function getSqlMeta(): GasDatabaseInfo {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SQL_META);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GasDatabaseInfo>;
      return {
        url: 'postgresql://cloudsql',
        label: parsed.label || 'PostgreSQL Cloud SQL',
        lastSyncedAt: typeof parsed.lastSyncedAt === 'number' ? parsed.lastSyncedAt : undefined,
      };
    }
  } catch {
    // ignore
  }
  return {
    url: 'postgresql://cloudsql',
    label: 'PostgreSQL Cloud SQL',
  };
}

export function saveSqlMeta(lastSyncedAt: number, label = 'PostgreSQL Cloud SQL'): GasDatabaseInfo {
  const next: GasDatabaseInfo = {
    url: 'postgresql://cloudsql',
    label,
    lastSyncedAt,
  };
  try {
    localStorage.setItem(STORAGE_KEY_SQL_META, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

function normalizeSqlSettings(raw?: Partial<AppSettings>): AppSettings {
  const obj = (raw || {}) as Record<string, unknown>;
  const rawLogo =
    obj.logoUrl !== undefined && obj.logoUrl !== null ? String(obj.logoUrl).trim() : undefined;
  return {
    ...DEFAULT_SETTINGS,
    ...raw,
    jamBatasMasuk: normalizeSheetTime(obj.jamBatasMasuk, DEFAULT_SETTINGS.jamBatasMasuk),
    jamPulangStandar: normalizeSheetTime(obj.jamPulangStandar, DEFAULT_SETTINGS.jamPulangStandar),
    aktifkanSuaraScan:
      obj.aktifkanSuaraScan === undefined
        ? DEFAULT_SETTINGS.aktifkanSuaraScan
        : obj.aktifkanSuaraScan !== false && obj.aktifkanSuaraScan !== 'false',
    themeMode: (obj.themeMode as AppSettings['themeMode']) || DEFAULT_SETTINGS.themeMode,
    deviceMode: (obj.deviceMode as AppSettings['deviceMode']) || DEFAULT_SETTINGS.deviceMode,
    logoUrl: rawLogo === undefined ? DEFAULT_SETTINGS.logoUrl : rawLogo || DEFAULT_SETTINGS.logoUrl,
  };
}

async function parseApiJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { ok?: boolean; error?: string };
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `Gagal mengakses server database (${res.status}).`);
  }
  return data;
}

export async function loadSyncFromSqlApi(options: {
  includeMaster?: boolean;
  sinceUpdatedAt?: number;
}): Promise<LoadedGasSyncDelta> {
  const params = new URLSearchParams();
  params.set('includeMaster', options.includeMaster !== false ? '1' : '0');
  params.set('since', String(Math.max(0, Math.floor(options.sinceUpdatedAt || 0))));

  const res = await authFetch(`/api/db/sync?${params.toString()}`, { method: 'GET' });
  const json = await parseApiJson<{
    ok: true;
    delta: boolean;
    serverTime: number;
    label?: string;
    settings?: Partial<AppSettings>;
    kelas?: Kelas[];
    siswa?: Siswa[];
    guruMapel?: GuruMapel[];
    absensiRfid: RfidAttendanceLog[];
  }>(res);

  const info = saveSqlMeta(Number(json.serverTime) || Date.now(), json.label || 'PostgreSQL Cloud SQL');

  return {
    delta: Boolean(json.delta),
    info,
    settings: json.settings ? normalizeSqlSettings(json.settings) : undefined,
    kelas: Array.isArray(json.kelas) ? json.kelas : undefined,
    siswa: Array.isArray(json.siswa) ? json.siswa : undefined,
    guruMapel: Array.isArray(json.guruMapel) ? json.guruMapel : undefined,
    absensiRfid: Array.isArray(json.absensiRfid) ? json.absensiRfid : [],
  };
}

export async function loadAllFromSqlApi(): Promise<LoadedGasDatabase> {
  const data = await loadSyncFromSqlApi({ includeMaster: true, sinceUpdatedAt: 0 });
  return {
    info: data.info,
    settings: data.settings || DEFAULT_SETTINGS,
    kelas: data.kelas || [],
    siswa: data.siswa || [],
    guruMapel: data.guruMapel || [],
    absensiRfid: data.absensiRfid || [],
  };
}

export async function flushPendingSyncOpsToSql(): Promise<number> {
  let processed = 0;

  // Migrate any legacy pending RFID logs into the unified queue
  const pendingLogs = getPendingAbsensiLogs();
  if (pendingLogs.length > 0) {
    for (const log of pendingLogs) {
      enqueuePendingSyncOp({ type: 'saveAbsensi', data: log, ts: log.updatedAt || Date.now() });
    }
    clearPendingAbsensiLogs();
  }

  let ops = getPendingSyncOps();
  if (ops.length === 0) return 0;

  while (ops.length > 0) {
    const chunk = ops.slice(0, BATCH_CHUNK_SIZE);
    const res = await authFetch('/api/db/batch', {
      method: 'POST',
      body: JSON.stringify({ ops: chunk }),
    });
    await parseApiJson(res);
    processed += chunk.length;
    ops = ops.slice(chunk.length);
    savePendingOps(ops);
  }

  return processed;
}

export async function restoreSnapshotToSqlApi(backup: DatabaseBackup): Promise<void> {
  const res = await authFetch('/api/db/restore', {
    method: 'POST',
    body: JSON.stringify({
      settings: { ...DEFAULT_SETTINGS, ...(backup.data.settings || {}) },
      kelas: backup.data.kelas || [],
      siswa: backup.data.siswa || [],
      guruMapel: backup.data.guruMapel || [],
      absensiRfid: backup.data.absensiRfid || [],
    }),
  });
  const json = await parseApiJson<{ ok: true; serverTime: number }>(res);
  saveSqlMeta(Number(json.serverTime) || Date.now());
}

/**
 * One-click migration helper: reads existing Google Sheets (GAS) data and pushes it into PostgreSQL.
 */
export async function migrateFromGasToSql(secret = ''): Promise<LoadedGasDatabase> {
  const gasData = await loadAllFromGas({
    url: LOCKED_GAS_URL,
    label: 'Database Sekolah GAS',
    secret: secret.trim(),
  });

  const backup: DatabaseBackup = {
    appName: 'SIHAD',
    schemaVersion: 3,
    exportDate: new Date().toISOString(),
    timestamp: Date.now(),
    checksum: 'gas-migration',
    gasUrl: LOCKED_GAS_URL,
    data: {
      settings: gasData.settings,
      kelas: gasData.kelas,
      siswa: gasData.siswa,
      guruMapel: gasData.guruMapel,
      absensiRfid: gasData.absensiRfid,
    },
  };

  await restoreSnapshotToSqlApi(backup);
  return loadAllFromSqlApi();
}
