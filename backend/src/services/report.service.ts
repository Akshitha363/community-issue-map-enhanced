import crypto from 'crypto';
import mongoose from 'mongoose';
import { Report, IReport } from '../models/Report';
import { StatusHistory } from '../models/StatusHistory';
import { ApiError } from '../utils/ApiError';
import { createGeoPoint, generalizeCoordinates, sanitizePublicAreaLabel } from '../utils/geo';
import { buildPaginationMeta, parsePagination } from '../utils/pagination';
import { safeDeleteUploadedFile } from '../middleware/upload';
import { AuthenticatedUser } from '../types/express';
import { ModerationStatus, ReportCategory, UrgencyLevel } from '../utils/transitions';
import { generateReportSummary } from './intelligence.service';
import { createNotification, notifyRole } from './notification.service';

function generateReportCode(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `RPT-${year}-${suffix}`;
}

export function formatReportDTO(report: IReport, includePrivateLocation = false) {
  const base: Record<string, unknown> = {
    id: String(report._id),
    reportCode: report.reportCode || `RPT-${String(report._id).slice(-6).toUpperCase()}`,
    reporterId:
      report.reporterId && typeof report.reporterId === 'object' && '_id' in report.reporterId
        ? String((report.reporterId as { _id: mongoose.Types.ObjectId })._id)
        : String(report.reporterId),
    reporterName:
      report.reporterId && typeof report.reporterId === 'object' && 'name' in report.reporterId
        ? (report.reporterId as { name?: string }).name
        : undefined,
    title: report.title,
    description: report.description,
    category: report.category,
    subcategory: report.subcategory || '',
    urgency: report.urgency,
    approximateLocation: report.approximateLocation,
    publicAreaLabel: report.publicAreaLabel,
    isSensitiveLocation: report.isSensitiveLocation,
    approximateRadiusMeters: report.approximateRadiusMeters,
    publicLocation: report.publicLocation,
    hasPhoto: Boolean(report.photo?.filename),
    photoUrl: report.photo?.filename ? `/api/v1/reports/${String(report._id)}/photo` : null,
    moderationStatus: report.moderationStatus,
    moderationRemarks: report.moderationRemarks || '',
    moderatedBy:
      report.moderatedBy && typeof report.moderatedBy === 'object' && 'name' in report.moderatedBy
        ? {
            id: String((report.moderatedBy as { _id: mongoose.Types.ObjectId })._id),
            name: (report.moderatedBy as { name?: string }).name
          }
        : report.moderatedBy
          ? { id: String(report.moderatedBy) }
          : null,
    moderatedAt: report.moderatedAt || null,
    linkedIssueId: report.linkedIssueId ? String(report.linkedIssueId) : null,
    duplicateOfIssueId: report.duplicateOfIssueId ? String(report.duplicateOfIssueId) : null,
    isFlagged: Boolean(report.isFlagged),
    flagReason: report.flagReason || '',
    aiSummary: report.aiSummary || '',
    createdAt: report.createdAt,
    updatedAt: report.updatedAt
  };

  if (includePrivateLocation && report.privateLocation) {
    base.privateLocation = report.privateLocation;
  }

  return base;
}

