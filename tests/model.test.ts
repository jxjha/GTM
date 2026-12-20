import { describe, expect, it } from 'vitest';
import { coercePatch, extractJson } from '../src/proto/model';

describe('model reader guardrails', () => {
  it('coerces hostile/garbage model output into a safe patch', () => {
    const p = coercePatch({ metrics: ['er', 'DROP TABLE', 5, 'clicks'], days: 99999, platforms: ['instagram', 'evil'], channel: 'x', media: ['video', 'gif'], sort: 'asc', view: 'both' });
    expect(p.metrics).toEqual(['er', 'clicks']);
    expect(p.days).toBe(90);
    expect(p.plats).toEqual(['instagram']);
    expect(p.media).toEqual(['video']);
    expect(p.channel).toBeUndefined();
    expect(p.view).toBeUndefined();
    expect(p.sort).toBe('asc');
    expect(coercePatch('nonsense')).toEqual({});
  });
  it('caps metrics at four', () => expect(coercePatch({ metrics: ['er', 'ctr', 'reach', 'clicks', 'spend'] }).metrics).toHaveLength(4));
  it('extracts JSON from chatty replies', () => {
    expect(extractJson('Sure! ```json\n{"days":7}\n```')).toEqual({ days: 7 });
    expect(() => extractJson('no json')).toThrow();
  });
});
