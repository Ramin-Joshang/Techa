'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import type { AdminRoadmapDto } from '@techa/shared';
import { Loader2 } from 'lucide-react';
import AdminGuard from '../../../../components/admin/auth/AdminGuard';
import RoadmapBuilderEditor from '../../../../components/admin/roadmaps/RoadmapBuilderEditor';
import { AdminErrorState, AdminPageHeader } from '../../../../components/admin/ui/AdminPrimitives';
import { useAdminAuth } from '../../../../context/AdminAuthContext';
import { adminRoadmapsClient } from '../../../../lib/roadmaps-placement-client';

function AdminRoadmapDetailContent() {
  const params = useParams<{ id: string }>();
  const id = params?.id || '';
  const isNew = id === 'new';

  const { hasPermission } = useAdminAuth();
  const canManage = hasPermission('roadmaps:manage');

  const [roadmap, setRoadmap] = useState<AdminRoadmapDto | null>(null);
  const [loading, setLoading] = useState(!isNew);
  const [error, setError] = useState<string | null>(null);

  const loadRoadmap = useCallback(async () => {
    if (isNew || !id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await adminRoadmapsClient.getRoadmap(id);
      setRoadmap(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت اطلاعات نقشه راه');
    } finally {
      setLoading(false);
    }
  }, [id, isNew]);

  useEffect(() => {
    void loadRoadmap();
  }, [loadRoadmap]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title={
          isNew
            ? 'ساخت نقشه راه جدید'
            : roadmap
              ? `ویرایشگر نقشه راه: ${roadmap.title}`
              : 'ویرایشگر نقشه راه'
        }
        description="فازها، گره‌های مهارت، دوره‌های مرتبط تکا و حد نصاب تسلط هر مهارت را تنظیم کنید."
        breadcrumbs={[
          { label: 'داشبورد', href: '/admin' },
          { label: 'نقشه‌های راه', href: '/admin/roadmaps' },
          { label: isNew ? 'جدید' : roadmap?.title || 'ویرایش' },
        ]}
      />

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
          <span>در حال بارگذاری نقشه راه...</span>
        </div>
      ) : error ? (
        <AdminErrorState message={error} onRetry={() => void loadRoadmap()} />
      ) : (
        <RoadmapBuilderEditor initialRoadmap={roadmap} canManage={canManage} />
      )}
    </div>
  );
}

export default function AdminRoadmapDetailPage() {
  return (
    <AdminGuard requiredPermission="roadmaps:read">
      <AdminRoadmapDetailContent />
    </AdminGuard>
  );
}
