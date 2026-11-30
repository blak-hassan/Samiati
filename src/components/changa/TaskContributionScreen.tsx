'use client';

import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Textarea } from '../ui/textarea';
import { Label } from '../ui/label';
import { useChangaDraft } from '../../hooks/useChangaDraft';
import type { ChangaQuickTaskType } from '../../../convex/changa/constants';
import { CheckCircle2, Clock3, Languages, Loader2, Sparkles } from 'lucide-react';

type TextTask = {
  _id: Id<'changaTasks'>;
  taskType: Exclude<ChangaQuickTaskType, 'audio_reading'>;
  languageCode: string;
  dialectCode?: string;
  promptSourceText?: string;
  promptTargetText?: string;
};

interface Props {
  task: TextTask;
  accountId: string;
  canWrite: boolean;
  onComplete: () => void;
  onNext: () => void;
}
type ConsentPolicy = {
  policyVersion: string;
  summaryText?: string;
  fullText?: string;
  requiredScopes: Array<'collection_storage' | 'training' | 'research'>;
};
const COPY: Record<
  TextTask['taskType'],
  { title: string; instruction: string; placeholder: string }
> = {
  lexicon_entry: {
    title: 'Add the word you would actually use',
    instruction: 'Give the natural local-language equivalent.',
    placeholder: 'Type the natural word…',
  },
  phrase_translation: {
    title: 'Translate this naturally',
    instruction: 'Use the phrasing a fluent speaker would normally say.',
    placeholder: 'Type the natural translation…',
  },
  sentence_translation: {
    title: 'How would you actually say this?',
    instruction: 'Translate the full meaning in natural language.',
    placeholder: 'Type the natural translation…',
  },
};

