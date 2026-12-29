import { z } from 'zod';
import {
  DEPARTMENTS,
  ISSUE_STATUSES,
  REPORT_CATEGORIES,
  URGENCY_LEVELS
} from '../utils/transitions';
import { objectIdSchema } from './auth.validator';

export const listIssuesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  status: z.enum(ISSUE_STATUSES).optional(),
  category: z.enum(REPORT_CATEGORIES).optional(),
  urgency: z.enum(URGENCY_LEVELS).optional(),
  area: z.string().trim().max(120).optional(),
  search: z.string().trim().max(120).optional(),
  assignedTo: z.union([objectIdSchema, z.literal('me'), z.literal('unassigned')]).optional(),
  sort: z.enum(['newest', 'oldest', 'urgency']).optional(),
  fromDate: z.string().trim().max(40).optional(),
  toDate: z.string().trim().max(40).optional(),
  overdueOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  north: z.coerce.number().finite().min(-90).max(90).optional(),
  south: z.coerce.number().finite().min(-90).max(90).optional(),
  east: z.coerce.number().finite().min(-180).max(180).optional(),
  west: z.coerce.number().finite().min(-180).max(180).optional()
});

export const assignIssueSchema = z
  .object({
    assigneeId: objectIdSchema,
    department: z.enum(DEPARTMENTS).optional(),
    remarks: z.string().trim().max(1000).optional()
  })
  .strict();

export const escalateIssueSchema = z
  .object({
    reason: z.string().trim().min(5, 'Please provide an escalation reason').max(500)
  })
  .strict();

export const updateIssueStatusSchema = z
  .object({
    status: z.enum(ISSUE_STATUSES),
    remarks: z.string().trim().max(1000).optional(),
    resolutionNotes: z.string().trim().max(1500).optional(),
    assigneeId: objectIdSchema.optional(),
    estimatedCompletionDate: z.string().datetime().optional()
  })
  .strict();
