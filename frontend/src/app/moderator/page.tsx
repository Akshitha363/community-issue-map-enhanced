'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CopyCheck,
  Eye,
  Flag,
  Layers,
  Search,
  ShieldCheck,
  Sparkles,
  XCircle
} from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { apiRequest } from '@/lib/api';
import { IssueDTO, ModerationStatsDTO, PaginationMeta, ReportCategory, ReportDTO, UrgencyLevel } from '@/types';
import { MODERATION_STATUSES, REPORT_CATEGORIES, URGENCY_LEVELS } from '@/lib/constants';
import { Card, StatCard } from '@/components/ui/Card';
import { CategoryBadge, ModerationStatusBadge, UrgencyBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorBanner, LoadingSpinner } from '@/components/ui/Feedback';
import { Pagination } from '@/components/ui/Pagination';
import { ProtectedPhoto } from '@/components/ui/ProtectedPhoto';
import { DistributionCharts } from '@/components/charts/StatsCharts';
import { useToast } from '@/components/ui/ToastProvider';
import { formatDateTime } from '@/lib/format';

interface DuplicateSuggestion {
  issueId: string;
  issueCode: string;
  title: string;
  category: string;
  status: string;
  areaLabel: string;
  distanceMeters: number;
  similarityScore: number;
  confidence: 'High' | 'Medium' | 'Low';
  reasons: string[];
}

interface AssistantDossier {
  summary: { text: string; method: string; note: string };
  categorySuggestion: { suggestedCategory: ReportCategory; confidence: number; matchedTerms: string[] };
  prioritySuggestion: { suggestedUrgency: UrgencyLevel; reasons: string[] };
  potentialDuplicates: DuplicateSuggestion[];
  checklist: { item: string; status: 'ok' | 'review' }[];
}

