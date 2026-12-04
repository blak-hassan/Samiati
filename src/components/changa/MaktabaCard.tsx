import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';

export function MaktabaNotice({ children }: { children: ReactNode }) {
  return <Card className="gap-2 p-4 text-sm text-muted-foreground">{children}</Card>;
}

export function MaktabaCard({
  title,
  type,
  source,
  languages,
  detail,
  action,
}: {
  title: string;
  type: string;
  source: string;
  languages: readonly string[];
  detail?: string;
  action: ReactNode;
}) {
  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-5">
      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">{type}</p>
        <h3 className="font-display text-lg leading-snug font-semibold [overflow-wrap:anywhere]">
          {title}
        </h3>
        <p className="text-sm text-muted-foreground">{source}</p>
        {languages.length > 0 && (
          <p className="text-xs text-muted-foreground">{languages.join(' · ')}</p>
        )}
      </div>
      {detail && <p className="text-sm leading-relaxed text-muted-foreground">{detail}</p>}
      <div className="mt-auto pt-1">{action}</div>
    </article>
  );
}
