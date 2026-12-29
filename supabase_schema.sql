-- =====================================================================
-- Skema Database SIHAD (Sistem Informasi Kehadiran) untuk Supabase
-- Jalankan seluruh isi skrip ini di: Supabase Dashboard -> SQL Editor
-- =====================================================================

-- 1. Tabel pengguna (sinkronisasi akun login)
CREATE TABLE IF NOT EXISTS public.users (
  id serial PRIMARY KEY,
  uid text NOT NULL UNIQUE,
  email text NOT NULL,
  created_at timestamp DEFAULT now()
);

-- 2. Tabel pengaturan aplikasi (key-value)
CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value text NOT NULL DEFAULT '',
  updated_at bigint NOT NULL DEFAULT 0
);

-- 3. Tabel kelas (sort_order menjaga urutan tampil sesuai database)
CREATE TABLE IF NOT EXISTS public.kelas (
  id text PRIMARY KEY,
  nama text NOT NULL,
  tingkat text NOT NULL DEFAULT 'X',
  jurusan text NOT NULL DEFAULT 'Umum',
  wali_kelas text NOT NULL DEFAULT '-',
  tahun_ajaran text NOT NULL DEFAULT '2025/2026',
  sort_order integer NOT NULL DEFAULT 0,
  created_at bigint NOT NULL DEFAULT 0
);

-- 4. Tabel siswa
CREATE TABLE IF NOT EXISTS public.siswa (
  id text PRIMARY KEY,
  rfid_uid text NOT NULL DEFAULT '',
  nisn text NOT NULL DEFAULT '',
  nis text NOT NULL DEFAULT '',
  nama_lengkap text NOT NULL,
  jenis_kelamin text NOT NULL DEFAULT 'L',
  kelas_id text NOT NULL DEFAULT '',
  nomor_telepon text NOT NULL DEFAULT '',
  alamat text NOT NULL DEFAULT '',
  status_aktif boolean NOT NULL DEFAULT true,
  created_at bigint NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_siswa_rfid_uid ON public.siswa (rfid_uid);
CREATE INDEX IF NOT EXISTS idx_siswa_nis ON public.siswa (nis);
CREATE INDEX IF NOT EXISTS idx_siswa_kelas_id ON public.siswa (kelas_id);

-- 5. Tabel guru & mata pelajaran
CREATE TABLE IF NOT EXISTS public.guru_mapel (
  id text PRIMARY KEY,
  nama_guru text NOT NULL,
  nip text NOT NULL DEFAULT '-',
  mata_pelajaran text NOT NULL DEFAULT '',
  kontak text NOT NULL DEFAULT '',
  created_at bigint NOT NULL DEFAULT 0
);

-- 6. Tabel log absensi RFID / NIS / Wali Kelas
CREATE TABLE IF NOT EXISTS public.absensi_rfid (
  id text PRIMARY KEY,
  tanggal text NOT NULL,
  waktu_masuk text NOT NULL DEFAULT '',
  waktu_pulang text NOT NULL DEFAULT '',
  rfid_uid text NOT NULL DEFAULT '',
  siswa_id text NOT NULL,
  siswa_nama text NOT NULL DEFAULT '',
  siswa_nisn text NOT NULL DEFAULT '',
  kelas_id text NOT NULL DEFAULT '',
  kelas_nama text NOT NULL DEFAULT '',
  jenis_kelamin text NOT NULL DEFAULT 'L',
  status text NOT NULL DEFAULT 'H',
  keterangan text NOT NULL DEFAULT '',
  sumber text NOT NULL DEFAULT 'RFID',
  updated_at bigint NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_absensi_tanggal ON public.absensi_rfid (tanggal);
CREATE INDEX IF NOT EXISTS idx_absensi_siswa_id ON public.absensi_rfid (siswa_id);
CREATE INDEX IF NOT EXISTS idx_absensi_kelas_id ON public.absensi_rfid (kelas_id);
CREATE INDEX IF NOT EXISTS idx_absensi_updated_at ON public.absensi_rfid (updated_at);

-- =====================================================================
-- Keamanan: Aktifkan Row Level Security (RLS)
-- Koneksi backend server (Drizzle / pg Pool) tetap memiliki akses penuh,
-- sedangkan akses publik tanpa izin lewat REST API Supabase diblokir.
-- =====================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kelas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.siswa ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guru_mapel ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.absensi_rfid ENABLE ROW LEVEL SECURITY;
