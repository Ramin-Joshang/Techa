import React from 'react';
import { buildPageMetadata } from '../../../lib/seo';
import InterviewDetailClient from './InterviewDetailClient';

export const dynamic = 'force-dynamic';

interface PublicSeoQuestionResponse {
  data?: {
    title?: string;
    summary?: string;
    prompt?: string;
  };
  title?: string;
  summary?: string;
  prompt?: string;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const backendBase =
    process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3500';

  let title = 'سوال مصاحبه فنی | بانک مصاحبه تکا';
  let description =
    'بررسی صورت سوال، پاسخ استاندارد ۳۰ ثانیه‌ای، تحلیل عمیق و تله‌های مصاحبه‌کننده در بانک سوالات مصاحبه تکا.';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${backendBase}/api/v1/interviews/questions/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as PublicSeoQuestionResponse;
      const item = json?.data || json;
      if (item?.title) {
        title = `${item.title} | بانک مصاحبه تکا`;
      }
      if (item?.summary && item.summary.trim()) {
        description = item.summary.trim().slice(0, 160);
      } else if (item?.prompt && item.prompt.trim()) {
        description = item.prompt.trim().slice(0, 160);
      }
    }
  } catch {
    // Fallback cleanly to default SEO metadata when backend is unreachable
  }

  return buildPageMetadata({
    title,
    description,
    path: `/interview-bank/${slug}`,
  });
}

export default async function InterviewDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <InterviewDetailClient slug={slug} />;
}
