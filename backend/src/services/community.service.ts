import { Issue } from '../models/Issue';
import { IssueFollow } from '../models/IssueFollow';
import { AreaSubscription } from '../models/AreaSubscription';
import { ResolutionFeedback, ResolutionVerdict } from '../models/ResolutionFeedback';
import { Report } from '../models/Report';
import { ApiError } from '../utils/ApiError';
import { createNotification } from './notification.service';

export async function getFollowState(issueId: string, userId?: string) {
  const count = await IssueFollow.countDocuments({ issueId });
  const isFollowing = userId
    ? Boolean(await IssueFollow.exists({ issueId, userId }))
    : false;
  return { followerCount: count, isFollowing };
}

export async function toggleFollowIssue(issueId: string, userId: string) {
  const issue = await Issue.findById(issueId).select('_id');
  if (!issue) throw ApiError.notFound('Issue not found');

  const existing = await IssueFollow.findOne({ issueId, userId });
  if (existing) {
    await IssueFollow.deleteOne({ _id: existing._id });
    const followerCount = await IssueFollow.countDocuments({ issueId });
    return { isFollowing: false, followerCount };
  }

  await IssueFollow.create({ issueId, userId });
  const followerCount = await IssueFollow.countDocuments({ issueId });
  return { isFollowing: true, followerCount };
}

export async function listAreaSubscriptions(userId: string) {
  const subs = await AreaSubscription.find({ userId }).sort({ createdAt: -1 });
  return subs.map((s) => ({
    id: String(s._id),
    areaName: s.areaName,
    createdAt: s.createdAt
  }));
}

export async function subscribeArea(userId: string, areaName: string) {
  const cleaned = areaName.trim();
  const normalizedArea = cleaned.toLowerCase();
  const existing = await AreaSubscription.findOne({ userId, normalizedArea });
  if (existing) {
    return { id: String(existing._id), areaName: existing.areaName, createdAt: existing.createdAt };
  }
  const sub = await AreaSubscription.create({ userId, areaName: cleaned, normalizedArea });
  return { id: String(sub._id), areaName: sub.areaName, createdAt: sub.createdAt };
}

export async function unsubscribeArea(userId: string, subscriptionId: string) {
  const deleted = await AreaSubscription.findOneAndDelete({ _id: subscriptionId, userId });
  if (!deleted) throw ApiError.notFound('Subscription not found');
  return { deleted: true, id: subscriptionId };
}

export async function getResolutionFeedbackSummary(issueId: string, userId?: string) {
  const feedbacks = await ResolutionFeedback.find({ issueId })
    .populate('userId', 'name')
    .sort({ updatedAt: -1 });

  const confirmedCount = feedbacks.filter((f) => f.verdict === 'CONFIRMED_RESOLVED').length;
  const stillExistsCount = feedbacks.filter((f) => f.verdict === 'STILL_EXISTS').length;
  const userFeedback = userId
    ? feedbacks.find((f) => {
        const uid =
          typeof f.userId === 'object' && '_id' in f.userId
            ? String((f.userId as { _id: unknown })._id)
            : String(f.userId);
        return uid === userId;
      })
    : undefined;

  return {
    totalResponses: feedbacks.length,
    confirmedCount,
    stillExistsCount,
    myFeedback: userFeedback
      ? { verdict: userFeedback.verdict, comment: userFeedback.comment || '' }
      : null,
    recentFeedback: feedbacks.slice(0, 10).map((f) => ({
      id: String(f._id),
      verdict: f.verdict,
      comment: f.comment || '',
      authorLabel: 'Community Member', // Protect reporter identity publicly
      updatedAt: f.updatedAt
    }))
  };
}

export async function submitResolutionFeedback(
  issueId: string,
  userId: string,
  verdict: ResolutionVerdict,
  comment?: string,
  requestReopen = false,
  reopenReason?: string
) {
  const issue = await Issue.findById(issueId).select('status issueCode title assignedTo sourceReportId');
  if (!issue) throw ApiError.notFound('Issue not found');
  if (issue.status !== 'Resolved') {
    throw ApiError.badRequest('Resolution feedback can only be submitted for resolved issues');
  }

  const isReopenRequest = verdict === 'STILL_EXISTS' && Boolean(requestReopen);

  await ResolutionFeedback.findOneAndUpdate(
    { issueId, userId },
    {
      $set: {
        verdict,
        comment: comment?.trim() || undefined,
        reopenRequested: isReopenRequest,
        reopenReason: isReopenRequest
          ? reopenReason?.trim() || comment?.trim() || 'Resident reports issue remains unresolved.'
          : undefined
      }
    },
    { upsert: true, new: true, runValidators: true }
  );

  if (isReopenRequest) {
    const pendingReopens = await ResolutionFeedback.countDocuments({
      issueId,
      reopenRequested: true
    });
    await Issue.findByIdAndUpdate(issueId, {
      $set: { reopenRequestedCount: pendingReopens }
    });
  }

  // Notify assigned coordinator if resident reports the issue still exists
  if (verdict === 'STILL_EXISTS' && issue.assignedTo) {
    await createNotification({
      recipientId: issue.assignedTo,
      type: 'FEEDBACK_RECEIVED',
      title: `Resident feedback on ${issue.issueCode}`,
      message: `A community member reported that "${issue.title}" may still exist.`,
      relatedIssueId: issue._id,
      link: `/issues/${String(issue._id)}`
    });
  }

  // Ensure original reporter can also see summary count
  const sourceReport = await Report.findById(issue.sourceReportId).select('reporterId');
  if (sourceReport && String(sourceReport.reporterId) !== userId && verdict === 'CONFIRMED_RESOLVED') {
    await createNotification({
      recipientId: sourceReport.reporterId,
      type: 'FEEDBACK_RECEIVED',
      title: `Community confirmed resolution`,
      message: `A neighbor confirmed that "${issue.title}" appears resolved.`,
      relatedIssueId: issue._id,
      link: `/issues/${String(issue._id)}`
    });
  }

  return getResolutionFeedbackSummary(issueId, userId);
}
