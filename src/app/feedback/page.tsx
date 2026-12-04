import type { Metadata } from 'next';
import FeedbackPortal from '@/components/feedback/FeedbackPortal';

export const metadata: Metadata = {
  title: 'Feedback',
  description: 'Suggest features, report bugs, vote on priorities, and follow the Samiati roadmap.',
};

export default function FeedbackPortalPage() {
  return <FeedbackPortal initialView="board" />;
}
