import { Request, Response } from 'express';
import { QuickSearchQuerySchema } from '@techa/shared';
import { sendSuccess } from '../../core/utils/api-response';
import { quickSearchService } from './quick-search.service';

export class QuickSearchController {
  public quickSearch = async (req: Request, res: Response): Promise<void> => {
    const { q } = QuickSearchQuerySchema.parse(req.query);
    const data = await quickSearchService.quickSearch(q);
    sendSuccess(res, data, 200);
  };
}

export const quickSearchController = new QuickSearchController();
