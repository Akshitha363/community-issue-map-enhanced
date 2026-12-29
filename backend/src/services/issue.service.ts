import mongoose from 'mongoose';
import { Issue, IIssue } from '../models/Issue';
import { Assignment } from '../models/Assignment';
import { User } from '../models/User';
import { Report } from '../models/Report';
import { StatusHistory } from '../models/StatusHistory';
import { ApiError } from '../utils/ApiError';
import { buildPaginationMeta, parsePagination } from '../utils/pagination';
import {
  canTransitionIssueStatus,
  Department,
  getAllowedNextStatuses,
  IssueStatus,
  ReportCategory,
  UrgencyLevel
} from '../utils/transitions';
import { AuthenticatedUser } from '../types/express';
import { createNotification, notifyIssueFollowers } from './notification.service';
import { safeDeleteUploadedFile } from '../middleware/upload';

const URGENCY_RANK: Record<UrgencyLevel, number> = {
  Critical: 4,
  High: 3,
  Medium: 2,
  Low: 1
};

/**
 * Formats an Issue strictly for public/authorized responses.
 * NEVER includes private coordinates, reporter email, reporter phone, or reporter identity.
 */
export function formatPublicIssueDTO(issue: IIssue) {
  const assignee =
    issue.assignedTo && typeof issue.assignedTo === 'object' && 'name' in issue.assignedTo
      ? {
          id: String((issue.assignedTo as { _id: mongoose.Types.ObjectId })._id),
          name: (issue.assignedTo as { name?: string }).name
        }
      : issue.assignedTo
        ? { id: String(issue.assignedTo) }
        : null;

  return {
    id: String(issue._id),
    issueCode: issue.issueCode,
    title: issue.title,
    description: issue.description,
    category: issue.category,
    subcategory: issue.subcategory || '',
    urgency: issue.urgency,
    status: issue.status,
    department: issue.department || '',
    isEscalated: Boolean(issue.isEscalated),
    escalatedAt: issue.escalatedAt || null,
    escalationReason: issue.escalationReason || '',
    reopenRequestedCount: issue.reopenRequestedCount || 0,
    allowedNextStatuses: getAllowedNextStatuses(issue.status),
    areaLabel: issue.areaLabel,
    isSensitiveLocation: issue.isSensitiveLocation,
    approximateRadiusMeters: issue.approximateRadiusMeters,
    location: issue.location, // Generalized GeoJSON Point ONLY
    hasPhoto: issue.hasPhoto,
    photoUrl: issue.hasPhoto ? `/api/v1/issues/${String(issue._id)}/photo` : null,
    hasResolutionPhoto: Boolean(issue.hasResolutionPhoto),
    resolutionPhotoUrl: issue.hasResolutionPhoto
      ? `/api/v1/issues/${String(issue._id)}/resolution-photo`
      : null,
    estimatedCompletionDate: issue.estimatedCompletionDate || null,
    aiSummary: issue.aiSummary || '',
    approvedAt: issue.approvedAt,
    assignedTo: assignee,
    assignedAt: issue.assignedAt || null,
    latestRemarks: issue.latestRemarks || '',
    resolutionNotes: issue.resolutionNotes || '',
    resolvedAt: issue.resolvedAt || null,
    duplicateCount: issue.duplicateCount,
    createdAt: issue.createdAt,
    updatedAt: issue.updatedAt
  };
}

