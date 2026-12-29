import path from 'path';
import fs from 'fs';
import { Request, Response } from 'express';
import * as reportService from '../services/report.service';
import { UPLOAD_ROOT, safeDeleteUploadedFile } from '../middleware/upload';
import { asyncHandler } from '../utils/asyncHandler';
import { sendPaginated, sendSuccess } from '../utils/ApiResponse';
import { ApiError } from '../utils/ApiError';

export const createReport = asyncHandler(async (req: Request, res: Response) => {
  try {
    const report = await reportService.createReport(req.user!, req.body, req.file);
    sendSuccess(res, report, 201, 'Report submitted and queued for moderation');
  } catch (err) {
    if (req.file) safeDeleteUploadedFile(req.file.filename);
    throw err;
  }
});

export const listMyReports = asyncHandler(async (req: Request, res: Response) => {
  const { items, pagination } = await reportService.listMyReports(req.user!, req.query);
  sendPaginated(res, items, pagination);
});

export const getReportById = asyncHandler(async (req: Request, res: Response) => {
  const result = await reportService.getReportByIdAuthorized(String(req.params.id), req.user!);
  sendSuccess(res, result);
});

export const updateReport = asyncHandler(async (req: Request, res: Response) => {
  const report = await reportService.updateOwnPendingReport(
    String(req.params.id),
    req.user!,
    req.body,
    req.file
  );
  sendSuccess(res, report, 200, 'Report updated successfully');
});

export const deleteReport = asyncHandler(async (req: Request, res: Response) => {
  const result = await reportService.deleteOwnPendingReport(String(req.params.id), req.user!);
  sendSuccess(res, result, 200, 'Pending report deleted successfully');
});

export const getReportPhoto = asyncHandler(async (req: Request, res: Response) => {
  const photo = await reportService.getReportPhotoAuthorized(String(req.params.id), req.user!);
  const safeBase = path.basename(photo.filename);
  const fullPath = path.join(UPLOAD_ROOT, safeBase);
  if (!fullPath.startsWith(UPLOAD_ROOT) || !fs.existsSync(fullPath)) {
    throw ApiError.notFound('Photo file not found on server');
  }
  res.setHeader('Content-Type', photo.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.sendFile(fullPath);
});
