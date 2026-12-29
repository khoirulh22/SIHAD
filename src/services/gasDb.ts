import {
  AppSettings,
  AttendanceSource,
  AttendanceStatus,
  DatabaseBackup,
  GasDatabaseInfo,
  Gender,
  GuruMapel,
  Kelas,
  RfidAttendanceLog,
  Siswa,
} from '../types';

export const LOCKED_GAS_URL =
  'https://script.google.com/macros/s/AKfycbyyhbriUw_8dxOh5cDD7rUXhaKqlPNAK3ZdJnw-ax7ZCUQ9ENZp4BY9YjS2t4UxpSfB/exec';

const STORAGE_KEY_GAS_CONFIG = 'sihad_gas_database_config_v1';
const STORAGE_KEY_PENDING_LOGS = 'sihad_pending_rfid_logs_v1';
const STORAGE_KEY_PENDING_OPS = 'sihad_pending_sync_ops_v1';

export type PendingSyncOp =
  | { type: 'saveSettings'; data: AppSettings; ts: number }
  | { type: 'saveKelas'; data: Kelas; ts: number }
  | { type: 'deleteKelas'; id: string; siswaIds: string[]; ts: number }
  | { type: 'importKelas'; data: Kelas[]; ts: number }
  | { type: 'saveSiswa'; data: Siswa; ts: number }
  | { type: 'deleteSiswa'; id: string; ts: number }
  | { type: 'importSiswa'; data: Siswa[]; ts: number }
  | { type: 'saveGuru'; data: GuruMapel; ts: number }
  | { type: 'deleteGuru'; id: string; ts: number }
  | { type: 'importGuru'; data: GuruMapel[]; ts: number }
  | { type: 'saveAbsensi'; data: RfidAttendanceLog; ts: number }
  | { type: 'deleteAbsensi'; id: string; ts: number };

export const DEFAULT_SETTINGS: AppSettings = {
  namaSekolah: 'Nama Sekolah Anda',
  npsn: '',
  alamatSekolah: '',
  teleponSekolah: '',
  emailSekolah: '',
  namaPengguna: 'Operator Presensi',
  nipPengguna: '',
  jabatan: 'Guru / Petugas Piket',
  semester: 'Ganjil',
  tahunAjaran: '2025/2026',
  kepalaSekolah: '',
  nipKepalaSekolah: '',
  jamBatasMasuk: '07:15',
  jamPulangStandar: '15:00',
  aktifkanSuaraScan: true,
  themeMode: 'light',
  deviceMode: 'responsive',
  logoUrl: '/favicon.ico',
};

export interface LoadedGasDatabase {
  info: GasDatabaseInfo;
  settings: AppSettings;
  kelas: Kelas[];
  siswa: Siswa[];
  guruMapel: GuruMapel[];
  absensiRfid: RfidAttendanceLog[];
}

export function normalizeUid(uid: string): string {
  return uid.trim().replace(/\s+/g, '').toUpperCase();
}

export function formatLocalDate(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatLocalTime(date = new Date()): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  const s = String(date.getSeconds()).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function isValidGasUrl(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getGasConfig(): GasDatabaseInfo {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GAS_CONFIG);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GasDatabaseInfo>;
      return {
        url: LOCKED_GAS_URL,
        label: (parsed.label || 'Database Sekolah GAS').trim(),
        secret: parsed.secret ? String(parsed.secret) : '',
        lastSyncedAt: typeof parsed.lastSyncedAt === 'number' ? parsed.lastSyncedAt : undefined,
      };
    }
  } catch {
    // ignore storage errors and fall back to locked default
  }
  return {
    url: LOCKED_GAS_URL,
    label: 'Database Sekolah GAS',
    secret: '',
  };
}

export function saveGasConfig(info: GasDatabaseInfo | null): void {
  try {
    const current = getGasConfig();
    const next: GasDatabaseInfo = {
      url: LOCKED_GAS_URL,
      label: (info?.label || current.label || 'Database Sekolah GAS').trim(),
      secret: info?.secret !== undefined ? info.secret : current.secret || '',
      lastSyncedAt: info?.lastSyncedAt || Date.now(),
    };
    localStorage.setItem(STORAGE_KEY_GAS_CONFIG, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function getPendingAbsensiLogs(): RfidAttendanceLog[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PENDING_LOGS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RfidAttendanceLog[]) : [];
  } catch {
    return [];
  }
}

export function clearPendingAbsensiLogs(): void {
  try {
    localStorage.removeItem(STORAGE_KEY_PENDING_LOGS);
  } catch {
    // ignore storage errors
  }
}

export function getPendingSyncOps(): PendingSyncOp[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PENDING_OPS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingSyncOp[]) : [];
  } catch {
    return [];
  }
}

