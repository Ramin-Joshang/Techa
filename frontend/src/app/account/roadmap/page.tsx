import React from 'react';
import { buildPageMetadata } from '../../../lib/seo';
import AccountRoadmapClient from './AccountRoadmapClient';

export const dynamic = 'force-dynamic';

export const metadata = buildPageMetadata({
  title: 'نقشه راه من | پنل کاربری تکا',
  description: 'مشاهده نقشه راه یادگیری شخصی‌سازی‌شده، سطح تسلط بر مهارت‌ها و سوابق تعیین سطح شما.',
  path: '/account/roadmap',
  noIndex: true,
});

export default function AccountRoadmapPage() {
  return <AccountRoadmapClient />;
}
