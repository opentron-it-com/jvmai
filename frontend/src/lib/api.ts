import type { ModelInfo, SavingsData, ServerInfo } from '../types';
import { cleanSpeechTranscript } from './speech-transcript';


declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export const isTauri = () => typeof window !== 'undefined' && !!window.__TAURI_INTERNALS__;

let _tauriApiBase: string | null = null;

export async function initApiBase(): Promise<void> {
  if (!isTauri()) return;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    _tauriApiBase = await invoke<string>('get_api_base');
  } catch {
    // ignore
  }
}

const DESKTOP_API_FALLBACK = 'http://127.0.0.1:8000';

interface OpentronSettings {
  apiUrl?: string;
  apiKey?: string;
  [key: string]: unknown;
}

/**
 * Shared helper to load Opentron settings from localStorage
 * Avoids duplication and centralizes error handling
 */
const loadSettings = (): OpentronSettings => {
  try {
    const raw = localStorage.getItem('OpenTron-settings');
    if (raw) {
      return JSON.parse(raw) as OpentronSettings;
    }
  } catch (e) {
    console.error('[api] Failed to load settings from localStorage', e);
  }
  return {};
};

const getSettingsApiUrl = (): string => {
  const settings = loadSettings();
  if (settings.apiUrl) {
    return settings.apiUrl.replace(/\/+$/, '');
  }
  return '';
};

export const getBase = (): string => {
  const settingsUrl = getSettingsApiUrl();
  if (settingsUrl) return settingsUrl;
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL;
  if (isTauri()) return _tauriApiBase || DESKTOP_API_FALLBACK;
  return '';
};

export const getApiKey = (): string => {
  const settings = loadSettings();
  if (settings.apiKey) {
    return String(settings.apiKey);
  }
  if (import.meta.env.VITE_OPENTRON_API_KEY) {
    return import.meta.env.VITE_OPENTRON_API_KEY as string;
  }
  return '';
};

export const authHeaders = (extra?: Record<string, string>): Headers => {
  const headers = new Headers(extra || {});
  const key = getApiKey();
  if (key) {
    headers.set('Authorization', `Bearer ${key}`);
  }
  return headers;
};

const CONFIDENTIAL_POST_PATHS = new Set([
  '/v1/agents/coordinate',
  '/v1/agents/task',
  '/v1/orchestrate/task',
  '/v1/orchestrate/batch',
  '/v1/analyze-screenshot',
]);

interface ConfidentialExecutionMode {
  mode: 'local-envelope' | 'runtime-verified' | 'unavailable';
}

interface LocalEnvelopePublicKey {
  keyId: string;
  publicKey: string;
}

interface LocalRequestEnvelope {
  keyId: string;
  encryptedKey: string;
  iv: string;
  ciphertext: string;
}

function bytesToBase64(value: ArrayBuffer | Uint8Array): string {
  const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function getConfidentialExecutionMode(base: string): Promise<ConfidentialExecutionMode['mode']> {
  const response = await fetch(`${base}/v1/confidential/execution-mode`, {
    method: 'GET',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`Could not determine confidential execution mode: HTTP ${response.status}`);
  }
  const result = await response.json() as ConfidentialExecutionMode;
  if (!['local-envelope', 'runtime-verified', 'unavailable'].includes(result.mode)) {
    throw new Error('Backend returned an invalid confidential execution mode.');
  }
  return result.mode;
}

async function encryptLocalRequest(
  base: string,
  url: URL,
  method: string,
  body: BodyInit | null | undefined,
  headers: Headers,
): Promise<LocalRequestEnvelope> {
  if (body != null && typeof body !== 'string') {
    throw new Error('Confidential API requests must use a string request body.');
  }

  const keyResponse = await fetch(`${base}/v1/confidential/local-envelope-key`, {
    method: 'GET',
    cache: 'no-store',
  });
  if (!keyResponse.ok) {
    throw new Error(`Could not retrieve local confidential encryption key: HTTP ${keyResponse.status}`);
  }
  const publicKeyData = await keyResponse.json() as LocalEnvelopePublicKey;
  if (!publicKeyData.keyId || !publicKeyData.publicKey) {
    throw new Error('Backend returned an invalid local confidential encryption key.');
  }

  const publicKey = await crypto.subtle.importKey(
    'spki',
    base64ToBytes(publicKeyData.publicKey),
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt'],
  );
  const aesKey = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt'],
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const additionalData = new TextEncoder().encode(
    `${method.toUpperCase()}\n${url.pathname}\n${publicKeyData.keyId}`,
  );
  const payload = JSON.stringify({
    body: body == null ? null : body,
    query: url.search.slice(1),
    headers: {
      ...(headers.has('Authorization') ? { Authorization: headers.get('Authorization') } : {}),
      ...(headers.has('X-API-Keys') ? { 'X-API-Keys': headers.get('X-API-Keys') } : {}),
    },
  });
  const rawAesKey = await crypto.subtle.exportKey('raw', aesKey);
  const [encryptedKey, ciphertext] = await Promise.all([
    crypto.subtle.encrypt({ name: 'RSA-OAEP' }, publicKey, rawAesKey),
    crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData, tagLength: 128 },
      aesKey,
      new TextEncoder().encode(payload),
    ),
  ]);

  return {
    keyId: publicKeyData.keyId,
    encryptedKey: bytesToBase64(encryptedKey),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(ciphertext),
  };
}