function savePendingSyncOps(ops: PendingSyncOp[]): void {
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

export function getTotalPendingSyncCount(): number {
  return getPendingAbsensiLogs().length + getPendingSyncOps().length;
}

export function enqueuePendingSyncOp(op: PendingSyncOp): number {
  const existing = getPendingSyncOps();
  let filtered = existing;

  if (op.type === 'saveSettings') {
    filtered = existing.filter((item) => item.type !== 'saveSettings');
  } else if (op.type === 'saveKelas') {
    filtered = existing.filter(
      (item) =>
        !(
          (item.type === 'saveKelas' && item.data.id === op.data.id) ||
          (item.type === 'deleteKelas' && item.id === op.data.id)
        )
    );
  } else if (op.type === 'deleteKelas') {
    filtered = existing.filter(
      (item) =>
        !(
          (item.type === 'saveKelas' && item.data.id === op.id) ||
          (item.type === 'deleteKelas' && item.id === op.id)
        )
    );
  } else if (op.type === 'saveSiswa') {
    filtered = existing.filter(
      (item) =>
        !(
          (item.type === 'saveSiswa' && item.data.id === op.data.id) ||
          (item.type === 'deleteSiswa' && item.id === op.data.id)
        )
    );
  } else if (op.type === 'deleteSiswa') {
    filtered = existing.filter(
      (item) =>
        !(
          (item.type === 'saveSiswa' && item.data.id === op.id) ||
          (item.type === 'deleteSiswa' && item.id === op.id)
        )
    );
  } else if (op.type === 'saveGuru') {
    filtered = existing.filter(
      (item) =>
        !(
          (item.type === 'saveGuru' && item.data.id === op.data.id) ||
          (item.type === 'deleteGuru' && item.id === op.data.id)
        )
    );
  } else if (op.type === 'deleteGuru') {
    filtered = existing.filter(
      (item) =>
        !(
          (item.type === 'saveGuru' && item.data.id === op.id) ||
          (item.type === 'deleteGuru' && item.id === op.id)
        )
    );
  } else if (op.type === 'saveAbsensi') {
    filtered = existing.filter(
      (item) =>
        !(
          (item.type === 'saveAbsensi' && item.data.id === op.data.id) ||
          (item.type === 'deleteAbsensi' && item.id === op.data.id)
        )
    );
  } else if (op.type === 'deleteAbsensi') {
    filtered = existing.filter(
      (item) =>
        !(
          (item.type === 'saveAbsensi' && item.data.id === op.id) ||
          (item.type === 'deleteAbsensi' && item.id === op.id)
        )
    );
  }

  const next = [...filtered, op];
  savePendingSyncOps(next);
  return getPendingAbsensiLogs().length + next.length;
}

interface GasApiResponse {
  ok?: boolean;
  error?: string;
  label?: string;
  delta?: boolean;
  serverTime?: number;
  settings?: Partial<AppSettings>;
  kelas?: unknown[];
  siswa?: unknown[];
  guruMapel?: unknown[];
  absensiRfid?: unknown[];
}

// Runtime capability flags so upgraded GAS endpoints use batchSync/loadSync automatically
// while older deployed GAS scripts seamlessly fall back without errors.
let gasBatchSupported = true;
let gasDeltaSupported = true;

export function isDeltaSyncSupported(): boolean {
  return gasDeltaSupported;
}

function isUnknownActionError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /Action tidak dikenal/i.test(msg);
}

async function gasGet(
  config: GasDatabaseInfo,
  action: string,
  extraParams?: Record<string, string>
): Promise<GasApiResponse> {
  const url = new URL(LOCKED_GAS_URL);
  url.searchParams.set('action', action);
  if (config.secret) {
    url.searchParams.set('secret', config.secret);
  }
  if (extraParams) {
    for (const [k, v] of Object.entries(extraParams)) {
      url.searchParams.set(k, v);
    }
  }
  url.searchParams.set('_t', String(Date.now()));

  const res = await fetch(url.toString(), {
    method: 'GET',
    redirect: 'follow',
  });

  if (!res.ok) {
    throw new Error(`Server GAS mengembalikan status ${res.status}.`);
  }

  const text = await res.text();
  let json: GasApiResponse;
  try {
    json = JSON.parse(text) as GasApiResponse;
  } catch {
    throw new Error(
      'Respons dari URL GAS bukan JSON yang valid. Pastikan deployment Web App diatur ke "Siapa saja (Anyone)".'
    );
  }

  if (json.ok === false) {
    throw new Error(json.error || 'Permintaan GET ke GAS ditolak.');
  }

  return json;
}

async function gasPost(
  config: GasDatabaseInfo,
  action: string,
  payload: Record<string, unknown>
): Promise<GasApiResponse> {
  // Use text/plain so the browser treats this as a CORS simple request (no OPTIONS preflight, which GAS does not handle).
  const res = await fetch(LOCKED_GAS_URL, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action,
      secret: config.secret || '',
      ...payload,
    }),
  });

  if (!res.ok) {
    throw new Error(`Server GAS mengembalikan status ${res.status}.`);
  }

  const text = await res.text();
  let json: GasApiResponse;
  try {
    json = JSON.parse(text) as GasApiResponse;
  } catch {
    throw new Error('Respons server GAS bukan JSON yang valid.');
  }

  if (json.ok === false) {
    throw new Error(json.error || 'Permintaan POST ke GAS ditolak.');
  }

  return json;
}

export function normalizeSheetDate(rawValue: unknown, idFallback?: string): string {
  const str = String(rawValue || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;

  if (idFallback) {
    const idMatch = String(idFallback).match(/^(?:rfid|abs)-(\d{4}-\d{2}-\d{2})-/);
    if (idMatch) return idMatch[1];
  }

  const isoMatch = str.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):/);
  if (isoMatch) {
    if (isoMatch[2] === '00' && isoMatch[3] === '00') {
      return isoMatch[1];
    }
    const parsed = new Date(str);
    if (!Number.isNaN(parsed.getTime())) {
      return formatLocalDate(parsed);
    }
    return isoMatch[1];
  }

  return str;
}

