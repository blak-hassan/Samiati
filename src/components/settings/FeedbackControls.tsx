import { useRef, useState, type ReactNode } from 'react';
import { ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  FEEDBACK_KINDS,
  FEEDBACK_STATUSES,
  FEEDBACK_TAGS,
  type FeedbackPost,
} from '@/lib/productFeedback';
import { cn } from '@/lib/utils';

export function useFeedbackAction() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(action: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (cause) {
      const detail = cause && typeof cause === 'object' && 'data' in cause ? cause.data : undefined;
      setError(
        typeof detail === 'string' ? detail : 'Could not save that change. Please try again.'
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, error, run };
}

export function FeedbackError({ message }: { message: string }) {
  return message ? (
    <p role="alert" className="text-sm font-medium text-destructive">
      {message}
    </p>
  ) : null;
}

export function SelectField({
  label,
  value,
  onChange,
  children,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className="grid min-w-0 gap-1 text-xs font-semibold text-muted-foreground">
      {label}
      <select
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-11 min-w-0 rounded-xl border border-input bg-background px-2 text-base font-normal text-foreground focus-visible:outline-2 focus-visible:outline-ring sm:text-sm"
      >
        {children}
      </select>
    </label>
  );
}

export function options(labels: Readonly<Record<string, string>>) {
  return Object.entries(labels).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));
}

export function VoteButton({
  count,
  active,
  label,
  disabled,
  onClick,
}: {
  count: number;
  active: boolean;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={active}
      aria-label={`${active ? 'Remove upvote from' : 'Upvote'} ${label} (${count})`}
      className={cn(
        'h-auto min-h-11 min-w-11 gap-1 px-2.5 tabular-nums',
        active && 'border-primary/40 bg-primary/10 text-primary-ink'
      )}
    >
      <ChevronUp aria-hidden="true" /> {count}
    </Button>
  );
}

export function PostLabels({ post }: { post: FeedbackPost }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-muted-foreground">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2 py-0.5 text-primary-ink">
        {FEEDBACK_STATUSES[post.status]}
      </span>
      <span>{FEEDBACK_KINDS[post.kind]}</span>
      {post.tag && <span>{FEEDBACK_TAGS[post.tag]}</span>}
    </div>
  );
}
