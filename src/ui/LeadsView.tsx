import { byStage, leadsToCsv, rollupBySource } from '../core/leads';
import { LEAD_STAGES, type LeadStage } from '../core/types';
import type { AppApi } from '../state';

export function LeadsView({ app }: { app: AppApi }) {
  const leads = app.dataset.leads ?? [];
  if (!leads.length) return <div className="canvas"><div className="empty"><h2 className="h1">Leads</h2><p>No leads yet. Import a sheet with lead_id and stage columns (the sample workbook has one).</p><button className="btn pri" onClick={() => app.setTab('data')}>Go to Data</button></div></div>;
  const board = byStage(leads);
  const roll = rollupBySource(leads);
  const download = () => {
    const url = URL.createObjectURL(new Blob([leadsToCsv(leads)], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'leads.csv';
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="canvas">
      <div className="row" style={{ justifyContent: 'space-between' }}><h1 className="h1">Leads</h1><button className="btn" onClick={download}>Export CSV</button></div>
      <p className="sub">Leads attributed to the content that produced them. Stage changes stay on this device.</p>
      <section className="card sq"><div className="board">
        {LEAD_STAGES.map((s) => (
          <div className="col" key={s} aria-label={`${s} leads`}><h4><span>{s}</span><span className="num">{board[s].length}</span></h4>
            {board[s].map((l) => (
              <div className="lead" key={l.lead_id}><b>{l.company_domain || l.lead_id}</b><div className="muted">{l.source_title}</div>{l.est_value_eur > 0 && <div className="num">€{l.est_value_eur.toLocaleString('en')}</div>}
                <select aria-label={`Stage for ${l.lead_id}`} value={l.stage} onChange={(e) => void app.setLeadStage(l.lead_id, e.target.value as LeadStage)}>{LEAD_STAGES.map((x) => <option key={x}>{x}</option>)}</select></div>
            ))}
          </div>
        ))}
      </div></section>
      <section className="card sq"><h3>Which content produces leads</h3><p className="cs">Value counts only leads marked Won.</p>
        <table className="t"><thead><tr><th>Source</th><th>Leads</th><th>Won</th><th>Won value</th></tr></thead><tbody>{roll.map((r) => <tr key={r.source}><td>{r.source}</td><td className="num">{r.leads}</td><td className="num">{r.won}</td><td className="num">€{r.valueEur.toLocaleString('en')}</td></tr>)}</tbody></table>
      </section>
    </div>
  );
}
