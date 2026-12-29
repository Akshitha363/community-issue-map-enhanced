'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Clock, MapPin, Shield, ThumbsUp } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { IssueDTO } from '@/types';
import { Card, StatCard } from '@/components/ui/Card';
import { CategoryBadge, IssueStatusBadge } from '@/components/ui/Badge';
import { EmptyState, LoadingSpinner } from '@/components/ui/Feedback';
import { DistributionCharts } from '@/components/charts/StatsCharts';
import { formatDate } from '@/lib/format';

interface TransparencyAnalytics {
  totals: {
    totalIssues: number;
    openIssues: number;
    assignedIssues: number;
    inProgressIssues: number;
    resolvedIssues: number;
    resolutionRate: number;
    avgResolutionHours: number | null;
  };
  byStatus: { name: string; value: number }[];
  byCategory: { name: string; value: number; resolved: number }[];
  byArea: { area: string; total: number; unresolved: number }[];
  communityFeedback: { confirmedResolvedCount: number; stillExistsCount: number };
}

export default function TransparencyPage() {
  const [resolved, setResolved] = useState<IssueDTO[]>([]);
  const [analytics, setAnalytics] = useState<TransparencyAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiRequest<IssueDTO[]>('/issues', { query: { status: 'Resolved', limit: 24, sort: 'newest' } }),
      apiRequest<TransparencyAnalytics>('/analytics')
    ])
      .then(([resIssues, resAnalytics]) => {
        setResolved(resIssues.data);
        setAnalytics(resAnalytics.data);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading transparency ledger..." />;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
            <Shield className="h-3.5 w-3.5" />
            Public Accountability · Fictional Demo Data
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Public Transparency &amp; Resolved Issues
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Open performance metrics, neighborhood summaries, and completed repairs while
            protecting resident privacy.
          </p>
        </div>
        <Link
          href="/analytics"
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          View Full Analytics &rarr;
        </Link>
      </div>

      {analytics && (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total Approved Issues"
              value={analytics.totals.totalIssues}
              hint={`${analytics.totals.openIssues} open · ${analytics.totals.inProgressIssues} in progress`}
              icon={<MapPin className="h-5 w-5" />}
            />
            <StatCard
              label="Resolved Issues"
              value={analytics.totals.resolvedIssues}
              hint={`${analytics.totals.resolutionRate}% resolution rate`}
              accentClass="bg-emerald-100 text-emerald-700"
              icon={<CheckCircle2 className="h-5 w-5" />}
            />
            <StatCard
              label="Avg Resolution Time"
              value={
                analytics.totals.avgResolutionHours !== null
                  ? `${analytics.totals.avgResolutionHours} hrs`
                  : '—'
              }
              hint="Approval to completion"
              accentClass="bg-sky-100 text-sky-700"
              icon={<Clock className="h-5 w-5" />}
            />
            <StatCard
              label="Community Verified"
              value={analytics.communityFeedback.confirmedResolvedCount}
              hint={`${analytics.communityFeedback.stillExistsCount} flagged remaining`}
              accentClass="bg-teal-100 text-teal-700"
              icon={<ThumbsUp className="h-5 w-5" />}
            />
          </div>

          <div className="mt-6">
            <DistributionCharts
              statusTitle="Issue Status Distribution"
              statusData={analytics.byStatus}
              categoryTitle="Approved Issues by Category"
              categoryData={analytics.byCategory}
            />
          </div>

          {analytics.byArea.length > 0 && (
            <Card className="mt-6 p-5">
              <h2 className="text-sm font-semibold text-slate-900">Neighborhood Performance</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {analytics.byArea.slice(0, 8).map((area) => {
                  const resolvedPct =
                    area.total > 0 ? Math.round(((area.total - area.unresolved) / area.total) * 100) : 0;
                  return (
                    <div key={area.area} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <p className="truncate text-xs font-semibold text-slate-900">{area.area}</p>
                      <p className="mt-1 text-xs text-slate-600">
                        {area.total} total · {area.unresolved} open
                      </p>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-emerald-600"
                          style={{ width: `${resolvedPct}%` }}
                        />
                      </div>
                      <p className="mt-1 text-[10px] font-medium text-emerald-700">
                        {resolvedPct}% resolved
                      </p>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </>
      )}

      <div className="mt-8">
        <h2 className="text-lg font-semibold text-slate-900">Recently Resolved Issues</h2>
        {resolved.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No resolved issues published yet"
              description="Once coordinators resolve approved issues, they appear here with resolution notes and evidence."
            />
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {resolved.map((issue) => (
              <Link key={issue.id} href={`/issues/${issue.id}`} className="group">
                <Card className="flex h-full flex-col p-5 transition hover:border-emerald-300 hover:shadow-md">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#0f4c5c]">
                      {issue.issueCode}
                    </span>
                    <IssueStatusBadge status={issue.status} />
                  </div>
                  <h3 className="mt-2.5 text-base font-semibold text-slate-900 group-hover:text-[#0f4c5c]">
                    {issue.title}
                  </h3>
                  <div className="mt-2">
                    <CategoryBadge category={issue.category} />
                  </div>
                  {issue.resolutionNotes && (
                    <p className="mt-3 flex-1 rounded-lg bg-emerald-50/70 p-2.5 text-xs text-emerald-900 border border-emerald-200/70">
                      {issue.resolutionNotes}
                    </p>
                  )}
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                    <span className="truncate">{issue.areaLabel}</span>
                    <span className="shrink-0">
                      {formatDate(issue.resolvedAt || issue.updatedAt)}
                    </span>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
