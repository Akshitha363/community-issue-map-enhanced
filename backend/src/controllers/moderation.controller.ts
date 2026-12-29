import { Request, Response } from 'express';
import * as moderationService from '../services/moderation.service';
import { findPotentialDuplicates } from '../services/duplicateDetection.service';
import { asyncHandler } from '../utils/asyncHandler';
import { sendPaginated, sendSuccess } from '../utils/ApiResponse';

export const getQueue = asyncHandler(async (req: Request, res: Response) => {
  const { items, pagination } = await moderationService.listModerationQueue(req.query);
  sendPaginated(res, items, pagination);
});

export const getPotentialDuplicates = asyncHandler(async (req: Request, res: Response) => {
  const suggestions = await findPotentialDuplicates(String(req.params.id));
  sendSuccess(res, suggestions);
});

export const getAssistantDossier = asyncHandler(async (req: Request, res: Response) => {
  const dossier = await moderationService.getModeratorAssistant(String(req.params.id));
  sendSuccess(res, dossier);
});

export const approveReport = asyncHandler(async (req: Request, res: Response) => {
  const result = await moderationService.approveReport(
    String(req.params.id),
    req.user!,
    req.body.remarks,
    { category: req.body.category, urgency: req.body.urgency }
  );
  sendSuccess(res, result, 200, 'Report approved and public issue created');
});

export const flagReport = asyncHandler(async (req: Request, res: Response) => {
  const report = await moderationService.flagReport(
    String(req.params.id),
    req.body.isFlagged,
    req.body.reason
  );
  sendSuccess(res, report, 200, req.body.isFlagged ? 'Report flagged' : 'Report flag cleared');
});

export const getReopenRequests = asyncHandler(async (_req: Request, res: Response) => {
  const items = await moderationService.listReopenRequests();
  sendSuccess(res, items);
});

export const reopenIssue = asyncHandler(async (req: Request, res: Response) => {
  const result = await moderationService.reopenIssueByModerator(
    String(req.params.id),
    req.user!,
    req.body.reason
  );
  sendSuccess(res, result, 200, 'Issue reopened and returned to Open queue');
});

export const rejectReport = asyncHandler(async (req: Request, res: Response) => {
  const result = await moderationService.rejectReport(
    String(req.params.id),
    req.user!,
    req.body.remarks
  );
  sendSuccess(res, result, 200, 'Report rejected');
});

export const markDuplicate = asyncHandler(async (req: Request, res: Response) => {
  const result = await moderationService.markReportDuplicate(
    String(req.params.id),
    req.body.issueId,
    req.user!,
    req.body.remarks
  );
  sendSuccess(res, result, 200, 'Report marked as duplicate and linked to existing issue');
});
