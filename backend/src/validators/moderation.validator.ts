import { z } from 'zod';
import { objectIdSchema } from './auth.validator';
import { REPORT_CATEGORIES, URGENCY_LEVELS } from '../utils/transitions';

export const approveReportSchema = z
  .object({
    remarks: z.string().trim().max(1000).optional(),
    category: z.enum(REPORT_CATEGORIES).optional(),
    urgency: z.enum(URGENCY_LEVELS).optional()
  })
  .strict();

export const flagReportSchema = z
  .object({
    isFlagged: z.boolean(),
    reason: z.string().trim().max(500).optional()
  })
  .strict();

export const reopenIssueSchema = z
  .object({
    reason: z.string().trim().min(5, 'Please provide a reason for reopening').max(500)
  })
  .strict();

export const rejectReportSchema = z
  .object({
    remarks: z.string().trim().min(5, 'Please provide a reason for rejection').max(1000)
  })
  .strict();

export const duplicateReportSchema = z
  .object({
    issueId: objectIdSchema,
    remarks: z.string().trim().max(1000).optional()
  })
  .strict();
