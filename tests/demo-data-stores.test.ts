// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getDemoConversations,
  saveDemoConversation,
  renameDemoConversation,
  pinDemoConversation,
  deleteDemoConversation,
  resetDemoChat,
  DEMO_CHAT_KEY,
} from '../src/demo/chat/store';
import {
  DEMO_STORIES,
  readDemoReadingList,
  resetDemoDiscover,
  toggleDemoStory,
  DEMO_READING_KEY,
} from '../src/demo/discover/store';
import { DISCOVER_TOPICS } from '../src/components/discover/discoverContent';

beforeEach(() => {
  localStorage.clear();
  resetDemoChat();
  resetDemoDiscover();
});
describe('durable demo fixtures', () => {
  it('supports chat create, open, rename, pin and delete while retaining transcript dates', async () => {
    const messages = getDemoConversations()[0].messages;
    saveDemoConversation('test-conversation', messages, 'sw');
    renameDemoConversation('test-conversation', 'Renamed locally');
    pinDemoConversation('test-conversation', true);
    vi.resetModules();
    const reloaded = await import('../src/demo/chat/store');
    expect(reloaded.getDemoConversations()[0]).toMatchObject({
      id: 'test-conversation',
      title: 'Renamed locally',
      isPinned: true,
      languageCode: 'sw',
    });
    expect(reloaded.getDemoConversations()[0].messages[0].timestamp).toBeInstanceOf(Date);
    deleteDemoConversation('test-conversation');
    expect(JSON.parse(localStorage.getItem(DEMO_CHAT_KEY)!)).not.toContainEqual(
      expect.objectContaining({ id: 'test-conversation' })
    );
  });
  it('contains stories for every topic and persists save/unsave', async () => {
    for (const topic of DISCOVER_TOPICS.filter(
      (topic) => !['for_you', 'saved'].includes(topic.id)
    )) {
      expect(
        DEMO_STORIES.some((story) => story.category === topic.id),
        topic.label
      ).toBe(true);
    }
    const id = DEMO_STORIES[0]._id;
    const before = readDemoReadingList().includes(id);
    toggleDemoStory(id);
    expect(readDemoReadingList().includes(id)).toBe(!before);
    expect(JSON.parse(localStorage.getItem(DEMO_READING_KEY)!)).toEqual(readDemoReadingList());
    vi.resetModules();
    const reloaded = await import('../src/demo/discover/store');
    expect(reloaded.readDemoReadingList().includes(id)).toBe(!before);
    toggleDemoStory(id);
    expect(readDemoReadingList().includes(id)).toBe(before);
  });
});
