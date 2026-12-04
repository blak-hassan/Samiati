import { redirect } from 'next/navigation';
import { FEEDBACK_ROADMAP_PATH } from '@/lib/productFeedback';

export default function FeedbackChangelogRedirectPage() {
  redirect(FEEDBACK_ROADMAP_PATH);
}
