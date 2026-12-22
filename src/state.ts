import type { RawTable } from './data/tables';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchMetaAds, type MetaOptions } from './connectors/meta';
import type { UnifiedDataset } from './core/types';
import { openVault, sealVault, type Secrets, type VaultBlob } from './core/vault';
import { buildDataset, emptyDataset, mergeDatasets, type ImportReport } from './data/normalize';
import { KEYS, kv } from './data/store';
import { parseFile } from './data/tables';
import { createProvider } from './llm/providers';
import { sampleFiles, type SampleSource } from './sample';
import { PROVIDERS, type ProviderConfig, type ProviderId } from './llm/types';

export type Theme = 'auto' | 'light' | 'dark';

export interface Prefs {
  useAi: boolean;
  provider: ProviderConfig;
}
const DEFAULT_PREFS: Prefs = { useAi: false, provider: { id: 'anthropic', model: PROVIDERS[0].defaultModel } };

/** Browser keys the interface keeps on this device besides IndexedDB; wiped together with everything else. */
const LOCAL_KEYS = ['gtm-reports-v3', 'gtm-plans-v1', 'gtm-leadstage-v1', 'gtm-theme', 'gtm-w', 'gtm-welcomed', 'gtm-oauth-ids', 'gtm-identity-v1', 'gtm-undo-v1', 'gtm-chat-v1', 'gtm-ui-size'];

/** Snapshot taken before an import or data change, so it can be undone. */
interface PrevData { dataset: UnifiedDataset; isSample: boolean; sampleSource: SampleSource; label: string }
const PREV_KEY = 'prev-dataset';

