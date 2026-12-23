import type { LandingOverviewResponseDto } from '@techa/shared';
import { assertServerOnly, getApiBaseUrl } from './api-config';

export function createEmptyLandingOverview(): LandingOverviewResponseDto {
  return {
    stats: {
      coursesCount: 0,
      lessonsCount: 0,
      exercisesCount: 0,
      examsCount: 0,
      interviewQuestionsCount: 0,
      solvedQaCount: 0,
    },
    flagshipRoadmap: null,
    featuredCourses: [],
    sampleInterviewQuestions: [],
    recentSolvedQa: [],
  };
}

function getLandingOverviewUrl(): string {
  const publicBase = getApiBaseUrl();
  const v1Base = publicBase.replace(/\/public\/?$/, '');
  return `${v1Base}/landing/overview`;
}

/**
 * Fetches the single aggregated homepage overview server-side.
 * Never throws so the homepage always renders cleanly even during backend downtime
 * or when collections are empty.
 */
export async function getLandingOverviewServer(): Promise<LandingOverviewResponseDto> {
  assertServerOnly();

  try {
    const res = await fetch(getLandingOverviewUrl(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return createEmptyLandingOverview();
    }

    const payload = (await res.json()) as {
      success?: boolean;
      data?: Partial<LandingOverviewResponseDto>;
    };

    if (!payload?.data) {
      return createEmptyLandingOverview();
    }

    const d = payload.data;
    return {
      stats: {
        coursesCount: Number(d.stats?.coursesCount) || 0,
        lessonsCount: Number(d.stats?.lessonsCount) || 0,
        exercisesCount: Number(d.stats?.exercisesCount) || 0,
        examsCount: Number(d.stats?.examsCount) || 0,
        interviewQuestionsCount: Number(d.stats?.interviewQuestionsCount) || 0,
        solvedQaCount: Number(d.stats?.solvedQaCount) || 0,
      },
      flagshipRoadmap: d.flagshipRoadmap ?? null,
      featuredCourses: Array.isArray(d.featuredCourses) ? d.featuredCourses : [],
      sampleInterviewQuestions: Array.isArray(d.sampleInterviewQuestions)
        ? d.sampleInterviewQuestions
        : [],
      recentSolvedQa: Array.isArray(d.recentSolvedQa) ? d.recentSolvedQa : [],
    };
  } catch {
    return createEmptyLandingOverview();
  }
}
