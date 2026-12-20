import { describe, expect, it } from 'vitest';
import { DEFAULT_FILTERS } from '../src/core/filters';
import { parseQuestionRules } from '../src/core/nlp';
import { templatedTakeaways, type AnswerData } from '../src/core/takeaways';
import { openVault, sealVault, WrongPassphraseError } from '../src/core/vault';
import { buildAggregatePayload, coerceParsed, extractJson } from '../src/llm/assist';

describe('vault', () => {
  it('round-trips secrets and never stores them in plaintext', async () => {
    const blob = await sealVault({ anthropic: 'sk-ant-SECRET', openai: 'sk-OTHER' }, 'correct horse battery', 1000);
    expect(JSON.stringify(blob)).not.toContain('SECRET');
    expect(await openVault(blob, 'correct horse battery')).toEqual({ anthropic: 'sk-ant-SECRET', openai: 'sk-OTHER' });
  });
  it('rejects wrong passphrase and tampering', async () => {
    const blob = await sealVault({ a: 'b' }, 'passphrase-1', 1000);
    await expect(openVault(blob, 'passphrase-2')).rejects.toBeInstanceOf(WrongPassphraseError);
    const bad = { ...blob, ct: blob.ct.slice(0, -4) + 'AAAA' };
    await expect(openVault(bad, 'passphrase-1')).rejects.toBeInstanceOf(WrongPassphraseError);
  });
  it('uses a fresh salt/iv each time and enforces a minimum length', async () => {
    const a = await sealVault({ k: 'v' }, 'longenough1', 1000);
    const b = await sealVault({ k: 'v' }, 'longenough1', 1000);
    expect(a.salt).not.toBe(b.salt);
    expect(a.iv).not.toBe(b.iv);
    await expect(sealVault({}, 'short', 1000)).rejects.toThrow();
  });
});

describe('rule-based question parser (no-API mode)', () => {
  it('parses metric, window, platform and channel', () => {
    const p = parseQuestionRules('Show me CTR for paid on Meta Ads over the last 7 days');
    expect(p.filters.metrics).toEqual(['ctr']);
    expect(p.filters.days).toBe(7);
    expect(p.filters.platforms).toEqual(['meta_ads']);
    expect(p.filters.channel).toBe('paid');
  });
  it('prefers the longest metric alias and handles multiple metrics', () => {
    expect(parseQuestionRules('cost per click and engagement rate').filters.metrics).toEqual(['cpc', 'er']);
  });
  it('detects intent shapes', () => {
    expect(parseQuestionRules('engagement trend over time').shape.kind).toBe('timeseries');
    expect(parseQuestionRules('which format has the best engagement rate').shape).toEqual({ kind: 'breakdown', by: 'format' });
    expect(parseQuestionRules('top 5 posts by clicks').shape).toEqual({ kind: 'top', limit: 5 });
    expect(parseQuestionRules('compare platforms on impressions').shape).toEqual({ kind: 'breakdown', by: 'platform' });
  });
  it('handles weeks/months, worst, and combined', () => {
    const p = parseQuestionRules('worst performing reels last 2 weeks combined');
    expect(p.filters.days).toBe(14);
    expect(p.filters.sort).toBe('asc');
    expect(p.filters.view).toBe('combined');
    expect(p.filters.formats).toContain('REEL');
  });
  it('falls back to defaults and surfaces what it understood', () => {
    const p = parseQuestionRules('hello there my friend');
    expect(p.filters.days).toBe(DEFAULT_FILTERS.days);
    expect(p.unknown.length).toBe(1);
  });
});

const data = (o: Partial<AnswerData> = {}): AnswerData => ({
  filters: { ...DEFAULT_FILTERS, days: 14 }, metrics: ['er'], asOf: '2026-12-19', currency: 'EUR',
  summary: [{ period: 'current', er: 0.06 }, { period: 'previous', er: 0.05 }],
  breakdown: [{ platform: 'instagram', er: 0.09 }, { platform: 'youtube', er: 0.03 }], breakdownBy: 'platform',
  top: [{ title: 'Secret launch teaser', platform: 'instagram', format: 'REEL', er: 0.11, content_id: 'instagram:123', permalink: 'https://x/1' }],
  notes: [], ...o,
});

describe('templated takeaways', () => {
  it('reports change vs previous period and the leader/laggard', () => {
    const t = templatedTakeaways(data()).join('\n');
    expect(t).toContain('+20.0%');
    expect(t).toContain('instagram leads');
    expect(t).toContain('3.0× gap');
  });
  it('treats lower-is-better metrics correctly', () => {
    const t = templatedTakeaways(data({ metrics: ['cpc'], summary: [{ period: 'current', cpc: 1 }, { period: 'previous', cpc: 2 }], breakdown: [], top: [] })).join(' ');
    expect(t).toMatch(/−50.0%.*better/);
  });
  it('says so when nothing matched', () => {
    expect(templatedTakeaways(data({ summary: [], breakdown: [], top: [] }))[0]).toMatch(/No data matched/);
  });
});

describe('LLM guardrails', () => {
  it('payload sent to a model contains aggregates only (no ids, urls, titles)', () => {
    const s = JSON.stringify(buildAggregatePayload(data()));
    expect(s).not.toContain('Secret launch teaser');
    expect(s).not.toContain('instagram:123');
    expect(s).not.toContain('https://');
    expect(s).toContain('0.09');
  });
  it('coerces hostile/garbage model output into a safe filter set', () => {
    const p = coerceParsed({ metrics: ['er', 'DROP TABLE', 5], days: 99999, platforms: ['instagram', 'evil'], channel: 'x', formats: ['REEL', 3], shape: 'top' });
    expect(p.filters.metrics).toEqual(['er']);
    expect(p.filters.days).toBe(DEFAULT_FILTERS.days);
    expect(p.filters.platforms).toEqual(['instagram']);
    expect(p.filters.formats).toEqual(['REEL']);
    expect(p.shape.kind).toBe('top');
    expect(coerceParsed('nonsense').filters.metrics.length).toBeGreaterThan(0);
  });
  it('extracts JSON from chatty replies', () => {
    expect(extractJson('Sure! ```json\n{"days":7}\n```')).toEqual({ days: 7 });
    expect(() => extractJson('no json')).toThrow();
  });
});
