import { Suspense } from 'react';
import DashboardContent from '../../components/chat/AccountConversationWorkspace';
import { ConversationLoading } from '../../components/chat/ConversationLoading';

export default function DashboardPage() {
  return (
    <Suspense fallback={<ConversationLoading>Loading your conversations…</ConversationLoading>}>
      <DashboardContent />
    </Suspense>
  );
}
