import * as XLSX from 'xlsx';
import { AppSettings, AttendanceStatus, Kelas, RfidAttendanceLog } from '../types';
import { RekapRowData } from './pdfGenerator';

const STATUS_LABELS: Record<AttendanceStatus, string> = {
  H: 'Hadir',
  T: 'Terlambat',
  I: 'Izin',
  S: 'Sakit',
  A: 'Alpa',
  D: 'Dispen',
};

export interface ExcelExportOptions {
  settings: AppSettings;
  kelas?: Kelas;
  periodeLabel: string;
  startDate: string;
  endDate: string;
  rows: RekapRowData[];
  logs: RfidAttendanceLog[];
  totalHadir: number;
  totalTerlambat: number;
  totalIzin: number;
  totalSakit: number;
  totalAlpa: number;
  totalDispen: number;
  rataRataPersentase: number;
  spreadsheetTitle?: string;
}

function setTextCell(ws: XLSX.WorkSheet, row: number, col: number, value: string): void {
  const addr = XLSX.utils.encode_cell({ r: row, c: col });
  ws[addr] = { t: 's', v: value };
}

function setPercentCell(ws: XLSX.WorkSheet, row: number, col: number, fraction: number): void {
  const addr = XLSX.utils.encode_cell({ r: row, c: col });
  ws[addr] = { t: 'n', v: fraction, z: '0.0%' };
}

function sanitizeFilenamePart(raw: string): string {
  return raw
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 40) || 'SemuaKelas';
}

