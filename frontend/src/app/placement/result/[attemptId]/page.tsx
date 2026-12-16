import React from 'react';
import { buildPageMetadata } from '../../../../lib/seo';
import PlacementResultClient from './PlacementResultClient';

export const dynamic = 'force-dynamic';

export const metadata = buildPageMetadata({
  title: 'نتیجه آزمون تعیین سطح و نقشه راه اختصاصی | تکا',
  description:
    'مشاهده کارنامه تحلیلی مهارت‌ها، دوره پیشنهادی شروع و نقشه راه شخصی‌سازی‌شده شما در تکا.',
  path: '/placement',
  noIndex: true,
});

interface PlacementResultPageProps {
  params: Promise<{ attemptId: string }>;
}

export default async function PlacementResultPage({ params }: PlacementResultPageProps) {
  const { attemptId } = await params;
  return <PlacementResultClient attemptId={attemptId} />;
}
