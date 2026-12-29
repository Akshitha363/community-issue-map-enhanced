'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Flame,
  Lightbulb,
  ShieldCheck,
  ThumbsUp
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { apiRequest } from '@/lib/api';
import { Card, StatCard } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ErrorBanner, LoadingSpinner } from '@/components/ui/Feedback';
import { DistributionCharts } from '@/components/charts/StatsCharts';

interface AnalyticsPayload {
  totals: {
    totalReports: number;
    pendingReports: number;
    approvedReports: number;
    rejectedReports: number;
    duplicateReports: number;
    totalIssues: number;
    openIssues: number;
    assignedIssues: number;
    inProgressIssues: number;
    resolvedIssues: number;
    highPriorityCount: number;
    overdueCount: number;
    resolutionRate: number;
    avgResolutionHours: number | null;
  };
  byStatus: { name: string; value: number }[];
  byModerationStatus: { name: string; value: number }[];
  byUrgency: { name: string; value: number }[];
  byCategory: { name: string; value: number; resolved: number; avgResolutionHours: number | null }[];
  byArea: { area: string; total: number; unresolved: number }[];
  monthlyTrends: { month: string; reports: number }[];
  resolutionTrends: { month: string; resolved: number }[];
  recurringHotspots: { area: string; category: string; count: number }[];
  coordinatorWorkload: { name: string; active: number; resolved: number }[];
  byDepartment?: { department: string; active: number; resolved: number; escalated: number }[];
  moderationPerformance: {
    reviewedCount: number;
    pendingCount: number;
    flaggedCount: number;
    approvalRate: number;
    duplicateRate: number;
  };
  communityFeedback: { confirmedResolvedCount: number; stillExistsCount: number };
  insights: string[];
}

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<AnalyticsPayload>('/analytics', {
        query: {
          fromDate: fromDate || undefined,
          toDate: toDate || undefined
        }
      });
      setData(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  if (loading && !data) return <LoadingSpinner label="Computing civic analytics from database..." />;
  if (error || !data) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <ErrorBanner message={error || 'Analytics unavailable.'} onRetry={loadAnalytics} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0f4c5c]/10 px-3 py-1 text-xs font-semibold text-[#0f4c5c]">
            <BarChart3 className="h-3.5 w-3.5" />
            Live Database Analytics
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Civic Insights &amp; Performance Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Transparent aggregations calculated directly from MongoDB reports, issues, resolution
            timestamps, and community confirmations.
          </p>
        </div>

        {/* Date range filter */}
        <Card className="flex flex-wrap items-center gap-2 p-3 text-xs">
          <span className="font-semibold text-slate-600">Filter:</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="Analytics start date"
            className="rounded-md border border-slate-300 px-2 py-1"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="Analytics end date"
            className="rounded-md border border-slate-300 px-2 py-1"
          />
          {(fromDate || toDate) && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setFromDate('');
                setToDate('');
              }}
            >
              Reset
            </Button>
          )}
        </Card>
      </div>

      {/* KPI Row */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Reports"
          value={data.totals.totalReports}
          hint={`${data.totals.pendingReports} pending · ${data.totals.duplicateReports} duplicate`}
          icon={<Activity className="h-5 w-5" />}
        />
        <StatCard
          label="Resolution Rate"
          value={`${data.totals.resolutionRate}%`}
          hint={`${data.totals.resolvedIssues} of ${data.totals.totalIssues} approved`}
          accentClass="bg-emerald-100 text-emerald-700"
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <StatCard
          label="Avg Resolution Time"
          value={
            data.totals.avgResolutionHours !== null
              ? `${data.totals.avgResolutionHours} hrs`
              : '—'
          }
          hint="Approval to resolved"
          accentClass="bg-sky-100 text-sky-700"
          icon={<Clock className="h-5 w-5" />}
        />
        <StatCard
          label="High Priority / Overdue"
          value={`${data.totals.highPriorityCount} / ${data.totals.overdueCount}`}
          hint="High+Critical · past ETA"
          accentClass="bg-amber-100 text-amber-700"
          icon={<AlertTriangle className="h-5 w-5" />}
        />
      </div>

      {/* Auto-generated insights */}
      {data.insights.length > 0 && (
        <Card className="mt-6 border-[#1e8a7e]/30 bg-teal-50/40 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0f4c5c]">
            <Lightbulb className="h-4 w-4 text-[#1e8a7e]" />
            Key Data-Driven Insights
          </div>
          <ul className="mt-3 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
            {data.insights.map((line) => (
              <li key={line} className="rounded-lg border border-teal-200/70 bg-white px-3 py-2">
                {line}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Primary Charts */}
      <div className="mt-6">
        <DistributionCharts
          statusTitle="Approved Issues by Status"
          statusData={data.byStatus}
          categoryTitle="Issues by Category"
          categoryData={data.byCategory}
        />
      </div>

      {/* Urgency distribution + Moderation performance */}
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-slate-900">Issues by Urgency / Priority</h3>
          <div className="mt-4 h-60 w-full">
            {data.byUrgency.every((u) => u.value === 0) ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                No urgency data in selected range
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.byUrgency}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#d97706" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-[#0f4c5c]" />
            Moderation Performance
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-center sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-2xl font-bold text-slate-900">
                {data.moderationPerformance.reviewedCount}
              </p>
              <p className="mt-1 text-[11px] font-medium text-slate-500">Reviewed</p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
              <p className="text-2xl font-bold text-emerald-700">
                {data.moderationPerformance.approvalRate}%
              </p>
              <p className="mt-1 text-[11px] font-medium text-emerald-800">Approval Rate</p>
            </div>
            <div className="rounded-xl border border-purple-200 bg-purple-50 p-3.5">
              <p className="text-2xl font-bold text-purple-700">
                {data.moderationPerformance.duplicateRate}%
              </p>
              <p className="mt-1 text-[11px] font-medium text-purple-800">Duplicate Rate</p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5">
              <p className="text-2xl font-bold text-amber-700">
                {data.moderationPerformance.pendingCount}
              </p>
              <p className="mt-1 text-[11px] font-medium text-amber-800">Awaiting Review</p>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 sm:col-span-2">
              <p className="text-2xl font-bold text-rose-700">
                {data.moderationPerformance.flaggedCount}
              </p>
              <p className="mt-1 text-[11px] font-medium text-rose-800">Flagged for Review</p>
            </div>
          </div>
        </Card>
      </div>

      {/* Monthly trends & Resolution trends */}
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-slate-900">Monthly Reporting Trend</h3>
          <div className="mt-4 h-60 w-full">
            {data.monthlyTrends.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                No trend data yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.monthlyTrends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="reports" fill="#1e8a7e" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-sm font-semibold text-slate-900">Monthly Resolution Trend</h3>
          <div className="mt-4 h-60 w-full">
            {data.resolutionTrends.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                No resolved issues in selected range
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.resolutionTrends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="resolved" fill="#059669" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      {/* Area breakdown, Hotspots, Workload, Feedback */}
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-slate-900">Area-Wise Breakdown</h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3 font-semibold">District / Area</th>
                  <th className="py-2 px-3 font-semibold">Total</th>
                  <th className="py-2 pl-3 font-semibold">Unresolved</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.byArea.map((a) => (
                  <tr key={a.area}>
                    <td className="py-2.5 pr-3 font-medium text-slate-900">{a.area}</td>
                    <td className="py-2.5 px-3 text-slate-700">{a.total}</td>
                    <td className="py-2.5 pl-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          a.unresolved > 0
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {a.unresolved}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="grid gap-5">
          <Card className="p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Flame className="h-4 w-4 text-orange-600" />
              Recurring Issue Hotspots
            </div>
            {data.recurringHotspots.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">No recurring hotspots detected yet.</p>
            ) : (
              <ul className="mt-3 space-y-2 text-xs">
                {data.recurringHotspots.map((h) => (
                  <li
                    key={`${h.area}-${h.category}`}
                    className="flex items-center justify-between rounded-lg border border-orange-200 bg-orange-50/50 px-3 py-2"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">{h.category}</p>
                      <p className="text-slate-600">{h.area}</p>
                    </div>
                    <span className="rounded-full bg-orange-600 px-2 py-0.5 font-bold text-white">
                      {h.count}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <div className="grid gap-5 sm:grid-cols-2">
            <Card className="p-5">
              <h3 className="text-sm font-semibold text-slate-900">Department Performance</h3>
              {!data.byDepartment || data.byDepartment.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  Assign a department to issues to track workload here.
                </p>
              ) : (
                <ul className="mt-3 space-y-2 text-xs">
                  {data.byDepartment.map((d) => (
                    <li
                      key={d.department}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                    >
                      <span className="font-semibold text-slate-900">{d.department}</span>
                      <span className="text-slate-600">
                        <strong>{d.active}</strong> active · <strong>{d.resolved}</strong> done
                        {d.escalated > 0 ? ` · ${d.escalated} esc.` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-5">
              <h3 className="text-sm font-semibold text-slate-900">Coordinator Workload</h3>
              {data.coordinatorWorkload.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">No assigned issues yet.</p>
              ) : (
                <ul className="mt-3 space-y-2 text-xs">
                  {data.coordinatorWorkload.map((w) => (
                    <li
                      key={w.name}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                    >
                      <span className="font-semibold text-slate-900">{w.name}</span>
                      <span className="text-slate-600">
                        <strong>{w.active}</strong> / <strong>{w.resolved}</strong>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ThumbsUp className="h-4 w-4 text-emerald-600" />
                Resolution Feedback
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-center">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                  <p className="text-xl font-bold text-emerald-700">
                    {data.communityFeedback.confirmedResolvedCount}
                  </p>
                  <p className="text-[10px] font-medium text-emerald-800">Confirmed</p>
                </div>
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3">
                  <p className="text-xl font-bold text-rose-700">
                    {data.communityFeedback.stillExistsCount}
                  </p>
                  <p className="text-[10px] font-medium text-rose-800">Remaining</p>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
