'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Bell,
  Calendar,
  CheckCircle2,
  Layers,
  MapPin,
  Shield,
  ThumbsDown,
  ThumbsUp,
  UserCheck
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/ToastProvider';
import { Button } from '@/components/ui/Button';
import { HistoryEntryDTO, IssueDTO } from '@/types';
import { Card } from '@/components/ui/Card';
import { CategoryBadge, IssueStatusBadge, UrgencyBadge } from '@/components/ui/Badge';
import { ErrorBanner, LoadingSpinner } from '@/components/ui/Feedback';
import { StatusTimeline } from '@/components/issues/StatusTimeline';
import { assetUrl, formatDateTime } from '@/lib/format';

const MiniMapClient = dynamic(() => import('@/components/map/MiniMapClient'), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-xs text-slate-500">
      Loading approximate zone map...
    </div>
  )
});

export default function IssueDetailPage() {
  const params = useParams<{ id: string }>();
  const { user } = useAuth();
  const { notify } = useToast();
  const [issue, setIssue] = useState<IssueDTO | null>(null);
  const [history, setHistory] = useState<HistoryEntryDTO[]>([]);
  const [historySummary, setHistorySummary] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [followState, setFollowState] = useState({ followerCount: 0, isFollowing: false });
  const [feedback, setFeedback] = useState<{
    totalResponses: number;
    confirmedCount: number;
    stillExistsCount: number;
    myFeedback: { verdict: 'CONFIRMED_RESOLVED' | 'STILL_EXISTS'; comment: string } | null;
  } | null>(null);
  const [fbComment, setFbComment] = useState('');
  const [requestReopen, setRequestReopen] = useState(false);
  const [savingFb, setSavingFb] = useState(false);

  useEffect(() => {
    if (!params?.id) return;
    let active = true;
    setLoading(true);
    Promise.all([
      apiRequest<{ issue: IssueDTO; history: HistoryEntryDTO[]; historySummary?: string }>(`/issues/${params.id}`),
      apiRequest<{ followerCount: number; isFollowing: boolean }>(`/community/issues/${params.id}/follow`),
      apiRequest<{
        totalResponses: number;
        confirmedCount: number;
        stillExistsCount: number;
        myFeedback: { verdict: 'CONFIRMED_RESOLVED' | 'STILL_EXISTS'; comment: string } | null;
      }>(`/community/issues/${params.id}/feedback`)
    ])
      .then(([issueRes, folRes, fbRes]) => {
        if (!active) return;
        setIssue(issueRes.data.issue);
        setHistory(issueRes.data.history);
        setHistorySummary(issueRes.data.historySummary || '');
        setFollowState(folRes.data);
        setFeedback(fbRes.data);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load issue details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params?.id]);

  const handleToggleFollow = async () => {
    if (!user) {
      notify('Please sign in to follow issues for status updates.', 'info');
      return;
    }
    try {
      const res = await apiRequest<{ followerCount: number; isFollowing: boolean }>(
        `/community/issues/${params.id}/follow`,
        { method: 'POST' }
      );
      setFollowState(res.data);
      notify(res.data.isFollowing ? 'Following issue updates.' : 'Unfollowed issue.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update follow state.', 'error');
    }
  };

  const handleSubmitFeedback = async (verdict: 'CONFIRMED_RESOLVED' | 'STILL_EXISTS') => {
    if (!user) {
      notify('Please sign in to submit resolution confirmation feedback.', 'info');
      return;
    }
    setSavingFb(true);
    try {
      const res = await apiRequest<{
        totalResponses: number;
        confirmedCount: number;
        stillExistsCount: number;
        myFeedback: { verdict: 'CONFIRMED_RESOLVED' | 'STILL_EXISTS'; comment: string } | null;
      }>(`/community/issues/${params.id}/feedback`, {
        method: 'POST',
        body: {
          verdict,
          comment: fbComment.trim() || undefined,
          requestReopen: verdict === 'STILL_EXISTS' ? requestReopen : false,
          reopenReason: verdict === 'STILL_EXISTS' && requestReopen ? fbComment.trim() || undefined : undefined
        }
      });
      setFeedback(res.data);
      setFbComment('');
      setRequestReopen(false);
      notify('Thank you — your feedback has been recorded.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save feedback.', 'error');
    } finally {
      setSavingFb(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading issue details..." />;

  if (error || !issue) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorBanner message={error || 'Issue not found.'} />
        <Link
          href="/map"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#0f4c5c] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Issue Map
        </Link>
      </div>
    );
  }

  const [lng, lat] = issue.location.coordinates;
  const fullPhotoUrl = assetUrl(issue.photoUrl);
  const fullResolutionPhotoUrl = assetUrl(issue.resolutionPhotoUrl);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/map"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0f4c5c]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Issue Map
        </Link>
        <div className="flex items-center gap-2.5">
          <Button
            size="sm"
            variant={followState.isFollowing ? 'primary' : 'secondary'}
            onClick={handleToggleFollow}
          >
            <Bell className="h-3.5 w-3.5" />
            {followState.isFollowing ? 'Following' : 'Follow'} ({followState.followerCount})
          </Button>
          <span className="font-mono text-xs font-semibold text-[#0f4c5c]">{issue.issueCode}</span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <Card className="p-6">
            <div className="flex flex-wrap items-center gap-2">
              <IssueStatusBadge status={issue.status} />
              <CategoryBadge category={issue.category} />
              <UrgencyBadge urgency={issue.urgency} />
              {issue.isEscalated && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 border border-amber-300">
                  ESCALATED
                </span>
              )}
              {issue.duplicateCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-xs font-medium text-purple-700">
                  <Layers className="h-3.5 w-3.5" />
                  {issue.duplicateCount} linked duplicate{' '}
                  {issue.duplicateCount === 1 ? 'report' : 'reports'}
                </span>
              )}
            </div>

            <h1 className="mt-4 text-2xl font-bold text-slate-900">{issue.title}</h1>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
              {issue.description}
            </p>

            {(fullPhotoUrl || fullResolutionPhotoUrl) && (
              <div className={`mt-5 grid gap-4 ${fullPhotoUrl && fullResolutionPhotoUrl ? 'sm:grid-cols-2' : ''}`}>
                {fullPhotoUrl && (
                  <div>
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Reported Photo (Before)
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={fullPhotoUrl}
                      alt={issue.title}
                      className="max-h-80 w-full rounded-xl border border-slate-200 object-cover"
                    />
                  </div>
                )}
                {fullResolutionPhotoUrl && (
                  <div>
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-700">
                      Resolution Evidence (After)
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={fullResolutionPhotoUrl}
                      alt={`Resolution evidence for ${issue.title}`}
                      className="max-h-80 w-full rounded-xl border border-emerald-200 object-cover"
                    />
                  </div>
                )}
              </div>
            )}

            {issue.resolutionNotes && (
              <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Resolution Notes
                </div>
                <p className="mt-1.5 text-sm text-emerald-800">{issue.resolutionNotes}</p>
                {issue.resolvedAt && (
                  <p className="mt-1 text-xs text-emerald-700">
                    Resolved on {formatDateTime(issue.resolvedAt)}
                  </p>
                )}
              </div>
            )}

            {issue.latestRemarks && issue.status !== 'Resolved' && (
              <div className="mt-5 rounded-xl border border-sky-200 bg-sky-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-sky-800">
                  Latest Coordinator Remark
                </p>
                <p className="mt-1 text-sm text-sky-900">{issue.latestRemarks}</p>
              </div>
            )}
          </Card>

          {issue.status === 'Resolved' && feedback && (
            <Card className="p-6">
              <h2 className="text-lg font-semibold text-slate-900">
                Community Resolution Confirmation
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Feedback helps coordinators verify completed repairs without directly altering
                official issue status.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3 text-center">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <p className="text-xl font-bold text-emerald-700">{feedback.confirmedCount}</p>
                  <p className="text-xs text-emerald-800">Confirmed resolved</p>
                </div>
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
                  <p className="text-xl font-bold text-rose-700">{feedback.stillExistsCount}</p>
                  <p className="text-xs text-rose-800">Reported still exists</p>
                </div>
              </div>
              <div className="mt-4 space-y-3">
                <input
                  type="text"
                  value={fbComment}
                  onChange={(e) => setFbComment(e.target.value)}
                  placeholder="Optional observation comment..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={requestReopen}
                    onChange={(e) => setRequestReopen(e.target.checked)}
                    className="accent-rose-600"
                  />
                  Request moderator review to reopen if problem still exists
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="accent"
                    loading={savingFb}
                    onClick={() => handleSubmitFeedback('CONFIRMED_RESOLVED')}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                    Looks Resolved
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    loading={savingFb}
                    onClick={() => handleSubmitFeedback('STILL_EXISTS')}
                  >
                    <ThumbsDown className="h-3.5 w-3.5" />
                    Still Exists
                  </Button>
                </div>
                {feedback.myFeedback && (
                  <p className="text-xs text-slate-500">
                    Your recorded verdict:{' '}
                    <strong>
                      {feedback.myFeedback.verdict === 'CONFIRMED_RESOLVED'
                        ? 'Confirmed Resolved'
                        : 'Still Exists'}
                    </strong>
                  </p>
                )}
              </div>
            </Card>
          )}

          <Card className="p-6">
            <h2 className="mb-2 text-lg font-semibold text-slate-900">Status History</h2>
            {historySummary && (
              <p className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <strong>Summary:</strong> {historySummary}
              </p>
            )}
            <StatusTimeline entries={history} />
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-4">
          <Card className="p-5">
            <h2 className="text-sm font-semibold text-slate-900">Approximate Location</h2>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0f4c5c]" />
              {issue.areaLabel}
            </p>
            <div className="mt-3">
              <MiniMapClient
                latitude={lat}
                longitude={lng}
                radiusMeters={issue.approximateRadiusMeters}
                label={issue.areaLabel}
              />
            </div>
            <div className="mt-3 flex items-start gap-2 rounded-lg bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-600">
              <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0f4c5c]" />
              <span>
                Coordinates are generalized to an approximate ±{issue.approximateRadiusMeters}m
                zone to protect reporter privacy.
              </span>
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-slate-900">Issue Metadata</h2>
            <dl className="mt-3 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
                <dt className="flex items-center gap-1.5 text-slate-500">
                  <Calendar className="h-3.5 w-3.5" />
                  Approved
                </dt>
                <dd className="text-right font-medium text-slate-900">
                  {formatDateTime(issue.approvedAt)}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
                <dt className="flex items-center gap-1.5 text-slate-500">
                  <UserCheck className="h-3.5 w-3.5" />
                  Assigned Coordinator
                </dt>
                <dd className="text-right font-medium text-slate-900">
                  {issue.assignedTo?.name || 'Unassigned'}
                  {issue.department && (
                    <div className="text-[11px] font-normal text-slate-500">{issue.department}</div>
                  )}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-2">
                <dt className="text-slate-500">Last Updated</dt>
                <dd className="text-right font-medium text-slate-900">
                  {formatDateTime(issue.updatedAt)}
                </dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}
