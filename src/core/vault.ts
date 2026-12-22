/**
 * Passphrase vault: PBKDF2-SHA256 → AES-GCM-256 (WebCrypto).
 * The blob lives only in this browser's IndexedDB. Nothing here ever goes to a server.
 */
export interface VaultBlob {
  v: 1;
  iter: number;
  salt: string;
  iv: string;
  ct: string;
}

export type Secrets = Record<string, string>;

export const PBKDF2_ITERATIONS = 310_000;

const enc = new TextEncoder();
const dec = new TextDecoder();

const b64 = (b: ArrayBuffer | Uint8Array) => {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = '';
  for (const x of u) s += String.fromCharCode(x);
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(pass: string, salt: Uint8Array, iter: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function sealVault(secrets: Secrets, passphrase: string, iter = PBKDF2_ITERATIONS): Promise<VaultBlob> {
  if (passphrase.length < 8) throw new Error('Passphrase must be at least 8 characters.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, iter);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, enc.encode(JSON.stringify(secrets)));
  return { v: 1, iter, salt: b64(salt), iv: b64(iv), ct: b64(ct) };
}

export class WrongPassphraseError extends Error {
  constructor() {
    super('Wrong passphrase, or the vault is corrupted.');
  }
}

/** Upper bound so a damaged or tampered blob cannot make unlock hang on a huge PBKDF2 count. */
export const MAX_PBKDF2_ITERATIONS = 2_000_000;

export async function openVault(blob: VaultBlob, passphrase: string): Promise<Secrets> {
  try {
    // Validate the stored shape before doing any work: the blob is local, but it can be
    // corrupted or edited, and neither should turn unlock into a hang or a surprise type.
    if (!blob || blob.v !== 1 || !Number.isInteger(blob.iter) || blob.iter < 1 || blob.iter > MAX_PBKDF2_ITERATIONS) throw new Error('bad vault');
    const salt = unb64(blob.salt);
    const iv = unb64(blob.iv);
    if (salt.length < 8 || salt.length > 64 || iv.length !== 12) throw new Error('bad vault');
    const key = await deriveKey(passphrase, salt, blob.iter);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, unb64(blob.ct) as BufferSource);
    const parsed: unknown = JSON.parse(dec.decode(pt));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('bad vault');
    const secrets: Secrets = {};
    for (const [k, v] of Object.entries(parsed)) if (typeof v === 'string') secrets[k] = v;
    return secrets;
  } catch {
    throw new WrongPassphraseError();
  }
}
