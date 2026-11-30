import { describe, expect, it } from 'vitest';
import {
  storyImage,
  storyLocation,
  storyMatches,
  storyQuestion,
  type DiscoverStory,
} from '../src/components/discover/discoverContent';

const story: DiscoverStory = {
  _id: 'story-1',
  topicTitle: 'Nairobi’s new community libraries',
  summary: 'Local readers are creating new spaces for learning.',
  whyTrending: '',
  suggestedQuery: 'community libraries in Nairobi',
  category: 'culture',
  country: 'KE',
  sourceCount: 1,
  sourceDomains: ['nation.africa'],
  newestPublishedAt: Date.now(),
  trendScore: 80,
  sources: [
    {
      domain: 'nation.africa',
      name: 'Nation Africa',
      url: 'https://nation.africa/kenya/story',
      title: 'Community libraries',
    },
  ],
};

describe('Discover story exploration', () => {
  it('searches real headlines, summaries, locations, and publisher names', () => {
    expect(storyMatches(story, 'Nairobi learning')).toBe(true);
    expect(storyMatches(story, 'nation africa')).toBe(true);
    expect(storyMatches(story, 'technology')).toBe(false);
    expect(storyMatches(story, '   ')).toBe(true);
  });

  it('creates a contextual question rather than a generic AI action', () => {
    expect(storyQuestion(story)).toContain('community libraries in Nairobi');
    expect(storyQuestion(story)).toContain('why it matters');
    expect(storyQuestion(story)).toContain(story.summary);
    expect(storyQuestion(story)).toContain('https://nation.africa/kenya/story');
    expect(
      storyQuestion({ ...story, summary: 'x'.repeat(10000), topicTitle: 'x'.repeat(10000) }).length
    ).toBeLessThanOrEqual(5000);
  });

  it('only renders secure publisher images and readable locations', () => {
    expect(storyImage('https://nation.africa/image.jpg')).toBe('https://nation.africa/image.jpg');
    expect(storyImage('javascript:alert(1)')).toBeNull();
    expect(storyImage('not-a-url')).toBeNull();
    expect(storyLocation('KE')).toBe('Kenya');
  });
});
