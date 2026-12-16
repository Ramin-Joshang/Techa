import React from 'react';
import type { Metadata } from 'next';
import { buildPageMetadata } from '../../../lib/seo';
import RoadmapDetailClient from './RoadmapDetailClient';

interface RoadmapSlugPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: RoadmapSlugPageProps): Promise<Metadata> {
  const { slug } = await params;
  return buildPageMetadata({
    title: `نقشه راه تعاملی ${slug} | تکا`,
    description:
      'مسیر یادگیری مرحله‌به‌مرحله همراه با همگام‌سازی زنده دوره‌ها و آزمون تعیین سطح هوشمند در پلتفرم تکا.',
    path: `/roadmaps/${slug}`,
  });
}

export default async function RoadmapSlugPage({ params }: RoadmapSlugPageProps) {
  const { slug } = await params;
  return <RoadmapDetailClient slug={slug} />;
}
