import path from 'path';
import fs from 'fs';
import { Request, Response } from 'express';
import * as issueService from '../services/issue.service';
import { UPLOAD_ROOT } from '../middleware/upload';
import { asyncHandler } from '../utils/asyncHandler';
import { sendPaginated, sendSuccess } from '../utils/ApiResponse';
import { ApiError } from '../utils/ApiError';

export const listIssues = asyncHandler(async (req: Request, res: Response) => {
  const { items, pagination } = await issueService.listPublicIssues(req.query, req.user);
  sendPaginated(res, items, pagination);
});

export const getIssueById = asyncHandler(async (req: Request, res: Response) => {
  const result = await issueService.getPublicIssueById(String(req.params.id));
  sendSuccess(res, result);
});

export const getIssuePhoto = asyncHandler(async (req: Request, res: Response) => {
  const photo = await issueService.getIssuePhoto(String(req.params.id));
  const safeBase = path.basename(photo.filename);
  const fullPath = path.join(UPLOAD_ROOT, safeBase);
  if (!fullPath.startsWith(UPLOAD_ROOT) || !fs.existsSync(fullPath)) {
    throw ApiError.notFound('Photo file not found on server');
  }
  res.setHeader('Content-Type', photo.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(fullPath);
});

export const assignIssue = asyncHandler(async (req: Request, res: Response) => {
  const issue = await issueService.assignOrReassignIssue(
    String(req.params.id),
    req.body.assigneeId,
    req.user!,
    req.body.remarks,
    req.body.department
  );
  sendSuccess(res, issue, 200, 'Issue assignment updated');
});

export const escalateIssue = asyncHandler(async (req: Request, res: Response) => {
  const issue = await issueService.escalateIssue(
    String(req.params.id),
    req.user!,
    req.body.reason
  );
  sendSuccess(res, issue, 200, 'Issue escalated for priority attention');
});

export const updateStatus = asyncHandler(async (req: Request, res: Response) => {
  const issue = await issueService.updateIssueStatus(
    String(req.params.id),
    req.body.status,
    req.user!,
    {
      remarks: req.body.remarks,
      resolutionNotes: req.body.resolutionNotes,
      assigneeId: req.body.assigneeId,
      estimatedCompletionDate: req.body.estimatedCompletionDate
    }
  );
  sendSuccess(res, issue, 200, `Issue status updated to ${issue.status}`);
});

export const uploadResolutionEvidence = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    throw ApiError.badRequest('Please attach a JPEG, PNG, or WebP resolution photo');
  }
  const issue = await issueService.uploadResolutionEvidence(
    String(req.params.id),
    req.file,
    req.user!,
    req.body?.notes
  );
  sendSuccess(res, issue, 200, 'Resolution evidence uploaded');
});

export const getResolutionPhoto = asyncHandler(async (req: Request, res: Response) => {
  const photo = await issueService.getResolutionPhoto(String(req.params.id));
  const safeBase = path.basename(photo.filename);
  const fullPath = path.join(UPLOAD_ROOT, safeBase);
  if (!fullPath.startsWith(UPLOAD_ROOT) || !fs.existsSync(fullPath)) {
    throw ApiError.notFound('Resolution photo file not found on server');
  }
  res.setHeader('Content-Type', photo.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(fullPath);
});

export const getIssueHistory = asyncHandler(async (req: Request, res: Response) => {
  const history = await issueService.getIssueHistory(String(req.params.id));
  sendSuccess(res, history);
});

export const getIssueAssignments = asyncHandler(async (req: Request, res: Response) => {
  const assignments = await issueService.getIssueAssignments(String(req.params.id));
  sendSuccess(res, assignments);
});
