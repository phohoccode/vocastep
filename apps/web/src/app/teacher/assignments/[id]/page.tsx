import { TeacherAssignmentDetailPage } from '@/features/teacher/assignments/teacher-assignment-detail-page';

export const metadata = {
  title: 'Chi tiết bài tập · VocaStep',
  description: 'Chi tiết bài tập, cấu hình giao bài và bảng kết quả học viên.',
};

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TeacherAssignmentDetailPage key={id} assignmentId={id} />;
}
