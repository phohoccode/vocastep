import type { Metadata } from 'next';
import { StudentAttendancePage } from '@/features/learner/attendance/student-attendance-page';

export const metadata: Metadata = {
  title: 'Điểm danh của tôi · VocaStep',
  description:
    'Theo dõi lịch sử hiện diện và điểm danh các buổi học trên VocaStep.',
};

export default function StudentAttendanceRoute() {
  return <StudentAttendancePage />;
}
