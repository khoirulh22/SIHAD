import React, { useState, useMemo } from 'react';
import {
  BarChart3,
  Filter,
  Download,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  TrendingUp,
  FileSpreadsheet,
  FileText,
  ClipboardCheck,
} from 'lucide-react';
import {
  AppSettings,
  Kelas,
  RfidAttendanceLog,
  Siswa,
  GasDatabaseInfo,
} from '../../types';
import { formatLocalDate } from '../../services/gasDb';
import { generateRekapPdf, RekapRowData } from '../../services/pdfGenerator';
import { generateRekapExcel } from '../../services/excelGenerator';
import { STATUS_META } from './AbsensiView';

interface RekapViewProps {
  settings: AppSettings;
  gasInfo?: GasDatabaseInfo | null;
  kelasList: Kelas[];
  siswaList: Siswa[];
  absensiList: RfidAttendanceLog[];
  onShowSnackbar: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type PeriodFilterMode = 'hari_ini' | 'minggu_ini' | 'bulan_ini' | 'custom';

export const RekapView: React.FC<RekapViewProps> = ({
  settings,
  gasInfo,
  kelasList,
  siswaList,
  absensiList,
  onShowSnackbar,
}) => {
  const todayStr = formatLocalDate();

  const sevenDaysAgoStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return formatLocalDate(d);
  }, []);

  const thirtyDaysAgoStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return formatLocalDate(d);
  }, []);

  const [selectedKelasId, setSelectedKelasId] = useState<string>('all');
  const [selectedSiswaId, setSelectedSiswaId] = useState<string>('all');
  const [periodMode, setPeriodMode] = useState<PeriodFilterMode>('bulan_ini');
  const [startDate, setStartDate] = useState<string>(thirtyDaysAgoStr);
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [viewMode, setViewMode] = useState<'rekap' | 'log'>('rekap');

  const handlePeriodChange = (mode: PeriodFilterMode) => {
    setPeriodMode(mode);
    if (mode === 'hari_ini') {
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (mode === 'minggu_ini') {
      setStartDate(sevenDaysAgoStr);
      setEndDate(todayStr);
    } else if (mode === 'bulan_ini') {
      setStartDate(thirtyDaysAgoStr);
      setEndDate(todayStr);
    }
  };

  const filteredLogs = useMemo(() => {
    return absensiList.filter((l) => {
      if (l.tanggal < startDate || l.tanggal > endDate) return false;
      if (selectedKelasId !== 'all' && l.kelasId !== selectedKelasId) return false;
      if (selectedSiswaId !== 'all' && l.siswaId !== selectedSiswaId) return false;
      return true;
    });
  }, [absensiList, startDate, endDate, selectedKelasId, selectedSiswaId]);

  const relevantStudents = useMemo(() => {
    let list = siswaList.filter((s) => s.statusAktif);
    if (selectedKelasId !== 'all') {
      list = list.filter((s) => s.kelasId === selectedKelasId);
    }
    if (selectedSiswaId !== 'all') {
      list = list.filter((s) => s.id === selectedSiswaId);
    }
    return list.sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap));
  }, [siswaList, selectedKelasId, selectedSiswaId]);

  const studentSummaryRows: RekapRowData[] = useMemo(() => {
    return relevantStudents.map((siswa, idx) => {
      let hadir = 0;
      let terlambat = 0;
      let izin = 0;
      let sakit = 0;
      let alpa = 0;
      let dispen = 0;

      filteredLogs.forEach((l) => {
        if (l.siswaId === siswa.id) {
          if (l.status === 'H') hadir++;
          else if (l.status === 'T') terlambat++;
          else if (l.status === 'I') izin++;
          else if (l.status === 'S') sakit++;
          else if (l.status === 'A') alpa++;
          else if (l.status === 'D') dispen++;
        }
      });

      const totalHari = hadir + terlambat + izin + sakit + alpa + dispen;
      const persentase = totalHari > 0 ? ((hadir + terlambat + dispen) / totalHari) * 100 : 0;

      return {
        no: idx + 1,
        nisn: siswa.nisn,
        rfidUid: siswa.rfidUid,
        nama: siswa.namaLengkap,
        gender: siswa.jenisKelamin,
        hadir,
        terlambat,
        izin,
        sakit,
        alpa,
        dispen,
        totalHari,
        persentase,
      };
    });
  }, [relevantStudents, filteredLogs]);

  const totals = useMemo(() => {
    let h = 0,
      t = 0,
      i = 0,
      s = 0,
      a = 0,
      d = 0;
    studentSummaryRows.forEach((r) => {
      h += r.hadir;
      t += r.terlambat;
      i += r.izin;
      s += r.sakit;
      a += r.alpa;
      d += r.dispen;
    });
    const total = h + t + i + s + a + d;
    const avg = total > 0 ? ((h + t + d) / total) * 100 : 0;
    return { h, t, i, s, a, d, avg };
  }, [studentSummaryRows]);

  const targetKelas = kelasList.find((k) => k.id === selectedKelasId);

  const getPeriodeLabel = () =>
    periodMode === 'hari_ini'
      ? `Harian (${startDate})`
      : periodMode === 'minggu_ini'
      ? `Mingguan (${startDate} s.d ${endDate})`
      : periodMode === 'bulan_ini'
      ? `Bulanan (${startDate} s.d ${endDate})`
      : `${startDate} s.d ${endDate}`;

  const handleExportPdf = () => {
    if (studentSummaryRows.length === 0) {
      onShowSnackbar('Tidak ada data siswa untuk diekspor ke PDF.', 'error');
      return;
    }

    try {
      generateRekapPdf({
        settings,
        kelas: targetKelas,
        periodeLabel: getPeriodeLabel(),
        rows: studentSummaryRows,
        totalHadir: totals.h,
        totalTerlambat: totals.t,
        totalIzin: totals.i,
        totalSakit: totals.s,
        totalAlpa: totals.a,
        totalDispen: totals.d,
        rataRataPersentase: totals.avg,
        spreadsheetTitle: gasInfo?.label || 'SIHAD (Lokal Perangkat)',
      });
      onShowSnackbar('Laporan PDF berhasil dibuat dan diunduh.', 'success');
    } catch (err) {
      onShowSnackbar('Gagal mengekspor PDF: ' + String(err), 'error');
    }
  };

  const handleExportExcel = () => {
    if (studentSummaryRows.length === 0 && filteredLogs.length === 0) {
      onShowSnackbar('Tidak ada data absensi untuk diekspor ke Excel.', 'error');
      return;
    }

    try {
      const fileName = generateRekapExcel({
        settings,
        kelas: targetKelas,
        periodeLabel: getPeriodeLabel(),
        startDate,
        endDate,
        rows: studentSummaryRows,
        logs: filteredLogs,
        totalHadir: totals.h,
        totalTerlambat: totals.t,
        totalIzin: totals.i,
        totalSakit: totals.s,
        totalAlpa: totals.a,
        totalDispen: totals.d,
        rataRataPersentase: totals.avg,
        spreadsheetTitle: gasInfo?.label || 'SIHAD (Lokal Perangkat)',
      });
      onShowSnackbar(`File Excel berhasil diunduh: ${fileName}`, 'success');
    } catch (err) {
      onShowSnackbar('Gagal mengekspor Excel: ' + String(err), 'error');
    }
  };

  const handleExportCsv = () => {
    if (filteredLogs.length === 0) {
      onShowSnackbar('Tidak ada log absensi pada periode ini untuk diekspor CSV.', 'error');
      return;
    }
    const header = 'Tanggal,Waktu Masuk,Waktu Pulang,UID Kartu,NISN,Nama Siswa,Kelas,L/P,Status,Keterangan,Sumber\n';
    const body = filteredLogs
      .map((l) =>
        [
          l.tanggal,
          l.waktuMasuk,
          l.waktuPulang,
          l.rfidUid,
          l.siswaNisn,
          `"${l.siswaNama.replace(/"/g, '""')}"`,
          `"${l.kelasNama.replace(/"/g, '""')}"`,
          l.jenisKelamin,
          STATUS_META[l.status].label,
          `"${(l.keterangan || '').replace(/"/g, '""')}"`,
          l.sumber,
        ].join(',')
      )
      .join('\n');

    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Log_RFID_${startDate}_${endDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onShowSnackbar('File CSV berhasil diunduh.', 'success');
  };

  return (
    <div className="space-y-5 pb-24">
      {/* Filter Card */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 flex items-center justify-center">
              <Filter className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Filter Rekap Absensi RFID
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {gasInfo
                  ? `Data disinkronkan dari database (${gasInfo.label})`
                  : 'Data diambil dari penyimpanan lokal perangkat'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleExportCsv}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-semibold transition-colors"
            >
              <FileText className="w-4 h-4" />
              <span>CSV</span>
            </button>
            <button
              onClick={handleExportExcel}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Unduh Excel</span>
            </button>
            <button
              onClick={handleExportPdf}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Unduh PDF</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Filter Kelas
            </label>
            <select
              value={selectedKelasId}
              onChange={(e) => {
                setSelectedKelasId(e.target.value);
                setSelectedSiswaId('all');
              }}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
            >
              <option value="all">Semua Kelas</option>
              {kelasList.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nama}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Filter Siswa
            </label>
            <select
              value={selectedSiswaId}
              onChange={(e) => setSelectedSiswaId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
            >
              <option value="all">Semua Siswa</option>
              {relevantStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.namaLengkap} {s.rfidUid ? `(${s.rfidUid})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {[
              { id: 'hari_ini', label: 'Hari Ini' },
              { id: 'minggu_ini', label: 'Minggu Ini' },
              { id: 'bulan_ini', label: 'Bulan Ini' },
              { id: 'custom', label: 'Kustom' },
            ].map((p) => (
              <button
                key={p.id}
                onClick={() => handlePeriodChange(p.id as PeriodFilterMode)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                  periodMode === p.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPeriodMode('custom');
              }}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-800 dark:text-slate-200"
            />
            <span className="text-slate-400">s/d</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPeriodMode('custom');
              }}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-800 dark:text-slate-200"
            />
          </div>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60">
          <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 text-xs font-bold mb-1">
            <CheckCircle2 className="w-4 h-4" />
            <span>Hadir</span>
          </div>
          <div className="text-2xl font-extrabold text-emerald-800 dark:text-emerald-200 tabular-nums">{totals.h}</div>
        </div>
        <div className="p-4 rounded-2xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-900/60">
          <div className="flex items-center gap-1.5 text-orange-700 dark:text-orange-300 text-xs font-bold mb-1">
            <Clock className="w-4 h-4" />
            <span>Terlambat</span>
          </div>
          <div className="text-2xl font-extrabold text-orange-800 dark:text-orange-200 tabular-nums">{totals.t}</div>
        </div>
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60">
          <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300 text-xs font-bold mb-1">
            <Clock className="w-4 h-4" />
            <span>Izin</span>
          </div>
          <div className="text-2xl font-extrabold text-amber-800 dark:text-amber-200 tabular-nums">{totals.i}</div>
        </div>
        <div className="p-4 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900/60">
          <div className="flex items-center gap-1.5 text-sky-700 dark:text-sky-300 text-xs font-bold mb-1">
            <AlertCircle className="w-4 h-4" />
            <span>Sakit</span>
          </div>
          <div className="text-2xl font-extrabold text-sky-800 dark:text-sky-200 tabular-nums">{totals.s}</div>
        </div>
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60">
          <div className="flex items-center gap-1.5 text-rose-700 dark:text-rose-300 text-xs font-bold mb-1">
            <XCircle className="w-4 h-4" />
            <span>Alpa</span>
          </div>
          <div className="text-2xl font-extrabold text-rose-800 dark:text-rose-200 tabular-nums">{totals.a}</div>
        </div>
        <div className="p-4 rounded-2xl bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-900/60">
          <div className="flex items-center gap-1.5 text-violet-700 dark:text-violet-300 text-xs font-bold mb-1">
            <ClipboardCheck className="w-4 h-4" />
            <span>Dispen</span>
          </div>
          <div className="text-2xl font-extrabold text-violet-800 dark:text-violet-200 tabular-nums">{totals.d}</div>
        </div>
        <div className="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60">
          <div className="flex items-center gap-1.5 text-blue-700 dark:text-blue-300 text-xs font-bold mb-1">
            <TrendingUp className="w-4 h-4" />
            <span>% Hadir</span>
          </div>
          <div className="text-2xl font-extrabold text-blue-800 dark:text-blue-200 tabular-nums">
            {totals.avg.toFixed(1)}%
          </div>
        </div>
      </div>

      {/* View Switcher */}
      <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-fit gap-1">
        <button
          onClick={() => setViewMode('rekap')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
            viewMode === 'rekap'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Rekap per Siswa ({studentSummaryRows.length})
        </button>
        <button
          onClick={() => setViewMode('log')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
            viewMode === 'log'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Log Tap Harian ({filteredLogs.length})
        </button>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {viewMode === 'rekap' ? (
          studentSummaryRows.length === 0 ? (
            <div className="text-center py-12 px-4">
              <BarChart3 className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                Belum ada data siswa untuk direkap
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-bold">
                  <tr>
                    <th className="py-3 px-3 text-center w-10">No</th>
                    <th className="py-3 px-3">Nama Siswa & NISN</th>
                    <th className="py-3 px-3">UID Kartu</th>
                    <th className="py-3 px-2 text-center">H</th>
                    <th className="py-3 px-2 text-center">T</th>
                    <th className="py-3 px-2 text-center">I</th>
                    <th className="py-3 px-2 text-center">S</th>
                    <th className="py-3 px-2 text-center">A</th>
                    <th className="py-3 px-2 text-center">D</th>
                    <th className="py-3 px-2 text-center">Total</th>
                    <th className="py-3 px-3 text-center">% Hadir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {studentSummaryRows.map((row) => (
                    <tr key={row.no} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-3 text-center text-slate-400 font-mono">{row.no}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{row.nama}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.gender} · NISN {row.nisn || '-'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">{row.rfidUid || '-'}</td>
                      <td className="py-2.5 px-2 text-center font-bold text-emerald-600 tabular-nums">{row.hadir}</td>
                      <td className="py-2.5 px-2 text-center font-bold text-orange-600 tabular-nums">{row.terlambat}</td>
                      <td className="py-2.5 px-2 text-center font-bold text-amber-600 tabular-nums">{row.izin}</td>
                      <td className="py-2.5 px-2 text-center font-bold text-sky-600 tabular-nums">{row.sakit}</td>
                      <td className="py-2.5 px-2 text-center font-bold text-rose-600 tabular-nums">{row.alpa}</td>
                      <td className="py-2.5 px-2 text-center font-bold text-violet-600 tabular-nums">{row.dispen}</td>
                      <td className="py-2.5 px-2 text-center font-bold tabular-nums">{row.totalHari}</td>
                      <td className="py-2.5 px-3 text-center font-bold tabular-nums">
                        {row.persentase.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : filteredLogs.length === 0 ? (
          <div className="text-center py-12 px-4 text-xs text-slate-500">
            Tidak ada log tap kartu pada rentang tanggal ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-bold">
                <tr>
                  <th className="py-3 px-3">Tanggal</th>
                  <th className="py-3 px-3">Nama & Kelas</th>
                  <th className="py-3 px-3">UID Kartu</th>
                  <th className="py-3 px-3 text-center">Masuk</th>
                  <th className="py-3 px-3 text-center">Pulang</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-3">Sumber</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-3 font-mono text-[11px]">{l.tanggal}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{l.siswaNama}</div>
                      <div className="text-[11px] text-slate-500">{l.kelasNama}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">{l.rfidUid || '-'}</td>
                    <td className="py-2.5 px-3 text-center font-mono tabular-nums">{l.waktuMasuk || '-'}</td>
                    <td className="py-2.5 px-3 text-center font-mono tabular-nums">{l.waktuPulang || '-'}</td>
                    <td className="py-2.5 px-3 text-center">
                      <span className={`px-2 py-0.5 rounded-md border font-semibold ${STATUS_META[l.status].className}`}>
                        {STATUS_META[l.status].label}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-500">{l.sumber}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
