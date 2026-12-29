import crypto from 'crypto';
import mongoose from 'mongoose';
import { withOptionalTransaction } from '../config/db';
import { Issue } from '../models/Issue';
import { Report } from '../models/Report';
import { ResolutionFeedback } from '../models/ResolutionFeedback';
import { StatusHistory } from '../models/StatusHistory';
import { ApiError } from '../utils/ApiError';
import { buildPaginationMeta, parsePagination } from '../utils/pagination';
import { AuthenticatedUser } from '../types/express';
import { ModerationStatus, ReportCategory, UrgencyLevel } from '../utils/transitions';
import { formatReportDTO } from './report.service';
import { createNotification, notifyAreaSubscribers } from './notification.service';
import { findPotentialDuplicates } from './duplicateDetection.service';
import {
  generateReportSummary,
  suggestCategory,
  suggestPriority
} from './intelligence.service';

function generateIssueCode(): string {
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const year = new Date().getFullYear();
  return `CIM-${year}-${suffix}`;
}

export async function listModerationQueue(query: {
  page?: number;
  limit?: number;
  status?: ModerationStatus;
  category?: ReportCategory;
  urgency?: UrgencyLevel;
  search?: string;
  fromDate?: string;
  toDate?: string;
}) {
  const { page, limit, skip } = parsePagination(query, 12, 100);
  const filter: Record<string, unknown> = {};

  if (query.status) {
    filter.moderationStatus = query.status;
  } else {
    filter.moderationStatus = 'Pending';
  }
  if (query.category) filter.category = query.category;
  if (query.urgency) filter.urgency = query.urgency;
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
  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { title: { $regex: escaped, $options: 'i' } },
      { description: { $regex: escaped, $options: 'i' } },
      { approximateLocation: { $regex: escaped, $options: 'i' } }
    ];
  }

  const [items, total] = await Promise.all([
    Report.find(filter)
      .select('+privateLocation')
      .populate('reporterId', 'name')
      .populate('moderatedBy', 'name')
      .sort({ createdAt: 1 })
      .skip(skip)
      .limit(limit),
    Report.countDocuments(filter)
  ]);

  return {
    items: items.map((r) => formatReportDTO(r, true)),
    pagination: buildPaginationMeta(page, limit, total)
  };
}

/**
 * Approves a Pending report and creates EXACTLY ONE public Issue.
 * Uses a MongoDB transaction when supported by the topology; on standalone deployments,
 * uses an atomic conditional update on the report status plus the unique sourceReportId
 * index on Issue to guarantee idempotency and prevent duplicate issue creation.
 */
