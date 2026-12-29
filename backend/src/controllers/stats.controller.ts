import { Request, Response } from 'express';
import * as statsService from '../services/stats.service';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/ApiResponse';

export const publicStats = asyncHandler(async (_req: Request, res: Response) => {
  const stats = await statsService.getPublicStats();
  sendSuccess(res, stats);
});

export const moderationStats = asyncHandler(async (_req: Request, res: Response) => {
  const stats = await statsService.getModerationStats();
  sendSuccess(res, stats);
});
