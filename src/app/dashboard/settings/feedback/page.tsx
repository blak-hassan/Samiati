import { redirect } from 'next/navigation';
import { FEEDBACK_PORTAL_PATH, feedbackPortalHref } from '@/lib/productFeedback';

const SAFE_POST_ID = /^[A-Za-z0-9_-]{1,128}$/;

export default async function LegacySettingsFeedbackRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ post?: string | string[] }>;
}) {
  const rawPost = (await searchParams).post;
  const postId = Array.isArray(rawPost) ? rawPost[0] : rawPost;
  if (postId && SAFE_POST_ID.test(postId)) {
    redirect(feedbackPortalHref(postId));
  }
  redirect(FEEDBACK_PORTAL_PATH);
}
