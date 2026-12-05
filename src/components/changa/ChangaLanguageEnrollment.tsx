'use client';

import { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { useRouter } from 'next/navigation';
import { BadgeCheck, Globe2, PencilLine, Plus } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { getAfricanLanguageById, type AfricanLanguage } from '@/lib/changaLanguageCatalog';
import AfricanLanguagePicker from './AfricanLanguagePicker';

type Role = 'contributor' | 'reviewer' | 'both';
type Choice = { id: string; role: Role };
const activeEnglish: AfricanLanguage = {
  id: 'samiati-active-english',
  name: 'English',
  appCode: 'en',
  kind: 'spoken',
};
const getChoice = (id: string) =>
  id === activeEnglish.id ? activeEnglish : getAfricanLanguageById(id);
type Start = { language: AfricanLanguage; role: Role; code?: string; request: boolean };
const roles = [
  {
    value: 'contributor',
    title: 'Contributor',
    hint: 'Share how you speak or sign.',
    Icon: PencilLine,
  },
  {
    value: 'reviewer',
    title: 'Reviewer',
    hint: 'Help check that a contribution keeps the meaning.',
    Icon: BadgeCheck,
  },
  { value: 'both', title: 'Both', hint: 'Contribute and help review.', Icon: Globe2 },
] as const;

function readChoices(key: string): Choice[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(rows)
      ? rows
          .filter(
            (row): row is Choice =>
              row &&
              typeof row.id === 'string' &&
              getChoice(row.id) &&
              roles.some((role) => role.value === row.role)
          )
          .slice(0, 30)
      : [];
  } catch {
    return [];
  }
}