const CLOUD_KEY_STORAGE_MAP: Array<[string, string]> = [
  ['OpenTron-openai-key', 'openai'],
  ['OpenTron-anthropic-key', 'anthropic'],
  ['OpenTron-gemini-key', 'google'],
  ['OpenTron-openrouter-key', 'openrouter'],
];

function getCloudApiKeys(): Record<string, string> {
  const keys: Record<string, string> = {};

  try {
    for (const [storageKey, provider] of CLOUD_KEY_STORAGE_MAP) {
      const value = localStorage.getItem(storageKey);
      if (value) {
        keys[provider] = value;
      } else if (localStorage.getItem(`${storageKey}:cleared`) === '1') {
        // The user explicitly removed this key in Settings - tell the backend
        // so it doesn't silently fall back to a server-side environment variable.
        keys[provider] = '';
      }
    }
  } catch (e) {
    console.error('[api] Failed to read cloud API keys from localStorage', e);
  }

  return keys;
}

export const apiFetch = async (path: string, init: RequestInit = {}): Promise<Response> => {
  // Normalize headers to Headers object for proper merging
  const headers = new Headers(init.headers);
  const authHead = authHeaders();

  // Merge auth headers with request headers
  authHead.forEach((value, key) => {
    headers.set(key, value);
  });

  const cloudApiKeys = getCloudApiKeys();
  if (Object.keys(cloudApiKeys).length > 0) {
    headers.set('X-API-Keys', JSON.stringify(cloudApiKeys));
  }

  // Pass through AbortSignal if provided
  const signal = init.signal;

  const base = getBase().replace(/\/+$/, '');
  const requestUrl = `${base}${path}`;
  const origin = typeof window === 'undefined' ? 'http://localhost/' : window.location.href;
  const resolvedUrl = new URL(requestUrl, origin);
  const method = (init.method || 'GET').toUpperCase();
  const isConfidentialPost = method === 'POST' && CONFIDENTIAL_POST_PATHS.has(resolvedUrl.pathname);

  if (!isConfidentialPost) {
    return fetch(requestUrl, { ...init, headers, signal });
  }

  const mode = await getConfidentialExecutionMode(base);
  if (mode === 'unavailable') {
    throw new Error('Confidential execution is unavailable: the backend must configure exactly one execution policy.');
  }
  if (mode === 'runtime-verified') {
    return fetch(requestUrl, { ...init, headers, signal });
  }

  const envelope = await encryptLocalRequest(base, resolvedUrl, method, init.body, headers);
  headers.delete('Authorization');
  headers.delete('X-API-Keys');
  headers.set('X-Confidential-Envelope', 'v1');
  headers.set('Content-Type', 'application/json');
  return fetch(`${base}${resolvedUrl.pathname}`, {
    ...init,
    method,
    headers,
    body: JSON.stringify(envelope),
    signal,
  });
};

async function tauriInvoke<T>(command: string, args: Record<string, unknown> = {}): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  const apiUrl = getBase();
  return invoke<T>(command, { apiUrl, ...args });
}

// Setup status
export interface SetupStatus {
  phase: string;
  detail: string;
  ollama_ready: boolean;
  server_ready: boolean;
  model_ready: boolean;
  error: string | null;
  source?: 'ollama' | 'custom';
}

export interface BackendBootStatus {
  state: 'starting' | 'ready' | 'failed';
  message: string | null;
}

export async function getSetupStatus(): Promise<SetupStatus | null> {
  if (!isTauri()) return null;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    return await invoke<SetupStatus>('get_setup_status');
  } catch {
    return null;
  }
}

