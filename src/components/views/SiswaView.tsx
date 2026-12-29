import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Users,
  Search,
  Edit2,
  Trash2,
  Phone,
  CreditCard,
  Nfc,
  AlertCircle,
  FileSpreadsheet,
} from 'lucide-react';
import { Siswa, Kelas, Gender } from '../../types';
import { normalizeUid } from '../../services/gasDb';
import { M3Dialog, M3ConfirmDeleteDialog } from '../common/M3Dialog';
import { M3Fab } from '../common/M3Fab';
import { ExcelImportDialog } from '../common/ExcelImportDialog';
import { downloadSiswaTemplate, parseSiswaFromWorkbook } from '../../utils/excelImport';

interface SiswaViewProps {
  siswaList: Siswa[];
  kelasList: Kelas[];
  prefillRfidUid?: string | null;
  onClearPrefillUid?: () => void;
  onSaveSiswa: (siswa: Omit<Siswa, 'id' | 'createdAt'> & { id?: string }) => Promise<void>;
  onImportSiswa: (items: Omit<Siswa, 'id' | 'createdAt'>[]) => Promise<void>;
  onDeleteSiswa: (id: string) => Promise<void>;
  onShowSnackbar: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const SiswaView: React.FC<SiswaViewProps> = ({
  siswaList,
  kelasList,
  prefillRfidUid,
  onClearPrefillUid,
  onSaveSiswa,
  onImportSiswa,
  onDeleteSiswa,
  onShowSnackbar,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKelasId, setSelectedKelasId] = useState<string>('all');
  const [cardFilter, setCardFilter] = useState<'all' | 'linked' | 'unlinked'>('all');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [editingSiswa, setEditingSiswa] = useState<Siswa | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [rfidUid, setRfidUid] = useState('');
  const [nisn, setNisn] = useState('');
  const [nis, setNis] = useState('');
  const [namaLengkap, setNamaLengkap] = useState('');
  const [jenisKelamin, setJenisKelamin] = useState<Gender>('L');
  const [kelasId, setKelasId] = useState<string>(kelasList[0]?.id || '');
  const [nomorTelepon, setNomorTelepon] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const rfidInputRef = useRef<HTMLInputElement>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<Siswa | null>(null);

  // Auto-open Add Siswa dialog when triggered from an unknown RFID card tap
  useEffect(() => {
    if (prefillRfidUid) {
      setEditingSiswa(null);
      setRfidUid(normalizeUid(prefillRfidUid));
      setNisn('');
      setNis('');
      setNamaLengkap('');
      setJenisKelamin('L');
      setKelasId(kelasList[0]?.id || '');
      setNomorTelepon('');
      setFormError(null);
      setIsFormOpen(true);
      onClearPrefillUid?.();
    }
  }, [prefillRfidUid, kelasList, onClearPrefillUid]);

  const openAddDialog = () => {
    setEditingSiswa(null);
    setRfidUid('');
    setNisn('');
    setNis('');
    setNamaLengkap('');
    setJenisKelamin('L');
    setKelasId(selectedKelasId !== 'all' ? selectedKelasId : kelasList[0]?.id || '');
    setNomorTelepon('');
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditDialog = (s: Siswa) => {
    setEditingSiswa(s);
    setRfidUid(s.rfidUid || '');
    setNisn(s.nisn);
    setNis(s.nis);
    setNamaLengkap(s.namaLengkap);
    setJenisKelamin(s.jenisKelamin);
    setKelasId(s.kelasId);
    setNomorTelepon(s.nomorTelepon || '');
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleScanWebNfcForForm = async () => {
    if (!('NDEFReader' in window)) {
      rfidInputRef.current?.focus();
      onShowSnackbar('Klik kolom UID lalu tempelkan kartu ke RFID reader USB.', 'info');
      return;
    }
    try {
      const NDEFReaderCtor = (
        window as unknown as {
          NDEFReader: new () => {
            scan: () => Promise<void>;
            onreading: ((ev: { serialNumber?: string }) => void) | null;
          };
        }
      ).NDEFReader;
      const ndef = new NDEFReaderCtor();
      await ndef.scan();
      onShowSnackbar('Tempelkan kartu NFC/RFID ke ponsel untuk membaca UID.', 'info');
      ndef.onreading = (ev) => {
        if (ev.serialNumber) {
          setRfidUid(normalizeUid(ev.serialNumber));
          onShowSnackbar(`UID terbaca: ${normalizeUid(ev.serialNumber)}`, 'success');
        }
      };
    } catch {
      onShowSnackbar('Tidak dapat mengaktifkan NFC. Gunakan RFID reader USB atau ketik manual.', 'error');
    }
  };

  const handleFormSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFormError(null);

    if (!namaLengkap.trim() || !kelasId) {
      setFormError('Nama lengkap siswa dan kelas wajib diisi.');
      return;
    }

    const cleanUid = normalizeUid(rfidUid);
    if (cleanUid) {
      const duplicate = siswaList.find(
        (s) => normalizeUid(s.rfidUid) === cleanUid && s.id !== editingSiswa?.id
      );
      if (duplicate) {
        setFormError(`UID kartu ${cleanUid} sudah terdaftar atas nama ${duplicate.namaLengkap}.`);
        return;
      }
    }

    setIsSaving(true);
    try {
      await onSaveSiswa({
        id: editingSiswa?.id,
        rfidUid: cleanUid,
        nisn: nisn.trim(),
        nis: nis.trim(),
        namaLengkap: namaLengkap.trim(),
        jenisKelamin,
        kelasId,
        nomorTelepon: nomorTelepon.trim(),
        statusAktif: true,
      });
      setIsFormOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data siswa ke database.');
    } finally {
      setIsSaving(false);
    }
  };

  const filteredSiswa = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return siswaList.filter((s) => {
      const matchSearch =
        !q ||
        s.namaLengkap.toLowerCase().includes(q) ||
        s.nisn.includes(q) ||
        s.nis.includes(q) ||
        s.rfidUid.toLowerCase().includes(q);
      const matchKelas = selectedKelasId === 'all' || s.kelasId === selectedKelasId;
      const matchCard =
        cardFilter === 'all' ||
        (cardFilter === 'linked' && Boolean(s.rfidUid)) ||
        (cardFilter === 'unlinked' && !s.rfidUid);
      return matchSearch && matchKelas && matchCard;
    });
  }, [siswaList, searchQuery, selectedKelasId, cardFilter]);

