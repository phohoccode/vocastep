import type { Metadata } from 'next';
import { TeacherAttendanceOverviewPage } from '@/features/teacher/attendance/teacher-attendance-overview-page';

export const metadata: Metadata = {
  title: 'Điểm danh lớp học — VocaStep',
  description:
    'Quản lý các buổi điểm danh lớp học dành cho giáo viên trên VocaStep.',
};

export default function TeacherAttendanceRoute() {
  return <TeacherAttendanceOverviewPage />;
}
