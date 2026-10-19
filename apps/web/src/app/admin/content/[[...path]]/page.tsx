import { AdminStudio } from '@/features/admin/admin-studio';

export default async function Page({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const { path = [] } = await params;
  return <AdminStudio path={path} />;
}
