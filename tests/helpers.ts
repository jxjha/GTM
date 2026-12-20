import { DuckDBInstance } from '@duckdb/node-api';
import type { UnifiedDataset } from '../src/core/types';
import type { QueryEngine, Row } from '../src/data/engine';
import { loadStatements } from '../src/data/schema';

export async function nodeEngine(): Promise<QueryEngine> {
  const inst = await DuckDBInstance.create(':memory:');
  const conn = await inst.connect();
  return {
    async load(ds: UnifiedDataset) {
      for (const s of loadStatements(ds)) await conn.run(s);
    },
    async query(sql: string) {
      const r = await conn.runAndReadAll(sql);
      return r.getRowObjectsJson() as unknown as Row[];
    },
    async close() {
      conn.closeSync();
    },
  };
}
