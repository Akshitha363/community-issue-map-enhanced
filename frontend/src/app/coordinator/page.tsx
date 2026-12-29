'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Search,
  UserCheck,
  Wrench
} from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { apiRequest } from '@/lib/api';
import { IssueDTO, IssueStatus, PaginationMeta, PublicStatsDTO, UserProfile } from '@/types';
import { DEPARTMENTS, ISSUE_STATUSES, REPORT_CATEGORIES, URGENCY_LEVELS } from '@/lib/constants';
import { Card, StatCard } from '@/components/ui/Card';
import { CategoryBadge, IssueStatusBadge, UrgencyBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorBanner, LoadingSpinner } from '@/components/ui/Feedback';
import { Pagination } from '@/components/ui/Pagination';
import { DistributionCharts } from '@/components/charts/StatsCharts';
import { useToast } from '@/components/ui/ToastProvider';
import { formatDate } from '@/lib/format';

function CoordinatorDashboardContent() {
  const { notify } = useToast();

  const [stats, setStats] = useState<PublicStatsDTO | null>(null);
  const [issues, setIssues] = useState<IssueDTO[]>([]);
  const [coordinators, setCoordinators] = useState<UserProfile[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [urgency, setUrgency] = useState('');
  const [area, setArea] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Assign modal
  const [assignTarget, setAssignTarget] = useState<IssueDTO | null>(null);
  const [selectedCoordinator, setSelectedCoordinator] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('');
  const [assignRemarks, setAssignRemarks] = useState('');
  const [savingAssign, setSavingAssign] = useState(false);

  // Escalate modal
  const [escalateTarget, setEscalateTarget] = useState<IssueDTO | null>(null);
  const [escalateReason, setEscalateReason] = useState('');
  const [savingEscalate, setSavingEscalate] = useState(false);

  // Status update modal
  const [statusTarget, setStatusTarget] = useState<IssueDTO | null>(null);
  const [nextStatus, setNextStatus] = useState<IssueStatus>('In Progress');
  const [statusRemarks, setStatusRemarks] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [estimatedDate, setEstimatedDate] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [savingStatus, setSavingStatus] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [issuesRes, statsRes, coordsRes] = await Promise.all([
        apiRequest<IssueDTO[]>('/issues', {
          query: {
            page,
            limit: 12,
            search: search.trim() || undefined,
            category: category || undefined,
            status: status || undefined,
            urgency: urgency || undefined,
            area: area.trim() || undefined,
            assignedTo: assignedTo || undefined,
            overdueOnly: overdueOnly ? 'true' : undefined,
            sort: 'urgency'
          }
        }),
        apiRequest<PublicStatsDTO>('/stats/public'),
        apiRequest<UserProfile[]>('/auth/coordinators')
      ]);
      setIssues(issuesRes.data);
      setPagination(issuesRes.meta?.pagination || null);
      setStats(statsRes.data);
      setCoordinators(coordsRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load coordinator dashboard.');
    } finally {
      setLoading(false);
    }
  }, [page, search, category, status, urgency, area, assignedTo, overdueOnly]);

  useEffect(() => {
    const t = window.setTimeout(loadData, 180);
    return () => window.clearTimeout(t);
  }, [loadData]);

  const openAssignModal = (issue: IssueDTO) => {
    setAssignTarget(issue);
    setSelectedCoordinator(issue.assignedTo?.id || coordinators[0]?.id || '');
    setSelectedDepartment(issue.department || DEPARTMENTS[0]);
    setAssignRemarks('');
  };

  const handleAssignSubmit = async () => {
    if (!assignTarget || !selectedCoordinator) return;
    setSavingAssign(true);
    try {
      await apiRequest(`/issues/${assignTarget.id}/assign`, {
        method: 'POST',
        body: {
          assigneeId: selectedCoordinator,
          department: selectedDepartment || undefined,
          remarks: assignRemarks.trim() || undefined
        }
      });
      notify(`Assignment updated for ${assignTarget.issueCode}.`, 'success');
      setAssignTarget(null);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to assign issue.', 'error');
    } finally {
      setSavingAssign(false);
    }
  };

  const handleEscalateSubmit = async () => {
    if (!escalateTarget || escalateReason.trim().length < 5) {
      notify('Please enter an escalation reason (at least 5 characters).', 'error');
      return;
    }
    setSavingEscalate(true);
    try {
      await apiRequest(`/issues/${escalateTarget.id}/escalate`, {
        method: 'POST',
        body: { reason: escalateReason.trim() }
      });
      notify(`${escalateTarget.issueCode} escalated for expedited attention.`, 'success');
      setEscalateTarget(null);
      setEscalateReason('');
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to escalate issue.', 'error');
    } finally {
      setSavingEscalate(false);
    }
  };

  const openStatusModal = (issue: IssueDTO) => {
    setStatusTarget(issue);
    setNextStatus(issue.allowedNextStatuses[0] || issue.status);
    setStatusRemarks('');
    setResolutionNotes('');
    setEstimatedDate(
      issue.estimatedCompletionDate ? issue.estimatedCompletionDate.slice(0, 10) : ''
    );
    setEvidenceFile(null);
  };

  const handleStatusSubmit = async () => {
    if (!statusTarget) return;
    setSavingStatus(true);
    try {
      await apiRequest(`/issues/${statusTarget.id}/status`, {
        method: 'PATCH',
        body: {
          status: nextStatus,
          remarks: statusRemarks.trim() || undefined,
          resolutionNotes: nextStatus === 'Resolved' ? resolutionNotes.trim() || undefined : undefined,
          estimatedCompletionDate:
            nextStatus !== 'Resolved' && estimatedDate
              ? new Date(`${estimatedDate}T23:59:59.000Z`).toISOString()
              : undefined
        }
      });
      if (nextStatus === 'Resolved' && evidenceFile) {
        const fd = new FormData();
        fd.append('photo', evidenceFile);
        if (resolutionNotes.trim()) fd.append('notes', resolutionNotes.trim());
        await apiRequest(`/issues/${statusTarget.id}/resolution-evidence`, {
          method: 'POST',
          body: fd,
          isFormData: true
        });
      }
      notify(`${statusTarget.issueCode} moved to ${nextStatus}.`, 'success');
      setStatusTarget(null);
      loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    } finally {
      setSavingStatus(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1e8a7e]/10 px-3 py-1 text-xs font-semibold text-[#1e8a7e]">
          <Wrench className="h-3.5 w-3.5" />
          Civic Coordinator Workspace
        </span>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Approved Issues &amp; Resolution Workflow
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Assign coordinators and progress approved issues through Open &rarr; Assigned &rarr; In
          Progress &rarr; Resolved with full audit logging.
        </p>
      </div>

      {stats && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Open (Unassigned)"
            value={stats.openIssues}
            accentClass="bg-blue-100 text-blue-700"
            icon={<ClipboardList className="h-5 w-5" />}
          />
          <StatCard
            label="Assigned"
            value={stats.assignedIssues}
            accentClass="bg-indigo-100 text-indigo-700"
            icon={<UserCheck className="h-5 w-5" />}
          />
          <StatCard
            label="In Progress"
            value={stats.inProgressIssues}
            accentClass="bg-amber-100 text-amber-700"
            icon={<Wrench className="h-5 w-5" />}
          />
          <StatCard
            label="Resolved"
            value={stats.resolvedIssues}
            hint={`${stats.resolutionRate}% resolution rate`}
            accentClass="bg-emerald-100 text-emerald-700"
            icon={<CheckCircle2 className="h-5 w-5" />}
          />
        </div>
      )}

      {stats && (
        <div className="mt-6">
          <DistributionCharts
            statusTitle="Issues by Workflow Status"
            statusData={stats.byStatus}
            categoryTitle="Approved Issues by Category"
            categoryData={stats.byCategory}
          />
        </div>
      )}

      {/* Filters */}
      <Card className="mt-6 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Search issues..."
              aria-label="Search coordinator issues"
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-[#0f4c5c] focus:outline-none"
            />
          </div>
          <select
            value={category}
            onChange={(e) => {
              setPage(1);
              setCategory(e.target.value);
            }}
            aria-label="Filter by category"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
            aria-label="Filter by status"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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
            onChange={(e) => {
              setPage(1);
              setUrgency(e.target.value);
            }}
            aria-label="Filter by urgency"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Urgencies</option>
            {URGENCY_LEVELS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={area}
            onChange={(e) => {
              setPage(1);
              setArea(e.target.value);
            }}
            placeholder="Filter by area..."
            aria-label="Filter by area"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={assignedTo}
            onChange={(e) => {
              setPage(1);
              setAssignedTo(e.target.value);
            }}
            aria-label="Filter by assignment"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Assignments</option>
            <option value="me">Assigned to me</option>
            <option value="unassigned">Unassigned</option>
            {coordinators.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-3 flex items-center justify-end border-t border-slate-100 pt-2.5">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => {
                setPage(1);
                setOverdueOnly(e.target.checked);
              }}
              className="accent-rose-600"
            />
            Show overdue issues only
          </label>
        </div>
      </Card>

      {error && (
        <div className="mt-5">
          <ErrorBanner message={error} onRetry={loadData} />
        </div>
      )}

      {/* Table */}
      <div className="mt-6">
        {loading ? (
          <LoadingSpinner label="Loading approved issues..." />
        ) : issues.length === 0 ? (
          <EmptyState
            title="No issues match your filters"
            description="Adjust your filters to view assigned or unassigned approved issues."
          />
        ) : (
          <>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Issue</th>
                      <th className="px-4 py-3">Category &amp; Urgency</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Assigned To</th>
                      <th className="px-4 py-3">Approved</th>
                      <th className="px-4 py-3 text-right">Workflow Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {issues.map((issue) => (
                      <tr key={issue.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5">
                          <span className="font-mono text-[11px] font-semibold text-[#0f4c5c]">
                            {issue.issueCode}
                          </span>
                          <div className="font-semibold text-slate-900">{issue.title}</div>
                          <div className="text-xs text-slate-500">{issue.areaLabel}</div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-col items-start gap-1">
                            <CategoryBadge category={issue.category} />
                            <UrgencyBadge urgency={issue.urgency} />
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-col items-start gap-1">
                            <IssueStatusBadge status={issue.status} />
                            {issue.isEscalated && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                ESCALATED
                              </span>
                            )}
                            {issue.status !== 'Resolved' &&
                              issue.estimatedCompletionDate &&
                              new Date(issue.estimatedCompletionDate).getTime() < Date.now() && (
                                <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                                  OVERDUE
                                </span>
                              )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-700">
                          <div>
                            {issue.assignedTo?.name || (
                              <span className="text-slate-400">Unassigned</span>
                            )}
                          </div>
                          {issue.department && (
                            <div className="text-[11px] text-slate-500">{issue.department}</div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-500">
                          {formatDate(issue.approvedAt)}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {issue.status !== 'Resolved' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => openAssignModal(issue)}
                              >
                                <UserCheck className="h-3.5 w-3.5" />
                                {issue.assignedTo ? 'Reassign' : 'Assign'}
                              </Button>
                            )}
                            {issue.status !== 'Open' && issue.allowedNextStatuses.length > 0 && (
                              <Button size="sm" onClick={() => openStatusModal(issue)}>
                                <ArrowRight className="h-3.5 w-3.5" />
                                Move to {issue.allowedNextStatuses[0]}
                              </Button>
                            )}
                            {issue.status !== 'Resolved' && !issue.isEscalated && (
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() => {
                                  setEscalateTarget(issue);
                                  setEscalateReason('');
                                }}
                                title="Escalate overdue or critical issue"
                              >
                                <AlertTriangle className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            <Link
                              href={`/issues/${issue.id}`}
                              className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                              title="View full issue & history"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Link>
                          </div>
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

      {/* Assign/Reassign Modal */}
      <Modal
        open={Boolean(assignTarget)}
        onClose={() => setAssignTarget(null)}
        title={assignTarget?.assignedTo ? 'Reassign Issue' : 'Assign Issue'}
        description={
          assignTarget ? `${assignTarget.issueCode}: ${assignTarget.title}` : undefined
        }
        size="md"
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="coordSelect" className="block text-sm font-medium text-slate-700">
              Select Civic Coordinator
            </label>
            <select
              id="coordSelect"
              value={selectedCoordinator}
              onChange={(e) => setSelectedCoordinator(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {coordinators.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.neighborhood || 'District team'})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="deptSelect" className="block text-sm font-medium text-slate-700">
              Responsible Department
            </label>
            <select
              id="deptSelect"
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="assignRemarks" className="block text-sm font-medium text-slate-700">
              Assignment notes (optional)
            </label>
            <textarea
              id="assignRemarks"
              rows={3}
              value={assignRemarks}
              onChange={(e) => setAssignRemarks(e.target.value)}
              placeholder="Dispatch details, crew notes, or target schedule..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAssignTarget(null)}>
              Cancel
            </Button>
            <Button loading={savingAssign} onClick={handleAssignSubmit}>
              Save Assignment
            </Button>
          </div>
        </div>
      </Modal>

      {/* Escalation Modal */}
      <Modal
        open={Boolean(escalateTarget)}
        onClose={() => setEscalateTarget(null)}
        title="Escalate Issue"
        description={
          escalateTarget ? `${escalateTarget.issueCode}: ${escalateTarget.title}` : undefined
        }
        size="md"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600">
            Escalating flags this issue in the timeline and notifies followers that it requires
            expedited attention.
          </p>
          <div>
            <label htmlFor="escReason" className="block text-sm font-medium text-slate-700">
              Escalation reason <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="escReason"
              rows={3}
              value={escalateReason}
              onChange={(e) => setEscalateReason(e.target.value)}
              placeholder="e.g., SLA breached and safety risk persists after rainfall..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEscalateTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={savingEscalate} onClick={handleEscalateSubmit}>
              Confirm Escalation
            </Button>
          </div>
        </div>
      </Modal>

      {/* Status Transition Modal */}
      <Modal
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        title={`Update Status → ${nextStatus}`}
        description={
          statusTarget ? `${statusTarget.issueCode}: ${statusTarget.title}` : undefined
        }
        size="md"
      >
        <div className="space-y-4">
          <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            Transitioning from <strong>{statusTarget?.status}</strong> to{' '}
            <strong>{nextStatus}</strong>. This change will be permanently recorded in the issue
            status history.
          </div>
          <div>
            <label htmlFor="statusRemarks" className="block text-sm font-medium text-slate-700">
              Progress remarks
            </label>
            <textarea
              id="statusRemarks"
              rows={3}
              value={statusRemarks}
              onChange={(e) => setStatusRemarks(e.target.value)}
              placeholder="Update residents on current work or next steps..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          {nextStatus !== 'Resolved' && (
            <div>
              <label htmlFor="estDate" className="block text-sm font-medium text-slate-700">
                Estimated completion date (optional)
              </label>
              <input
                id="estDate"
                type="date"
                value={estimatedDate}
                onChange={(e) => setEstimatedDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          )}
          {nextStatus === 'Resolved' && (
            <>
              <div>
                <label htmlFor="resNotes" className="block text-sm font-medium text-slate-700">
                  Resolution notes
                </label>
                <textarea
                  id="resNotes"
                  rows={3}
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Summarize the completed repair or resolution..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="resPhoto" className="block text-sm font-medium text-slate-700">
                  Resolution evidence photo (After — optional, JPEG/PNG/WebP)
                </label>
                <input
                  id="resPhoto"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setEvidenceFile(e.target.files?.[0] || null)}
                  className="mt-1.5 block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-emerald-700"
                />
              </div>
            </>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setStatusTarget(null)}>
              Cancel
            </Button>
            <Button loading={savingStatus} onClick={handleStatusSubmit}>
              Confirm Status Update
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function CoordinatorPage() {
  return (
    <ProtectedRoute roles={['coordinator']}>
      <CoordinatorDashboardContent />
    </ProtectedRoute>
  );
}
