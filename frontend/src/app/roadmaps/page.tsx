import React from 'react';
import type { Metadata } from 'next';
import { buildPageMetadata } from '../../lib/seo';
import RoadmapsHubClient from './RoadmapsHubClient';

export const metadata: Metadata = buildPageMetadata({
  title: 'نقشه‌های راه تعاملی یادگیری برنامه‌نویسی | تکا',
  description:
    'مسیرهای تخصصی مهندسی وب در تکا با همگام‌سازی زنده با دوره‌ها و آزمون تعیین سطح هوشمند.',
  path: '/roadmaps',
  keywords: ['نقشه راه برنامه‌نویسی', 'نقشه راه فرانت اند', 'نقشه راه بک اند', 'تعیین سطح برنامه‌نویسی', 'تکا'],
});

export default function RoadmapsPage() {
  return <RoadmapsHubClient />;
}
