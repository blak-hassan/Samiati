import type { Metadata } from 'next';
import { fetchQuery } from 'convex/nextjs';
import { api } from '../../../../convex/_generated/api';
import FeedbackPortal from '@/components/feedback/FeedbackPortal';
import { isDemoMode } from '@/lib/appMode';
import { FEEDBACK_STATUSES } from '@/lib/productFeedback';

const FALLBACK_METADATA: Metadata = {
  title: 'Feedback Post',
  description: 'View discussion, status updates, and votes for a Samiati feedback request.',
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ postId: string }>;
}): Promise<Metadata> {
  const { postId } = await params;
  const decodedId = decodeURIComponent(postId);

  if (isDemoMode || !process.env.NEXT_PUBLIC_CONVEX_URL) {
    return FALLBACK_METADATA;
  }

  try {
    const post = await fetchQuery(api.productFeedback.get, { postId: decodedId });
    if (!post) return FALLBACK_METADATA;
    const snippet = post.body.replace(/\s+/g, ' ').trim().slice(0, 160);
    const statusLabel = FEEDBACK_STATUSES[post.status];
    const description = snippet
      ? `${statusLabel} · ${snippet}`
      : `${statusLabel} on Samiati Feedback`;

    return {
      title: post.title,
      description,
      openGraph: {
        title: `${post.title} | Samiati Feedback`,
        description,
        type: 'article',
      },
      twitter: {
        card: 'summary',
        title: `${post.title} | Samiati Feedback`,
        description,
      },
    };
  } catch {
    return FALLBACK_METADATA;
  }
}

export default async function FeedbackPostPage({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  const { postId } = await params;
  return <FeedbackPortal initialView="board" postId={decodeURIComponent(postId)} />;
}
