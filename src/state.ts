import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_FILTERS, filterSetToSQL, sanitize, type FilterSet, type QueryShape } from './core/filters';
import { fetchMetaAds, type MetaOptions } from './connectors/meta';
import { parseQuestionRules, type ParsedQuestion } from './core/nlp';
import { exportReports, importReports, makeReport, type SavedReport } from './core/reports';
import type { PlanItem } from './core/planner';
import { templatedTakeaways, type AnswerData } from './core/takeaways';
import type { CompetitorPost, LeadStage, UnifiedDataset } from './core/types';
import { openVault, sealVault, type Secrets, type VaultBlob } from './core/vault';
import { createBrowserEngine, type QueryEngine, type Row } from './data/engine';
import { buildDataset, emptyDataset, mergeDatasets, type ImportReport } from './data/normalize';
import { KEYS, kv } from './data/store';
import { parseFile } from './data/tables';
import { parseWithLlm, takeawaysWithLlm } from './llm/assist';
import { createProvider } from './llm/providers';
import { PROVIDERS, type ProviderConfig, type ProviderId } from './llm/types';

export type Theme = 'auto' | 'light' | 'dark';
export type Tab = 'ask' | 'planner' | 'competitors' | 'leads' | 'data' | 'settings';

export interface Prefs {
  theme: Theme;
  useAi: boolean;
  provider: ProviderConfig;
}

const DEFAULT_PREFS: Prefs = { theme: 'auto', useAi: false, provider: { id: 'anthropic', model: PROVIDERS[0].defaultModel } };

export interface Answer extends AnswerData {
  shape: QueryShape;
  series: Row[];
  /** every post in scope (up to 100), best first; `top` is its first 8 */
  posts: Row[];
  /** one row per platform, all selected metrics */
  platforms: Row[];
  /** combined current vs previous for the headline tiles */
  tiles: Row[];
  takeaways: string[];
  mode: 'rules' | 'llm';
}

export interface ChatMsg {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  steps?: string[];
  pending?: boolean;
}

