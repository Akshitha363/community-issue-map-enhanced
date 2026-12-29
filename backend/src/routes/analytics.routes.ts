import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/ApiResponse';
import { validate } from '../middleware/validate';
import { getAdvancedAnalytics } from '../services/analytics.service';
import { detectSpatialHotspots } from '../services/hotspot.service';
import { ISSUE_STATUSES, REPORT_CATEGORIES } from '../utils/transitions';

const router = Router();

const analyticsQuerySchema = z.object({
  fromDate: z.string().trim().max(40).optional(),
  toDate: z.string().trim().max(40).optional()
});

const hotspotsQuerySchema = z.object({
  epsMeters: z.coerce.number().finite().min(150).max(2500).optional(),
  minPoints: z.coerce.number().int().min(2).max(10).optional(),
  status: z.enum(ISSUE_STATUSES).optional(),
  category: z.enum(REPORT_CATEGORIES).optional()
});

// Public aggregate analytics (zero private resident data exposed)
router.get(
  '/',
  validate({ query: analyticsQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const data = await getAdvancedAnalytics(req.query as { fromDate?: string; toDate?: string });
    sendSuccess(res, data);
  })
);

// Public spatial hotspot clustering (DBSCAN over generalized coordinates only)
router.get(
  '/hotspots',
  validate({ query: hotspotsQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const data = await detectSpatialHotspots(
      req.query as { epsMeters?: number; minPoints?: number; status?: string; category?: string }
    );
    sendSuccess(res, data);
  })
);

export default router;
