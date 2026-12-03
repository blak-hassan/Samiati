'use client';
import { useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const KEY = 'samiati:demo:interest:v1';
const listeners = new Set<() => void>();
function readJoined() {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null')?.joined === true;
  } catch {
    return false;
  }
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export default function DemoInterest() {
  const [email, setEmail] = useState('amina@example.test');
  const joined = useSyncExternalStore(subscribe, readJoined, () => false);
  const [joinedInMemory, setJoinedInMemory] = useState(false);
  const registered = joined || joinedInMemory;
  const [notice, setNotice] = useState('');
  return (
    <section className="mx-auto max-w-md space-y-5 text-center">
      <p>
        <strong className="font-editorial text-4xl">{registered ? '313' : '312'}</strong>
        <span className="ml-2 text-sm text-muted-foreground">early members on the list</span>
      </p>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          setJoinedInMemory(true);
          try {
            localStorage.setItem(KEY, JSON.stringify({ email, joined: true }));
            listeners.forEach((listener) => listener());
          } catch {
            /* local session remains usable */
          }
          setNotice(
            'Demo registration complete. Sample position 313. No real registration or email was sent.'
          );
        }}
      >
        <label className="block text-left text-sm">
          Email address
          <Input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            maxLength={254}
            autoComplete="off"
            className="mt-2"
          />
        </label>
        <Button className="min-h-11 w-full" disabled={registered} type="submit">
          {registered ? 'Registered locally' : 'Register interest'}
        </Button>
      </form>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Sample data for testing the interest journey. Nothing is submitted to Samiati.
      </p>
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
    </section>
  );
}
