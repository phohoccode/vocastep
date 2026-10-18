import { TopicDetailPage } from '@/features/topics/topic-detail-page';

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <TopicDetailPage key={slug} slug={slug} />;
}
