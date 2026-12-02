import AccountPageHeader from './AccountPageHeader';

export default function AccountPageNotice({
  title,
  message,
  loading,
  onBack,
}: {
  title: string;
  message: string;
  loading?: boolean;
  onBack: () => void;
}) {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <AccountPageHeader title={title} onBack={onBack} />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-4xl px-4 py-6 sm:px-8">
        <p
          role={loading ? 'status' : undefined}
          className="rounded-2xl border border-border/70 bg-card p-5 text-sm leading-relaxed text-muted-foreground sm:p-6"
        >
          {message}
        </p>
      </main>
    </div>
  );
}
