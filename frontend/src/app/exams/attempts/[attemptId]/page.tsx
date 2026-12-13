import React from 'react';
import { notFound } from 'next/navigation';
import ExamAttemptWorkspace from '../../../../components/docs/exams/ExamAttemptWorkspace';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'جلسه آزمون و کارنامه تحلیلی | تکا',
  robots: { index: false, follow: false },
};

export default async function ExamAttemptPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;
  if (!attemptId || attemptId.length < 12) {
    notFound();
  }

  return <ExamAttemptWorkspace attemptId={attemptId} />;
}
