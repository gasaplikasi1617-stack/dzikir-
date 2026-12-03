import {
  Component,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { setCachedExcludeOwnerVisits } from '../utils/visitorAnalytics';

export type StorageMode = 'redis' | 'disk' | 'vercel-tmp';

interface OwnerAuthContextValue {
  token: string | null;
  isAuthReady: boolean;
  isOwner: boolean;
  configured: boolean;
  usingEnvPasscode: boolean;
  storageMode: StorageMode;
  authLoading: boolean;
  authError: string | null;
  setupOwnerPassword: (password: string) => Promise<boolean>;
  loginWithPassword: (password: string) => Promise<boolean>;
  changeOwnerPassword: (currentPassword: string, newPassword: string) => Promise<boolean>;
  logoutOwner: () => void;
  refreshStatus: () => Promise<void>;
}

const OwnerAuthContext = createContext<OwnerAuthContextValue | null>(null);

export function OwnerAuthProvider({ children }: { children: ReactNode }) {
  // Session token is intentionally held in JS memory only (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [tokenExpiresAt, setTokenExpiresAt] = useState<number>(0);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [usingEnvPasscode, setUsingEnvPasscode] = useState(false);
  const [storageMode, setStorageMode] = useState<StorageMode>('disk');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/owner-analytics?action=status', {
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('status failed');
      const data = (await res.json()) as {
        configured?: boolean;
        usingEnvPasscode?: boolean;
        storageMode?: StorageMode;
      };
      setConfigured(Boolean(data.configured));
      setUsingEnvPasscode(Boolean(data.usingEnvPasscode));
      if (data.storageMode) setStorageMode(data.storageMode);
    } catch {
      // Keep defaults if offline
    } finally {
      setIsAuthReady(true);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    if (!token || !tokenExpiresAt) return;
    const msLeft = tokenExpiresAt - Date.now();
    if (msLeft <= 0) {
      setToken(null);
      setTokenExpiresAt(0);
      return;
    }
    const timer = window.setTimeout(() => {
      setToken(null);
      setTokenExpiresAt(0);
    }, msLeft);
    return () => window.clearTimeout(timer);
  }, [token, tokenExpiresAt]);

  const setupOwnerPassword = async (password: string): Promise<boolean> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/owner-analytics?action=setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as {
        token?: string;
        expiresAt?: number;
        excludeOwnerVisits?: boolean;
        storageMode?: StorageMode;
        error?: string;
      };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Gagal menyimpan password Owner.');
        await refreshStatus();
        return false;
      }
      setToken(data.token);
      setTokenExpiresAt(data.expiresAt ?? Date.now() + 12 * 3600_000);
      setConfigured(true);
      setUsingEnvPasscode(false);
      if (data.storageMode) setStorageMode(data.storageMode);
      if (typeof data.excludeOwnerVisits === 'boolean') {
        setCachedExcludeOwnerVisits(data.excludeOwnerVisits);
      }
      return true;
    } catch {
      setAuthError('Tidak dapat terhubung ke server.');
      return false;
    } finally {
      setAuthLoading(false);
    }
  };

  const loginWithPassword = async (password: string): Promise<boolean> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/owner-analytics?action=login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as {
        token?: string;
        expiresAt?: number;
        excludeOwnerVisits?: boolean;
        usingEnvPasscode?: boolean;
        storageMode?: StorageMode;
        error?: string;
      };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Password Owner salah.');
        return false;
      }
      setToken(data.token);
      setTokenExpiresAt(data.expiresAt ?? Date.now() + 12 * 3600_000);
      if (typeof data.usingEnvPasscode === 'boolean') {
        setUsingEnvPasscode(data.usingEnvPasscode);
      }
      if (data.storageMode) setStorageMode(data.storageMode);
      if (typeof data.excludeOwnerVisits === 'boolean') {
        setCachedExcludeOwnerVisits(data.excludeOwnerVisits);
      }
      return true;
    } catch {
      setAuthError('Gagal menghubungi server. Periksa koneksi internet Anda.');
      return false;
    } finally {
      setAuthLoading(false);
    }
  };

  const changeOwnerPassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<boolean> => {
    if (!token) return false;
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/owner-analytics?action=change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as {
        token?: string;
        expiresAt?: number;
        error?: string;
      };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Gagal mengganti password.');
        return false;
      }
      setToken(data.token);
      setTokenExpiresAt(data.expiresAt ?? Date.now() + 12 * 3600_000);
      return true;
    } catch {
      setAuthError('Gagal terhubung ke server.');
      return false;
    } finally {
      setAuthLoading(false);
    }
  };

  const logoutOwner = () => {
    setToken(null);
    setTokenExpiresAt(0);
    setAuthError(null);
  };

  return (
    <OwnerAuthContext.Provider
      value={{
        token,
        isAuthReady,
        isOwner: Boolean(token),
        configured,
        usingEnvPasscode,
        storageMode,
        authLoading,
        authError,
        setupOwnerPassword,
        loginWithPassword,
        changeOwnerPassword,
        logoutOwner,
        refreshStatus,
      }}
    >
      {children}
    </OwnerAuthContext.Provider>
  );
}

export function useOwnerAuth(): OwnerAuthContextValue {
  const ctx = useContext(OwnerAuthContext);
  if (!ctx) {
    throw new Error('useOwnerAuth must be used inside OwnerAuthProvider');
  }
  return ctx;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class AnalyticsErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="m-4 rounded-2xl border border-red-200 bg-white p-5 text-center shadow-sm">
          <p className="text-sm font-extrabold text-red-700">Gagal Memuat Analisa</p>
          <p className="mt-1 text-xs text-gray-600">
            Terjadi kendala saat menampilkan dashboard analisa pengunjung.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="mt-3 min-h-[44px] rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-bold text-white"
          >
            Coba Muat Ulang
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