export async function listPublicIssues(query: {
  page?: number;
  limit?: number;
  status?: IssueStatus;
  category?: ReportCategory;
  urgency?: UrgencyLevel;
  area?: string;
  search?: string;
  assignedTo?: string;
  sort?: 'newest' | 'oldest' | 'urgency';
  fromDate?: string;
  toDate?: string;
  overdueOnly?: boolean;
  north?: number;
  south?: number;
  east?: number;
  west?: number;
}, actor?: AuthenticatedUser) {
  const { page, limit, skip } = parsePagination(query, 12, 100);
  const filter: Record<string, unknown> = {};

  if (query.status) filter.status = query.status;
  if (query.category) filter.category = query.category;
  if (query.urgency) filter.urgency = query.urgency;
  if (query.area) {
    const escapedArea = query.area.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.areaLabel = { $regex: escapedArea, $options: 'i' };
  }
  if (query.fromDate || query.toDate) {
    const createdAtFilter: Record<string, Date> = {};
    if (query.fromDate) {
      const d = new Date(query.fromDate);
      if (!Number.isNaN(d.getTime())) createdAtFilter.$gte = d;
    }
    if (query.toDate) {
      const d = new Date(query.toDate);
      if (!Number.isNaN(d.getTime())) {
        d.setHours(23, 59, 59, 999);
        createdAtFilter.$lte = d;
      }
    }
    if (Object.keys(createdAtFilter).length > 0) filter.createdAt = createdAtFilter;
  }
  if (query.overdueOnly) {
    filter.status = { $ne: 'Resolved' };
    filter.estimatedCompletionDate = { $lt: new Date() };
  }
  if (
    query.north !== undefined &&
    query.south !== undefined &&
    query.east !== undefined &&
    query.west !== undefined
  ) {
    filter.location = {
      $geoWithin: {
        $box: [
          [query.west, query.south],
          [query.east, query.north]
        ]
      }
    };
  }
  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { title: { $regex: escaped, $options: 'i' } },
      { description: { $regex: escaped, $options: 'i' } },
      { areaLabel: { $regex: escaped, $options: 'i' } },
      { issueCode: { $regex: escaped, $options: 'i' } }
    ];
  }
  if (query.assignedTo) {
    if (query.assignedTo === 'unassigned') {
      filter.assignedTo = { $exists: false };
    } else if (query.assignedTo === 'me') {
      if (!actor) {
        throw ApiError.unauthorized('Authentication required to filter assignedTo=me');
      }
      filter.assignedTo = actor.id;
    } else {
      filter.assignedTo = query.assignedTo;
    }
  }

  let items: IIssue[];
  let total: number;

  if (query.sort === 'urgency') {
    const all = await Issue.find(filter).populate('assignedTo', 'name');
    total = all.length;
    all.sort((a, b) => {
      const diff = URGENCY_RANK[b.urgency] - URGENCY_RANK[a.urgency];
      if (diff !== 0) return diff;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });
    items = all.slice(skip, skip + limit);
  } else {
    const sortDir = query.sort === 'oldest' ? 1 : -1;
    [items, total] = await Promise.all([
      Issue.find(filter)
        .populate('assignedTo', 'name')
        .sort({ createdAt: sortDir })
        .skip(skip)
        .limit(limit),
      Issue.countDocuments(filter)
    ]);
  }

  return {
    items: items.map(formatPublicIssueDTO),
    pagination: buildPaginationMeta(page, limit, total)
  };
}

export async function getPublicIssueById(issueId: string) {
  const issue = await Issue.findById(issueId).populate('assignedTo', 'name');
  if (!issue) {
    throw ApiError.notFound('Issue not found');
  }

  const [history, linkedDuplicatesCount] = await Promise.all([
    StatusHistory.find({ entityType: 'Issue', entityId: issue._id })
      .populate('actorId', 'name role')
      .populate('previousAssigneeId', 'name')
      .populate('newAssigneeId', 'name')
      .sort({ createdAt: 1 }),
    Report.countDocuments({ duplicateOfIssueId: issue._id, moderationStatus: 'Duplicate' })
  ]);

  const formattedHistory = history.map((h) => ({
    id: String(h._id),
    action: h.action,
    previousStatus: h.previousStatus || null,
    newStatus: h.newStatus,
    actorRole: h.actorRole,
    actorName:
      h.actorId && typeof h.actorId === 'object' && 'name' in h.actorId
        ? (h.actorId as { name?: string }).name
        : 'Staff',
    remarks: h.remarks || '',
    previousAssignee:
      h.previousAssigneeId &&
      typeof h.previousAssigneeId === 'object' &&
      'name' in h.previousAssigneeId
        ? (h.previousAssigneeId as { name?: string }).name
        : null,
    newAssignee:
      h.newAssigneeId && typeof h.newAssigneeId === 'object' && 'name' in h.newAssigneeId
        ? (h.newAssigneeId as { name?: string }).name
        : null,
    createdAt: h.createdAt
  }));

  const milestoneCount = formattedHistory.length;
  const lastEvent = formattedHistory[milestoneCount - 1];
  const historySummary =
    milestoneCount > 0
      ? `${milestoneCount} recorded event${milestoneCount === 1 ? '' : 's'}. Current state: ${issue.status}. Latest action: ${lastEvent.action.replace(/_/g, ' ').toLowerCase()}.`
      : `Issue currently in ${issue.status} state with no recorded history events yet.`;

  return {
    issue: {
      ...formatPublicIssueDTO(issue),
      duplicateCount: Math.max(issue.duplicateCount, linkedDuplicatesCount)
    },
    history: formattedHistory,
    historySummary
  };
}