export function normalizeSheetTime(
  rawValue: unknown,
  fallback = '',
  includeSeconds = false
): string {
  const str = String(rawValue || '').trim();
  if (!str) return fallback;

  const hhmmMatch = str.match(/^(\d{2}:\d{2}(?::\d{2})?)/);
  if (hhmmMatch && !str.includes('T')) {
    const t = hhmmMatch[1];
    if (includeSeconds) {
      return t.length === 5 ? `${t}:00` : t.slice(0, 8);
    }
    return t.slice(0, 5);
  }

  const isoMatch = str.match(/^\d{4}-\d{2}-\d{2}T(\d{2}:\d{2}:\d{2})/);
  if (isoMatch) {
    return includeSeconds ? isoMatch[1] : isoMatch[1].slice(0, 5);
  }

  return fallback;
}

function normalizeSettings(raw?: Partial<AppSettings>): AppSettings {
  const obj = (raw || {}) as Record<string, unknown>;
  const rawLogo = obj.logoUrl !== undefined && obj.logoUrl !== null ? String(obj.logoUrl).trim() : undefined;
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

function normalizeKelasList(raw?: unknown[]): Kelas[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => item as Record<string, unknown>)
    .filter((r) => Boolean(r?.id) && Boolean(r?.nama))
    .map((r) => ({
      id: String(r.id),
      nama: String(r.nama || ''),
      tingkat: (['X', 'XI', 'XII', 'Lainnya'].includes(String(r.tingkat))
        ? r.tingkat
        : 'X') as Kelas['tingkat'],
      jurusan: String(r.jurusan || 'Umum'),
      waliKelas: String(r.waliKelas || '-'),
      tahunAjaran: String(r.tahunAjaran || DEFAULT_SETTINGS.tahunAjaran),
      createdAt: Number(r.createdAt) || Date.now(),
    }));
}

function normalizeSiswaList(raw?: unknown[]): Siswa[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => item as Record<string, unknown>)
    .filter((r) => Boolean(r?.id) && Boolean(r?.namaLengkap))
    .map((r) => ({
      id: String(r.id),
      rfidUid: normalizeUid(String(r.rfidUid || '')),
      nisn: String(r.nisn || ''),
      nis: String(r.nis || ''),
      namaLengkap: String(r.namaLengkap || ''),
      jenisKelamin: (r.jenisKelamin === 'P' ? 'P' : 'L') as Gender,
      kelasId: String(r.kelasId || ''),
      nomorTelepon: String(r.nomorTelepon || ''),
      statusAktif: r.statusAktif !== false && r.statusAktif !== 'false',
      createdAt: Number(r.createdAt) || Date.now(),
    }))
    .sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap));
}

function normalizeGuruList(raw?: unknown[]): GuruMapel[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => item as Record<string, unknown>)
    .filter((r) => Boolean(r?.id) && Boolean(r?.namaGuru))
    .map((r) => ({
      id: String(r.id),
      namaGuru: String(r.namaGuru || ''),
      nip: String(r.nip || '-'),
      mataPelajaran: String(r.mataPelajaran || ''),
      kontak: String(r.kontak || ''),
      createdAt: Number(r.createdAt) || Date.now(),
    }))
    .sort((a, b) => a.namaGuru.localeCompare(b.namaGuru));
}

export function normalizeAbsensiList(raw?: unknown[]): RfidAttendanceLog[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => item as Record<string, unknown>)
    .filter((r) => Boolean(r?.id) && Boolean(r?.tanggal) && Boolean(r?.siswaId))
    .map((r) => {
      const id = String(r.id);
      return {
        id,
        tanggal: normalizeSheetDate(r.tanggal, id),
        waktuMasuk: normalizeSheetTime(r.waktuMasuk, '', true),
        waktuPulang: normalizeSheetTime(r.waktuPulang, '', true),
        rfidUid: normalizeUid(String(r.rfidUid || '')),
        siswaId: String(r.siswaId || ''),
        siswaNama: String(r.siswaNama || ''),
        siswaNisn: String(r.siswaNisn || ''),
        kelasId: String(r.kelasId || ''),
        kelasNama: String(r.kelasNama || ''),
        jenisKelamin: (r.jenisKelamin === 'P' ? 'P' : 'L') as Gender,
        status: (['H', 'T', 'I', 'S', 'A', 'D'].includes(String(r.status))
          ? r.status
          : 'H') as AttendanceStatus,
        keterangan: String(r.keterangan || ''),
        sumber: (['RFID', 'NFC', 'NIS', 'Manual'].includes(String(r.sumber))
          ? r.sumber
          : 'RFID') as AttendanceSource,
        updatedAt: Number(r.updatedAt) || Date.now(),
      };
    })
    .sort((a, b) => {
      if (a.tanggal !== b.tanggal) return b.tanggal.localeCompare(a.tanggal);
      const timeA = a.waktuPulang || a.waktuMasuk || '';
      const timeB = b.waktuPulang || b.waktuMasuk || '';
      return timeB.localeCompare(timeA);
    });
}

export async function loadAllFromGas(config: GasDatabaseInfo): Promise<LoadedGasDatabase> {
  const res = await gasGet(config, 'loadAll');
  const nextInfo: GasDatabaseInfo = {
    url: LOCKED_GAS_URL,
    label: (res.label || config.label || 'Database Sekolah GAS').trim(),
    secret: config.secret || '',
    lastSyncedAt: Number(res.serverTime) || Date.now(),
  };
  saveGasConfig(nextInfo);

  return {
    info: nextInfo,
    settings: normalizeSettings(res.settings),
    kelas: normalizeKelasList(res.kelas),
    siswa: normalizeSiswaList(res.siswa),
    guruMapel: normalizeGuruList(res.guruMapel),
    absensiRfid: normalizeAbsensiList(res.absensiRfid),
  };
}

