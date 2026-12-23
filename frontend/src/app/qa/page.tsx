import React, { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { buildPageMetadata } from '../../lib/seo';
import QaHubClient from './QaHubClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  return buildPageMetadata({
    title: 'مرکز پرسش و پاسخ برنامه‌نویسی | تکا',
    description:
      'سوالات تخصصی برنامه‌نویسی وب، جاوااسکریپت، تایپ‌اسکریپت، ری‌اکت، نکست‌جی‌اس و پرسش‌های دوره‌های آموزشی تکا همراه با پاسخ مدرسان.',
    path: '/qa',
  });
}

export default function QaHubPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center bg-slate-50">
          <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
        </div>
      }
    >
      <QaHubClient />
    </Suspense>
  );
}
