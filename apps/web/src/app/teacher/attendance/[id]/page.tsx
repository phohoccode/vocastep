import type { Metadata } from 'next';
import { TeacherAttendanceSessionPage } from '@/features/teacher/attendance/teacher-attendance-session-page';

export const metadata: Metadata = {
  title: 'Điểm danh buổi học · VocaStep',
  description: 'Ghi nhận hiện diện và điểm danh học viên cho buổi học.',
};

export default async function TeacherAttendanceSessionRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TeacherAttendanceSessionPage key={id} sessionId={id} />;
}
