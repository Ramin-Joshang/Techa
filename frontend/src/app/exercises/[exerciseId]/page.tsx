import React from 'react';
import ExerciseWorkspaceStudio from '../../../components/docs/exercises/ExerciseWorkspaceStudio';

export const dynamic = 'force-dynamic';

export default async function ExerciseWorkspacePage({
  params,
}: {
  params: Promise<{ exerciseId: string }>;
}) {
  const { exerciseId } = await params;
  return <ExerciseWorkspaceStudio exerciseId={exerciseId} />;
}
