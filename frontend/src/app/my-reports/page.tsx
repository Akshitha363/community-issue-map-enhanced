'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  FileText,
  Layers,
  PlusCircle,
  Trash2,
  XCircle
} from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { apiRequest } from '@/lib/api';
import { PaginationMeta, ReportDTO } from '@/types';
import { MODERATION_STATUSES } from '@/lib/constants';
import { Card, StatCard } from '@/components/ui/Card';
import { CategoryBadge, ModerationStatusBadge, UrgencyBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState, ErrorBanner, LoadingSpinner } from '@/components/ui/Feedback';
import { Pagination } from '@/components/ui/Pagination';
import { useToast } from '@/components/ui/ToastProvider';
import { formatDate } from '@/lib/format';

function MyReportsDashboard() {
  const { notify } = useToast();
  const [reports, setReports] = useState<ReportDTO[]>([]);
  const [allCounts, setAllCounts] = useState({ total: 0, pending: 0, approved: 0, rejected: 0 });
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ReportDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [filteredRes, allRes] = await Promise.all([
        apiRequest<ReportDTO[]>('/reports/mine', {
          query: { page, limit: 10, status: statusFilter || undefined }
        }),
        apiRequest<ReportDTO[]>('/reports/mine', { query: { limit: 50 } })
      ]);
      setReports(filteredRes.data);
      setPagination(filteredRes.meta?.pagination || null);

      const summary = allRes.data;
      setAllCounts({
        total: allRes.meta?.pagination?.total ?? summary.length,
        pending: summary.filter((r) => r.moderationStatus === 'Pending').length,
        approved: summary.filter((r) => r.moderationStatus === 'Approved').length,
        rejected: summary.filter((r) => r.moderationStatus === 'Rejected').length
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your reports.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/reports/${deleteTarget.id}`, { method: 'DELETE' });
      notify('Pending report deleted.', 'success');
      setDeleteTarget(null);
      loadReports();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete report.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            My Reports Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track moderation decisions, view linked public issues, and edit or delete eligible
            pending reports.
          </p>
        </div>
        <Link
          href="/submit"
          className="inline-flex items-center gap-2 rounded-lg bg-[#0f4c5c] px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-[#0a3540]"
        >
          <PlusCircle className="h-4 w-4" />
          New Report
        </Link>
      </div>

      {/* Summary cards */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Submitted"
          value={allCounts.total}
          icon={<FileText className="h-5 w-5" />}
        />
        <StatCard
          label="Pending Review"
          value={allCounts.pending}
          accentClass="bg-amber-100 text-amber-700"
          icon={<Clock className="h-5 w-5" />}
        />
        <StatCard
          label="Approved"
          value={allCounts.approved}
          accentClass="bg-emerald-100 text-emerald-700"
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <StatCard
          label="Rejected"
          value={allCounts.rejected}
          accentClass="bg-rose-100 text-rose-700"
          icon={<XCircle className="h-5 w-5" />}
        />
      </div>

      {/* Status tabs */}
      <div className="mt-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setPage(1);
            setStatusFilter('');
          }}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
            statusFilter === ''
              ? 'bg-[#0f4c5c] text-white'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          All
        </button>
        {MODERATION_STATUSES.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => {
              setPage(1);
              setStatusFilter(st);
            }}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              statusFilter === st
                ? 'bg-[#0f4c5c] text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {error && (
        <div className="mt-5">
          <ErrorBanner message={error} onRetry={loadReports} />
        </div>
      )}

      <div className="mt-5">
        {loading ? (
          <LoadingSpinner label="Loading your submitted reports..." />
        ) : reports.length === 0 ? (
          <EmptyState
            title="No reports found"
            description="You have not submitted any reports matching this filter yet."
            action={
              <Link
                href="/submit"
                className="inline-flex items-center gap-2 rounded-lg bg-[#0f4c5c] px-4 py-2 text-sm font-medium text-white hover:bg-[#0a3540]"
              >
                <PlusCircle className="h-4 w-4" />
                Submit your first report
              </Link>
            }
          />
        ) : (
          <>
            <div className="space-y-3">
              {reports.map((report) => {
                const isPending = report.moderationStatus === 'Pending';
                return (
                  <Card key={report.id} className="p-5">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <ModerationStatusBadge status={report.moderationStatus} />
                          <CategoryBadge category={report.category} />
                          <UrgencyBadge urgency={report.urgency} />
                          <span className="text-xs text-slate-400">
                            Submitted {formatDate(report.createdAt)}
                          </span>
                        </div>
                        <Link
                          href={`/reports/${report.id}`}
                          className="mt-2 block text-base font-semibold text-slate-900 hover:text-[#0f4c5c]"
                        >
                          {report.title}
                        </Link>
                        <p className="mt-1 line-clamp-2 text-sm text-slate-600">
                          {report.description}
                        </p>
                        {report.moderationRemarks && (
                          <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700 border border-slate-200">
                            <strong>Moderator note:</strong> {report.moderationRemarks}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Link
                          href={`/reports/${report.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          View Details
                        </Link>
                        {report.linkedIssueId && (
                          <Link
                            href={`/issues/${report.linkedIssueId}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            {report.moderationStatus === 'Duplicate' ? (
                              <Layers className="h-3.5 w-3.5" />
                            ) : (
                              <ExternalLink className="h-3.5 w-3.5" />
                            )}
                            Public Issue
                          </Link>
                        )}
                        {isPending && (
                          <>
                            <Link
                              href={`/reports/${report.id}/edit`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </Link>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => setDeleteTarget(report)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
            <Pagination pagination={pagination} onPageChange={setPage} />
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Pending Report"
        message={`Are you sure you want to permanently delete "${deleteTarget?.title}"? This action cannot be undone.`}
        confirmLabel="Delete Report"
        loading={deleting}
      />
    </div>
  );
}

export default function MyReportsPage() {
  return (
    <ProtectedRoute>
      <MyReportsDashboard />
    </ProtectedRoute>
  );
}
