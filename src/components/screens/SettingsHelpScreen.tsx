'use client';

import React, { useState } from 'react';
import { useAction } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { Message } from '@/types';
import { HelpCircle, Send } from 'lucide-react';
import SettingsShell from '@/components/settings/SettingsShell';
import SettingsSection from '@/components/settings/SettingsSection';

interface Props {
  goBack: () => void;
}

const FAQItem = ({ question, answer }: { question: string; answer: string }) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <SettingsSection title={question} description={answer}>
      {answer}
    </SettingsSection>
  );
};

const SettingsHelpScreen: React.FC<Props> = ({ goBack }) => {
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
              className="w-full h-12 pl-10 pr-10 rounded-xl bg-background border border-border text-foreground placeholder:text-muted-foreground outline-none focus:border-primary transition-colors disabled:opacity-70 text-base"
            />
            <button
              onClick={handleAsk}
              disabled={!query.trim() || isLoading}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-xl flex items-center justify-center bg-primary text-white hover:bg-primary-hover transition-colors disabled:opacity-0 disabled:pointer-events-none"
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
              className={`flex gap-3 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'} animate-in fade-in slide-in-from-bottom-2`}
            >
              {msg.sender !== 'user' && (
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0 border border-primary/20 self-end mb-1">
                  <span className="material-symbols-outlined text-primary text-sm">
                    auto_awesome
                  </span>
                </div>
              )}
              <div
                className={`p-3.5 rounded-2xl max-w-[85%] text-sm leading-relaxed shadow-sm ${
                  msg.sender === 'user'
                    ? 'bg-primary text-white rounded-br-none'
                    : 'bg-white dark:bg-surface-dark border border-stone-200 dark:border-white/10 rounded-bl-none text-stone-800 dark:text-stone-200'
                }`}
              >
                {msg.text}
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex gap-3 justify-start animate-in fade-in duration-300">
              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0 border border-primary/20 self-end mb-1">
                <span className="material-symbols-outlined text-primary text-sm">auto_awesome</span>
              </div>
              <div className="bg-white dark:bg-surface-dark border border-stone-200 dark:border-white/10 p-4 rounded-2xl rounded-bl-none shadow-sm">
                <div className="flex gap-1.5">
                  <span className="w-1.5 h-1.5 bg-stone-400 dark:bg-stone-500 rounded-full animate-typing-dot"></span>
                  <span
                    className="w-1.5 h-1.5 bg-stone-400 dark:bg-stone-500 rounded-full animate-typing-dot"
                    style={{ animationDelay: '0.2s' }}
                  ></span>
                  <span
                    className="w-1.5 h-1.5 bg-stone-400 dark:bg-stone-500 rounded-full animate-typing-dot"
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
