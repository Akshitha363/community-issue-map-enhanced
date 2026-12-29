import { Router } from 'express';
import * as moderationController from '../controllers/moderation.controller';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { validate } from '../middleware/validate';
import { idParamSchema } from '../validators/auth.validator';
import { listReportsQuerySchema } from '../validators/report.validator';
import {
  approveReportSchema,
  duplicateReportSchema,
  flagReportSchema,
  rejectReportSchema,
  reopenIssueSchema
} from '../validators/moderation.validator';

const router = Router();

router.use(authenticate, authorize('moderator'));

router.get('/queue', validate({ query: listReportsQuerySchema }), moderationController.getQueue);

router.get(
  '/reports/:id/potential-duplicates',
  validate({ params: idParamSchema }),
  moderationController.getPotentialDuplicates
);

router.get(
  '/reports/:id/assistant',
  validate({ params: idParamSchema }),
  moderationController.getAssistantDossier
);

router.post(
  '/reports/:id/approve',
  validate({ params: idParamSchema, body: approveReportSchema }),
  moderationController.approveReport
);

router.post(
  '/reports/:id/reject',
  validate({ params: idParamSchema, body: rejectReportSchema }),
  moderationController.rejectReport
);

router.post(
  '/reports/:id/duplicate',
  validate({ params: idParamSchema, body: duplicateReportSchema }),
  moderationController.markDuplicate
);

router.patch(
  '/reports/:id/flag',
  validate({ params: idParamSchema, body: flagReportSchema }),
  moderationController.flagReport
);

router.get('/reopen-requests', moderationController.getReopenRequests);

router.post(
  '/issues/:id/reopen',
  validate({ params: idParamSchema, body: reopenIssueSchema }),
  moderationController.reopenIssue
);

export default router;
