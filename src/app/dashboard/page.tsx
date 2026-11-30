import { Suspense } from 'react';
import DashboardContent from '../../components/chat/AccountConversationWorkspace';

function DashboardFallback() {
  return (
    <div
      role="status"
      aria-label="Loading your conversations"
      className="min-h-screen flex items-center justify-center bg-background"
    >
      <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <DashboardContent />
    </Suspense>
  );
}
