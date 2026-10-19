import { LearnerAssignmentsPage } from '@/features/learner/assignments/learner-assignments-page';

export const metadata = {
  title: 'Bài tập được giao · VocaStep',
  description:
    'Danh sách bài tập từ vựng được giao từ giáo viên và lớp học của bạn.',
};

export default function Page() {
  return <LearnerAssignmentsPage />;
}
