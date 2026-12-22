import type { LlmProvider, LlmRequest, ProviderConfig } from './types';

/** A model call should never hang the chat: cap it, and let the caller fall back to the built-in reader. */
export const PROVIDER_TIMEOUT_MS = 30_000;

function withTimeout(signal?: AbortSignal): AbortSignal {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(new Error('The model took too long to answer.')), PROVIDER_TIMEOUT_MS);
  const done = () => clearTimeout(t);
  c.signal.addEventListener('abort', done, { once: true });
  if (signal) {
    if (signal.aborted) c.abort(signal.reason);
    else signal.addEventListener('abort', () => c.abort(signal.reason), { once: true });
  }
  return c.signal;
}

/** Provider error bodies are shown to the person, so strip anything that looks like a key first. */
export function redactSecrets(text: string, apiKey = ''): string {
  let out = text;
  if (apiKey) out = out.split(apiKey).join('[redacted]');
  return out
    .replace(/\b(sk-ant|sk|AIza|xai|gsk)[-_A-Za-z0-9]{8,}\b/g, '[redacted]')
    .replace(/\bBearer\s+[-_A-Za-z0-9.]{8,}/gi, 'Bearer [redacted]')
    .slice(0, 300);
}

async function postJson(url: string, headers: Record<string, string>, body: unknown, signal?: AbortSignal, apiKey = ''): Promise<any> {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: withTimeout(signal), referrerPolicy: 'no-referrer', credentials: 'omit' });
  if (!res.ok) {
    let detail = '';
    try {
      detail = redactSecrets(await res.text(), apiKey);
    } catch {
      /* ignore */
    }
    // never echo request headers (they contain the key), and redact the body just in case
    throw new Error(`Provider returned ${res.status}${detail ? `: ${detail}` : ''}`);
  }
  return res.json();
}

/** Ollama is a local model: only loopback addresses are accepted, so a pasted URL cannot send questions elsewhere. */
export function ollamaBase(baseUrl?: string): string {
  const raw = (baseUrl || 'http://localhost:11434').replace(/\/$/, '');
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new Error('Ollama address is not a valid URL. Use http://localhost:11434.');
  }
  if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(u.hostname) || !['http:', 'https:'].includes(u.protocol)) {
    throw new Error('Ollama must run on this device. Use a localhost address such as http://localhost:11434.');
  }
  return raw;
}

/** Provider-agnostic adapter. Keys are passed in memory per call and never persisted by this module. */
export function createProvider(cfg: ProviderConfig, apiKey: string): LlmProvider {
  const model = (cfg.model || '').trim().slice(0, 120);
  // checked per call, not here: Settings edits the model on every keystroke and must not crash the app
  const needModel = () => { if (!model) throw new Error('Choose a model in Settings first.'); return model; };
  switch (cfg.id) {
    case 'anthropic':
      return {
        id: 'anthropic',
        async complete(r: LlmRequest) {
          const j = await postJson(
            'https://api.anthropic.com/v1/messages',
            { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
            { model: needModel(), max_tokens: 800, system: r.system, messages: [{ role: 'user', content: r.user }] },
            r.signal,
            apiKey,
          );
          return (j.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
        },
      };
    case 'openai':
      return {
        id: 'openai',
        async complete(r) {
          const j = await postJson(
            'https://api.openai.com/v1/chat/completions',
            { authorization: `Bearer ${apiKey}` },
            { model: needModel(), messages: [{ role: 'system', content: r.system }, { role: 'user', content: r.user }], ...(r.json ? { response_format: { type: 'json_object' } } : {}) },
            r.signal,
            apiKey,
          );
          return j.choices?.[0]?.message?.content ?? '';
        },
      };
    case 'google':
      return {
        id: 'google',
        async complete(r) {
          const j = await postJson(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(needModel())}:generateContent`,
            { 'x-goog-api-key': apiKey },
            { systemInstruction: { parts: [{ text: r.system }] }, contents: [{ role: 'user', parts: [{ text: r.user }] }], ...(r.json ? { generationConfig: { responseMimeType: 'application/json' } } : {}) },
            r.signal,
            apiKey,
          );
          return (j.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? '').join('');
        },
      };
    case 'ollama':
      return {
        id: 'ollama',
        async complete(r) {
          const base = ollamaBase(cfg.baseUrl);
          const j = await postJson(`${base}/api/chat`, {}, { model: needModel(), stream: false, ...(r.json ? { format: 'json' } : {}), messages: [{ role: 'system', content: r.system }, { role: 'user', content: r.user }] }, r.signal);
          return j.message?.content ?? '';
        },
      };
  }
}