// Models
export async function fetchModels(): Promise<ModelInfo[]> {
  // Always use HTTP API
  const res = await apiFetch(`/v1/models`);
  if (!res.ok) throw new Error(`Failed to fetch models: ${res.status}`);
  const data = await res.json();
  return data.data || [];
}

export async function fetchRecommendedModel(): Promise<{ model: string; reason: string }> {
  const res = await apiFetch(`/v1/recommended-model`);
  if (!res.ok) return { model: '', reason: 'Failed to fetch' };
  return res.json();
}

export async function pullModel(modelName: string): Promise<string> {
  // Always use HTTP API - Tauri command not available
  const res = await apiFetch(`/v1/models/pull`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: modelName }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => res.statusText);
    throw new Error(`Failed to pull model: ${detail}`);
  }
  const body = await res.json().catch(() => null);
  return body?.job_id || '';
}

export async function getPullStatus(jobId: string): Promise<any> {
  const res = await apiFetch(`/v1/models/pull/${encodeURIComponent(jobId)}`);
  if (!res.ok) throw new Error(`Failed to get pull status: ${res.status}`);
  return res.json();
}

export async function deleteModel(modelName: string): Promise<void> {
  if (isTauri()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('delete_ollama_model', { modelName });
      return;
    } catch (e: any) {
      throw new Error(e?.message || e || 'Delete failed');
    }
  }
  const res = await apiFetch(`/v1/models/${encodeURIComponent(modelName)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => res.statusText);
    throw new Error(`Failed to delete model: ${detail}`);
  }
}

const _CLOUD_PREFIXES = ['gpt-', 'o1-', 'o3-', 'o4-', 'claude-', 'gemini-', 'openrouter/'];

export async function preloadModel(modelName: string): Promise<void> {
  if (_CLOUD_PREFIXES.some(p => modelName.startsWith(p))) {
    return;
  }
  const ollamaUrl = 'http://127.0.0.1:11434';
  try {
    const res = await fetch(`${ollamaUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: modelName, prompt: '', keep_alive: '5m' }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) throw new Error(`Preload failed: ${res.status}`);
  } catch (e: any) {
    if (e.name === 'TimeoutError') throw new Error('Model load timed out (120s)');
    throw e;
  }
}

// Server info
export async function fetchSavings(): Promise<SavingsData> {
  const res = await apiFetch(`/v1/savings`);
  if (!res.ok) throw new Error(`Failed to fetch savings: ${res.status}`);
  return res.json();
}

export async function fetchServerInfo(): Promise<ServerInfo> {
  const res = await apiFetch(`/v1/info`);
  if (!res.ok) throw new Error(`Failed to fetch server info: ${res.status}`);
  return res.json();
}

export async function checkHealth(): Promise<boolean> {
  if (isTauri()) {
    try {
      return await tauriInvoke<boolean>('check_health', { apiUrl: getBase() });
    } catch {
      return false;
    }
  }
  const probe = async (url: string): Promise<boolean> => {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      return res.ok;
    } catch {
      return false;
    }
  };
  if (await probe('/health')) return true;
  return probe('/v1/connectors');
}

export async function getBackendBootStatus(): Promise<BackendBootStatus | null> {
  if (!isTauri()) return null;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    return await invoke<BackendBootStatus>('get_backend_boot_status');
  } catch {
    return null;
  }
}

export async function fetchEnergy(): Promise<unknown> {
  if (isTauri()) {
    try {
      return await tauriInvoke('fetch_energy', { apiUrl: getBase() });
    } catch {}
  }
  const res = await apiFetch(`/v1/telemetry/energy`);
  if (!res.ok) throw new Error(`Failed: ${res.status}`);
  return res.json();
}

export async function fetchTelemetry(): Promise<unknown> {
  if (isTauri()) {
    try {
      return await tauriInvoke('fetch_telemetry', { apiUrl: getBase() });
    } catch {}
  }
  const res = await apiFetch(`/v1/telemetry/stats`);
  if (!res.ok) throw new Error(`Failed: ${res.status}`);
  return res.json();
}

export async function fetchTraces(limit: number = 50): Promise<unknown> {
  if (isTauri()) {
    try {
      return await tauriInvoke('fetch_traces', { apiUrl: getBase(), limit });
    } catch {}
  }
  const res = await apiFetch(`/v1/traces?limit=${limit}`);
  if (!res.ok) throw new Error(`Failed: ${res.status}`);
  return res.json();
}

