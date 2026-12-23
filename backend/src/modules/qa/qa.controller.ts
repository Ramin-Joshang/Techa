import { Request, Response } from 'express';
import {
  QaAdminListQuestionsQuerySchema,
  QaAdminModerateQuestionSchema,
  QaCreateAnswerSchema,
  QaCreateQuestionSchema,
  QaListQuestionsQuerySchema,
  QaSimilarQuestionsQuerySchema,
  QaToggleVoteSchema,
  QaUpdateQuestionSchema,
  UserRole,
} from '@techa/shared';
import { BadRequestError, UnauthorizedError } from '../../core/errors/app-error';
import { sendSuccess } from '../../core/utils/api-response';
import { QaActorContext, qaService } from './qa.service';
import { qaImageStorageService } from './qa-image-storage.service';

function extractOptionalActor(req: Request): QaActorContext | null {
  if (!req.user?._id) return null;
  return {
    userId: String(req.user._id),
    roles: Array.isArray(req.user.roles) ? (req.user.roles as UserRole[]) : ['student'],
  };
}

function extractRequiredActor(req: Request): QaActorContext {
  const actor = extractOptionalActor(req);
  if (!actor) {
    throw new UnauthorizedError('برای انجام این عملیات باید وارد حساب کاربری خود شوید.');
  }
  return actor;
}

export class QaController {
  // 1. GET /api/v1/qa/questions
  public listQuestions = async (req: Request, res: Response): Promise<void> => {
    const parsed = QaListQuestionsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new BadRequestError('پارامترهای جستجو و فیلتر پرسش‌ها نامعتبر است.', parsed.error.flatten());
    }
    const result = await qaService.listQuestions(parsed.data, extractOptionalActor(req));
    sendSuccess(res, result, 200);
  };

  // 2. GET /api/v1/qa/questions/similar
  public findSimilarQuestions = async (req: Request, res: Response): Promise<void> => {
    const parsed = QaSimilarQuestionsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new BadRequestError('پارامترهای بررسی سوالات مشابه نامعتبر است.', parsed.error.flatten());
    }
    const items = await qaService.findSimilarQuestions(parsed.data, extractOptionalActor(req));
    sendSuccess(res, { items }, 200);
  };

  // 3. GET /api/v1/qa/questions/:idOrSlug
  public getQuestionDetail = async (req: Request, res: Response): Promise<void> => {
    const idOrSlug = String(req.params.idOrSlug || '');
    const detail = await qaService.getQuestionByIdOrSlug(idOrSlug, extractOptionalActor(req));
    sendSuccess(res, detail, 200);
  };

  // 4. POST /api/v1/qa/questions
  public createQuestion = async (req: Request, res: Response): Promise<void> => {
    const actor = extractRequiredActor(req);
    const parsed = QaCreateQuestionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError('اطلاعات سوال ارسالی نامعتبر است.', parsed.error.flatten());
    }
    const created = await qaService.createQuestion(parsed.data, actor);
    sendSuccess(res, created, 201);
  };

  // 5. PATCH /api/v1/qa/questions/:id
  public updateQuestion = async (req: Request, res: Response): Promise<void> => {
    const actor = extractRequiredActor(req);
    const parsed = QaUpdateQuestionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError('اطلاعات ویرایش سوال نامعتبر است.', parsed.error.flatten());
    }
    const updated = await qaService.updateQuestion(String(req.params.id || ''), parsed.data, actor);
    sendSuccess(res, updated, 200);
  };

  // 6. DELETE /api/v1/qa/questions/:id
  public deleteQuestion = async (req: Request, res: Response): Promise<void> => {
    const actor = extractRequiredActor(req);
    const result = await qaService.deleteQuestion(String(req.params.id || ''), actor);
    sendSuccess(res, result, 200);
  };

  // 7. POST /api/v1/qa/questions/:id/answers
  public createAnswer = async (req: Request, res: Response): Promise<void> => {
    const actor = extractRequiredActor(req);
    const parsed = QaCreateAnswerSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError('اطلاعات پاسخ ارسالی نامعتبر است.', parsed.error.flatten());
    }
    const created = await qaService.createAnswer(String(req.params.id || ''), parsed.data, actor);
    sendSuccess(res, created, 201);
  };

  // 8. POST /api/v1/qa/questions/:questionId/accept/:answerId
  public toggleAcceptAnswer = async (req: Request, res: Response): Promise<void> => {
    const actor = extractRequiredActor(req);
    const result = await qaService.toggleAcceptAnswer(
      String(req.params.questionId || ''),
      String(req.params.answerId || ''),
      actor
    );
    sendSuccess(res, result, 200);
  };

  // 9. POST /api/v1/qa/votes/toggle
  public toggleVote = async (req: Request, res: Response): Promise<void> => {
    const actor = extractRequiredActor(req);
    const parsed = QaToggleVoteSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError('اطلاعات ثبت رأی نامعتبر است.', parsed.error.flatten());
    }
    const result = await qaService.toggleVote(parsed.data, actor);
    sendSuccess(res, result, 200);
  };

  // 10. POST /api/v1/qa/upload-image
  public uploadImage = async (req: Request, res: Response): Promise<void> => {
    extractRequiredActor(req);
    const uploaded = await qaImageStorageService.storeFromMultipartRequest(req);
    sendSuccess(res, uploaded, 201);
  };

  // 11. GET /api/v1/account/qa
  public getAccountQa = async (req: Request, res: Response): Promise<void> => {
    const actor = extractRequiredActor(req);
    const data = await qaService.getAccountQa(actor);
    sendSuccess(res, data, 200);
  };

  // ===========================================================================
  // Admin Support Inbox Endpoints (/api/v1/admin/qa/*)
  // ===========================================================================

  // 12. GET /api/v1/admin/qa/stats
  public getAdminStats = async (_req: Request, res: Response): Promise<void> => {
    const stats = await qaService.getAdminStats();
    sendSuccess(res, stats, 200);
  };

  // 13. GET /api/v1/admin/qa/questions
  public listAdminQuestions = async (req: Request, res: Response): Promise<void> => {
    const parsed = QaAdminListQuestionsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new BadRequestError('پارامترهای فیلتر صندوق پشتیبانی نامعتبر است.', parsed.error.flatten());
    }
    const data = await qaService.listAdminQuestions(parsed.data);
    sendSuccess(res, data, 200);
  };

  // 14. PATCH /api/v1/admin/qa/questions/:id/moderate
  public moderateQuestion = async (req: Request, res: Response): Promise<void> => {
    const parsed = QaAdminModerateQuestionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError('تغییرات مدیریتی ارسالی نامعتبر است.', parsed.error.flatten());
    }
    const updated = await qaService.moderateQuestion(String(req.params.id || ''), parsed.data);
    sendSuccess(res, updated, 200);
  };

  // 15. DELETE /api/v1/admin/qa/questions/:id
  public deleteAdminQuestion = async (req: Request, res: Response): Promise<void> => {
    const result = await qaService.deleteAdminQuestion(String(req.params.id || ''));
    sendSuccess(res, result, 200);
  };

  // 16. DELETE /api/v1/admin/qa/answers/:id
  public deleteAdminAnswer = async (req: Request, res: Response): Promise<void> => {
    const result = await qaService.deleteAdminAnswer(String(req.params.id || ''));
    sendSuccess(res, result, 200);
  };
}

export const qaController = new QaController();