export interface LoadedGasSyncDelta {
  delta: boolean;
  info: GasDatabaseInfo;
  settings?: AppSettings;
  kelas?: Kelas[];
  siswa?: Siswa[];
  guruMapel?: GuruMapel[];
  absensiRfid: RfidAttendanceLog[];
}

export function mergeAbsensiDelta(
  existing: RfidAttendanceLog[],
  incoming: RfidAttendanceLog[]
): RfidAttendanceLog[] {
  if (incoming.length === 0) return existing;
  const byId = new Map<string, RfidAttendanceLog>();
  for (let i = 0; i < existing.length; i++) {
    byId.set(existing[i].id, existing[i]);
  }
  for (let i = 0; i < incoming.length; i++) {
    byId.set(incoming[i].id, incoming[i]);
  }
  return Array.from(byId.values()).sort((a, b) => {
    if (a.tanggal !== b.tanggal) return b.tanggal.localeCompare(a.tanggal);
    const timeA = a.waktuPulang || a.waktuMasuk || '';
    const timeB = b.waktuPulang || b.waktuMasuk || '';
    return timeB.localeCompare(timeA);
  });
}

export async function loadSyncFromGas(
  config: GasDatabaseInfo,
  options: { includeMaster?: boolean; sinceUpdatedAt?: number } = {}
): Promise<LoadedGasSyncDelta> {
  const includeMaster = options.includeMaster !== false;
  const since = Math.max(0, Math.floor(options.sinceUpdatedAt || 0));

  if (!gasDeltaSupported) {
    const full = await loadAllFromGas(config);
    return {
      delta: false,
      info: full.info,
      settings: full.settings,
      kelas: full.kelas,
      siswa: full.siswa,
      guruMapel: full.guruMapel,
      absensiRfid: full.absensiRfid,
    };
  }

  try {
    const res = await gasGet(config, 'loadSync', {
      includeMaster: includeMaster ? '1' : '0',
      since: String(since),
    });

    const nextInfo: GasDatabaseInfo = {
      url: LOCKED_GAS_URL,
      label: (res.label || config.label || 'Database Sekolah GAS').trim(),
      secret: config.secret || '',
      lastSyncedAt: Number(res.serverTime) || Date.now(),
    };
    saveGasConfig(nextInfo);

    return {
      delta: Boolean(res.delta),
      info: nextInfo,
      settings: res.settings ? normalizeSettings(res.settings) : undefined,
      kelas: Array.isArray(res.kelas) ? normalizeKelasList(res.kelas) : undefined,
      siswa: Array.isArray(res.siswa) ? normalizeSiswaList(res.siswa) : undefined,
      guruMapel: Array.isArray(res.guruMapel) ? normalizeGuruList(res.guruMapel) : undefined,
      absensiRfid: normalizeAbsensiList(res.absensiRfid),
    };
  } catch (err) {
    if (isUnknownActionError(err)) {
      gasDeltaSupported = false;
      const full = await loadAllFromGas(config);
      return {
        delta: false,
        info: full.info,
        settings: full.settings,
        kelas: full.kelas,
        siswa: full.siswa,
        guruMapel: full.guruMapel,
        absensiRfid: full.absensiRfid,
      };
    }
    throw err;
  }
}

export async function testAndConnectGas(
  _url: string = LOCKED_GAS_URL,
  label = 'Database Sekolah GAS',
  secret = ''
): Promise<LoadedGasDatabase> {
  const candidate: GasDatabaseInfo = {
    url: LOCKED_GAS_URL,
    label: label.trim() || 'Database Sekolah GAS',
    secret: secret.trim(),
  };
  return loadAllFromGas(candidate);
}

// --- CRUD Mutations ---
export async function saveSettingsToGas(config: GasDatabaseInfo, settings: AppSettings): Promise<void> {
  await gasPost(config, 'saveSettings', { settings });
}

export async function saveKelasToGas(config: GasDatabaseInfo, kelas: Kelas): Promise<void> {
  await gasPost(config, 'saveKelas', { kelas });
}

export async function deleteKelasFromGas(
  config: GasDatabaseInfo,
  kelasId: string,
  siswaIds: string[]
): Promise<void> {
  await gasPost(config, 'deleteKelas', { id: kelasId, siswaIds });
}

export async function appendBatchKelasToGas(config: GasDatabaseInfo, list: Kelas[]): Promise<void> {
  if (list.length === 0) return;
  await gasPost(config, 'importKelas', { items: list });
}

export async function saveSiswaToGas(config: GasDatabaseInfo, siswa: Siswa): Promise<void> {
  await gasPost(config, 'saveSiswa', { siswa: { ...siswa, rfidUid: normalizeUid(siswa.rfidUid) } });
}

export async function deleteSiswaFromGas(config: GasDatabaseInfo, siswaId: string): Promise<void> {
  await gasPost(config, 'deleteSiswa', { id: siswaId });
}

export async function appendBatchSiswaToGas(config: GasDatabaseInfo, list: Siswa[]): Promise<void> {
  if (list.length === 0) return;
  await gasPost(config, 'importSiswa', {
    items: list.map((s) => ({ ...s, rfidUid: normalizeUid(s.rfidUid) })),
  });
}

