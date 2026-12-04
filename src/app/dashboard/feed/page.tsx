import { WorkspaceShell } from '@/components/shared/WorkspaceShell';

export default function FeedPage() {
  return (
    <WorkspaceShell
      className="flex flex-col"
      contentClassName="flex w-full flex-1 items-center justify-center"
    >
      <h1
        lang="sw"
        className="max-w-2xl text-center font-display text-lg font-semibold text-balance sm:text-xl"
      >
        Wakenya mnaoenda kupiga makelele Kwa mtandao, mnadai yenu
      </h1>
    </WorkspaceShell>
  );
}
