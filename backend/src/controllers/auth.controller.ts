import { Request, Response } from 'express';
import { AUTH_COOKIE_NAME } from '../middleware/auth';
import { env } from '../config/env';
import * as authService from '../services/auth.service';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/ApiResponse';

const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE || env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: COOKIE_MAX_AGE_MS,
    path: '/'
  });
}

export const register = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.registerUser(req.body);
  setAuthCookie(res, result.token);
  sendSuccess(res, result, 201, 'Account created successfully');
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.loginUser(req.body);
  setAuthCookie(res, result.token);
  sendSuccess(res, result, 200, 'Signed in successfully');
});

export const logout = asyncHandler(async (_req: Request, res: Response) => {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.COOKIE_SECURE || env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/'
  });
  sendSuccess(res, { loggedOut: true }, 200, 'Signed out successfully');
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  const profile = await authService.getUserProfile(req.user!.id);
  sendSuccess(res, { user: profile });
});

export const updateProfile = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.updateUserProfile(req.user!.id, req.body);
  sendSuccess(res, { user }, 200, 'Profile updated successfully');
});

export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  await authService.changeUserPassword(
    req.user!.id,
    req.body.currentPassword,
    req.body.newPassword
  );
  sendSuccess(res, { updated: true }, 200, 'Password updated successfully');
});

export const listCoordinators = asyncHandler(async (_req: Request, res: Response) => {
  const coordinators = await authService.listCoordinators();
  sendSuccess(res, coordinators);
});

export const updateNotificationPrefs = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.updateNotificationPrefs(req.user!.id, req.body);
  sendSuccess(res, { user }, 200, 'Notification preferences updated');
});
