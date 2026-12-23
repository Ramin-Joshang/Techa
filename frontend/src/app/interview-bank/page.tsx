import React, { Suspense } from 'react';
import { buildPageMetadata } from '../../lib/seo';
import InterviewBankClient from './InterviewBankClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  return buildPageMetadata({
    title: 'بانک سوالات مصاحبه فنی و آمادگی بازار کار | تکا',
    description:
      'مسیر ۴ فازه آمادگی مصاحبه برنامه‌نویسی: سوالات غربالگری جونیور، مفاهیم عمیق و تله‌های مصاحبه‌کننده، کدنویسی زنده در سندباکس ایزوله و شبیه‌ساز مصاحبه زمان‌دار.',
    path: '/interview-bank',
  });
}

export default function InterviewBankPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#03140d] flex items-center justify-center text-[#7AE36A] text-sm font-bold">
          در حال بارگذاری بانک سوالات مصاحبه...
        </div>
      }
    >
      <InterviewBankClient />
    </Suspense>
  );
}