function ModeratorDashboardContent() {
  const { notify } = useToast();

  const [stats, setStats] = useState<ModerationStatsDTO | null>(null);
  const [reports, setReports] = useState<ReportDTO[]>([]);
  const [existingIssues, setExistingIssues] = useState<IssueDTO[]>([]);
  const [reopenQueue, setReopenQueue] = useState<
    { id: string; issueCode: string; title: string; areaLabel: string; reopenRequestedCount: number }[]
  >([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('Pending');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Review modal state
  const [activeReport, setActiveReport] = useState<ReportDTO | null>(null);
  const [suggestions, setSuggestions] = useState<DuplicateSuggestion[]>([]);
  const [assistant, setAssistant] = useState<AssistantDossier | null>(null);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [actionMode, setActionMode] = useState<'approve' | 'reject' | 'duplicate'>('approve');
  const [overrideCategory, setOverrideCategory] = useState<ReportCategory>('Pothole');
  const [overrideUrgency, setOverrideUrgency] = useState<UrgencyLevel>('Medium');
  const [remarks, setRemarks] = useState('');
  const [selectedIssueId, setSelectedIssueId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [queueRes, statsRes, issuesRes, reopenRes] = await Promise.all([
        apiRequest<ReportDTO[]>('/moderation/queue', {
          query: {
            page,
            limit: 12,
            status: statusFilter,
            search: search.trim() || undefined,
            category: categoryFilter || undefined,
            urgency: urgencyFilter || undefined
          }
        }),
        apiRequest<ModerationStatsDTO>('/stats/moderation'),
        apiRequest<IssueDTO[]>('/issues', { query: { limit: 50, sort: 'newest' } }),
        apiRequest<
          { id: string; issueCode: string; title: string; areaLabel: string; reopenRequestedCount: number }[]
        >('/moderation/reopen-requests').catch(() => ({ data: [] }))
      ]);
      setReports(queueRes.data);
      setPagination(queueRes.meta?.pagination || null);
      setStats(statsRes.data);
      setExistingIssues(issuesRes.data);
      setReopenQueue(reopenRes.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load moderation queue.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search, categoryFilter, urgencyFilter]);

  useEffect(() => {
    const t = window.setTimeout(loadData, 180);
    return () => window.clearTimeout(t);
  }, [loadData]);

  const openReviewModal = async (report: ReportDTO) => {
    setActiveReport(report);
    setActionMode('approve');
    setOverrideCategory(report.category);
    setOverrideUrgency(report.urgency);
    setRemarks('');
    setSelectedIssueId('');
    setSuggestions([]);
    setAssistant(null);
    if (report.moderationStatus === 'Pending') {
      setLoadingSuggestions(true);
      try {
        const res = await apiRequest<AssistantDossier>(
          `/moderation/reports/${report.id}/assistant`
        );
        setAssistant(res.data);
        setSuggestions(res.data.potentialDuplicates || []);
        if (res.data.potentialDuplicates?.length > 0) {
          setSelectedIssueId(res.data.potentialDuplicates[0].issueId);
        }
      } catch {
        setSuggestions([]);
      } finally {
        setLoadingSuggestions(false);
      }
    }
  };

  const handleReopenIssue = async (issueId: string, issueCode: string) => {
    try {
      await apiRequest(`/moderation/issues/${issueId}/reopen`, {
        method: 'POST',
        body: { reason: 'Reopened following resident verification feedback.' }
      });
      notify(`${issueCode} reopened and returned to Open queue.`, 'success');
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to reopen issue.', 'error');
    }
  };

  const handleToggleFlag = async (report: ReportDTO) => {
    try {
      const nextFlag = !report.isFlagged;
      await apiRequest(`/moderation/reports/${report.id}/flag`, {
        method: 'PATCH',
        body: {
          isFlagged: nextFlag,
          reason: nextFlag ? 'Flagged by moderator for closer review.' : undefined
        }
      });
      notify(nextFlag ? 'Report flagged for closer review.' : 'Flag removed.', 'success');
      setActiveReport((prev) => (prev && prev.id === report.id ? { ...prev, isFlagged: nextFlag } : prev));
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update flag.', 'error');
    }
  };

  const handleAction = async () => {
    if (!activeReport) return;
    if (actionMode === 'reject' && remarks.trim().length < 5) {
      notify('Please provide a rejection reason (at least 5 characters).', 'error');
      return;
    }
    if (actionMode === 'duplicate' && !selectedIssueId) {
      notify('Please select an existing public issue to link this duplicate to.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      if (actionMode === 'approve') {
        const res = await apiRequest<{ issue: { issueCode: string } }>(
          `/moderation/reports/${activeReport.id}/approve`,
          {
            method: 'POST',
            body: {
              remarks: remarks.trim() || undefined,
              category: overrideCategory !== activeReport.category ? overrideCategory : undefined,
              urgency: overrideUrgency !== activeReport.urgency ? overrideUrgency : undefined
            }
          }
        );
        notify(`Approved! Created public issue ${res.data.issue.issueCode}.`, 'success');
      } else if (actionMode === 'reject') {
        await apiRequest(`/moderation/reports/${activeReport.id}/reject`, {
          method: 'POST',
          body: { remarks: remarks.trim() }
        });
        notify('Report rejected and hidden from public map.', 'success');
      } else {
        const res = await apiRequest<{ issue: { issueCode: string } }>(
          `/moderation/reports/${activeReport.id}/duplicate`,
          {
            method: 'POST',
            body: { issueId: selectedIssueId, remarks: remarks.trim() || undefined }
          }
        );
        notify(`Marked as duplicate and linked to ${res.data.issue.issueCode}.`, 'success');
      }
      setActiveReport(null);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Moderation action failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0f4c5c]/10 px-3 py-1 text-xs font-semibold text-[#0f4c5c]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Moderator Workspace
        </span>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Moderation Queue &amp; Verification
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Review pending submissions, approve valid reports exactly once, reject out-of-scope
          entries, or link duplicate reports to an existing issue.
        </p>
      </div>

      {/* Summary cards */}
      {stats && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Pending Queue"
            value={stats.pending}
            accentClass="bg-amber-100 text-amber-700"
            icon={<Clock className="h-5 w-5" />}
          />
          <StatCard
            label="Approved"
            value={stats.approved}
            accentClass="bg-emerald-100 text-emerald-700"
            icon={<CheckCircle2 className="h-5 w-5" />}
          />
          <StatCard
            label="Duplicates Linked"
            value={stats.duplicate}
            accentClass="bg-purple-100 text-purple-700"
            icon={<Layers className="h-5 w-5" />}
          />
          <StatCard
            label="Rejected"
            value={stats.rejected}
            accentClass="bg-rose-100 text-rose-700"
            icon={<XCircle className="h-5 w-5" />}
          />
        </div>
      )}

      {stats && (
        <div className="mt-6">
          <DistributionCharts
            statusTitle="Reports by Moderation Outcome"
            statusData={stats.byModerationStatus}
            categoryTitle="Pending Reports by Category"
            categoryData={stats.pendingByCategory}
          />
        </div>
      )}

      {reopenQueue.length > 0 && (
        <Card className="mt-6 border-amber-300 bg-amber-50/50 p-5">
          <h2 className="text-sm font-semibold text-amber-900">
            Resident Reopen Requests ({reopenQueue.length})
          </h2>
          <p className="mt-0.5 text-xs text-amber-800">
            Neighbors reported these resolved issues may still exist. Residents cannot change status
            directly; moderator review is required to reopen.
          </p>
          <ul className="mt-3 space-y-2">
            {reopenQueue.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-[#0f4c5c]">{item.issueCode}</span>{' '}
                  <strong className="text-slate-900">{item.title}</strong> · {item.areaLabel} (
                  {item.reopenRequestedCount} request{item.reopenRequestedCount === 1 ? '' : 's'})
                </div>
                <Button size="sm" onClick={() => handleReopenIssue(item.id, item.issueCode)}>
                  Reopen Issue
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Status Tabs + Filters */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {MODERATION_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setPage(1);
                setStatusFilter(st);
              }}
              className={`rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#0f4c5c] text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Search queue..."
              aria-label="Search moderation queue"
              className="w-44 rounded-lg border border-slate-300 bg-white py-1.5 pr-2.5 pl-8 text-xs"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => {
              setPage(1);
              setCategoryFilter(e.target.value);
            }}
            aria-label="Filter queue by category"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="">All Categories</option>
            {REPORT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={urgencyFilter}
            onChange={(e) => {
              setPage(1);
              setUrgencyFilter(e.target.value);
            }}
            aria-label="Filter queue by urgency"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="">All Urgencies</option>
            {URGENCY_LEVELS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="mt-5">
          <ErrorBanner message={error} onRetry={loadData} />
        </div>
      )}

      {/* Reports list */}
      <div className="mt-5">
        {loading ? (
          <LoadingSpinner label="Loading moderation queue..." />
        ) : reports.length === 0 ? (
          <EmptyState
            title={`No ${statusFilter.toLowerCase()} reports`}
            description={
              statusFilter === 'Pending'
                ? 'All caught up! Every submitted report has been reviewed.'
                : `No reports currently have status "${statusFilter}".`
            }
          />
        ) : (
          <>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Report</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Urgency</th>
                      <th className="px-4 py-3">Reporter</th>
                      <th className="px-4 py-3">Submitted</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reports.map((report) => (
                      <tr key={report.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2 font-semibold text-slate-900">
                            <span>{report.title}</span>
                            {report.isFlagged && (
                              <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                                <Flag className="h-2.5 w-2.5" />
                                Flagged
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500">
                            {report.approximateLocation}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <CategoryBadge category={report.category} />
                        </td>
                        <td className="px-4 py-3.5">
                          <UrgencyBadge urgency={report.urgency} />
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          {report.reporterName || 'Resident'}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-500">
                          {formatDateTime(report.createdAt)}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <Button
                            size="sm"
                            variant={report.moderationStatus === 'Pending' ? 'primary' : 'secondary'}
                            onClick={() => openReviewModal(report)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            {report.moderationStatus === 'Pending' ? 'Review' : 'Inspect'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <Pagination pagination={pagination} onPageChange={setPage} />
          </>
        )}
      </div>

      {/* Review Modal */}
      <Modal
        open={Boolean(activeReport)}
        onClose={() => setActiveReport(null)}
        title={activeReport?.title || 'Review Report'}
        description={
          activeReport
            ? `${activeReport.category} · ${activeReport.approximateLocation}`
            : undefined
        }
        size="lg"
      >
        {activeReport && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <ModerationStatusBadge status={activeReport.moderationStatus} />
                <CategoryBadge category={activeReport.category} />
                <UrgencyBadge urgency={activeReport.urgency} />
                {activeReport.isSensitiveLocation && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 border border-slate-200">
                    Sensitive location masking enabled
                  </span>
                )}
              </div>
              <Button
                size="sm"
                variant={activeReport.isFlagged ? 'danger' : 'secondary'}
                onClick={() => handleToggleFlag(activeReport)}
              >
                <Flag className="h-3.5 w-3.5" />
                {activeReport.isFlagged ? 'Unflag' : 'Flag'}
              </Button>
            </div>

            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
              {activeReport.description}
            </p>

            {activeReport.aiSummary && activeReport.aiSummary !== activeReport.description && (
              <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-3 text-xs text-teal-900">
                <p className="font-semibold uppercase tracking-wide text-teal-800">
                  Automated Summary (Extractive — Original Preserved Above)
                </p>
                <p className="mt-1 leading-relaxed">{activeReport.aiSummary}</p>
              </div>
            )}

            {activeReport.photoUrl && (
              <ProtectedPhoto
                photoUrl={activeReport.photoUrl}
                alt={activeReport.title}
                className="max-h-72 w-full rounded-xl border border-slate-200 object-cover"
              />
            )}

            {assistant && activeReport.moderationStatus === 'Pending' && (
              <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-[#0f4c5c]">
                  <Sparkles className="h-4 w-4 text-[#1e8a7e]" />
                  Moderator Assistant (Explainable NLP &amp; Proximity Checks)
                </div>
                <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg border border-teal-200/70 bg-white p-2.5">
                    <span className="text-slate-500">Suggested category:</span>{' '}
                    <strong className="text-slate-900">
                      {assistant.categorySuggestion.suggestedCategory}
                    </strong>{' '}
                    ({assistant.categorySuggestion.confidence}%)
                  </div>
                  <div className="rounded-lg border border-teal-200/70 bg-white p-2.5">
                    <span className="text-slate-500">Suggested priority:</span>{' '}
                    <strong className="text-slate-900">
                      {assistant.prioritySuggestion.suggestedUrgency}
                    </strong>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {assistant.prioritySuggestion.reasons.slice(0, 2).join(' · ')}
                    </p>
                  </div>
                </div>
                <ul className="mt-2.5 space-y-1">
                  {assistant.checklist.map((c) => (
                    <li key={c.item} className="flex items-start gap-1.5 text-[11px] text-slate-700">
                      <span
                        className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                          c.status === 'ok' ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                      <span>{c.item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {activeReport.moderationStatus === 'Pending' ? (
              <div className="space-y-4 border-t border-slate-200 pt-4">
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setActionMode('approve')}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                      actionMode === 'approve'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <CheckCircle2 className="mx-auto mb-1 h-4 w-4" />
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => setActionMode('duplicate')}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                      actionMode === 'duplicate'
                        ? 'border-purple-600 bg-purple-50 text-purple-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <CopyCheck className="mx-auto mb-1 h-4 w-4" />
                    Mark Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => setActionMode('reject')}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                      actionMode === 'reject'
                        ? 'border-rose-600 bg-rose-50 text-rose-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <XCircle className="mx-auto mb-1 h-4 w-4" />
                    Reject
                  </button>
                </div>

                {actionMode === 'approve' && (
                  <div className="grid gap-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="ovrCat" className="block text-xs font-semibold text-emerald-900">
                        Final category (adjust if needed)
                      </label>
                      <select
                        id="ovrCat"
                        value={overrideCategory}
                        onChange={(e) => setOverrideCategory(e.target.value as ReportCategory)}
                        className="mt-1 w-full rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        {REPORT_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="ovrUrg" className="block text-xs font-semibold text-emerald-900">
                        Final priority (adjust if needed)
                      </label>
                      <select
                        id="ovrUrg"
                        value={overrideUrgency}
                        onChange={(e) => setOverrideUrgency(e.target.value as UrgencyLevel)}
                        className="mt-1 w-full rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        {URGENCY_LEVELS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {actionMode === 'duplicate' && (
                  <div className="space-y-3 rounded-xl border border-purple-200 bg-purple-50/50 p-4">
                    <div>
                      <p className="text-xs font-semibold text-purple-900">
                        Suggested Potential Duplicates
                      </p>
                      {loadingSuggestions ? (
                        <p className="mt-1 text-xs text-purple-700">Analyzing nearby issues...</p>
                      ) : suggestions.length === 0 ? (
                        <p className="mt-1 text-xs text-slate-600">
                          No automatic matches found. You can still select an existing issue below.
                        </p>
                      ) : (
                        <div className="mt-2 space-y-2">
                          {suggestions.map((s) => (
                            <button
                              key={s.issueId}
                              type="button"
                              onClick={() => setSelectedIssueId(s.issueId)}
                              className={`w-full rounded-lg border p-2.5 text-left text-xs transition cursor-pointer ${
                                selectedIssueId === s.issueId
                                  ? 'border-purple-600 bg-white shadow-sm'
                                  : 'border-purple-200 bg-white/70 hover:bg-white'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-slate-900">
                                  {s.issueCode}: {s.title}
                                </span>
                                <span className="rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-bold text-purple-800">
                                  {s.confidence} ({s.similarityScore}%)
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                {s.reasons.join(' · ')} · {s.status}
                              </p>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="dupIssue"
                        className="block text-xs font-semibold text-purple-900"
                      >
                        Link to existing issue
                      </label>
                      <select
                        id="dupIssue"
                        value={selectedIssueId}
                        onChange={(e) => setSelectedIssueId(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-purple-300 bg-white px-3 py-2 text-sm text-slate-900"
                      >
                        <option value="">Select an existing approved issue...</option>
                        {existingIssues.map((iss) => (
                          <option key={iss.id} value={iss.id}>
                            {iss.issueCode} — {iss.title} ({iss.status})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="modRemarks" className="block text-xs font-semibold text-slate-700">
                    Moderation remarks{' '}
                    {actionMode === 'reject' && <span className="text-rose-500">*</span>}
                  </label>
                  <textarea
                    id="modRemarks"
                    rows={3}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder={
                      actionMode === 'reject'
                        ? 'Explain why this report cannot be approved...'
                        : 'Optional notes for the resident and coordinator...'
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0f4c5c] focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setActiveReport(null)}>
                    Cancel
                  </Button>
                  <Button
                    variant={actionMode === 'reject' ? 'danger' : 'primary'}
                    loading={submitting}
                    onClick={handleAction}
                  >
                    {actionMode === 'approve'
                      ? 'Approve & Create Issue'
                      : actionMode === 'duplicate'
                        ? 'Link as Duplicate'
                        : 'Reject Report'}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                <p>
                  <strong>Moderation outcome:</strong> {activeReport.moderationStatus}
                </p>
                {activeReport.moderationRemarks && (
                  <p className="mt-1">{activeReport.moderationRemarks}</p>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function ModeratorPage() {
  return (
    <ProtectedRoute roles={['moderator']}>
      <ModeratorDashboardContent />
    </ProtectedRoute>
  );
}
