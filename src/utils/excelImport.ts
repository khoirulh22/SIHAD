import * as XLSX from 'xlsx';
import { Gender, GuruMapel, Kelas, Siswa } from '../types';
import { normalizeUid } from '../services/gasDb';

export type ImportEntityType = 'kelas' | 'siswa' | 'guru';

export interface ParsedImportRow<T> {
  rowNumber: number; // 1-based Excel row number
  status: 'valid' | 'duplicate' | 'error';
  message: string;
  raw: Record<string, string>;
  data?: T;
}

export interface ParsedWorkbookResult<T> {
  sheetNames: string[];
  selectedSheet: string;
  rows: ParsedImportRow<T>[];
}

function normalizeHeaderKey(key: string): string {
  return key
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]/g, '');
}

function pickValue(normalizedRow: Record<string, string>, aliases: string[]): string {
  for (const alias of aliases) {
    const cleanAlias = normalizeHeaderKey(alias);
    if (normalizedRow[cleanAlias] !== undefined && normalizedRow[cleanAlias] !== '') {
      return normalizedRow[cleanAlias].trim();
    }
  }
  return '';
}

function normalizeTingkat(val: string): Kelas['tingkat'] {
  const clean = val.toUpperCase().trim();
  if (clean === 'X' || clean === '10') return 'X';
  if (clean === 'XI' || clean === '11') return 'XI';
  if (clean === 'XII' || clean === '12') return 'XII';
  if (clean.includes('XII') || clean.includes('12')) return 'XII';
  if (clean.includes('XI') || clean.includes('11')) return 'XI';
  if (clean.includes('X') || clean.includes('10')) return 'X';
  return 'Lainnya';
}

function normalizeGender(val: string): Gender {
  const clean = val.toUpperCase().trim();
  if (clean === 'P' || clean.startsWith('PEREMPUAN') || clean.startsWith('WANITA') || clean === 'F') {
    return 'P';
  }
  return 'L';
}

function readRawRows(workbook: XLSX.WorkBook, sheetName: string): {
  rowNumber: number;
  normalized: Record<string, string>;
  raw: Record<string, string>;
}[] {
  const worksheet = workbook.Sheets[sheetName];
  if (!worksheet) return [];

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    raw: false, // Preserve leading zeros in NISN, phone numbers, UIDs!
    defval: '',
  });

  if (matrix.length < 2) return [];

  const headers = (matrix[0] || []).map((h) => String(h ?? '').trim());
  const results: {
    rowNumber: number;
    normalized: Record<string, string>;
    raw: Record<string, string>;
  }[] = [];

  for (let i = 1; i < matrix.length; i++) {
    const rowArr = matrix[i] || [];
    const hasContent = rowArr.some((cell) => String(cell ?? '').trim() !== '');
    if (!hasContent) continue;

    const raw: Record<string, string> = {};
    const normalized: Record<string, string> = {};

    headers.forEach((h, colIdx) => {
      if (!h) return;
      const val = String(rowArr[colIdx] ?? '').trim();
      raw[h] = val;
      normalized[normalizeHeaderKey(h)] = val;
    });

    results.push({ rowNumber: i + 1, normalized, raw });
  }

  return results;
}

export async function readExcelWorkbook(file: File): Promise<XLSX.WorkBook> {
  const buffer = await file.arrayBuffer();
  return XLSX.read(buffer, { type: 'array', raw: false });
}

export function parseKelasFromWorkbook(
  workbook: XLSX.WorkBook,
  sheetName: string,
  existingKelas: Kelas[],
  defaultTahunAjaran = '2025/2026'
): ParsedImportRow<Omit<Kelas, 'id' | 'createdAt'>>[] {
  const rawRows = readRawRows(workbook, sheetName);
  const existingNames = new Set(existingKelas.map((k) => k.nama.toLowerCase().trim()));
  const seenNamesInFile = new Set<string>();

  return rawRows.map(({ rowNumber, normalized, raw }) => {
    const nama = pickValue(normalized, ['nama kelas', 'kelas', 'nama', 'rombel']);
    const tingkatRaw = pickValue(normalized, ['tingkat', 'level', 'grade']);
    const jurusan = pickValue(normalized, ['jurusan', 'program keahlian', 'keahlian', 'prodi']) || 'Umum';
    const waliKelas = pickValue(normalized, ['wali kelas', 'walikelas', 'wali']) || '-';
    const tahunAjaran =
      pickValue(normalized, ['tahun ajaran', 'tahunajaran', 'ta', 'tahun']) || defaultTahunAjaran;

    if (!nama) {
      return {
        rowNumber,
        status: 'error',
        message: 'Kolom "Nama Kelas" kosong.',
        raw,
      };
    }

    const lower = nama.toLowerCase();
    if (existingNames.has(lower)) {
      return {
        rowNumber,
        status: 'duplicate',
        message: `Kelas "${nama}" sudah terdaftar.`,
        raw,
      };
    }
    if (seenNamesInFile.has(lower)) {
      return {
        rowNumber,
        status: 'duplicate',
        message: `Nama kelas "${nama}" ganda di dalam file Excel.`,
        raw,
      };
    }

    seenNamesInFile.add(lower);

    return {
      rowNumber,
      status: 'valid',
      message: 'Siap diimpor',
      raw,
      data: {
        nama,
        tingkat: normalizeTingkat(tingkatRaw || nama),
        jurusan,
        waliKelas,
        tahunAjaran,
      },
    };
  });
}

