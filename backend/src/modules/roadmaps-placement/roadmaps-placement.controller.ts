import { Request, Response } from 'express';
import {
  AdminBulkImportPlacementQuestionsDtoSchema,
  AdminCreatePlacementQuestionDtoSchema,
  AdminCreatePlacementTestDtoSchema,
  AdminCreateRoadmapDtoSchema,
  AdminPlacementTestListQuerySchema,
  AdminRoadmapListQuerySchema,
  AdminUpdatePlacementQuestionDtoSchema,
  AdminUpdatePlacementTestDtoSchema,
  AdminUpdateRoadmapDtoSchema,
  ClaimPlacementAttemptDtoSchema,
  PlacementAttemptIdParamSchema,
  PlacementQuestionIdParamSchema,
  PlacementSlugParamSchema,
  PlacementTestIdParamSchema,
  RoadmapIdParamSchema,
  RoadmapSlugParamSchema,
  StartPlacementAttemptDtoSchema,
  SubmitPlacementAttemptDtoSchema,
  UserRole,
} from '@techa/shared';
import { sendSuccess } from '../../core/utils/api-response';
import { hashIpAddress } from '../auth/auth.security';
import { extractAdminActor } from '../admin/authz/permissions.middleware';
import { RequestAuditContext } from '../admin/media/media.service';
import { roadmapsService } from './roadmaps.service';
import { placementService } from './placement.service';

function getAuditContext(req: Request): RequestAuditContext {
  return {
    requestId: req.id ? String(req.id) : 'unknown',
    ipHash: hashIpAddress(req.ip),
    userAgent: req.get('user-agent') || null,
  };
}

function getHeaderGuestToken(req: Request): string | undefined {
  const headerVal = req.headers['x-placement-guest-token'];
  if (typeof headerVal === 'string' && headerVal.trim().length > 0) {
    return headerVal.trim();
  }
  return undefined;
}

export class RoadmapsPlacementController {
  // -------------------------------------------------------------------------
  // 1. Public / Student Roadmaps
  // -------------------------------------------------------------------------

