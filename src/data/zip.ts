/** Minimal zip reader for exports that arrive zipped (YouTube Studio, some Meta and TikTok downloads). Stored and deflated entries. */
export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

/**
 * Import safety limits. A platform export is a few MB; these caps stop a damaged or hostile
 * archive (zip bomb, endless entries) from freezing the tab, while staying far above real exports.
 */
export const MAX_ZIP_ENTRIES = 500;
export const MAX_UNCOMPRESSED_BYTES = 256 * 1024 * 1024;

const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8);
const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

export const isZip = (b: Uint8Array) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;

async function inflateRaw(data: Uint8Array, expected: number): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw');
  const out = new Response(new Blob([data as BlobPart]).stream().pipeThrough(ds));
  const bytes = new Uint8Array(await out.arrayBuffer());
  // the central directory can lie about sizes, so check what actually came out
  if (bytes.length > MAX_UNCOMPRESSED_BYTES || (expected > 0 && bytes.length > expected)) {
    throw new Error('This zip expands to far more than its listing claims, so it was not read.');
  }
  return bytes;
}

export async function unzip(b: Uint8Array): Promise<ZipEntry[]> {
  // end of central directory: scan back from the end (comment can be up to 64 KB)
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('This zip file looks damaged.');
  const count = u16(b, eocd + 10);
  if (count > MAX_ZIP_ENTRIES) throw new Error(`This zip holds ${count} files. Export a smaller range, or drop the files inside it directly.`);
  let p = u32(b, eocd + 16);
  const out: ZipEntry[] = [];
  const dec = new TextDecoder();
  let total = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > b.length || u32(b, p) !== 0x02014b50) break;
    const method = u16(b, p + 10), csize = u32(b, p + 20), usize = u32(b, p + 24), nlen = u16(b, p + 28), xlen = u16(b, p + 30), clen = u16(b, p + 32), local = u32(b, p + 42);
    if (p + 46 + nlen > b.length) throw new Error('This zip file looks damaged.');
    const name = dec.decode(b.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    if (name.endsWith('/') || /(^|\/)(__MACOSX|\.)/.test(name)) continue;
    total += usize;
    if (total > MAX_UNCOMPRESSED_BYTES) throw new Error('This zip expands to more than 256 MB. Export a smaller range, or drop the files inside it directly.');
    if (local + 30 > b.length) throw new Error('This zip file looks damaged.');
    const start = local + 30 + u16(b, local + 26) + u16(b, local + 28);
    if (start + csize > b.length) throw new Error('This zip file looks damaged.');
    const raw = b.subarray(start, start + csize);
    if (method === 0) out.push({ name, data: raw });
    else if (method === 8) out.push({ name, data: await inflateRaw(raw, usize) });
  }
  return out;
}
