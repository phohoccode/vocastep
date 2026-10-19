import { StudentClassroomDetailPage } from '@/features/classrooms/student-classroom-detail-page';

export const metadata = {
  title: 'Chi tiết lớp học · VocaStep',
  description: 'Thông tin lớp học bạn đang theo học.',
};

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <StudentClassroomDetailPage key={id} classroomId={id} />;
}
