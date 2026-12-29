import React from 'react';
import { Plus } from 'lucide-react';

interface M3FabProps {
  onClick: () => void;
  label?: string;
  icon?: React.ComponentType<{ className?: string }>;
  className?: string;
}

export const M3Fab: React.FC<M3FabProps> = ({
  onClick,
  label,
  icon: Icon = Plus,
  className = '',
}) => {
  return (
    <button
      onClick={onClick}
      className={`fixed bottom-20 md:bottom-8 right-5 sm:right-8 z-30 flex items-center gap-2.5 px-4 h-14 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl shadow-lg shadow-blue-600/30 active:scale-95 transition-all focus:outline-none ${className}`}
      aria-label={label || 'Tambah Data'}
    >
      <Icon className="w-6 h-6 stroke-[2.5]" />
      {label && <span className="text-sm font-semibold pr-1 tracking-tight">{label}</span>}
    </button>
  );
};
