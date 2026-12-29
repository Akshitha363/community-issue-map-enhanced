import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { idParamSchema } from '../validators/auth.validator';
import { asyncHandler } from '../utils/asyncHandler';
import { sendPaginated, sendSuccess } from '../utils/ApiResponse';
import {
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead
} from '../services/notification.service';

const router = Router();
router.use(authenticate);

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  unreadOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true')
});

router.get(
  '/',
  validate({ query: listQuerySchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const result = await listUserNotifications(req.user!.id, req.query);
    sendPaginated(res, result.items, result.pagination, { unreadCount: result.unreadCount });
  })
);

router.patch(
  '/read-all',
  asyncHandler(async (req: Request, res: Response) => {
    const result = await markAllNotificationsRead(req.user!.id);
    sendSuccess(res, result, 200, 'All notifications marked as read');
  })
);

router.patch(
  '/:id/read',
  validate({ params: idParamSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const result = await markNotificationRead(req.user!.id, String(req.params.id));
    sendSuccess(res, result);
  })
);

export default router;
