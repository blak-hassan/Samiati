'use client';

import React, { useId, useState } from 'react';
import Link from 'next/link';
import { useAction } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { isDemoMode } from '@/lib/appMode';
import { FEEDBACK_PORTAL_PATH } from '@/lib/productFeedback';
import { Message } from '@/types';
import {
  ArrowUpRight,
  ChevronDown,
  HelpCircle,
  Mail,
  MessageSquarePlus,
  Send,
  Sparkles,
} from 'lucide-react';
import SettingsShell from '@/components/settings/SettingsShell';
import SettingsSection from '@/components/settings/SettingsSection';
import SettingsRow from '@/components/settings/SettingsRow';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const FAQItem = ({ question, answer }: { question: string; answer: string }) => {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();

  return (
    <div>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        aria-controls={panelId}
        className="flex min-h-11 w-full items-center justify-between gap-4 px-4 py-3.5 text-left text-sm font-semibold text-foreground transition-colors hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span>{question}</span>
        <ChevronDown
          aria-hidden
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform duration-200',
            isOpen && 'rotate-180'
          )}
        />
      </button>
      {isOpen ? (
        <p id={panelId} className="px-4 pb-4 text-sm leading-relaxed text-muted-foreground">
          {answer}
        </p>
      ) : null}
    </div>
  );
};

interface HelpAssistantProps {
  onSend: (
    userText: string,
    history: Array<{ sender: Message['sender']; text: string }>
  ) => Promise<string>;
}

