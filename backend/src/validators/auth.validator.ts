import { z } from 'zod';

export const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid MongoDB identifier format');

export const idParamSchema = z.object({
  id: objectIdSchema
});

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
    email: z.string().trim().email('Enter a valid email address').max(160),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .regex(/[A-Za-z]/, 'Password must contain at least one letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
    neighborhood: z.string().trim().max(120).optional(),
    phone: z.string().trim().max(30).optional()
  })
  .strict();

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required')
});

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    neighborhood: z.string().trim().max(120).optional(),
    phone: z.string().trim().max(30).optional()
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .max(128)
      .regex(/[A-Za-z]/, 'Password must contain at least one letter')
      .regex(/[0-9]/, 'Password must contain at least one number')
  })
  .strict();

export const notificationPrefsSchema = z
  .object({
    issueUpdates: z.boolean().optional(),
    areaAlerts: z.boolean().optional(),
    moderationAlerts: z.boolean().optional()
  })
  .strict();