export async function approveReport(
  reportId: string,
  actor: AuthenticatedUser,
  remarks?: string,
  overrides?: { category?: ReportCategory; urgency?: UrgencyLevel }
) {
  const { result, usedTransaction } = await withOptionalTransaction(async (session) => {
    const opts = session ? { session, ordered: true } : {};

    // Atomic state transition prevents concurrent double-approval
    const report = await Report.findOneAndUpdate(
      { _id: reportId, moderationStatus: 'Pending' },
      {
        $set: {
          moderationStatus: 'Approved',
          moderationRemarks: remarks?.trim() || 'Verified and approved for civic action.',
          moderatedBy: new mongoose.Types.ObjectId(actor.id),
          moderatedAt: new Date()
        }
      },
      { new: true, ...(session ? { session } : {}) }
    ).select('+privateLocation');

    if (!report) {
      const existing = await Report.findById(reportId, null, session ? { session } : {});
      if (!existing) {
        throw ApiError.notFound('Report not found');
      }
      throw ApiError.conflict(
        `Report cannot be approved because its status is ${existing.moderationStatus}`,
        'REPORT_ALREADY_MODERATED'
      );
    }

    // Check defensive guard in case an issue already exists for this report
    const existingIssue = await Issue.findOne({ sourceReportId: report._id }, null, session ? { session } : {});
    if (existingIssue) {
      throw ApiError.conflict(
        'An issue has already been created for this report',
        'ISSUE_ALREADY_EXISTS'
      );
    }

    const approvedAt = new Date();
    const issueDocs = await Issue.create(
      [
        {
          issueCode: generateIssueCode(),
          sourceReportId: report._id,
          title: report.title,
          description: report.description,
          category: overrides?.category || report.category,
          subcategory: report.subcategory || undefined,
          urgency: overrides?.urgency || report.urgency,
          status: 'Open',
          areaLabel: report.publicAreaLabel,
          isSensitiveLocation: report.isSensitiveLocation,
          approximateRadiusMeters: report.approximateRadiusMeters,
          // Only generalized/approximate coordinates are copied to the public Issue
          location: report.publicLocation,
          hasPhoto: Boolean(report.photo?.filename),
          photoFilename: report.photo?.filename,
          photoMimeType: report.photo?.mimeType,
          aiSummary: report.aiSummary,
          approvedBy: new mongoose.Types.ObjectId(actor.id),
          approvedAt,
          latestRemarks: remarks?.trim() || 'Approved by moderator and queued for assignment.',
          duplicateCount: 0
        }
      ],
      opts
    );

    const issue = issueDocs[0];

    report.linkedIssueId = issue._id;
    await report.save(session ? { session } : {});

    await StatusHistory.create(
      [
        {
          entityType: 'Report',
          entityId: report._id,
          action: 'REPORT_APPROVED',
          previousStatus: 'Pending',
          newStatus: 'Approved',
          actorId: new mongoose.Types.ObjectId(actor.id),
          actorRole: actor.role,
          remarks: remarks?.trim() || 'Report approved and converted into public issue.',
          relatedIssueId: issue._id
        },
        {
          entityType: 'Issue',
          entityId: issue._id,
          action: 'ISSUE_CREATED',
          newStatus: 'Open',
          actorId: new mongoose.Types.ObjectId(actor.id),
          actorRole: actor.role,
          remarks: remarks?.trim() || `Issue ${issue.issueCode} created from approved report.`,
          relatedReportId: report._id
        }
      ],
      opts
    );

    return {
      report: formatReportDTO(report, true),
      issue: {
        id: String(issue._id),
        issueCode: issue.issueCode,
        title: issue.title,
        status: issue.status,
        category: issue.category,
        urgency: issue.urgency,
        areaLabel: issue.areaLabel,
        approximateRadiusMeters: issue.approximateRadiusMeters,
        location: issue.location,
        sourceReportId: String(issue.sourceReportId),
        createdAt: issue.createdAt
      }
    };
  });

  await createNotification({
    recipientId: String(result.report.reporterId),
    type: 'REPORT_APPROVED',
    title: `Report approved (${result.issue.issueCode})`,
    message: `"${result.issue.title}" is now live on the public community issue map.`,
    relatedReportId: reportId,
    relatedIssueId: result.issue.id,
    link: `/issues/${result.issue.id}`
  }).catch(() => {});

  await notifyAreaSubscribers(result.issue.areaLabel, String(result.report.reporterId), {
    type: 'AREA_ALERT',
    title: `New approved issue in ${result.issue.areaLabel}`,
    message: `${result.issue.category}: ${result.issue.title} (${result.issue.issueCode})`,
    relatedIssueId: result.issue.id,
    link: `/issues/${result.issue.id}`
  });

  return { ...result, usedTransaction };
}

export async function rejectReport(
  reportId: string,
  actor: AuthenticatedUser,
  remarks: string
) {
  const { result, usedTransaction } = await withOptionalTransaction(async (session) => {
    const opts = session ? { session, ordered: true } : {};

    const report = await Report.findOneAndUpdate(
      { _id: reportId, moderationStatus: 'Pending' },
      {
        $set: {
          moderationStatus: 'Rejected',
          moderationRemarks: remarks.trim(),
          moderatedBy: new mongoose.Types.ObjectId(actor.id),
          moderatedAt: new Date()
        }
      },
      { new: true, ...(session ? { session } : {}) }
    );

    if (!report) {
      const existing = await Report.findById(reportId, null, session ? { session } : {});
      if (!existing) throw ApiError.notFound('Report not found');
      throw ApiError.conflict(
        `Report cannot be rejected because its status is ${existing.moderationStatus}`,
        'REPORT_ALREADY_MODERATED'
      );
    }

    await StatusHistory.create(
      [
        {
          entityType: 'Report',
          entityId: report._id,
          action: 'REPORT_REJECTED',
          previousStatus: 'Pending',
          newStatus: 'Rejected',
          actorId: new mongoose.Types.ObjectId(actor.id),
          actorRole: actor.role,
          remarks: remarks.trim()
        }
      ],
      opts
    );

    return { report: formatReportDTO(report, true) };
  });

  await createNotification({
    recipientId: String(result.report.reporterId),
    type: 'REPORT_REJECTED',
    title: 'Report not approved',
    message: `Your report "${result.report.title}" was rejected: ${remarks.trim()}`,
    relatedReportId: reportId,
    link: `/reports/${reportId}`
  }).catch(() => {});

  return { ...result, usedTransaction };
}