export function parseSiswaFromWorkbook(
  workbook: XLSX.WorkBook,
  sheetName: string,
  existingSiswa: Siswa[],
  kelasList: Kelas[]
): ParsedImportRow<Omit<Siswa, 'id' | 'createdAt'>>[] {
  const rawRows = readRawRows(workbook, sheetName);

  const kelasByName = new Map<string, Kelas>();
  const kelasById = new Map<string, Kelas>();
  kelasList.forEach((k) => {
    kelasByName.set(k.nama.toLowerCase().trim(), k);
    kelasById.set(k.id.toLowerCase().trim(), k);
  });

  const existingUids = new Set(existingSiswa.map((s) => normalizeUid(s.rfidUid)).filter(Boolean));
  const existingNisns = new Set(existingSiswa.map((s) => s.nisn.trim()).filter(Boolean));
  const seenUidsInFile = new Set<string>();
  const seenNisnsInFile = new Set<string>();

  return rawRows.map(({ rowNumber, normalized, raw }) => {
    const rfidRaw = pickValue(normalized, [
      'uid kartu rfid',
      'uid rfid',
      'rfid uid',
      'uid kartu',
      'id kartu',
      'rfid',
      'uid',
      'nfc',
      'kartu',
    ]);
    const rfidUid = normalizeUid(rfidRaw);
    const nisn = pickValue(normalized, ['nisn']);
    const nis = pickValue(normalized, ['nis', 'nis sekolah', 'no induk']);
    const namaLengkap = pickValue(normalized, ['nama lengkap', 'nama siswa', 'nama', 'siswa']);
    const jkRaw = pickValue(normalized, ['jenis kelamin', 'jk', 'l/p', 'lp', 'gender']);
    const kelasRaw = pickValue(normalized, ['nama kelas', 'kelas', 'rombel', 'kelas id']);
    const nomorTelepon = pickValue(normalized, [
      'nomor telepon',
      'no telepon',
      'no hp',
      'no wa',
      'whatsapp',
      'telepon',
      'telp',
      'hp',
      'kontak',
    ]);

    if (!namaLengkap) {
      return {
        rowNumber,
        status: 'error',
        message: 'Kolom "Nama Lengkap" kosong.',
        raw,
      };
    }

    if (!kelasRaw) {
      return {
        rowNumber,
        status: 'error',
        message: 'Kolom "Nama Kelas" kosong.',
        raw,
      };
    }

    const matchedKelas =
      kelasByName.get(kelasRaw.toLowerCase().trim()) || kelasById.get(kelasRaw.toLowerCase().trim());

    if (!matchedKelas) {
      return {
        rowNumber,
        status: 'error',
        message: `Kelas "${kelasRaw}" belum ada di data Kelas.`,
        raw,
      };
    }

    if (rfidUid && existingUids.has(rfidUid)) {
      return {
        rowNumber,
        status: 'duplicate',
        message: `UID kartu ${rfidUid} sudah terdaftar.`,
        raw,
      };
    }
    if (rfidUid && seenUidsInFile.has(rfidUid)) {
      return {
        rowNumber,
        status: 'duplicate',
        message: `UID kartu ${rfidUid} ganda di file Excel.`,
        raw,
      };
    }

    if (nisn && existingNisns.has(nisn)) {
      return {
        rowNumber,
        status: 'duplicate',
        message: `NISN ${nisn} sudah terdaftar.`,
        raw,
      };
    }
    if (nisn && seenNisnsInFile.has(nisn)) {
      return {
        rowNumber,
        status: 'duplicate',
        message: `NISN ${nisn} ganda di file Excel.`,
        raw,
      };
    }

    if (rfidUid) seenUidsInFile.add(rfidUid);
    if (nisn) seenNisnsInFile.add(nisn);

    return {
      rowNumber,
      status: 'valid',
      message: `Kelas: ${matchedKelas.nama}`,
      raw,
      data: {
        rfidUid,
        nisn,
        nis,
        namaLengkap,
        jenisKelamin: normalizeGender(jkRaw),
        kelasId: matchedKelas.id,
        nomorTelepon,
        statusAktif: true,
      },
    };
  });
}

