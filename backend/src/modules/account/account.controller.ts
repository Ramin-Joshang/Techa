import { Request, Response } from 'express';
import {
  AccountChangePasswordRequestSchema,
  AccountCoursesQuerySchema,
  UpdateProfileRequestSchema,
} from '@techa/shared';
import { sendSuccess } from '../../core/utils/api-response';
import { clearAuthCookies } from '../auth/auth.cookies';
import { accountService } from './account.service';

export class AccountController {
  public getOverview = async (req: Request, res: Response): Promise<void> => {
    const overview = await accountService.getOverview(req.user._id.toString());
    sendSuccess(res, overview, 200);
  };

  public getMyCourses = async (req: Request, res: Response): Promise<void> => {
    const query = AccountCoursesQuerySchema.parse(req.query);
    const items = await accountService.getMyCourses(req.user._id.toString(), query);
    sendSuccess(res, { items, total: items.length }, 200);
  };

  public getProfile = async (req: Request, res: Response): Promise<void> => {
    const profile = await accountService.getProfile(req.user._id.toString());
    sendSuccess(res, { profile }, 200);
  };

  public updateProfile = async (req: Request, res: Response): Promise<void> => {
    const body = UpdateProfileRequestSchema.parse(req.body);
    const profile = await accountService.updateProfile(req.user._id.toString(), body);
    sendSuccess(res, { profile }, 200, 'اطلاعات پروفایل با موفقیت به‌روزرسانی شد');
  };

  public uploadAvatar = async (req: Request, res: Response): Promise<void> => {
    const result = await accountService.uploadAvatar(req, req.user._id.toString());
    sendSuccess(res, result, 200, 'تصویر پروفایل با موفقیت بارگذاری شد');
  };

  public changePassword = async (req: Request, res: Response): Promise<void> => {
    const body = AccountChangePasswordRequestSchema.parse(req.body);
    const result = await accountService.changePassword(
      req.user._id.toString(),
      req.session._id.toString(),
      body
    );
    sendSuccess(
      res,
      result,
      200,
      result.revokedOtherSessionsCount > 0
        ? `رمز عبور با موفقیت تغییر یافت و ${result.revokedOtherSessionsCount} نشست دیگر از سایر دستگاه‌ها خارج شدند.`
        : 'رمز عبور با موفقیت تغییر یافت.'
    );
  };

  public listSessions = async (req: Request, res: Response): Promise<void> => {
    const sessions = await accountService.listSessions(
      req.user._id.toString(),
      req.session._id.toString()
    );
    sendSuccess(res, { sessions, total: sessions.length }, 200);
  };

  public revokeSession = async (req: Request, res: Response): Promise<void> => {
    const sessionId = String(req.params.sessionId || '');
    const result = await accountService.revokeSession(
      req.user._id.toString(),
      sessionId,
      req.session._id.toString()
    );

    if (result.revokedCurrentSession) {
      clearAuthCookies(res, req);
    }

    sendSuccess(res, result, 200, 'نشست انتخاب‌شده با موفقیت لغو شد');
  };

  public revokeOtherSessions = async (req: Request, res: Response): Promise<void> => {
    const result = await accountService.revokeOtherSessions(
      req.user._id.toString(),
      req.session._id.toString()
    );
    sendSuccess(
      res,
      result,
      200,
      result.revokedCount > 0
        ? `${result.revokedCount} نشست فعال در سایر دستگاه‌ها با موفقیت خارج شدند.`
        : 'نشست فعال دیگری برای خروج وجود نداشت.'
    );
  };
}

export const accountController = new AccountController();
