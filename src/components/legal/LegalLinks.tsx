import Link from 'next/link';

export default function LegalLinks() {
  return (
    <nav
      aria-label="Legal information"
      className="flex flex-wrap items-center justify-center gap-x-4 text-xs text-muted-foreground"
    >
      <Link
        href="/privacy-policy"
        className="inline-flex min-h-11 items-center rounded-md underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        Privacy Policy
      </Link>
      <Link
        href="/terms-of-service"
        className="inline-flex min-h-11 items-center rounded-md underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        Terms of Service
      </Link>
    </nav>
  );
}
