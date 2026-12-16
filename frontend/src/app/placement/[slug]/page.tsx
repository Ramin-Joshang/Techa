import React from 'react';
import type { Metadata } from 'next';
import { buildPageMetadata } from '../../../lib/seo';
import PlacementRunnerClient from './PlacementRunnerClient';

interface PlacementSlugPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PlacementSlugPageProps): Promise<Metadata> {
  const { slug } = await params;
  return buildPageMetadata({
    title: `آزمون تعیین سطح ${slug} | تکا`,
    description:
      'شرکت رایگان در آزمون تعیین سطح هوشمند تکا برای کشف سطح واقعی و دریافت نقشه راه اختصاصی.',
    path: `/placement/${slug}`,
  });
}

export default async function PlacementSlugPage({ params }: PlacementSlugPageProps) {
  const { slug } = await params;
  return <PlacementRunnerClient slug={slug} />;
}
