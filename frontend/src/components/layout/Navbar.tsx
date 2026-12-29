'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  PlusCircle,
  ShieldCheck,
  User,
  Wrench,
  X,
  FileText,
  List
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/ToastProvider';
import { NotificationBell } from './NotificationBell';

export function Navbar() {
  const { user, logout, loading } = useAuth();
  const { notify } = useToast();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    notify('Signed out successfully', 'success');
    setMobileOpen(false);
    router.push('/');
  };

  const navLinkClass = (href: string) => {
    const active = pathname === href || (href !== '/' && pathname.startsWith(href));
    return `inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
      active
        ? 'bg-[#0f4c5c]/10 text-[#0f4c5c]'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5 text-slate-900">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0f4c5c] text-white shadow-sm">
            <MapPin className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-sm font-bold tracking-tight sm:text-base">
              Community Issue Map
            </span>
            <span className="text-[11px] font-medium text-slate-500">
              Neighborhood Civic Tracker
            </span>
          </span>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
          <Link href="/map" className={navLinkClass('/map')}>
            <MapPin className="h-4 w-4" aria-hidden="true" />
            Issue Map
          </Link>
          <Link href="/issues" className={navLinkClass('/issues')}>
            <List className="h-4 w-4" aria-hidden="true" />
            Issues
          </Link>
          <Link href="/analytics" className={navLinkClass('/analytics')}>
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            Analytics
          </Link>
          <Link href="/transparency" className={navLinkClass('/transparency')}>
            Transparency
          </Link>

          {user && (
            <>
              <Link href="/submit" className={navLinkClass('/submit')}>
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                Report Issue
              </Link>
              <Link href="/my-reports" className={navLinkClass('/my-reports')}>
                <FileText className="h-4 w-4" aria-hidden="true" />
                My Reports
              </Link>
            </>
          )}

          {user?.role === 'moderator' && (
            <Link href="/moderator" className={navLinkClass('/moderator')}>
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Moderation
            </Link>
          )}

          {user?.role === 'coordinator' && (
            <Link href="/coordinator" className={navLinkClass('/coordinator')}>
              <Wrench className="h-4 w-4" aria-hidden="true" />
              Coordinator
            </Link>
          )}
        </nav>

        {/* Desktop actions */}
        <div className="hidden items-center gap-2 md:flex">
          {loading ? (
            <div className="h-9 w-24 animate-pulse rounded-lg bg-slate-100" />
          ) : user ? (
            <>
              <NotificationBell />
              <Link
                href="/profile"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                <User className="h-4 w-4 text-[#0f4c5c]" aria-hidden="true" />
                <span className="max-w-[120px] truncate">{user.name}</span>
                <span className="rounded bg-[#0f4c5c]/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#0f4c5c]">
                  {user.role}
                </span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-[#0f4c5c] px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-[#0a3540]"
              >
                Register
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          className="inline-flex items-center justify-center rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden cursor-pointer"
          aria-expanded={mobileOpen}
          aria-label="Toggle navigation menu"
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            <Link href="/map" onClick={() => setMobileOpen(false)} className={navLinkClass('/map')}>
              <MapPin className="h-4 w-4" />
              Issue Map
            </Link>
            <Link
              href="/issues"
              onClick={() => setMobileOpen(false)}
              className={navLinkClass('/issues')}
            >
              <List className="h-4 w-4" />
              Public Issues
            </Link>
            {user && (
              <>
                <Link
                  href="/submit"
                  onClick={() => setMobileOpen(false)}
                  className={navLinkClass('/submit')}
                >
                  <PlusCircle className="h-4 w-4" />
                  Report Issue
                </Link>
                <Link
                  href="/my-reports"
                  onClick={() => setMobileOpen(false)}
                  className={navLinkClass('/my-reports')}
                >
                  <FileText className="h-4 w-4" />
                  My Reports
                </Link>
              </>
            )}
            {user?.role === 'moderator' && (
              <Link
                href="/moderator"
                onClick={() => setMobileOpen(false)}
                className={navLinkClass('/moderator')}
              >
                <ShieldCheck className="h-4 w-4" />
                Moderation Dashboard
              </Link>
            )}
            {user?.role === 'coordinator' && (
              <Link
                href="/coordinator"
                onClick={() => setMobileOpen(false)}
                className={navLinkClass('/coordinator')}
              >
                <LayoutDashboard className="h-4 w-4" />
                Coordinator Dashboard
              </Link>
            )}
            <div className="mt-2 border-t border-slate-200 pt-2">
              {user ? (
                <div className="flex flex-col gap-1">
                  <Link
                    href="/profile"
                    onClick={() => setMobileOpen(false)}
                    className={navLinkClass('/profile')}
                  >
                    <User className="h-4 w-4" />
                    {user.name} ({user.role})
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-center text-sm font-medium text-slate-700"
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 rounded-lg bg-[#0f4c5c] px-3 py-2 text-center text-sm font-medium text-white"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
