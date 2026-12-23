import React from 'react';
import { buildPageMetadata } from '../../../lib/seo';
import MockInterviewClient from './MockInterviewClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  return buildPageMetadata({
    title: 'شبیه‌ساز مصاحبه فنی زمان‌دار | تکا',
    description:
      'با شبیه‌ساز مصاحبه فنی تکا در شرایط واقعی با تایمر، سندباکس ایزوله و خودارزیابی هوشمند تمرین کنید و کارنامه آمادگی بازار کار بگیرید.',
    path: '/interview-bank/mock',
  });
}

export default function MockInterviewPage() {
  return <MockInterviewClient />;
}
