/** Shared theme vocabulary so own content and competitor posts can be compared. Rules, not a model: deterministic and offline. */
export const THEMES = ['How-to / education', 'Behind the scenes', 'Customer story', 'Product launch', 'Thought leadership', 'Webinar promo', 'Other'] as const;
export type Theme = (typeof THEMES)[number];

const RULES: [RegExp, Theme][] = [
  [/\b(how[- ]?to|guide|tutorial|tips?|explained|metrics that matter)\b/i, 'How-to / education'],
  [/\b(behind the scenes|bts|build week|team|day in)\b/i, 'Behind the scenes'],
  [/\b(customer|case study|story|testimonial|results?)\b/i, 'Customer story'],
  [/\b(launch|release|introducing|new feature|teaser)\b/i, 'Product launch'],
  [/\b(webinar|event|workshop|live|retarget\w*|book a demo)\b/i, 'Webinar promo'],
  [/\b(why|blog|opinion|future|wrong|myth|trends?|fatigue|meme)\b/i, 'Thought leadership'],
];

export function themeOf(title: string): Theme {
  for (const [re, t] of RULES) if (re.test(title)) return t;
  return 'Other';
}