export function generateRekapExcel(options: ExcelExportOptions): string {
  const {
    settings,
    kelas,
    periodeLabel,
    startDate,
    endDate,
    rows,
    logs,
    totalHadir,
    totalTerlambat,
    totalIzin,
    totalSakit,
    totalAlpa,
    totalDispen,
    rataRataPersentase,
    spreadsheetTitle,
  } = options;

  const wb = XLSX.utils.book_new();
  const downloadedAt = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  // --- SHEET 1: REKAP ABSENSI PER SISWA ---
  const contactLine = [
    settings.npsn ? `NPSN: ${settings.npsn}` : '',
    settings.teleponSekolah ? `Telp: ${settings.teleponSekolah}` : '',
    settings.emailSekolah ? `Email: ${settings.emailSekolah}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const totalAll = totalHadir + totalTerlambat + totalIzin + totalSakit + totalAlpa + totalDispen;
  const headerStartRow = 12; // 0-indexed row index for table header

  const rekapAoA: (string | number)[][] = [
    [(settings.namaSekolah || 'SIHAD (SISTEM INFORMASI KEHADIRAN)').toUpperCase()],
    [contactLine || 'Sistem Informasi Kehadiran Siswa Berbasis RFID'],
    [settings.alamatSekolah || ''],
    [],
    ['LAPORAN REKAPITULASI ABSENSI KARTU RFID'],
    [`Sumber Data: ${spreadsheetTitle || 'SIHAD (Penyimpanan Lokal Perangkat)'}`],
    [],
    ['Kelas', '', `: ${kelas ? kelas.nama : 'Semua Kelas'}`, '', '', '', 'Periode Laporan', '', `: ${periodeLabel}`],
    ['Wali Kelas', '', `: ${kelas ? kelas.waliKelas : settings.namaPengguna}`, '', '', '', 'Tahun Ajaran', '', `: ${settings.tahunAjaran} (${settings.semester})`],
    ['Jam Batas Masuk', '', `: ${settings.jamBatasMasuk || '07:15'} WIB`, '', '', '', 'Jam Pulang', '', `: ${settings.jamPulangStandar || '15:00'} WIB`],
    ['Tanggal Unduh', '', `: ${downloadedAt}`],
    [],
    ['No', 'NISN', 'UID Kartu', 'Nama Lengkap', 'L/P', 'Hadir (H)', 'Terlambat (T)', 'Izin (I)', 'Sakit (S)', 'Alpa (A)', 'Dispen (D)', 'Total Hari', '% Hadir'],
  ];

  rows.forEach((r) => {
    rekapAoA.push([
      r.no,
      r.nisn || '-',
      r.rfidUid || '-',
      r.nama,
      r.gender,
      r.hadir,
      r.terlambat,
      r.izin,
      r.sakit,
      r.alpa,
      r.dispen,
      r.totalHari,
      r.totalHari > 0 ? r.persentase / 100 : 0,
    ]);
  });

  const totalRowIdx = headerStartRow + 1 + rows.length;
  rekapAoA.push([
    '',
    '',
    '',
    'TOTAL KESELURUHAN',
    '',
    totalHadir,
    totalTerlambat,
    totalIzin,
    totalSakit,
    totalAlpa,
    totalDispen,
    totalAll,
    totalAll > 0 ? rataRataPersentase / 100 : 0,
  ]);

  rekapAoA.push([]);
  rekapAoA.push([
    `Keterangan: Hadir (H) = ${totalHadir}, Terlambat (T) = ${totalTerlambat}, Izin (I) = ${totalIzin}, Sakit (S) = ${totalSakit}, Alpa (A) = ${totalAlpa}, Dispen (D) = ${totalDispen}`,
  ]);
  rekapAoA.push([
    'Catatan: Persentase kehadiran dihitung dari (Hadir + Terlambat + Dispen) dibagi total hari tercatat.',
  ]);
  rekapAoA.push([]);
  rekapAoA.push(['Mengetahui,', '', '', '', '', '', '', '', downloadedAt]);
  rekapAoA.push(['Petugas / Guru Pengampu', '', '', '', '', '', '', '', 'Kepala Sekolah']);
  rekapAoA.push([]);
  rekapAoA.push([]);
  rekapAoA.push([]);
  rekapAoA.push([
    settings.namaPengguna || '_______________________',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    settings.kepalaSekolah || '_______________________',
  ]);
  rekapAoA.push([
    `NIP. ${settings.nipPengguna || '-'}`,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    `NIP. ${settings.nipKepalaSekolah || '-'}`,
  ]);

  const wsRekap = XLSX.utils.aoa_to_sheet(rekapAoA);

  // Preserve leading zeros for NISN and UID Kartu and format % Hadir
  rows.forEach((r, idx) => {
    const rowIdx = headerStartRow + 1 + idx;
    setTextCell(wsRekap, rowIdx, 1, r.nisn || '-');
    setTextCell(wsRekap, rowIdx, 2, r.rfidUid || '-');
    setPercentCell(wsRekap, rowIdx, 12, r.totalHari > 0 ? r.persentase / 100 : 0);
  });
  setPercentCell(wsRekap, totalRowIdx, 12, totalAll > 0 ? rataRataPersentase / 100 : 0);

  const noteStartRow = totalRowIdx + 2;
  const signStartRow = totalRowIdx + 5;
  wsRekap['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 12 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 12 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 12 } },
    { s: { r: 4, c: 0 }, e: { r: 4, c: 12 } },
    { s: { r: 5, c: 0 }, e: { r: 5, c: 12 } },
    { s: { r: 7, c: 0 }, e: { r: 7, c: 1 } },
    { s: { r: 7, c: 2 }, e: { r: 7, c: 5 } },
    { s: { r: 7, c: 6 }, e: { r: 7, c: 7 } },
    { s: { r: 7, c: 8 }, e: { r: 7, c: 12 } },
    { s: { r: 8, c: 0 }, e: { r: 8, c: 1 } },
    { s: { r: 8, c: 2 }, e: { r: 8, c: 5 } },
    { s: { r: 8, c: 6 }, e: { r: 8, c: 7 } },
    { s: { r: 8, c: 8 }, e: { r: 8, c: 12 } },
    { s: { r: 9, c: 0 }, e: { r: 9, c: 1 } },
    { s: { r: 9, c: 2 }, e: { r: 9, c: 5 } },
    { s: { r: 9, c: 6 }, e: { r: 9, c: 7 } },
    { s: { r: 9, c: 8 }, e: { r: 9, c: 12 } },
    { s: { r: 10, c: 0 }, e: { r: 10, c: 1 } },
    { s: { r: 10, c: 2 }, e: { r: 10, c: 12 } },
    { s: { r: totalRowIdx, c: 0 }, e: { r: totalRowIdx, c: 4 } },
    { s: { r: noteStartRow, c: 0 }, e: { r: noteStartRow, c: 12 } },
    { s: { r: noteStartRow + 1, c: 0 }, e: { r: noteStartRow + 1, c: 12 } },
    { s: { r: signStartRow, c: 0 }, e: { r: signStartRow, c: 4 } },
    { s: { r: signStartRow, c: 8 }, e: { r: signStartRow, c: 12 } },
    { s: { r: signStartRow + 1, c: 0 }, e: { r: signStartRow + 1, c: 4 } },
    { s: { r: signStartRow + 1, c: 8 }, e: { r: signStartRow + 1, c: 12 } },
    { s: { r: signStartRow + 5, c: 0 }, e: { r: signStartRow + 5, c: 4 } },
    { s: { r: signStartRow + 5, c: 8 }, e: { r: signStartRow + 5, c: 12 } },
    { s: { r: signStartRow + 6, c: 0 }, e: { r: signStartRow + 6, c: 4 } },
    { s: { r: signStartRow + 6, c: 8 }, e: { r: signStartRow + 6, c: 12 } },
  ];

  // Center label for merged total cell (cell A on totalRowIdx)
  wsRekap[XLSX.utils.encode_cell({ r: totalRowIdx, c: 0 })] = {
    t: 's',
    v: 'TOTAL KESELURUHAN',
  };

  wsRekap['!cols'] = [
    { wch: 6 },  // No
    { wch: 15 }, // NISN
    { wch: 16 }, // UID Kartu
    { wch: 30 }, // Nama Lengkap
    { wch: 6 },  // L/P
    { wch: 10 }, // Hadir
    { wch: 14 }, // Terlambat
    { wch: 9 },  // Izin
    { wch: 9 },  // Sakit
    { wch: 9 },  // Alpa
    { wch: 11 }, // Dispen
    { wch: 11 }, // Total Hari
    { wch: 11 }, // % Hadir
  ];

  XLSX.utils.book_append_sheet(wb, wsRekap, 'Rekap Absensi');

  // --- SHEET 2: LOG TAP HARIAN ---
  const sortedLogs = [...logs].sort((a, b) => {
    if (a.tanggal !== b.tanggal) return a.tanggal.localeCompare(b.tanggal);
    return (a.waktuMasuk || '').localeCompare(b.waktuMasuk || '');
  });

  const logAoA: (string | number)[][] = [
    [`LOG TAP HARIAN RFID - ${(settings.namaSekolah || 'SIHAD').toUpperCase()}`],
    [`Periode: ${periodeLabel} | Kelas: ${kelas ? kelas.nama : 'Semua Kelas'} | Total Catatan: ${sortedLogs.length}`],
    [],
    ['No', 'Tanggal', 'Waktu Masuk', 'Waktu Pulang', 'UID Kartu', 'NISN', 'Nama Siswa', 'Kelas', 'L/P', 'Status', 'Keterangan', 'Sumber'],
  ];

  sortedLogs.forEach((l, idx) => {
    logAoA.push([
      idx + 1,
      l.tanggal,
      l.waktuMasuk || '-',
      l.waktuPulang || '-',
      l.rfidUid || '-',
      l.siswaNisn || '-',
      l.siswaNama,
      l.kelasNama,
      l.jenisKelamin,
      STATUS_LABELS[l.status] || l.status,
      l.keterangan || '-',
      l.sumber,
    ]);
  });

  const wsLog = XLSX.utils.aoa_to_sheet(logAoA);

  sortedLogs.forEach((l, idx) => {
    const r = 4 + idx;
    setTextCell(wsLog, r, 1, l.tanggal);
    setTextCell(wsLog, r, 4, l.rfidUid || '-');
    setTextCell(wsLog, r, 5, l.siswaNisn || '-');
  });

  wsLog['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 11 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 11 } },
  ];

  wsLog['!cols'] = [
    { wch: 6 },  // No
    { wch: 13 }, // Tanggal
    { wch: 13 }, // Waktu Masuk
    { wch: 13 }, // Waktu Pulang
    { wch: 16 }, // UID Kartu
    { wch: 15 }, // NISN
    { wch: 28 }, // Nama Siswa
    { wch: 18 }, // Kelas
    { wch: 6 },  // L/P
    { wch: 12 }, // Status
    { wch: 24 }, // Keterangan
    { wch: 10 }, // Sumber
  ];

  XLSX.utils.book_append_sheet(wb, wsLog, 'Log Tap Harian');

  const cleanClassName = sanitizeFilenamePart(kelas ? kelas.nama : 'SemuaKelas');
  const rangePart = startDate === endDate ? startDate : `${startDate}_sd_${endDate}`;
  const fileName = `Rekap_Absensi_${cleanClassName}_${rangePart}.xlsx`;

  XLSX.writeFile(wb, fileName);
  return fileName;
}
