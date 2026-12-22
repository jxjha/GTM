import { describe, expect, it } from 'vitest';
import { parseWhen } from '../src/data/exports';
import { buildDataset } from '../src/data/normalize';
import { parseCsvText } from '../src/data/tables';

/**
 * Inline exports in the real column layouts of Meta Business Suite, LinkedIn and YouTube Studio.
 * These pin the mapping, the totals recomputation and the malformed-row handling for the three
 * platforms the case study names. File fixtures for the full downloads live in tests/exports.test.ts.
 */
const csv = (name: string, text: string) => parseCsvText(name, text);

describe('Meta Business Suite (Instagram) inline export', () => {
  const text = [
    'Post ID,Account username,Description,Publish time,Permalink,Post type,Date,Views,Reach,Likes,Shares,Comments,Saves',
    '178400000000000000,acme.gtm,Launch teaser #gtm,12/10/2026 09:30,https://www.instagram.com/reel/ABC/,IG reel,Lifetime,"1,000",800,50,5,10,5',
    'Total,,,,,,Lifetime,"9,999","9,999",999,99,99,99',
    '178400000000000001,acme.gtm,Broken row,not-a-date,https://www.instagram.com/p/DEF/,IG image,Lifetime,500,400,10,1,2,3',
  ].join('\n');

  it('maps views to impressions, recomputes engagements, skips the Total and broken rows', () => {
    const { dataset, report } = buildDataset(csv('meta-business-suite-instagram', text));
    expect(report.imported[0].platform).toBe('instagram');
    expect(dataset.content).toHaveLength(1);
    expect(dataset.metrics).toHaveLength(1);
    expect(dataset.metrics[0]).toMatchObject({ date: '2026-12-10', impressions: 1000, reach: 800, likes: 50, comments: 10, shares: 5, saves: 5 });
    expect(dataset.metrics[0].engagements).toBe(50 + 10 + 5 + 5);
    expect(dataset.content[0].published_hour).toBe(9);
    expect(report.imported[0].notes!.join(' ')).toMatch(/Total/);
    expect(report.imported[0].notes!.join(' ')).toMatch(/no readable date/);
  });
});

describe('LinkedIn post analytics inline export', () => {
  const text = [
    'Created date,Post title,Post link,Impressions,Clicks,Likes,Comments,Shares',
    '12/10/2026,Launch post,https://www.linkedin.com/posts/acme_1,"2,000",40,30,5,5',
    '12/12/2026,Customer story,https://www.linkedin.com/posts/acme_2,1500,25,20,4,2',
  ].join('\n');

  it('detects LinkedIn from the post links and uses the LinkedIn engagement definition', () => {
    const { dataset, report } = buildDataset(csv('linkedin-posts', text));
    expect(report.imported[0].platform).toBe('linkedin');
    expect(dataset.content).toHaveLength(2);
    const m = dataset.metrics.find((x) => x.date === '2026-12-10')!;
    expect(m.impressions).toBe(2000);
    // LinkedIn counts clicks as engagement: likes + comments + shares + clicks
    expect(m.engagements).toBe(30 + 5 + 5 + 40);
  });
});

describe('YouTube Studio Table data plus Chart data', () => {
  const table = [
    'Content,Video title,Video publish time,Duration,Views,Watch time (hours),Subscribers,Impressions,Impressions click-through rate (%),Likes,Comments added,Shares',
    'Total,,,,5000,120.5,10,8000,4.1,300,40,25',
    'vid123,Demo walkthrough,"Dec 2, 2026",610,5000,120.5,10,8000,4.1,300,40,25',
  ].join('\n');
  const chart = [
    'Date,Content,Video title,Video publish time,Duration,Views',
    '2026-12-02,vid123,Demo walkthrough,"Dec 2, 2026",610,3000',
    '2026-12-03,vid123,Demo walkthrough,"Dec 2, 2026",610,2000',
  ].join('\n');

  it('counts views once (daily file), keeps lifetime likes, skips the Total row', () => {
    const { dataset, report } = buildDataset([...csv('youtube Table data', table), ...csv('youtube Chart data', chart)]);
    expect(report.imported.map((i) => i.platform)).toEqual(['youtube', 'youtube']);
    expect(dataset.content).toHaveLength(1);
    expect(dataset.metrics.reduce((a, m) => a + m.video_views, 0)).toBe(5000);
    expect(dataset.metrics.reduce((a, m) => a + m.likes, 0)).toBe(300);
    expect(dataset.metrics.reduce((a, m) => a + m.engagements, 0)).toBe(300 + 40 + 25);
    // daily rows carry no engagement columns, so their rates stay n/a rather than 0
    const daily = dataset.metrics.filter((m) => m.video_views > 0 && m.likes === 0);
    expect(daily.length).toBeGreaterThan(0);
    expect(daily.every((m) => !(m.avail ?? []).includes('engagements'))).toBe(true);
  });
});

describe('malformed files', () => {
  it('rejects impossible calendar dates', () => {
    expect(parseWhen('2026-02-31')).toBeNull();
    expect(parseWhen('2026-02-28')?.date).toBe('2026-02-28');
  });
  it('skips an unrecognised file with a reason instead of guessing', () => {
    const { dataset, report } = buildDataset(csv('misc', 'Name,Score\na,1'));
    expect(dataset.content).toHaveLength(0);
    expect(report.skipped).toHaveLength(1);
    expect(report.skipped[0].reason).toMatch(/No metric columns|Could not tell/);
  });
});