// Network policy endpoints
export async function getNetworkPolicy(): Promise<{ allow_internet: boolean }> {
  const res = await apiFetch(`/v1/settings/network`);
  if (!res.ok) throw new Error(`Failed to fetch network settings: ${res.status}`);
  return res.json();
}

export async function setNetworkPolicy(allowInternet: boolean): Promise<{ allow_internet: boolean }> {
  const res = await apiFetch(`/v1/settings/network`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ allow_internet: allowInternet }),
  });
  if (!res.ok) throw new Error(`Failed to set network policy: ${res.status}`);
  return res.json();
}

export async function getSearchKey(): Promise<{ configured: boolean; masked?: string | null }> {
  const res = await apiFetch(`/v1/settings/search-key`);
  if (!res.ok) throw new Error(`Failed to fetch search key status: ${res.status}`);
  return res.json();
}

export async function setSearchKey(key: string | null, provider?: string | null): Promise<{ configured: boolean }> {
  const body: Record<string, any> = { key };
  if (provider !== undefined) body.provider = provider;
  const res = await apiFetch(`/v1/settings/search-key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Failed to set search key: ${res.status}`);
  return res.json();
}

// Backend-owned speech interface. Audio capture is in the UI; STT, Haiku and Kokoro TTS run in the Java backend.
export interface SpeechHealth {
  available?: boolean;
  backend?: string;
  voice?: string;
  model?: string;
  reason?: string;
  status?: string;
}

export interface VoiceChatResult {
  transcript: string;
  response: string;
  model: string;
  audio_base64: string;
  audio_format: string;
}

async function recordingToPcmWav(blob: Blob): Promise<Blob> {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const rate = 16000;
    const ratio = rate / decoded.sampleRate;
    const length = Math.max(1, Math.floor(decoded.length * ratio));
    const mono = new Float32Array(length);
    for (let channel = 0; channel < decoded.numberOfChannels; channel += 1) {
      const source = decoded.getChannelData(channel);
      for (let i = 0; i < length; i += 1) {
        const position = i / ratio;
        const left = Math.floor(position);
        const right = Math.min(left + 1, source.length - 1);
        mono[i] += (source[left] + (source[right] - source[left]) * (position - left)) / decoded.numberOfChannels;
      }
    }
    const dataSize = mono.length * 2;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);
    const write = (offset: number, text: string) => Array.from(text).forEach((char, index) => view.setUint8(offset + index, char.charCodeAt(0)));
    write(0, 'RIFF'); view.setUint32(4, 36 + dataSize, true); write(8, 'WAVE'); write(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    write(36, 'data'); view.setUint32(40, dataSize, true);
    for (let i = 0; i < mono.length; i += 1) {
      const sample = Math.max(-1, Math.min(1, mono[i]));
      view.setInt16(44 + i * 2, sample < 0 ? sample * 32768 : sample * 32767, true);
    }
    return new Blob([buffer], { type: 'audio/wav' });
  } finally {
    await context.close();
  }
}

export async function fetchSpeechHealth(): Promise<SpeechHealth> {
  try {
    const res = await apiFetch('/v1/voice/health');
    if (!res.ok) return { available: false };
    return res.json();
  } catch {
    return { available: false };
  }
}

export interface VoiceTranscriptResult {
  transcript: string;
}

export async function transcribeVoiceTurn(audioBlob: Blob, filename = 'voice.wav'): Promise<VoiceTranscriptResult> {
  const form = new FormData();
  form.append('audio', await recordingToPcmWav(audioBlob), filename);
  const res = await apiFetch('/v1/voice/chat', { method: 'POST', body: form });
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.error || `Voice transcription failed: ${res.status}`);
  }
  const result = await res.json() as VoiceTranscriptResult;
  return { transcript: cleanSpeechTranscript(result.transcript || '') };
}

export async function sendVoiceTextTurn(text: string): Promise<VoiceChatResult> {
  const res = await apiFetch('/v1/voice/text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.error || `Jay request failed: ${res.status}`);
  }
  return res.json() as Promise<VoiceChatResult>;
}

export function voiceAudioBlob(result: VoiceChatResult): Blob {
  const binary = atob(result.audio_base64);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  const rawFormat = (result.audio_format || 'audio/wav').trim().toLowerCase();
  const mimeType = rawFormat.startsWith('audio/') ? rawFormat : `audio/${rawFormat}`;
  return new Blob([bytes], { type: mimeType });
}

