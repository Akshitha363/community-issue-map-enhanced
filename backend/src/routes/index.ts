import { Router } from 'express';
import authRoutes from './auth.routes';
import reportRoutes from './report.routes';
import moderationRoutes from './moderation.routes';
import issueRoutes from './issue.routes';
import statsRoutes from './stats.routes';
import healthRoutes from './health.routes';
import intelligenceRoutes from './intelligence.routes';
import notificationRoutes from './notification.routes';
import communityRoutes from './community.routes';
import analyticsRoutes from './analytics.routes';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/reports', reportRoutes);
router.use('/moderation', moderationRoutes);
router.use('/issues', issueRoutes);
router.use('/stats', statsRoutes);
router.use('/intelligence', intelligenceRoutes);
router.use('/notifications', notificationRoutes);
router.use('/community', communityRoutes);
router.use('/analytics', analyticsRoutes);

export default router;
