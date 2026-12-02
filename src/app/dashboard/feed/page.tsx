'use client';

import { useNavigation } from '@/hooks/useNavigation';
import { WorkspaceShell } from '@/components/shared/WorkspaceShell';
import { Button } from '@/components/ui/button';
import MusheneeWaitlist from '@/components/waitlist/MusheneeWaitlist';
import { ArrowLeft } from 'lucide-react';

export default function FeedPage() {
  const { goBack } = useNavigation();

  return (
    <WorkspaceShell
      className="flex flex-col"
      contentClassName="flex w-full flex-1 flex-col space-y-0"
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={goBack}
        aria-label="Go back"
        className="self-start rounded-full"
      >
        <ArrowLeft className="size-5" aria-hidden="true" />
      </Button>

      <section className="mx-auto my-auto w-full max-w-2xl rounded-3xl border border-primary/25 bg-linear-to-br from-primary/15 via-card/70 to-card/40 px-4 pt-8 pb-10 text-center sm:px-8 sm:pt-12 sm:pb-14">
        <p className="mb-12 font-editorial text-[3.375rem] leading-none tracking-tight text-primary-ink sm:mb-16 sm:text-[3.75rem]">
          Mushenee
        </p>
        <h1 lang="sw" className="mb-6 font-display text-lg font-semibold text-balance sm:text-xl">
          Wakenya mnapiganga kelele sana kwa mtandao, mnadai kyenu?
        </h1>
        <MusheneeWaitlist />
      </section>
    </WorkspaceShell>
  );
}
