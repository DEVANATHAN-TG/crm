'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Lock, Mail, KeyRound, AlertCircle } from 'lucide-react';
import { useAppDispatch } from '@/store/hooks';
import { authApi, hydrateAuthSession } from '@/lib/api/auth';
import { ApiError, resetLogoutState } from '@/lib/api/client';
import { Button, Input } from '@/components/ui';

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();

  useEffect(() => {
    resetLogoutState();
  }, []);

  const reason = searchParams.get('reason');
  const isActivated = reason === 'activated';
  const reasonBanner =
    reason === 'session_expired'
      ? 'Your session ended. Please sign in again.'
      : reason === 'session_revoked'
        ? 'Your account access was changed. Please sign in again.'
        : isActivated
          ? 'Account activated, please sign in'
          : null;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalizedEmail = email.trim().toLowerCase();

    if (password.length < 12) {
      setError('Password must be at least 12 characters.');
      return;
    }

    setIsSubmitting(true);
    try {
      const session = await authApi.login({
        email: normalizedEmail,
        password,
      });
      hydrateAuthSession(dispatch, session);
      router.push('/dashboard');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setError('Invalid email or password');
        } else if (err.code === 'ACCOUNT_PENDING') {
          setError('Your account is not activated yet. Check your invitation link.');
        } else if (err.code === 'ACCOUNT_DEACTIVATED') {
          setError('Your account has been deactivated. Contact your administrator.');
        } else {
          setError(err.message);
        }
      } else {
        setError('Unable to sign in. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
      <div className="mb-6">
        <div className="mb-3 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-foreground)]">
            <Lock className="h-4 w-4" />
          </div>
          <span className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Workspace CRM
          </span>
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
          Sign in to your account
        </h1>
        <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
          Enter your email and password to continue.
        </p>
      </div>

      {reasonBanner && !error && (
        <div
          role="status"
          className={`mb-4 flex items-start gap-2 rounded-[var(--radius-sm)] border px-3 py-2.5 text-xs ${
            isActivated
              ? 'border-[var(--status-won)]/30 bg-[var(--status-won)]/10 text-[var(--status-won)]'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <AlertCircle
            className={`mt-0.5 h-4 w-4 shrink-0 ${
              isActivated ? 'text-[var(--status-won)]' : 'text-amber-600'
            }`}
          />
          <span>{reasonBanner}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-3 py-2.5 text-xs text-[var(--status-lost)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Email"
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="name@company.com"
          leftIcon={<Mail className="h-4 w-4" />}
        />

        <Input
          label="Password"
          required
          type="password"
          minLength={12}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Min 12 characters"
          leftIcon={<KeyRound className="h-4 w-4" />}
        />

        <div className="flex items-center justify-end">
          <Link
            href="/forgot-password"
            className="text-xs font-medium text-[var(--accent-text)] hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <Button
          type="submit"
          variant="primary"
          className="w-full"
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Signing in...' : 'Sign In'}
        </Button>
      </form>

      <div className="mt-5 border-t border-[var(--border)] pt-4 text-center text-xs text-[var(--text-secondary)]">
        Need a new workspace?{' '}
        <Link
          href="/signup"
          className="font-medium text-[var(--accent-text)] hover:underline"
        >
          Create workspace
        </Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="h-72 animate-pulse rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]" />
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
