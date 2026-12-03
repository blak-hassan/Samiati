'use client';
import { useState } from 'react';
import { ThumbsUp, ThumbsDown, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { FeedbackContext } from '@/components/feedback/FeedbackBar';

export default function DemoFeedbackBar({
  messageId,
  contextType,
  compact = false,
}: {
  messageId?: string;
  contextType: FeedbackContext;
  compact?: boolean;
}) {
  const [vote, setVote] = useState<'up' | 'down' | null>(null);
  const [correction, setCorrection] = useState('');
  const [saved, setSaved] = useState(false);
  const save = (next: 'up' | 'down', text = '') => {
    setVote(next);
    setSaved(next === 'up' || Boolean(text));
    try {
      const key = 'samiati:demo:feedback:v1';
      const existing: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
      const rows = Array.isArray(existing) ? existing : [];
      localStorage.setItem(
        key,
        JSON.stringify(
          [
            ...rows,
            {
              id: `demo-feedback-${Date.now()}`,
              messageId,
              contextType,
              vote: next,
              correction: text,
              createdAt: new Date().toISOString(),
            },
          ].slice(-100)
        )
      );
    } catch {
      /* local session feedback still works */
    }
  };
  return (
    <div className={compact ? 'text-xs' : 'mt-3 text-sm'}>
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label="Helpful demo answer"
          aria-pressed={vote === 'up'}
          onClick={() => save('up')}
        >
          <ThumbsUp className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label="Improve demo answer"
          aria-pressed={vote === 'down'}
          onClick={() => save('down')}
        >
          <ThumbsDown className="size-4" />
        </Button>
        {saved && (
          <span role="status" className="flex items-center gap-1 text-muted-foreground">
            <Check className="size-3.5" />
            Saved locally
          </span>
        )}
      </div>
      {vote === 'down' && (
        <form
          className="mt-2 space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            save('down', correction);
          }}
        >
          <label className="block">
            Try a correction
            <textarea
              value={correction}
              onChange={(event) => setCorrection(event.target.value)}
              required
              maxLength={2000}
              rows={3}
              className="mt-2 w-full rounded-xl border border-border bg-card p-3 text-base"
              placeholder="Write a sample correction"
            />
          </label>
          <Button type="submit" variant="outline" className="min-h-11">
            Save demo feedback
          </Button>
          <p className="text-xs text-muted-foreground">
            Local test only. No feedback is sent to the model or reviewers.
          </p>
        </form>
      )}
    </div>
  );
}
