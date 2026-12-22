import { describe, expect, it } from 'vitest';
import { groupContent, type IdentityDecisions } from '../src/core/identity';
import { History } from '../src/core/undo';
import { isFollowUp, starterQuestions } from '../src/core/chat';

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

describe('undo history', () => {
  it('undoes a merge, a split and a tag, step by step, then redoes', () => {
    const rows = [
      { id: 'ig:1', platform: 'instagram', title: 'How we cut reporting time', published_at: '2026-11-01' },
      { id: 'yt:1', platform: 'youtube', title: 'Reporting time, cut from a day to an hour', published_at: '2026-12-20' },
    ];
    const h = new History<IdentityDecisions & { tags: Record<string, string[]> }>();
    let state: IdentityDecisions & { tags: Record<string, string[]> } = { merge: [], split: [], reject: [], tags: {} };
    const groups = () => new Set(groupContent(rows, state).groupOf.values()).size;

    expect(groups()).toBe(2);
    h.push('merge two posts', clone(state));
    state = { ...state, merge: [['ig:1', 'yt:1']] };
    expect(groups()).toBe(1);

    h.push('split a source out', clone(state));
    state = { ...state, split: ['yt:1'] };
    expect(groups()).toBe(2);

    h.push('add tag launch-week', clone(state));
    state = { ...state, tags: { 'ig:1': ['launch-week'] } };
    expect(state.tags['ig:1']).toEqual(['launch-week']);

    // Undo tag, then split, then merge: each restores the exact prior state.
    let step = h.undo(clone(state))!;
    expect(step.label).toBe('add tag launch-week');
    state = step.state;
    expect(state.tags).toEqual({});
    expect(groups()).toBe(2);

    step = h.undo(clone(state))!;
    expect(step.label).toBe('split a source out');
    state = step.state;
    expect(groups()).toBe(1);

    step = h.undo(clone(state))!;
    expect(step.label).toBe('merge two posts');
    state = step.state;
    expect(groups()).toBe(2);
    expect(h.canUndo).toBe(false);
    expect(h.undo(clone(state))).toBeNull();

    // Redo walks back through the same states.
    step = h.redo(clone(state))!;
    state = step.state;
    expect(groups()).toBe(1);
    expect(h.canRedo).toBe(true);
  });

  it('a new action clears redo, and bursts of one label coalesce', () => {
    const h = new History<number>();
    h.push('filter change', 1, 1000);
    h.push('filter change', 2, 1600); // same burst, one step
    h.push('filter change', 3, 4000); // later, a new step
    expect(h.undo(4)?.state).toBe(3);
    expect(h.undo(3)?.state).toBe(1);
    expect(h.canRedo).toBe(true);
    h.push('add tag', 1, 5000);
    expect(h.canRedo).toBe(false);
  });

  it('survives a serialise round trip and rejects junk', () => {
    const h = new History<{ n: number }>();
    h.push('merge two posts', { n: 1 });
    const back = History.fromJSON<{ n: number }>(JSON.parse(JSON.stringify(h.toJSON())));
    expect(back.canUndo).toBe(true);
    expect(back.undoLabel).toBe('merge two posts');
    expect(back.undo({ n: 2 })?.state).toEqual({ n: 1 });
    expect(History.fromJSON('junk').canUndo).toBe(false);
    expect(History.fromJSON({ undo: [{ label: 3 }, null] }).canUndo).toBe(false);
  });
});

describe('chat follow-ups', () => {
  it('keeps context for refinements', () => {
    for (const q of ['only LinkedIn', 'and last month?', 'what about clicks?', 'organic only', 'least to most', 'add reach', 'now show video only']) {
      expect(isFollowUp(q), q).toBe(true);
    }
  });

  it('resets for a fresh, self-contained question', () => {
    for (const q of [
      'Show me last 2 weeks engagement rate by post from each platform',
      'Which paid ads got the most clicks this week',
      'Compare engagement rate last 30 days',
      'reset',
    ]) {
      expect(isFollowUp(q), q).toBe(false);
    }
  });

  it('starter questions match the loaded data', () => {
    const full = starterQuestions({ platforms: ['Instagram', 'LinkedIn'], sample: true, hasImpressions: true, hasPaid: true, hasVideo: true });
    expect(full[0]).toContain('engagement rate');
    expect(full.some((q) => q.includes('paid ads'))).toBe(true);
    expect(full.some((q) => q === 'Only Instagram')).toBe(true);
    const bare = starterQuestions({ platforms: ['X'], sample: false, hasImpressions: false, hasPaid: false, hasVideo: false });
    expect(bare[0]).toContain('engagements by post');
    expect(bare.some((q) => q.includes('paid'))).toBe(false);
    expect(bare.length).toBeLessThanOrEqual(5);
  });
});