export async function getIssuePhoto(issueId: string) {
  const issue = await Issue.findById(issueId).select('hasPhoto photoFilename photoMimeType');
  if (!issue || !issue.hasPhoto || !issue.photoFilename) {
    throw ApiError.notFound('Issue photo not found');
  }
  return {
    filename: issue.photoFilename,
    mimeType: issue.photoMimeType || 'image/jpeg'
  };
}

export async function escalateIssue(
  issueId: string,
  actor: AuthenticatedUser,
  reason: string
) {
  const issue = await Issue.findById(issueId);
  if (!issue) throw ApiError.notFound('Issue not found');
  if (issue.status === 'Resolved') {
    throw ApiError.conflict('Resolved issues cannot be escalated');
  }

  issue.isEscalated = true;
  issue.escalatedAt = new Date();
  issue.escalationReason = reason.trim();
  issue.latestRemarks = `ESCALATED: ${reason.trim()}`;
  await issue.save();

  await StatusHistory.create({
    entityType: 'Issue',
    entityId: issue._id,
    action: 'ISSUE_ESCALATED',
    previousStatus: issue.status,
    newStatus: issue.status,
    actorId: new mongoose.Types.ObjectId(actor.id),
    actorRole: actor.role,
    remarks: `Escalated: ${reason.trim()}`
  });

  await notifyIssueFollowers(issue._id, actor.id, {
    type: 'ISSUE_STATUS_CHANGED',
    title: `Issue ${issue.issueCode} escalated`,
    message: `Coordinator escalated "${issue.title}" for expedited attention.`,
    link: `/issues/${String(issue._id)}`
  });

  await issue.populate('assignedTo', 'name');
  return formatPublicIssueDTO(issue);
}

