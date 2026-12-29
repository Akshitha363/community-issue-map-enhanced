'use client';

import React, { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Flame, List, LocateFixed, Map as MapIcon, MapPin, PlusCircle, Search, Shield, Target } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { IssueDTO } from '@/types';
import { CATEGORY_META, ISSUE_STATUSES, REPORT_CATEGORIES, URGENCY_LEVELS } from '@/lib/constants';
import { Card } from '@/components/ui/Card';
import { CategoryBadge, IssueStatusBadge, UrgencyBadge } from '@/components/ui/Badge';
import { EmptyState, ErrorBanner, LoadingSpinner } from '@/components/ui/Feedback';
import { formatRelativeTime } from '@/lib/format';
import type { HotspotOverlayItem } from '@/components/map/IssueMapClient';

const IssueMapClient = dynamic(() => import('@/components/map/IssueMapClient'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[520px] items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-sm text-slate-500 md:h-[600px]">
      Loading interactive map...
    </div>
  )
});

export default function IssueMapPage() {
  const [issues, setIssues] = useState<IssueDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'map' | 'heatmap' | 'list'>('map');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [urgency, setUrgency] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [hotspots, setHotspots] = useState<HotspotOverlayItem[]>([]);
  const [showHotspots, setShowHotspots] = useState(false);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const loadIssues = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, hsRes] = await Promise.all([
        apiRequest<IssueDTO[]>('/issues', {
          query: {
            limit: 100,
            category: category || undefined,
            status: status || undefined,
            urgency: urgency || undefined,
            search: search.trim() || undefined,
            fromDate: fromDate || undefined,
            toDate: toDate || undefined,
            sort: 'newest'
          }
        }),
        apiRequest<{ hotspots: HotspotOverlayItem[] }>('/analytics/hotspots', {
          query: {
            category: category || undefined,
            status: status || undefined
          }
        }).catch(() => ({ data: { hotspots: [] as HotspotOverlayItem[] } }))
      ]);
      setIssues(res.data);
      setHotspots(hsRes.data.hotspots || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load public issues.');
    } finally {
      setLoading(false);
    }
  }, [category, status, urgency, search, fromDate, toDate]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation([pos.coords.latitude, pos.coords.longitude]);
        if (viewMode === 'list') setViewMode('map');
      },
      () => {
        setError('Location permission denied or unavailable.');
      }
    );
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadIssues();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [loadIssues]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Public Community Issue Map
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
            <Shield className="h-4 w-4 text-[#0f4c5c]" aria-hidden="true" />
            Showing only moderator-approved issues with generalized approximate locations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1" role="group" aria-label="View mode">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                viewMode === 'map'
                  ? 'bg-[#0f4c5c] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" />
              Markers
            </button>
            <button
              type="button"
              onClick={() => setViewMode('heatmap')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                viewMode === 'heatmap'
                  ? 'bg-[#0f4c5c] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              Heatmap
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[#0f4c5c] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
          </div>
          <button
            type="button"
            onClick={handleUseMyLocation}
            title="Center map near my current location"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <LocateFixed className="h-4 w-4 text-[#0f4c5c]" />
            Near Me
          </button>
          <Link
            href="/submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e8a7e] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#176f65]"
          >
            <PlusCircle className="h-4 w-4" />
            Report Issue
          </Link>
        </div>
      </div>

      {/* Filters */}
      <Card className="mt-6 p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-2">
            <select
              value={urgency}
              onChange={(e) => setUrgency(e.target.value)}
              aria-label="Filter by priority"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f4c5c] focus:outline-none"
            >
              <option value="">All Priorities</option>
              {URGENCY_LEVELS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          <div className="relative md:col-span-3">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, area, code..."
              aria-label="Search approved issues"
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-[#0f4c5c] focus:outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Filter by category"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f4c5c] focus:outline-none"
            >
              <option value="">All Categories</option>
              {REPORT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              aria-label="Filter by status"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f4c5c] focus:outline-none"
            >
              <option value="">All Statuses</option>
              {ISSUE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-end gap-2 md:col-span-2">
            <span className="text-xs font-medium text-slate-500">
              {issues.length} {issues.length === 1 ? 'issue' : 'issues'}
            </span>
            {(search || category || status || urgency || fromDate || toDate) && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategory('');
                  setStatus('');
                  setUrgency('');
                  setFromDate('');
                  setToDate('');
                  setSelectedId(null);
                }}
                className="text-xs font-semibold text-[#0f4c5c] hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Date range + DBSCAN Hotspot overlay toggle */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-medium text-slate-500">Date range:</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="From date"
              className="rounded-md border border-slate-300 px-2 py-1 text-xs"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label="To date"
              className="rounded-md border border-slate-300 px-2 py-1 text-xs"
            />
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={showHotspots}
              onChange={(e) => setShowHotspots(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#0f4c5c]"
            />
            <Target className="h-3.5 w-3.5 text-[#0f4c5c]" />
            DBSCAN Hotspots ({hotspots.length})
          </label>
        </div>

        {/* Category legend */}
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
            Legend:
          </span>
          {REPORT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory((prev) => (prev === cat ? '' : cat))}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition cursor-pointer ${
                category === cat
                  ? 'border-[#0f4c5c] bg-[#0f4c5c]/10 text-[#0f4c5c]'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: CATEGORY_META[cat].color }}
              />
              {cat}
            </button>
          ))}
        </div>
      </Card>

      {/* Live Map Analytics Strip */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <MapPin className="h-4 w-4 text-[#0f4c5c]" />
          <div className="text-xs">
            <p className="font-bold text-slate-900">
              {issues.filter((i) => i.status !== 'Resolved').length} Active /{' '}
              {issues.filter((i) => i.status === 'Resolved').length} Resolved
            </p>
            <p className="text-slate-500">Current filtered view</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <AlertTriangle className="h-4 w-4 text-orange-600" />
          <div className="text-xs">
            <p className="font-bold text-slate-900">
              {issues.filter((i) => i.urgency === 'High' || i.urgency === 'Critical').length} High/Critical
            </p>
            <p className="text-slate-500">Elevated priority pins</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <Target className="h-4 w-4 text-[#1e8a7e]" />
          <div className="text-xs">
            <p className="font-bold text-slate-900">
              {hotspots.length} Spatial Hotspot{hotspots.length === 1 ? '' : 's'}
            </p>
            <p className="text-slate-500">DBSCAN density clusters</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <div className="text-xs">
            <p className="font-bold text-slate-900">
              {hotspots[0]?.areaLabel || 'No hotspot yet'}
            </p>
            <p className="text-slate-500">Top concentrated zone</p>
          </div>
        </div>
      </div>

      {error && (
        <div className="mt-5">
          <ErrorBanner message={error} onRetry={loadIssues} />
        </div>
      )}

      {/* Main Content */}
      <div className="mt-6">
        {loading && issues.length === 0 ? (
          <LoadingSpinner label="Loading approved issues..." />
        ) : issues.length === 0 ? (
          <EmptyState
            title="No matching issues found"
            description="Try clearing your search terms or selecting a different category or status filter."
          />
        ) : viewMode === 'map' || viewMode === 'heatmap' ? (
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <IssueMapClient
                issues={issues}
                mode={viewMode === 'heatmap' ? 'heatmap' : 'markers'}
                hotspots={hotspots}
                showHotspots={showHotspots}
                selectedIssueId={selectedId}
                userLocation={userLocation}
                onSelectIssue={setSelectedId}
              />
            </div>
            <div className="flex max-h-[600px] flex-col gap-3 overflow-y-auto pr-1 lg:col-span-4">
              {issues.map((issue) => {
                const isSelected = selectedId === issue.id;
                return (
                  <Card
                    key={issue.id}
                    className={`p-4 transition cursor-pointer ${
                      isSelected ? 'border-[#0f4c5c] ring-2 ring-[#0f4c5c]/15' : 'hover:border-slate-300'
                    }`}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedId(issue.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') setSelectedId(issue.id);
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[#0f4c5c]">
                          {issue.issueCode}
                        </span>
                        <IssueStatusBadge status={issue.status} />
                      </div>
                      <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{issue.title}</h3>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <CategoryBadge category={issue.category} />
                        <UrgencyBadge urgency={issue.urgency} />
                      </div>
                      <p className="mt-2 flex items-center gap-1 text-xs text-slate-500">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{issue.areaLabel}</span>
                      </p>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                      <span className="text-slate-400">{formatRelativeTime(issue.createdAt)}</span>
                      <Link
                        href={`/issues/${issue.id}`}
                        className="font-semibold text-[#0f4c5c] hover:underline"
                      >
                        Details &rarr;
                      </Link>
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        ) : (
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
                  <h3 className="mt-2.5 text-base font-semibold text-slate-900 group-hover:text-[#0f4c5c]">
                    {issue.title}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 flex-1 text-sm text-slate-600">
                    {issue.description}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <CategoryBadge category={issue.category} />
                    <UrgencyBadge urgency={issue.urgency} />
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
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
    </div>
  );
}
