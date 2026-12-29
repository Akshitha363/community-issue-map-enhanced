'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { MapPin, Search, Layers } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { IssueDTO, PaginationMeta } from '@/types';
import { ISSUE_STATUSES, REPORT_CATEGORIES, URGENCY_LEVELS } from '@/lib/constants';
import { Card } from '@/components/ui/Card';
import { CategoryBadge, IssueStatusBadge, UrgencyBadge } from '@/components/ui/Badge';
import { EmptyState, ErrorBanner, LoadingSpinner } from '@/components/ui/Feedback';
import { Pagination } from '@/components/ui/Pagination';
import { formatDate } from '@/lib/format';

export default function PublicIssuesPage() {
  const [issues, setIssues] = useState<IssueDTO[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [urgency, setUrgency] = useState('');
  const [sort, setSort] = useState('newest');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchIssues = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<IssueDTO[]>('/issues', {
        query: {
          page,
          limit: 12,
          search: search.trim() || undefined,
          category: category || undefined,
          status: status || undefined,
          urgency: urgency || undefined,
          sort
        }
      });
      setIssues(res.data);
      setPagination(res.meta?.pagination || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch issues.');
    } finally {
      setLoading(false);
    }
  }, [page, search, category, status, urgency, sort]);

  useEffect(() => {
    const t = window.setTimeout(fetchIssues, 200);
    return () => window.clearTimeout(t);
  }, [fetchIssues]);

  const resetPageAndSet = (setter: (v: string) => void) => (val: string) => {
    setPage(1);
    setter(val);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Public Issues Directory
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Browse all verified community issues, filter by category or status, and inspect full
            resolution histories.
          </p>
        </div>
        <Link
          href="/map"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <MapPin className="h-4 w-4 text-[#0f4c5c]" />
          Switch to Map
        </Link>
      </div>

      <Card className="mt-6 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => resetPageAndSet(setSearch)(e.target.value)}
              placeholder="Search title, area, or code..."
              aria-label="Search issues"
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-[#0f4c5c] focus:outline-none"
            />
          </div>
          <select
            value={category}
            onChange={(e) => resetPageAndSet(setCategory)(e.target.value)}
            aria-label="Category filter"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0f4c5c] focus:outline-none"
          >
            <option value="">All Categories</option>
            {REPORT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => resetPageAndSet(setStatus)(e.target.value)}
            aria-label="Status filter"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0f4c5c] focus:outline-none"
          >
            <option value="">All Statuses</option>
            {ISSUE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            value={urgency}
            onChange={(e) => resetPageAndSet(setUrgency)(e.target.value)}
            aria-label="Urgency filter"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0f4c5c] focus:outline-none"
          >
            <option value="">All Urgencies</option>
            {URGENCY_LEVELS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
          <select
            value={sort}
            onChange={(e) => resetPageAndSet(setSort)(e.target.value)}
            aria-label="Sort issues"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0f4c5c] focus:outline-none"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="urgency">Highest urgency</option>
          </select>
        </div>
      </Card>

      {error && (
        <div className="mt-5">
          <ErrorBanner message={error} onRetry={fetchIssues} />
        </div>
      )}

      <div className="mt-6">
        {loading ? (
          <LoadingSpinner label="Fetching public issues..." />
        ) : issues.length === 0 ? (
          <EmptyState
            title="No issues match your filters"
            description="Adjust your search query or reset filters to see all approved neighborhood issues."
          />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {issues.map((issue) => (
                <Link key={issue.id} href={`/issues/${issue.id}`} className="group">
                  <Card className="flex h-full flex-col p-5 transition hover:border-[#0f4c5c]/40 hover:shadow-md">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#0f4c5c]">
                        {issue.issueCode}
                      </span>
                      <IssueStatusBadge status={issue.status} />
                    </div>
                    <h2 className="mt-2.5 line-clamp-2 text-base font-semibold text-slate-900 group-hover:text-[#0f4c5c]">
                      {issue.title}
                    </h2>
                    <p className="mt-1.5 line-clamp-2 flex-1 text-sm text-slate-600">
                      {issue.description}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <CategoryBadge category={issue.category} />
                      <UrgencyBadge urgency={issue.urgency} />
                      {issue.duplicateCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2 py-0.5 text-[11px] font-medium text-purple-700 border border-purple-200">
                          <Layers className="h-3 w-3" />+{issue.duplicateCount} linked
                        </span>
                      )}
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{issue.areaLabel}</span>
                      </span>
                      <span className="shrink-0">{formatDate(issue.createdAt)}</span>
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
            <Pagination pagination={pagination} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
