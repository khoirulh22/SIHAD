const STORAGE_KEY_ADMIN_CREDS = 'sihad_admin_credentials_v1';
const STORAGE_KEY_ADMIN_SESSION = 'sihad_admin_session_active';

export interface StoredAdminCredentials {
  username: string;
  passwordHash: string;
  isDefaultPassword: boolean;
  updatedAt: number;
}

const DEFAULT_USERNAME = 'admin';
const DEFAULT_PASSWORD_LABEL = 'admin123';
const HASH_SALT = 'sihad-rfid-kiosk-salt-v1';

async function hashPassword(password: string): Promise<string> {
  const input = `${HASH_SALT}:${password}`;
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const data = new TextEncoder().encode(input);
      const digest = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // fallback below
  }

  // Fallback non-empty hash when SubtleCrypto is unavailable
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function getAdminCredentials(): Promise<StoredAdminCredentials> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ADMIN_CREDS);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredAdminCredentials>;
      if (parsed.username && parsed.passwordHash) {
        return {
          username: parsed.username,
          passwordHash: parsed.passwordHash,
          isDefaultPassword: Boolean(parsed.isDefaultPassword),
          updatedAt: parsed.updatedAt || Date.now(),
        };
      }
    }
  } catch {
    // ignore storage errors
  }

  const defaultHash = await hashPassword(DEFAULT_PASSWORD_LABEL);
  const initial: StoredAdminCredentials = {
    username: DEFAULT_USERNAME,
    passwordHash: defaultHash,
    isDefaultPassword: true,
    updatedAt: Date.now(),
  };

  try {
    localStorage.setItem(STORAGE_KEY_ADMIN_CREDS, JSON.stringify(initial));
  } catch {
    // ignore storage errors
  }

  return initial;
}

export async function getAdminUsername(): Promise<string> {
  const creds = await getAdminCredentials();
  return creds.username;
}

export async function isUsingDefaultAdminPassword(): Promise<boolean> {
  const creds = await getAdminCredentials();
  return creds.isDefaultPassword;
}

export function getDefaultAdminHint(): { username: string; password: string } {
  return { username: DEFAULT_USERNAME, password: DEFAULT_PASSWORD_LABEL };
}

export async function verifyAdminLogin(username: string, password: string): Promise<boolean> {
  const creds = await getAdminCredentials();
  const normalizedInputUser = username.trim().toLowerCase();
  const normalizedStoredUser = creds.username.trim().toLowerCase();
  if (!normalizedInputUser || normalizedInputUser !== normalizedStoredUser) {
    return false;
  }
  const inputHash = await hashPassword(password);
  return inputHash === creds.passwordHash;
}

export async function updateAdminCredentials(
  currentPassword: string,
  newUsername: string,
  newPassword: string
): Promise<void> {
  const creds = await getAdminCredentials();
  const currentHash = await hashPassword(currentPassword);
  if (currentHash !== creds.passwordHash) {
    throw new Error('Kata sandi saat ini tidak sesuai.');
  }

  const trimmedUsername = newUsername.trim();
  if (trimmedUsername.length < 3) {
    throw new Error('Username minimal 3 karakter.');
  }

  if (newPassword.length > 0 && newPassword.length < 6) {
    throw new Error('Kata sandi baru minimal 6 karakter.');
  }

  const nextHash = newPassword.length > 0 ? await hashPassword(newPassword) : creds.passwordHash;
  const nextIsDefault = newPassword.length > 0 ? newPassword === DEFAULT_PASSWORD_LABEL : creds.isDefaultPassword;

  const updated: StoredAdminCredentials = {
    username: trimmedUsername,
    passwordHash: nextHash,
    isDefaultPassword: nextIsDefault,
    updatedAt: Date.now(),
  };

  localStorage.setItem(STORAGE_KEY_ADMIN_CREDS, JSON.stringify(updated));
}

export function isAdminSessionActive(): boolean {
  try {
    return sessionStorage.getItem(STORAGE_KEY_ADMIN_SESSION) === 'true';
  } catch {
    return false;
  }
}

export function setAdminSessionActive(active: boolean): void {
  try {
    if (active) {
      sessionStorage.setItem(STORAGE_KEY_ADMIN_SESSION, 'true');
    } else {
      sessionStorage.removeItem(STORAGE_KEY_ADMIN_SESSION);
    }
  } catch {
    // ignore storage errors
  }
}