export async function createReport(
  actor: AuthenticatedUser,
  input: {
    title: string;
    description: string;
    category: ReportCategory;
    subcategory?: string;
    urgency: UrgencyLevel;
    approximateLocation: string;
    latitude: number;
    longitude: number;
    isSensitiveLocation?: boolean;
  },
  uploadedFile?: Express.Multer.File
) {
  const isSensitive = Boolean(input.isSensitiveLocation);
  const privateLocation = createGeoPoint(input.latitude, input.longitude);
  const { point: publicLocation, approximateRadiusMeters } = generalizeCoordinates(
    input.latitude,
    input.longitude,
    isSensitive
  );
  const publicAreaLabel = sanitizePublicAreaLabel(input.approximateLocation, isSensitive);

  const report = await Report.create({
    reportCode: generateReportCode(),
    reporterId: actor.id,
    title: input.title,
    description: input.description,
    category: input.category,
    subcategory: input.subcategory?.trim() || undefined,
    urgency: input.urgency,
    approximateLocation: input.approximateLocation,
    publicAreaLabel,
    isSensitiveLocation: isSensitive,
    approximateRadiusMeters,
    privateLocation,
    publicLocation,
    photo: uploadedFile
      ? {
          filename: uploadedFile.filename,
          originalName: uploadedFile.originalname.slice(0, 200),
          mimeType: uploadedFile.mimetype,
          sizeBytes: uploadedFile.size
        }
      : undefined,
    moderationStatus: 'Pending',
    aiSummary: generateReportSummary(input.title, input.description)
  });

  await StatusHistory.create({
    entityType: 'Report',
    entityId: report._id,
    action: 'REPORT_SUBMITTED',
    newStatus: 'Pending',
    actorId: actor.id,
    actorRole: actor.role,
    remarks: 'Report submitted by resident for moderation review.'
  });

  await createNotification({
    recipientId: actor.id,
    type: 'REPORT_SUBMITTED',
    title: 'Report submitted for review',
    message: `Your report "${report.title}" is now in the moderation queue.`,
    relatedReportId: report._id,
    link: `/reports/${String(report._id)}`
  }).catch(() => {});

  await notifyRole('moderator', {
    type: 'NEW_PENDING_REPORT',
    title: 'New pending report awaiting review',
    message: `${report.category} report submitted in ${report.approximateLocation}.`,
    relatedReportId: report._id,
    link: '/moderator'
  });

  return formatReportDTO(report, true);
}

export async function listMyReports(
  actor: AuthenticatedUser,
  query: {
    page?: number;
    limit?: number;
    status?: ModerationStatus;
    category?: ReportCategory;
    urgency?: UrgencyLevel;
    search?: string;
  }
) {
  const { page, limit, skip } = parsePagination(query, 10, 50);
  const filter: Record<string, unknown> = { reporterId: actor.id };

  if (query.status) filter.moderationStatus = query.status;
  if (query.category) filter.category = query.category;
  if (query.urgency) filter.urgency = query.urgency;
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
      .populate('moderatedBy', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Report.countDocuments(filter)
  ]);

  return {
    items: items.map((item) => formatReportDTO(item, true)),
    pagination: buildPaginationMeta(page, limit, total)
  };
}

export async function getReportByIdAuthorized(reportId: string, actor: AuthenticatedUser) {
  const report = await Report.findById(reportId)
    .select('+privateLocation')
    .populate('reporterId', 'name')
    .populate('moderatedBy', 'name');

  if (!report) {
    throw ApiError.notFound('Report not found');
  }

  const ownerId =
    typeof report.reporterId === 'object' && '_id' in report.reporterId
      ? String((report.reporterId as { _id: mongoose.Types.ObjectId })._id)
      : String(report.reporterId);

  const isOwner = ownerId === actor.id;
  const isStaff = actor.role === 'moderator' || actor.role === 'coordinator';

  if (!isOwner && !isStaff) {
    throw ApiError.forbidden('You do not have permission to view this report');
  }

  const history = await StatusHistory.find({
    entityType: 'Report',
    entityId: report._id
  })
    .populate('actorId', 'name role')
    .sort({ createdAt: 1 });

  return {
    report: formatReportDTO(report, isOwner || isStaff),
    history: history.map((h) => ({
      id: String(h._id),
      entityType: h.entityType,
      entityId: String(h.entityId),
      action: h.action,
      previousStatus: h.previousStatus || null,
      newStatus: h.newStatus,
      actor:
        h.actorId && typeof h.actorId === 'object' && 'name' in h.actorId
          ? {
              id: String((h.actorId as { _id: mongoose.Types.ObjectId })._id),
              name: (h.actorId as { name?: string }).name,
              role: (h.actorId as { role?: string }).role
            }
          : { id: String(h.actorId), role: h.actorRole },
      remarks: h.remarks || '',
      relatedIssueId: h.relatedIssueId ? String(h.relatedIssueId) : null,
      createdAt: h.createdAt
    }))
  };
}

