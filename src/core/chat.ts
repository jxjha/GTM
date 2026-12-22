/**
 * Chat helpers: starter questions from the loaded data, and telling a
 * follow-up ("only LinkedIn", "and last month?") from a fresh question.
 * The question itself is still read by the existing Ask engine.
 */

const FOLLOW_UP_START = /^(and|also|plus|now|then|what about|how about|only|just|add|include|remove|drop|without|exclude|same|but)\b/;
const FRESH_START = /^(show me|show|compare|list|give me|new report|reset|start over)\b/;
const RANGE = /\b(last|past|this)\s+(\d+\s*)?(day|week|month)|\b\d+\s*(days|weeks)\b|fortnight/;
const METRIC = /engagement|impression|reach|click|spend|cost|conversion|save|like|comment|share|views|ctr/;

/**
 * A follow-up refines the current report and keeps its context.
 * A fresh question resets filters first, so old choices never leak in.
 */
export function isFollowUp(question: string): boolean {
  const q = question.toLowerCase().trim().replace(/\?+$/, '');
  if (!q) return false;
  if (FRESH_START.test(q)) return false;
  if (FOLLOW_UP_START.test(q)) return true;
  // A short refinement with no metric of its own: "last month", "organic only", "least to most"
  if (q.split(/\s+/).length <= 5 && !METRIC.test(q)) return true;
  // A full question naming a metric and a range stands on its own.
  if (METRIC.test(q) && RANGE.test(q)) return false;
  if (/^(which|what|how)\b/.test(q) && METRIC.test(q)) return false;
  return true;
}

export interface StarterInput {
  platforms: string[]; // display labels, in order
  sample: boolean;
  hasImpressions: boolean;
  hasPaid: boolean;
  hasVideo: boolean;
}

/** Starter questions that match what is actually loaded, so every chip works. */
export function starterQuestions(input: StarterInput): string[] {
  const metric = input.hasImpressions ? 'engagement rate' : 'engagements';
  const out = [
    `Show me last 2 weeks ${metric} by post from each platform`,
    `Combined ${metric} and clicks, organic only, last 7 days`,
  ];
  if (input.hasPaid) out.push('Which paid ads got the most clicks this week');
  if (input.platforms.length > 1) out.push(`Only ${input.platforms[0]}`);
  if (input.hasVideo) out.push(`Show video posts, least to most ${metric}`);
  out.push('And last month?');
  return out.slice(0, 5);
}