export async function saveGuruToGas(config: GasDatabaseInfo, guru: GuruMapel): Promise<void> {
  await gasPost(config, 'saveGuru', { guru });
}

export async function deleteGuruFromGas(config: GasDatabaseInfo, guruId: string): Promise<void> {
  await gasPost(config, 'deleteGuru', { id: guruId });
}

export async function appendBatchGuruToGas(config: GasDatabaseInfo, list: GuruMapel[]): Promise<void> {
  if (list.length === 0) return;
  await gasPost(config, 'importGuru', { items: list });
}

export async function saveAbsensiLogToGas(
  config: GasDatabaseInfo,
  log: RfidAttendanceLog
): Promise<void> {
  await gasPost(config, 'saveAbsensi', {
    log: { ...log, rfidUid: normalizeUid(log.rfidUid) },
  });
}

export async function deleteAbsensiLogFromGas(config: GasDatabaseInfo, logId: string): Promise<void> {
  await gasPost(config, 'deleteAbsensi', { id: logId });
}

export async function restoreSnapshotToGas(
  config: GasDatabaseInfo,
  backup: DatabaseBackup
): Promise<void> {
  await gasPost(config, 'restoreSnapshot', {
    settings: { ...DEFAULT_SETTINGS, ...(backup.data.settings || {}) },
    kelas: backup.data.kelas || [],
    siswa: (backup.data.siswa || []).map((s) => ({
      ...s,
      rfidUid: normalizeUid(s.rfidUid || ''),
    })),
    guruMapel: backup.data.guruMapel || [],
    absensiRfid: (backup.data.absensiRfid || []).map((a) => ({
      ...a,
      rfidUid: normalizeUid(a.rfidUid || ''),
    })),
  });
}

async function executeSingleOpToGas(config: GasDatabaseInfo, op: PendingSyncOp): Promise<void> {
  switch (op.type) {
    case 'saveSettings':
      await saveSettingsToGas(config, op.data);
      break;
    case 'saveKelas':
      await saveKelasToGas(config, op.data);
      break;
    case 'deleteKelas':
      await deleteKelasFromGas(config, op.id, op.siswaIds);
      break;
    case 'importKelas':
      await appendBatchKelasToGas(config, op.data);
      break;
    case 'saveSiswa':
      await saveSiswaToGas(config, op.data);
      break;
    case 'deleteSiswa':
      await deleteSiswaFromGas(config, op.id);
      break;
    case 'importSiswa':
      await appendBatchSiswaToGas(config, op.data);
      break;
    case 'saveGuru':
      await saveGuruToGas(config, op.data);
      break;
    case 'deleteGuru':
      await deleteGuruFromGas(config, op.id);
      break;
    case 'importGuru':
      await appendBatchGuruToGas(config, op.data);
      break;
    case 'saveAbsensi':
      await saveAbsensiLogToGas(config, op.data);
      break;
    case 'deleteAbsensi':
      await deleteAbsensiLogFromGas(config, op.id);
      break;
  }
}

function serializeOpForBatch(op: PendingSyncOp): PendingSyncOp {
  if (op.type === 'saveSiswa') {
    return { ...op, data: { ...op.data, rfidUid: normalizeUid(op.data.rfidUid) } };
  }
  if (op.type === 'importSiswa') {
    return {
      ...op,
      data: op.data.map((s) => ({ ...s, rfidUid: normalizeUid(s.rfidUid) })),
    };
  }
  if (op.type === 'saveAbsensi') {
    return { ...op, data: { ...op.data, rfidUid: normalizeUid(op.data.rfidUid) } };
  }
  return op;
}

const BATCH_CHUNK_SIZE = 150;
const FALLBACK_WORKER_CONCURRENCY = 4;

export async function flushPendingSyncOpsToGas(config: GasDatabaseInfo): Promise<number> {
  let processed = 0;

  // Migrate any legacy pending RFID logs into unified pending ops queue so they benefit from batchSync
  const pendingLogs = getPendingAbsensiLogs();
  if (pendingLogs.length > 0) {
    for (const log of pendingLogs) {
      enqueuePendingSyncOp({ type: 'saveAbsensi', data: log, ts: log.updatedAt || Date.now() });
    }
    clearPendingAbsensiLogs();
  }

  let ops = getPendingSyncOps();
  if (ops.length === 0) return 0;

  // 1. Fast path: single-request batchSync chunking (ideal for 1,200+ scans/edits per day)
  if (gasBatchSupported) {
    try {
      while (ops.length > 0) {
        const chunk = ops.slice(0, BATCH_CHUNK_SIZE).map(serializeOpForBatch);
        await gasPost(config, 'batchSync', { ops: chunk });
        processed += chunk.length;
        ops = ops.slice(chunk.length);
        savePendingSyncOps(ops);
      }
      return processed;
    } catch (err) {
      if (isUnknownActionError(err)) {
        gasBatchSupported = false;
      } else {
        savePendingSyncOps(ops);
        throw err;
      }
    }
  }

  // 2. Fallback path for legacy GAS deployments: bounded concurrent worker pool (4x faster than sequential)
  const completedIndices = new Set<number>();
  let nextIndex = 0;
  let firstError: unknown = null;

  const persistRemaining = () => {
    const remaining = ops.filter((_, idx) => !completedIndices.has(idx));
    savePendingSyncOps(remaining);
  };

  const worker = async () => {
    while (true) {
      if (firstError) return;
      const idx = nextIndex++;
      if (idx >= ops.length) return;
      try {
        await executeSingleOpToGas(config, ops[idx]);
        completedIndices.add(idx);
        processed += 1;
        if (completedIndices.size % 5 === 0) {
          persistRemaining();
        }
      } catch (err) {
        firstError = err;
        return;
      }
    }
  };

  const workerCount = Math.min(FALLBACK_WORKER_CONCURRENCY, ops.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  persistRemaining();

  if (firstError) {
    throw firstError;
  }

  return processed;
}

export function buildBackupFromState(
  settings: AppSettings,
  kelas: Kelas[],
  siswa: Siswa[],
  guruMapel: GuruMapel[],
  absensiRfid: RfidAttendanceLog[],
  gasUrl?: string
): DatabaseBackup {
  const str = `${kelas.length}-${siswa.length}-${absensiRfid.length}-${Date.now()}`;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }

  return {
    appName: 'SIHAD RFID (GAS Database)',
    schemaVersion: 3,
    exportDate: new Date().toISOString(),
    timestamp: Date.now(),
    checksum: Math.abs(hash).toString(16),
    gasUrl,
    data: {
      settings,
      kelas,
      siswa,
      guruMapel,
      absensiRfid,
    },
  };
}