export default function ChangaLanguageEnrollment({
  accountId,
  available,
  canWrite,
  addLanguage,
}: {
  accountId: string;
  available: readonly string[];
  canWrite: boolean;
  addLanguage: (code: string) => void;
}) {
  const router = useRouter();
  const key = 'samiati.changa.language-interests.v1:' + encodeURIComponent(accountId);
  const [choices, setChoices] = useState(() => readChoices(key));
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<AfricanLanguage | null>(null);
  const [role, setRole] = useState<Role>('contributor');
  const [start, setStart] = useState<Start>();
  const [practice, setPractice] = useState<'contribute' | 'review'>();
  const [answer, setAnswer] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [requestNotice, setRequestNotice] = useState('');
  const [variety, setVariety] = useState('');
  const requests = useQuery(
    api.changa.languageRequests.mine,
    open && process.env.NEXT_PUBLIC_SAMIATI_CHANGA_LANGUAGE_REQUESTS === '1'
      ? { expectedClerkId: accountId }
      : 'skip'
  );
  const submit = useMutation(api.changa.languageRequests.submit);
  const withdraw = useMutation(api.changa.languageRequests.withdraw);
  const code = available.find((name) => name === selected?.appCode);
  const reviewerRole = useQuery(
    api.changa.reputation.getMyChangaRole,
    start?.code && start.role !== 'contributor'
      ? { expectedClerkId: accountId, languageCode: start.code }
      : 'skip'
  );
  const reviewAllowed =
    reviewerRole === 'community_reviewer' ||
    reviewerRole === 'verified_expert' ||
    reviewerRole === 'language_moderator';

  function reset() {
    setSelected(null);
    setRole('contributor');
    setStart(undefined);
    setPractice(undefined);
    setAnswer('');
    setDone(false);
    setError('');
    setRequestNotice('');
    setVariety('');
  }

  function pick(language: AfricanLanguage) {
    setSelected(language);
    setVariety('');
    setRole(choices.find((choice) => choice.id === language.id)?.role ?? 'contributor');
    setError('');
  }

  async function add() {
    if (!selected || pending) return;
    setError('');
    setPending(true);
    try {
      const request = !code && requests?.enabled === true;
      if (request) {
        await submit({
          expectedClerkId: accountId,
          catalogId: selected.id,
          name: selected.name,
          variety: variety.trim(),
          role,
        });
      }
      if (code) addLanguage(code);
      const next = [
        { id: selected.id, role },
        ...choices.filter((choice) => choice.id !== selected.id),
      ].slice(0, 30);
      setChoices(next);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* The current session still keeps the selection. */
      }
      setStart({ language: selected, role, code, request });
    } catch {
      setError(
        'I couldn’t send the request. Nothing was added. Try again or withdraw an older request.'
      );
    } finally {
      setPending(false);
    }
  }

  function go(kind: 'contribute' | 'review') {
    if (!start) return;
    if (kind === 'contribute' && start.code && canWrite) {
      setOpen(false);
      router.push('/dashboard/changa?language=' + encodeURIComponent(start.code));
      return;
    }
    if (kind === 'review' && start.code && reviewAllowed) {
      setOpen(false);
      router.push('/dashboard/validate?language=' + encodeURIComponent(start.code));
      return;
    }
    setPractice(kind);
    setDone(false);
    setAnswer('');
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (next) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="min-h-11 justify-self-start">
          <Plus aria-hidden="true" /> Add language
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto text-left">
        <DialogHeader className="pr-10 text-left">
          <DialogTitle>
            {practice
              ? 'First practice task'
              : start
                ? 'Ready to get started?'
                : 'Add a contribution language'}
          </DialogTitle>
          <DialogDescription>
            {practice
              ? 'Practice stays here. Nothing is submitted for review or training.'
              : start
                ? start.code
                  ? start.language.name + ' is in your contribution languages.'
                  : start.language.name +
                    (start.request
                      ? ' was requested privately. Live tasks are not open yet.'
                      : ' was saved on this device. Live tasks and requests are not open yet.')
                : 'Search the African language catalog, then choose how you want to help.'}
          </DialogDescription>
        </DialogHeader>
        {practice && start ? (
          <section className="space-y-3">
            {done ? (
              <p role="status" className="rounded-xl bg-primary/10 p-3 text-sm">
                {practice === 'review'
                  ? 'On a real review, check the meaning first. “Yesterday” changes “tomorrow,” so this needs a fix.'
                  : 'Practice complete. Your answer was not sent.'}
              </p>
            ) : practice === 'review' ? (
              <>
                <p className="text-sm">
                  Source: “See you tomorrow.”
                  <br />
                  Sample meaning: “See you yesterday.”
                </p>
                <p className="font-medium">Does the sample keep the same meaning?</p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" onClick={() => setDone(true)}>
                    Same meaning
                  </Button>
                  <Button type="button" onClick={() => setDone(true)}>
                    Needs a fix
                  </Button>
                </div>
              </>
            ) : (
              <form
                className="space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (answer.trim()) {
                    setAnswer('');
                    setDone(true);
                  }
                }}
              >
                <label className="grid gap-2 text-sm font-medium">
                  {start.language.kind === 'sign'
                    ? 'How would you sign a greeting? Add a brief gloss or note.'
                    : 'How would you greet a friend in ' + start.language.name + '?'}
                  <textarea
                    maxLength={500}
                    value={answer}
                    onChange={(event) => setAnswer(event.target.value)}
                    className="min-h-24 rounded-xl border bg-background p-3 text-base"
                  />
                </label>
                <Button type="submit" disabled={!answer.trim()}>
                  Finish practice
                </Button>
              </form>
            )}
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setPractice(undefined);
                setAnswer('');
              }}
            >
              Back to next steps
            </Button>
          </section>
        ) : start ? (
          <div className="grid gap-2">
            {start.role !== 'reviewer' && (
              <Button type="button" onClick={() => go('contribute')}>
                {start.code && canWrite
                  ? 'Make my first contribution'
                  : 'Try my first practice contribution'}
              </Button>
            )}
            {start.role !== 'contributor' && (
              <Button
                type="button"
                variant={start.role === 'both' ? 'outline' : 'default'}
                onClick={() => go('review')}
              >
                {reviewAllowed ? 'Start reviewing' : 'Try my first practice review'}
              </Button>
            )}
            {start.role !== 'contributor' && !reviewAllowed && (
              <p className="text-sm text-muted-foreground">
                Choosing Reviewer does not grant access to other contributors’ work.
              </p>
            )}
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Done for now
            </Button>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void add();
            }}
          >
            <AfricanLanguagePicker
              inline
              value={selected}
              onChange={pick}
              disabled={pending}
              getDetail={(option) =>
                option.appCode && available.includes(option.appCode) ? 'Open in Changa' : 'Catalog'
              }
            />
            {!selected && available.includes('en') && (
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 px-0"
                onClick={() => pick(activeEnglish)}
              >
                Use English, already open to you
              </Button>
            )}
            {selected && (
              <fieldset className="space-y-2">
                <legend className="text-sm font-semibold">How would you like to help?</legend>
                <div className="grid gap-2">
                  {roles.map(({ value, title, hint, Icon }) => (
                    <label
                      key={value}
                      className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border p-2.5 has-[:checked]:border-primary/70 has-[:checked]:bg-primary/10"
                    >
                      <input
                        type="radio"
                        name="connected-changa-role"
                        value={value}
                        checked={role === value}
                        onChange={() => setRole(value)}
                        className="size-4 accent-primary"
                      />
                      <Icon aria-hidden="true" className="size-4 shrink-0 text-primary-ink" />
                      <span className="text-sm">
                        <strong>{title}</strong>
                        <span className="block text-xs text-muted-foreground">{hint}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {selected && !code && requests?.enabled && (
              <label className="grid gap-1.5 text-sm font-medium">
                Variety or dialect (optional)
                <input
                  maxLength={60}
                  value={variety}
                  onChange={(event) => setVariety(event.target.value)}
                  className="min-h-11 rounded-xl border bg-background px-3 text-base"
                />
              </label>
            )}
            {selected && !code && (
              <p className="text-sm text-muted-foreground">
                {requests?.enabled
                  ? 'This sends a private request, not a live language activation.'
                  : 'Live tasks aren’t open in this language. You can save it here and try a practice task.'}
              </p>
            )}
            <Button type="submit" disabled={!selected || pending} className="w-full sm:w-auto">
              {pending
                ? 'Saving…'
                : code
                  ? 'Add and continue'
                  : requests?.enabled
                    ? 'Request and continue'
                    : 'Save and continue'}
            </Button>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {!selected && !!choices.length && (
              <div className="space-y-1 border-t pt-2">
                <p className="text-sm font-medium">Recently added on this device</p>
                {choices.slice(0, 6).map((choice) => {
                  const entry = getChoice(choice.id);
                  return (
                    entry && (
                      <Button
                        key={choice.id}
                        variant="ghost"
                        type="button"
                        className="min-h-11"
                        onClick={() => pick(entry)}
                      >
                        {entry.name}
                      </Button>
                    )
                  );
                })}
              </div>
            )}
            {!!requests?.requests.length && (
              <details className="border-t pt-2">
                <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">
                  Your language requests
                </summary>
                {requests.requests.map((item) => (
                  <div key={item._id} className="flex items-center justify-between gap-2 text-sm">
                    <span>
                      {item.name}
                      {item.variety ? ' · ' + item.variety : ''}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={pending}
                      onClick={async () => {
                        setPending(true);
                        try {
                          await withdraw({ expectedClerkId: accountId, requestId: item._id });
                          setRequestNotice('Request withdrawn.');
                        } catch {
                          setRequestNotice('Could not withdraw the request.');
                        } finally {
                          setPending(false);
                        }
                      }}
                    >
                      Withdraw
                    </Button>
                  </div>
                ))}
              </details>
            )}
            {requestNotice && (
              <p role="status" className="text-sm">
                {requestNotice}
              </p>
            )}
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
