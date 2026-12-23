import { Router, Request, Response } from 'express';
import { asyncHandler } from '../../core/utils/async-handler';
import { sendSuccess } from '../../core/utils/api-response';
import { landingService } from './landing.service';

export const landingRoutes = Router();

landingRoutes.get(
  '/overview',
  asyncHandler(async (_req: Request, res: Response) => {
    const data = await landingService.getOverview();
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
    sendSuccess(res, data, 200);
  })
);
