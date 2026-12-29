import { asc, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  absensiRfid,
  appSettings,
  guruMapel,
  kelas,
  siswa,
  users,
} from './schema.ts';
import type {
  AppSettings,
  AttendanceSource,
  AttendanceStatus,
  Gender,
  GuruMapel,
  Kelas,
  RfidAttendanceLog,
  Siswa,
} from '../types/index.ts';
import type { PendingSyncOp } from '../services/gasDb.ts';

const DB_ERROR_MSG = 'Terjadi kesalahan saat mengakses database. Silakan coba lagi.';

function wrapDbError(context: string, error: unknown): never {
  console.error(`[DB] ${context}:`, error);
  throw new Error(DB_ERROR_MSG, { cause: error });
}

function normalizeUid(uid: string): string {
  return String(uid || '').trim().replace(/\s+/g, '').toUpperCase();
}

export async function getOrCreateUser(uid: string, email: string) {
  try {
    const rows = await db
      .insert(users)
      .values({ uid, email })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();
    return rows[0];
  } catch (error) {
    wrapDbError('getOrCreateUser', error);
  }
}

function rowsToSettings(rows: { key: string; value: string }[]): Partial<AppSettings> {
  const out: Record<string, unknown> = {};
  for (const row of rows) {
    if (row.key === 'aktifkanSuaraScan') {
      out[row.key] = row.value !== 'false';
    } else {
      out[row.key] = row.value;
    }
  }
  return out as Partial<AppSettings>;
}

function mapKelasRow(r: typeof kelas.$inferSelect): Kelas {
  return {
    id: r.id,
    nama: r.nama,
    tingkat: (['X', 'XI', 'XII', 'Lainnya'].includes(r.tingkat)
      ? r.tingkat
      : 'X') as Kelas['tingkat'],
    jurusan: r.jurusan || 'Umum',
    waliKelas: r.waliKelas || '-',
    tahunAjaran: r.tahunAjaran || '2025/2026',
    createdAt: Number(r.createdAt) || 0,
  };
}

function mapSiswaRow(r: typeof siswa.$inferSelect): Siswa {
  return {
    id: r.id,
    rfidUid: r.rfidUid || '',
    nisn: r.nisn || '',
    nis: r.nis || '',
    namaLengkap: r.namaLengkap,
    jenisKelamin: (r.jenisKelamin === 'P' ? 'P' : 'L') as Gender,
    kelasId: r.kelasId || '',
    nomorTelepon: r.nomorTelepon || '',
    alamat: r.alamat || '',
    statusAktif: Boolean(r.statusAktif),
    createdAt: Number(r.createdAt) || 0,
  };
}

function mapGuruRow(r: typeof guruMapel.$inferSelect): GuruMapel {
  return {
    id: r.id,
    namaGuru: r.namaGuru,
    nip: r.nip || '-',
    mataPelajaran: r.mataPelajaran || '',
    kontak: r.kontak || '',
    createdAt: Number(r.createdAt) || 0,
  };
}

function mapAbsensiRow(r: typeof absensiRfid.$inferSelect): RfidAttendanceLog {
  return {
    id: r.id,
    tanggal: r.tanggal,
    waktuMasuk: r.waktuMasuk || '',
    waktuPulang: r.waktuPulang || '',
    rfidUid: r.rfidUid || '',
    siswaId: r.siswaId,
    siswaNama: r.siswaNama || '',
    siswaNisn: r.siswaNisn || '',
    kelasId: r.kelasId || '',
    kelasNama: r.kelasNama || '',
    jenisKelamin: (r.jenisKelamin === 'P' ? 'P' : 'L') as Gender,
    status: (['H', 'T', 'I', 'S', 'A', 'D'].includes(r.status)
      ? r.status
      : 'H') as AttendanceStatus,
    keterangan: r.keterangan || '',
    sumber: (['RFID', 'NFC', 'NIS', 'Manual'].includes(r.sumber)
      ? r.sumber
      : 'RFID') as AttendanceSource,
    updatedAt: Number(r.updatedAt) || 0,
  };
}

function sortAbsensi(list: RfidAttendanceLog[]): RfidAttendanceLog[] {
  return list.sort((a, b) => {
    if (a.tanggal !== b.tanggal) return b.tanggal.localeCompare(a.tanggal);
    const ta = a.waktuPulang || a.waktuMasuk || '';
    const tb = b.waktuPulang || b.waktuMasuk || '';
    return tb.localeCompare(ta);
  });
}

