'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Building, Mail, KeyRound, AlertCircle } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { loginSuccess } from '@/store/slices/authSlice';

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
    <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xl">
      <div className="mb-6 text-center">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">
          Sign in to Workspace CRM
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          Multi-Tenant Isolated Login
        </p>
      </div>

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Workspace Slug <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <Building className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              required
              value={workspaceSlug}
              onChange={(e) => setWorkspaceSlug(e.target.value)}
              placeholder="e.g., acme-it"
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Employee Email <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Password <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="password"
              required
              minLength={12}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 12 characters"
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
            />
          </div>
        </div>

        <button
          type="submit"
          className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
        >
          Sign In to Workspace
        </button>
      </form>

      <div className="mt-5 border-t border-slate-100 pt-4">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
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
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
            >
              {demo.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
