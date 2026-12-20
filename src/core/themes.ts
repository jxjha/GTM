/** Shared theme vocabulary so own content and competitor posts can be compared. Rules, not a model: deterministic and offline. */
export const THEMES = ['Product launch', 'Customer story', 'How-to / education', 'Webinar promo', 'Behind the scenes', 'Thought leadership', 'Humor', 'Hiring', 'Product demo', 'Retargeting offer', 'Other'] as const;
export type Theme = (typeof THEMES)[number];

const RULES: [RegExp, Theme][] = [
  [/\b(hiring|we are hiring|join (us|the team)|careers?|open roles?)\b/i, 'Hiring'],
  [/\b(meme|funny|lol|humou?r|joke)\b/i, 'Humor'],
  [/\b(retarget\w*|book a demo|limited offer|discount)\b/i, 'Retargeting offer'],
  [/\b(demo|walkthrough|product tour|screencast)\b/i, 'Product demo'],
  [/\b(how[- ]?to|guide|tutorial|tips?|explained|metrics that matter)\b/i, 'How-to / education'],
  [/\b(behind the scenes|bts|build week|day in)\b/i, 'Behind the scenes'],
  [/\b(customer|case study|story|testimonial)\b/i, 'Customer story'],
  [/\b(launch|release|introducing|new feature|teaser)\b/i, 'Product launch'],
  [/\b(webinar|event|workshop|live)\b/i, 'Webinar promo'],
  [/\b(why|blog|opinion|future|wrong|myth|trends?)\b/i, 'Thought leadership'],
];

export function themeOf(title: string): Theme {
  for (const [re, t] of RULES) if (re.test(title)) return t;
  return 'Other';
}