export async function assignOrReassignIssue(
  issueId: string,
  assigneeId: string,
  actor: AuthenticatedUser,
  remarks?: string,
  department?: Department
) {
  const assignee = await User.findOne({
    _id: assigneeId,
    role: 'coordinator',
    isActive: true
  });
  if (!assignee) {
    throw ApiError.badRequest('Assignee must be an active Civic Coordinator');
  }

  const issue = await Issue.findById(issueId);
  if (!issue) {
    throw ApiError.notFound('Issue not found');
  }

  if (issue.status === 'Resolved') {
    throw ApiError.conflict('Resolved issues cannot be reassigned');
  }

  const previousStatus = issue.status;
  const previousAssigneeId = issue.assignedTo ? String(issue.assignedTo) : undefined;
  const isReassignment = Boolean(previousAssigneeId);

  if (previousAssigneeId === assigneeId && issue.status !== 'Open') {
    throw ApiError.badRequest('Issue is already assigned to this coordinator');
  }

  // Assigning an Open issue transitions it to Assigned; reassigning keeps Assigned/In Progress
  if (issue.status === 'Open') {
    issue.status = 'Assigned';
  }

  issue.assignedTo = assignee._id;
  issue.assignedBy = new mongoose.Types.ObjectId(actor.id);
  issue.assignedAt = new Date();
  if (department) {
    issue.department = department;
  }
  if (remarks?.trim()) {
    issue.latestRemarks = remarks.trim();
  }

  await issue.save();

  // Record structured Assignment document (marking any prior active assignment as Reassigned)
  await Assignment.updateMany(
    { issueId: issue._id, assignmentStatus: 'Active' },
    { $set: { assignmentStatus: 'Reassigned' } }
  );
  await Assignment.create({
    issueId: issue._id,
    assignedTo: assignee._id,
    assignedBy: new mongoose.Types.ObjectId(actor.id),
    notes:
      remarks?.trim() ||
      (isReassignment
        ? `Reassigned to ${assignee.name}.`
        : `Assigned to ${assignee.name}.`),
    assignmentStatus: 'Active'
  });

  await StatusHistory.create({
    entityType: 'Issue',
    entityId: issue._id,
    action: isReassignment ? 'ISSUE_REASSIGNED' : 'ISSUE_ASSIGNED',
    previousStatus,
    newStatus: issue.status,
    actorId: new mongoose.Types.ObjectId(actor.id),
    actorRole: actor.role,
    remarks:
      remarks?.trim() ||
      (isReassignment
        ? `Reassigned to ${assignee.name}.`
        : `Assigned to ${assignee.name}.`),
    previousAssigneeId: previousAssigneeId
      ? new mongoose.Types.ObjectId(previousAssigneeId)
      : undefined,
    newAssigneeId: assignee._id
  });

  await issue.populate('assignedTo', 'name');

  await createNotification({
    recipientId: assignee._id,
    type: 'ISSUE_ASSIGNED',
    title: `Assigned issue ${issue.issueCode}`,
    message: `You were ${isReassignment ? 'reassigned' : 'assigned'} to "${issue.title}".`,
    relatedIssueId: issue._id,
    link: `/issues/${String(issue._id)}`
  }).catch(() => {});

  const srcReport = await Report.findById(issue.sourceReportId).select('reporterId');
  if (srcReport) {
    await createNotification({
      recipientId: srcReport.reporterId,
      type: 'ISSUE_ASSIGNED',
      title: `Issue ${issue.issueCode} assigned`,
      message: `"${issue.title}" has been assigned to ${assignee.name}.`,
      relatedIssueId: issue._id,
      link: `/issues/${String(issue._id)}`
    }).catch(() => {});
  }
  await notifyIssueFollowers(issue._id, actor.id, {
    type: 'ISSUE_ASSIGNED',
    title: `Issue ${issue.issueCode} assigned`,
    message: `"${issue.title}" was assigned to ${assignee.name}.`,
    link: `/issues/${String(issue._id)}`
  });

  return formatPublicIssueDTO(issue);
}

