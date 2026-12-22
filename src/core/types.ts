export const PLATFORMS = ['instagram', 'linkedin', 'youtube', 'meta_ads', 'webflow', 'facebook', 'tiktok', 'x', 'website', 'reddit', 'pinterest', 'threads'] as const;
export type Platform = (typeof PLATFORMS)[number];

export const PLATFORM_LABEL: Record<Platform, string> = {
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  meta_ads: 'Meta Ads',
  webflow: 'Webflow',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  x: 'X',
  website: 'Website',
  reddit: 'Reddit',
  pinterest: 'Pinterest',
  threads: 'Threads',
};

/** The additive numbers every source maps into. */
export const METRIC_FIELDS = ['impressions', 'reach', 'engagements', 'likes', 'comments', 'shares', 'saves', 'clicks', 'video_views', 'spend', 'conversions'] as const;
export type MetricField = (typeof METRIC_FIELDS)[number];

export type Channel = 'all' | 'organic' | 'paid';
export type ViewMode = 'per' | 'combined';

/** One clean row per post (unified schema). */
export interface ContentRow {
  content_id: string;
  content_group_id: string;
  platform: Platform;
  channel_type: 'organic' | 'paid';
  format: string;
  title: string;
  permalink: string;
  thumbnail_url: string;
  published_at: string;
  /** Hour of day the post went out (0-23), when the export says. Used for best time to post. */
  published_hour?: number | null;
  /** Video length in seconds, when the export says. Used to tell a short cut from the full video. */
  duration_sec?: number | null;
  /** Full caption text, when the export has it (hashtags and keywords). */
  caption?: string;
  /** Which metrics the source file actually reports. Missing ones show as n/a, never 0. Absent means all. */
  avail?: string[];
  /** True when the source holds lifetime totals per post (counted on the publish day), not daily numbers. */
  lifetime?: boolean;
  /** The account or page that posted it (scraped datasets often hold many accounts). */
  account?: string;
}

/** One clean row per post per day (unified schema). */
export interface MetricRow {
  content_id: string;
  date: string;
  platform: Platform;
  channel_type: 'organic' | 'paid';
  impressions: number;
  reach: number;
  engagements: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  clicks: number;
  video_views: number;
  spend: number;
  conversions: number;
  currency: string;
  /** Metrics this row's source actually reports; missing means all of them (older sources). */
  avail?: string[];
}

export interface CompetitorPost {
  competitor: string;
  platform: string;
  post_id: string;
  theme: string;
  format: string;
  published_at: string;
  caption: string;
  impressions_est: number;
  engagements_est: number;
  engagement_rate_est: number;
  data_basis: string;
}

export const LEAD_STAGES = ['New', 'Contacted', 'Qualified', 'Won', 'Lost'] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

export interface Lead {
  lead_id: string;
  created_at: string;
  source_content_id: string;
  source_title: string;
  platform: string;
  channel_type: string;
  utm_campaign: string;
  company_domain: string;
  stage: LeadStage;
  est_value_eur: number;
}

export interface UnifiedDataset {
  content: ContentRow[];
  metrics: MetricRow[];
  competitors?: CompetitorPost[];
  leads?: Lead[];
  /** Follower counts per account per day, from account-level exports or profile snapshots. */
  accounts?: AccountRow[];
}

export interface AccountRow {
  platform: Platform;
  account: string;
  date: string;
  /** Total followers on that day, when the file says. */
  followers: number | null;
  /** Followers gained that day, when the file says. */
  gained: number | null;
}

export const CONTENT_COLUMNS: (keyof ContentRow)[] = [
  'content_id', 'content_group_id', 'platform', 'channel_type', 'format', 'title', 'permalink', 'thumbnail_url', 'published_at',
];
export const METRIC_COLUMNS: (keyof MetricRow)[] = [
  'content_id', 'date', 'platform', 'channel_type', 'impressions', 'reach', 'engagements', 'likes', 'comments', 'shares', 'saves',
  'clicks', 'video_views', 'spend', 'conversions', 'currency',
];

export type Dimension = 'platform' | 'format' | 'channel' | 'content' | 'date';
