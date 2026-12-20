import type { UnifiedDataset } from '../core/types';
import { loadStatements } from './schema';

export type Row = Record<string, string | number | null>;

/** Anything that can load the unified dataset and answer SQL. Browser = DuckDB-WASM, tests = DuckDB node. */
export interface QueryEngine {
  load(ds: UnifiedDataset): Promise<void>;
  query(sql: string): Promise<Row[]>;
  close(): Promise<void>;
}

/** Browser engine. Everything runs in a Web Worker on the user's device; the data never touches a server. */
export async function createBrowserEngine(): Promise<QueryEngine> {
  const duckdb = await import('@duckdb/duckdb-wasm');
  const [mvp, eh, mvpWorker, ehWorker] = await Promise.all([
    import('@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm?url'),
    import('@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url'),
    import('@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js?url'),
    import('@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url'),
  ]);
  const bundles = {
    mvp: { mainModule: mvp.default, mainWorker: mvpWorker.default },
    eh: { mainModule: eh.default, mainWorker: ehWorker.default },
  };
  const bundle = await duckdb.selectBundle(bundles);
  const worker = new Worker(bundle.mainWorker!);
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  await db.instantiate(bundle.mainModule);
  const conn = await db.connect();
  return {
    async load(ds) {
      for (const s of loadStatements(ds)) await conn.query(s);
    },
    async query(sql) {
      const t = await conn.query(sql);
      return t.toArray().map((r) => {
        const o = r.toJSON() as Record<string, unknown>;
        for (const k of Object.keys(o)) if (typeof o[k] === 'bigint') o[k] = Number(o[k]);
        return o as Row;
      });
    },
    async close() {
      await conn.close();
      await db.terminate();
    },
  };
}