export async function loadSyncFromSql(options: {
  includeMaster?: boolean;
  sinceUpdatedAt?: number;
}) {
  try {
    const includeMaster = options.includeMaster !== false;
    const since = Math.max(0, Math.floor(options.sinceUpdatedAt || 0));
    const serverTime = Date.now();

    const absRows =
      since > 0
        ? await db
            .select()
            .from(absensiRfid)
            .where(gte(absensiRfid.updatedAt, since))
            .orderBy(desc(absensiRfid.tanggal), desc(absensiRfid.updatedAt))
        : await db
            .select()
            .from(absensiRfid)
            .orderBy(desc(absensiRfid.tanggal), desc(absensiRfid.updatedAt));

    const payload: {
      ok: true;
      delta: boolean;
      serverTime: number;
      label: string;
      settings?: Partial<AppSettings>;
      kelas?: Kelas[];
      siswa?: Siswa[];
      guruMapel?: GuruMapel[];
      absensiRfid: RfidAttendanceLog[];
    } = {
      ok: true,
      delta: !includeMaster || since > 0,
      serverTime,
      label: 'Database PostgreSQL',
      absensiRfid: sortAbsensi(absRows.map(mapAbsensiRow)),
    };

    if (includeMaster) {
      const [settingsRows, kelasRows, siswaRows, guruRows] = await Promise.all([
        db.select().from(appSettings),
        db.select().from(kelas).orderBy(asc(kelas.sortOrder), asc(kelas.createdAt)),
        db.select().from(siswa).orderBy(asc(siswa.namaLengkap)),
        db.select().from(guruMapel).orderBy(asc(guruMapel.namaGuru)),
      ]);
      payload.settings = rowsToSettings(settingsRows);
      payload.kelas = kelasRows.map(mapKelasRow);
      payload.siswa = siswaRows.map(mapSiswaRow);
      payload.guruMapel = guruRows.map(mapGuruRow);
    }

    return payload;
  } catch (error) {
    wrapDbError('loadSyncFromSql', error);
  }
}

async function upsertSettingsTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  settings: AppSettings
) {
  const now = Date.now();
  const entries = Object.entries(settings).map(([key, val]) => ({
    key,
    value: val === undefined || val === null ? '' : String(val),
    updatedAt: now,
  }));
  if (entries.length === 0) return;

  await tx
    .insert(appSettings)
    .values(entries)
    .onConflictDoUpdate({
      target: appSettings.key,
      set: {
        value: sql`excluded.value`,
        updatedAt: sql`excluded.updated_at`,
      },
    });
}

async function upsertKelasTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  items: Kelas[],
  preserveOrder: boolean
) {
  if (items.length === 0) return;
  const deduped = Array.from(new Map(items.map((k) => [k.id, k])).values());

  let nextSort = 0;
  if (!preserveOrder) {
    const existingRows = await tx
      .select({ maxSort: sql<number>`coalesce(max(${kelas.sortOrder}), -1)` })
      .from(kelas);
    nextSort = Number(existingRows[0]?.maxSort ?? -1) + 1;
  }

  const values = deduped.map((k, idx) => ({
    id: k.id,
    nama: k.nama,
    tingkat: k.tingkat || 'X',
    jurusan: k.jurusan || 'Umum',
    waliKelas: k.waliKelas || '-',
    tahunAjaran: k.tahunAjaran || '2025/2026',
    sortOrder: preserveOrder ? idx : nextSort + idx,
    createdAt: Number(k.createdAt) || Date.now(),
  }));

  await tx
    .insert(kelas)
    .values(values)
    .onConflictDoUpdate({
      target: kelas.id,
      set: {
        nama: sql`excluded.nama`,
        tingkat: sql`excluded.tingkat`,
        jurusan: sql`excluded.jurusan`,
        waliKelas: sql`excluded.wali_kelas`,
        tahunAjaran: sql`excluded.tahun_ajaran`,
        ...(preserveOrder ? { sortOrder: sql`excluded.sort_order` } : {}),
      },
    });
}