export function parseGuruFromWorkbook(
  workbook: XLSX.WorkBook,
  sheetName: string,
  existingGuru: GuruMapel[]
): ParsedImportRow<Omit<GuruMapel, 'id' | 'createdAt'>>[] {
  const rawRows = readRawRows(workbook, sheetName);
  const existingKeys = new Set(
    existingGuru.map((g) => `${g.namaGuru.toLowerCase().trim()}||${g.mataPelajaran.toLowerCase().trim()}`)
  );
  const seenKeysInFile = new Set<string>();

  return rawRows.map(({ rowNumber, normalized, raw }) => {
    const namaGuru = pickValue(normalized, ['nama guru', 'nama lengkap', 'guru', 'nama']);
    const nip = pickValue(normalized, ['nip', 'nuptk', 'id guru']) || '-';
    const mataPelajaran = pickValue(normalized, ['mata pelajaran', 'mapel', 'pelajaran', 'bidang studi']);
    const kontak = pickValue(normalized, ['kontak', 'no hp', 'no wa', 'whatsapp', 'telepon', 'telp', 'hp']);

    if (!namaGuru) {
      return {
        rowNumber,
        status: 'error',
        message: 'Kolom "Nama Guru" kosong.',
        raw,
      };
    }
    if (!mataPelajaran) {
      return {
        rowNumber,
        status: 'error',
        message: 'Kolom "Mata Pelajaran" kosong.',
        raw,
      };
    }

    const key = `${namaGuru.toLowerCase().trim()}||${mataPelajaran.toLowerCase().trim()}`;
    if (existingKeys.has(key)) {
      return {
        rowNumber,
        status: 'duplicate',
        message: `Guru & mapel ini sudah terdaftar.`,
        raw,
      };
    }
    if (seenKeysInFile.has(key)) {
      return {
        rowNumber,
        status: 'duplicate',
        message: `Data ganda di file Excel.`,
        raw,
      };
    }

    seenKeysInFile.add(key);

    return {
      rowNumber,
      status: 'valid',
      message: 'Siap diimpor',
      raw,
      data: {
        namaGuru,
        nip,
        mataPelajaran,
        kontak,
      },
    };
  });
}

// --- Downloadable Excel Templates (.xlsx) ---

export function downloadKelasTemplate() {
  const wb = XLSX.utils.book_new();
  const rows = [
    ['Nama Kelas', 'Tingkat', 'Wali Kelas', 'Tahun Ajaran'],
    ['X PPLG 1', 'X', 'Budi Santoso, S.Kom.', '2025/2026'],
    ['XI TKJ 2', 'XI', 'Siti Rahma, S.Pd.', '2025/2026'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 16 }, { wch: 10 }, { wch: 24 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws, 'TemplateKelas');
  XLSX.writeFile(wb, 'Template_Import_Kelas.xlsx');
}

export function downloadSiswaTemplate(kelasList: Kelas[]) {
  const wb = XLSX.utils.book_new();
  const sampleKelas = kelasList[0]?.nama || 'X PPLG 1';
  const rows = [
    ['UID Kartu RFID', 'NISN', 'NIS', 'Nama Lengkap', 'Jenis Kelamin', 'Nama Kelas', 'Nomor Telepon'],
    ['04A2F189C1', '0076543210', '25001', 'Aditya Pratama', 'L', sampleKelas, '081234567890'],
    ['04B3E291D2', '0076543211', '25002', 'Annisa Fitri', 'P', sampleKelas, '081234567891'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 18 }, { wch: 14 }, { wch: 10 }, { wch: 24 }, { wch: 14 }, { wch: 16 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, ws, 'TemplateSiswa');

  if (kelasList.length > 0) {
    const refRows = [
      ['Daftar Nama Kelas Tersedia'],
      ...kelasList.map((k) => [k.nama]),
    ];
    const wsRef = XLSX.utils.aoa_to_sheet(refRows);
    wsRef['!cols'] = [{ wch: 28 }];
    XLSX.utils.book_append_sheet(wb, wsRef, 'ReferensiKelas');
  }

  XLSX.writeFile(wb, 'Template_Import_Siswa.xlsx');
}

export function downloadGuruTemplate() {
  const wb = XLSX.utils.book_new();
  const rows = [
    ['Nama Guru', 'NIP', 'Mata Pelajaran', 'Kontak'],
    ['Ahmad Fauzan, S.Pd.', '19850712 201001 1 012', 'Pemrograman Perangkat Bergerak', '081234567890'],
    ['Dewi Anggraini, M.Kom.', '19890422 201502 2 008', 'Basis Data', '081398765432'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 24 }, { wch: 24 }, { wch: 30 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, ws, 'TemplateGuru');
  XLSX.writeFile(wb, 'Template_Import_Guru.xlsx');
}
