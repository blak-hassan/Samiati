'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ReviewLanguageMenu } from '@/components/changa/ReviewLanguageMenu';
import { DemoRecordingPlayback } from './DemoChangaContribution';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { CHANGA_LANGUAGE_OPTIONS } from '@/lib/changa';
import {
  formatModerationDecisionLabel,
  formatReviewIssueCode,
  formatReviewVoteLabel,
  getReviewerBadge,
  getReviewRubric,
  hasRequiredReviewFeedback,
  MODERATION_REASON_TEMPLATES,
  PEER_REVIEW_VERDICTS,
  REVIEW_ISSUE_CHIPS,
  AUDIO_REVIEW_ISSUE_CHIPS,
  REVIEW_SESSION_GOAL,
  verdictRequiresFeedback,
  type PeerReviewVerdict,
} from '@/lib/changaReview';
import { demoId, type DemoAuditEntry, type DemoContribution, type DemoEcosystem } from './store';

type ChangeFn = (callback: (data: DemoEcosystem) => void, message: string) => void;

const STATUS_BADGE_CLASS: Record<string, string> = {
  Approved: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25',
  'Under Review': 'bg-amber-500/15 text-amber-200 border border-amber-500/25',
  'Needs Revision': 'bg-destructive/15 text-destructive border border-destructive/25',
  Rejected: 'bg-destructive/15 text-destructive border border-destructive/25',
};

function statusBadgeClass(status: string) {
  return (
    STATUS_BADGE_CLASS[status] ?? 'bg-secondary text-secondary-foreground border border-border'
  );
}

function pendingReview(item: DemoContribution) {
  return item.status === 'Under Review' || item.status === 'Needs Revision';
}

/** Shared decision path for peer verdicts and moderator resolutions. */
function applyDemoDecision(options: {
  data: DemoEcosystem;
  entryId: string;
  nextStatus: DemoContribution['status'];
  reviewer: string;
  reviewText: string;
  decision: DemoAuditEntry['decision'];
  reason: string;
}) {
  const { data, entryId, nextStatus, reviewer, reviewText, decision, reason } = options;
  const row = data.contributions.find((item) => item.id === entryId);
  if (!row) return;
  const previous = row.status;
  if (row.challengeId) {
    const challenge = data.challenges.find((item) => item.id === row.challengeId);
    if (challenge) {
      if (previous === 'Under Review')
        challenge.inReviewCount = Math.max(0, (challenge.inReviewCount ?? 1) - 1);
      else if (previous === 'Needs Revision')
        challenge.needsFixCount = Math.max(0, (challenge.needsFixCount ?? 0) - 1);
      if (nextStatus === 'Approved' && previous !== 'Approved') {
        challenge.acceptedCount = (challenge.acceptedCount ?? 0) + 1;
        const authorName = row.authorName ?? reviewer;
        const authorHandle = authorName.toLowerCase().replace(/\s+/g, '_');
        challenge.contributors = challenge.contributors ?? [];
        const existing = challenge.contributors.find(
          (item) =>
            item.name.toLowerCase() === authorName.toLowerCase() ||
            item.handle.toLowerCase() === authorHandle
        );
        if (existing) existing.accepted += 1;
        else
          challenge.contributors.push({
            name: authorName,
            handle: authorHandle,
            role: 'Contributor',
            accepted: 1,
            submitted: 1,
          });
      } else if (nextStatus === 'Needs Revision' && previous !== 'Needs Revision') {
        challenge.needsFixCount = (challenge.needsFixCount ?? 0) + 1;
      }
    }
  }
  row.status = nextStatus;
  row.escalated = false;
  row.reviews.push(`${reviewer}: ${reviewText}`);
  data.auditLog.unshift({
    id: demoId('audit'),
    submissionId: row.id,
    title: row.title,
    decision,
    reason,
    reviewer,
    createdAt: Date.now(),
  });
  data.notifications.unshift({
    id: demoId('notice'),
    title: `Sample review: ${formatModerationDecisionLabel(decision)}`,
    text: row.title,
    read: false,
    href: row.challengeId
      ? `/dashboard/challenge-details?id=${row.challengeId}`
      : '/dashboard/changa-activity',
  });
}

