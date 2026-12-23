import React from 'react';
import { buildPageMetadata } from '../../../lib/seo';
import QaDetailClient from './QaDetailClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return buildPageMetadata({
    title: 'جزئیات پرسش و پاسخ | تکا',
    description: 'مطالعه پرسش و پاسخ‌های تخصصی برنامه‌نویسی و رفع اشکال دوره‌های تکا.',
    path: `/qa/${slug}`,
  });
}

export default async function QaDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <QaDetailClient slug={slug} />;
}
