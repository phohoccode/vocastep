import { TeacherAssignmentsPage } from '@/features/teacher/assignments/teacher-assignments-page';

export const metadata = {
  title: 'Quản lý bài tập · VocaStep',
  description:
    'Quản lý bài tập từ vựng, giao bài cho lớp học và theo dõi kết quả.',
};

export default function Page() {
  return <TeacherAssignmentsPage />;
}
