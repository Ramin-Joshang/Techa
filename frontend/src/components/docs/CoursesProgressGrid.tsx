'use client';

import React, { useEffect, useState } from 'react';
import type { CourseProgressSummaryMapDto, CoursePublicDto } from '@techa/shared';
import { useAuth } from '../../context/AuthContext';
import { learningClient } from '../../lib/learning-client';
import DocCard from './DocCard';

interface CoursesProgressGridProps {
  courses: CoursePublicDto[];
}

/**
 * Renders a responsive grid of DocCards and, when the user is authenticated,
 * performs a SINGLE batched request to GET /api/v1/progress/my-summary (zero N+1)
 * to overlay real progress bars ONLY on courses the user has purchased/enrolled in.
 */
export default function CoursesProgressGrid({ courses }: CoursesProgressGridProps) {
  const { isAuthenticated, isLoading } = useAuth();
  const [progressMap, setProgressMap] = useState<CourseProgressSummaryMapDto>({});

  useEffect(() => {
    let cancelled = false;
    if (isLoading) return;

    if (!isAuthenticated || courses.length === 0) {
      setProgressMap({});
      return;
    }

    learningClient
      .getMyProgressSummary()
      .then((summary) => {
        if (!cancelled) setProgressMap(summary || {});
      })
      .catch(() => {
        if (!cancelled) setProgressMap({});
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, isLoading, courses.length]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {courses.map((course) => (
        <DocCard
          key={course.id}
          course={course}
          progress={progressMap[course.id]}
        />
      ))}
    </div>
  );
}
