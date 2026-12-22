import { describe, expect, it } from 'vitest';
import { openVault, sealVault, WrongPassphraseError } from '../src/core/vault';
import { ollamaBase, redactSecrets } from '../src/llm/providers';
import { loadScript } from '../src/connectors/oauth';
import { unzip } from '../src/data/zip';

describe('vault blob validation', () => {
  it('refuses a blob whose iteration count would hang unlock', async () => {
    const blob = await sealVault({ a: 'b' }, 'passphrase-1', 1000);
    await expect(openVault({ ...blob, iter: 999_999_999 }, 'passphrase-1')).rejects.toBeInstanceOf(WrongPassphraseError);
    await expect(openVault({ ...blob, iv: blob.salt }, 'passphrase-1')).rejects.toBeInstanceOf(WrongPassphraseError);
  });
  it('keeps only string secrets', async () => {
    const blob = await sealVault({ ok: 'yes' }, 'passphrase-1', 1000);
    expect(await openVault(blob, 'passphrase-1')).toEqual({ ok: 'yes' });
  });
});

describe('provider safety', () => {
  it('redacts keys from provider error text', () => {
    const out = redactSecrets('bad key sk-ant-1234567890abcdef and Bearer abcdefgh12345678', 'sk-ant-1234567890abcdef');
    expect(out).not.toContain('1234567890abcdef');
    expect(out).not.toContain('abcdefgh12345678');
  });
  it('only allows a local Ollama', () => {
    expect(ollamaBase()).toBe('http://localhost:11434');
    expect(ollamaBase('http://127.0.0.1:11434/')).toBe('http://127.0.0.1:11434');
    expect(() => ollamaBase('https://example.com')).toThrow(/localhost/);
    expect(() => ollamaBase('not a url')).toThrow();
  });
});

describe('sign-in script allowlist', () => {
  it('refuses scripts from other hosts', async () => {
    await expect(loadScript('https://evil.example/sdk.js')).rejects.toThrow(/another site/);
    await expect(loadScript('http://accounts.google.com/gsi/client')).rejects.toThrow(/another site/);
  });
});

describe('zip limits', () => {
  it('rejects a damaged archive with a plain sentence', async () => {
    await expect(unzip(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]))).rejects.toThrow(/damaged/);
  });
});
