'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

const cardVariants = cva(
  'rounded-2xl border bg-card text-card-foreground transition-all duration-300',
  {
    variants: {
      variant: {
        default: 'border-border/70',
        featured: 'border-primary/50',
        muted: 'border-border/70 bg-muted/35',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface PricingCardProps
  extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof cardVariants> {
  title: string;
  price: string;
  priceSuffix?: string;
  description: string;
  features: string[];
  cta: string;
  popular?: boolean;
  current?: boolean;
  onSelect?: () => void;
  loading?: boolean;
}

const PricingCard = React.forwardRef<HTMLDivElement, PricingCardProps>(
  (
    {
      className,
      variant,
      title,
      price,
      priceSuffix,
      description,
      features,
      cta,
      popular,
      current,
      onSelect,
      loading,
      ...props
    },
    ref
  ) => {
    return (
      <div
        ref={ref}
        className={cn(
          cardVariants({ variant: popular ? 'featured' : variant }),
          'flex flex-col p-5 sm:p-6',
          current && 'ring-2 ring-primary',
          className
        )}
        {...props}
      >
        {popular && (
          <div className="mb-4">
            <span className="inline-flex items-center rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">
              Most Popular
            </span>
          </div>
        )}

        <div className="mb-4">
          <h3 className="font-display text-xl font-semibold">{title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>

        <div className="mb-6">
          <div className="flex items-baseline gap-1">
            <span className="font-display text-4xl font-semibold tracking-tight">{price}</span>
            {priceSuffix && <span className="text-sm text-muted-foreground">/{priceSuffix}</span>}
          </div>
        </div>

        <ul className="mb-6 flex-1 space-y-3">
          {features.map((feature) => (
            <li key={feature} className="flex items-start gap-2 text-sm">
              <svg
                className="mt-0.5 size-4 shrink-0 text-primary-ink"
                aria-hidden="true"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
              <span>{feature}</span>
            </li>
          ))}
        </ul>

        <Button
          type="button"
          variant={popular ? 'default' : 'outline'}
          onClick={onSelect}
          disabled={loading || current}
          className="min-h-11 w-full rounded-xl"
        >
          {loading ? 'Loading...' : current ? 'Current Plan' : cta}
        </Button>
      </div>
    );
  }
);
PricingCard.displayName = 'PricingCard';

export { PricingCard, cardVariants };
