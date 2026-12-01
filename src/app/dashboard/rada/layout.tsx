import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Rada...',
  description:
    'Stories and ideas from African publishers. Read the original, understand the context, and follow your curiosity with Samiati.',
};

export default function RadaLayout({ children }: { children: React.ReactNode }) {
  return children;
}
