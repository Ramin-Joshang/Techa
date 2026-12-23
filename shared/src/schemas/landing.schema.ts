import type { CoursePublicDto } from './course.schema';
import type {
  InterviewAccessPolicy,
  InterviewCategory,
  InterviewPhase,
  InterviewQuestionType,
  InterviewSeniority,
} from './interview.schema';
import type { QaScope, QaStatus } from './qa.schema';
import type { PublicRoadmapListItemDto } from './roadmap-placement.schema';

export const LANDING_TRUST_THRESHOLDS = {
  courses: 4,
  exercises: 30,
  interviews: 30,
  solvedQa: 15,
} as const;

export interface LandingStatsDto {
  coursesCount: number;
  lessonsCount: number;
  exercisesCount: number;
  examsCount: number;
  interviewQuestionsCount: number;
  solvedQaCount: number;
}

export interface LandingInterviewSampleDto {
  id: string;
  slug: string;
  title: string;
  category: InterviewCategory;
  phase: InterviewPhase;
  seniority: InterviewSeniority;
  questionType: InterviewQuestionType;
  isHot: boolean;
  accessPolicy: InterviewAccessPolicy;
}

export interface LandingQaPulseItemDto {
  id: string;
  slug: string;
  title: string;
  scope: QaScope;
  tags: string[];
  answersCount: number;
  upvotesCount: number;
  status: QaStatus;
  hasInstructorReply: boolean;
  author: {
    name: string;
    avatar: string | null;
  };
  courseTitle: string | null;
  createdAt: string;
}

export interface LandingOverviewResponseDto {
  stats: LandingStatsDto;
  flagshipRoadmap: PublicRoadmapListItemDto | null;
  featuredCourses: CoursePublicDto[];
  sampleInterviewQuestions: LandingInterviewSampleDto[];
  recentSolvedQa: LandingQaPulseItemDto[];
}
