import React from 'react';
import type { Metadata } from 'next';
import { buildPageMetadata } from '../../../lib/seo';
import RoadmapDetailClient from './RoadmapDetailClient';

interface RoadmapSlugPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ node?: string | string[] }>;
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

export default async function RoadmapSlugPage({ params, searchParams }: RoadmapSlugPageProps) {
  const { slug } = await params;
  const sp = await searchParams;
  const rawNode = Array.isArray(sp?.node) ? sp.node[0] : sp?.node;
  const initialNodeId = typeof rawNode === 'string' && rawNode.trim() ? rawNode.trim() : null;
  return <RoadmapDetailClient slug={slug} initialNodeId={initialNodeId} />;
}
