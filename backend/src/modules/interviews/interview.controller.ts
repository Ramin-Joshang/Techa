import { Request, Response } from 'express';
import {
  AdminBulkImportInterviewsSchema,
  AdminCreateInterviewQuestionSchema,
  AdminGraduatesListQuerySchema,
  AdminInterviewListQuerySchema,
  AdminUpdateInterviewQuestionSchema,
  AdminUpdateUserInterviewAccessSchema,
  InterviewListQuestionsQuerySchema,
  InterviewUpdateProgressSchema,
  MockInterviewRateSchema,
  MockInterviewStartSchema,
} from '@techa/shared';
import { sendSuccess } from '../../core/utils/api-response';
import { UnauthorizedError, ValidationError } from '../../core/errors/app-error';
import { interviewService } from './interview.service';
import type {
  InterviewActorContext,
  RequiredInterviewActorContext,
} from './interview-access.service';

function extractOptionalActor(req: Request): InterviewActorContext | null {
  if (!req.user?._id) return null;
  return {
    userId: String(req.user._id),
    roles: Array.isArray(req.user.roles) ? req.user.roles : [],
  };
}

function extractRequiredActor(req: Request): RequiredInterviewActorContext {
  if (!req.user?._id) {
    throw new UnauthorizedError('برای انجام این عملیات ابتدا وارد حساب کاربری خود شوید.');
  }
  return {
    userId: String(req.user._id),
    roles: Array.isArray(req.user.roles) ? req.user.roles : [],
  };
}

function parseOrThrow<T>(
  schema: { safeParse: (data: unknown) => { success: true; data: T } | { success: false; error: { flatten: () => unknown } } },
  input: unknown,
  message = 'اطلاعات ارسالی نامعتبر است.'
): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(message, parsed.error.flatten());
  }
  return parsed.data;
}

export class InterviewController {
  // Public & Student Question Bank
  public listQuestions = async (req: Request, res: Response): Promise<void> => {
    const query = parseOrThrow(InterviewListQuestionsQuerySchema, req.query, 'پارامترهای فیلتر نامعتبر است.');
    const result = await interviewService.listQuestions(query, extractOptionalActor(req));
    sendSuccess(res, result, 200);
  };

  public getQuestionBySlug = async (req: Request, res: Response): Promise<void> => {
    const slug = String(req.params.slug || '');
    const detail = await interviewService.getQuestionBySlug(slug, extractOptionalActor(req));
    sendSuccess(res, detail, 200);
  };

  public updateQuestionProgress = async (req: Request, res: Response): Promise<void> => {
    const actor = extractRequiredActor(req);
    const id = String(req.params.id || '');
    const input = parseOrThrow(InterviewUpdateProgressSchema, req.body);
    const result = await interviewService.updateQuestionProgress(id, input, actor);
    sendSuccess(res, result, 200);
  };

  // Course & Lesson Integration Summaries
  public getCourseInterviewsSummary = async (req: Request, res: Response): Promise<void> => {
    const slug = String(req.params.slug || req.params.courseSlug || '');
    const result = await interviewService.getCourseInterviewsSummary(slug, extractOptionalActor(req));
    sendSuccess(res, result, 200);
  };

  public getLessonInterviews = async (req: Request, res: Response): Promise<void> => {
    const lessonId = String(req.params.lessonId || '');
    const result = await interviewService.getLessonInterviews(lessonId, extractOptionalActor(req));
    sendSuccess(res, result, 200);
  };

  // Mock Interview Simulator
  public getMockEligibility = async (req: Request, res: Response): Promise<void> => {
    const actor = extractRequiredActor(req);
    const result = await interviewService.getMockEligibility(actor);
    sendSuccess(res, result, 200);
  };

  public startMockSession = async (req: Request, res: Response): Promise<void> => {
    const actor = extractRequiredActor(req);
    const input = parseOrThrow(MockInterviewStartSchema, req.body || {});
    const session = await interviewService.startMockSession(input, actor);
    sendSuccess(res, session, 201);
  };

