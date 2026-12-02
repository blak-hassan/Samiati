'use client';

import React, { useId, useState } from 'react';
import { useAction } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { Message } from '@/types';
import { ChevronDown, HelpCircle, Send, Sparkles } from 'lucide-react';
import SettingsShell from '@/components/settings/SettingsShell';
import SettingsSection from '@/components/settings/SettingsSection';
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

const SettingsHelpScreen: React.FC = () => {
  const sendMessageAction = useAction(api.sunflower.sendMessage);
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
      const responseText = await sendMessageAction({
        userMessage: userText,
        conversationHistory: currentHistory.map((msg) => ({
          sender: msg.sender,
          text: msg.text,
        })),
      });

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
    <SettingsShell title="Help & Support" backHref="/dashboard/settings">
      <div className="space-y-8">
        <a
          className="block p-4 text-sm font-semibold text-foreground underline"
          href="mailto:hasb8882@gmail.com?subject=Samiati%20language%20issue&body=Language%3A%20%0AWhat%20happened%3A%20%0AExpected%20wording%3A%20"
        >
          Report a language issue
        </a>
        {/* Top Input Bar */}
        <SettingsSection title="Ask about Samiati" description="Get help from the AI assistant.">
          <div className="relative">
            <HelpCircle className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !isLoading && handleAsk()}
              placeholder={
                conversation.length === 0 ? 'Ask about Samiati...' : 'Type your message...'
              }
              disabled={isLoading}
              className="min-h-12 w-full rounded-xl border border-input bg-background pr-14 pl-10 text-foreground placeholder:text-muted-foreground outline-none focus:border-primary transition-colors disabled:opacity-70 text-base"
            />
            <button
              onClick={handleAsk}
              disabled={!query.trim() || isLoading}
              className="absolute top-1/2 right-0.5 size-11 -translate-y-1/2 rounded-xl flex items-center justify-center bg-primary text-primary-foreground hover:bg-primary-hover transition-colors disabled:opacity-0 disabled:pointer-events-none"
              aria-label="Send"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </SettingsSection>

        {conversation.length === 0 && (
          <SettingsSection title="Frequently asked questions">
            <FAQItem
              question="What can I do with Samiati?"
              answer="You can ask questions, get help, and have conversations in your own language."
            />
            <FAQItem
              question="Are voice or video calls available?"
              answer="Voice and video calls are not available in this beta. You can use text chat."
            />
            <FAQItem
              question="Which languages can I use?"
              answer="Select your language from the dropdown on the chat. Help us add more."
            />
            <FAQItem
              question="Can Samiati understand and reply in my local language?"
              answer="Yes. Samiati is built to understand and respond in your preferred local language."
            />
            <FAQItem
              question="Do I need internet to use Samiati?"
              answer="Some features need internet, but offline support will be added."
            />
            <FAQItem
              question="Is Samiati free to use?"
              answer="We offer a limited number of free messages. More usage may require a plan."
            />
            <FAQItem
              question="Why is Samiati sometimes not accurate?"
              answer="Some languages have limited data, but accuracy improves over time, you can help us with that."
            />
            <FAQItem
              question="Can I help improve my language on Samiati?"
              answer="Changa contributions and review tools are not available in this beta yet."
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
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0 border border-primary/20 self-end mb-1">
                  <Sparkles className="size-4 text-primary" aria-hidden />
                </div>
              )}
              <div
                className={cn(
                  'p-3.5 rounded-2xl max-w-[85%] text-sm leading-relaxed',
                  msg.sender === 'user'
                    ? 'bg-primary text-primary-foreground rounded-br-none'
                    : 'bg-card text-card-foreground border border-border/70 rounded-bl-none'
                )}
              >
                {msg.text}
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex gap-3 justify-start animate-in fade-in duration-300">
              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0 border border-primary/20 self-end mb-1">
                <Sparkles className="size-4 text-primary" aria-hidden />
              </div>
              <div className="rounded-2xl rounded-bl-none border border-border/70 bg-card p-4">
                <div className="flex gap-1.5">
                  <span className="w-1.5 h-1.5 bg-muted-foreground/60 rounded-full animate-typing-dot"></span>
                  <span
                    className="w-1.5 h-1.5 bg-muted-foreground/60 rounded-full animate-typing-dot"
                    style={{ animationDelay: '0.2s' }}
                  ></span>
                  <span
                    className="w-1.5 h-1.5 bg-muted-foreground/60 rounded-full animate-typing-dot"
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

export default SettingsHelpScreen;
