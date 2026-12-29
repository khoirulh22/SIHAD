export type Gender = 'L' | 'P';
// H = Hadir, T = Terlambat, I = Izin, S = Sakit, A = Alpa, D = Dispen
export type AttendanceStatus = 'H' | 'T' | 'I' | 'S' | 'A' | 'D';
export type TapMode = 'auto' | 'masuk' | 'pulang';
export type AttendanceSource = 'RFID' | 'NFC' | 'NIS' | 'Manual';

export interface Kelas {
  id: string;
  nama: string; // e.g. "X PPLG 1", "XI IPA 2"
  tingkat: 'X' | 'XI' | 'XII' | 'Lainnya';
  jurusan: string;
  waliKelas: string;
  tahunAjaran: string;
  createdAt: number;
}

export interface Siswa {
  id: string;
  rfidUid: string; // Unique RFID/NFC card UID (uppercase, trimmed)
  nisn: string;
  nis: string;
  namaLengkap: string;
  jenisKelamin: Gender;
  kelasId: string;
  nomorTelepon?: string;
  alamat?: string;
  statusAktif: boolean;
  createdAt: number;
}

export interface GuruMapel {
  id: string;
  namaGuru: string;
  nip: string;
  mataPelajaran: string;
  kontak: string;
  createdAt: number;
}

/**
 * Daily RFID Attendance Log Row (stored in GAS database tab "AbsensiRFID")
 * Enforces unique (siswaId + tanggal) to prevent duplicate daily rows.
 */
export interface RfidAttendanceLog {
  id: string;
  tanggal: string; // YYYY-MM-DD
  waktuMasuk: string; // HH:mm:ss or ''
  waktuPulang: string; // HH:mm:ss or ''
  rfidUid: string;
  siswaId: string;
  siswaNama: string;
  siswaNisn: string;
  kelasId: string;
  kelasNama: string;
  jenisKelamin: Gender;
  status: AttendanceStatus;
  keterangan: string;
  sumber: AttendanceSource;
  updatedAt: number;
}

export interface AppSettings {
  namaSekolah: string;
  npsn: string;
  alamatSekolah: string;
  teleponSekolah: string;
  emailSekolah: string;
  namaPengguna: string;
  nipPengguna: string;
  jabatan: string;
  semester: string;
  tahunAjaran: string;
  logoUrl?: string;
  kepalaSekolah: string;
  nipKepalaSekolah: string;
  // RFID Daily Schedule Settings
  jamBatasMasuk: string; // HH:mm e.g. "07:15"
  jamPulangStandar: string; // HH:mm e.g. "15:00"
  aktifkanSuaraScan: boolean;
  themeMode: 'light' | 'dark' | 'system';
  deviceMode: 'mobile' | 'responsive';
}

export interface GasDatabaseInfo {
  url: string;
  label: string;
  secret?: string;
  lastSyncedAt?: number;
}

export interface DatabaseBackup {
  appName: string;
  schemaVersion: number;
  exportDate: string;
  timestamp: number;
  checksum: string;
  gasUrl?: string;
  spreadsheetId?: string;
  data: {
    settings: AppSettings;
    kelas: Kelas[];
    siswa: Siswa[];
    guruMapel: GuruMapel[];
    absensiRfid: RfidAttendanceLog[];
  };
}

export type ActiveTab =
  | 'beranda'
  | 'absensi'
  | 'wali_kelas'
  | 'rekap'
  | 'siswa'
  | 'kelas'
  | 'guru'
  | 'backup'
  | 'pengaturan';
