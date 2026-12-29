'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import { apiRequest, getStoredToken } from '@/lib/api';
import { API_BASE_URL } from '@/lib/constants';
import { useAuth } from '@/context/AuthContext';
import { formatRelativeTime } from '@/lib/format';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

export function NotificationBell() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<NotificationItem[]>('/notifications', { query: { limit: 8 } });
      setItems(res.data);
      setUnreadCount((res.meta as { unreadCount?: number } | undefined)?.unreadCount ?? 0);
    } catch {
      // keep UI quiet if polling momentarily fails
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setItems([]);
      setUnreadCount(0);
      return;
    }
    load();

    // Real-time Socket.IO connection with graceful fallback to polling
    const token = getStoredToken();
    let socket: Socket | null = null;
    if (token) {
      const socketUrl = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
      socket = io(socketUrl, {
        auth: { token },
        transports: ['websocket', 'polling'],
        reconnectionAttempts: 3
      });
      socket.on('notification', (payload: NotificationItem) => {
        setItems((prev) => [payload, ...prev.slice(0, 7)]);
        setUnreadCount((c) => c + 1);
      });
    }

    const timer = window.setInterval(load, 45000);
    return () => {
      window.clearInterval(timer);
      socket?.disconnect();
    };
  }, [user, load]);

  if (!user) return null;

  const markRead = async (id: string) => {
    try {
      await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    try {
      await apiRequest('/notifications/read-all', { method: 'PATCH' });
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) load();
        }}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        className="relative inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
              <span className="text-xs font-semibold text-slate-900">Notifications</span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0f4c5c] hover:underline cursor-pointer"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all read
                </button>
              )}
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
              {items.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-slate-500">
                  No notifications yet.
                </p>
              ) : (
                items.map((n) => (
                  <div
                    key={n.id}
                    className={`px-4 py-3 text-xs ${n.isRead ? 'bg-white' : 'bg-sky-50/60'}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-slate-900">{n.title}</span>
                      <span className="shrink-0 text-[10px] text-slate-400">
                        {formatRelativeTime(n.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 leading-snug text-slate-600">{n.message}</p>
                    <div className="mt-1.5 flex items-center gap-3">
                      {n.link && (
                        <Link
                          href={n.link}
                          onClick={() => {
                            if (!n.isRead) markRead(n.id);
                            setOpen(false);
                          }}
                          className="font-semibold text-[#0f4c5c] hover:underline"
                        >
                          Open &rarr;
                        </Link>
                      )}
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={() => markRead(n.id)}
                          className="text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="border-t border-slate-100 bg-slate-50 px-4 py-2 text-center">
              <Link
                href="/notifications"
                onClick={() => setOpen(false)}
                className="text-xs font-semibold text-[#0f4c5c] hover:underline"
              >
                View all notifications
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
