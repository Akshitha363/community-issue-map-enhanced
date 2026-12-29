import { Request, Response } from 'express';
import { isDatabaseConnected, checkTransactionSupport } from '../config/db';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/ApiResponse';

export const getHealth = asyncHandler(async (_req: Request, res: Response) => {
  const dbConnected = isDatabaseConnected();
  const transactionsSupported = dbConnected ? await checkTransactionSupport() : false;

  sendSuccess(
    res,
    {
      status: dbConnected ? 'ok' : 'degraded',
      service: 'community-issue-map-api',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      database: {
        connected: dbConnected,
        transactionsSupported
      }
    },
    dbConnected ? 200 : 503
  );
});