export function DemoReviewSessionHeader({
  stats,
}: {
  stats: { reviewed: number; agreed: number };
}) {
  const agreement = stats.reviewed > 0 ? Math.round((stats.agreed / stats.reviewed) * 100) : null;
  const shown = Math.min(stats.reviewed, REVIEW_SESSION_GOAL);
  return (
    <Card className="gap-2 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="font-medium">
          Review session: {shown}/{REVIEW_SESSION_GOAL} reviewed
          {stats.reviewed > REVIEW_SESSION_GOAL ? ` (${stats.reviewed} lifetime)` : ''}
        </span>
        <span className="text-muted-foreground">
          {getReviewerBadge(stats.reviewed, agreement)}
          {agreement !== null ? ` · ${agreement}% agreement` : ''}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Review session progress"
        aria-valuemin={0}
        aria-valuemax={REVIEW_SESSION_GOAL}
        aria-valuenow={shown}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-2 rounded-full bg-primary transition-all"
          style={{
            width: `${Math.min(100, Math.round((stats.reviewed / REVIEW_SESSION_GOAL) * 100))}%`,
          }}
        />
      </div>
    </Card>
  );
}

export function DemoLanguageMenu({
  contributions,
  active,
  onSelect,
}: {
  contributions: DemoContribution[];
  active: string;
  onSelect: (language: string) => void;
}) {
  const counts = new Map<string, number>();
  for (const item of contributions)
    if (pendingReview(item)) counts.set(item.language, (counts.get(item.language) ?? 0) + 1);
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);

  const options = CHANGA_LANGUAGE_OPTIONS.map(({ label }) => ({
    value: label,
    label,
    count: counts.get(label) ?? 0,
  }));

  return (
    <ReviewLanguageMenu
      id="demo-review-language"
      languages={options}
      value={active}
      defaultOption={{ value: 'all', label: `All languages (${total})` }}
      onChange={onSelect}
    />
  );
}

