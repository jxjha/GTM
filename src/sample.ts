/** Per-source sample datasets. One fictional company, Northwind Analytics, in each platform's real export layout. */
export const SAMPLE_SOURCES = [
  { id: 'all', label: 'All sources', files: [] as string[] },
  { id: 'instagram', label: 'Instagram', files: ['sample-instagram.csv'] },
  { id: 'facebook', label: 'Facebook', files: ['sample-facebook.csv'] },
  { id: 'linkedin', label: 'LinkedIn', files: ['sample-linkedin.csv'] },
  { id: 'youtube', label: 'YouTube', files: ['sample-youtube-table.csv', 'sample-youtube-chart.csv'] },
  { id: 'tiktok', label: 'TikTok', files: ['sample-tiktok.csv'] },
  { id: 'x', label: 'X', files: ['sample-x.csv'] },
  { id: 'meta_ads', label: 'Meta Ads', files: ['sample-meta-ads.csv'] },
  { id: 'ga4', label: 'GA4', files: ['sample-ga4.csv'] },
] as const;

export type SampleSource = (typeof SAMPLE_SOURCES)[number]['id'];

export const sampleFiles = (source: SampleSource): string[] =>
  source === 'all' ? SAMPLE_SOURCES.flatMap((s) => [...s.files]) : [...(SAMPLE_SOURCES.find((s) => s.id === source)?.files ?? [])];

export const sampleLabel = (source: SampleSource): string =>
  source === 'all' ? 'sample data for Northwind Analytics, a fictional company' : `sample ${SAMPLE_SOURCES.find((s) => s.id === source)?.label ?? ''} data for Northwind Analytics, a fictional company`;