const HelpContent: React.FC<HelpAssistantProps> = ({ onSend }) => {
  const [query, setQuery] = useState('');
  const [conversation, setConversation] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const handleAsk = async () => {
    if (!query.trim()) return;

    const userText = query;
    const userMsg: Message = {
      id: Date.now().toString(),
      sender: 'user',
      text: userText,
      timestamp: new Date(),
    };

    const currentHistory = [...conversation];

    setConversation((prev) => [...prev, userMsg]);
    setQuery('');
    setIsLoading(true);

    try {
      const responseText = await onSend(
        userText,
        currentHistory.map((msg) => ({
          sender: msg.sender,
          text: msg.text,
        }))
      );

      const aiMsg: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'ai',
        text: responseText,
        timestamp: new Date(),
      };
      setConversation((prev) => [...prev, aiMsg]);
    } catch (error) {
      console.error('Failed to get help response:', error);
      const errorMsg: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'system',
        text: "I'm having trouble connecting right now. Please try again later.",
        timestamp: new Date(),
      };
      setConversation((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SettingsShell title="Help & Support" activeSection="support">
      <div className="space-y-8">
        <SettingsSection
          title="Support & feedback"
          description="Report a language issue or share feature requests with the Samiati team."
        >
          <SettingsRow
            id="help.feedback"
            title="Feedback & Roadmap"
            description="Suggest a feature, report a bug, or upvote upcoming improvements"
            icon={<MessageSquarePlus className="size-5" />}
            control={
              <Button asChild variant="outline" size="sm" className="min-h-10 gap-1.5 rounded-xl">
                <Link href={FEEDBACK_PORTAL_PATH}>
                  Open portal
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
              </Button>
            }
          />
          <SettingsRow
            id="help.languageIssue"
            title="Report a language issue"
            description="Email the team with the language, wording, and expected phrasing"
            icon={<Mail className="size-5" />}
            control={
              <Button asChild variant="outline" size="sm" className="min-h-10 rounded-xl">
                <a href="mailto:hasb8882@gmail.com?subject=Samiati%20language%20issue&body=Language%3A%20%0AWhat%20happened%3A%20%0AExpected%20wording%3A%20">
                  Email support
                </a>
              </Button>
            }
          />
        </SettingsSection>

        {/* Top Input Bar */}
        <SettingsSection
          title="Ask about Samiati"
          description={
            isDemoMode
              ? 'Try a sample help question in this offline demo.'
              : 'Get help from the AI assistant.'
          }
        >
          <div className="p-3">
            <div className="relative">
              <HelpCircle className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !isLoading && handleAsk()}
                placeholder={
                  conversation.length === 0 ? 'Ask about Samiati...' : 'Type your message...'
                }
                disabled={isLoading}
                className="min-h-12 w-full rounded-xl border border-input bg-background pr-14 pl-10 text-base text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary disabled:opacity-70"
              />
              <button
                type="button"
                onClick={handleAsk}
                disabled={!query.trim() || isLoading}
                className="absolute top-1/2 right-0.5 flex size-11 -translate-y-1/2 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-colors hover:bg-primary-hover disabled:pointer-events-none disabled:opacity-0"
                aria-label="Send"
              >
                <Send className="size-4" />
              </button>
            </div>
          </div>
        </SettingsSection>

        {conversation.length === 0 && (
          <SettingsSection title="Frequently asked questions">
            <FAQItem
              question="What can I do with Samiati?"
              answer="You can ask questions, explore stories in Rada, browse cultural archives in Maktaba, and have conversations in your own language."
            />
            <FAQItem
              question="Are voice or video calls available?"
              answer="Voice and video calls are not available in this beta. You can use text chat."
            />
            <FAQItem
              question="Which languages can I use?"
              answer="Select your language from the dropdown on the chat or browse the Languages directory. Share requests on our Feedback portal to help us prioritise new languages."
            />
            <FAQItem
              question="Can Samiati understand and reply in my local language?"
              answer="Yes. Samiati is built to understand and respond in your preferred local language."
            />
            <FAQItem
              question="Do I need internet to use Samiati?"
              answer="Some features need internet, and offline support is on our roadmap."
            />
            <FAQItem
              question="Is Samiati free to use?"
              answer="Samiati is free to explore during beta. Proposed paid plans are listed on the Plans page for enquiries and are not available to buy yet."
            />
            <FAQItem
              question="Why is Samiati sometimes not accurate?"
              answer="Some languages have limited training data, so accuracy improves over time as native speakers share corrections and contributions."
            />
            <FAQItem
              question="Can I help improve my language on Samiati?"
              answer="Yes — use Changa where pilot access is enabled, or suggest improvements and report wording issues on the Feedback portal."
            />
            <FAQItem
              question="Who is Samiati for?"
              answer="Anyone who wants to experience technology naturally, in their own language."
            />
          </SettingsSection>
        )}

        {/* Chat History Section */}
        <section className="space-y-4">
          {conversation.map((msg) => (
            <div
              key={msg.id}
              className={cn(
                'flex gap-3 animate-in fade-in slide-in-from-bottom-2',
                msg.sender === 'user' ? 'justify-end' : 'justify-start'
              )}
            >
              {msg.sender !== 'user' && (
                <div className="mb-1 flex size-8 shrink-0 items-center justify-center self-end rounded-full border border-primary/20 bg-primary/10">
                  <Sparkles className="size-4 text-primary" aria-hidden />
                </div>
              )}
              <div
                className={cn(
                  'max-w-[85%] rounded-2xl p-3.5 text-sm leading-relaxed',
                  msg.sender === 'user'
                    ? 'rounded-br-none bg-primary text-primary-foreground'
                    : 'rounded-bl-none border border-border/70 bg-card text-card-foreground'
                )}
              >
                {msg.text}
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex justify-start gap-3 animate-in fade-in duration-300">
              <div className="mb-1 flex size-8 shrink-0 items-center justify-center self-end rounded-full border border-primary/20 bg-primary/10">
                <Sparkles className="size-4 text-primary" aria-hidden />
              </div>
              <div className="rounded-2xl rounded-bl-none border border-border/70 bg-card p-4">
                <div className="flex gap-1.5">
                  <span className="size-1.5 rounded-full bg-muted-foreground/60 animate-typing-dot"></span>
                  <span
                    className="size-1.5 rounded-full bg-muted-foreground/60 animate-typing-dot"
                    style={{ animationDelay: '0.2s' }}
                  ></span>
                  <span
                    className="size-1.5 rounded-full bg-muted-foreground/60 animate-typing-dot"
                    style={{ animationDelay: '0.4s' }}
                  ></span>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </SettingsShell>
  );
};

function LiveHelpScreen() {
  const sendMessageAction = useAction(api.sunflower.sendMessage);
  return (
    <HelpContent
      onSend={(userMessage, conversationHistory) =>
        sendMessageAction({ userMessage, conversationHistory })
      }
    />
  );
}

function OfflineHelpScreen() {
  return (
    <HelpContent
      onSend={async (userMessage) =>
        `Demo assistant reply for “${userMessage}”: You can browse the FAQs above, switch settings from the left rail, or share requests on the Feedback portal. Live AI help answers require a connected backend.`
      }
    />
  );
}

const SettingsHelpScreen: React.FC = () => {
  if (isDemoMode || !process.env.NEXT_PUBLIC_CONVEX_URL) {
    return <OfflineHelpScreen />;
  }
  return <LiveHelpScreen />;
};

export default SettingsHelpScreen;
