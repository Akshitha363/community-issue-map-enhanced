import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { authenticate, optionalAuthenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { idParamSchema } from '../validators/auth.validator';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/ApiResponse';
import {
  getFollowState,
  getResolutionFeedbackSummary,
  listAreaSubscriptions,
  submitResolutionFeedback,
  subscribeArea,
  toggleFollowIssue,
  unsubscribeArea
} from '../services/community.service';

const router = Router();

const feedbackSchema = z
  .object({
    verdict: z.enum(['CONFIRMED_RESOLVED', 'STILL_EXISTS']),
    comment: z.string().trim().max(600).optional(),
    requestReopen: z.boolean().optional(),
    reopenReason: z.string().trim().max(500).optional()
  })
  .strict();

const subscribeSchema = z
  .object({
    areaName: z.string().trim().min(2).max(120)
  })
  .strict();

// Issue following
router.get(
  '/issues/:id/follow',
  optionalAuthenticate,
  validate({ params: idParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const state = await getFollowState(String(req.params.id), req.user?.id);
    sendSuccess(res, state);
  })
);

router.post(
  '/issues/:id/follow',
  authenticate,
  validate({ params: idParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const state = await toggleFollowIssue(String(req.params.id), req.user!.id);
    sendSuccess(
      res,
      state,
      200,
      state.isFollowing ? 'Now following this issue' : 'Unfollowed this issue'
    );
  })
);

// Resolution confirmation feedback
router.get(
  '/issues/:id/feedback',
  optionalAuthenticate,
  validate({ params: idParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const summary = await getResolutionFeedbackSummary(String(req.params.id), req.user?.id);
    sendSuccess(res, summary);
  })
);

router.post(
  '/issues/:id/feedback',
  authenticate,
  validate({ params: idParamSchema, body: feedbackSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const summary = await submitResolutionFeedback(
      String(req.params.id),
      req.user!.id,
      req.body.verdict,
      req.body.comment,
      req.body.requestReopen,
      req.body.reopenReason
    );
    sendSuccess(res, summary, 200, 'Resolution feedback recorded');
  })
);

// Area subscriptions
router.get(
  '/subscriptions',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const subs = await listAreaSubscriptions(req.user!.id);
    sendSuccess(res, subs);
  })
);

router.post(
  '/subscriptions',
  authenticate,
  validate({ body: subscribeSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const sub = await subscribeArea(req.user!.id, req.body.areaName);
    sendSuccess(res, sub, 201, `Subscribed to updates for ${sub.areaName}`);
  })
);

router.delete(
  '/subscriptions/:id',
  authenticate,
  validate({ params: idParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const result = await unsubscribeArea(req.user!.id, String(req.params.id));
    sendSuccess(res, result, 200, 'Unsubscribed from area');
  })
);

export default router;