export default function TaskContributionScreen({
  task,
  accountId,
  canWrite,
  onComplete,
  onNext,
}: Props) {
  const [policy, setPolicy] = useState<ConsentPolicy | null>(null);
  const workspace = useChangaDraft(accountId, task._id, policy);
  const skipTask = useMutation(api.changa.tasks.skipTask);
  const [permissionChoice, setPermissionChoice] = useState<{
    version: string;
    collect: boolean;
    training: boolean;
    research: boolean;
  }>({ version: '', collect: false, training: false, research: false });
  const policyDefinition = useRef('');
  const onPolicy = useCallback((value: ConsentPolicy | null) => {
    const definition = JSON.stringify(
      value && [
        value.policyVersion,
        [...value.requiredScopes].sort(),
        value.summaryText,
        value.fullText,
      ]
    );
    if (definition !== policyDefinition.current) {
      policyDefinition.current = definition;
      setPermissionChoice({
        version: value?.policyVersion ?? '',
        collect: false,
        training: false,
        research: false,
      });
    }
    setPolicy(value);
  }, []);
  const actionLock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const collect = permissionChoice.version === policy?.policyVersion && permissionChoice.collect;
  const training = permissionChoice.version === policy?.policyVersion && permissionChoice.training;
  const research = permissionChoice.version === policy?.policyVersion && permissionChoice.research;
  const choosePermission = (field: 'collect' | 'training' | 'research', value: boolean) => {
    if (policy)
      setPermissionChoice((current) => ({
        version: policy.policyVersion,
        collect: current.version === policy.policyVersion ? current.collect : false,
        training: current.version === policy.policyVersion ? current.training : false,
        research: current.version === policy.policyVersion ? current.research : false,
        [field]: value,
      }));
  };
  const required = new Set(policy?.requiredScopes ?? []);
  const needsTraining = required.has('training');
  const needsResearch = required.has('research');
  const copy = COPY[task.taskType];
  const prompt = task.promptSourceText || task.promptTargetText || 'This task has no prompt yet.';

  const submit = async () => {
    if (
      !workspace.ready ||
      !policy ||
      !collect ||
      (needsTraining && !training) ||
      (needsResearch && !research) ||
      workspace.answer.trim().length === 0 ||
      workspace.answer.length > 5000 ||
      busy ||
      actionLock.current
    )
      return;
    actionLock.current = true;
    setBusy(true);
    setLocalError(null);
    try {
      await workspace.submit({ allowTraining: training, allowResearch: research });
    } catch (error) {
      if (workspace.isCurrent())
        setLocalError(
          error instanceof Error
            ? error.message
            : 'Submission could not be confirmed. Your text remains here.'
        );
    } finally {
      actionLock.current = false;
      if (workspace.isCurrent()) setBusy(false);
    }
  };
  const save = async () => {
    setLocalError(null);
    try {
      await workspace.saveLatest();
    } catch (error) {
      if (workspace.isCurrent())
        setLocalError(
          error instanceof Error ? error.message : 'Draft was not saved. Your text remains here.'
        );
    }
  };
  const skip = async () => {
    if (busy || actionLock.current || !workspace.cleanupReady) return;
    actionLock.current = true;
    setBusy(true);
    setLocalError(null);
    try {
      if (workspace.claimId)
        await skipTask({
          claimId: workspace.claimId,
          expectedClerkId: accountId,
          reason: 'user_skipped',
        });
      if (!workspace.isCurrent()) return;
      onNext();
    } catch {
      if (workspace.isCurrent())
        setLocalError('This task could not be released. Your draft remains available.');
    } finally {
      actionLock.current = false;
      if (workspace.isCurrent()) setBusy(false);
    }
  };

  if (workspace.receipt)
    return (
      <main className="min-h-screen px-4 py-12">
        <Card className="mx-auto max-w-lg space-y-4 p-8 text-center">
          <CheckCircle2 className="mx-auto size-12 text-emerald-700" />
          <h1 className="text-2xl font-bold">Contribution received</h1>
          <p className="text-sm text-muted-foreground">
            Your contribution was submitted. This receipt does not mean it passed review or grants
            training rights.
          </p>
          <Button className="w-full" onClick={onComplete}>
            View Changa activity
          </Button>
          <Button variant="outline" onClick={onNext}>
            Choose another task
          </Button>
        </Card>
      </main>
    );

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-background px-4 py-6 sm:py-12">
      <div className="mx-auto max-w-xl space-y-5">
        <div className="flex items-center gap-2 text-sm font-medium text-amber-700">
          <Sparkles className="size-4" />A quick Changa task
        </div>
        <Card className="space-y-6 p-5 sm:p-7">
          <header className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1">
                <Languages className="size-3" />
                {task.languageCode}
                {task.dialectCode ? ` · ${task.dialectCode}` : ''}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1">
                <Clock3 className="size-3" />
                about 15 seconds
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">{copy.title}</h1>
            <p className="text-sm text-muted-foreground">{copy.instruction}</p>
          </header>
          <section className="rounded-xl border bg-muted/40 p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Prompt
            </p>
            <p className="text-lg font-medium leading-relaxed">{prompt}</p>
          </section>
          <div className="space-y-2">
            <Label htmlFor="changa-answer">Your answer</Label>
            <Textarea
              id="changa-answer"
              value={workspace.answer}
              disabled={!workspace.ready || !canWrite || busy}
              onChange={(event) => workspace.setAnswer(event.target.value)}
              placeholder={copy.placeholder}
              className="min-h-28 text-base"
            />
            <p className="text-xs text-muted-foreground">
              {workspace.answer.length}/5000 characters
            </p>
          </div>
          {!canWrite && (
            <p role="status" className="rounded-lg border p-3 text-sm">
              Private draft saving is unavailable for this account right now.
            </p>
          )}
          <ConsentPolicyBoundary onUnavailable={() => onPolicy(null)}>
            <ConsentPolicyLoader accountId={accountId} taskId={task._id} onPolicy={onPolicy} />
          </ConsentPolicyBoundary>
          {policy && (
            <section className="space-y-3 rounded-xl border p-4" aria-labelledby="consent-heading">
              <h2 id="consent-heading" className="font-semibold">
                Permission for this contribution
              </h2>
              <label className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  disabled={!workspace.ready || busy || workspace.submitting}
                  checked={collect}
                  onChange={(event) => choosePermission('collect', event.target.checked)}
                />
                <span>I agree that Samiati may collect and store this contribution.</span>
              </label>
              {
                <label className="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    disabled={!workspace.ready || busy || workspace.submitting}
                    checked={training}
                    onChange={(event) => choosePermission('training', event.target.checked)}
                  />
                  <span>
                    Allow internal language-model training (
                    {needsTraining ? 'required' : 'optional'}).
                  </span>
                </label>
              }
              {
                <label className="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    disabled={!workspace.ready || busy || workspace.submitting}
                    checked={research}
                    onChange={(event) => choosePermission('research', event.target.checked)}
                  />
                  <span>Allow research use ({needsResearch ? 'required' : 'optional'}).</span>
                </label>
              }
              <p className="text-xs text-muted-foreground">
                {policy.summaryText ?? 'The current Changa consent policy applies.'} Policy{' '}
                {policy.policyVersion}. Public attribution is off.
              </p>
              {policy.fullText && (
                <details>
                  <summary className="cursor-pointer text-sm underline">
                    Read the full policy
                  </summary>
                  <p className="mt-2 whitespace-pre-wrap text-sm">{policy.fullText}</p>
                </details>
              )}
              <Link className="text-sm underline" href="/privacy-policy#changa-consent">
                Read about Changa consent and withdrawal
              </Link>
            </section>
          )}
          {workspace.savedAt && !workspace.dirty && (
            <p role="status" className="rounded-lg bg-emerald-100 p-3 text-sm text-emerald-800">
              Private draft saved.
            </p>
          )}
          {(localError || workspace.error) && (
            <div
              className="space-y-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
              role="alert"
            >
              <p>{localError ?? workspace.error}</p>
              {/conflict|stale|version|changed elsewhere/i.test(
                localError ?? workspace.error ?? ''
              ) && (
                <Button variant="outline" onClick={workspace.reload}>
                  Reload saved draft (replaces unsaved text)
                </Button>
              )}
            </div>
          )}
          <div className="space-y-3">
            <Button
              className="min-h-11 w-full"
              size="lg"
              disabled={
                !workspace.ready ||
                !canWrite ||
                !policy ||
                !collect ||
                (needsTraining && !training) ||
                (needsResearch && !research) ||
                !workspace.answer.trim() ||
                workspace.answer.length > 5000 ||
                busy ||
                workspace.saving ||
                workspace.submitting
              }
              onClick={submit}
            >
              {busy || workspace.submitting ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Submitting…
                </>
              ) : (
                'Submit contribution'
              )}
            </Button>
            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="outline"
                disabled={!workspace.ready || !canWrite || busy || workspace.saving}
                onClick={save}
              >
                {workspace.saving ? 'Saving…' : 'Save private draft'}
              </Button>
              <Button
                variant="ghost"
                disabled={!workspace.ready || !workspace.cleanupReady || busy || workspace.saving}
                onClick={skip}
              >
                Skip this task
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </main>
  );
}

function ConsentPolicyLoader({
  accountId,
  taskId,
  onPolicy,
}: {
  accountId: string;
  taskId: Id<'changaTasks'>;
  onPolicy: (value: ConsentPolicy | null) => void;
}) {
  const policy = useQuery(api.changa.submissions.getTaskConsent, {
    expectedClerkId: accountId,
    taskId,
  });
  useEffect(() => {
    onPolicy(policy ?? null);
  }, [onPolicy, policy]);
  return policy === undefined ? <p role="status">Loading the current consent policy…</p> : null;
}

class ConsentPolicyBoundary extends Component<
  { children: ReactNode; onUnavailable: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onUnavailable();
  }
  render() {
    return this.state.failed ? (
      <p role="alert">
        The current consent policy could not be loaded. Your draft remains available; submission is
        paused.
      </p>
    ) : (
      this.props.children
    );
  }
}
