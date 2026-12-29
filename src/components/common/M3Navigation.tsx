import React from 'react';
import {
  LayoutDashboard,
  School,
  Users,
  GraduationCap,
  CreditCard,
  BarChart3,
  Database,
  Settings,
  ClipboardCheck,
} from 'lucide-react';
import { ActiveTab, GasDatabaseInfo } from '../../types';

interface NavItem {
  id: ActiveTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'beranda', label: 'Beranda', icon: LayoutDashboard },
  { id: 'absensi', label: 'Tap RFID', icon: CreditCard },
  { id: 'wali_kelas', label: 'Wali Kelas', icon: ClipboardCheck },
  { id: 'rekap', label: 'Rekap', icon: BarChart3 },
  { id: 'siswa', label: 'Siswa', icon: Users },
  { id: 'kelas', label: 'Kelas', icon: School },
  { id: 'guru', label: 'Guru/Mapel', icon: GraduationCap },
  { id: 'backup', label: 'Backup', icon: Database },
  { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
];

interface NavigationProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  gasInfo?: GasDatabaseInfo | null;
  logoUrl?: string;
}

/**
 * Android Material 3 NavigationBar (Mobile Bottom Bar)
 */
export const M3BottomNavigationBar: React.FC<NavigationProps> = ({ activeTab, onTabChange }) => {
  const mobileItems = NAV_ITEMS.slice(0, 5);

  return (
    <nav
      aria-label="Navigasi Utama"
      className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 transition-colors"
    >
      <div className="grid grid-cols-5 items-center h-16 max-w-lg mx-auto px-1">
        {mobileItems.map((item) => {
          const isActive = activeTab === item.id;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className="flex flex-col items-center justify-center h-full min-h-[48px] py-1 select-none group relative focus:outline-none"
            >
              <div
                className={`flex items-center justify-center w-14 h-8 rounded-full transition-all duration-200 ${
                  isActive
                    ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-400 group-hover:bg-slate-100 dark:group-hover:bg-slate-800/50'
                }`}
              >
                <Icon className={`w-5 h-5 transition-transform ${isActive ? 'scale-105 stroke-[2.5]' : 'stroke-2'}`} />
              </div>
              <span
                className={`text-[11px] font-medium tracking-tight mt-0.5 truncate max-w-[68px] whitespace-nowrap ${
                  isActive
                    ? 'text-blue-700 dark:text-blue-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

/**
 * Android Material 3 NavigationRail (Tablet / Desktop Side Rail)
 */
export const M3NavigationRail: React.FC<NavigationProps> = ({
  activeTab,
  onTabChange,
  gasInfo,
  logoUrl,
}) => {
  return (
    <aside
      aria-label="Sidebar Navigasi"
      className="hidden md:flex flex-col w-64 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shrink-0 h-screen sticky top-0 overflow-y-auto"
    >
      {/* Brand Header */}
      <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
        {logoUrl ? (
          <img
            src={logoUrl}
            alt="Logo Sekolah"
            onError={(e) => {
              const img = e.currentTarget;
              if (!img.dataset.fallbackApplied) {
                img.dataset.fallbackApplied = '1';
                img.src = '/favicon.ico';
              }
            }}
            className="w-10 h-10 rounded-xl object-contain bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1 shadow-xs shrink-0"
          />
        ) : (
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-700 to-indigo-600 flex items-center justify-center text-white shadow-sm shrink-0">
            <CreditCard className="w-5 h-5 stroke-[2.2]" />
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight leading-tight">
            SIHAD (Sistem Informasi Kehadiran)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {gasInfo ? 'Database PostgreSQL Aktif' : 'Penyimpanan Lokal'}
          </p>
        </div>
      </div>

      {/* Nav List */}
      <div className="flex-1 py-4 px-3 space-y-1">
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`flex items-center gap-3.5 w-full px-4 py-2.5 rounded-full text-sm font-medium transition-all whitespace-nowrap ${
                isActive
                  ? 'bg-blue-100 text-blue-900 dark:bg-blue-900/50 dark:text-blue-200 font-semibold'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
              }`}
            >
              <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-blue-700 dark:text-blue-300 stroke-[2.4]' : 'text-slate-500'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Connected Database Footer */}
      {gasInfo && (
        <div className="p-4 mx-3 mb-4 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50 text-xs">
          <div className="font-semibold text-emerald-900 dark:text-emerald-200 truncate">
            {gasInfo.label}
          </div>
          <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 mt-0.5 truncate">
            Sinkronisasi PostgreSQL Aktif
          </div>
        </div>
      )}
    </aside>
  );
};
