'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { useUser } from '@/app/MockProviders';
import { useSettings } from '@/hooks/useSettings';
import { WorkspaceShell, WorkspaceHeading } from '@/components/shared/WorkspaceShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function DemoOnboarding() {
  const router = useRouter();
  const { demoProfile, setDemoProfile } = useUser();
  const { settings, updateSetting } = useSettings();
  const [name, setName] = useState(demoProfile.name);
  const [language, setLanguage] = useState(settings.preferredLanguage);
  const [interests, setInterests] = useState(['Culture', 'Everyday learning']);
  return (
    <WorkspaceShell contentClassName="max-w-xl space-y-6">
      <WorkspaceHeading
        title="Make Samiati yours"
        description="Choose your display name, home language, and interests. Your preferences stay in this browser."
      />
      <form
        className="space-y-5 rounded-2xl border border-border bg-card p-5"
        onSubmit={(event) => {
          event.preventDefault();
          setDemoProfile({ name });
          updateSetting('preferredLanguage', language);
          try {
            localStorage.setItem('samiati:demo:onboarding:v1', JSON.stringify({ interests }));
          } catch {
            /* demo still works in memory */
          }
          router.push('/dashboard');
        }}
      >
        <label className="block space-y-2 text-sm">
          Display name
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={80}
          />
        </label>
        <label className="block space-y-2 text-sm">
          Chat language
          <div className="relative">
            <select
              className="min-h-11 w-full appearance-none rounded-xl border border-border bg-background pr-10 pl-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
            >
              <option value="sw">Kiswahili</option>
              <option value="en">English</option>
              <option value="ki">Kikuyu</option>
              <option value="luo">Dholuo</option>
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
          </div>
        </label>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">What brings you here?</legend>
          <div className="flex flex-wrap gap-2">
            {['Culture', 'Everyday learning', 'Stories', 'Community', 'Language practice'].map(
              (interest) => (
                <Button
                  key={interest}
                  type="button"
                  variant={interests.includes(interest) ? 'default' : 'outline'}
                  aria-pressed={interests.includes(interest)}
                  onClick={() =>
                    setInterests((values) =>
                      values.includes(interest)
                        ? values.filter((value) => value !== interest)
                        : [...values, interest]
                    )
                  }
                >
                  {interest}
                </Button>
              )
            )}
          </div>
        </fieldset>
        <Button type="submit" className="min-h-11 w-full">
          Start exploring
        </Button>
      </form>
    </WorkspaceShell>
  );
}