export function DemoReviewCard({
  contribution,
  profileName,
  onChange,
}: {
  contribution: DemoContribution;
  profileName: string;
  onChange: ChangeFn;
}) {
  const [verdict, setVerdict] = useState<PeerReviewVerdict | null>(null);
  const [note, setNote] = useState('');
  const [issueCodes, setIssueCodes] = useState<string[]>([]);
  const [suggestedFix, setSuggestedFix] = useState('');
  const [escalationReason, setEscalationReason] = useState(MODERATION_REASON_TEMPLATES[0].label);

  const openForReview = contribution.status !== 'Approved' && contribution.status !== 'Rejected';
  const feedbackReady = hasRequiredReviewFeedback(verdict, issueCodes, note);
  const rubric = getReviewRubric(
    contribution.recordingMode ? 'audio_reading' : contribution.type,
    contribution.language
  );
  const selectedVerdict = PEER_REVIEW_VERDICTS.find((item) => item.value === verdict);

  const toggleIssueCode = (code: string) =>
    setIssueCodes((prior) =>
      prior.includes(code) ? prior.filter((item) => item !== code) : [...prior, code]
    );

  const submitReview = () => {
    if (!verdict || !feedbackReady || !openForReview) return;
    const nextStatus: DemoContribution['status'] =
      verdict === 'accept' ? 'Approved' : verdict === 'minor_fix' ? 'Needs Revision' : 'Rejected';
    const reviewText = note.trim() || suggestedFix.trim() || formatReviewVoteLabel(verdict);
    const reason =
      note.trim() ||
      (issueCodes.length
        ? issueCodes.map(formatReviewIssueCode).join(', ')
        : formatReviewVoteLabel(verdict));
    const decision: DemoAuditEntry['decision'] =
      nextStatus === 'Approved'
        ? 'accepted'
        : nextStatus === 'Needs Revision'
          ? 'needs_fix'
          : 'rejected';
    onChange(
      (data) => {
        applyDemoDecision({
          data,
          entryId: contribution.id,
          nextStatus,
          reviewer: profileName,
          reviewText,
          decision,
          reason,
        });
        const row = data.contributions.find((item) => item.id === contribution.id);
        if (row) {
          row.lastVerdict = verdict;
          row.issueCodes = issueCodes.length ? [...issueCodes] : undefined;
          row.suggestedFix = suggestedFix.trim() || undefined;
        }
        data.reviewStats.reviewed += 1;
        if (verdict === 'accept') data.reviewStats.agreed += 1;
      },
      `Review recorded: ${formatReviewVoteLabel(verdict)}.`
    );
    setVerdict(null);
    setNote('');
    setIssueCodes([]);
    setSuggestedFix('');
  };

  const escalate = () => {
    if (!openForReview) return;
    onChange((data) => {
      const row = data.contributions.find((item) => item.id === contribution.id);
      if (!row) return;
      if (row.status === 'Draft') row.status = 'Under Review';
      row.escalated = true;
      data.auditLog.unshift({
        id: demoId('audit'),
        submissionId: row.id,
        title: row.title,
        decision: 'escalated',
        reason: escalationReason,
        reviewer: profileName,
        createdAt: Date.now(),
      });
      data.notifications.unshift({
        id: demoId('notice'),
        title: 'Escalated for moderator review',
        text: row.title,
        read: false,
        href: '/dashboard/moderation-dashboard',
      });
    }, 'Entry escalated to the demo moderation queue.');
  };

  return (
    <Card className="gap-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs text-primary-ink">
            {contribution.language} · {contribution.type}
          </p>
          <h2 className="font-display text-lg font-semibold">{contribution.title}</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusBadgeClass(contribution.status)}`}
          >
            {contribution.status}
          </span>
          {contribution.escalated && (
            <span className="rounded-full border border-amber-500/25 bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-200">
              Escalated
            </span>
          )}
        </div>
      </div>

      <p className="whitespace-pre-wrap text-sm leading-relaxed">{contribution.text}</p>
      {contribution.recordingMode && <DemoRecordingPlayback entry={contribution} />}

      <section aria-label="Review checklist" className="space-y-1.5">
        <h3 className="text-sm font-semibold">Review checklist</h3>
        <ul className="space-y-1.5 text-sm text-muted-foreground">
          {rubric.map((item) => (
            <li key={item} className="flex gap-2">
              <span aria-hidden className="text-primary-ink">
                •
              </span>
              {item}
            </li>
          ))}
        </ul>
      </section>

      {contribution.reviews.length > 0 && (
        <section aria-label="Previous review notes" className="space-y-1.5">
          <h3 className="text-sm font-semibold">Previous notes</h3>
          {contribution.reviews.map((review, index) => (
            <p key={index} className="rounded-xl bg-muted/40 px-3 py-2 text-xs text-foreground/90">
              {review}
            </p>
          ))}
        </section>
      )}

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">Choose a verdict</legend>
        <div role="group" aria-label="Verdicts" className="flex flex-wrap gap-2">
          {PEER_REVIEW_VERDICTS.map((entry) => (
            <Button
              key={entry.value}
              type="button"
              variant={verdict === entry.value ? 'default' : 'outline'}
              aria-pressed={verdict === entry.value}
              aria-keyshortcuts={entry.shortcut}
              title={`Shortcut ${entry.shortcut}`}
              className="min-h-11"
              disabled={!openForReview}
              onClick={() => setVerdict(entry.value)}
            >
              {entry.label}
            </Button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {selectedVerdict
            ? selectedVerdict.description
            : 'Pick how this entry compares with the prompt.'}
        </p>
      </fieldset>

      <label className="block text-sm font-medium">
        Reviewer note
        {verdictRequiresFeedback(verdict) && (
          <span className="text-muted-foreground"> (required unless you pick an issue chip)</span>
        )}
        <Input
          aria-label="Reviewer note"
          className="mt-2"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Share a short, respectful reason for your verdict"
          maxLength={1000}
          disabled={!openForReview}
        />
      </label>

      {verdictRequiresFeedback(verdict) && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">What needs attention?</legend>
          <div role="group" aria-label="Issue chips" className="flex flex-wrap gap-2">
            {(contribution.recordingMode ? AUDIO_REVIEW_ISSUE_CHIPS : REVIEW_ISSUE_CHIPS).map(
              (chip) => (
                <Button
                  key={chip.code}
                  type="button"
                  size="sm"
                  variant={issueCodes.includes(chip.code) ? 'default' : 'outline'}
                  aria-pressed={issueCodes.includes(chip.code)}
                  className="min-h-11"
                  onClick={() => toggleIssueCode(chip.code)}
                >
                  {chip.label}
                </Button>
              )
            )}
          </div>
        </fieldset>
      )}

      <label className="block text-sm font-medium">
        Suggested correction (optional)
        <Input
          aria-label="Suggested correction"
          className="mt-2"
          value={suggestedFix}
          onChange={(event) => setSuggestedFix(event.target.value)}
          placeholder="Offer a corrected version the contributor can reuse"
          maxLength={1000}
          disabled={!openForReview}
        />
      </label>

      {openForReview && (
        <div className="flex flex-wrap items-end gap-3 border-t border-border/60 pt-4">
          <label className="block text-sm font-medium">
            Escalation reason
            <select
              aria-label="Escalation reason"
              className="mt-2 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
              value={escalationReason}
              onChange={(event) => setEscalationReason(event.target.value)}
            >
              {MODERATION_REASON_TEMPLATES.map((template) => (
                <option key={template.label}>{template.label}</option>
              ))}
            </select>
          </label>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={escalate}
            disabled={contribution.escalated}
          >
            {contribution.escalated ? 'Already escalated' : 'Escalate to moderator'}
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-border/60 pt-4">
        <Button
          type="button"
          className="min-h-11"
          disabled={!verdict || !feedbackReady || !openForReview}
          onClick={submitReview}
        >
          Submit review
        </Button>
        {!openForReview && (
          <p className="text-sm text-muted-foreground">
            This entry is already {contribution.status.toLowerCase()}.
          </p>
        )}
        {verdict && !feedbackReady && (
          <p role="status" className="text-sm text-destructive">
            Add a short note or pick at least one issue chip before submitting.
          </p>
        )}
      </div>
    </Card>
  );
}

export function DemoModerationTriage({
  contributions,
  profileName,
  onChange,
}: {
  contributions: DemoContribution[];
  profileName: string;
  onChange: ChangeFn;
}) {
  const queue = contributions.filter((item) => item.escalated);

  const resolve = (
    entry: DemoContribution,
    template: (typeof MODERATION_REASON_TEMPLATES)[number]
  ) => {
    const nextStatus: DemoContribution['status'] =
      template.suggestedResolution === 'accepted'
        ? 'Approved'
        : template.suggestedResolution === 'rejected'
          ? 'Rejected'
          : template.suggestedResolution === 'needs_fix'
            ? 'Needs Revision'
            : 'Under Review';
    const decision: DemoAuditEntry['decision'] =
      template.suggestedResolution ?? 'resume_peer_review';
    onChange(
      (data) => {
        applyDemoDecision({
          data,
          entryId: entry.id,
          nextStatus,
          reviewer: `${profileName} (moderator)`,
          reviewText: template.text,
          decision,
          reason: template.text,
        });
      },
      `Moderation decision: ${formatModerationDecisionLabel(decision)}.`
    );
  };

  if (!queue.length)
    return (
      <Card className="gap-3 p-5">
        <h2 className="font-display text-lg font-semibold">No escalated entries</h2>
        <p className="text-sm text-muted-foreground">
          Escalate a review from the review workspace to practise moderator triage here. Decisions
          are recorded in the demo audit log.
        </p>
        <div>
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/dashboard/validate">Open the review queue</Link>
          </Button>
        </div>
      </Card>
    );

  return (
    <>
      <p role="status" className="text-sm text-muted-foreground">
        {queue.length === 1
          ? '1 entry is waiting for a moderator decision.'
          : `${queue.length} entries are waiting for a moderator decision.`}
      </p>
      {queue.map((entry) => (
        <Card key={entry.id} className="gap-3 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs text-primary-ink">
                {entry.language} · {entry.type}
              </p>
              <h2 className="font-display text-lg font-semibold">{entry.title}</h2>
            </div>
            <span className="rounded-full border border-amber-500/25 bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-200">
              Escalated
            </span>
          </div>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
            {entry.text}
          </p>
          {entry.reviews.map((review, index) => (
            <p key={index} className="rounded-xl bg-muted/40 px-3 py-2 text-xs text-foreground/90">
              {review}
            </p>
          ))}
          <p className="text-sm font-semibold">Apply a decision with a reason template:</p>
          <div className="flex flex-wrap gap-2">
            {MODERATION_REASON_TEMPLATES.map((template) => (
              <Button
                key={template.label}
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => resolve(entry, template)}
              >
                {template.label}
              </Button>
            ))}
          </div>
        </Card>
      ))}
    </>
  );
}

export function DemoAuditLog({ entries }: { entries: DemoAuditEntry[] }) {
  if (!entries.length)
    return (
      <Card className="gap-3 p-5">
        <h2 className="font-display text-lg font-semibold">No moderation decisions yet</h2>
        <p className="text-sm text-muted-foreground">
          Every demo review verdict and escalation is recorded here for practice.
        </p>
      </Card>
    );

  return (
    <>
      <p className="text-sm text-muted-foreground">
        {entries.length === 1
          ? '1 decision recorded in this browser’s demo session.'
          : `${entries.length} decisions recorded in this browser’s demo session.`}
      </p>
      <ul className="space-y-3">
        {entries.map((entry) => (
          <li key={entry.id}>
            <Card className="gap-2 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold">{entry.title}</h2>
                <span className="rounded-full border border-border bg-muted/40 px-2.5 py-0.5 text-xs font-medium">
                  {formatModerationDecisionLabel(entry.decision)}
                </span>
              </div>
              <p className="text-sm text-foreground/90">{entry.reason}</p>
              <p className="text-xs text-muted-foreground">
                {entry.reviewer} · {new Date(entry.createdAt).toLocaleString()}
              </p>
            </Card>
          </li>
        ))}
      </ul>
    </>
  );
}