export async function updateOwnPendingReport(
  reportId: string,
  actor: AuthenticatedUser,
  input: {
    title?: string;
    description?: string;
    category?: ReportCategory;
    urgency?: UrgencyLevel;
    approximateLocation?: string;
    latitude?: number;
    longitude?: number;
    isSensitiveLocation?: boolean;
    removePhoto?: boolean;
  },
  uploadedFile?: Express.Multer.File
) {
  const report = await Report.findById(reportId).select('+privateLocation');
  if (!report) {
    if (uploadedFile) safeDeleteUploadedFile(uploadedFile.filename);
    throw ApiError.notFound('Report not found');
  }

  if (String(report.reporterId) !== actor.id) {
    if (uploadedFile) safeDeleteUploadedFile(uploadedFile.filename);
    throw ApiError.forbidden('You can only edit your own reports');
  }

  if (report.moderationStatus !== 'Pending') {
    if (uploadedFile) safeDeleteUploadedFile(uploadedFile.filename);
    throw ApiError.conflict(
      `Only pending reports can be edited (current status: ${report.moderationStatus})`
    );
  }

  if (input.title !== undefined) report.title = input.title;
  if (input.description !== undefined) report.description = input.description;
  if (input.category !== undefined) report.category = input.category;
  if (input.urgency !== undefined) report.urgency = input.urgency;
  if (input.approximateLocation !== undefined) {
    report.approximateLocation = input.approximateLocation;
  }

  const sensitivityChanged = input.isSensitiveLocation !== undefined;
  const isSensitive = sensitivityChanged ? Boolean(input.isSensitiveLocation) : report.isSensitiveLocation;
  report.isSensitiveLocation = isSensitive;

  const hasLat = input.latitude !== undefined;
  const hasLng = input.longitude !== undefined;
  if (hasLat !== hasLng) {
    if (uploadedFile) safeDeleteUploadedFile(uploadedFile.filename);
    throw ApiError.badRequest('Both latitude and longitude must be provided together');
  }

  if (hasLat && hasLng) {
    report.privateLocation = createGeoPoint(input.latitude!, input.longitude!);
    const generalized = generalizeCoordinates(input.latitude!, input.longitude!, isSensitive);
    report.publicLocation = generalized.point;
    report.approximateRadiusMeters = generalized.approximateRadiusMeters;
  } else if (sensitivityChanged) {
    const [lng, lat] = report.privateLocation.coordinates;
    const generalized = generalizeCoordinates(lat, lng, isSensitive);
    report.publicLocation = generalized.point;
    report.approximateRadiusMeters = generalized.approximateRadiusMeters;
  }

  report.publicAreaLabel = sanitizePublicAreaLabel(report.approximateLocation, isSensitive);

  if (uploadedFile) {
    if (report.photo?.filename) {
      safeDeleteUploadedFile(report.photo.filename);
    }
    report.photo = {
      filename: uploadedFile.filename,
      originalName: uploadedFile.originalname.slice(0, 200),
      mimeType: uploadedFile.mimetype,
      sizeBytes: uploadedFile.size
    };
  } else if (input.removePhoto && report.photo?.filename) {
    safeDeleteUploadedFile(report.photo.filename);
    report.photo = undefined;
  }

  await report.save();

  await StatusHistory.create({
    entityType: 'Report',
    entityId: report._id,
    action: 'REPORT_UPDATED',
    previousStatus: 'Pending',
    newStatus: 'Pending',
    actorId: actor.id,
    actorRole: actor.role,
    remarks: 'Resident updated pending report details.'
  });

  return formatReportDTO(report, true);
}

export async function deleteOwnPendingReport(reportId: string, actor: AuthenticatedUser) {
  const report = await Report.findById(reportId);
  if (!report) {
    throw ApiError.notFound('Report not found');
  }

  if (String(report.reporterId) !== actor.id) {
    throw ApiError.forbidden('You can only delete your own reports');
  }

  if (report.moderationStatus !== 'Pending') {
    throw ApiError.conflict(
      `Only pending reports can be deleted (current status: ${report.moderationStatus})`
    );
  }

  const photoFilename = report.photo?.filename;
  await Report.deleteOne({ _id: report._id, moderationStatus: 'Pending' });
  await StatusHistory.deleteMany({ entityType: 'Report', entityId: report._id });

  if (photoFilename) {
    safeDeleteUploadedFile(photoFilename);
  }

  return { deleted: true, id: reportId };
}

export async function getReportPhotoAuthorized(reportId: string, actor: AuthenticatedUser) {
  const report = await Report.findById(reportId).select('reporterId photo moderationStatus');
  if (!report || !report.photo?.filename) {
    throw ApiError.notFound('Report photo not found');
  }

  const isOwner = String(report.reporterId) === actor.id;
  const isStaff = actor.role === 'moderator' || actor.role === 'coordinator';
  if (!isOwner && !isStaff) {
    throw ApiError.forbidden('You do not have permission to view this photo');
  }

  return report.photo;
}
