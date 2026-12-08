import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Lock, ArrowRight } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { INPUT_CLASS } from '../ui/FormField';
import { useAuth, type AuthModalMode } from '../../lib/auth/AuthContext';
import { useToast } from '../ui/Toast';

export function AuthModal() {
  const {
    authModalOpen,
    authModalMode,
    authPromptMessage,
    closeAuthModal,
    signIn,
    signUp,
  } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<AuthModalMode>(authModalMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const loginTabRef = useRef<HTMLButtonElement | null>(null);
  const signupTabRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (authModalOpen) {
      setMode(authModalMode);
      setError(null);
      setInfoMessage(null);
    }
  }, [authModalOpen, authModalMode]);

  const switchMode = (nextMode: AuthModalMode) => {
    setMode(nextMode);
    setError(null);
    setInfoMessage(null);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = mode === 'login' ? 'signup' : 'login';
      switchMode(next);
      (next === 'login' ? loginTabRef : signupTabRef).current?.focus();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'signup' && !displayName.trim()) {
      setError('Please enter your display name so teammates recognize you.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const loggedIn = await signIn(email.trim(), password);
        showToast(`Welcome back, ${loggedIn.displayName}!`, 'success');
        setPassword('');
      } else {
        const res = await signUp(email.trim(), password, displayName.trim());
        if (res.status === 'confirm_email') {
          setInfoMessage(
            res.message ||
              'Account created! Confirm your email from your inbox, then sign in with your password.'
          );
          setMode('login');
          setPassword('');
        } else if (res.user) {
          showToast(`Account created — welcome, ${res.user.displayName}!`, 'success');
          setPassword('');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={authModalOpen}
      onClose={closeAuthModal}
      title={mode === 'login' ? 'Sign in to TripSplit' : 'Create your TripSplit account'}
      subtitle={
        authPromptMessage ||
        'Keep your trips private to members, manage revocable invite links, and access all trips in one place.'
      }
    >
      <div className="space-y-5">
        {/* Mode Switcher */}
        <div
          className="grid grid-cols-2 p-1 bg-slate-100 dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-lg"
          role="tablist"
          aria-label="Authentication mode"
        >
          <button
            ref={loginTabRef}
            id="auth-tab-login"
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            aria-controls="auth-form-panel"
            tabIndex={mode === 'login' ? 0 : -1}
            onClick={() => switchMode('login')}
            onKeyDown={handleTabKeyDown}
            className={`py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'login'
                ? 'bg-white dark:bg-neutral-800 text-slate-900 dark:text-neutral-100 shadow-xs'
                : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-200'
            }`}
          >
            Sign in
          </button>
          <button
            ref={signupTabRef}
            id="auth-tab-signup"
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            aria-controls="auth-form-panel"
            tabIndex={mode === 'signup' ? 0 : -1}
            onClick={() => switchMode('signup')}
            onKeyDown={handleTabKeyDown}
            className={`py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'signup'
                ? 'bg-white dark:bg-neutral-800 text-slate-900 dark:text-neutral-100 shadow-xs'
                : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-200'
            }`}
          >
            Create account
          </button>
        </div>

        <form
          id="auth-form-panel"
          role="tabpanel"
          aria-labelledby={mode === 'login' ? 'auth-tab-login' : 'auth-tab-signup'}
          onSubmit={handleSubmit}
          className="space-y-4"
          noValidate
        >
          {mode === 'signup' && (
            <div>
              <label
                htmlFor="auth-display-name"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Display name
              </label>
              <input
                id="auth-display-name"
                type="text"
                autoComplete="name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g., Shashi"
                className={INPUT_CLASS}
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
            >
              Email address
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className={`${INPUT_CLASS} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-neutral-200"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {infoMessage && (
            <p className="text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/70 rounded-lg px-3 py-2.5 leading-relaxed">
              {infoMessage}
            </p>
          )}

          {error && (
            <p
              role="alert"
              className="text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/70 rounded-lg px-3 py-2.5"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            <Lock className="w-4 h-4" aria-hidden="true" />
            {submitting
              ? mode === 'login'
                ? 'Signing in...'
                : 'Creating account...'
              : mode === 'login'
                ? 'Sign in'
                : 'Create account'}
          </button>
        </form>

        <div className="pt-3 border-t border-slate-200 dark:border-neutral-800 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-neutral-400">
          <span>Prefer quick guest access?</span>
          <button
            type="button"
            onClick={closeAuthModal}
            className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-neutral-200 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap"
          >
            Continue without signup
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </Modal>
  );
}
