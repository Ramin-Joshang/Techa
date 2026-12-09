import { Request, Response } from 'express';
import { z } from 'zod';
import {
  AdminCloneSmsTemplateDtoSchema,
  AdminCreateSmsTemplateDtoSchema,
  AdminUpdateSmsConfigDtoSchema,
  AdminUpdateSmsTemplateDtoSchema,
} from '@techa/shared';
import { sendSuccess } from '../../../core/utils/api-response';
import { hashIpAddress } from '../../auth/auth.security';
import { extractAdminActor } from '../authz/permissions.middleware';
import { RequestAuditContext } from '../media/media.service';
import { kavenegarAdminService } from './kavenegar-admin.service';

const TemplateIdParamSchema = z.object({
  id: z.coerce.number().int().positive('Invalid template ID'),
});

const TemplateListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
});

function getAuditContext(req: Request): RequestAuditContext {
  return {
    requestId: req.id ? String(req.id) : 'unknown',
    ipHash: hashIpAddress(req.ip),
    userAgent: req.get('user-agent') || null,
  };
}

export class AdminSmsController {
  public getAccountInfo = async (_req: Request, res: Response): Promise<void> => {
    const info = await kavenegarAdminService.getAccountInfo();
    sendSuccess(res, info, 200);
  };

  public getAccountConfig = async (_req: Request, res: Response): Promise<void> => {
    const config = await kavenegarAdminService.getAccountConfig();
    sendSuccess(res, config, 200);
  };

  public updateAccountConfig = async (req: Request, res: Response): Promise<void> => {
    const dto = AdminUpdateSmsConfigDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const updated = await kavenegarAdminService.updateAccountConfig(dto, actor, getAuditContext(req));
    sendSuccess(res, updated, 200);
  };

  public listTemplates = async (req: Request, res: Response): Promise<void> => {
    const { page } = TemplateListQuerySchema.parse(req.query);
    const list = await kavenegarAdminService.listTemplates(page);
    sendSuccess(res, list, 200);
  };

  public getTemplate = async (req: Request, res: Response): Promise<void> => {
    const { id } = TemplateIdParamSchema.parse(req.params);
    const template = await kavenegarAdminService.getTemplate(id);
    sendSuccess(res, template, 200);
  };

  public createTemplate = async (req: Request, res: Response): Promise<void> => {
    const dto = AdminCreateSmsTemplateDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const created = await kavenegarAdminService.createTemplate(dto, actor, getAuditContext(req));
    sendSuccess(res, created, 201);
  };

  public updateTemplate = async (req: Request, res: Response): Promise<void> => {
    const { id } = TemplateIdParamSchema.parse(req.params);
    const dto = AdminUpdateSmsTemplateDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const updated = await kavenegarAdminService.updateTemplate(id, dto, actor, getAuditContext(req));
    sendSuccess(res, updated, 200);
  };

  public cloneTemplate = async (req: Request, res: Response): Promise<void> => {
    const dto = AdminCloneSmsTemplateDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const cloned = await kavenegarAdminService.cloneTemplate(dto, actor, getAuditContext(req));
    sendSuccess(res, cloned, 201);
  };

  public deleteTemplate = async (req: Request, res: Response): Promise<void> => {
    const { id } = TemplateIdParamSchema.parse(req.params);
    const actor = extractAdminActor(req);
    const result = await kavenegarAdminService.deleteTemplate(id, actor, getAuditContext(req));
    sendSuccess(res, result, 200);
  };
}

export const adminSmsController = new AdminSmsController();
