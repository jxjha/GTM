/**
 * Reader for the old binary Excel format (.xls, BIFF8 inside a compound file).
 * LinkedIn Page analytics still downloads as .xls, so this keeps those files drop-in without a big library.
 * Only cell values are read: strings, numbers, dates, booleans, and cached formula results.
 */
import type { SheetDump } from './tables';

type Cell = string | number | boolean | null;

export const isCfb = (b: Uint8Array) => b.length > 512 && b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;

const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8);
const i32 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24);
const u32 = (b: Uint8Array, o: number) => i32(b, o) >>> 0;
const f64 = (b: Uint8Array, o: number) => new DataView(b.buffer, b.byteOffset + o, 8).getFloat64(0, true);

const END = 0xfffffffe;

/** Pull the "Workbook" stream out of the compound file. */
function workbookStream(b: Uint8Array): Uint8Array {
  const ss = 1 << u16(b, 0x1e), mss = 1 << u16(b, 0x20), cutoff = u32(b, 0x38);
  const sec = (id: number) => b.subarray((id + 1) * ss, (id + 2) * ss);
  // FAT sector list: 109 in the header, the rest in DIFAT sectors
  const fatSecs: number[] = [];
  for (let i = 0; i < 109; i++) { const v = u32(b, 0x4c + i * 4); if (v < END) fatSecs.push(v); }
  let difat = u32(b, 0x44);
  for (let n = u32(b, 0x48); n > 0 && difat < END; n--) {
    const s = sec(difat);
    for (let i = 0; i < ss / 4 - 1; i++) { const v = u32(s, i * 4); if (v < END) fatSecs.push(v); }
    difat = u32(s, ss - 4);
  }
  const fat: number[] = [];
  for (const id of fatSecs) { const s = sec(id); for (let i = 0; i < ss / 4; i++) fat.push(u32(s, i * 4)); }
  const chain = (start: number, table: number[], get: (id: number) => Uint8Array) => {
    const parts: Uint8Array[] = [];
    for (let id = start, guard = 0; id < END && guard < 1e6; id = table[id], guard++) parts.push(get(id));
    const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
    let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  };
  const dir = chain(u32(b, 0x30), fat, sec);
  let root: { start: number; size: number } | null = null, wb: { start: number; size: number } | null = null;
  for (let o = 0; o + 128 <= dir.length; o += 128) {
    const nlen = u16(dir, o + 0x40), type = dir[o + 0x42];
    if (!nlen) continue;
    let name = ''; for (let i = 0; i < nlen / 2 - 1; i++) name += String.fromCharCode(u16(dir, o + i * 2));
    const ent = { start: u32(dir, o + 0x74), size: u32(dir, o + 0x78) };
    if (type === 5) root = ent;
    else if (type === 2 && (name === 'Workbook' || name === 'Book')) wb = ent;
  }
  if (!wb) throw new Error('This .xls file has no workbook inside.');
  if (wb.size >= cutoff || !root) return chain(wb.start, fat, sec).subarray(0, wb.size);
  // small stream: lives in the mini stream
  const mini = chain(root.start, fat, sec);
  const mfat: number[] = [];
  const mf = chain(u32(b, 0x3c), fat, sec);
  for (let i = 0; i < mf.length / 4; i++) mfat.push(u32(mf, i * 4));
  return chain(wb.start, mfat, (id) => mini.subarray(id * mss, (id + 1) * mss)).subarray(0, wb.size);
}

const DATE_FMT_IDS = new Set([14, 15, 16, 17, 22, 45, 46, 47]);
const rk = (v: number) => {
  let n: number;
  if (v & 2) n = v >> 2;
  else { const buf = new DataView(new ArrayBuffer(8)); buf.setUint32(4, v & 0xfffffffc, true); n = buf.getFloat64(0, true); }
  return v & 1 ? n / 100 : n;
};
const serialToIso = (n: number) => new Date(Math.round((n - 25569) * 864e5)).toISOString().slice(0, 19);

