'use client';
import { useState } from 'react';
import { ThumbsUp, ThumbsDown, Check, MessageSquare } from 'lucide-react';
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
  const [showComment, setShowComment] = useState(false);
  const [commentSaved, setCommentSaved] = useState(false);

  const save = (next: 'up' | 'down', text = '') => {
    setVote(next);
    setSaved(true);
    if (text.trim()) setCommentSaved(true);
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
          onClick={() => {
            setShowComment(false);
            setCorrection('');
            setCommentSaved(false);
            save('up');
          }}
        >
          <ThumbsUp className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label="Dislike demo answer"
          aria-pressed={vote === 'down'}
          onClick={() => {
            if (vote === 'down') {
              setVote(null);
              setSaved(false);
              setShowComment(false);
              setCorrection('');
              setCommentSaved(false);
              return;
            }
            setCorrection('');
            setCommentSaved(false);
            setShowComment(false);
            save('down');
          }}
        >
          <ThumbsDown className="size-4" />
        </Button>
        {saved && (
          <span role="status" className="flex items-center gap-1 text-muted-foreground">
            <Check className="size-3.5" />
            {vote === 'down' ? 'Disliked' : 'Saved locally'}
          </span>
        )}
      </div>

      {vote === 'down' && !showComment && !commentSaved && (
        <button
          type="button"
          onClick={() => setShowComment(true)}
          className="mt-1.5 inline-flex min-h-11 items-center gap-1.5 text-[11px] font-medium text-primary hover:underline"
        >
          <MessageSquare className="size-3.5" aria-hidden="true" />
          Add a comment (optional)
        </button>
      )}

      {vote === 'down' && showComment && !commentSaved && (
        <div className="mt-2 space-y-2">
          <label className="block">
            <span className="text-[11px] font-medium text-muted-foreground">
              Add a comment <span className="font-normal text-muted-foreground/70">(optional)</span>
            </span>
            <textarea
              value={correction}
              onChange={(event) => setCorrection(event.target.value)}
              maxLength={2000}
              rows={3}
              className="mt-2 w-full rounded-xl border border-border bg-card p-3 text-base"
              placeholder="What could be better? (optional)"
            />
          </label>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => {
                if (correction.trim()) save('down', correction);
                else setShowComment(false);
              }}
            >
              {correction.trim() ? 'Save comment' : 'Cancel'}
            </Button>
            {correction.trim() && (
              <button
                type="button"
                onClick={() => {
                  setCorrection('');
                  setShowComment(false);
                }}
                className="min-h-11 px-2 text-xs text-muted-foreground hover:text-foreground"
              >
                Skip
              </button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Local test only. No feedback is sent to the model or reviewers.
          </p>
        </div>
      )}

      {commentSaved && vote === 'down' && (
        <p role="status" className="mt-1.5 text-xs text-muted-foreground">
          Comment saved locally.
        </p>
      )}
    </div>
  );
}