export function useApp() {
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [dataset, setDataset] = useState<UnifiedDataset>(emptyDataset());
  /** true while a bundled sample dataset is what's on screen (nothing imported yet) */
  const [isSample, setIsSample] = useState(false);
  const [sampleSource, setSampleSource] = useState<SampleSource>('all');
  /** bumps whenever the dataset changes so the interface re-mounts on the new numbers */
  const [rev, setRev] = useState(0);
  const [prefs, setPrefsState] = useState<Prefs>(DEFAULT_PREFS);
  const [vaultBlob, setVaultBlob] = useState<VaultBlob | null>(null);
  /** Decrypted keys live in memory only, and only while unlocked. */
  const [secrets, setSecrets] = useState<Secrets | null>(null);
  const [lastReport, setLastReport] = useState<ImportReport | null>(null);
  const [undoLabel, setUndoLabel] = useState<string | null>(null);
  const isSampleRef = useRef(isSample);
  isSampleRef.current = isSample;
  const sampleSourceRef = useRef(sampleSource);
  sampleSourceRef.current = sampleSource;
  const passRef = useRef<string | null>(null);
  const datasetRef = useRef(dataset);
  datasetRef.current = dataset;

  const setPrefs = useCallback((p: Partial<Prefs>) => {
    setPrefsState((cur) => {
      const next = { ...cur, ...p };
      void kv.set(KEYS.prefs, next).catch(() => undefined); // a storage failure must not break the settings screen
      return next;
    });
  }, []);

  const install = useCallback((ds: UnifiedDataset, sample: boolean, source: SampleSource = 'all') => {
    setDataset(ds);
    setIsSample(sample);
    if (sample) setSampleSource(source);
    setRev((r) => r + 1);
  }, []);

  /** Sample files go through the same importer as user files, so the demo exercises the real code path. */
  const readSample = useCallback(async (source: SampleSource = 'all') => {
    const files = await Promise.all(sampleFiles(source).map(async (name) => {
      const res = await fetch(`${import.meta.env.BASE_URL}sample/${name}`);
      if (!res.ok) throw new Error(`Sample file ${name} could not be loaded.`);
      return new File([await res.blob()], name);
    }));
    const tables = (await Promise.all(files.map(parseFile))).flat();
    const { dataset: ds, report } = buildDataset(tables);
    return { ds, report };
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [p, v, ds] = await Promise.all([kv.get<Prefs>(KEYS.prefs), kv.get<VaultBlob>(KEYS.vault), kv.get<UnifiedDataset>(KEYS.dataset)]);
        if (p) setPrefsState({ ...DEFAULT_PREFS, ...p });
        const prev = await kv.get<PrevData>(PREV_KEY).catch(() => undefined);
        if (prev?.label) setUndoLabel(prev.label);
        if (v) setVaultBlob(v);
        if (ds && ds.metrics.length) install(ds, false);
        else install((await readSample('all')).ds, true, 'all'); // open on all sample sources so comparison works with zero uploads
        setReady(true);
      } catch (e) {
        setBootError(e instanceof Error ? e.message : String(e));
      }
    })();
  }, [install, readSample]);

  /** Remember the current data before replacing it. One step back, kept on this device. */
  const stashPrev = useCallback(async (label: string) => {
    const prev: PrevData = { dataset: datasetRef.current, isSample: isSampleRef.current, sampleSource: sampleSourceRef.current, label };
    try { await kv.set(PREV_KEY, prev); setUndoLabel(label); } catch { /* storage full: import still works, undo just will not */ }
  }, []);

  const undoData = useCallback(async () => {
    const prev = await kv.get<PrevData>(PREV_KEY).catch(() => undefined);
    if (!prev) { setUndoLabel(null); return false; }
    if (prev.isSample) await kv.del(KEYS.dataset);
    else await kv.set(KEYS.dataset, prev.dataset);
    await kv.del(PREV_KEY);
    setUndoLabel(null);
    install(prev.dataset, prev.isSample, prev.sampleSource);
    setLastReport(null);
    return true;
  }, [install]);

  const importFiles = useCallback(
    async (files: File[]) => {
      // read files one by one in parallel, but keep the good ones when a single file is broken
      const settled = await Promise.allSettled(files.map(parseFile));
      const tables = settled.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
      const failed = settled.flatMap((r) => (r.status === 'rejected' ? [r.reason instanceof Error ? r.reason.message : String(r.reason)] : []));
      if (!tables.length && failed.length) throw new Error(failed.join(' '));
      const { dataset: ds, report } = buildDataset(tables);
      if (failed.length) report.warnings.push(`Could not read ${failed.length} file${failed.length > 1 ? 's' : ''}. ${failed.join(' ')}`);
      // importing replaces the sample; further imports add to what you already brought
      const merged = isSample ? ds : mergeDatasets(datasetRef.current, ds);
      await stashPrev('import files');
      await kv.set(KEYS.dataset, merged);
      install(merged, false);
      setLastReport(report);
      return report;
    },
    [install, isSample, stashPrev],
  );

  const loadSample = useCallback(async (source: SampleSource = 'all') => {
    const { ds, report } = await readSample(source);
    await stashPrev('load sample data');
    await kv.del(KEYS.dataset);
    install(ds, true, source);
    setLastReport(report);
    return report;
  }, [install, readSample, stashPrev]);

  const wipeData = useCallback(async () => {
    await stashPrev('delete imported data');
    await kv.del(KEYS.dataset);
    for (const k of ['gtm-reports-v3', 'gtm-plans-v1', 'gtm-leadstage-v1']) localStorage.removeItem(k);
    install((await readSample('all')).ds, true, 'all');
    setLastReport(null);
  }, [install, readSample, stashPrev]);

  const wipeAll = useCallback(async () => {
    await kv.wipe();
    setUndoLabel(null);
    for (const k of LOCAL_KEYS) localStorage.removeItem(k);
    passRef.current = null;
    setSecrets(null);
    setVaultBlob(null);
    setPrefsState(DEFAULT_PREFS);
    setLastReport(null);
    install((await readSample('all')).ds, true, 'all');
  }, [install, readSample]);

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

  const connectMeta = useCallback(
    async (o: Omit<MetaOptions, 'fetchImpl'>) => {
      const table = await fetchMetaAds(o);
      const { dataset: ds, report } = buildDataset([table]);
      const merged = isSample ? ds : mergeDatasets(datasetRef.current, ds);
      await stashPrev('connect an account');
      await kv.set(KEYS.dataset, merged);
      install(merged, false);
      setLastReport(report);
      return table.rows.length;
    },
    [install, isSample, stashPrev],
  );

  /** Tables read through a sign-in (Google, Facebook) go through the same importer as dropped files. */
  const connectTables = useCallback(
    async (tables: RawTable[]) => {
      const { dataset: ds, report } = buildDataset(tables);
      if (!report.imported.length) return report;
      const merged = isSample ? ds : mergeDatasets(datasetRef.current, ds);
      await stashPrev('connect an account');
      await kv.set(KEYS.dataset, merged);
      install(merged, false);
      setLastReport(report);
      return report;
    },
    [install, isSample, stashPrev],
  );

  const provider = useMemo(() => {
    if (!prefs.useAi) return null;
    const meta = PROVIDERS.find((p) => p.id === prefs.provider.id)!;
    if (meta.needsKey && !secrets?.[meta.id]) return null;
    return createProvider(prefs.provider, secrets?.[meta.id] ?? '');
  }, [prefs.useAi, prefs.provider, secrets]);

  const asOf = useMemo(() => dataset.metrics.reduce((a, m) => (m.date > a ? m.date : a), ''), [dataset]);

  return {
    ready, bootError, dataset, isSample, sampleSource, rev, asOf, prefs, setPrefs, vaultBlob, secrets, lastReport, provider,
    aiActive: provider !== null, providerId: prefs.provider.id as ProviderId,
    importFiles, loadSample, wipeData, wipeAll, saveSecrets, unlock, lock, connectMeta, connectTables, undoData, undoLabel,
  };
}
export type AppApi = ReturnType<typeof useApp>;
