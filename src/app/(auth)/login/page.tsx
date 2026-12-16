'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Building, Mail, KeyRound, AlertCircle } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { loginSuccess } from '@/store/slices/authSlice';
import { Button, Input } from '@/components/ui';

const DEMO_LOGINS = [
  { label: 'Workspace Admin', email: 'admin@acme-it.com' },
  { label: 'Sales Manager', email: 'priya.nair@acme-it.com' },
  { label: 'Sales Exec', email: 'arun.sales@acme-it.com' },
];

export default function LoginPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const workspaceSlugExpected = useAppSelector(
    (s) => s.workspace.workspace.slug
  );
  const authAccounts = useAppSelector((s) => s.employees.authAccounts);

  const [workspaceSlug, setWorkspaceSlug] = useState('acme-it');
  const [email, setEmail] = useState('admin@acme-it.com');
  const [password, setPassword] = useState('AcmePass@2026!');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalizedSlug = workspaceSlug.trim().toLowerCase();
    const normalizedEmail = email.trim().toLowerCase();

    if (normalizedSlug !== workspaceSlugExpected) {
      setError(
        `Workspace "${workspaceSlug}" not found. Try "${workspaceSlugExpected}".`
      );
      return;
    }

    if (password.length < 12) {
      setError('Password must be at least 12 characters.');
      return;
    }

    const account = authAccounts.find(
      (a) => a.email.toLowerCase() === normalizedEmail
    );
    if (!account) {
      setError('No employee account found with this email in the workspace.');
      return;
    }

    if (account.status === 'Pending') {
      setError(
        'Account is Pending activation. Please check your 48h invite link.'
      );
      return;
    }

    if (account.status === 'Deactivated') {
      setError('This login account has been deactivated by Workspace Admin.');
      return;
    }

    dispatch(loginSuccess(account.employeeId));
    router.push('/dashboard');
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
          Sign in to your workspace
        </h1>
        <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
          Enter your workspace slug and employee credentials to continue.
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
          label="Workspace Slug"
          required
          type="text"
          value={workspaceSlug}
          onChange={(e) => setWorkspaceSlug(e.target.value)}
          placeholder="e.g., acme-it"
          leftIcon={<Building className="h-4 w-4" />}
        />

        <Input
          label="Employee Email"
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

        <Button type="submit" variant="primary" className="w-full">
          Sign In to Workspace
        </Button>
      </form>

      <div className="mt-5 border-t border-[var(--border)] pt-4">
        <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Quick Fill Demo Account
        </p>
        <div className="flex flex-wrap gap-1.5">
          {DEMO_LOGINS.map((demo) => (
            <button
              key={demo.email}
              type="button"
              onClick={() => {
                setWorkspaceSlug('acme-it');
                setEmail(demo.email);
                setPassword('AcmePass@2026!');
                setError(null);
              }}
              className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors duration-[var(--duration-fast)] hover:border-[var(--accent)] hover:bg-[var(--accent-tint)] hover:text-[var(--accent)] cursor-pointer"
            >
              {demo.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
