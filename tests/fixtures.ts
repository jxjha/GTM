import readXlsx from 'read-excel-file/node';
import { buildDataset } from '../src/data/normalize';
import { parseXlsxBuffer } from '../src/data/tables';

export async function mockDataset() {
  const tables = await parseXlsxBuffer(new Uint8Array(0), (async () => readXlsx('public/sample/mock-data.xlsx')) as never);
  return { tables, ...buildDataset(tables) };
}