// Agent/Memory types
export interface ManagedAgent {
  id: string;
  name: string;
  agent_type: string;
  status: string;
  template_id: string;
  instruction: string;
  model: string;
  schedule_type: string;
  schedule_value?: string;
  tools: string[];
  input_tokens: number;
  output_tokens: number;
  created_at: number;
  updated_at: number;
  last_run_at?: number;
  total_runs: number;
  total_cost: number;
  learning_enabled: boolean;
  summary_memory: string;
  current_activity?: string;
  config?: Record<string, any>;
  [key: string]: any;
}

export interface AgentTask {
  id: string;
  [key: string]: any;
}

export interface ChannelBinding {
  id: string;
  channel_type: string;
  routing_mode?: string;
  config?: Record<string, any>;
  [key: string]: any;
}

export interface AgentTemplate {
  id: string;
  name: string;
  description: string;
  [key: string]: any;
}

export interface LearningLogEntry {
  id: string;
  event_type: string;
  description?: string;
  created_at: number;
  [key: string]: any;
}

export interface AgentTrace {
  id: string;
  started_at: number;
  duration: number;
  outcome: string;
  steps: number;
  metadata?: Record<string, any>;
  [key: string]: any;
}

export interface AgentTraceDetail {
  id: string;
  steps: Array<{
    step_type: string;
    input?: Record<string, any>;
    output?: any;
    duration?: number;
  }>;
  outcome: string;
  [key: string]: any;
}

export interface ToolInfo {
  name: string;
  category: string;
  source?: string;
  configured: boolean;
  credential_keys?: string[];
  description?: string;
  [key: string]: any;
}

export interface PendingApproval {
  id: string;
  [key: string]: any;
}

export interface AgentMessage {
  id: string;
  [key: string]: any;
}

export interface MemoryStats {
  entries: number;
  backend: string;
  [key: string]: any;
}

export interface MemorySearchResult {
  content: string;
  [key: string]: any;
}

export interface InferenceSource {
  kind: 'ollama' | 'custom';
  [key: string]: any;
}

// Managed Agents API
export async function fetchManagedAgents(): Promise<ManagedAgent[]> {
  const res = await apiFetch(`/v1/managed-agents`);
  if (!res.ok) throw new Error(`Failed to fetch agents: ${res.status}`);
  const data = await res.json();
  return data.agents || [];
}

export async function fetchManagedAgent(id: string): Promise<ManagedAgent> {
  const res = await apiFetch(`/v1/managed-agents/${id}`);
  if (!res.ok) throw new Error(`Failed to fetch agent: ${res.status}`);
  return res.json();
}

export async function createManagedAgent(body: any): Promise<ManagedAgent> {
  const res = await apiFetch(`/v1/managed-agents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Failed to create agent: ${res.status}`);
  return res.json();
}

export async function updateManagedAgent(id: string, body: any): Promise<ManagedAgent> {
  const res = await apiFetch(`/v1/managed-agents/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Failed to update agent: ${res.status}`);
  return res.json();
}

export async function deleteManagedAgent(id: string): Promise<void> {
  const res = await apiFetch(`/v1/managed-agents/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`Failed to delete agent: ${res.status}`);
}

export async function pauseManagedAgent(id: string): Promise<void> {
  const res = await apiFetch(`/v1/managed-agents/${id}/pause`, { method: 'POST' });
  if (!res.ok) throw new Error(`Failed to pause agent: ${res.status}`);
}

export async function resumeManagedAgent(id: string): Promise<void> {
  const res = await apiFetch(`/v1/managed-agents/${id}/resume`, { method: 'POST' });
  if (!res.ok) throw new Error(`Failed to resume agent: ${res.status}`);
}

export async function runManagedAgent(id: string): Promise<void> {
  const res = await apiFetch(`/v1/managed-agents/${id}/run`, { method: 'POST' });
  if (!res.ok) throw new Error(`Failed to run agent: ${res.status}`);
}

export async function recoverManagedAgent(id: string): Promise<any> {
  const res = await apiFetch(`/v1/managed-agents/${id}/recover`, { method: 'POST' });
  if (!res.ok) throw new Error(`Failed to recover agent: ${res.status}`);
  return res.json();
}

export async function fetchAgentState(id: string): Promise<any> {
  const res = await apiFetch(`/v1/managed-agents/${id}/state`);
  if (!res.ok) throw new Error(`Failed to fetch agent state: ${res.status}`);
  return res.json();
}

export async function fetchAgentTasks(id: string): Promise<AgentTask[]> {
  const res = await apiFetch(`/v1/managed-agents/${id}/tasks`);
  if (!res.ok) return [];
  const data = await res.json();
  return data.tasks || [];
}

export async function createAgentTask(id: string, desc: string): Promise<AgentTask> {
  const res = await apiFetch(`/v1/managed-agents/${id}/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ description: desc }),
  });
  if (!res.ok) throw new Error(`Failed to create task: ${res.status}`);
  return res.json();
}

