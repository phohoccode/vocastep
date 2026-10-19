import { StudentClassroomsPage } from '@/features/classrooms/student-classrooms-page';

export const metadata = {
  title: 'Lớp học của tôi · VocaStep',
  description:
    'Danh sách các lớp học bạn đã tham gia cùng giáo viên trên VocaStep.',
};

export default function Page() {
  return <StudentClassroomsPage />;
}