export function useApp() {
  const engineRef = useRef<QueryEngine | null>(null);
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [dataset, setDataset] = useState<UnifiedDataset>(emptyDataset());
  const [asOf, setAsOf] = useState<string>('');
  const [filters, setFilters] = useState<FilterSet>(DEFAULT_FILTERS);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [busy, setBusy] = useState(false);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [tab, setTab] = useState<Tab>('ask');
  const [prefs, setPrefsState] = useState<Prefs>(DEFAULT_PREFS);
  const [vaultBlob, setVaultBlob] = useState<VaultBlob | null>(null);
  /** Decrypted keys live in memory only, and only while unlocked. */
  const [secrets, setSecrets] = useState<Secrets | null>(null);
  const [lastReport, setLastReport] = useState<ImportReport | null>(null);
  const [reports, setReports] = useState<SavedReport[]>([]);
  const [plan, setPlan] = useState<PlanItem[]>([]);
  /** The report currently on screen: null id = unsaved. */
  const [report, setReport] = useState<{ id: string | null; name: string }>({ id: null, name: '' });
  const idRef = useRef(1);
  /** Session passphrase, memory only; lets the vault be re-sealed after edits without re-prompting. */
  const passRef = useRef<string | null>(null);

  const setPrefs = useCallback((p: Partial<Prefs>) => {
    setPrefsState((cur) => {
      const next = { ...cur, ...p };
      void kv.set(KEYS.prefs, next);
      return next;
    });
  }, []);

  // theme
  useEffect(() => {
    const el = document.documentElement;
    if (prefs.theme === 'auto') el.removeAttribute('data-theme');
    else el.setAttribute('data-theme', prefs.theme);
  }, [prefs.theme]);

  const computeAsOf = async (eng: QueryEngine) => {
    const r = await eng.query('SELECT MAX(date) AS d FROM metrics_daily');
    return r[0]?.d ? String(r[0].d) : '';
  };

  const loadInto = useCallback(async (ds: UnifiedDataset) => {
    const eng = engineRef.current!;
    await eng.load(ds);
    setDataset(ds);
    setAsOf(ds.metrics.length ? await computeAsOf(eng) : '');
  }, []);

  // boot
  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const [p, v, ds, rp, pl] = await Promise.all([kv.get<Prefs>(KEYS.prefs), kv.get<VaultBlob>(KEYS.vault), kv.get<UnifiedDataset>(KEYS.dataset), kv.get<SavedReport[]>(KEYS.reports), kv.get<PlanItem[]>(KEYS.plan)]);
        if (rp) setReports(rp);
        if (pl) setPlan(pl);
        if (p) setPrefsState({ ...DEFAULT_PREFS, ...p });
        if (v) setVaultBlob(v);
        const eng = await createBrowserEngine();
        if (dead) {
          void eng.close();
          return;
        }
        engineRef.current = eng;
        await loadInto(ds ?? emptyDataset());
        if (!ds || ds.metrics.length === 0) setTab('data');
        setReady(true);
      } catch (e) {
        setBootError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      dead = true;
      void engineRef.current?.close();
      engineRef.current = null;
    };
  }, [loadInto]);

  const formats = useMemo(() => [...new Set(dataset.content.map((c) => c.format))].sort(), [dataset]);
  const currency = dataset.metrics.find((m) => m.currency)?.currency ?? 'EUR';

  const runQueries = useCallback(
    async (fs: FilterSet, shape: QueryShape): Promise<Omit<Answer, 'takeaways' | 'mode'>> => {
      const eng = engineRef.current!;
      const { fs: clean } = sanitize(fs);
      const by = shape.kind === 'breakdown' ? shape.by : 'platform';
      const q = (s: QueryShape) => filterSetToSQL(clean, s, asOf);
      const [summary, breakdown, posts, series, platforms, tiles] = await Promise.all([
        eng.query(q({ kind: 'summary' }).sql),
        eng.query(q({ kind: 'breakdown', by }).sql),
        eng.query(q({ kind: 'top', limit: 100 }).sql),
        eng.query(q({ kind: 'timeseries' }).sql),
        by === 'platform' ? Promise.resolve(null) : eng.query(q({ kind: 'breakdown', by: 'platform' }).sql),
        eng.query(filterSetToSQL({ ...clean, view: 'combined' }, { kind: 'summary' }, asOf).sql),
      ]);
      const meta = q({ kind: 'summary' });
      return { filters: clean, metrics: meta.metrics, asOf, currency, summary, breakdown, breakdownBy: by, top: posts.slice(0, 8), posts, platforms: platforms ?? breakdown, tiles, notes: meta.notes, shape, series };
    },
    [asOf, currency],
  );

  /** Re-run with edited chips (no question). Always local. */
  const applyFilters = useCallback(
    async (fs: FilterSet, shape?: QueryShape) => {
      if (!asOf) return;
      setBusy(true);
      try {
        const r = await runQueries(fs, shape ?? answer?.shape ?? { kind: 'breakdown', by: 'platform' });
        setFilters(r.filters);
        setAnswer({ ...r, takeaways: templatedTakeaways(r), mode: 'rules' });
      } finally {
        setBusy(false);
      }
    },
    [asOf, answer?.shape, runQueries],
  );

  const provider = useMemo(() => {
    if (!prefs.useAi) return null;
    const meta = PROVIDERS.find((p) => p.id === prefs.provider.id)!;
    if (meta.needsKey && !secrets?.[meta.id]) return null;
    return createProvider(prefs.provider, secrets?.[meta.id] ?? '');
  }, [prefs.useAi, prefs.provider, secrets]);

  const ask = useCallback(
    async (question: string) => {
      const text = question.trim();
      if (!text || busy) return;
      const uid = idRef.current++;
      const aid = idRef.current++;
      setChat((c) => [...c, { id: uid, role: 'user', text }, { id: aid, role: 'assistant', text: '', pending: true, steps: [] }]);
      const patch = (p: Partial<ChatMsg>) => setChat((c) => c.map((m) => (m.id === aid ? { ...m, ...p } : m)));
      setBusy(true);
      setTab('ask');
      const steps: string[] = [];
      const step = (s: string) => {
        steps.push(s);
        patch({ steps: [...steps] });
      };
      try {
        if (!asOf) {
          patch({ pending: false, text: 'There is no data yet. Import a CSV or Excel export on the Data tab, or load the sample data.' });
          return;
        }
        let parsed: ParsedQuestion;
        if (provider) {
          try {
            step(`Sending only your question text to ${prefs.provider.id} to interpret it (no data)`);
            parsed = await parseWithLlm(provider, text, filters);
          } catch (e) {
            step(`Model unavailable (${e instanceof Error ? e.message.slice(0, 80) : 'error'}) — using built-in rules`);
            parsed = parseQuestionRules(text, filters);
          }
        } else {
          parsed = parseQuestionRules(text, filters);
          step('Interpreted with built-in rules (no API, nothing sent anywhere)');
        }
        if (parsed.understood.length) step(`Understood: ${parsed.understood.join(' · ')}`);
        const r = await runQueries(parsed.filters, parsed.shape);
        step(`Ran a local query over ${dataset.metrics.length.toLocaleString()} rows on this device`);
        let takeaways = templatedTakeaways(r);
        let mode: 'rules' | 'llm' = 'rules';
        if (provider && r.summary.length) {
          try {
            step('Sent aggregated numbers only (no rows, titles or links) to write takeaways');
            takeaways = await takeawaysWithLlm(provider, r);
            mode = 'llm';
          } catch {
            step('Model unavailable — used templated takeaways');
          }
        }
        setFilters(r.filters);
        setAnswer({ ...r, takeaways, mode });
        patch({ pending: false, text: takeaways[0] ?? '', steps: [...steps] });
      } catch (e) {
        patch({ pending: false, text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}` });
      } finally {
        setBusy(false);
      }
    },
    [asOf, busy, dataset.metrics.length, filters, prefs.provider.id, provider, runQueries],
  );

  // keep the view fresh when data first arrives
  useEffect(() => {
    if (ready && asOf && !answer) void applyFilters(DEFAULT_FILTERS, { kind: 'breakdown', by: 'platform' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, asOf]);

  const importFiles = useCallback(
    async (files: File[]) => {
      const tables = (await Promise.all(files.map(parseFile))).flat();
      const { dataset: ds, report } = buildDataset(tables);
      const merged = mergeDatasets(dataset, ds);
      await kv.set(KEYS.dataset, merged);
      await loadInto(merged);
      setAnswer(null);
      setLastReport(report);
      return report;
    },
    [dataset, loadInto],
  );

  const loadSample = useCallback(async () => {
    const res = await fetch(`${import.meta.env.BASE_URL}sample/mock-data.xlsx`);
    const file = new File([await res.blob()], 'mock-data.xlsx');
    return importFiles([file]);
  }, [importFiles]);

  const wipeData = useCallback(async () => {
    await kv.del(KEYS.dataset);
    await loadInto(emptyDataset());
    setAnswer(null);
    setChat([]);
    setLastReport(null);
  }, [loadInto]);

  const wipeAll = useCallback(async () => {
    await kv.wipe();
    await loadInto(emptyDataset());
    setAnswer(null);
    setChat([]);
    setReports([]);
    setPlan([]);
    setReport({ id: null, name: '' });
    setVaultBlob(null);
    passRef.current = null;
    setSecrets(null);
    setPrefsState(DEFAULT_PREFS);
    setLastReport(null);
  }, [loadInto]);

  const saveSecrets = useCallback(async (next: Secrets, passphrase?: string) => {
    const pass = passphrase ?? passRef.current;
    if (!pass) throw new Error('Unlock the vault first.');
    const blob = await sealVault(next, pass);
    passRef.current = pass;
    await kv.set(KEYS.vault, blob);
    setVaultBlob(blob);
    setSecrets(next);
  }, []);

  const unlock = useCallback(
    async (passphrase: string) => {
      if (!vaultBlob) return;
      setSecrets(await openVault(vaultBlob, passphrase));
      passRef.current = passphrase;
    },
    [vaultBlob],
  );

  const lock = useCallback(() => {
    passRef.current = null;
    setSecrets(null);
  }, []);


  const selectContent = useCallback(
    (id: string) => {
      const cur = filters.content ?? [];
      void applyFilters({ ...filters, content: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] });
    },
    [filters, applyFilters],
  );

  const persistReports = (rs: SavedReport[]) => {
    setReports(rs);
    void kv.set(KEYS.reports, rs);
  };
  /** Save over the open report, or create one if it is new. */
  const saveReport = useCallback(() => {
    if (!answer) return;
    const name = report.name.trim() || 'Untitled report';
    if (report.id && reports.some((r) => r.id === report.id)) {
      persistReports(reports.map((r) => (r.id === report.id ? { ...r, name, filters: makeReport(name, filters, answer.shape).filters, shape: answer.shape } : r)));
    } else {
      const r = makeReport(name, filters, answer.shape);
      persistReports([r, ...reports]);
      setReport({ id: r.id, name });
    }
  }, [answer, filters, reports, report]);
  const saveReportAsNew = useCallback(() => {
    if (!answer) return;
    const r = makeReport(`${report.name.trim() || 'Untitled report'} (copy)`.slice(0, 80), filters, answer.shape);
    persistReports([r, ...reports]);
    setReport({ id: r.id, name: r.name });
  }, [answer, filters, reports, report.name]);
  const newReport = useCallback(async () => {
    setReport({ id: null, name: '' });
    setTab('ask');
    await applyFilters(DEFAULT_FILTERS, { kind: 'breakdown', by: 'platform' });
  }, [applyFilters]);
  const deleteReport = useCallback((id: string) => {
    persistReports(reports.filter((r) => r.id !== id));
    if (report.id === id) setReport({ id: null, name: report.name });
  }, [reports, report]);
  const runReport = useCallback(
    async (r: SavedReport) => {
      setTab('ask');
      setReport({ id: r.id, name: r.name });
      await applyFilters(r.filters, r.shape);
    },
    [applyFilters],
  );
  const exportReportsJson = useCallback(() => exportReports(reports), [reports]);
  const importReportsJson = useCallback(
    (json: string) => {
      const got = importReports(json);
      persistReports([...got, ...reports]);
      return got.length;
    },
    [reports],
  );

  const savePlan = (items: PlanItem[]) => {
    setPlan(items);
    void kv.set(KEYS.plan, items);
  };
  const addPlan = useCallback((p: Omit<PlanItem, 'id'>) => savePlan([...plan, { ...p, id: `p_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}` }]), [plan]);
  const updatePlan = useCallback((id: string, patch: Partial<PlanItem>) => savePlan(plan.map((p) => (p.id === id ? { ...p, ...patch } : p))), [plan]);
  const removePlan = useCallback((id: string) => savePlan(plan.filter((p) => p.id !== id)), [plan]);

  /** Lead stage edits and manual competitor posts are local-only changes to the dataset. */
  const patchDataset = useCallback(
    async (fn: (d: UnifiedDataset) => UnifiedDataset) => {
      const next = fn(dataset);
      setDataset(next);
      await kv.set(KEYS.dataset, next);
    },
    [dataset],
  );
  const setLeadStage = useCallback((id: string, stage: LeadStage) => patchDataset((d) => ({ ...d, leads: (d.leads ?? []).map((l) => (l.lead_id === id ? { ...l, stage } : l)) })), [patchDataset]);
  const addCompetitorPost = useCallback((p: CompetitorPost) => patchDataset((d) => ({ ...d, competitors: [...(d.competitors ?? []), p] })), [patchDataset]);

  const connectMeta = useCallback(
    async (o: Omit<MetaOptions, 'fetchImpl'>) => {
      const table = await fetchMetaAds(o);
      const { dataset: ds, report } = buildDataset([table]);
      const merged = mergeDatasets(dataset, ds);
      await kv.set(KEYS.dataset, merged);
      await loadInto(merged);
      setAnswer(null);
      setLastReport(report);
      return table.rows.length;
    },
    [dataset, loadInto],
  );

  return {
    ready, bootError, dataset, asOf, filters, answer, busy, chat, tab, setTab, prefs, setPrefs, vaultBlob, secrets, lastReport,
    formats, currency, reports, plan, report, setReport, saveReportAsNew, newReport, selectContent, saveReport, deleteReport, runReport, exportReportsJson, importReportsJson, addPlan, updatePlan, removePlan, setLeadStage, addCompetitorPost, connectMeta, ask, applyFilters, importFiles, loadSample, wipeData, wipeAll, saveSecrets, unlock, lock, aiActive: provider !== null,
    providerId: prefs.provider.id as ProviderId,
  };
}

export type AppApi = ReturnType<typeof useApp>;
