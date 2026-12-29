import { Router } from 'express';
import * as authController from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { authRateLimiter } from '../middleware/rateLimit';
import { validate } from '../middleware/validate';
import {
  changePasswordSchema,
  loginSchema,
  notificationPrefsSchema,
  registerSchema,
  updateProfileSchema
} from '../validators/auth.validator';

const router = Router();

router.post('/register', authRateLimiter, validate({ body: registerSchema }), authController.register);
router.post('/login', authRateLimiter, validate({ body: loginSchema }), authController.login);
router.post('/logout', authController.logout);

router.get('/me', authenticate, authController.me);
router.patch('/profile', authenticate, validate({ body: updateProfileSchema }), authController.updateProfile);
router.post(
  '/change-password',
  authenticate,
  validate({ body: changePasswordSchema }),
  authController.changePassword
);
router.patch(
  '/notification-prefs',
  authenticate,
  validate({ body: notificationPrefsSchema }),
  authController.updateNotificationPrefs
);
router.get(
  '/coordinators',
  authenticate,
  authorize('moderator', 'coordinator'),
  authController.listCoordinators
);

export default router;
