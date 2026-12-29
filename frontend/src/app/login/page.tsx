'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogIn, MapPin } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/ToastProvider';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ErrorBanner } from '@/components/ui/Feedback';
import { ApiClientError } from '@/lib/api';

const isDev = process.env.NODE_ENV !== 'production';

export default function LoginPage() {
  const { login } = useAuth();
  const { notify } = useToast();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      notify(`Welcome back, ${user.name}!`, 'success');
      if (user.role === 'moderator') router.push('/moderator');
      else if (user.role === 'coordinator') router.push('/coordinator');
      else router.push('/my-reports');
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to sign in. Please verify the API is running.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
      <div className="mb-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0f4c5c] text-white shadow-sm">
          <MapPin className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-2xl font-bold text-slate-900">Sign in to your account</h1>
        <p className="mt-1 text-sm text-slate-600">
          Report issues, moderate submissions, or coordinate civic repairs.
        </p>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <ErrorBanner message={error} />}

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700">
              Email address
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#0f4c5c] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-700">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#0f4c5c] focus:outline-none"
            />
          </div>

          <Button type="submit" loading={submitting} className="w-full" size="lg">
            <LogIn className="h-4 w-4" />
            Sign In
          </Button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-600">
          New resident?{' '}
          <Link href="/register" className="font-semibold text-[#0f4c5c] hover:underline">
            Create an account
          </Link>
        </p>
      </Card>

      {isDev && (
        <div className="mt-5 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
          <p className="font-semibold text-slate-900">Development Seed Accounts</p>
          <p className="mt-1 text-slate-500">
            After running <code>npm run seed</code> in <code>backend/</code>, sign in with your
            configured <code>SEED_DEFAULT_PASSWORD</code>:
          </p>
          <ul className="mt-2 space-y-1 font-mono text-[11px] text-slate-700">
            <li>Resident: maya.resident@example.com</li>
            <li>Moderator: moderator@example.com</li>
            <li>Coordinator: coordinator@example.com</li>
          </ul>
        </div>
      )}
    </div>
  );
}
