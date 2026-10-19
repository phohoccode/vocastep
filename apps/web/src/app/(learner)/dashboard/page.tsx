import { DashboardPage } from '@/features/dashboard/dashboard-page';

export const metadata = {
  title: 'Tổng quan học tập | VocaStep',
  description:
    'Theo dõi tiến độ, phiên học gần đây và từ vựng cần ôn tập trên VocaStep.',
};

export default function DashboardRoute() {
  return <DashboardPage />;
}
