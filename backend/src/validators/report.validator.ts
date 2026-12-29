import { z } from 'zod';
import {
  MODERATION_STATUSES,
  REPORT_CATEGORIES,
  URGENCY_LEVELS
} from '../utils/transitions';

const boolFromForm = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .optional()
  .transform((val) => val === true || val === 'true' || val === '1');

export const createReportSchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(140),
  description: z
    .string()
    .trim()
    .min(15, 'Description must be at least 15 characters')
    .max(2500),
  category: z.enum(REPORT_CATEGORIES),
  subcategory: z.string().trim().max(80).optional(),
  urgency: z.enum(URGENCY_LEVELS).default('Medium'),
  approximateLocation: z
    .string()
    .trim()
    .min(3, 'Approximate location must be at least 3 characters')
    .max(200),
  latitude: z.coerce
    .number()
    .finite()
    .min(-90, 'Latitude must be between -90 and 90')
    .max(90, 'Latitude must be between -90 and 90'),
  longitude: z.coerce
    .number()
    .finite()
    .min(-180, 'Longitude must be between -180 and 180')
    .max(180, 'Longitude must be between -180 and 180'),
  isSensitiveLocation: boolFromForm
});

export const updateReportSchema = z.object({
  title: z.string().trim().min(5).max(140).optional(),
  description: z.string().trim().min(15).max(2500).optional(),
  category: z.enum(REPORT_CATEGORIES).optional(),
  subcategory: z.string().trim().max(80).optional(),
  urgency: z.enum(URGENCY_LEVELS).optional(),
  approximateLocation: z.string().trim().min(3).max(200).optional(),
  latitude: z.coerce.number().finite().min(-90).max(90).optional(),
  longitude: z.coerce.number().finite().min(-180).max(180).optional(),
  isSensitiveLocation: boolFromForm,
  removePhoto: boolFromForm
});

export const listReportsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  status: z.enum(MODERATION_STATUSES).optional(),
  category: z.enum(REPORT_CATEGORIES).optional(),
  subcategory: z.string().trim().max(80).optional(),
  urgency: z.enum(URGENCY_LEVELS).optional(),
  search: z.string().trim().max(120).optional(),
  fromDate: z.string().trim().max(40).optional(),
  toDate: z.string().trim().max(40).optional()
});
