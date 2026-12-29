import { Router } from 'express';
import * as reportController from '../controllers/report.controller';
import { authenticate } from '../middleware/auth';
import { handleSinglePhotoUpload } from '../middleware/upload';
import { validate } from '../middleware/validate';
import { idParamSchema } from '../validators/auth.validator';
import {
  createReportSchema,
  listReportsQuerySchema,
  updateReportSchema
} from '../validators/report.validator';

const router = Router();

router.use(authenticate);

router.post(
  '/',
  handleSinglePhotoUpload,
  validate({ body: createReportSchema }),
  reportController.createReport
);

router.get('/mine', validate({ query: listReportsQuerySchema }), reportController.listMyReports);

router.get('/:id', validate({ params: idParamSchema }), reportController.getReportById);

router.get('/:id/photo', validate({ params: idParamSchema }), reportController.getReportPhoto);

router.patch(
  '/:id',
  validate({ params: idParamSchema }),
  handleSinglePhotoUpload,
  validate({ body: updateReportSchema }),
  reportController.updateReport
);

router.delete('/:id', validate({ params: idParamSchema }), reportController.deleteReport);

export default router;
