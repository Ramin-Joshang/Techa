import { Request, Response } from 'express';
import { z } from 'zod';
import {
  AdminContentReportListQuerySchema,
  AdminUpdateContentReportDtoSchema,
  CreateContentReportDtoSchema,
  ObjectIdSchema,
} from '@techa/shared';
import { sendSuccess } from '../../core/utils/api-response';
import { hashIpAddress } from '../auth/auth.security';
import { extractAdminActor } from '../admin/authz/permissions.middleware';
import { RequestAuditContext } from '../admin/media/media.service';
import { contentReportsService } from './content-reports.service';

const ReportIdParamSchema = z.object({
  id: ObjectIdSchema,
});

function getAuditContext(req: Request): RequestAuditContext {
  return {
    requestId: req.id ? String(req.id) : 'unknown',
    ipHash: hashIpAddress(req.ip),
    userAgent: req.get('user-agent') || null,
  };
}

export class ContentReportsController {
  public createPublicReport = async (req: Request, res: Response): Promise<void> => {
    const dto = CreateContentReportDtoSchema.parse(req.body);
    const reporterUserId = req.user?._id ? req.user._id.toString() : null;
    const created = await contentReportsService.createReport(dto, reporterUserId);
    sendSuccess(res, created, 201, 'گزارش شما با موفقیت ثبت شد. سپاس از همراهی شما!');
  };

  public getAdminStats = async (_req: Request, res: Response): Promise<void> => {
    const stats = await contentReportsService.getAdminStats();
    sendSuccess(res, stats, 200);
  };

  public listAdminReports = async (req: Request, res: Response): Promise<void> => {
    const query = AdminContentReportListQuerySchema.parse(req.query);
    const result = await contentReportsService.listAdminReports(query);
    sendSuccess(res, result.items, 200, undefined, {
      pagination: {
        page: result.page,
        limit: result.limit,
        totalItems: result.total,
        totalPages: result.totalPages,
        hasNextPage: result.page < result.totalPages,
        hasPreviousPage: result.page > 1,
      },
    });
  };

  public updateAdminReport = async (req: Request, res: Response): Promise<void> => {
    const { id } = ReportIdParamSchema.parse(req.params);
    const dto = AdminUpdateContentReportDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const updated = await contentReportsService.updateAdminReport(id, dto, actor, getAuditContext(req));
    sendSuccess(res, updated, 200);
  };

  public deleteAdminReport = async (req: Request, res: Response): Promise<void> => {
    const { id } = ReportIdParamSchema.parse(req.params);
    const actor = extractAdminActor(req);
    const result = await contentReportsService.deleteAdminReport(id, actor, getAuditContext(req));
    sendSuccess(res, result, 200);
  };
}

export const contentReportsController = new ContentReportsController();