export function readXls(bytes: Uint8Array): SheetDump[] {
  const s = workbookStream(bytes);
  // record list (type, data) with CONTINUE records kept beside their parent
  const recs: { t: number; o: number; len: number }[] = [];
  for (let o = 0; o + 4 <= s.length; ) { const t = u16(s, o), len = u16(s, o + 2); recs.push({ t, o: o + 4, len }); o += 4 + len; }

  const sst: string[] = [];
  const formats = new Map<number, string>();
  const xfFmt: number[] = [];
  const sheets: { name: string; pos: number }[] = [];
  let ri = 0;
  const readSST = (start: number) => {
    const chunks: Uint8Array[] = [s.subarray(recs[start].o, recs[start].o + recs[start].len)];
    for (let k = start + 1; k < recs.length && recs[k].t === 0x3c; k++) chunks.push(s.subarray(recs[k].o, recs[k].o + recs[k].len));
    let ci = 0, p = 8;
    const total = u32(chunks[0], 4);
    const need = (n: number) => { while (p + n > chunks[ci].length && ci < chunks.length - 1 && p >= chunks[ci].length) { ci++; p = 0; } };
    const byte = () => { if (p >= chunks[ci].length) { ci++; p = 0; } return chunks[ci][p++]; };
    const skip = (n: number) => { while (n > 0) { if (p >= chunks[ci].length) { ci++; p = 0; if (ci >= chunks.length) return; } const k = Math.min(n, chunks[ci].length - p); p += k; n -= k; } };
    for (let i = 0; i < total && ci < chunks.length; i++) {
      need(3);
      const cch = byte() | (byte() << 8);
      let fl = byte();
      const runs = fl & 8 ? byte() | (byte() << 8) : 0;
      let ext = 0; if (fl & 4) { ext = byte() | (byte() << 8) | (byte() << 16) | (byte() << 24); }
      let str = '';
      for (let c = 0; c < cch; c++) {
        if (p >= chunks[ci].length) { ci++; p = 0; if (ci >= chunks.length) break; fl = (fl & ~1) | (chunks[ci][p++] & 1); }
        str += String.fromCharCode(fl & 1 ? byte() | (byte() << 8) : byte());
      }
      skip(runs * 4 + ext);
      sst.push(str);
    }
  };
  const shortStr = (o: number) => { const cch = s[o], fl = s[o + 1]; let r = ''; for (let i = 0; i < cch; i++) r += String.fromCharCode(fl & 1 ? u16(s, o + 2 + i * 2) : s[o + 2 + i]); return r; };
  const longStr = (o: number) => { const cch = u16(s, o), fl = s[o + 2]; let r = ''; for (let i = 0; i < cch; i++) r += String.fromCharCode(fl & 1 ? u16(s, o + 3 + i * 2) : s[o + 3 + i]); return r; };

  // globals substream
  for (; ri < recs.length; ri++) {
    const { t, o } = recs[ri];
    if (t === 0x0a) break;
    if (t === 0x85) sheets.push({ pos: u32(s, o), name: shortStr(o + 6) });
    else if (t === 0xfc) readSST(ri);
    else if (t === 0x41e) formats.set(u16(s, o), longStr(o + 2));
    else if (t === 0xe0) xfFmt.push(u16(s, o + 2));
  }
  const isDate = (xf: number) => {
    const id = xfFmt[xf];
    if (id === undefined) return false;
    if (DATE_FMT_IDS.has(id)) return true;
    const f = formats.get(id);
    return !!f && /[dmy]/i.test(f.replace(/"[^"]*"|\[[^\]]*\]/g, '')) && !/^[#0.,%\s]+$/.test(f);
  };

  const out: SheetDump[] = [];
  for (const sh of sheets) {
    let k = recs.findIndex((r) => r.o - 4 === sh.pos);
    if (k < 0) continue;
    const grid: Cell[][] = [];
    const set = (r: number, c: number, v: Cell) => { (grid[r] ||= [])[c] = v; };
    const numCell = (xf: number, v: number): Cell => (isDate(xf) ? serialToIso(v) : v);
    for (k++; k < recs.length; k++) {
      const { t, o } = recs[k];
      if (t === 0x0a) break;
      if (t === 0xfd) set(u16(s, o), u16(s, o + 2), sst[u32(s, o + 6)] ?? '');
      else if (t === 0x203) set(u16(s, o), u16(s, o + 2), numCell(u16(s, o + 4), f64(s, o + 6)));
      else if (t === 0x27e) set(u16(s, o), u16(s, o + 2), numCell(u16(s, o + 4), rk(u32(s, o + 6))));
      else if (t === 0xbd) {
        const r = u16(s, o), c0 = u16(s, o + 2), n = (recs[k].len - 6) / 6;
        for (let i = 0; i < n; i++) set(r, c0 + i, numCell(u16(s, o + 4 + i * 6), rk(u32(s, o + 6 + i * 6))));
      } else if (t === 0x204) set(u16(s, o), u16(s, o + 2), longStr(o + 6));
      else if (t === 0x205) set(u16(s, o), u16(s, o + 2), s[o + 7] ? null : !!s[o + 6]);
      else if (t === 0x06) {
        const r = u16(s, o), c = u16(s, o + 2);
        if (u16(s, o + 12) === 0xffff) {
          const kind = s[o + 6];
          if (kind === 0 && recs[k + 1]?.t === 0x207) set(r, c, longStr(recs[k + 1].o));
          else if (kind === 1) set(r, c, !!s[o + 8]);
        } else set(r, c, numCell(u16(s, o + 4), f64(s, o + 6)));
      }
    }
    const width = Math.max(0, ...grid.map((row) => (row ? row.length : 0)));
    out.push({ sheet: sh.name, data: Array.from({ length: grid.length }, (_, i) => Array.from({ length: width }, (_, j) => grid[i]?.[j] ?? null)) });
  }
  return out;
}
