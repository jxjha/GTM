import { themeOf } from './themes';

/**
 * Content identity: the same post on several platforms is one content item.
 * Deterministic rules only. No model, no network.
 */

export interface IdentityInput {
  id: string;
  platform: string;
  title: string;
  caption?: string;
  published_at: string;
  format?: string;
  duration_sec?: number | null;
}

export interface ReviewPair {
  a: string;
  b: string;
  score: number;
}

export interface IdentityDecisions {
  /** Pairs the person confirmed are the same content. */
  merge?: [string, string][];
  /** Content ids the person split out of their group. */
  split?: string[];
  /** Pairs the person said are not the same content. */
  reject?: [string, string][];
}

export interface IdentityResult {
  /** content id -> group id */
  groupOf: Map<string, string>;
  /** Borderline pairs, best first. */
  review: ReviewPair[];
}

const STOP = new Set('the a an and or of to in on for with from by at is are was were be this that it its as we our you your how what why when'.split(' '));

export function normalizeText(s: string): string {
  return String(s ?? '')
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/#[\p{L}\p{N}_]+/gu, ' ')
    .replace(/[^\p{L}\p{N}%]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokensOf(s: string): Set<string> {
  return new Set(normalizeText(s).split(' ').filter((w) => w.length > 1 && !STOP.has(w)));
}

/** 0 to 1. Exact normalised title is 1. Containment counts, because captions get trimmed per platform. */
export function textSimilarity(a: string, b: string): number {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ta = tokensOf(a);
  const tb = tokensOf(b);
  if (!ta.size || !tb.size) return 0;
  let both = 0;
  for (const t of ta) if (tb.has(t)) both++;
  const jaccard = both / (ta.size + tb.size - both);
  const containment = both / Math.min(ta.size, tb.size);
  return Math.max(jaccard, containment * 0.92);
}

const dayDiff = (a: string, b: string): number => {
  const x = Date.parse(a);
  const y = Date.parse(b);
  return Number.isFinite(x) && Number.isFinite(y) ? Math.abs(x - y) / 864e5 : 999;
};

/**
 * Confidence that two rows are the same content, 0 to 1.
 * Cross-platform only: two posts on one platform are two posts.
 */
export function matchScore(a: IdentityInput, b: IdentityInput): number {
  if (a.platform === b.platform) return 0;
  const title = textSimilarity(a.title, b.title);
  const caption = a.caption && b.caption ? textSimilarity(a.caption, b.caption) : 0;
  const text = Math.max(title, caption * 0.97);
  if (text < 0.45) return 0;
  let score = text;
  const days = dayDiff(a.published_at, b.published_at);
  if (days > 45) return text >= 0.999 ? 0.6 : 0; // a repost months later needs a human yes
  if (days > 21) score -= 0.18;
  else if (days > 10) score -= 0.08;
  else if (days <= 3) score += 0.03;
  const da = a.duration_sec ?? null;
  const db = b.duration_sec ?? null;
  if (da && db && da > 0 && db > 0) {
    const ratio = Math.min(da, db) / Math.max(da, db);
    if (ratio >= 0.85) score += 0.04;
    else if (ratio < 0.4) score -= 0.22; // a 45s cut is not the 7 minute video
  }
  return Math.max(0, Math.min(1, score));
}

export const AUTO_MERGE = 0.82;
export const REVIEW_FLOOR = 0.58;

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export function groupContent(rows: IdentityInput[], decisions: IdentityDecisions = {}): IdentityResult {
  const parent = new Map<string, string>(rows.map((r) => [r.id, r.id]));
  const find = (x: string): string => {
    let root = x;
    while (parent.get(root) !== root) root = parent.get(root)!;
    while (parent.get(x) !== root) { const next = parent.get(x)!; parent.set(x, root); x = next; }
    return root;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };
  const rejected = new Set((decisions.reject ?? []).map(([a, b]) => pairKey(a, b)));
  const review: ReviewPair[] = [];

  // Bucket by a shared rare-ish token so this stays fast on big imports.
  const buckets = new Map<string, IdentityInput[]>();
  for (const r of rows) {
    for (const t of tokensOf(`${r.title} ${r.caption ?? ''}`)) {
      const list = buckets.get(t) ?? buckets.set(t, []).get(t)!;
      if (list.length < 80) list.push(r);
    }
  }
  const seen = new Set<string>();
  for (const list of buckets.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const key = pairKey(a.id, b.id);
        if (seen.has(key) || rejected.has(key)) continue;
        seen.add(key);
        const score = matchScore(a, b);
        if (score >= AUTO_MERGE) union(a.id, b.id);
        else if (score >= REVIEW_FLOOR) review.push({ a: a.id, b: b.id, score: Math.round(score * 100) / 100 });
      }
    }
  }
  for (const [a, b] of decisions.merge ?? []) if (parent.has(a) && parent.has(b)) union(a, b);

  const split = new Set(decisions.split ?? []);
  const groupOf = new Map<string, string>();
  for (const r of rows) groupOf.set(r.id, split.has(r.id) ? `CG-solo-${r.id}` : `CG-${find(r.id)}`);

  // A review pair already inside one group is settled, drop it.
  const open = review
    .filter((p) => groupOf.get(p.a) !== groupOf.get(p.b))
    .sort((x, y) => y.score - x.score)
    .slice(0, 40);
  return { groupOf, review: open };
}

/** Auto-tags from plain patterns in the caption. Manual tags are added by the person. */
export function autoTags(input: { title: string; caption?: string; format?: string }): string[] {
  const text = `${input.title} ${input.caption ?? ''}`;
  const low = text.toLowerCase();
  const tags = new Set<string>();
  tags.add(`theme:${themeOf(input.title).toLowerCase()}`);
  const f = String(input.format ?? '').toLowerCase();
  if (/reel|short|video/.test(f)) tags.add('format:video');
  else if (/carousel|document/.test(f)) tags.add('format:carousel');
  else if (/image|photo/.test(f)) tags.add('format:image');
  else if (f) tags.add('format:text');
  if (/\?\s*$/.test(input.title.trim()) || /^(why|what|how|when|which)\b/i.test(input.title.trim())) tags.add('hook:question');
  if (/^\d+\b/.test(input.title.trim()) || /\b\d+\s+(metrics|ways|tips|things|steps|lessons)\b/i.test(low)) tags.add('hook:list');
  if (/\b(how (we|i|to)|guide|tutorial|step by step)\b/i.test(low)) tags.add('hook:how-to');
  if (/\b(story|cut|saved|grew|learned|mistake|failed)\b/i.test(low)) tags.add('hook:story');
  if (/\b(book a demo|try it|sign up|link in bio|comment|follow|download|register|join us)\b/i.test(low)) tags.add('cta:yes');
  for (const h of low.match(/#[\p{L}\p{N}_]+/gu) ?? []) tags.add(`campaign:${h.slice(1)}`);
  const utm = low.match(/utm_campaign=([\p{L}\p{N}_-]+)/u);
  if (utm) tags.add(`campaign:${utm[1]}`);
  return [...tags].sort();
}
