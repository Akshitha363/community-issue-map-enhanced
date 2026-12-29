'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  MapPin,
  ShieldCheck,
  Wrench,
  Clock,
  AlertTriangle
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { IssueDTO, PublicStatsDTO } from '@/types';
import { Card } from '@/components/ui/Card';
import { CategoryBadge, IssueStatusBadge, UrgencyBadge } from '@/components/ui/Badge';
import { formatRelativeTime } from '@/lib/format';

export default function LandingPage() {
  const [stats, setStats] = useState<PublicStatsDTO | null>(null);
  const [recentIssues, setRecentIssues] = useState<IssueDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<PublicStatsDTO>('/stats/public'),
      apiRequest<IssueDTO[]>('/issues', { query: { limit: 6, sort: 'newest' } })
    ])
      .then(([statsRes, issuesRes]) => {
        if (!active) return;
        setStats(statsRes.data);
        setRecentIssues(issuesRes.data);
      })
      .catch(() => {
        // Keep landing page usable even if API is momentarily unreachable
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      {/* Hero section */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-br from-[#0f4c5c] via-[#135d6e] to-[#1e8a7e] text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1 text-xs font-semibold tracking-wide backdrop-blur">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Privacy-first neighborhood issue tracking
              </span>
              <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-5xl sm:leading-[1.1]">
                Report local problems. Track transparent civic resolution.
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-teal-50 sm:text-lg">
                Community Issue Map connects residents, moderators, and civic coordinators on a
                shared, moderated map—ensuring neighborhood concerns like potholes, water leaks,
                garbage buildup, and damaged streetlights move visibly from submission to
                resolution.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/map"
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#0f4c5c] shadow-md transition-colors hover:bg-teal-50"
                >
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  Explore Live Issue Map
                </Link>
                <Link
                  href="/submit"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur transition-colors hover:bg-white/20"
                >
                  Submit a Report
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
              <p className="mt-5 text-xs text-teal-100/80">
                Note: Demonstration instance uses fictional district data. No real municipal
                system is connected.
              </p>
            </div>

            {/* Live stats summary panel */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-white/20 bg-white/10 p-6 shadow-2xl backdrop-blur">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-teal-100">
                  Live District Snapshot
                </h2>
                <div className="mt-4 grid grid-cols-2 gap-4">
                  <div className="rounded-xl bg-white/10 p-4">
                    <p className="text-3xl font-bold">{loading ? '—' : stats?.totalIssues ?? 0}</p>
                    <p className="mt-1 text-xs text-teal-100">Approved Issues</p>
                  </div>
                  <div className="rounded-xl bg-white/10 p-4">
                    <p className="text-3xl font-bold">{loading ? '—' : stats?.resolvedIssues ?? 0}</p>
                    <p className="mt-1 text-xs text-teal-100">Resolved</p>
                  </div>
                  <div className="rounded-xl bg-white/10 p-4">
                    <p className="text-3xl font-bold">
                      {loading ? '—' : (stats?.openIssues ?? 0) + (stats?.assignedIssues ?? 0)}
                    </p>
                    <p className="mt-1 text-xs text-teal-100">Open &amp; Assigned</p>
                  </div>
                  <div className="rounded-xl bg-white/10 p-4">
                    <p className="text-3xl font-bold">
                      {loading ? '—' : `${stats?.resolutionRate ?? 0}%`}
                    </p>
                    <p className="mt-1 text-xs text-teal-100">Resolution Rate</p>
                  </div>
                </div>
                <div className="mt-5 flex items-center justify-between border-t border-white/15 pt-4 text-xs text-teal-100">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" />
                    In Progress: {loading ? '—' : stats?.inProgressIssues ?? 0}
                  </span>
                  <Link href="/issues" className="font-semibold text-white hover:underline">
                    View all issues &rarr;
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            How Community Issue Map Works
          </h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-600">
            Every report passes through a structured, auditable workflow before appearing publicly
            or being dispatched to field teams.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          <Card className="p-6">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-900">1. Residents Report</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Submit neighborhood issues with category, urgency, optional photo, and map pin.
              Exact coordinates stay private and are generalized for public protection.
            </p>
          </Card>
          <Card className="p-6">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
              <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-900">2. Moderators Verify</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Review pending reports, inspect photos, link duplicate submissions to an existing
              issue without losing history, and approve valid reports exactly once.
            </p>
          </Card>
          <Card className="p-6">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <Wrench className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-900">
              3. Coordinators Resolve
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Assign issues, transition statuses through Open &rarr; Assigned &rarr; In Progress
              &rarr; Resolved, and record remarks in an immutable audit timeline.
            </p>
          </Card>
        </div>
      </section>

      {/* Recently approved public issues */}
      <section className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                Recent Approved Issues
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Only verified public issues appear here, using generalized neighborhood zones.
              </p>
            </div>
            <Link
              href="/map"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0f4c5c] hover:underline"
            >
              Open interactive map
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {recentIssues.length === 0 ? (
            <div className="mt-8 rounded-xl border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
              {loading
                ? 'Loading recent approved issues...'
                : 'No approved issues are currently published. Check back soon or start the backend API.'}
            </div>
          ) : (
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {recentIssues.map((issue) => (
                <Link key={issue.id} href={`/issues/${issue.id}`} className="group">
                  <Card className="flex h-full flex-col p-5 transition-all group-hover:border-[#0f4c5c]/40 group-hover:shadow-md">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#0f4c5c]">
                        {issue.issueCode}
                      </span>
                      <IssueStatusBadge status={issue.status} />
                    </div>
                    <h3 className="mt-3 line-clamp-2 text-base font-semibold text-slate-900 group-hover:text-[#0f4c5c]">
                      {issue.title}
                    </h3>
                    <p className="mt-2 line-clamp-2 flex-1 text-sm text-slate-600">
                      {issue.description}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <CategoryBadge category={issue.category} />
                      <UrgencyBadge urgency={issue.urgency} />
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{issue.areaLabel}</span>
                      </span>
                      <span className="shrink-0">{formatRelativeTime(issue.createdAt)}</span>
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-slate-900 p-8 text-white sm:flex-row sm:items-center sm:p-10">
          <div>
            <h2 className="text-xl font-bold sm:text-2xl">
              Spot something that needs attention in your neighborhood?
            </h2>
            <p className="mt-1.5 text-sm text-slate-300">
              Create a free resident account to report issues, attach photos, and receive status
              updates from submission through resolution.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Link
              href="/register"
              className="inline-flex items-center gap-2 rounded-xl bg-[#1e8a7e] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#176f65]"
            >
              <CheckCircle2 className="h-4 w-4" />
              Create Resident Account
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
