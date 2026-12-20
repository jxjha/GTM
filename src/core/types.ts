export const PLATFORMS = ['instagram', 'linkedin', 'youtube', 'meta_ads', 'webflow'] as const;
export type Platform = (typeof PLATFORMS)[number];

export const PLATFORM_LABEL: Record<Platform, string> = {
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  meta_ads: 'Meta Ads',
  webflow: 'Webflow',
};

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
}

export interface UnifiedDataset {
  content: ContentRow[];
  metrics: MetricRow[];
}

export const CONTENT_COLUMNS: (keyof ContentRow)[] = [
  'content_id', 'content_group_id', 'platform', 'channel_type', 'format', 'title', 'permalink', 'thumbnail_url', 'published_at',
];
export const METRIC_COLUMNS: (keyof MetricRow)[] = [
  'content_id', 'date', 'platform', 'channel_type', 'impressions', 'reach', 'engagements', 'likes', 'comments', 'shares', 'saves',
  'clicks', 'video_views', 'spend', 'conversions', 'currency',
];

export type Dimension = 'platform' | 'format' | 'channel' | 'content' | 'date';