  public getMockSession = async (req: Request, res: Response): Promise<void> => {
    const actor = extractRequiredActor(req);
    const sessionId = String(req.params.sessionId || '');
    const session = await interviewService.getMockSession(sessionId, actor);
    sendSuccess(res, session, 200);
  };

  public rateMockItem = async (req: Request, res: Response): Promise<void> => {
    const actor = extractRequiredActor(req);
    const sessionId = String(req.params.sessionId || '');
    const input = parseOrThrow(MockInterviewRateSchema, req.body);
    const result = await interviewService.rateMockItem(sessionId, input, actor);
    sendSuccess(res, result, 200);
  };

  public completeMockSession = async (req: Request, res: Response): Promise<void> => {
    const actor = extractRequiredActor(req);
    const sessionId = String(req.params.sessionId || '');
    const session = await interviewService.completeMockSession(sessionId, actor);
    sendSuccess(res, session, 200);
  };

  // Account Dashboard
  public getAccountInterviews = async (req: Request, res: Response): Promise<void> => {
    const actor = extractRequiredActor(req);
    const data = await interviewService.getAccountInterviews(actor);
    sendSuccess(res, data, 200);
  };

  // Admin CRUD, Bulk Import, Analytics & Graduate Access
  public listAdminQuestions = async (req: Request, res: Response): Promise<void> => {
    const query = parseOrThrow(AdminInterviewListQuerySchema, req.query, 'پارامترهای فیلتر مدیریت نامعتبر است.');
    const data = await interviewService.listAdminQuestions(query);
    sendSuccess(res, data, 200);
  };

  public getAdminQuestion = async (req: Request, res: Response): Promise<void> => {
    const id = String(req.params.id || '');
    const item = await interviewService.getAdminQuestion(id);
    sendSuccess(res, item, 200);
  };

  public createAdminQuestion = async (req: Request, res: Response): Promise<void> => {
    const actor = extractRequiredActor(req);
    const input = parseOrThrow(AdminCreateInterviewQuestionSchema, req.body);
    const created = await interviewService.createAdminQuestion(input, actor.userId);
    sendSuccess(res, created, 201);
  };

  public updateAdminQuestion = async (req: Request, res: Response): Promise<void> => {
    const actor = extractRequiredActor(req);
    const id = String(req.params.id || '');
    const input = parseOrThrow(AdminUpdateInterviewQuestionSchema, req.body);
    const updated = await interviewService.updateAdminQuestion(id, input, actor.userId);
    sendSuccess(res, updated, 200);
  };

  public deleteAdminQuestion = async (req: Request, res: Response): Promise<void> => {
    const id = String(req.params.id || '');
    const result = await interviewService.deleteAdminQuestion(id);
    sendSuccess(res, result, 200);
  };

  public bulkImportAdminQuestions = async (req: Request, res: Response): Promise<void> => {
    const actor = extractRequiredActor(req);
    const input = parseOrThrow(
      AdminBulkImportInterviewsSchema,
      req.body,
      'ساختار فایل ورود گروهی JSON معتبر نیست.'
    );
    const result = await interviewService.bulkImportAdminQuestions(input.questions, actor.userId);
    sendSuccess(res, result, 201);
  };

  public getAdminAnalytics = async (_req: Request, res: Response): Promise<void> => {
    const analytics = await interviewService.getAdminAnalytics();
    sendSuccess(res, analytics, 200);
  };

  public listAdminGraduates = async (req: Request, res: Response): Promise<void> => {
    const query = parseOrThrow(AdminGraduatesListQuerySchema, req.query);
    const data = await interviewService.listAdminGraduates(query);
    sendSuccess(res, data, 200);
  };

  public updateUserInterviewAccess = async (req: Request, res: Response): Promise<void> => {
    const actor = extractRequiredActor(req);
    const userId = String(req.params.userId || '');
    const input = parseOrThrow(AdminUpdateUserInterviewAccessSchema, req.body);
    const result = await interviewService.updateUserInterviewAccess(userId, input, actor.userId);
    sendSuccess(res, result, 200);
  };
}

export const interviewController = new InterviewController();
