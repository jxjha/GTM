import { describe, expect, it } from 'vitest';
import { autoTags, groupContent, matchScore, textSimilarity, type IdentityInput } from '../src/core/identity';

const row = (p: Partial<IdentityInput> & { id: string }): IdentityInput => ({
  platform: 'instagram', title: 'How we cut reporting time from a day to an hour',
  published_at: '2026-11-01', format: 'REEL', duration_sec: 45, ...p,
});

describe('content identity', () => {
  it('merges the same post across platforms', () => {
    const { groupOf, review } = groupContent([
      row({ id: 'ig:1' }),
      row({ id: 'yt:1', platform: 'youtube', published_at: '2026-11-02', format: 'video', duration_sec: 48 }),
      row({ id: 'li:1', platform: 'linkedin', published_at: '2026-11-03', format: 'VIDEO', duration_sec: null }),
      row({ id: 'tt:1', platform: 'tiktok', title: 'How we cut reporting time from a day to an hour #gtm #b2b', published_at: '2026-11-01' }),
    ]);
    const groups = new Set(groupOf.values());
    expect(groups.size).toBe(1);
    expect(review).toHaveLength(0);
  });

  it('does not merge different posts, or two posts on one platform', () => {
    const { groupOf } = groupContent([
      row({ id: 'ig:1' }),
      row({ id: 'ig:2', published_at: '2026-11-02' }),
      row({ id: 'yt:9', platform: 'youtube', title: 'Hiring: two open roles in Berlin', published_at: '2026-11-01' }),
    ]);
    expect(new Set(groupOf.values()).size).toBe(3);
  });

  it('puts a trimmed caption in the review queue, not an auto-merge', () => {
    const a = row({ id: 'ig:1', title: '5 metrics that actually predict pipeline for B2B teams' });
    const b = row({ id: 'x:1', platform: 'x', title: '5 metrics that predict pipeline', published_at: '2026-11-25', duration_sec: null });
    const score = matchScore(a, b);
    expect(score).toBeGreaterThanOrEqual(0.58);
    expect(score).toBeLessThan(0.82);
    const { groupOf, review } = groupContent([a, b]);
    expect(groupOf.get('ig:1')).not.toBe(groupOf.get('x:1'));
    expect(review).toHaveLength(1);
  });

  it('a short cut is not the full video', () => {
    const short = row({ id: 'ig:1', duration_sec: 40 });
    const full = row({ id: 'yt:1', platform: 'youtube', duration_sec: 640 });
    expect(matchScore(short, full)).toBeLessThan(0.82);
  });

  it('manual merge, split and reject are honoured and reversible', () => {
    const rows = [
      row({ id: 'ig:1' }),
      row({ id: 'yt:1', platform: 'youtube', title: 'Reporting time, cut from a day to an hour', published_at: '2026-11-02' }),
    ];
    const merged = groupContent(rows, { merge: [['ig:1', 'yt:1']] });
    expect(merged.groupOf.get('ig:1')).toBe(merged.groupOf.get('yt:1'));
    const split = groupContent(rows, { merge: [['ig:1', 'yt:1']], split: ['yt:1'] });
    expect(split.groupOf.get('ig:1')).not.toBe(split.groupOf.get('yt:1'));
    const exact = [row({ id: 'ig:1' }), row({ id: 'yt:1', platform: 'youtube' })];
    const rejected = groupContent(exact, { reject: [['ig:1', 'yt:1']] });
    // reject stops the auto-merge suggestion; exact-title rows still need the split decision to separate
    expect(rejected.review).toHaveLength(0);
  });

  it('similarity ignores hashtags and punctuation', () => {
    expect(textSimilarity('Customer story: Helios GmbH cut CAC by 30 percent #gtm', 'Customer story Helios GmbH cut CAC by 30 percent')).toBeGreaterThan(0.9);
    expect(textSimilarity('Hiring in Berlin', 'Product launch notes')).toBeLessThan(0.45);
  });
});

describe('auto tags', () => {
  it('tags theme, format, hook, cta and campaign from the caption', () => {
    const tags = autoTags({
      title: 'How we cut reporting time from a day to an hour',
      caption: 'How we cut reporting time. Book a demo, link in bio. #gtm #launchweek',
      format: 'REEL',
    });
    expect(tags).toContain('format:video');
    expect(tags).toContain('hook:how-to');
    expect(tags).toContain('cta:yes');
    expect(tags).toContain('campaign:gtm');
    expect(tags).toContain('campaign:launchweek');
    expect(tags.some((t) => t.startsWith('theme:'))).toBe(true);
  });

  it('tags list and question hooks', () => {
    expect(autoTags({ title: '5 metrics that actually predict pipeline' })).toContain('hook:list');
    expect(autoTags({ title: 'Why do dashboards lie?' })).toContain('hook:question');
  });
});
