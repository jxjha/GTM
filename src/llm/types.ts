export type ProviderId = 'anthropic' | 'openai' | 'google' | 'ollama';

export interface LlmRequest {
  system: string;
  user: string;
  signal?: AbortSignal;
  /** ask for JSON only */
  json?: boolean;
}

export interface LlmProvider {
  id: ProviderId;
  complete(req: LlmRequest): Promise<string>;
}

export interface ProviderMeta {
  id: ProviderId;
  label: string;
  needsKey: boolean;
  defaultModel: string;
  keyHint: string;
  /** host the browser will contact — shown to the user so the data flow is explicit */
  endpoint: string;
}

export const PROVIDERS: ProviderMeta[] = [
  { id: 'anthropic', label: 'Anthropic (Claude)', needsKey: true, defaultModel: 'claude-sonnet-5-5', keyHint: 'sk-ant-…', endpoint: 'https://api.anthropic.com' },
  { id: 'openai', label: 'OpenAI', needsKey: true, defaultModel: 'gpt-4.1-mini', keyHint: 'sk-…', endpoint: 'https://api.openai.com' },
  { id: 'google', label: 'Google (Gemini)', needsKey: true, defaultModel: 'gemini-2.5-flash', keyHint: 'AIza…', endpoint: 'https://generativelanguage.googleapis.com' },
  { id: 'ollama', label: 'Local (Ollama)', needsKey: false, defaultModel: 'llama3.1', keyHint: '', endpoint: 'http://localhost:11434' },
];

export interface ProviderConfig {
  id: ProviderId;
  model: string;
  /** Ollama base URL override */
  baseUrl?: string;
}
