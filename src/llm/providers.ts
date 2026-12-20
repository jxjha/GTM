import type { LlmProvider, LlmRequest, ProviderConfig } from './types';

async function postJson(url: string, headers: Record<string, string>, body: unknown, signal?: AbortSignal): Promise<any> {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal, referrerPolicy: 'no-referrer', credentials: 'omit' });
  if (!res.ok) {
    let detail = '';
    try {
      detail = (await res.text()).slice(0, 300);
    } catch {
      /* ignore */
    }
    // never echo request headers (they contain the key)
    throw new Error(`Provider returned ${res.status}${detail ? `: ${detail}` : ''}`);
  }
  return res.json();
}

/** Provider-agnostic adapter. Keys are passed in memory per call and never persisted by this module. */
export function createProvider(cfg: ProviderConfig, apiKey: string): LlmProvider {
  switch (cfg.id) {
    case 'anthropic':
      return {
        id: 'anthropic',
        async complete(r: LlmRequest) {
          const j = await postJson(
            'https://api.anthropic.com/v1/messages',
            { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
            { model: cfg.model, max_tokens: 800, system: r.system, messages: [{ role: 'user', content: r.user }] },
            r.signal,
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
            { model: cfg.model, messages: [{ role: 'system', content: r.system }, { role: 'user', content: r.user }], ...(r.json ? { response_format: { type: 'json_object' } } : {}) },
            r.signal,
          );
          return j.choices?.[0]?.message?.content ?? '';
        },
      };
    case 'google':
      return {
        id: 'google',
        async complete(r) {
          const j = await postJson(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`,
            { 'x-goog-api-key': apiKey },
            { systemInstruction: { parts: [{ text: r.system }] }, contents: [{ role: 'user', parts: [{ text: r.user }] }], ...(r.json ? { generationConfig: { responseMimeType: 'application/json' } } : {}) },
            r.signal,
          );
          return (j.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? '').join('');
        },
      };
    case 'ollama':
      return {
        id: 'ollama',
        async complete(r) {
          const base = (cfg.baseUrl || 'http://localhost:11434').replace(/\/$/, '');
          const j = await postJson(`${base}/api/chat`, {}, { model: cfg.model, stream: false, ...(r.json ? { format: 'json' } : {}), messages: [{ role: 'system', content: r.system }, { role: 'user', content: r.user }] }, r.signal);
          return j.message?.content ?? '';
        },
      };
  }
}
