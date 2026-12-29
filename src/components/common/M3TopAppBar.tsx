import React, { useState } from 'react';
import {
  Menu,
  Sun,
  Moon,
  Laptop,
  Smartphone,
  LogOut,
  ChevronLeft,
  RefreshCw,
  X,
} from 'lucide-react';
import { ActiveTab, AppSettings, GasDatabaseInfo } from '../../types';

interface TopAppBarProps {
  title: string;
  subtitle?: string;
  settings: AppSettings;
  gasInfo?: GasDatabaseInfo | null;
  activeTab: ActiveTab;
  isSyncing?: boolean;
  onSync?: () => void;
  onTabChange: (tab: ActiveTab) => void;
  onThemeToggle: () => void;
  onDeviceToggle: () => void;
  onBackClick?: () => void;
  onLogoutClick: () => void;
}

export const M3TopAppBar: React.FC<TopAppBarProps> = ({
  title,
  subtitle,
  settings,
  gasInfo,
  activeTab,
  isSyncing,
  onSync,
  onTabChange,
  onThemeToggle,
  onDeviceToggle,
  onBackClick,
  onLogoutClick,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 transition-colors">
        <div className="flex items-center justify-between h-14 px-3 sm:px-5 gap-2">
          {/* Left Slot */}
          <div className="flex items-center gap-2 min-w-0">
            {onBackClick ? (
              <button
                onClick={onBackClick}
                className="w-10 h-10 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                aria-label="Kembali"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            ) : (
              <button
                onClick={() => setDrawerOpen(true)}
                className="md:hidden w-10 h-10 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                aria-label="Buka Menu"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}

            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate -mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          {/* Right Action Icons */}
          <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
            {onSync && (
              <button
                onClick={onSync}
                disabled={isSyncing}
                title="Sinkronkan ulang dari database"
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
                aria-label="Sinkronkan Database"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin text-blue-600 dark:text-blue-400' : ''}`} />
              </button>
            )}

            <button
              onClick={onDeviceToggle}
              title={settings.deviceMode === 'mobile' ? 'Tampilan Responsif / Tablet' : 'Mode Smartphone Mockup'}
              className="hidden sm:flex w-9 h-9 rounded-full items-center justify-center text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Ganti Ukuran Tampilan"
            >
              {settings.deviceMode === 'mobile' ? (
                <Laptop className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              ) : (
                <Smartphone className="w-4 h-4" />
              )}
            </button>

            <button
              onClick={onThemeToggle}
              title="Ganti Tema Gelap/Terang"
              className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Ganti Tema"
            >
              {settings.themeMode === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-500" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>

            <button
              onClick={onLogoutClick}
              title="Keluar Mode Admin"
              className="w-9 h-9 rounded-full flex items-center justify-center text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
              aria-label="Keluar Admin"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => setDrawerOpen(false)}
          />

          <div className="relative w-72 max-w-[85%] bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col z-10">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-blue-50/50 dark:bg-slate-800/40">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={settings.logoUrl || '/favicon.ico'}
                  alt={`Logo ${settings.namaSekolah}`}
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.dataset.fallbackApplied) {
                      img.dataset.fallbackApplied = '1';
                      img.src = '/favicon.ico';
                    }
                  }}
                  className="w-10 h-10 rounded-xl object-contain bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1 shrink-0"
                />
                <div className="min-w-0">
                  <h2 className="font-bold text-sm text-slate-900 dark:text-white leading-tight">SIHAD (Sistem Informasi Kehadiran)</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {gasInfo ? gasInfo.label : settings.namaSekolah}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 py-3 px-2 overflow-y-auto space-y-1">
              {[
                { id: 'beranda', label: 'Beranda / Dashboard' },
                { id: 'absensi', label: 'Terminal Tap Kartu RFID' },
                { id: 'wali_kelas', label: 'Input Wali Kelas (I/S/A/D)' },
                { id: 'rekap', label: 'Rekap Harian & Ekspor' },
                { id: 'siswa', label: 'Data Siswa & Kartu RFID' },
                { id: 'kelas', label: 'Data Kelas' },
                { id: 'guru', label: 'Data Guru & Mapel' },
                { id: 'backup', label: 'Backup & Restore' },
                { id: 'pengaturan', label: 'Pengaturan & Database PostgreSQL' },
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    onTabChange(m.id as ActiveTab);
                    setDrawerOpen(false);
                  }}
                  className={`w-full text-left px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
                    activeTab === m.id
                      ? 'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-300 font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <p className="font-semibold text-slate-700 dark:text-slate-300 truncate">{settings.namaPengguna}</p>
              <p className="text-[11px] truncate">{settings.namaSekolah}</p>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
