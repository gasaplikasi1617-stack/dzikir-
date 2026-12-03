import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Component, createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { auth, googleProvider, isOwnerUser } from '../lib/firebase';

interface OwnerAuthContextValue {
  user: User | null;
  isAuthReady: boolean;
  isOwner: boolean;
  signingIn: boolean;
  authError: string | null;
  loginAsOwner: () => Promise<void>;
  logoutOwner: () => Promise<void>;
}

const OwnerAuthContext = createContext<OwnerAuthContextValue | null>(null);

export function OwnerAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setIsAuthReady(true);
    });
    return () => unsub();
  }, []);

  const loginAsOwner = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Login dibatalkan sebelum selesai.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Popup login diblokir browser. Izinkan popup lalu coba lagi.');
      } else {
        setAuthError('Gagal masuk dengan akun Google. Silakan coba lagi.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const logoutOwner = async () => {
    setAuthError(null);
    await signOut(auth);
  };

  return (
    <OwnerAuthContext.Provider
      value={{
        user,
        isAuthReady,
        isOwner: isOwnerUser(user),
        signingIn,
        authError,
        loginAsOwner,
        logoutOwner,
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
  message: string;
}

export class AnalyticsErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kendala memuat data analisa pengunjung.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="m-4 rounded-2xl border border-red-200 bg-white p-5 text-center shadow-sm">
          <p className="text-sm font-extrabold text-red-700">Gagal Memuat Analisa</p>
          <p className="mt-1 text-xs text-gray-600">
            Pastikan Anda login dengan akun Owner yang terverifikasi dan aturan database aktif.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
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
