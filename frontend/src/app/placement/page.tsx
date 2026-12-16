import React from 'react';
import type { Metadata } from 'next';
import { buildPageMetadata } from '../../lib/seo';
import PlacementHubClient from './PlacementHubClient';

export const metadata: Metadata = buildPageMetadata({
  title: 'آزمون تعیین سطح هوشمند برنامه‌نویسی | تکا',
  description:
    'سطح مهارت‌های برنامه‌نویسی وب خود را رایگان بسنجید و نقشه راه یادگیری اختصاصی خود را در تکا دریافت کنید.',
  path: '/placement',
  keywords: ['آزمون تعیین سطح برنامه‌نویسی', 'تعیین سطح جاوااسکریپت', 'تعیین سطح ری‌اکت', 'تکا'],
});

export default function PlacementHubPage() {
  return <PlacementHubClient />;
}
