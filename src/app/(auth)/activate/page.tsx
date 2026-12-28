'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { KeyRound, AlertCircle, CheckCircle2, ShieldCheck } from 'lucide-react';
import { authApi } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/client';
import { Button, Input } from '@/components/ui';

function ActivateForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenFromUrl = searchParams.get('token') ?? '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!tokenFromUrl) {
      setError('Activation token is missing from the link.');
      return;
    }
    if (password.length < 12) {
      setError('Password must be at least 12 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      await authApi.activate({ token: tokenFromUrl, password });
      setSuccess(true);
      setTimeout(() => router.push('/login?reason=activated'), 1200);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to activate account. Please request a new invite link.');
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
            <ShieldCheck className="h-4 w-4" />
          </div>
          <span className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Account Activation
          </span>
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
          Set your password
        </h1>
        <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
          Complete your account setup to access your CRM workspace.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--status-lost)]/30 bg-[var(--status-lost)]/10 px-3 py-2.5 text-xs text-[var(--status-lost)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success ? (
        <div className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--status-won)]/30 bg-[var(--status-won)]/10 px-3 py-3 text-xs text-[var(--status-won)]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Account activated! Redirecting to sign in...</span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="New Password"
            required
            type="password"
            minLength={12}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Min 12 characters"
            leftIcon={<KeyRound className="h-4 w-4" />}
          />

          <Input
            label="Confirm Password"
            required
            type="password"
            minLength={12}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter password"
            leftIcon={<KeyRound className="h-4 w-4" />}
          />

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Activating...' : 'Activate Account'}
          </Button>
        </form>
      )}

      <div className="mt-5 border-t border-[var(--border)] pt-4 text-center text-xs text-[var(--text-secondary)]">
        <Link
          href="/login"
          className="font-medium text-[var(--accent-text)] hover:underline"
        >
          Back to sign in
        </Link>
      </div>
    </div>
  );
}

export default function ActivatePage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-6 text-xs text-[var(--text-secondary)]">
          Loading activation form...
        </div>
      }
    >
      <ActivateForm />
    </Suspense>
  );
}
