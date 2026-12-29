import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/ApiResponse';
import { REPORT_CATEGORIES } from '../utils/transitions';
import {
  checkPreSubmissionDuplicates,
  generateReportSummary,
  imageClassifier,
  suggestCategory,
  suggestPriority
} from '../services/intelligence.service';
import { authenticate } from '../middleware/auth';
import { handleSinglePhotoUpload, safeDeleteUploadedFile } from '../middleware/upload';
import fs from 'fs';

const router = Router();

const suggestSchema = z.object({
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().max(2500).default(''),
  category: z.enum(REPORT_CATEGORIES).optional(),
  similarCount: z.number().int().min(0).max(50).optional()
});

const dupCheckSchema = z.object({
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().max(2500).default(''),
  category: z.enum(REPORT_CATEGORIES).optional(),
  latitude: z.coerce.number().finite().min(-90).max(90),
  longitude: z.coerce.number().finite().min(-180).max(180)
});

router.post(
  '/suggest',
  validate({ body: suggestSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const { title, description, category, similarCount } = req.body;
    const categorySuggestion = suggestCategory(title, description);
    const chosenCategory = category || categorySuggestion.suggestedCategory;
    const prioritySuggestion = suggestPriority({
      title,
      description,
      category: chosenCategory,
      similarCount
    });
    const summary = description.length > 160 ? generateReportSummary(title, description) : description;

    sendSuccess(res, {
      category: categorySuggestion,
      priority: prioritySuggestion,
      summary: {
        text: summary,
        method: 'extractive_text_scoring',
        isCompressed: description.length > 190
      }
    });
  })
);

router.post(
  '/check-duplicates',
  validate({ body: dupCheckSchema }),
  asyncHandler(async (req: Request, res: Response) => {
    const matches = await checkPreSubmissionDuplicates(req.body);
    sendSuccess(res, matches);
  })
);

router.post(
  '/classify-image',
  authenticate,
  handleSinglePhotoUpload,
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.file) {
      const result = await imageClassifier.classify(Buffer.alloc(0), '');
      sendSuccess(res, result);
      return;
    }
    try {
      const buffer = fs.readFileSync(req.file.path);
      const result = await imageClassifier.classify(buffer, req.file.mimetype);
      sendSuccess(res, result);
    } finally {
      safeDeleteUploadedFile(req.file.filename);
    }
  })
);

export default router;
