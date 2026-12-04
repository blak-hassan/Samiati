'use client';

import { Component, Suspense, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useConvexAuth, useQuery, useMutation } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import CurationScreen from '@/components/screens/CurationScreen';
import { ChangaSectionNav } from '@/components/changa/ChangaSectionNav';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useNavigation } from '@/hooks/useNavigation';
import { useSearchParams } from 'next/navigation';
import { isDemoMode } from '@/lib/appMode';
import { ContributionItem } from '@/types';
import { Id } from '../../../../convex/_generated/dataModel';
import type {
  changaExampleTypeValidator,
  changaSplitRecommendationValidator,
  changaReleaseStatusValidator,
} from '../../../../convex/changa/validators';

class CurationErrorBoundary extends Component<
  { children: ReactNode; onRetry: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-8">
        <div className="mx-auto max-w-xl space-y-4">
          <ChangaSectionNav pathname="/dashboard/curation" />
          <Card className="space-y-4 p-6" role="alert">
            <h1 className="text-xl font-semibold">Curation workspace unavailable</h1>
            <p className="text-sm text-muted-foreground">
              Curation requires language moderator access and an enabled dataset release capability.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button variant="outline" className="min-h-11" onClick={this.props.onRetry}>
                Retry
              </Button>
              <Button asChild variant="ghost" className="min-h-11">
                <Link href="/dashboard/validate">Back to Review</Link>
              </Button>
            </div>
          </Card>
        </div>
      </main>
    );
  }
}

const EXAMPLE_TYPE_MAP: Record<string, { label: string; desc: string }> = {
  lexicon_entry: { label: 'Word/Lexicon', desc: 'Single word with translation' },
  phrase_translation: { label: 'Phrase', desc: 'Common phrase' },
  sentence_translation: { label: 'Sentence', desc: 'Full sentence translation' },
  audio_reading: { label: 'Audio Reading', desc: 'Text read aloud' },
  transcription: { label: 'Transcription', desc: 'Audio to text' },
  cultural_context: { label: 'Cultural', desc: 'Cultural context' },
};

function CurationContent() {
  const { navigate, goBack } = useNavigation();
  const searchParams = useSearchParams();

  const languageFilter = searchParams.get('language') || undefined;
  const candidates = useQuery(api.changa.curation.listCuratedCandidates, {
    languageCode: languageFilter,
    limit: 50,
  });
  const curatedExamples = useQuery(api.changa.curation.listDatasetReleaseCandidates, { limit: 50 });

  const promoteMutation = useMutation(api.changa.curation.promoteSubmissionToCuratedExample);
  const approveMutation = useMutation(api.changa.curation.approveCuratedExample);

  const pendingItems: ContributionItem[] = (candidates || []).map(
    (item: {
      _id: string;
      sourceText?: string;
      targetText?: string;
      languageCode?: string;
      submissionType?: string;
      contextNote?: string;
    }) => ({
      id: item._id,
      type: (item.submissionType as ContributionItem['type']) || 'Word',
      title: item.sourceText || 'Submission',
      subtitle: item.targetText || item.contextNote || '',
      status: 'Live',
      statusColor: 'text-success',
      dotColor: 'bg-success',
      icon: 'check_circle',
      language: item.languageCode || 'en',
      likes: 0,
      dislikes: 0,
      commentsCount: 0,
      userVote: null,
      comments: [],
      showComments: false,
    })
  );

  const promotedItems: ContributionItem[] = (curatedExamples || []).map(
    (item: {
      _id: string;
      sourceText?: string;
      targetText?: string;
      languageCode?: string;
      exampleType?: string;
      releaseStatus?: string;
    }) => ({
      id: item._id,
      type: (item.exampleType as ContributionItem['type']) || 'Word',
      title: item.sourceText || 'Example',
      subtitle: item.targetText || '',
      status: item.releaseStatus === 'approved' ? 'Live' : 'Under Review',
      statusColor: item.releaseStatus === 'approved' ? 'text-success' : 'text-warning',
      dotColor: item.releaseStatus === 'approved' ? 'bg-success' : 'bg-warning',
      icon: 'auto_awesome',
      language: item.languageCode || 'en',
      likes: 0,
      dislikes: 0,
      commentsCount: 0,
      userVote: null,
      comments: [],
      showComments: false,
    })
  );

  const handlePromote = async (itemId: string, exampleType: string, split?: string) => {
    await promoteMutation({
      submissionId: itemId as Id<'changaSubmissions'>,
      exampleType: exampleType as typeof changaExampleTypeValidator.type,
      splitRecommendation: split as typeof changaSplitRecommendationValidator.type | undefined,
      qualityScore: 80,
    });
  };

  const handleApprove = async (itemId: string, status: string) => {
    await approveMutation({
      exampleId: itemId as Id<'changaCuratedExamples'>,
      releaseStatus: status as typeof changaReleaseStatusValidator.type,
    });
  };

  return (
    <CurationScreen
      navigate={navigate}
      goBack={goBack}
      pendingItems={pendingItems}
      promotedItems={promotedItems}
      onPromote={handlePromote}
      onApprove={handleApprove}
      typeMap={EXAMPLE_TYPE_MAP}
    />
  );
}

function CurationGate() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const [attempt, setAttempt] = useState(0);

  if (isDemoMode || !process.env.NEXT_PUBLIC_CONVEX_URL) {
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-8">
        <div className="mx-auto max-w-xl space-y-4">
          <ChangaSectionNav pathname="/dashboard/curation" />
          <Card className="space-y-4 p-6">
            <h1 className="text-xl font-semibold">Curation needs a connected account</h1>
            <p className="text-sm text-muted-foreground">
              Connect a moderator account to review and promote curated examples.
            </p>
            <Button asChild variant="outline" className="min-h-11 self-start">
              <Link href="/dashboard/changa">Back to Changa</Link>
            </Button>
          </Card>
        </div>
      </main>
    );
  }

  if (isLoading) {
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-8">
        <div className="mx-auto max-w-xl space-y-4">
          <ChangaSectionNav pathname="/dashboard/curation" />
          <p role="status" className="text-sm text-muted-foreground">
            Checking your curation access…
          </p>
        </div>
      </main>
    );
  }

  if (!isAuthenticated) {
    return (
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-8">
        <div className="mx-auto max-w-xl space-y-4">
          <ChangaSectionNav pathname="/dashboard/curation" />
          <Card className="space-y-4 p-6">
            <h1 className="text-xl font-semibold">Sign in required</h1>
            <p className="text-sm text-muted-foreground">
              Sign in with a language moderator account to open Curation.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild className="min-h-11">
                <Link href="/sign-in?redirect_url=%2Fdashboard%2Fcuration">Sign in</Link>
              </Button>
              <Button asChild variant="outline" className="min-h-11">
                <Link href="/dashboard/validate">Back to Review</Link>
              </Button>
            </div>
          </Card>
        </div>
      </main>
    );
  }

  return (
    <CurationErrorBoundary key={attempt} onRetry={() => setAttempt((value) => value + 1)}>
      <CurationContent />
    </CurationErrorBoundary>
  );
}

export default function CurationPage() {
  return (
    <Suspense fallback={<div className="p-4">Loading...</div>}>
      <CurationGate />
    </Suspense>
  );
}