async function upsertSiswaTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  items: Siswa[]
) {
  if (items.length === 0) return;
  const deduped = Array.from(new Map(items.map((s) => [s.id, s])).values());

  const chunkSize = 250;
  for (let i = 0; i < deduped.length; i += chunkSize) {
    const chunk = deduped.slice(i, i + chunkSize).map((s) => ({
      id: s.id,
      rfidUid: normalizeUid(s.rfidUid || ''),
      nisn: String(s.nisn || ''),
      nis: String(s.nis || ''),
      namaLengkap: String(s.namaLengkap || ''),
      jenisKelamin: s.jenisKelamin === 'P' ? 'P' : 'L',
      kelasId: String(s.kelasId || ''),
      nomorTelepon: String(s.nomorTelepon || ''),
      alamat: String(s.alamat || ''),
      statusAktif: s.statusAktif !== false,
      createdAt: Number(s.createdAt) || Date.now(),
    }));
    await tx
      .insert(siswa)
      .values(chunk)
      .onConflictDoUpdate({
        target: siswa.id,
        set: {
          rfidUid: sql`excluded.rfid_uid`,
          nisn: sql`excluded.nisn`,
          nis: sql`excluded.nis`,
          namaLengkap: sql`excluded.nama_lengkap`,
          jenisKelamin: sql`excluded.jenis_kelamin`,
          kelasId: sql`excluded.kelas_id`,
          nomorTelepon: sql`excluded.nomor_telepon`,
          alamat: sql`excluded.alamat`,
          statusAktif: sql`excluded.status_aktif`,
        },
      });
  }
}

async function upsertGuruTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  items: GuruMapel[]
) {
  if (items.length === 0) return;
  const deduped = Array.from(new Map(items.map((g) => [g.id, g])).values());

  const values = deduped.map((g) => ({
    id: g.id,
    namaGuru: String(g.namaGuru || ''),
    nip: String(g.nip || '-'),
    mataPelajaran: String(g.mataPelajaran || ''),
    kontak: String(g.kontak || ''),
    createdAt: Number(g.createdAt) || Date.now(),
  }));

  await tx
    .insert(guruMapel)
    .values(values)
    .onConflictDoUpdate({
      target: guruMapel.id,
      set: {
        namaGuru: sql`excluded.nama_guru`,
        nip: sql`excluded.nip`,
        mataPelajaran: sql`excluded.mata_pelajaran`,
        kontak: sql`excluded.kontak`,
      },
    });
}

async function upsertAbsensiTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  items: RfidAttendanceLog[]
) {
  if (items.length === 0) return;
  const deduped = Array.from(new Map(items.map((a) => [a.id, a])).values());
  const now = Date.now();

  const chunkSize = 250;
  for (let i = 0; i < deduped.length; i += chunkSize) {
    const chunk = deduped.slice(i, i + chunkSize).map((a) => ({
      id: a.id,
      tanggal: String(a.tanggal || ''),
      waktuMasuk: String(a.waktuMasuk || ''),
      waktuPulang: String(a.waktuPulang || ''),
      rfidUid: normalizeUid(a.rfidUid || ''),
      siswaId: String(a.siswaId || ''),
      siswaNama: String(a.siswaNama || ''),
      siswaNisn: String(a.siswaNisn || ''),
      kelasId: String(a.kelasId || ''),
      kelasNama: String(a.kelasNama || ''),
      jenisKelamin: a.jenisKelamin === 'P' ? 'P' : 'L',
      status: ['H', 'T', 'I', 'S', 'A', 'D'].includes(a.status) ? a.status : 'H',
      keterangan: String(a.keterangan || ''),
      sumber: ['RFID', 'NFC', 'NIS', 'Manual'].includes(a.sumber) ? a.sumber : 'RFID',
      updatedAt: Number(a.updatedAt) || now,
    }));

    await tx
      .insert(absensiRfid)
      .values(chunk)
      .onConflictDoUpdate({
        target: absensiRfid.id,
        set: {
          tanggal: sql`excluded.tanggal`,
          waktuMasuk: sql`excluded.waktu_masuk`,
          waktuPulang: sql`excluded.waktu_pulang`,
          rfidUid: sql`excluded.rfid_uid`,
          siswaId: sql`excluded.siswa_id`,
          siswaNama: sql`excluded.siswa_nama`,
          siswaNisn: sql`excluded.siswa_nisn`,
          kelasId: sql`excluded.kelas_id`,
          kelasNama: sql`excluded.kelas_nama`,
          jenisKelamin: sql`excluded.jenis_kelamin`,
          status: sql`excluded.status`,
          keterangan: sql`excluded.keterangan`,
          sumber: sql`excluded.sumber`,
          updatedAt: sql`excluded.updated_at`,
        },
      });
  }
}

