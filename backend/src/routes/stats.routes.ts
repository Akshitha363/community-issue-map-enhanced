import { Router } from 'express';
import * as statsController from '../controllers/stats.controller';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();

router.get('/public', statsController.publicStats);
router.get('/moderation', authenticate, authorize('moderator', 'coordinator'), statsController.moderationStats);

export default router;
