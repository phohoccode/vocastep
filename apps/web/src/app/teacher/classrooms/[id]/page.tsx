import { TeacherClassroomDetailPage } from '@/features/teacher/teacher-classroom-detail-page';

export const metadata = {
  title: 'Chi tiết lớp học · VocaStep',
  description: 'Chi tiết lớp học, danh sách học viên và mã tham gia.',
};

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TeacherClassroomDetailPage key={id} classroomId={id} />;
}
