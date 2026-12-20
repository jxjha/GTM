import { describe, expect, it } from 'vitest';
import { openVault, sealVault, WrongPassphraseError } from '../src/core/vault';

describe('vault', () => {
  it('round-trips secrets and never stores them in plaintext', async () => {
    const blob = await sealVault({ anthropic: 'sk-ant-SECRET', openai: 'sk-OTHER' }, 'correct horse battery', 1000);
    expect(JSON.stringify(blob)).not.toContain('SECRET');
    expect(await openVault(blob, 'correct horse battery')).toEqual({ anthropic: 'sk-ant-SECRET', openai: 'sk-OTHER' });
  });
  it('rejects wrong passphrase and tampering', async () => {
    const blob = await sealVault({ a: 'b' }, 'passphrase-1', 1000);
    await expect(openVault(blob, 'passphrase-2')).rejects.toBeInstanceOf(WrongPassphraseError);
    const bad = { ...blob, ct: blob.ct.slice(0, -4) + 'AAAA' };
    await expect(openVault(bad, 'passphrase-1')).rejects.toBeInstanceOf(WrongPassphraseError);
  });
  it('uses a fresh salt/iv each time and enforces a minimum length', async () => {
    const a = await sealVault({ k: 'v' }, 'longenough1', 1000);
    const b = await sealVault({ k: 'v' }, 'longenough1', 1000);
    expect(a.salt).not.toBe(b.salt);
    expect(a.iv).not.toBe(b.iv);
    await expect(sealVault({}, 'short', 1000)).rejects.toThrow();
  });
});