  return (
    <div className="space-y-5 pb-24">
      {/* Top Controls */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Cari nama siswa, NISN, NIS, atau UID kartu RFID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs sm:text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30 placeholder:text-slate-400"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={selectedKelasId}
            onChange={(e) => setSelectedKelasId(e.target.value)}
            className="px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs sm:text-sm text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          >
            <option value="all">Semua Kelas ({siswaList.length})</option>
            {kelasList.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nama}
              </option>
            ))}
          </select>

          <select
            value={cardFilter}
            onChange={(e) => setCardFilter(e.target.value as typeof cardFilter)}
            className="px-3 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs sm:text-sm text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          >
            <option value="all">Semua Kartu</option>
            <option value="linked">Sudah Ada Kartu RFID</option>
            <option value="unlinked">Belum Ada Kartu</option>
          </select>

          <button
            type="button"
            disabled={kelasList.length === 0}
            onClick={() => setIsImportOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl text-xs font-semibold whitespace-nowrap bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Import Excel</span>
          </button>
        </div>
      </div>

      {kelasList.length === 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Buat data kelas terlebih dahulu di menu <strong>Kelas</strong> sebelum menambahkan siswa.</span>
        </div>
      )}

      {/* Student List View */}
      {filteredSiswa.length === 0 ? (
        <div className="text-center py-12 px-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <Users className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            {searchQuery ? 'Data Siswa Tidak Ditemukan' : 'Belum Ada Data Siswa'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
            {searchQuery
              ? 'Pastikan UID kartu, NISN, atau ejaan nama sudah sesuai.'
              : 'Tambahkan data siswa dan hubungkan UID kartu RFID mereka untuk mulai presensi harian.'}
          </p>
          {!searchQuery && kelasList.length > 0 && (
            <button
              onClick={openAddDialog}
              className="mt-4 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold"
            >
              Tambah Siswa & Kartu RFID
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="hidden sm:grid grid-cols-12 gap-3 px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300">
            <div className="col-span-4">Nama Lengkap & NISN</div>
            <div className="col-span-3">UID Kartu RFID</div>
            <div className="col-span-2">Kelas</div>
            <div className="col-span-2">Kontak</div>
            <div className="col-span-1 text-right">Aksi</div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredSiswa.map((siswa) => {
              const targetKelas = kelasList.find((k) => k.id === siswa.kelasId);

              return (
                <div
                  key={siswa.id}
                  className="px-4 sm:px-5 py-3.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors flex flex-col sm:grid sm:grid-cols-12 gap-2 sm:gap-3 items-start sm:items-center"
                >
                  <div className="col-span-4 flex items-center gap-3 min-w-0 w-full">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                        siswa.jenisKelamin === 'L'
                          ? 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                          : 'bg-pink-100 text-pink-700 dark:bg-pink-950 dark:text-pink-300'
                      }`}
                    >
                      {siswa.namaLengkap.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {siswa.namaLengkap}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {siswa.jenisKelamin} · NISN {siswa.nisn || '-'} · NIS {siswa.nis || '-'}
                      </div>
                    </div>
                  </div>

                  <div className="col-span-3 text-xs font-mono">
                    {siswa.rfidUid ? (
                      <span className="inline-flex items-center gap-1.5 text-blue-700 dark:text-blue-300 font-semibold">
                        <CreditCard className="w-3.5 h-3.5 shrink-0" />
                        <span>{siswa.rfidUid}</span>
                      </span>
                    ) : (
                      <span className="font-sans text-slate-400">Belum terdaftar</span>
                    )}
                  </div>

                  <div className="col-span-2 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {targetKelas ? targetKelas.nama : 'Tanpa Kelas'}
                    </span>
                  </div>

                  <div className="col-span-2 text-xs text-slate-600 dark:text-slate-400 truncate">
                    {siswa.nomorTelepon ? (
                      <span className="flex items-center gap-1 font-mono">
                        <Phone className="w-3 h-3 text-slate-400" />
                        {siswa.nomorTelepon}
                      </span>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </div>

                  <div className="col-span-1 flex items-center justify-end gap-1 w-full sm:w-auto">
                    <button
                      onClick={() => openEditDialog(siswa)}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800"
                      title="Edit Siswa"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteCandidate(siswa)}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-slate-800"
                      title="Hapus Siswa"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {kelasList.length > 0 && <M3Fab onClick={openAddDialog} label="Tambah Siswa" />}

      {/* Form Dialog */}
      <M3Dialog
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={editingSiswa ? 'Edit Data Siswa & Kartu RFID' : 'Tambah Siswa & Kartu RFID'}
        subtitle="Data disimpan ke database PostgreSQL"
        confirmLabel={isSaving ? 'Menyimpan...' : editingSiswa ? 'Simpan Perubahan' : 'Simpan Siswa'}
        onConfirm={handleFormSubmit}
        isConfirmDisabled={!namaLengkap.trim() || !kelasId || isSaving}
      >
        <form onSubmit={handleFormSubmit} className="space-y-3.5 pt-1">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          {/* RFID Card UID Binding */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              UID Kartu RFID / NFC
            </label>
            <div className="flex items-center gap-2">
              <input
                ref={rfidInputRef}
                type="text"
                placeholder="Tap kartu ke reader atau ketik UID"
                value={rfidUid}
                onChange={(e) => setRfidUid(e.target.value.toUpperCase())}
                className="flex-1 px-3.5 py-2.5 bg-blue-50/50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-xl text-xs sm:text-sm font-mono uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="button"
                onClick={handleScanWebNfcForForm}
                className="px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap"
              >
                <Nfc className="w-4 h-4" />
                <span>Scan</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Setiap siswa memiliki UID kartu unik untuk mencegah bentrok saat tap presensi.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nama Lengkap Siswa <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Muhammad Rizki Pratama"
              value={namaLengkap}
              onChange={(e) => setNamaLengkap(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                NISN
              </label>
              <input
                type="text"
                placeholder="0076543210"
                maxLength={10}
                value={nisn}
                onChange={(e) => setNisn(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                NIS Sekolah
              </label>
              <input
                type="text"
                placeholder="24001"
                value={nis}
                onChange={(e) => setNis(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Kelas <span className="text-red-500">*</span>
              </label>
              <select
                value={kelasId}
                onChange={(e) => setKelasId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {kelasList.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Jenis Kelamin
              </label>
              <select
                value={jenisKelamin}
                onChange={(e) => setJenisKelamin(e.target.value as Gender)}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="L">Laki-laki (L)</option>
                <option value="P">Perempuan (P)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nomor WhatsApp / Telepon Orang Tua
            </label>
            <input
              type="tel"
              placeholder="08123456789"
              value={nomorTelepon}
              onChange={(e) => setNomorTelepon(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </form>
      </M3Dialog>

      <ExcelImportDialog
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        entityType="siswa"
        title="Import Data Siswa & Kartu RFID dari Excel"
        subtitle="Tambahkan banyak siswa sekaligus beserta UID kartu RFID ke tab Siswa"
        supportedColumns={[
          'UID Kartu RFID',
          'NISN',
          'NIS',
          'Nama Lengkap',
          'Jenis Kelamin',
          'Nama Kelas',
          'Nomor Telepon',
        ]}
        onDownloadTemplate={() => downloadSiswaTemplate(kelasList)}
        parseSheet={useCallback(
          (wb, sheet) => parseSiswaFromWorkbook(wb, sheet, siswaList, kelasList),
          [siswaList, kelasList]
        )}
        renderPreviewLabel={(row) => ({
          primary:
            row.data?.namaLengkap ||
            row.raw['Nama Lengkap'] ||
            row.raw['Nama Siswa'] ||
            row.raw['Nama'] ||
            '(Kosong)',
          secondary: row.data
            ? `${row.data.jenisKelamin} · NISN: ${row.data.nisn || '-'} · UID: ${row.data.rfidUid || '-'}`
            : Object.values(row.raw).filter(Boolean).slice(0, 3).join(' · ') || '-',
        })}
        onConfirmImport={onImportSiswa}
      />

      {deleteCandidate && (
        <M3ConfirmDeleteDialog
          isOpen={true}
          onClose={() => setDeleteCandidate(null)}
          onConfirm={async () => {
            try {
              await onDeleteSiswa(deleteCandidate.id);
              onShowSnackbar('Data siswa dihapus dari database.', 'info');
            } catch (err) {
              onShowSnackbar(err instanceof Error ? err.message : 'Gagal menghapus siswa.', 'error');
            } finally {
              setDeleteCandidate(null);
            }
          }}
          title="Hapus Data Siswa?"
          message="Apakah Anda yakin ingin menghapus data siswa berikut dari database?"
          itemName={`${deleteCandidate.namaLengkap}${deleteCandidate.rfidUid ? ` (UID: ${deleteCandidate.rfidUid})` : ''}`}
        />
      )}
    </div>
  );
};
