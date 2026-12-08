import type React from 'react';
import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { authSignIn, authSignUp, type AuthResponse } from '../api/tripService';
import { clearAllSessions, setAccessToken } from './sessionMemory';
import type { AuthUser } from '../../types/trip';

export type AuthModalMode = 'login' | 'signup';

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  authModalOpen: boolean;
  authModalMode: AuthModalMode;
  authPromptMessage: string | null;
  openAuthModal: (opts?: {
    mode?: AuthModalMode;
    message?: string;
    onSuccess?: (user: AuthUser) => void;
  }) => void;
  closeAuthModal: () => void;
  signIn: (email: string, password: string) => Promise<AuthUser>;
  signUp: (email: string, password: string, displayName: string) => Promise<AuthResponse>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('login');
  const [authPromptMessage, setAuthPromptMessage] = useState<string | null>(null);
  const onSuccessRef = useRef<((u: AuthUser) => void) | null>(null);

  const openAuthModal = useCallback(
    (opts?: {
      mode?: AuthModalMode;
      message?: string;
      onSuccess?: (user: AuthUser) => void;
    }) => {
      setAuthModalMode(opts?.mode ?? 'login');
      setAuthPromptMessage(opts?.message ?? null);
      onSuccessRef.current = opts?.onSuccess ?? null;
      setAuthModalOpen(true);
    },
    []
  );

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthPromptMessage(null);
    onSuccessRef.current = null;
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthUser> => {
    const res = await authSignIn({ email, password });
    if (!res.accessToken || !res.user) {
      throw new Error('Unable to complete sign-in. Please check your credentials.');
    }
    setAccessToken(res.accessToken);
    setUser(res.user);
    const cb = onSuccessRef.current;
    setAuthModalOpen(false);
    setAuthPromptMessage(null);
    onSuccessRef.current = null;
    if (cb) cb(res.user);
    return res.user;
  }, []);

  const signUp = useCallback(
    async (email: string, password: string, displayName: string): Promise<AuthResponse> => {
      const res = await authSignUp({ email, password, displayName });
      if (res.status === 'signed_in' && res.accessToken && res.user) {
        setAccessToken(res.accessToken);
        setUser(res.user);
        const cb = onSuccessRef.current;
        setAuthModalOpen(false);
        setAuthPromptMessage(null);
        onSuccessRef.current = null;
        if (cb) cb(res.user);
      }
      return res;
    },
    []
  );

  const signOut = useCallback(() => {
    clearAllSessions();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        authModalOpen,
        authModalMode,
        authPromptMessage,
        openAuthModal,
        closeAuthModal,
        signIn,
        signUp,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
