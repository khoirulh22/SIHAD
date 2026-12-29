import React, { useState, useRef, useMemo } from 'react';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { M3Dialog } from './M3Dialog';
import {
  ImportEntityType,
  ParsedImportRow,
  readExcelWorkbook,
} from '../../utils/excelImport';

interface ExcelImportDialogProps<T> {
  isOpen: boolean;
  onClose: () => void;
  entityType: ImportEntityType;
  title: string;
  subtitle: string;
  supportedColumns: string[];
  onDownloadTemplate: () => void;
  parseSheet: (workbook: XLSX.WorkBook, sheetName: string) => ParsedImportRow<T>[];
  renderPreviewLabel: (row: ParsedImportRow<T>) => { primary: string; secondary: string };
  onConfirmImport: (validItems: T[]) => Promise<void>;
}

export function ExcelImportDialog<T>({
  isOpen,
  onClose,
  entityType,
  title,
  subtitle,
  supportedColumns,
  onDownloadTemplate,
  parseSheet,
  renderPreviewLabel,
  onConfirmImport,
}: ExcelImportDialogProps<T>) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string>('');
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [isReading, setIsReading] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  const parsedRows = useMemo(() => {
    if (!workbook || !selectedSheet) return [];
    return parseSheet(workbook, selectedSheet);
  }, [workbook, selectedSheet, parseSheet]);

  const counts = useMemo(() => {
    let valid = 0;
    let duplicate = 0;
    let error = 0;
    parsedRows.forEach((r) => {
      if (r.status === 'valid') valid++;
      else if (r.status === 'duplicate') duplicate++;
      else error++;
    });
    return { valid, duplicate, error };
  }, [parsedRows]);

  const validItems = useMemo(
    () => parsedRows.filter((r) => r.status === 'valid' && r.data).map((r) => r.data as T),
    [parsedRows]
  );

  const resetState = () => {
    setFileName('');
    setWorkbook(null);
    setSelectedSheet('');
    setParseError(null);
    setIsReading(false);
    setIsImporting(false);
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleFilePick = async (file?: File) => {
    if (!file) return;
    setParseError(null);
    setIsReading(true);
    try {
      const wb = await readExcelWorkbook(file);
      if (!wb.SheetNames || wb.SheetNames.length === 0) {
        throw new Error('File Excel tidak memiliki sheet yang dapat dibaca.');
      }
      setFileName(file.name);
      setWorkbook(wb);
      setSelectedSheet(wb.SheetNames[0]);
    } catch (err) {
      setWorkbook(null);
      setSelectedSheet('');
      setFileName('');
      setParseError(
        err instanceof Error
          ? err.message
          : 'Gagal membaca file Excel. Pastikan format file .xlsx, .xls, atau .csv valid.'
      );
    } finally {
      setIsReading(false);
    }
  };

  const handleConfirm = async () => {
    if (validItems.length === 0) return;
    setIsImporting(true);
    setParseError(null);
    try {
      await onConfirmImport(validItems);
      resetState();
      onClose();
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Gagal menyimpan data impor ke database.');
    } finally {
      setIsImporting(false);
    }
  };

  const entityLabel =
    entityType === 'kelas' ? 'Kelas' : entityType === 'siswa' ? 'Siswa' : 'Guru';

  return (
    <M3Dialog
      isOpen={isOpen}
      onClose={handleClose}
      title={title}
      subtitle={subtitle}
      confirmLabel={
        isImporting
          ? 'Mengimpor...'
          : validItems.length > 0
          ? `Import ${validItems.length} ${entityLabel} ke Database`
          : undefined
      }
      cancelLabel="Batal"
      onConfirm={validItems.length > 0 ? handleConfirm : undefined}
      isConfirmDisabled={validItems.length === 0 || isImporting}
      maxWidth="xl"
    >
      <div className="space-y-4 text-xs">
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={(e) => {
            handleFilePick(e.target.files?.[0]);
            e.target.value = '';
          }}
          className="hidden"
        />

        {/* Template & Upload Controls */}
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Format Excel (.xlsx / .xls / .csv)</span>
            </div>
            <button
              type="button"
              onClick={onDownloadTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-blue-700 dark:text-blue-300 font-semibold hover:bg-blue-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh Template Excel</span>
            </button>
          </div>

          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            Kolom yang didukung: <span className="font-mono text-slate-800 dark:text-slate-200">{supportedColumns.join(', ')}</span>
          </p>

          <button
            type="button"
            disabled={isReading || isImporting}
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-4 px-4 rounded-2xl border border-dashed border-blue-300 dark:border-blue-800 bg-white dark:bg-slate-900 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 flex flex-col items-center justify-center gap-1.5 transition-colors"
          >
            {isReading ? (
              <RefreshCw className="w-5 h-5 animate-spin text-blue-600" />
            ) : (
              <Upload className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            )}
            <span className="font-semibold text-slate-900 dark:text-white">
              {fileName ? `Ganti File: ${fileName}` : 'Pilih File Excel dari Perangkat'}
            </span>
            <span className="text-[11px] text-slate-500">
              Data akan divalidasi dan ditampilkan untuk pratinjau sebelum disimpan ke database.
            </span>
          </button>
        </div>

        {parseError && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{parseError}</span>
          </div>
        )}

        {/* Sheet Selector + Validation Summary */}
        {workbook && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {workbook.SheetNames.length > 1 ? (
                <div className="flex items-center gap-2">
                  <span className="text-slate-600 dark:text-slate-400 font-medium">Sheet:</span>
                  <select
                    value={selectedSheet}
                    onChange={(e) => setSelectedSheet(e.target.value)}
                    className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white"
                  >
                    {workbook.SheetNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <span className="text-slate-500 dark:text-slate-400">
                  Sheet: <strong className="text-slate-800 dark:text-slate-200">{selectedSheet}</strong>
                </span>
              )}

              <div className="flex items-center gap-3 text-xs font-semibold tabular-nums">
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {counts.valid} Siap
                </span>
                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {counts.duplicate} Duplikat
                </span>
                <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {counts.error} Error
                </span>
              </div>
            </div>

            {parsedRows.length === 0 ? (
              <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/50 text-center text-slate-500">
                Tidak ada baris data ditemukan pada sheet ini. Pastikan baris pertama adalah judul kolom.
              </div>
            ) : (
              <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800 sticky top-0 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold">
                    <tr>
                      <th className="py-2 px-3 w-12 text-center">Baris</th>
                      <th className="py-2 px-3">Data</th>
                      <th className="py-2 px-3">Status & Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {parsedRows.map((row) => {
                      const label = renderPreviewLabel(row);
                      return (
                        <tr key={row.rowNumber} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-2 px-3 text-center font-mono text-slate-400">{row.rowNumber}</td>
                          <td className="py-2 px-3">
                            <div className="font-semibold text-slate-900 dark:text-white truncate max-w-[220px]">
                              {label.primary}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate max-w-[220px]">
                              {label.secondary}
                            </div>
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`font-medium ${
                                row.status === 'valid'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : row.status === 'duplicate'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              {row.status === 'valid' ? 'Valid' : row.status === 'duplicate' ? 'Dilewati' : 'Error'}
                              {' · '}
                              <span className="font-normal text-slate-600 dark:text-slate-400">{row.message}</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {validItems.length > 0 && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Hanya baris berstatus <strong>Valid ({validItems.length} baris)</strong> yang akan ditambahkan ke database. Baris duplikat atau error akan dilewati otomatis.
              </p>
            )}
          </div>
        )}
      </div>
    </M3Dialog>
  );
}
