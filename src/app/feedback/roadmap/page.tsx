import type { Metadata } from 'next';
import FeedbackPortal from '@/components/feedback/FeedbackPortal';

export const metadata: Metadata = {
  title: 'Roadmap',
  description: 'See what the Samiati team is investigating, planning, building, and shipping.',
};

export default function FeedbackRoadmapPage() {
  return <FeedbackPortal initialView="roadmap" />;
}