export async function fetchAgentChannels(id: string): Promise<ChannelBinding[]> {
  const res = await apiFetch(`/v1/managed-agents/${id}/channels`);
  if (!res.ok) return [];
  const data = await res.json();
  return data.bindings || [];
}

export async function bindAgentChannel(id: string, type: string, config?: any): Promise<ChannelBinding> {
  const res = await apiFetch(`/v1/managed-agents/${id}/channels/bind`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ channel_type: type, config: config || {} }),
  });
  if (!res.ok) throw new Error(`Failed to bind channel: ${res.status}`);
  return res.json();
}

export async function unbindAgentChannel(id: string, binding: string): Promise<void> {
  const res = await apiFetch(`/v1/managed-agents/${id}/channels/${binding}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`Failed to unbind channel: ${res.status}`);
}

export async function fetchTemplates(): Promise<AgentTemplate[]> {
  const res = await apiFetch(`/v1/agent-templates`);
  if (!res.ok) return [];
  const data = await res.json();
  return data.templates || [];
}

export async function askAgent(id: string, content: string): Promise<AgentMessage> {
  const res = await apiFetch(`/v1/managed-agents/${id}/ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: content }),
  });
  if (!res.ok) throw new Error(`Failed to ask agent: ${res.status}`);
  return res.json();
}

export async function fetchAgentMessages(id: string): Promise<AgentMessage[]> {
  const res = await apiFetch(`/v1/managed-agents/${id}/messages`);
  if (!res.ok) return [];
  const data = await res.json();
  return data.messages || [];
}

