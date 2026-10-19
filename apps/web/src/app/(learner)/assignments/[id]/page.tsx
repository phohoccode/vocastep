import { LearnerAssignmentDetailPage } from '@/features/learner/assignments/learner-assignment-detail-page';

export const metadata = {
  title: 'Chi tiết bài tập · VocaStep',
  description: 'Thông tin bài tập, yêu cầu hoàn thành và tiến độ thực hiện.',
};

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <LearnerAssignmentDetailPage key={id} assignmentId={id} />;
}
