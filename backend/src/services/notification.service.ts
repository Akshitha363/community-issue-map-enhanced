import mongoose from 'mongoose';
import { Notification, NotificationType } from '../models/Notification';
import { IssueFollow } from '../models/IssueFollow';
import { AreaSubscription } from '../models/AreaSubscription';
import { User } from '../models/User';
import { buildPaginationMeta, parsePagination } from '../utils/pagination';
import { ApiError } from '../utils/ApiError';

type EmitFn = (userId: string, event: string, payload: unknown) => void;

let socketEmitter: EmitFn | null = null;

export function registerSocketEmitter(fn: EmitFn): void {
  socketEmitter = fn;
}

export async function createNotification(input: {
  recipientId: string | mongoose.Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  relatedReportId?: string | mongoose.Types.ObjectId;
  relatedIssueId?: string | mongoose.Types.ObjectId;
  link?: string;
}) {
  const doc = await Notification.create({
    recipientId: input.recipientId,
    type: input.type,
    title: input.title,
    message: input.message,
    relatedReportId: input.relatedReportId,
    relatedIssueId: input.relatedIssueId,
    link: input.link
  });

  const payload = {
    id: String(doc._id),
    type: doc.type,
    title: doc.title,
    message: doc.message,
    relatedReportId: doc.relatedReportId ? String(doc.relatedReportId) : null,
    relatedIssueId: doc.relatedIssueId ? String(doc.relatedIssueId) : null,
    link: doc.link || null,
    isRead: doc.isRead,
    createdAt: doc.createdAt
  };

  if (socketEmitter) {
    socketEmitter(String(input.recipientId), 'notification', payload);
  }
  return payload;
}

export async function notifyRole(
  role: 'moderator' | 'coordinator',
  payload: Omit<Parameters<typeof createNotification>[0], 'recipientId'>
) {
  try {
    const users = await User.find({ role, isActive: true }).select('_id notificationPrefs');
    const eligible = users.filter((u) => {
      if (role === 'moderator') return u.notificationPrefs?.moderationAlerts ?? true;
      return u.notificationPrefs?.issueUpdates ?? true;
    });
    await Promise.all(
      eligible.map((u) => createNotification({ ...payload, recipientId: u._id }))
    );
  } catch {
    // Non-blocking notification failure must never break primary transaction
  }
}

export async function notifyIssueFollowers(
  issueId: string | mongoose.Types.ObjectId,
  excludeUserId: string | undefined,
  payload: Omit<Parameters<typeof createNotification>[0], 'recipientId' | 'relatedIssueId'>
) {
  try {
    const follows = await IssueFollow.find({ issueId }).select('userId');
    const ids = Array.from(new Set(follows.map((f) => String(f.userId)))).filter(
      (uid) => uid !== excludeUserId
    );
    if (ids.length === 0) return;
    const users = await User.find({ _id: { $in: ids }, isActive: true }).select(
      '_id notificationPrefs'
    );
    const eligible = users.filter((u) => u.notificationPrefs?.issueUpdates ?? true);
    await Promise.all(
      eligible.map((u) =>
        createNotification({
          ...payload,
          recipientId: u._id,
          relatedIssueId: issueId
        })
      )
    );
  } catch {
    // Non-blocking
  }
}

export async function notifyAreaSubscribers(
  areaLabel: string,
  excludeUserId: string | undefined,
  payload: Omit<Parameters<typeof createNotification>[0], 'recipientId'>
) {
  try {
    const normalized = areaLabel.trim().toLowerCase();
    const subs = await AreaSubscription.find().select('userId normalizedArea');
    const recipients = new Set<string>();
    for (const s of subs) {
      if (normalized.includes(s.normalizedArea) || s.normalizedArea.includes(normalized)) {
        const uid = String(s.userId);
        if (uid !== excludeUserId) recipients.add(uid);
      }
    }
    if (recipients.size === 0) return;
    const users = await User.find({ _id: { $in: Array.from(recipients) }, isActive: true }).select(
      '_id notificationPrefs'
    );
    const eligible = users.filter((u) => u.notificationPrefs?.areaAlerts ?? true);
    await Promise.all(
      eligible.map((u) => createNotification({ ...payload, recipientId: u._id }))
    );
  } catch {
    // Non-blocking
  }
}

export async function listUserNotifications(
  userId: string,
  query: { page?: number; limit?: number; unreadOnly?: boolean }
) {
  const { page, limit, skip } = parsePagination(query, 15, 50);
  const filter: Record<string, unknown> = { recipientId: userId };
  if (query.unreadOnly) filter.isRead = false;

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipientId: userId, isRead: false })
  ]);

  return {
    items: items.map((n) => ({
      id: String(n._id),
      type: n.type,
      title: n.title,
      message: n.message,
      relatedReportId: n.relatedReportId ? String(n.relatedReportId) : null,
      relatedIssueId: n.relatedIssueId ? String(n.relatedIssueId) : null,
      link: n.link || null,
      isRead: n.isRead,
      readAt: n.readAt || null,
      createdAt: n.createdAt
    })),
    unreadCount,
    pagination: buildPaginationMeta(page, limit, total)
  };
}

export async function markNotificationRead(userId: string, notificationId: string) {
  const updated = await Notification.findOneAndUpdate(
    { _id: notificationId, recipientId: userId },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  );
  if (!updated) throw ApiError.notFound('Notification not found');
  return { id: String(updated._id), isRead: true, readAt: updated.readAt };
}

export async function markAllNotificationsRead(userId: string) {
  const result = await Notification.updateMany(
    { recipientId: userId, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return { updatedCount: result.modifiedCount };
}
