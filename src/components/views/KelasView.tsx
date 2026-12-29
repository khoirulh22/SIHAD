import React, { useState, useMemo, useCallback } from 'react';
import { School, Search, Edit2, Trash2, Users, GraduationCap, FileSpreadsheet } from 'lucide-react';
import { GuruMapel, Kelas, Siswa } from '../../types';
import { M3Dialog, M3ConfirmDeleteDialog } from '../common/M3Dialog';
import { M3Fab } from '../common/M3Fab';
import { ExcelImportDialog } from '../common/ExcelImportDialog';
import { downloadKelasTemplate, parseKelasFromWorkbook } from '../../utils/excelImport';

interface KelasViewProps {
  kelasList: Kelas[];
  siswaList: Siswa[];
  guruList?: GuruMapel[];
  onSaveKelas: (kelas: Omit<Kelas, 'id' | 'createdAt'> & { id?: string }) => Promise<void>;
  onImportKelas: (items: Omit<Kelas, 'id' | 'createdAt'>[]) => Promise<void>;
  onDeleteKelas: (id: string) => Promise<void>;
}

export const KelasView: React.FC<KelasViewProps> = ({
  kelasList,
  siswaList,
  guruList = [],
  onSaveKelas,
  onImportKelas,
  onDeleteKelas,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTingkat, setSelectedTingkat] = useState<string>('Semua');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editingKelas, setEditingKelas] = useState<Kelas | null>(null);

  const [nama, setNama] = useState('');
  const [tingkat, setTingkat] = useState<'X' | 'XI' | 'XII' | 'Lainnya'>('X');
  const [waliKelas, setWaliKelas] = useState('');
  const [tahunAjaran, setTahunAjaran] = useState('2025/2026');

  const [deleteCandidate, setDeleteCandidate] = useState<Kelas | null>(null);

  const openAddDialog = () => {
    setEditingKelas(null);
    setNama('');
    setTingkat('X');
    setWaliKelas('');
    setTahunAjaran('2025/2026');
    setIsFormOpen(true);
  };

  const openEditDialog = (k: Kelas) => {
    setEditingKelas(k);
    setNama(k.nama);
    setTingkat(k.tingkat);
    setWaliKelas(k.waliKelas);
    setTahunAjaran(k.tahunAjaran);
    setIsFormOpen(true);
  };

  const handleFormSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!nama.trim()) return;
    setIsSaving(true);
    try {
      await onSaveKelas({
        id: editingKelas?.id,
        nama: nama.trim(),
        tingkat,
        jurusan: editingKelas?.jurusan || 'Umum',
        waliKelas: waliKelas.trim() || '-',
        tahunAjaran: tahunAjaran.trim() || '2025/2026',
      });
      setIsFormOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const filteredKelas = useMemo(() => {
    return kelasList.filter((k) => {
      const matchSearch =
        k.nama.toLowerCase().includes(searchQuery.toLowerCase()) ||
        k.waliKelas.toLowerCase().includes(searchQuery.toLowerCase());
      const matchTingkat = selectedTingkat === 'Semua' || k.tingkat === selectedTingkat;
      return matchSearch && matchTingkat;
    });
  }, [kelasList, searchQuery, selectedTingkat]);

  const studentCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    siswaList.forEach((s) => {
      map[s.kelasId] = (map[s.kelasId] || 0) + 1;
    });
    return map;
  }, [siswaList]);

  return (
    <div className="space-y-5 pb-24">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Cari kelas, wali kelas..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs sm:text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30 placeholder:text-slate-400"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {['Semua', 'X', 'XI', 'XII'].map((t) => (
            <button
              key={t}
              onClick={() => setSelectedTingkat(t)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap ${
                selectedTingkat === t
                  ? 'bg-blue-600 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
              }`}
            >
              {t === 'Semua' ? 'Semua' : `Kelas ${t}`}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setIsImportOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Import Excel</span>
          </button>
        </div>
      </div>

      {filteredKelas.length === 0 ? (
        <div className="text-center py-12 px-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <School className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            {searchQuery ? 'Kelas Tidak Ditemukan' : 'Belum Ada Data Kelas'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
            Tambahkan data kelas ke database untuk mengelompokkan siswa dan kartu RFID.
          </p>
          {!searchQuery && (
            <button
              onClick={openAddDialog}
              className="mt-4 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold"
            >
              Tambah Kelas Pertama
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="hidden sm:grid grid-cols-12 gap-3 px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300">
            <div className="col-span-1 text-center">No</div>
            <div className="col-span-4">Nama Kelas</div>
            <div className="col-span-2">Tingkat</div>
            <div className="col-span-2">Wali Kelas</div>
            <div className="col-span-2">Jumlah Siswa</div>
            <div className="col-span-1 text-right">Aksi</div>
          </div>

          <ol className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredKelas.map((k, index) => {
              const count = studentCountMap[k.id] || 0;
              return (
                <li
                  key={k.id}
                  className="px-4 sm:px-5 py-3.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors flex flex-col sm:grid sm:grid-cols-12 gap-2 sm:gap-3 items-start sm:items-center"
                >
                  <div className="col-span-1 hidden sm:flex justify-center">
                    <span className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center justify-center tabular-nums">
                      {index + 1}
                    </span>
                  </div>

                  <div className="col-span-4 flex items-center gap-3 min-w-0 w-full">
                    <span className="sm:hidden w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {k.nama}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        TA {k.tahunAjaran}
                      </div>
                    </div>
                  </div>

                  <div className="col-span-2 text-xs pl-10 sm:pl-0">
                    <span className="font-semibold text-blue-600 dark:text-blue-400">
                      Kelas {k.tingkat}
                    </span>
                  </div>

                  <div className="col-span-2 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5 min-w-0 pl-10 sm:pl-0">
                    <GraduationCap className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{k.waliKelas}</span>
                  </div>

                  <div className="col-span-2 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 pl-10 sm:pl-0">
                    <Users className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>{count} Siswa</span>
                  </div>

                  <div className="col-span-1 flex items-center justify-end gap-1 w-full sm:w-auto">
                    <button
                      onClick={() => openEditDialog(k)}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800"
                      title="Edit Kelas"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteCandidate(k)}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-800"
                      title="Hapus Kelas"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <M3Fab onClick={openAddDialog} label="Tambah Kelas" />

      <M3Dialog
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={editingKelas ? 'Edit Data Kelas' : 'Tambah Kelas Baru'}
        subtitle="Disimpan ke database PostgreSQL"
        confirmLabel={isSaving ? 'Menyimpan...' : editingKelas ? 'Simpan Perubahan' : 'Tambah Kelas'}
        onConfirm={handleFormSubmit}
        isConfirmDisabled={!nama.trim() || isSaving}
      >
        <form onSubmit={handleFormSubmit} className="space-y-3.5 pt-1">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nama Kelas <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: X PPLG 1, XII TKJ 2"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Tingkat</label>
              <select
                value={tingkat}
                onChange={(e) => setTingkat(e.target.value as Kelas['tingkat'])}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
              >
                <option value="X">Kelas X</option>
                <option value="XI">Kelas XI</option>
                <option value="XII">Kelas XII</option>
                <option value="Lainnya">Lainnya</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Tahun Ajaran</label>
              <input
                type="text"
                value={tahunAjaran}
                onChange={(e) => setTahunAjaran(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Wali Kelas</label>
            <input
              type="text"
              list="wali-kelas-guru-list"
              placeholder="Ketik atau pilih nama guru wali kelas"
              value={waliKelas}
              onChange={(e) => setWaliKelas(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
            />
            {guruList.length > 0 && (
              <datalist id="wali-kelas-guru-list">
                {guruList.map((g) => (
                  <option key={g.id} value={g.namaGuru}>
                    {g.nip && g.nip !== '-' ? `NIP: ${g.nip}` : g.mataPelajaran}
                  </option>
                ))}
              </datalist>
            )}
          </div>
        </form>
      </M3Dialog>

      <ExcelImportDialog
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        entityType="kelas"
        title="Import Data Kelas dari Excel"
        subtitle="Tambahkan banyak kelas sekaligus ke database"
        supportedColumns={['Nama Kelas', 'Tingkat', 'Wali Kelas', 'Tahun Ajaran']}
        onDownloadTemplate={downloadKelasTemplate}
        parseSheet={useCallback(
          (wb, sheet) => parseKelasFromWorkbook(wb, sheet, kelasList),
          [kelasList]
        )}
        renderPreviewLabel={(row) => ({
          primary: row.data?.nama || row.raw['Nama Kelas'] || row.raw['Kelas'] || '(Kosong)',
          secondary: row.data
            ? `Tingkat ${row.data.tingkat} · Wali: ${row.data.waliKelas}`
            : Object.values(row.raw).filter(Boolean).slice(0, 3).join(' · ') || '-',
        })}
        onConfirmImport={onImportKelas}
      />

      {deleteCandidate && (
        <M3ConfirmDeleteDialog
          isOpen={true}
          onClose={() => setDeleteCandidate(null)}
          onConfirm={async () => {
            await onDeleteKelas(deleteCandidate.id);
            setDeleteCandidate(null);
          }}
          title="Hapus Kelas?"
          message="Menghapus kelas ini juga akan menghapus seluruh siswa di dalamnya dari database."
          itemName={deleteCandidate.nama}
        />
      )}
    </div>
  );
};