export async function sendAgentMessage(id: string, content: string, mode?: any, callbacks?: any): Promise<AgentMessage> {
  const res = await apiFetch(`/v1/managed-agents/${id}/ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: content, mode, callbacks }),
  });
  if (!res.ok) throw new Error(`Failed to send message: ${res.status}`);
  return res.json();
}

export async function fetchErrorAgents(): Promise<ManagedAgent[]> {
  const res = await apiFetch(`/v1/managed-agents?status=error`);
  if (!res.ok) return [];
  const data = await res.json();
  return data.agents || [];
}

export async function fetchLearningLog(id: string): Promise<LearningLogEntry[]> {
  const res = await apiFetch(`/v1/managed-agents/${id}/learning`);
  if (!res.ok) return [];
  const data = await res.json();
  return data.logs || [];
}

export async function triggerLearning(id: string): Promise<void> {
  const res = await apiFetch(`/v1/managed-agents/${id}/learning/trigger`, { method: 'POST' });
  if (!res.ok) throw new Error(`Failed to trigger learning: ${res.status}`);
}

export async function fetchAgentTraces(id: string, limit: number = 50): Promise<AgentTrace[]> {
  const res = await apiFetch(`/v1/managed-agents/${id}/traces?limit=${limit}`);
  if (!res.ok) return [];
  const data = await res.json();
  return data.traces || [];
}

export async function fetchAgentTrace(id: string, traceId: string): Promise<AgentTraceDetail> {
  const res = await apiFetch(`/v1/managed-agents/${id}/traces/${traceId}`);
  if (!res.ok) throw new Error(`Failed to fetch trace: ${res.status}`);
  return res.json();
}

export async function fetchAvailableTools(): Promise<ToolInfo[]> {
  const res = await apiFetch(`/v1/tools`);
  if (!res.ok) return [];
  const data = await res.json();
  return data.tools || [];
}

export async function saveToolCredentials(tool: string, creds: any): Promise<void> {
  const res = await apiFetch(`/v1/tools/${tool}/credentials`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(creds),
  });
  if (!res.ok) throw new Error(`Failed to save credentials: ${res.status}`);
}

// Remaining stubs for memory/approval endpoints (not needed for agents to work)
export async function fetchPendingApprovals(): Promise<PendingApproval[]> { return []; }
export async function approveAction(id: string): Promise<void> { }
export async function denyAction(id: string): Promise<void> { }

export async function getMemoryStats(): Promise<MemoryStats> { throw new Error('Not implemented'); }
export async function searchMemory(query: string, topK?: number): Promise<MemorySearchResult[]> { return []; }
export async function storeMemory(content: string, metadata?: any): Promise<void> { }
export async function indexMemoryPath(path: string): Promise<any> { throw new Error('Not implemented'); }
export async function getMemoryConfig(): Promise<any> { throw new Error('Not implemented'); }

export async function getInferenceSource(): Promise<InferenceSource> { throw new Error('Not implemented'); }
export async function setInferenceSource(src: any): Promise<void> { }


// Channel setup functions
export async function sendblueVerify(id: string, secret: string): Promise<any> { throw new Error('Not implemented'); }
export async function sendblueRegisterWebhook(id: string, secret: string, url: string): Promise<any> { throw new Error('Not implemented'); }
export async function sendblueTest(id: string, secret: string, from: string, to: string): Promise<any> { throw new Error('Not implemented'); }
export async function sendblueHealth(): Promise<any> { throw new Error('Not implemented'); }

// Multi-Agent Coordinator API
// Multi-Agent Coordinator API with improved error handling
export async function searchInternet(query: string): Promise<Array<{ title: string; link: string; snippet: string }>> {
  const response = await apiFetch('/v1/settings/search/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ q: query, limit: 5 }),
  });
  if (!response.ok) throw new Error(`Web search failed: HTTP ${response.status}`);
  const payload = await response.json();
  return Array.isArray(payload.results) ? payload.results : [];
}

async function handleApiError(res: Response, action: string): Promise<never> {
  try {
    const errorData = await res.json();
    throw {
      status: res.status,
      message: errorData.error || `${action}: ${res.status}`,
      response: { data: errorData }
    };
  } catch (e: any) {
    if (e.status) throw e;
    throw {
      status: res.status,
      message: `${action}: HTTP ${res.status}`,
      response: { data: {} }
    };
  }
}

export interface DomainDetectionResult {
  domains: string[];
  multi_domain: boolean;
  agent_count: number;
}

/**
 * Lightweight, no-LLM-call preview of which specialist domain(s) a message
 * spans - backed by the same DomainDetector the coordinator itself uses to
 * pick agents (GET /v1/orchestrate/detect-domains). Used to decide whether
 * to suggest Tron Mode when it's off and a message looks multi-domain,
 * without spending a real (multi-agent) coordinator run just to find out.
 */
export async function detectDomains(request: string, context?: string): Promise<DomainDetectionResult> {
  const params = new URLSearchParams({ request });
  if (context) params.set('context', context);
  const res = await apiFetch(`/v1/orchestrate/detect-domains?${params.toString()}`, { method: 'GET' });
  if (!res.ok) await handleApiError(res, 'Failed to detect domains');
  return res.json();
}

export async function coordinateAgents(
  request: string,
  context?: string,
  onEvent?: (event: { type: string; agent?: string; message?: string; preview?: string; error?: string; result?: any; elapsed_ms?: number; chunk?: string; model?: string }) => void
): Promise<any> {
  try {
    const res = await apiFetch(`/v1/agents/coordinate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request, context: context || '' }),
    });
    if (!res.ok) await handleApiError(res, 'Failed to coordinate agents');

    const reader = res.body?.getReader();
    const decoder = new TextDecoder();
    let finalResult: any = null;
    let buffer = '';

    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          // Flush remaining buffer on stream close (handles truncated last chunk)
          if (buffer.trim()) {
            for (const line of buffer.split('\n')) {
              const trimmed = line.trim();
              const jsonStr = trimmed.startsWith('data:data: ') ? trimmed.slice(11)
                            : trimmed.startsWith('data: ')      ? trimmed.slice(6)
                            : trimmed.startsWith('data:')       ? trimmed.slice(5)
                            : trimmed.startsWith('{')           ? trimmed  // raw JSON
                            : null;
              if (jsonStr) {
                try {
                  const data = JSON.parse(jsonStr);
                  if (onEvent) onEvent(data);
                  if (data.type === 'done') finalResult = data;
                } catch {}
              }
            }
          }
          break;
        }
        buffer += decoder.decode(value, { stream: true });

        // Always parse as SSE — split on double newline (event boundary)
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';
        for (const event of events) {
          for (const line of event.split('\n')) {
            const trimmed = line.trim();
            const jsonStr = trimmed.startsWith('data:data: ') ? trimmed.slice(11)
                          : trimmed.startsWith('data: ')      ? trimmed.slice(6)
                          : trimmed.startsWith('data:')       ? trimmed.slice(5)
                          : null;
            if (jsonStr) {
              try {
                const data = JSON.parse(jsonStr);
                if (onEvent) onEvent(data);
                if (data.type === 'done') finalResult = data;
              } catch {}
            }
          }
        }
      }
    }

    return finalResult;
  } catch (error: any) {
    if (error.response) throw error;
    throw { response: { data: { error: error.message || 'Unknown error' } } };
  }
}

