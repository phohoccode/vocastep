import { LearningSessionPage } from '@/features/learning/session-page';

export default async function Page({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  return <LearningSessionPage key={sessionId} sessionId={sessionId} />;
}