export const GAS_BACKEND_TEMPLATE = `/**
 * SIHAD (Sistem Informasi Kehadiran) - High-Speed Google Apps Script Backend
 * Mendukung batchSync (tulis massal 1 kali flush) dan loadSync (delta harian)
 * untuk skala 1.200+ siswa/hari tanpa lambat.
 *
 * Cara pasang:
 * Ekstensi > Apps Script > tempel kode ini > Terapkan > Deployment Baru > Aplikasi Web
 * (Jalankan sebagai: Saya, Yang memiliki akses: Siapa saja).
 */

const API_SECRET = ''; // Opsional: isi token rahasia jika ingin mengunci endpoint

const TABS = {
  PENGATURAN: { name: 'Pengaturan', headers: ['key', 'value'] },
  KELAS: { name: 'Kelas', headers: ['id', 'nama', 'tingkat', 'jurusan', 'waliKelas', 'tahunAjaran', 'createdAt'] },
  SISWA: { name: 'Siswa', headers: ['id', 'rfidUid', 'nisn', 'nis', 'namaLengkap', 'jenisKelamin', 'kelasId', 'nomorTelepon', 'statusAktif', 'createdAt'] },
  GURU: { name: 'GuruMapel', headers: ['id', 'namaGuru', 'nip', 'mataPelajaran', 'kontak', 'createdAt'] },
  ABSENSI: { name: 'AbsensiRFID', headers: ['id', 'tanggal', 'waktuMasuk', 'waktuPulang', 'rfidUid', 'siswaId', 'siswaNama', 'siswaNisn', 'kelasId', 'kelasNama', 'jenisKelamin', 'status', 'keterangan', 'sumber', 'updatedAt'] }
};

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function checkSecret(provided) {
  if (!API_SECRET) return true;
  return String(provided || '') === API_SECRET;
}

function ensureSheet(ss, tab) {
  var sheet = ss.getSheetByName(tab.name);
  if (!sheet) {
    sheet = ss.insertSheet(tab.name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(tab.headers);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function toRowValues(headers, item) {
  return headers.map(function (h) {
    var val = item && item[h] !== undefined && item[h] !== null ? item[h] : '';
    return typeof val === 'boolean' ? String(val) : String(val);
  });
}

function readObjects(sheet, headers, minUpdatedAt) {
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getDisplayValues();
  var updatedAtCol = minUpdatedAt > 0 ? headers.indexOf('updatedAt') : -1;
  var out = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    if (!row[0]) continue;
    if (updatedAtCol >= 0) {
      var ts = Number(row[updatedAtCol]) || 0;
      if (ts > 0 && ts < minUpdatedAt) continue;
    }
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      obj[headers[c]] = row[c] !== undefined ? row[c] : '';
    }
    out.push(obj);
  }
  return out;
}

function upsertById(sheet, headers, item) {
  if (!item || !item.id) return;
  var rowValues = toRowValues(headers, item);
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var found = sheet.getRange(2, 1, lastRow - 1, 1)
      .createTextFinder(String(item.id))
      .matchEntireCell(true)
      .findNext();
    if (found) {
      sheet.getRange(found.getRow(), 1, 1, headers.length)
        .setNumberFormat('@')
        .setValues([rowValues]);
      return;
    }
  }
  sheet.getRange(lastRow + 1, 1, 1, headers.length)
    .setNumberFormat('@')
    .setValues([rowValues]);
}

function upsertBatch(sheet, headers, items) {
  if (!items || items.length === 0) return;
  var dedupedMap = {};
  var dedupedList = [];
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (!it || !it.id) continue;
    var key = String(it.id);
    if (dedupedMap[key] === undefined) {
      dedupedMap[key] = dedupedList.length;
      dedupedList.push(it);
    } else {
      dedupedList[dedupedMap[key]] = it;
    }
  }
  if (dedupedList.length === 0) return;

  var lastRow = sheet.getLastRow();
  var rowIndexById = {};
  if (lastRow > 1) {
    var idValues = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
    for (var r = 0; r < idValues.length; r++) {
      var idStr = String(idValues[r][0] || '');
      if (idStr) rowIndexById[idStr] = r + 2;
    }
  }

  var appendRows = [];
  for (var k = 0; k < dedupedList.length; k++) {
    var item = dedupedList[k];
    var rowValues = toRowValues(headers, item);
    var existingRow = rowIndexById[String(item.id)];
    if (existingRow) {
      sheet.getRange(existingRow, 1, 1, headers.length)
        .setNumberFormat('@')
        .setValues([rowValues]);
    } else {
      appendRows.push(rowValues);
    }
  }

  if (appendRows.length > 0) {
    sheet.getRange(lastRow + 1, 1, appendRows.length, headers.length)
      .setNumberFormat('@')
      .setValues(appendRows);
  }
}

function deleteByIds(sheet, idSet) {
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return;
  var ids = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
  for (var i = ids.length - 1; i >= 0; i--) {
    if (idSet[String(ids[i][0])]) {
      sheet.deleteRow(i + 2);
    }
  }
}

function overwriteSheet(sheet, headers, rows) {
  sheet.clearContents();
  var matrix = [headers].concat(rows.map(function (r) {
    return r.map(function (cell) {
      return cell !== undefined && cell !== null ? String(cell) : '';
    });
  }));
  sheet.getRange(1, 1, matrix.length, headers.length)
    .setNumberFormat('@')
    .setValues(matrix);
  sheet.setFrozenRows(1);
}

function readSettingsObj(shSet) {
  var settings = {};
  var setValues = shSet.getDataRange().getDisplayValues();
  for (var i = 1; i < setValues.length; i++) {
    if (setValues[i][0]) settings[String(setValues[i][0])] = setValues[i][1];
  }
  return settings;
}

function applySingleOp(ss, action, body) {
  if (action === 'saveSettings') {
    var shSet = ensureSheet(ss, TABS.PENGATURAN);
    var rows = Object.keys(body.settings || {}).map(function (k) {
      return [k, String(body.settings[k] !== undefined ? body.settings[k] : '')];
    });
    overwriteSheet(shSet, TABS.PENGATURAN.headers, rows);
  } else if (action === 'saveKelas') {
    upsertById(ensureSheet(ss, TABS.KELAS), TABS.KELAS.headers, body.kelas);
  } else if (action === 'deleteKelas') {
    var kDel = {}; kDel[String(body.id)] = true;
    deleteByIds(ensureSheet(ss, TABS.KELAS), kDel);
    var sDel = {};
    (body.siswaIds || []).forEach(function (id) { sDel[String(id)] = true; });
    if (Object.keys(sDel).length > 0) deleteByIds(ensureSheet(ss, TABS.SISWA), sDel);
  } else if (action === 'importKelas') {
    upsertBatch(ensureSheet(ss, TABS.KELAS), TABS.KELAS.headers, body.items || []);
  } else if (action === 'saveSiswa') {
    upsertById(ensureSheet(ss, TABS.SISWA), TABS.SISWA.headers, body.siswa);
  } else if (action === 'deleteSiswa') {
    var sd = {}; sd[String(body.id)] = true;
    deleteByIds(ensureSheet(ss, TABS.SISWA), sd);
  } else if (action === 'importSiswa') {
    upsertBatch(ensureSheet(ss, TABS.SISWA), TABS.SISWA.headers, body.items || []);
  } else if (action === 'saveGuru') {
    upsertById(ensureSheet(ss, TABS.GURU), TABS.GURU.headers, body.guru);
  } else if (action === 'deleteGuru') {
    var gd = {}; gd[String(body.id)] = true;
    deleteByIds(ensureSheet(ss, TABS.GURU), gd);
  } else if (action === 'importGuru') {
    upsertBatch(ensureSheet(ss, TABS.GURU), TABS.GURU.headers, body.items || []);
  } else if (action === 'saveAbsensi') {
    upsertById(ensureSheet(ss, TABS.ABSENSI), TABS.ABSENSI.headers, body.log);
  } else if (action === 'deleteAbsensi') {
    var ad = {}; ad[String(body.id)] = true;
    deleteByIds(ensureSheet(ss, TABS.ABSENSI), ad);
  } else if (action === 'restoreSnapshot') {
    var sRows = Object.keys(body.settings || {}).map(function (k) {
      return [k, String(body.settings[k] !== undefined ? body.settings[k] : '')];
    });
    overwriteSheet(ensureSheet(ss, TABS.PENGATURAN), TABS.PENGATURAN.headers, sRows);
    overwriteSheet(ensureSheet(ss, TABS.KELAS), TABS.KELAS.headers, (body.kelas || []).map(function (r) {
      return toRowValues(TABS.KELAS.headers, r);
    }));
    overwriteSheet(ensureSheet(ss, TABS.SISWA), TABS.SISWA.headers, (body.siswa || []).map(function (r) {
      return toRowValues(TABS.SISWA.headers, r);
    }));
    overwriteSheet(ensureSheet(ss, TABS.GURU), TABS.GURU.headers, (body.guruMapel || []).map(function (r) {
      return toRowValues(TABS.GURU.headers, r);
    }));
    overwriteSheet(ensureSheet(ss, TABS.ABSENSI), TABS.ABSENSI.headers, (body.absensiRfid || []).map(function (r) {
      return toRowValues(TABS.ABSENSI.headers, r);
    }));
  } else {
    throw new Error('Action tidak dikenal: ' + action);
  }
}

function applyBatchOps(ss, ops) {
  var absSaves = [];
  var siswaSaves = [];
  var kelasSaves = [];
  var guruSaves = [];
  var absDeletes = {};
  var siswaDeletes = {};
  var guruDeletes = {};
  var latestSettings = null;
  var otherOps = [];

  for (var i = 0; i < ops.length; i++) {
    var op = ops[i];
    if (!op || !op.type) continue;
    if (op.type === 'saveAbsensi' && op.data) {
      delete absDeletes[String(op.data.id)];
      absSaves.push(op.data);
    } else if (op.type === 'deleteAbsensi' && op.id) {
      absDeletes[String(op.id)] = true;
    } else if (op.type === 'saveSiswa' && op.data) {
      delete siswaDeletes[String(op.data.id)];
      siswaSaves.push(op.data);
    } else if (op.type === 'importSiswa' && op.data) {
      siswaSaves = siswaSaves.concat(op.data);
    } else if (op.type === 'deleteSiswa' && op.id) {
      siswaDeletes[String(op.id)] = true;
    } else if (op.type === 'saveKelas' && op.data) {
      kelasSaves.push(op.data);
    } else if (op.type === 'importKelas' && op.data) {
      kelasSaves = kelasSaves.concat(op.data);
    } else if (op.type === 'saveGuru' && op.data) {
      delete guruDeletes[String(op.data.id)];
      guruSaves.push(op.data);
    } else if (op.type === 'importGuru' && op.data) {
      guruSaves = guruSaves.concat(op.data);
    } else if (op.type === 'deleteGuru' && op.id) {
      guruDeletes[String(op.id)] = true;
    } else if (op.type === 'saveSettings' && op.data) {
      latestSettings = op.data;
    } else {
      otherOps.push(op);
    }
  }

  if (latestSettings) applySingleOp(ss, 'saveSettings', { settings: latestSettings });
  if (kelasSaves.length > 0) upsertBatch(ensureSheet(ss, TABS.KELAS), TABS.KELAS.headers, kelasSaves);
  if (siswaSaves.length > 0) upsertBatch(ensureSheet(ss, TABS.SISWA), TABS.SISWA.headers, siswaSaves);
  if (guruSaves.length > 0) upsertBatch(ensureSheet(ss, TABS.GURU), TABS.GURU.headers, guruSaves);
  if (absSaves.length > 0) upsertBatch(ensureSheet(ss, TABS.ABSENSI), TABS.ABSENSI.headers, absSaves);

  if (Object.keys(siswaDeletes).length > 0) deleteByIds(ensureSheet(ss, TABS.SISWA), siswaDeletes);
  if (Object.keys(guruDeletes).length > 0) deleteByIds(ensureSheet(ss, TABS.GURU), guruDeletes);
  if (Object.keys(absDeletes).length > 0) deleteByIds(ensureSheet(ss, TABS.ABSENSI), absDeletes);

  for (var j = 0; j < otherOps.length; j++) {
    var extra = otherOps[j];
    if (extra.type === 'deleteKelas') {
      applySingleOp(ss, 'deleteKelas', { id: extra.id, siswaIds: extra.siswaIds || [] });
    }
  }
}

function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    if (!checkSecret(params.secret)) {
      return jsonResponse({ ok: false, error: 'Secret tidak sesuai.' });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var action = params.action || 'loadAll';
    var nowMs = Date.now();
    if (action === 'ping') {
      return jsonResponse({ ok: true, label: ss.getName(), serverTime: nowMs });
    }

    if (action === 'loadSync') {
      var includeMaster = params.includeMaster !== '0';
      var since = Number(params.since) || 0;
      var shAbsSync = ensureSheet(ss, TABS.ABSENSI);
      var payload = {
        ok: true,
        delta: !includeMaster || since > 0,
        serverTime: nowMs,
        label: ss.getName(),
        absensiRfid: readObjects(shAbsSync, TABS.ABSENSI.headers, since)
      };
      if (includeMaster) {
        payload.settings = readSettingsObj(ensureSheet(ss, TABS.PENGATURAN));
        payload.kelas = readObjects(ensureSheet(ss, TABS.KELAS), TABS.KELAS.headers, 0);
        payload.siswa = readObjects(ensureSheet(ss, TABS.SISWA), TABS.SISWA.headers, 0);
        payload.guruMapel = readObjects(ensureSheet(ss, TABS.GURU), TABS.GURU.headers, 0);
      }
      return jsonResponse(payload);
    }

    var shSet = ensureSheet(ss, TABS.PENGATURAN);
    var shKel = ensureSheet(ss, TABS.KELAS);
    var shSis = ensureSheet(ss, TABS.SISWA);
    var shGur = ensureSheet(ss, TABS.GURU);
    var shAbs = ensureSheet(ss, TABS.ABSENSI);

    return jsonResponse({
      ok: true,
      serverTime: nowMs,
      label: ss.getName(),
      settings: readSettingsObj(shSet),
      kelas: readObjects(shKel, TABS.KELAS.headers, 0),
      siswa: readObjects(shSis, TABS.SISWA.headers, 0),
      guruMapel: readObjects(shGur, TABS.GURU.headers, 0),
      absensiRfid: readObjects(shAbs, TABS.ABSENSI.headers, 0)
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : '{}');
    if (!checkSecret(body.secret)) {
      return jsonResponse({ ok: false, error: 'Secret tidak sesuai.' });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var action = body.action;

    if (action === 'batchSync') {
      applyBatchOps(ss, body.ops || []);
      return jsonResponse({ ok: true, serverTime: Date.now() });
    }

    applySingleOp(ss, action, body);
    return jsonResponse({ ok: true, serverTime: Date.now() });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}`;
