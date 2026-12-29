import {
  bigint,
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull().default(''),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull().default(0),
});

export const kelas = pgTable('kelas', {
  id: text('id').primaryKey(),
  nama: text('nama').notNull(),
  tingkat: text('tingkat').notNull().default('X'),
  jurusan: text('jurusan').notNull().default('Umum'),
  waliKelas: text('wali_kelas').notNull().default('-'),
  tahunAjaran: text('tahun_ajaran').notNull().default('2025/2026'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(0),
});

export const siswa = pgTable(
  'siswa',
  {
    id: text('id').primaryKey(),
    rfidUid: text('rfid_uid').notNull().default(''),
    nisn: text('nisn').notNull().default(''),
    nis: text('nis').notNull().default(''),
    namaLengkap: text('nama_lengkap').notNull(),
    jenisKelamin: text('jenis_kelamin').notNull().default('L'),
    kelasId: text('kelas_id').notNull().default(''),
    nomorTelepon: text('nomor_telepon').notNull().default(''),
    alamat: text('alamat').notNull().default(''),
    statusAktif: boolean('status_aktif').notNull().default(true),
    createdAt: bigint('created_at', { mode: 'number' }).notNull().default(0),
  },
  (table) => [
    index('idx_siswa_rfid_uid').on(table.rfidUid),
    index('idx_siswa_nis').on(table.nis),
    index('idx_siswa_kelas_id').on(table.kelasId),
  ]
);

export const guruMapel = pgTable('guru_mapel', {
  id: text('id').primaryKey(),
  namaGuru: text('nama_guru').notNull(),
  nip: text('nip').notNull().default('-'),
  mataPelajaran: text('mata_pelajaran').notNull().default(''),
  kontak: text('kontak').notNull().default(''),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(0),
});

export const absensiRfid = pgTable(
  'absensi_rfid',
  {
    id: text('id').primaryKey(),
    tanggal: text('tanggal').notNull(),
    waktuMasuk: text('waktu_masuk').notNull().default(''),
    waktuPulang: text('waktu_pulang').notNull().default(''),
    rfidUid: text('rfid_uid').notNull().default(''),
    siswaId: text('siswa_id').notNull(),
    siswaNama: text('siswa_nama').notNull().default(''),
    siswaNisn: text('siswa_nisn').notNull().default(''),
    kelasId: text('kelas_id').notNull().default(''),
    kelasNama: text('kelas_nama').notNull().default(''),
    jenisKelamin: text('jenis_kelamin').notNull().default('L'),
    status: text('status').notNull().default('H'),
    keterangan: text('keterangan').notNull().default(''),
    sumber: text('sumber').notNull().default('RFID'),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull().default(0),
  },
  (table) => [
    index('idx_absensi_tanggal').on(table.tanggal),
    index('idx_absensi_siswa_id').on(table.siswaId),
    index('idx_absensi_kelas_id').on(table.kelasId),
    index('idx_absensi_updated_at').on(table.updatedAt),
  ]
);
