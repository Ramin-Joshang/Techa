'use client';

import React, { useEffect, useState } from 'react';
import type { CourseProgressSummaryMapDto, CoursePublicDto } from '@techa/shared';
import { useAuth } from '../../context/AuthContext';
import { learningClient } from '../../lib/learning-client';
import DocCard from './DocCard';

interface CoursesProgressGridProps {
  courses: CoursePublicDto[];
  initialProgressMap?: CourseProgressSummaryMapDto;
  serverResolved?: boolean;
}

/**
 * Renders a responsive grid of DocCards and, when the user is authenticated,
 * hydrates enrolled progress immediately from SSR (and falls back to a single
 * batched GET /api/v1/progress/my-summary only when SSR could not resolve).
 */
export default function CoursesProgressGrid({
  courses,
  initialProgressMap = {},
  serverResolved = false,
}: CoursesProgressGridProps) {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [progressMap, setProgressMap] = useState<CourseProgressSummaryMapDto>(
    serverResolved ? initialProgressMap : {}
  );
  const [fetching, setFetching] = useState(false);
  const [clientResolved, setClientResolved] = useState(serverResolved);

  useEffect(() => {
    if (serverResolved) {
      setProgressMap(initialProgressMap);
      setClientResolved(true);
    }
  }, [initialProgressMap, serverResolved]);

  useEffect(() => {
    let cancelled = false;
    if (authLoading) return;

    if (!isAuthenticated || courses.length === 0) {
      setProgressMap({});
      setFetching(false);
      setClientResolved(true);
      return;
    }

    if (serverResolved) {
      setClientResolved(true);
      return;
    }

    setFetching(true);
    learningClient
      .getMyProgressSummary()
      .then((summary) => {
        if (!cancelled) {
          setProgressMap(summary || {});
          setClientResolved(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setProgressMap({});
          setClientResolved(true);
        }
      })
      .finally(() => {
        if (!cancelled) setFetching(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, authLoading, courses.length, serverResolved]);

  const progressLoading = !serverResolved && !clientResolved && (authLoading || fetching);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {courses.map((course) => (
        <DocCard
          key={course.id}
          course={course}
          progress={progressMap[course.id]}
          progressLoading={progressLoading}
        />
      ))}
    </div>
  );
}
