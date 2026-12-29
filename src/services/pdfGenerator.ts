import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AppSettings, Kelas } from '../types';

export interface RekapRowData {
  no: number;
  nisn: string;
  rfidUid: string;
  nama: string;
  gender: string;
  hadir: number;
  terlambat: number;
  izin: number;
  sakit: number;
  alpa: number;
  dispen: number;
  totalHari: number;
  persentase: number;
}

export interface PdfExportOptions {
  settings: AppSettings;
  kelas?: Kelas;
  periodeLabel: string;
  rows: RekapRowData[];
  totalHadir: number;
  totalTerlambat: number;
  totalIzin: number;
  totalSakit: number;
  totalAlpa: number;
  totalDispen: number;
  rataRataPersentase: number;
  spreadsheetTitle?: string;
}

export function generateRekapPdf(options: PdfExportOptions): void {
  const {
    settings,
    kelas,
    periodeLabel,
    rows,
    totalHadir,
    totalTerlambat,
    totalIzin,
    totalSakit,
    totalAlpa,
    totalDispen,
    rataRataPersentase,
    spreadsheetTitle,
  } = options;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();

  // --- KOP SURAT SEKOLAH ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(20, 30, 55);
  doc.text((settings.namaSekolah || 'NAMA SEKOLAH').toUpperCase(), pageWidth / 2, 18, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(70, 75, 85);
  const contactLine = [
    settings.npsn ? `NPSN: ${settings.npsn}` : '',
    settings.teleponSekolah ? `Telp: ${settings.teleponSekolah}` : '',
    settings.emailSekolah ? `Email: ${settings.emailSekolah}` : '',
  ]
    .filter(Boolean)
    .join(' | ');
  if (contactLine) {
    doc.text(contactLine, pageWidth / 2, 23, { align: 'center' });
  }
  if (settings.alamatSekolah) {
    doc.text(settings.alamatSekolah, pageWidth / 2, 28, { align: 'center' });
  }

  doc.setLineWidth(0.8);
  doc.setDrawColor(30, 41, 59);
  doc.line(14, 32, pageWidth - 14, 32);
  doc.setLineWidth(0.3);
  doc.line(14, 33.2, pageWidth - 14, 33.2);

  // --- REPORT TITLE ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(26, 86, 219);
  doc.text('LAPORAN REKAPITULASI ABSENSI KARTU RFID HARIAN', pageWidth / 2, 41, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Sumber Data: Server GAS (${spreadsheetTitle || 'SIHAD RFID Database'})`,
    pageWidth / 2,
    45.5,
    { align: 'center' }
  );

  // --- METADATA BOX ---
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 49, pageWidth - 28, 22, 2, 2, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 49, pageWidth - 28, 22, 2, 2, 'S');

  doc.setFontSize(8.8);
  doc.setTextColor(51, 65, 85);

  const col1Left = 18;
  const col2Left = 112;

  doc.setFont('helvetica', 'bold');
  doc.text('Kelas', col1Left, 55);
  doc.setFont('helvetica', 'normal');
  doc.text(`: ${kelas ? kelas.nama : 'Semua Kelas'}`, col1Left + 27, 55);

  doc.setFont('helvetica', 'bold');
  doc.text('Jam Batas Masuk', col1Left, 61);
  doc.setFont('helvetica', 'normal');
  doc.text(`: ${settings.jamBatasMasuk || '07:15'} WIB`, col1Left + 27, 61);

  doc.setFont('helvetica', 'bold');
  doc.text('Wali Kelas', col1Left, 67);
  doc.setFont('helvetica', 'normal');
  doc.text(`: ${kelas ? kelas.waliKelas : settings.namaPengguna}`, col1Left + 27, 67);

  doc.setFont('helvetica', 'bold');
  doc.text('Periode Laporan', col2Left, 55);
  doc.setFont('helvetica', 'normal');
  doc.text(`: ${periodeLabel}`, col2Left + 26, 55);

  doc.setFont('helvetica', 'bold');
  doc.text('Tahun Ajaran', col2Left, 61);
  doc.setFont('helvetica', 'normal');
  doc.text(`: ${settings.tahunAjaran} (${settings.semester})`, col2Left + 26, 61);

  doc.setFont('helvetica', 'bold');
  doc.text('Jam Pulang', col2Left, 67);
  doc.setFont('helvetica', 'normal');
  doc.text(`: ${settings.jamPulangStandar || '15:00'} WIB`, col2Left + 26, 67);

  // --- TABLE DATA ---
  const tableBody = rows.map((r) => [
    r.no.toString(),
    r.nisn || '-',
    r.rfidUid || '-',
    r.nama,
    r.gender,
    r.hadir.toString(),
    r.terlambat.toString(),
    r.izin.toString(),
    r.sakit.toString(),
    r.alpa.toString(),
    r.dispen.toString(),
    r.totalHari.toString(),
    `${r.persentase.toFixed(1)}%`,
  ]);

  const totalAll = totalHadir + totalTerlambat + totalIzin + totalSakit + totalAlpa + totalDispen;
  tableBody.push([
    '',
    '',
    '',
    'TOTAL KESELURUHAN',
    '',
    totalHadir.toString(),
    totalTerlambat.toString(),
    totalIzin.toString(),
    totalSakit.toString(),
    totalAlpa.toString(),
    totalDispen.toString(),
    totalAll.toString(),
    `${rataRataPersentase.toFixed(1)}%`,
  ]);

  autoTable(doc, {
    startY: 75,
    head: [['No', 'NISN', 'UID Kartu', 'Nama Lengkap', 'L/P', 'H', 'T', 'I', 'S', 'A', 'D', 'Tot', '% Hadir']],
    body: tableBody,
    theme: 'grid',
    headStyles: {
      fillColor: [37, 99, 235],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'center',
    },
    styles: {
      fontSize: 7.2,
      cellPadding: 1.8,
      textColor: [30, 41, 59],
      valign: 'middle',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { halign: 'center', cellWidth: 19 },
      2: { halign: 'center', cellWidth: 20 },
      3: { cellWidth: 44 },
      4: { halign: 'center', cellWidth: 8 },
      5: { halign: 'center', cellWidth: 9 },
      6: { halign: 'center', cellWidth: 9 },
      7: { halign: 'center', cellWidth: 9 },
      8: { halign: 'center', cellWidth: 9 },
      9: { halign: 'center', cellWidth: 9 },
      10: { halign: 'center', cellWidth: 9 },
      11: { halign: 'center', cellWidth: 10 },
      12: { halign: 'center', cellWidth: 15, fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.row.index === rows.length) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [241, 245, 249];
      }
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 160;

  if (finalY < 235) {
    const summaryY = finalY + 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Keterangan:', 14, summaryY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `Hadir (H): ${totalHadir} · Terlambat (T): ${totalTerlambat} · Izin (I): ${totalIzin} · Sakit (S): ${totalSakit} · Alpa (A): ${totalAlpa} · Dispen (D): ${totalDispen}`,
      14,
      summaryY + 5
    );
    doc.text(
      `Catatan: Persentase kehadiran dihitung dari (Hadir + Terlambat + Dispen) dibagi total hari tercatat.`,
      14,
      summaryY + 10
    );

    const signY = summaryY + 20;
    const dateNow = new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    doc.setFontSize(8.5);
    doc.text('Mengetahui,', 20, signY);
    doc.text('Petugas / Guru Pengampu', 20, signY + 5);
    doc.setFont('helvetica', 'bold');
    doc.text(settings.namaPengguna || '_______________________', 20, signY + 28);
    doc.setFont('helvetica', 'normal');
    doc.text(`NIP. ${settings.nipPengguna || '-'}`, 20, signY + 33);

    const rightCol = 128;
    doc.text(`${dateNow}`, rightCol, signY);
    doc.text('Kepala Sekolah', rightCol, signY + 5);
    doc.setFont('helvetica', 'bold');
    doc.text(settings.kepalaSekolah || '_______________________', rightCol, signY + 28);
    doc.setFont('helvetica', 'normal');
    doc.text(`NIP. ${settings.nipKepalaSekolah || '-'}`, rightCol, signY + 33);
  }

  const cleanClassName = (kelas ? kelas.nama : 'SemuaKelas').replace(/\s+/g, '_');
  doc.save(`Rekap_RFID_${cleanClassName}_${new Date().toISOString().split('T')[0]}.pdf`);
}
