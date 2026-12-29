import { Response } from 'express';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  message?: string,
  meta?: Record<string, unknown>
): Response {
  const payload: Record<string, unknown> = {
    success: true,
    data
  };
  if (message) payload.message = message;
  if (meta) payload.meta = meta;
  return res.status(statusCode).json(payload);
}

export function sendPaginated<T>(
  res: Response,
  items: T[],
  pagination: PaginationMeta,
  extraMeta?: Record<string, unknown>
): Response {
  return res.status(200).json({
    success: true,
    data: items,
    meta: {
      pagination,
      ...(extraMeta || {})
    }
  });
}
