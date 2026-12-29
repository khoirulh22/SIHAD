import React, { useState, useMemo, useCallback } from 'react';
import { GraduationCap, Search, Edit2, Trash2, BookOpen, Phone, FileSpreadsheet } from 'lucide-react';
import { GuruMapel } from '../../types';
import { M3Dialog, M3ConfirmDeleteDialog } from '../common/M3Dialog';
import { M3Fab } from '../common/M3Fab';
import { ExcelImportDialog } from '../common/ExcelImportDialog';
import { downloadGuruTemplate, parseGuruFromWorkbook } from '../../utils/excelImport';

interface GuruViewProps {
  guruList: GuruMapel[];
  onSaveGuru: (guru: Omit<GuruMapel, 'id' | 'createdAt'> & { id?: string }) => Promise<void>;
  onImportGuru: (items: Omit<GuruMapel, 'id' | 'createdAt'>[]) => Promise<void>;
  onDeleteGuru: (id: string) => Promise<void>;
}

export const GuruView: React.FC<GuruViewProps> = ({
  guruList,
  onSaveGuru,
  onImportGuru,
  onDeleteGuru,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editingGuru, setEditingGuru] = useState<GuruMapel | null>(null);

  const [namaGuru, setNamaGuru] = useState('');
  const [nip, setNip] = useState('');
  const [mataPelajaran, setMataPelajaran] = useState('');
  const [kontak, setKontak] = useState('');
  const [deleteCandidate, setDeleteCandidate] = useState<GuruMapel | null>(null);

  const openAddDialog = () => {
    setEditingGuru(null);
    setNamaGuru('');
    setNip('');
    setMataPelajaran('');
    setKontak('');
    setIsFormOpen(true);
  };

  const openEditDialog = (g: GuruMapel) => {
    setEditingGuru(g);
    setNamaGuru(g.namaGuru);
    setNip(g.nip);
    setMataPelajaran(g.mataPelajaran);
    setKontak(g.kontak);
    setIsFormOpen(true);
  };

  const handleFormSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!namaGuru.trim() || !mataPelajaran.trim()) return;
    setIsSaving(true);
    try {
      await onSaveGuru({
        id: editingGuru?.id,
        namaGuru: namaGuru.trim(),
        nip: nip.trim() || '-',
        mataPelajaran: mataPelajaran.trim(),
        kontak: kontak.trim(),
      });
      setIsFormOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const filteredGuru = useMemo(() => {
    return guruList.filter(
      (g) =>
        g.namaGuru.toLowerCase().includes(searchQuery.toLowerCase()) ||
        g.mataPelajaran.toLowerCase().includes(searchQuery.toLowerCase()) ||
        g.nip.includes(searchQuery)
    );
  }, [guruList, searchQuery]);

  return (
    <div className="space-y-5 pb-24">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Cari guru, mata pelajaran, atau NIP..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs sm:text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30 placeholder:text-slate-400"
          />
        </div>

        <button
          type="button"
          onClick={() => setIsImportOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-semibold whitespace-nowrap bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Import Excel</span>
        </button>
      </div>

      {filteredGuru.length === 0 ? (
        <div className="text-center py-12 px-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <GraduationCap className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            {searchQuery ? 'Data Guru Tidak Ditemukan' : 'Belum Ada Data Guru'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
            Tambahkan data guru dan mata pelajaran ke database.
          </p>
          {!searchQuery && (
            <button
              onClick={openAddDialog}
              className="mt-4 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold"
            >
              Tambah Guru & Mapel
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="hidden sm:grid grid-cols-12 gap-3 px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300">
            <div className="col-span-1 text-center">No</div>
            <div className="col-span-5">Nama Lengkap Guru &amp; NIP</div>
            <div className="col-span-3">Mata Pelajaran</div>
            <div className="col-span-2">Kontak</div>
            <div className="col-span-1 text-right">Aksi</div>
          </div>

          <ol className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredGuru.map((guru, index) => (
              <li
                key={guru.id}
                className="px-4 sm:px-5 py-3.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors flex flex-col sm:grid sm:grid-cols-12 gap-2 sm:gap-3 items-start sm:items-center"
              >
                <div className="col-span-1 hidden sm:flex justify-center">
                  <span className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center justify-center tabular-nums">
                    {index + 1}
                  </span>
                </div>

                <div className="col-span-5 flex items-center gap-3 min-w-0 w-full">
                  <span className="sm:hidden w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                    {index + 1}
                  </span>
                  <div className="w-9 h-9 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xs shrink-0">
                    {guru.namaGuru.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {guru.namaGuru}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                      NIP: {guru.nip}
                    </div>
                  </div>
                </div>

                <div className="col-span-3 flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 min-w-0 pl-10 sm:pl-0">
                  <BookOpen className="w-3.5 h-3.5 shrink-0 text-blue-500" />
                  <span className="truncate">{guru.mataPelajaran}</span>
                </div>

                <div className="col-span-2 text-xs text-slate-600 dark:text-slate-400 truncate pl-10 sm:pl-0">
                  {guru.kontak ? (
                    <span className="flex items-center gap-1 font-mono">
                      <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">{guru.kontak}</span>
                    </span>
                  ) : (
                    <span className="text-slate-400">-</span>
                  )}
                </div>

                <div className="col-span-1 flex items-center justify-end gap-1 w-full sm:w-auto">
                  <button
                    onClick={() => openEditDialog(guru)}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800"
                    title="Edit Guru"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setDeleteCandidate(guru)}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-800"
                    title="Hapus Guru"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}

      <M3Fab onClick={openAddDialog} label="Tambah Guru" />

      <M3Dialog
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={editingGuru ? 'Edit Data Guru & Mapel' : 'Tambah Guru & Mapel'}
        subtitle="Disimpan ke database PostgreSQL"
        confirmLabel={isSaving ? 'Menyimpan...' : editingGuru ? 'Simpan Perubahan' : 'Tambah Guru'}
        onConfirm={handleFormSubmit}
        isConfirmDisabled={!namaGuru.trim() || !mataPelajaran.trim() || isSaving}
      >
        <form onSubmit={handleFormSubmit} className="space-y-3.5 pt-1">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nama Lengkap Guru <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={namaGuru}
              onChange={(e) => setNamaGuru(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">NIP</label>
            <input
              type="text"
              value={nip}
              onChange={(e) => setNip(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-mono text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Mata Pelajaran <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={mataPelajaran}
              onChange={(e) => setMataPelajaran(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Kontak</label>
            <input
              type="text"
              value={kontak}
              onChange={(e) => setKontak(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-mono text-slate-900 dark:text-white"
            />
          </div>
        </form>
      </M3Dialog>

      <ExcelImportDialog
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        entityType="guru"
        title="Import Data Guru & Mapel dari Excel"
        subtitle="Tambahkan banyak guru dan mata pelajaran sekaligus ke database"
        supportedColumns={['Nama Guru', 'NIP', 'Mata Pelajaran', 'Kontak']}
        onDownloadTemplate={downloadGuruTemplate}
        parseSheet={useCallback(
          (wb, sheet) => parseGuruFromWorkbook(wb, sheet, guruList),
          [guruList]
        )}
        renderPreviewLabel={(row) => ({
          primary: row.data?.namaGuru || row.raw['Nama Guru'] || row.raw['Nama'] || '(Kosong)',
          secondary: row.data
            ? `${row.data.mataPelajaran} · NIP: ${row.data.nip}`
            : Object.values(row.raw).filter(Boolean).slice(0, 3).join(' · ') || '-',
        })}
        onConfirmImport={onImportGuru}
      />

      {deleteCandidate && (
        <M3ConfirmDeleteDialog
          isOpen={true}
          onClose={() => setDeleteCandidate(null)}
          onConfirm={async () => {
            await onDeleteGuru(deleteCandidate.id);
            setDeleteCandidate(null);
          }}
          title="Hapus Data Guru?"
          message="Data guru & mata pelajaran berikut akan dihapus dari database."
          itemName={`${deleteCandidate.namaGuru} - ${deleteCandidate.mataPelajaran}`}
        />
      )}
    </div>
  );
};