export async function applyBatchOpsToSql(ops: PendingSyncOp[]): Promise<number> {
  if (!Array.isArray(ops) || ops.length === 0) return 0;

  try {
    await db.transaction(async (tx) => {
      let latestSettings: AppSettings | null = null;
      const kelasSaves: Kelas[] = [];
      const siswaSaves: Siswa[] = [];
      const guruSaves: GuruMapel[] = [];
      const absSaves: RfidAttendanceLog[] = [];
      const kelasDeletes = new Set<string>();
      const siswaDeletes = new Set<string>();
      const guruDeletes = new Set<string>();
      const absDeletes = new Set<string>();

      for (const op of ops) {
        if (!op || !op.type) continue;
        switch (op.type) {
          case 'saveSettings':
            latestSettings = op.data;
            break;
          case 'saveKelas':
            kelasDeletes.delete(op.data.id);
            kelasSaves.push(op.data);
            break;
          case 'importKelas':
            op.data.forEach((k) => kelasDeletes.delete(k.id));
            kelasSaves.push(...op.data);
            break;
          case 'deleteKelas':
            kelasDeletes.add(op.id);
            (op.siswaIds || []).forEach((id) => siswaDeletes.add(id));
            break;
          case 'saveSiswa':
            siswaDeletes.delete(op.data.id);
            siswaSaves.push(op.data);
            break;
          case 'importSiswa':
            op.data.forEach((s) => siswaDeletes.delete(s.id));
            siswaSaves.push(...op.data);
            break;
          case 'deleteSiswa':
            siswaDeletes.add(op.id);
            break;
          case 'saveGuru':
            guruDeletes.delete(op.data.id);
            guruSaves.push(op.data);
            break;
          case 'importGuru':
            op.data.forEach((g) => guruDeletes.delete(g.id));
            guruSaves.push(...op.data);
            break;
          case 'deleteGuru':
            guruDeletes.add(op.id);
            break;
          case 'saveAbsensi':
            absDeletes.delete(op.data.id);
            absSaves.push(op.data);
            break;
          case 'deleteAbsensi':
            absDeletes.add(op.id);
            break;
        }
      }

      if (latestSettings) await upsertSettingsTx(tx, latestSettings);
      if (kelasSaves.length > 0) await upsertKelasTx(tx, kelasSaves, false);
      if (siswaSaves.length > 0) await upsertSiswaTx(tx, siswaSaves);
      if (guruSaves.length > 0) await upsertGuruTx(tx, guruSaves);
      if (absSaves.length > 0) await upsertAbsensiTx(tx, absSaves);

      if (kelasDeletes.size > 0) {
        await tx.delete(kelas).where(inArray(kelas.id, Array.from(kelasDeletes)));
      }
      if (siswaDeletes.size > 0) {
        await tx.delete(siswa).where(inArray(siswa.id, Array.from(siswaDeletes)));
      }
      if (guruDeletes.size > 0) {
        await tx.delete(guruMapel).where(inArray(guruMapel.id, Array.from(guruDeletes)));
      }
      if (absDeletes.size > 0) {
        await tx.delete(absensiRfid).where(inArray(absensiRfid.id, Array.from(absDeletes)));
      }
    });

    return Date.now();
  } catch (error) {
    wrapDbError('applyBatchOpsToSql', error);
  }
}

export async function restoreSnapshotToSql(payload: {
  settings: AppSettings;
  kelas: Kelas[];
  siswa: Siswa[];
  guruMapel: GuruMapel[];
  absensiRfid: RfidAttendanceLog[];
}): Promise<number> {
  try {
    await db.transaction(async (tx) => {
      await tx.delete(absensiRfid);
      await tx.delete(siswa);
      await tx.delete(guruMapel);
      await tx.delete(kelas);
      await tx.delete(appSettings);

      await upsertSettingsTx(tx, payload.settings);
      await upsertKelasTx(tx, payload.kelas || [], true);
      await upsertSiswaTx(tx, payload.siswa || []);
      await upsertGuruTx(tx, payload.guruMapel || []);
      await upsertAbsensiTx(tx, payload.absensiRfid || []);
    });
    return Date.now();
  } catch (error) {
    wrapDbError('restoreSnapshotToSql', error);
  }
}

export async function getDatabaseCounts() {
  try {
    const [kelasRes, siswaRes, guruRes, absRes] = await Promise.all([
      db.select({ count: sql<number>`count(*)` }).from(kelas),
      db.select({ count: sql<number>`count(*)` }).from(siswa),
      db.select({ count: sql<number>`count(*)` }).from(guruMapel),
      db.select({ count: sql<number>`count(*)` }).from(absensiRfid),
    ]);
    return {
      kelas: Number(kelasRes[0]?.count ?? 0),
      siswa: Number(siswaRes[0]?.count ?? 0),
      guru: Number(guruRes[0]?.count ?? 0),
      absensi: Number(absRes[0]?.count ?? 0),
    };
  } catch (error) {
    wrapDbError('getDatabaseCounts', error);
  }
}

export async function checkUserExists(uid: string) {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] || null;
  } catch (error) {
    wrapDbError('checkUserExists', error);
  }
}
