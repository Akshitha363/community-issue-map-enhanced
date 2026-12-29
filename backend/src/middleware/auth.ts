import { NextFunction, Request, Response } from 'express';
import { ApiError } from '../utils/ApiError';
import { verifyAccessToken } from '../utils/jwt';
import { User } from '../models/User';

export const AUTH_COOKIE_NAME = 'cim_token';

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  return null;
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) {
      return next(ApiError.unauthorized('Authentication token is missing'));
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch {
      return next(ApiError.unauthorized('Invalid or expired authentication token'));
    }

    const user = await User.findById(decoded.sub).select('name email role isActive');
    if (!user || !user.isActive) {
      return next(ApiError.unauthorized('Account not found or inactive'));
    }

    // Always derive actor ID and role from the verified database user record
    req.user = {
      id: String(user._id),
      email: user.email,
      name: user.name,
      role: user.role
    };

    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuthenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) return next();
    const decoded = verifyAccessToken(token);
    const user = await User.findById(decoded.sub).select('name email role isActive');
    if (user && user.isActive) {
      req.user = {
        id: String(user._id),
        email: user.email,
        name: user.name,
        role: user.role
      };
    }
    next();
  } catch {
    // Ignore invalid optional token and proceed anonymously
    next();
  }
}