export async function updateIssueStatus(
  issueId: string,
  targetStatus: IssueStatus,
  actor: AuthenticatedUser,
  options: {
    remarks?: string;
    resolutionNotes?: string;
    assigneeId?: string;
    estimatedCompletionDate?: string;
  }
) {
  const issue = await Issue.findById(issueId);
  if (!issue) {
    throw ApiError.notFound('Issue not found');
  }

  const previousStatus = issue.status;

  if (!canTransitionIssueStatus(previousStatus, targetStatus)) {
    const allowed = getAllowedNextStatuses(previousStatus);
    const allowedText = allowed.length > 0 ? allowed.join(', ') : 'none (final state)';
    throw ApiError.badRequest(
      `Invalid status transition from "${previousStatus}" to "${targetStatus}". Allowed next statuses: ${allowedText}.`
    );
  }

  let newAssigneeId: mongoose.Types.ObjectId | undefined;
  let previousAssigneeId: mongoose.Types.ObjectId | undefined = issue.assignedTo;

  if (targetStatus === 'Assigned') {
    const chosenId = options.assigneeId || (issue.assignedTo ? String(issue.assignedTo) : '');
    if (!chosenId) {
      throw ApiError.badRequest('An assigneeId is required to transition an issue to Assigned');
    }
    const assignee = await User.findOne({
      _id: chosenId,
      role: 'coordinator',
      isActive: true
    });
    if (!assignee) {
      throw ApiError.badRequest('Assignee must be an active Civic Coordinator');
    }
    issue.assignedTo = assignee._id;
    issue.assignedBy = new mongoose.Types.ObjectId(actor.id);
    issue.assignedAt = new Date();
    newAssigneeId = assignee._id;
  }

  if (targetStatus === 'Resolved') {
    issue.resolvedAt = new Date();
    if (options.resolutionNotes?.trim()) {
      issue.resolutionNotes = options.resolutionNotes.trim();
    } else if (options.remarks?.trim()) {
      issue.resolutionNotes = options.remarks.trim();
    }
    await Assignment.updateMany(
      { issueId: issue._id, assignmentStatus: 'Active' },
      { $set: { assignmentStatus: 'Completed' } }
    );
  }

  issue.status = targetStatus;
  if (options.estimatedCompletionDate) {
    issue.estimatedCompletionDate = new Date(options.estimatedCompletionDate);
  }
  if (options.remarks?.trim()) {
    issue.latestRemarks = options.remarks.trim();
  }

  await issue.save();

  if (newAssigneeId) {
    await Assignment.updateMany(
      { issueId: issue._id, assignmentStatus: 'Active' },
      { $set: { assignmentStatus: 'Reassigned' } }
    );
    await Assignment.create({
      issueId: issue._id,
      assignedTo: newAssigneeId,
      assignedBy: new mongoose.Types.ObjectId(actor.id),
      notes: options.remarks?.trim() || 'Assigned during status update.',
      assignmentStatus: 'Active'
    });
  }

  await StatusHistory.create({
    entityType: 'Issue',
    entityId: issue._id,
    action: 'STATUS_CHANGED',
    previousStatus,
    newStatus: targetStatus,
    actorId: new mongoose.Types.ObjectId(actor.id),
    actorRole: actor.role,
    remarks:
      options.remarks?.trim() ||
      options.resolutionNotes?.trim() ||
      `Status updated from ${previousStatus} to ${targetStatus}.`,
    previousAssigneeId,
    newAssigneeId
  });

  await issue.populate('assignedTo', 'name');

  const srcReport = await Report.findById(issue.sourceReportId).select('reporterId');
  const notifType = targetStatus === 'Resolved' ? 'ISSUE_RESOLVED' : 'ISSUE_STATUS_CHANGED';
  const notifTitle =
    targetStatus === 'Resolved'
      ? `Issue ${issue.issueCode} resolved — share feedback`
      : `Issue ${issue.issueCode} moved to ${targetStatus}`;
  const notifMsg =
    targetStatus === 'Resolved'
      ? `"${issue.title}" was marked resolved. Please review and confirm if the problem appears fixed.`
      : `"${issue.title}" transitioned from ${previousStatus} to ${targetStatus}.`;

  if (srcReport) {
    await createNotification({
      recipientId: srcReport.reporterId,
      type: notifType,
      title: notifTitle,
      message: notifMsg,
      relatedIssueId: issue._id,
      link: `/issues/${String(issue._id)}`
    }).catch(() => {});
  }
  await notifyIssueFollowers(issue._id, actor.id, {
    type: notifType,
    title: notifTitle,
    message: notifMsg,
    link: `/issues/${String(issue._id)}`
  });

  return formatPublicIssueDTO(issue);
}