export async function markReportDuplicate(
  reportId: string,
  issueId: string,
  actor: AuthenticatedUser,
  remarks?: string
) {
  const { result, usedTransaction } = await withOptionalTransaction(async (session) => {
    const opts = session ? { session, ordered: true } : {};

    const targetIssue = await Issue.findById(issueId, null, session ? { session } : {});
    if (!targetIssue) {
      throw ApiError.notFound('Target issue to link duplicate to was not found');
    }

    const report = await Report.findOneAndUpdate(
      { _id: reportId, moderationStatus: 'Pending' },
      {
        $set: {
          moderationStatus: 'Duplicate',
          moderationRemarks:
            remarks?.trim() || `Marked as duplicate of issue ${targetIssue.issueCode}.`,
          moderatedBy: new mongoose.Types.ObjectId(actor.id),
          moderatedAt: new Date(),
          linkedIssueId: targetIssue._id,
          duplicateOfIssueId: targetIssue._id
        }
      },
      { new: true, ...(session ? { session } : {}) }
    );

    if (!report) {
      const existing = await Report.findById(reportId, null, session ? { session } : {});
      if (!existing) throw ApiError.notFound('Report not found');
      throw ApiError.conflict(
        `Report cannot be marked duplicate because its status is ${existing.moderationStatus}`,
        'REPORT_ALREADY_MODERATED'
      );
    }

    const updatedIssue = await Issue.findByIdAndUpdate(
      targetIssue._id,
      { $inc: { duplicateCount: 1 } },
      { new: true, ...(session ? { session } : {}) }
    );

    const historyRemark =
      remarks?.trim() || `Duplicate report linked to existing issue ${targetIssue.issueCode}.`;

    await StatusHistory.create(
      [
        {
          entityType: 'Report',
          entityId: report._id,
          action: 'REPORT_MARKED_DUPLICATE',
          previousStatus: 'Pending',
          newStatus: 'Duplicate',
          actorId: new mongoose.Types.ObjectId(actor.id),
          actorRole: actor.role,
          remarks: historyRemark,
          relatedIssueId: targetIssue._id
        },
        {
          entityType: 'Issue',
          entityId: targetIssue._id,
          action: 'DUPLICATE_LINKED',
          previousStatus: targetIssue.status,
          newStatus: targetIssue.status,
          actorId: new mongoose.Types.ObjectId(actor.id),
          actorRole: actor.role,
          remarks: historyRemark,
          relatedReportId: report._id
        }
      ],
      opts
    );

    return {
      report: formatReportDTO(report, true),
      issue: {
        id: String(updatedIssue!._id),
        issueCode: updatedIssue!.issueCode,
        title: updatedIssue!.title,
        duplicateCount: updatedIssue!.duplicateCount
      }
    };
  });

  await createNotification({
    recipientId: String(result.report.reporterId),
    type: 'REPORT_DUPLICATE',
    title: `Report linked to ${result.issue.issueCode}`,
    message: `Your report "${result.report.title}" was linked to an existing public issue so updates stay together.`,
    relatedReportId: reportId,
    relatedIssueId: result.issue.id,
    link: `/issues/${result.issue.id}`
  }).catch(() => {});

  return { ...result, usedTransaction };
}

export async function flagReport(
  reportId: string,
  isFlagged: boolean,
  reason?: string
) {
  const report = await Report.findByIdAndUpdate(
    reportId,
    {
      $set: {
        isFlagged,
        flagReason: isFlagged ? reason?.trim() || 'Flagged for closer moderation review.' : undefined
      }
    },
    { new: true }
  );
  if (!report) throw ApiError.notFound('Report not found');
  return formatReportDTO(report, true);
}

/**
 * Provides an explainable Moderator Assistant dossier for a report.
 * Combines deterministic keyword NLP, proximity/text duplicate scoring,
 * extractive summarization, and a human-in-the-loop review checklist.
 */
