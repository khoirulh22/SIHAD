import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export interface SnackbarState {
  isOpen: boolean;
  message: string;
  type?: 'success' | 'error' | 'info';
  actionLabel?: string;
  onAction?: () => void;
}

interface M3SnackbarProps {
  state: SnackbarState;
  onClose: () => void;
  autoHideDuration?: number;
}

export const M3Snackbar: React.FC<M3SnackbarProps> = ({
  state,
  onClose,
  autoHideDuration = 3500,
}) => {
  useEffect(() => {
    if (state.isOpen) {
      const timer = setTimeout(() => {
        onClose();
      }, autoHideDuration);
      return () => clearTimeout(timer);
    }
  }, [state.isOpen, onClose, autoHideDuration]);

  if (!state.isOpen) return null;

  const icons = {
    success: <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />,
    error: <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />,
    info: <Info className="w-5 h-5 text-blue-400 shrink-0" />,
  };

  const type = state.type || 'info';

  return (
    <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 w-full max-w-md px-4 pointer-events-none transition-all">
      <div className="pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-900 text-white shadow-xl border border-slate-800 text-sm animate-in slide-in-from-bottom-2 duration-150">
        <div className="flex items-center gap-2.5 min-w-0">
          {icons[type]}
          <span className="text-xs sm:text-sm font-medium text-slate-100 truncate">
            {state.message}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {state.actionLabel && state.onAction && (
            <button
              onClick={() => {
                state.onAction?.();
                onClose();
              }}
              className="text-xs font-bold text-blue-300 hover:text-blue-200 px-2 py-1 rounded"
            >
              {state.actionLabel}
            </button>
          )}
          <button
            onClick={onClose}
            className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
