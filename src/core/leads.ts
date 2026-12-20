import { LEAD_STAGES, type Lead, type LeadStage } from './types';

export interface SourceRollup {
  source: string;
  leads: number;
  won: number;
  valueEur: number;
}

export function byStage(leads: Lead[]): Record<LeadStage, Lead[]> {
  const o = Object.fromEntries(LEAD_STAGES.map((s) => [s, [] as Lead[]])) as Record<LeadStage, Lead[]>;
  for (const l of leads) o[l.stage].push(l);
  return o;
}

/** Which posts/pages actually produce leads. Value counts only won leads (pipeline value is not revenue). */
export function rollupBySource(leads: Lead[]): SourceRollup[] {
  const m = new Map<string, SourceRollup>();
  for (const l of leads) {
    const r = m.get(l.source_title) ?? { source: l.source_title, leads: 0, won: 0, valueEur: 0 };
    r.leads += 1;
    if (l.stage === 'Won') {
      r.won += 1;
      r.valueEur += l.est_value_eur;
    }
    m.set(l.source_title, r);
  }
  return [...m.values()].sort((a, b) => b.leads - a.leads || b.won - a.won);
}

const csvCell = (v: unknown) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function leadsToCsv(leads: Lead[]): string {
  const cols: (keyof Lead)[] = ['lead_id', 'created_at', 'source_title', 'platform', 'channel_type', 'utm_campaign', 'company_domain', 'stage', 'est_value_eur'];
  return [cols.join(','), ...leads.map((l) => cols.map((c) => csvCell(l[c])).join(','))].join('\n');
}
