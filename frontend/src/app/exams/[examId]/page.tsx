import React from 'react';
import { notFound } from 'next/navigation';
import ExamBriefingView from '../../../components/docs/exams/ExamBriefingView';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'جزئیات و شروع آزمون | تکا',
  robots: { index: false, follow: false },
};

export default async function ExamBriefingPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const { examId } = await params;
  if (!examId || examId.length < 12) {
    notFound();
  }

  return <ExamBriefingView examId={examId} />;
}
