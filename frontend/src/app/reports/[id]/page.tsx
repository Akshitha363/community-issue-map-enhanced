'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Edit3, ExternalLink, MapPin, Shield, Trash2 } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { apiRequest } from '@/lib/api';
import { HistoryEntryDTO, ReportDTO } from '@/types';
import { Card } from '@/components/ui/Card';
import { CategoryBadge, ModerationStatusBadge, UrgencyBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorBanner, LoadingSpinner } from '@/components/ui/Feedback';
import { ProtectedPhoto } from '@/components/ui/ProtectedPhoto';
import { StatusTimeline } from '@/components/issues/StatusTimeline';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/ToastProvider';
import { formatDateTime } from '@/lib/format';

const MiniMapClient = dynamic(() => import('@/components/map/MiniMapClient'), { ssr: false });

function ReportDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { notify } = useToast();

  const [report, setReport] = useState<ReportDTO | null>(null);
  const [history, setHistory] = useState<HistoryEntryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!params?.id) return;
    let active = true;
    setLoading(true);
    apiRequest<{ report: ReportDTO; history: HistoryEntryDTO[] }>(`/reports/${params.id}`)
      .then((res) => {
        if (!active) return;
        setReport(res.data.report);
        setHistory(res.data.history);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load report details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params?.id]);

  const handleDelete = async () => {
    if (!report) return;
    setDeleting(true);
    try {
      await apiRequest(`/reports/${report.id}`, { method: 'DELETE' });
      notify('Pending report deleted.', 'success');
      router.push('/my-reports');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete report.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading report details..." />;
  if (error || !report) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorBanner message={error || 'Report not found.'} />
        <Link href="/my-reports" className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#0f4c5c] hover:underline">
          <ArrowLeft className="h-4 w-4" />
          Back to My Reports
        </Link>
      </div>
    );
  }

  const isOwner = user?.id === report.reporterId;
  const canEdit = isOwner && report.moderationStatus === 'Pending';
  const [lng, lat] = (report.privateLocation || report.publicLocation).coordinates;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          href={user?.role === 'moderator' ? '/moderator' : '/my-reports'}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0f4c5c]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {report.linkedIssueId && (
            <Link
              href={`/issues/${report.linkedIssueId}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              View Linked Public Issue
            </Link>
          )}
          {canEdit && (
            <>
              <Link
                href={`/reports/${report.id}/edit`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Report
              </Link>
              <Button variant="danger" size="sm" onClick={() => setConfirmOpen(true)}>
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <Card className="p-6">
            <div className="flex flex-wrap items-center gap-2">
              {report.reportCode && (
                <span className="font-mono text-xs font-semibold text-[#0f4c5c]">
                  {report.reportCode}
                </span>
              )}
              <ModerationStatusBadge status={report.moderationStatus} />
              <CategoryBadge category={report.category} />
              {report.subcategory && (
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-600">
                  {report.subcategory}
                </span>
              )}
              <UrgencyBadge urgency={report.urgency} />
            </div>
            <h1 className="mt-4 text-2xl font-bold text-slate-900">{report.title}</h1>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
              {report.description}
            </p>

            {report.photoUrl && (
              <div className="mt-5">
                <ProtectedPhoto
                  photoUrl={report.photoUrl}
                  alt={report.title}
                  className="max-h-96 w-full rounded-xl border border-slate-200 object-cover"
                />
              </div>
            )}

            {report.moderationRemarks && (
              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Moderation Remarks
                </p>
                <p className="mt-1 text-sm text-slate-800">{report.moderationRemarks}</p>
                {report.moderatedAt && (
                  <p className="mt-1 text-xs text-slate-500">
                    Reviewed {formatDateTime(report.moderatedAt)}
                    {report.moderatedBy?.name ? ` by ${report.moderatedBy.name}` : ''}
                  </p>
                )}
              </div>
            )}
          </Card>

          <Card className="p-6">
            <h2 className="mb-4 text-lg font-semibold text-slate-900">Report History</h2>
            <StatusTimeline entries={history} />
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-4">
          <Card className="p-5">
            <h2 className="text-sm font-semibold text-slate-900">Location (Authorized View)</h2>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0f4c5c]" />
              {report.approximateLocation}
            </p>
            <div className="mt-3">
              <MiniMapClient
                latitude={lat}
                longitude={lng}
                radiusMeters={report.approximateRadiusMeters}
                label={report.publicAreaLabel}
              />
            </div>
            <div className="mt-3 flex items-start gap-2 rounded-lg bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-600">
              <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0f4c5c]" />
              <span>
                Public view displays generalized label: <strong>{report.publicAreaLabel}</strong>{' '}
                (±{report.approximateRadiusMeters}m).
              </span>
            </div>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleDelete}
        title="Delete Pending Report"
        message="This will permanently delete your pending report and its uploaded photo. Continue?"
        confirmLabel="Delete Report"
        loading={deleting}
      />
    </div>
  );
}

export default function ReportDetailPage() {
  return (
    <ProtectedRoute>
      <ReportDetailContent />
    </ProtectedRoute>
  );
}
