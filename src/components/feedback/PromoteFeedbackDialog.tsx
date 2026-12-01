'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { CheckCircle2, Loader2, Sparkles } from 'lucide-react';
import { FALLBACK_CONSENT_POLICY_VERSION } from '../../../convex/changa/constants';
import { FEEDBACK_TEXT_MAX_LENGTH } from '../../../convex/feedbackConstants';
import { CHANGA_LANGUAGE_OPTIONS } from '@/lib/changa';

interface PromoteFeedbackDialogProps {
  feedbackId: string;
  correction: string;
  language: string;
  accountId: string;
  onSubmitted: () => void;
  onClose: () => void;
}

/**
 * Send a reported correction into the community review queue.
 *
 * The correction a user typed is a language contribution. Sending it for
 * review puts it in front of other speakers. Accepted corrections can move
 * through the separate curation process when the recorded consent allows it.
 */
export const PromoteFeedbackDialog: React.FC<PromoteFeedbackDialogProps> = ({
  feedbackId,
  correction,
  language,
  accountId,
  onSubmitted,
  onClose,
}) => {
  const promote = useMutation(api.feedback.promoteToChanga);
  const consentPolicy = useQuery(api.changa.consent.getActiveConsentPolicy);

  const [correctedText, setCorrectedText] = useState(correction);
  const [sourceExcerpt, setSourceExcerpt] = useState('');
  const [allowReview, setAllowReview] = useState(false);
  const [allowTraining, setAllowTraining] = useState(false);
  const submitting = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  // The consent policy that is actually in force. Until it loads we must not
  // submit — the server rejects a submission agreed to under an outdated
  // policy version, so guessing here would fail at the last step.
  const consentPolicyLoaded = consentPolicy !== undefined;
  const consentPolicyVersion = consentPolicy?.policyVersion ?? FALLBACK_CONSENT_POLICY_VERSION;
  const languageLabel =
    CHANGA_LANGUAGE_OPTIONS.find(({ id }) => id === language)?.label ?? language;

  const handleSubmit = async () => {
    if (!allowReview || !consentPolicyLoaded || !correctedText.trim() || submitting.current) return;
    submitting.current = true;
    setIsSubmitting(true);
    setError(null);
    try {
      await promote({
        feedbackId: feedbackId as Id<'feedback'>,
        expectedClerkId: accountId,
        correctedText: correctedText.trim(),
        sourceExcerpt: sourceExcerpt.trim() || undefined,
        consent: {
          isGranted: true,
          allowTraining,
          allowResearch: false,
          allowPublicAttribution: false,
          grantedAt: Date.now(),
        },
        consentPolicyVersion,
      });
      setDone(true);
      onSubmitted();
    } catch {
      setError('Couldn’t send your correction. Your edits are still here. Try again.');
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        {done ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <CheckCircle2 className="size-5 text-emerald-500" />
                Correction submitted
              </DialogTitle>
              <DialogDescription>
                Follow the checks and review decision in My Changa activity.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
              <Button asChild>
                <Link href="/dashboard/changa-activity">View My Changa activity</Link>
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Sparkles className="size-5 text-primary" />
                Contribute to Changa
              </DialogTitle>
              <DialogDescription>
                Review what speakers of {languageLabel} can see. Only the text in these two fields
                is shared with reviewers.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="changa-shared-correction">Your correction</Label>
                <Textarea
                  id="changa-shared-correction"
                  value={correctedText}
                  maxLength={FEEDBACK_TEXT_MAX_LENGTH}
                  disabled={isSubmitting}
                  onChange={(event) => setCorrectedText(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="changa-shared-excerpt">Original wording (optional)</Label>
                <Textarea
                  id="changa-shared-excerpt"
                  value={sourceExcerpt}
                  maxLength={FEEDBACK_TEXT_MAX_LENGTH}
                  disabled={isSubmitting}
                  onChange={(event) => setSourceExcerpt(event.target.value)}
                  placeholder="Add only the words a reviewer needs"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm leading-relaxed">
                <Checkbox
                  checked={allowReview}
                  onCheckedChange={(value) => setAllowReview(value === true)}
                  disabled={isSubmitting}
                />
                <span>
                  I allow Samiati to collect and store this correction, share it with peer reviewers
                  to check the wording.
                  {consentPolicy?.summaryText && (
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {consentPolicy.summaryText}
                    </span>
                  )}
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Consent policy {consentPolicyVersion}
                  </span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm leading-relaxed">
                <Checkbox
                  checked={allowTraining}
                  onCheckedChange={(value) => setAllowTraining(value === true)}
                  disabled={isSubmitting}
                />
                <span>Also allow internal model training with this contribution (optional).</span>
              </label>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Read about{' '}
                <Link
                  href="/privacy-policy#changa-consent"
                  className="underline underline-offset-4"
                >
                  Changa consent and withdrawal
                </Link>
                . To request withdrawal, email{' '}
                <a href="mailto:hasb8882@gmail.com" className="underline underline-offset-4">
                  hasb8882@gmail.com
                </a>
                . Previously released copies or trained models may require separate review.
              </p>

              {error && (
                <p
                  role="alert"
                  className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
                >
                  {error}
                </p>
              )}
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button
                onClick={handleSubmit}
                disabled={
                  !allowReview || !correctedText.trim() || isSubmitting || !consentPolicyLoaded
                }
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Sending…
                  </>
                ) : !consentPolicyLoaded ? (
                  'Loading consent policy…'
                ) : (
                  'Send for review'
                )}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default PromoteFeedbackDialog;