export async function getAgentStatuses(): Promise<any> {
  try {
    const res = await apiFetch(`/v1/agents/status`);
    if (!res.ok) await handleApiError(res, 'Failed to get agent statuses');
    return res.json();
  } catch (error: any) {
    if (error.response) throw error;
    throw { response: { data: { error: error.message || 'Unknown error' } } };
  }
}

export async function sendAgentTask(agent: string, task: string): Promise<any> {
  try {
    const res = await apiFetch(`/v1/agents/task`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agent, task }),
    });
    if (!res.ok) await handleApiError(res, 'Failed to send agent task');
    return res.json();
  } catch (error: any) {
    if (error.response) throw error;
    throw { response: { data: { error: error.message || 'Unknown error' } } };
  }
}

// PostgreSQL Storage API
export async function getStorageStats(): Promise<any> {
  try {
    const res = await apiFetch(`/v1/agents/storage/stats`);
    if (!res.ok) throw new Error(`Failed to fetch storage stats: ${res.status}`);
    return res.json();
  } catch (error: any) {
    console.error('[API] Error fetching storage stats:', error);
    return { total_memories: 0, total_traces: 0, backend: 'postgresql', error: error.message };
  }
}

export async function getStorageTraces(agentId: string, limit: number = 50): Promise<any> {
  try {
    const res = await apiFetch(`/v1/agents/storage/traces/${agentId}?limit=${limit}`);
    if (!res.ok) throw new Error(`Failed to fetch storage traces: ${res.status}`);
    return res.json();
  } catch (error: any) {
    console.error('[API] Error fetching storage traces:', error);
    return { traces: [], count: 0, error: error.message };
  }
}

export async function getMemoryStatsDetailed(): Promise<any> {
  try {
    const res = await apiFetch(`/v1/memory/stats/detailed`);
    if (!res.ok) throw new Error(`Failed to fetch memory stats: ${res.status}`);
    return res.json();
  } catch (error: any) {
    console.error('[API] Error fetching memory stats:', error);
    return { total_memories: 0, total_traces: 0, backend: 'postgresql', error: error.message };
  }
}

export async function storeAgentMemory(agentName: string, content: string, summary?: string): Promise<any> {
  try {
    const res = await apiFetch(`/v1/memory/store`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agent_name: agentName, content, summary: summary || '' }),
    });
    if (!res.ok) throw new Error(`Failed to store memory: ${res.status}`);
    return res.json();
  } catch (error: any) {
    console.error('[API] Error storing memory:', error);
    throw error;
  }
}

export async function searchAgentMemory(query: string, agentName?: string, topK: number = 5): Promise<any> {
  try {
    const res = await apiFetch(`/v1/memory/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, agent_name: agentName || '', top_k: topK }),
    });
    if (!res.ok) throw new Error(`Failed to search memory: ${res.status}`);
    return res.json();
  } catch (error: any) {
    console.error('[API] Error searching memory:', error);
    return { results: [], error: error.message };
  }
}

export async function getAgentMemory(agentId: string, limit: number = 50): Promise<any> {
  try {
    const res = await apiFetch(`/v1/memory/agent/${agentId}?limit=${limit}`);
    if (!res.ok) throw new Error(`Failed to fetch agent memory: ${res.status}`);
    return res.json();
  } catch (error: any) {
    console.error('[API] Error fetching agent memory:', error);
    return { memories: [], count: 0, error: error.message };
  }
}

export async function getAgentTraces(agentId: string, limit: number = 50): Promise<any> {
  try {
    const res = await apiFetch(`/v1/traces/agent/${agentId}?limit=${limit}`);
    if (!res.ok) throw new Error(`Failed to fetch agent traces: ${res.status}`);
    return res.json();
  } catch (error: any) {
    console.error('[API] Error fetching agent traces:', error);
    return { traces: [], count: 0, error: error.message };
  }
}

export async function analyzeScreenshot(imageBase64: string, question: string = 'Analyze this screenshot and suggest improvements', context: string = ''): Promise<any> {
  try {
    const res = await apiFetch('/v1/analyze-screenshot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        image_base64: imageBase64, 
        question, 
        context 
      }),
    });
    if (!res.ok) throw new Error(`Screenshot analysis failed: ${res.status}`);
    return res.json();
  } catch (error: any) {
    console.error('[API] Screenshot analysis error:', error);
    throw error;
  }
}
