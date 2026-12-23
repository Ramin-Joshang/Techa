import { AdminPermission } from '@techa/shared';

export interface AdminNavItem {
  key: string;
  label: string;
  href: string;
  permission: AdminPermission;
  iconName:
    | 'dashboard'
    | 'courses'
    | 'exercises'
    | 'exerciseReviews'
    | 'exams'
    | 'roadmaps'
    | 'placement'
    | 'contentReports'
    | 'qa'
    | 'interviews'
    | 'orders'
    | 'coupons'
    | 'media'
    | 'pages'
    | 'settings'
    | 'sms'
    | 'notifications'
    | 'users'
    | 'revisions'
    | 'audit';
  matchPrefixes: string[];
}

export interface AdminNavSection {
  title: string;
  items: AdminNavItem[];
}

export const ADMIN_NAV_SECTIONS: AdminNavSection[] = [
  {
    title: 'نمای کلی',
    items: [
      {
        key: 'dashboard',
        label: 'داشبورد',
        href: '/admin',
        permission: 'dashboard:read',
        iconName: 'dashboard',
        matchPrefixes: ['/admin'],
      },
    ],
  },
  {
    title: 'فروش و مالی',
    items: [
      {
        key: 'orders',
        label: 'سفارش‌ها و پرداخت‌ها',
        href: '/admin/orders',
        permission: 'orders:read',
        iconName: 'orders',
        matchPrefixes: ['/admin/orders'],
      },
      {
        key: 'coupons',
        label: 'کدهای تخفیف',
        href: '/admin/coupons',
        permission: 'coupons:read',
        iconName: 'coupons',
        matchPrefixes: ['/admin/coupons'],
      },
    ],
  },
  {
    title: 'مدیریت محتوا',
    items: [
      {
        key: 'courses',
        label: 'دوره‌ها و درس‌ها',
        href: '/admin/courses',
        permission: 'courses:read',
        iconName: 'courses',
        matchPrefixes: ['/admin/courses', '/admin/chapters', '/admin/lessons'],
      },
      {
        key: 'exercises',
        label: 'طرح و مدیریت تمرین‌ها',
        href: '/admin/exercises',
        permission: 'exercises:read',
        iconName: 'exercises',
        matchPrefixes: ['/admin/exercises'],
      },
      {
        key: 'exercise-reviews',
        label: 'بازبینی تمرین‌ها',
        href: '/admin/exercise-reviews',
        permission: 'exercise_reviews:read',
        iconName: 'exerciseReviews',
        matchPrefixes: ['/admin/exercise-reviews'],
      },
      {
        key: 'exams',
        label: 'آزمون‌ها و ارزیابی',
        href: '/admin/exams',
        permission: 'exams:read',
        iconName: 'exams',
        matchPrefixes: ['/admin/exams'],
      },
      {
        key: 'roadmaps',
        label: 'نقشه‌های راه یادگیری',
        href: '/admin/roadmaps',
        permission: 'roadmaps:read',
        iconName: 'roadmaps',
        matchPrefixes: ['/admin/roadmaps'],
      },
      {
        key: 'placement-tests',
        label: 'آزمون‌های تعیین سطح',
        href: '/admin/placement-tests',
        permission: 'placement:read',
        iconName: 'placement',
        matchPrefixes: ['/admin/placement-tests'],
      },
      {
        key: 'content-reports',
        label: 'گزارش‌های محتوا',
        href: '/admin/content-reports',
        permission: 'content_reports:read',
        iconName: 'contentReports',
        matchPrefixes: ['/admin/content-reports'],
      },
      {
        key: 'qa',
        label: 'پرسش و پاسخ و پشتیبانی',
        href: '/admin/qa',
        permission: 'qa:read',
        iconName: 'qa',
        matchPrefixes: ['/admin/qa'],
      },
      {
        key: 'interviews',
        label: 'بانک سوالات مصاحبه',
        href: '/admin/interviews',
        permission: 'interviews:read',
        iconName: 'interviews',
        matchPrefixes: ['/admin/interviews'],
      },
      {
        key: 'media',
        label: 'کتابخانه رسانه',
        href: '/admin/media',
        permission: 'media:read',
        iconName: 'media',
        matchPrefixes: ['/admin/media'],
      },
      {
        key: 'pages',
        label: 'صفحات سایت',
        href: '/admin/pages',
        permission: 'pages:read',
        iconName: 'pages',
        matchPrefixes: ['/admin/pages'],
      },
    ],
  },
  {
    title: 'مدیریت پلتفرم',
    items: [
      {
        key: 'settings',
        label: 'تنظیمات سایت',
        href: '/admin/settings',
        permission: 'settings:read',
        iconName: 'settings',
        matchPrefixes: ['/admin/settings'],
      },
      {
        key: 'sms',
        label: 'پیامک و کاوه‌نگار',
        href: '/admin/sms',
        permission: 'sms:read',
        iconName: 'sms',
        matchPrefixes: ['/admin/sms'],
      },
      {
        key: 'notifications',
        label: 'اعلان‌ها و پیام‌رسان',
        href: '/admin/notifications',
        permission: 'notifications:read',
        iconName: 'notifications',
        matchPrefixes: ['/admin/notifications'],
      },
      {
        key: 'users',
        label: 'کاربران و دسترسی‌ها',
        href: '/admin/users',
        permission: 'users:read',
        iconName: 'users',
        matchPrefixes: ['/admin/users'],
      },
    ],
  },
  {
    title: 'حاکمیت و نسخه‌ها',
    items: [
      {
        key: 'revisions',
        label: 'تاریخچه نسخه‌ها',
        href: '/admin/revisions',
        permission: 'revisions:read',
        iconName: 'revisions',
        matchPrefixes: ['/admin/revisions'],
      },
      {
        key: 'audit-logs',
        label: 'گزارش‌های ممیزی',
        href: '/admin/audit-logs',
        permission: 'audit:read',
        iconName: 'audit',
        matchPrefixes: ['/admin/audit-logs'],
      },
    ],
  },
];

export function isAdminNavItemActive(item: AdminNavItem, pathname: string): boolean {
  if (item.href === '/admin') {
    return pathname === '/admin';
  }
  return item.matchPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