  public listRoadmaps = async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?._id ? req.user._id.toString() : undefined;
    const data = await roadmapsService.listPublishedRoadmaps(userId);
    sendSuccess(res, data, 200);
  };

  public getRoadmapBySlug = async (req: Request, res: Response): Promise<void> => {
    const { slug } = RoadmapSlugParamSchema.parse(req.params);
    const userId = req.user?._id ? req.user._id.toString() : undefined;
    const data = await roadmapsService.getPublishedRoadmapBySlug(slug, userId);
    sendSuccess(res, data, 200);
  };

  public getAccountRoadmap = async (req: Request, res: Response): Promise<void> => {
    const data = await roadmapsService.getAccountRoadmapOverview(req.user._id.toString());
    sendSuccess(res, data, 200);
  };

  // -------------------------------------------------------------------------
  // 2. Public / Student Placement Tests
  // -------------------------------------------------------------------------

  public listPlacementTests = async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?._id ? req.user._id.toString() : undefined;
    const data = await placementService.listPublishedPlacementTests(userId);
    sendSuccess(res, data, 200);
  };

  public getPlacementTestBySlug = async (req: Request, res: Response): Promise<void> => {
    const { slug } = PlacementSlugParamSchema.parse(req.params);
    const userId = req.user?._id ? req.user._id.toString() : undefined;
    const data = await placementService.getPublishedPlacementTestBySlug(slug, userId);
    sendSuccess(res, data, 200);
  };

  public startPlacementAttempt = async (req: Request, res: Response): Promise<void> => {
    const { slug } = PlacementSlugParamSchema.parse(req.params);
    const dto = StartPlacementAttemptDtoSchema.parse(req.body ?? {});
    const userId = req.user?._id ? req.user._id.toString() : undefined;
    const data = await placementService.startPlacementAttempt(slug, dto, userId);
    sendSuccess(res, data, 201);
  };

  public submitPlacementAttempt = async (req: Request, res: Response): Promise<void> => {
    const { attemptId } = PlacementAttemptIdParamSchema.parse(req.params);
    const dto = SubmitPlacementAttemptDtoSchema.parse(req.body);
    const userId = req.user?._id ? req.user._id.toString() : undefined;
    const headerGuestToken = getHeaderGuestToken(req);
    const data = await placementService.submitPlacementAttempt(
      attemptId,
      dto,
      userId,
      headerGuestToken
    );
    sendSuccess(res, data, 200);
  };

  public claimPlacementAttempt = async (req: Request, res: Response): Promise<void> => {
    const { attemptId } = PlacementAttemptIdParamSchema.parse(req.params);
    const { guestToken } = ClaimPlacementAttemptDtoSchema.parse({
      guestToken: req.body?.guestToken || getHeaderGuestToken(req),
    });
    const data = await placementService.claimGuestPlacementAttempt(
      attemptId,
      guestToken,
      req.user._id.toString()
    );
    sendSuccess(res, data, 200);
  };

  public getPlacementAttemptResult = async (req: Request, res: Response): Promise<void> => {
    const { attemptId } = PlacementAttemptIdParamSchema.parse(req.params);
    const userId = req.user?._id ? req.user._id.toString() : undefined;
    const roles: UserRole[] = Array.isArray(req.user?.roles) ? req.user.roles : [];
    const headerGuestToken = getHeaderGuestToken(req);
    const data = await placementService.getPlacementAttemptResult(
      attemptId,
      userId,
      roles,
      headerGuestToken
    );
    sendSuccess(res, data, 200);
  };

  // -------------------------------------------------------------------------
  // 3. Admin Roadmap Endpoints
  // -------------------------------------------------------------------------

  public listAdminRoadmaps = async (req: Request, res: Response): Promise<void> => {
    const query = AdminRoadmapListQuerySchema.parse(req.query);
    const data = await roadmapsService.listAdminRoadmaps(query);
    sendSuccess(res, data, 200);
  };

  public getAdminRoadmap = async (req: Request, res: Response): Promise<void> => {
    const { id } = RoadmapIdParamSchema.parse(req.params);
    const data = await roadmapsService.getAdminRoadmap(id);
    sendSuccess(res, data, 200);
  };

  public createAdminRoadmap = async (req: Request, res: Response): Promise<void> => {
    const dto = AdminCreateRoadmapDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const data = await roadmapsService.createAdminRoadmap(dto, actor, getAuditContext(req));
    sendSuccess(res, data, 201);
  };

  public updateAdminRoadmap = async (req: Request, res: Response): Promise<void> => {
    const { id } = RoadmapIdParamSchema.parse(req.params);
    const dto = AdminUpdateRoadmapDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const data = await roadmapsService.updateAdminRoadmap(id, dto, actor, getAuditContext(req));
    sendSuccess(res, data, 200);
  };

  public deleteAdminRoadmap = async (req: Request, res: Response): Promise<void> => {
    const { id } = RoadmapIdParamSchema.parse(req.params);
    const actor = extractAdminActor(req);
    const data = await roadmapsService.deleteAdminRoadmap(id, actor, getAuditContext(req));
    sendSuccess(res, data, 200);
  };

  // -------------------------------------------------------------------------
  // 4. Admin Placement Test, Question Bank, Bulk Import & Analytics
  // -------------------------------------------------------------------------

  public listAdminPlacementTests = async (req: Request, res: Response): Promise<void> => {
    const query = AdminPlacementTestListQuerySchema.parse(req.query);
    const data = await placementService.listAdminPlacementTests(query);
    sendSuccess(res, data, 200);
  };

  public getAdminPlacementTest = async (req: Request, res: Response): Promise<void> => {
    const { testId } = PlacementTestIdParamSchema.parse({
      testId: req.params.testId || req.params.id,
    });
    const data = await placementService.getAdminPlacementTest(testId);
    sendSuccess(res, data, 200);
  };

  public createAdminPlacementTest = async (req: Request, res: Response): Promise<void> => {
    const dto = AdminCreatePlacementTestDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const data = await placementService.createAdminPlacementTest(dto, actor, getAuditContext(req));
    sendSuccess(res, data, 201);
  };

  public updateAdminPlacementTest = async (req: Request, res: Response): Promise<void> => {
    const { testId } = PlacementTestIdParamSchema.parse({
      testId: req.params.testId || req.params.id,
    });
    const dto = AdminUpdatePlacementTestDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const data = await placementService.updateAdminPlacementTest(
      testId,
      dto,
      actor,
      getAuditContext(req)
    );
    sendSuccess(res, data, 200);
  };

  public deleteAdminPlacementTest = async (req: Request, res: Response): Promise<void> => {
    const { testId } = PlacementTestIdParamSchema.parse({
      testId: req.params.testId || req.params.id,
    });
    const actor = extractAdminActor(req);
    const data = await placementService.deleteAdminPlacementTest(
      testId,
      actor,
      getAuditContext(req)
    );
    sendSuccess(res, data, 200);
  };

  public listAdminPlacementQuestions = async (req: Request, res: Response): Promise<void> => {
    const { testId } = PlacementTestIdParamSchema.parse(req.params);
    const data = await placementService.listAdminPlacementQuestions(testId);
    sendSuccess(res, data, 200);
  };

  public createAdminPlacementQuestion = async (req: Request, res: Response): Promise<void> => {
    const { testId } = PlacementTestIdParamSchema.parse(req.params);
    const dto = AdminCreatePlacementQuestionDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const data = await placementService.createAdminPlacementQuestion(
      testId,
      dto,
      actor,
      getAuditContext(req)
    );
    sendSuccess(res, data, 201);
  };

  public updateAdminPlacementQuestion = async (req: Request, res: Response): Promise<void> => {
    const { questionId } = PlacementQuestionIdParamSchema.parse(req.params);
    const dto = AdminUpdatePlacementQuestionDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const data = await placementService.updateAdminPlacementQuestion(
      questionId,
      dto,
      actor,
      getAuditContext(req)
    );
    sendSuccess(res, data, 200);
  };

  public deleteAdminPlacementQuestion = async (req: Request, res: Response): Promise<void> => {
    const { questionId } = PlacementQuestionIdParamSchema.parse(req.params);
    const actor = extractAdminActor(req);
    const data = await placementService.deleteAdminPlacementQuestion(
      questionId,
      actor,
      getAuditContext(req)
    );
    sendSuccess(res, data, 200);
  };

  public bulkImportAdminPlacementQuestions = async (req: Request, res: Response): Promise<void> => {
    const { testId } = PlacementTestIdParamSchema.parse(req.params);
    const dto = AdminBulkImportPlacementQuestionsDtoSchema.parse(req.body);
    const actor = extractAdminActor(req);
    const data = await placementService.bulkImportAdminPlacementQuestions(
      testId,
      dto.questions,
      actor,
      getAuditContext(req)
    );
    sendSuccess(res, data, 201);
  };

  public getAdminPlacementAnalytics = async (req: Request, res: Response): Promise<void> => {
    const { testId } = PlacementTestIdParamSchema.parse(req.params);
    const data = await placementService.getAdminPlacementAnalytics(testId);
    sendSuccess(res, data, 200);
  };
}

export const roadmapsPlacementController = new RoadmapsPlacementController();
