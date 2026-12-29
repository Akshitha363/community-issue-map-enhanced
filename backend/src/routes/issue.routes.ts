import { Router } from 'express';
import * as issueController from '../controllers/issue.controller';
import { authenticate, optionalAuthenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { handleSinglePhotoUpload } from '../middleware/upload';
import { validate } from '../middleware/validate';
import { idParamSchema } from '../validators/auth.validator';
import {
  assignIssueSchema,
  escalateIssueSchema,
  listIssuesQuerySchema,
  updateIssueStatusSchema
} from '../validators/issue.validator';

const router = Router();

// Public issue endpoints (approved issues only, generalized coordinates only)
router.get(
  '/',
  optionalAuthenticate,
  validate({ query: listIssuesQuerySchema }),
  issueController.listIssues
);
router.get('/:id', validate({ params: idParamSchema }), issueController.getIssueById);
router.get('/:id/photo', validate({ params: idParamSchema }), issueController.getIssuePhoto);
router.get(
  '/:id/resolution-photo',
  validate({ params: idParamSchema }),
  issueController.getResolutionPhoto
);
router.get('/:id/history', validate({ params: idParamSchema }), issueController.getIssueHistory);
router.get(
  '/:id/assignments',
  authenticate,
  authorize('moderator', 'coordinator'),
  validate({ params: idParamSchema }),
  issueController.getIssueAssignments
);

// Civic Coordinator workflow endpoints
router.post(
  '/:id/assign',
  authenticate,
  authorize('coordinator'),
  validate({ params: idParamSchema, body: assignIssueSchema }),
  issueController.assignIssue
);

router.post(
  '/:id/escalate',
  authenticate,
  authorize('coordinator'),
  validate({ params: idParamSchema, body: escalateIssueSchema }),
  issueController.escalateIssue
);

router.patch(
  '/:id/status',
  authenticate,
  authorize('coordinator'),
  validate({ params: idParamSchema, body: updateIssueStatusSchema }),
  issueController.updateStatus
);

router.post(
  '/:id/resolution-evidence',
  authenticate,
  authorize('coordinator'),
  validate({ params: idParamSchema }),
  handleSinglePhotoUpload,
  issueController.uploadResolutionEvidence
);

export default router;
