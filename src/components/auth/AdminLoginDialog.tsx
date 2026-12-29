import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, User, AlertCircle } from 'lucide-react';
import { M3Dialog } from '../common/M3Dialog';
import {
  getDefaultAdminHint,
  isUsingDefaultAdminPassword,
  verifyAdminLogin,
} from '../../services/localAuth';

interface AdminLoginDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (username: string) => void;
}

export const AdminLoginDialog: React.FC<AdminLoginDialogProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDefaultHint, setShowDefaultHint] = useState(false);

  const defaultHint = getDefaultAdminHint();

  useEffect(() => {
    if (isOpen) {
      setUsername('');
      setPassword('');
      setShowPassword(false);
      setErrorMsg(null);
      isUsingDefaultAdminPassword().then(setShowDefaultHint).catch(() => setShowDefaultHint(false));
    }
  }, [isOpen]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!username.trim() || !password) {
      setErrorMsg('Masukkan username dan kata sandi admin.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const ok = await verifyAdminLogin(username, password);
      if (!ok) {
        setErrorMsg('Username atau kata sandi tidak sesuai.');
        return;
      }
      onSuccess(username.trim());
    } catch {
      setErrorMsg('Gagal memverifikasi login admin. Silakan coba lagi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <M3Dialog
      isOpen={isOpen}
      onClose={onClose}
      title="Login Admin SIHAD"
      subtitle="Masuk dengan username & kata sandi (tanpa email)"
      confirmLabel={isSubmitting ? 'Memeriksa...' : 'Masuk Admin'}
      cancelLabel="Batal"
      onConfirm={() => handleSubmit()}
      isConfirmDisabled={isSubmitting}
      maxWidth="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Username Admin
          </label>
          <div className="relative">
            <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Contoh: admin"
              className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Kata Sandi / PIN
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan kata sandi"
              className="w-full pl-10 pr-10 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {showDefaultHint && (
          <div className="p-3 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/50 text-[11px] text-blue-800 dark:text-blue-200 leading-relaxed">
            Login awal default: username <strong className="font-mono">{defaultHint.username}</strong> &middot; kata sandi <strong className="font-mono">{defaultHint.password}</strong>. Segera ubah melalui menu <strong>Pengaturan</strong> setelah masuk.
          </div>
        )}

        {/* Allow Enter key submit */}
        <button type="submit" className="hidden" aria-hidden="true" />
      </form>
    </M3Dialog>
  );
};
