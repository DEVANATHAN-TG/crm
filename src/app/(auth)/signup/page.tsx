'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Building2, Mail, User, KeyRound, AlertCircle } from 'lucide-react';
import { useAppDispatch } from '@/store/hooks';
import { authApi, hydrateAuthSession } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/client';
import { Button, Input } from '@/components/ui';

export default function SignupPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();

  const [companyName, setCompanyName] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setEmailError(null);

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
      const session = await authApi.signup({
        companyName: companyName.trim(),
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
      hydrateAuthSession(dispatch, session);
      router.push('/dashboard');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'EMAIL_ALREADY_REGISTERED') {
          setEmailError('This email is already registered. Try logging in.');
        } else {
          setError(err.message);
        }
      } else {
        setError('Unable to create workspace. Please try again.');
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
            <Building2 className="h-4 w-4" />
          </div>
          <span className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Workspace CRM
          </span>
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
          Create your workspace
        </h1>
        <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
          Set up a new CRM workspace and owner account.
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

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Company Name"
          required
          type="text"
          value={companyName}
          onChange={(e) => setCompanyName(e.target.value)}
          placeholder="Acme Corporation"
          leftIcon={<Building2 className="h-4 w-4" />}
        />

        <Input
          label="Full Name"
          required
          type="text"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Jane Doe"
          leftIcon={<User className="h-4 w-4" />}
        />

        <Input
          label="Email"
          required
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (emailError) setEmailError(null);
          }}
          error={emailError ?? undefined}
          placeholder="jane@acme.com"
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
          {isSubmitting ? 'Creating workspace...' : 'Create Workspace'}
        </Button>
      </form>

      <div className="mt-5 border-t border-[var(--border)] pt-4 text-center text-xs text-[var(--text-secondary)]">
        Already have a workspace?{' '}
        <Link
          href="/login"
          className="font-medium text-[var(--accent-text)] hover:underline"
        >
          Sign in
        </Link>
      </div>
    </div>
  );
}