export async function getModeratorAssistant(reportId: string) {
  const report = await Report.findById(reportId);
  if (!report) throw ApiError.notFound('Report not found');

  const potentialDuplicates = await findPotentialDuplicates(reportId);
  const categorySuggestion = suggestCategory(report.title, report.description);
  const prioritySuggestion = suggestPriority({
    title: report.title,
    description: report.description,
    category: report.category,
    similarCount: potentialDuplicates.length
  });
  const summary = generateReportSummary(report.title, report.description);

  const checklist: { item: string; status: 'ok' | 'review' }[] = [
    {
      item: `Verify category matches description (resident: ${report.category}, suggested: ${categorySuggestion.suggestedCategory})`,
      status: report.category === categorySuggestion.suggestedCategory ? 'ok' : 'review'
    },
    {
      item:
        potentialDuplicates.length > 0
          ? `Inspect ${potentialDuplicates.length} nearby potential duplicate issue${potentialDuplicates.length === 1 ? '' : 's'}`
          : 'No high-similarity nearby duplicates detected',
      status: potentialDuplicates.length > 0 ? 'review' : 'ok'
    },
    {
      item: report.isSensitiveLocation
        ? 'Confirm sensitive location masking (±450m) obscures private details'
        : 'Confirm description contains no private home addresses or personal phone numbers',
      status: 'review'
    },
    {
      item: report.photo?.filename
        ? 'Inspect attached photo evidence for civic relevance'
        : 'No photo attached — verify clarity of text description',
      status: report.photo?.filename ? 'review' : 'ok'
    }
  ];

  return {
    reportId: String(report._id),
    summary: {
      text: summary,
      method: 'extractive_text_scoring',
      note: 'Original description is always preserved unchanged.'
    },
    categorySuggestion,
    prioritySuggestion,
    potentialDuplicates,
    checklist,
    methodsUsed: {
      category: 'deterministic_weighted_keyword_nlp',
      priority: 'explainable_heuristic_scoring',
      duplicates: 'haversine_proximity_and_jaccard_text_similarity',
      summary: 'extractive_sentence_scoring',
      imageClassification: 'unconfigured_external_model_interface'
    }
  };
}

export async function listReopenRequests() {
  const issues = await Issue.find({
    status: 'Resolved',
    reopenRequestedCount: { $gt: 0 }
  })
    .populate('assignedTo', 'name')
    .sort({ updatedAt: -1 })
    .limit(50);

  return issues.map((iss) => ({
    id: String(iss._id),
    issueCode: iss.issueCode,
    title: iss.title,
    category: iss.category,
    areaLabel: iss.areaLabel,
    reopenRequestedCount: iss.reopenRequestedCount,
    resolutionNotes: iss.resolutionNotes || '',
    resolvedAt: iss.resolvedAt || null
  }));
}

export async function reopenIssueByModerator(
  issueId: string,
  actor: AuthenticatedUser,
  reason: string
) {
  const issue = await Issue.findById(issueId);
  if (!issue) throw ApiError.notFound('Issue not found');
  if (issue.status !== 'Resolved') {
    throw ApiError.conflict('Only resolved issues can be reopened by moderation');
  }

  issue.status = 'Open';
  issue.resolvedAt = undefined;
  issue.reopenRequestedCount = 0;
  issue.latestRemarks = `REOPENED by moderator: ${reason.trim()}`;
  await issue.save();

  await ResolutionFeedback.updateMany(
    { issueId: issue._id, reopenRequested: true },
    { $set: { reopenRequested: false } }
  );

  await StatusHistory.create({
    entityType: 'Issue',
    entityId: issue._id,
    action: 'ISSUE_REOPENED',
    previousStatus: 'Resolved',
    newStatus: 'Open',
    actorId: new mongoose.Types.ObjectId(actor.id),
    actorRole: actor.role,
    remarks: reason.trim()
  });

  const srcReport = await Report.findById(issue.sourceReportId).select('reporterId');
  if (srcReport) {
    await createNotification({
      recipientId: srcReport.reporterId,
      type: 'ISSUE_STATUS_CHANGED',
      title: `Issue ${issue.issueCode} reopened`,
      message: `A moderator reopened "${issue.title}" for additional civic review: ${reason.trim()}`,
      relatedIssueId: issue._id,
      link: `/issues/${String(issue._id)}`
    }).catch(() => {});
  }

  return {
    id: String(issue._id),
    issueCode: issue.issueCode,
    status: issue.status
  };
}