export async function uploadResolutionEvidence(
  issueId: string,
  file: Express.Multer.File,
  actor: AuthenticatedUser,
  notes?: string
) {
  const issue = await Issue.findById(issueId).select('+resolutionPhotoFilename +resolutionPhotoMimeType');
  if (!issue) {
    safeDeleteUploadedFile(file.filename);
    throw ApiError.notFound('Issue not found');
  }

  if (issue.resolutionPhotoFilename) {
    safeDeleteUploadedFile(issue.resolutionPhotoFilename);
  }

  issue.hasResolutionPhoto = true;
  issue.resolutionPhotoFilename = file.filename;
  issue.resolutionPhotoMimeType = file.mimetype;
  if (notes?.trim()) {
    issue.resolutionNotes = notes.trim();
  }
  await issue.save();

  await StatusHistory.create({
    entityType: 'Issue',
    entityId: issue._id,
    action: 'RESOLUTION_EVIDENCE_UPLOADED',
    previousStatus: issue.status,
    newStatus: issue.status,
    actorId: new mongoose.Types.ObjectId(actor.id),
    actorRole: actor.role,
    remarks: notes?.trim() || 'Resolution photo evidence attached.'
  });

  await issue.populate('assignedTo', 'name');
  return formatPublicIssueDTO(issue);
}

export async function getResolutionPhoto(issueId: string) {
  const issue = await Issue.findById(issueId).select(
    'hasResolutionPhoto resolutionPhotoFilename resolutionPhotoMimeType'
  );
  if (!issue || !issue.hasResolutionPhoto || !issue.resolutionPhotoFilename) {
    throw ApiError.notFound('Resolution photo not found');
  }
  return {
    filename: issue.resolutionPhotoFilename,
    mimeType: issue.resolutionPhotoMimeType || 'image/jpeg'
  };
}

export async function getIssueHistory(issueId: string) {
  const issue = await Issue.findById(issueId).select('_id');
  if (!issue) throw ApiError.notFound('Issue not found');

  const history = await StatusHistory.find({ entityType: 'Issue', entityId: issue._id })
    .populate('actorId', 'name role')
    .populate('previousAssigneeId', 'name')
    .populate('newAssigneeId', 'name')
    .sort({ createdAt: 1 });

  return history.map((h) => ({
    id: String(h._id),
    action: h.action,
    previousStatus: h.previousStatus || null,
    newStatus: h.newStatus,
    actorRole: h.actorRole,
    actorName:
      h.actorId && typeof h.actorId === 'object' && 'name' in h.actorId
        ? (h.actorId as { name?: string }).name
        : 'Staff',
    remarks: h.remarks || '',
    previousAssignee:
      h.previousAssigneeId &&
      typeof h.previousAssigneeId === 'object' &&
      'name' in h.previousAssigneeId
        ? (h.previousAssigneeId as { name?: string }).name
        : null,
    newAssignee:
      h.newAssigneeId && typeof h.newAssigneeId === 'object' && 'name' in h.newAssigneeId
        ? (h.newAssigneeId as { name?: string }).name
        : null,
    createdAt: h.createdAt
  }));
}

export async function getIssueAssignments(issueId: string) {
  const issue = await Issue.findById(issueId).select('_id');
  if (!issue) throw ApiError.notFound('Issue not found');

  const assignments = await Assignment.find({ issueId: issue._id })
    .populate('assignedTo', 'name email role')
    .populate('assignedBy', 'name role')
    .sort({ createdAt: -1 });

  return assignments.map((a) => ({
    id: String(a._id),
    issueId: String(a.issueId),
    assignedTo:
      a.assignedTo && typeof a.assignedTo === 'object' && 'name' in a.assignedTo
        ? {
            id: String((a.assignedTo as { _id: mongoose.Types.ObjectId })._id),
            name: (a.assignedTo as { name?: string }).name
          }
        : { id: String(a.assignedTo) },
    assignedBy:
      a.assignedBy && typeof a.assignedBy === 'object' && 'name' in a.assignedBy
        ? {
            id: String((a.assignedBy as { _id: mongoose.Types.ObjectId })._id),
            name: (a.assignedBy as { name?: string }).name
          }
        : { id: String(a.assignedBy) },
    notes: a.notes || '',
    assignmentStatus: a.assignmentStatus,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt
  }));
}
