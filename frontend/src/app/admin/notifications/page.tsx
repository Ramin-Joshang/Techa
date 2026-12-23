import type { Metadata } from 'next';
import AdminNotificationsClient from './AdminNotificationsClient';

export const metadata: Metadata = {
  title: 'اعلان‌ها و پیام‌رسان | پنل مدیریت تکا',
  robots: { index: false, follow: false },
};

export default function AdminNotificationsPage() {
  return <AdminNotificationsClient />;
}
