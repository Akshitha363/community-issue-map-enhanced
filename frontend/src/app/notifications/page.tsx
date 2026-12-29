'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, Check, CheckCheck, Settings } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/ToastProvider';
import { PaginationMeta } from '@/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorBanner, LoadingSpinner } from '@/components/ui/Feedback';
import { Pagination } from '@/components/ui/Pagination';
import { formatDateTime } from '@/lib/format';

interface NotificationDTO {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

function NotificationsContent() {
  const { user, refreshUser } = useAuth();
  const { notify } = useToast();
  const [items, setItems] = useState<NotificationDTO[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingPref, setSavingPref] = useState(false);

  const prefs = user?.notificationPrefs || {
    issueUpdates: true,
    areaAlerts: true,
    moderationAlerts: true
  };

  const togglePref = async (key: 'issueUpdates' | 'areaAlerts' | 'moderationAlerts') => {
    setSavingPref(true);
    try {
      await apiRequest('/auth/notification-prefs', {
        method: 'PATCH',
        body: { [key]: !prefs[key] }
      });
      await refreshUser();
      notify('Notification preferences saved.', 'success');
    } catch {
      notify('Unable to update preferences.', 'error');
    } finally {
      setSavingPref(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<NotificationDTO[]>('/notifications', {
        query: { page, limit: 15, unreadOnly: unreadOnly ? 'true' : undefined }
      });
      setItems(res.data);
      setPagination(res.meta?.pagination || null);
      setUnreadCount((res.meta as { unreadCount?: number } | undefined)?.unreadCount ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [page, unreadOnly]);

  useEffect(() => {
    load();
  }, [load]);

  const markRead = async (id: string) => {
    await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
    load();
  };

  const markAllRead = async () => {
    await apiRequest('/notifications/read-all', { method: 'PATCH' });
    load();
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">Notifications</h1>
          <p className="mt-1 text-sm text-slate-600">
            Real-time and persisted updates for your reports, followed issues, and area alerts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPage(1);
              setUnreadOnly((v) => !v);
            }}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              unreadOnly
                ? 'border-[#0f4c5c] bg-[#0f4c5c] text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Unread only ({unreadCount})
          </button>
          {unreadCount > 0 && (
            <Button size="sm" variant="secondary" onClick={markAllRead}>
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </Button>
          )}
        </div>
      </div>

      <Card className="mt-6 p-4">
        <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-slate-900">
          <Settings className="h-4 w-4 text-[#0f4c5c]" />
          Notification Preferences
        </div>
        <div className="flex flex-wrap gap-4 text-xs text-slate-700">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              disabled={savingPref}
              checked={prefs.issueUpdates}
              onChange={() => togglePref('issueUpdates')}
              className="accent-[#0f4c5c]"
            />
            Followed issue updates
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              disabled={savingPref}
              checked={prefs.areaAlerts}
              onChange={() => togglePref('areaAlerts')}
              className="accent-[#0f4c5c]"
            />
            Neighborhood subscription alerts
          </label>
          {(user?.role === 'moderator' || user?.role === 'coordinator') && (
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                disabled={savingPref}
                checked={prefs.moderationAlerts}
                onChange={() => togglePref('moderationAlerts')}
                className="accent-[#0f4c5c]"
              />
              Moderation queue alerts
            </label>
          )}
        </div>
      </Card>

      {error && (
        <div className="mt-5">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      <div className="mt-6">
        {loading ? (
          <LoadingSpinner label="Loading notifications..." />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-6 w-6" />}
            title="No notifications to show"
            description="Updates appear here when reports are submitted, moderated, assigned, or resolved."
          />
        ) : (
          <>
            <div className="space-y-3">
              {items.map((item) => (
                <Card
                  key={item.id}
                  className={`p-4 ${item.isRead ? '' : 'border-sky-300 bg-sky-50/40'}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {!item.isRead && (
                          <span className="h-2 w-2 rounded-full bg-sky-600" aria-label="Unread" />
                        )}
                        <h2 className="text-sm font-semibold text-slate-900">{item.title}</h2>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">{item.message}</p>
                      <p className="mt-1.5 text-xs text-slate-400">
                        {formatDateTime(item.createdAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {item.link && (
                        <Link
                          href={item.link}
                          onClick={() => {
                            if (!item.isRead) markRead(item.id);
                          }}
                          className="rounded-lg bg-[#0f4c5c] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0a3540]"
                        >
                          View
                        </Link>
                      )}
                      {!item.isRead && (
                        <Button size="sm" variant="secondary" onClick={() => markRead(item.id)}>
                          <Check className="h-3.5 w-3.5" />
                          Read
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
            <Pagination pagination={pagination} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <ProtectedRoute>
      <NotificationsContent />
    </ProtectedRoute>
  );
}
