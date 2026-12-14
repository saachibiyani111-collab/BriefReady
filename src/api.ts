/**
 * Step 2: one call to the AI, for pointers only.
 * Only the MASKED text leaves the browser (emails, phone numbers and hidden words replaced).
 */
import type { ChecklistKind, DecisionSlot } from './core/types';

export const MAX_CHARS = 6000;

/** A decision that is still open, with its standard question. Passed along when the client's reply is read. */
export interface Asked {
  decision: DecisionSlot;
  question: string;
}

export interface PointOptions {
  /** The checklist picked for this message. The AI is given that checklist's decisions. */
  kind?: ChecklistKind;
  /** For a reply: the decisions still open. Context only, never quoted, and never the client's earlier words. */
  asked?: Asked[];
}

export type PointResult =
  | { ok: true; pointers: unknown; model: string; ms: number }
  | { ok: false; reason: string; code: string };

/**
 * What the header shows about the AI step. "unknown" shows nothing.
 * "ready" = a key is set but no call has been made yet; "on" = a real call has just succeeded;
 * "limit" = the free allowance is used up for the moment; "trouble" = the last call failed another way.
 */
export type AiState = 'unknown' | 'ready' | 'on' | 'limit' | 'off' | 'trouble';

const REASONS: Record<string, string> = {
  'no-key': 'The AI key is not set on this server.',
  'bad-key': 'The server could not sign in to the AI service.',
  rate: 'The free AI allowance is used up for the moment.',
  timeout: 'The AI took too long to answer.',
  'bad-output': 'The AI answer could not be read.',
  'bad-request': 'The AI service did not accept the request.',
  'too-long': 'The message is longer than 6,000 characters.',
  upstream: 'The AI service is not answering right now.',
  offline: 'This page could not reach its server.',
};

interface Answer {
  pointers?: unknown;
  model?: string;
  error?: string;
  /** Codes only, passed on from the AI service when it failed. Never message text. */
  upstream?: { status?: number; code?: string };
}

export async function pointWithAI(masked: string, options: PointOptions = {}, fetchImpl: typeof fetch = fetch): Promise<PointResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 28_000);
  const started = Date.now();
  try {
    const response = await fetchImpl('/api/point', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: masked,
        ...(options.kind ? { kind: options.kind } : {}),
        ...(options.asked?.length ? { asked: options.asked.filter((a) => a.decision !== 'none') } : {}),
      }),
      signal: controller.signal,
    });
    let data: Answer | null = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (response.ok && data && Array.isArray(data.pointers)) {
      return { ok: true, pointers: data.pointers, model: data.model ?? 'AI', ms: Date.now() - started };
    }
    const code = data?.error && REASONS[data.error] ? data.error : 'upstream';
    const up = data?.upstream;
    const service = up && typeof up.status === 'number' ? ` (service code ${up.status}${up.code ? ` ${up.code}` : ''})` : '';
    return { ok: false, reason: REASONS[code] + service, code };
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    return { ok: false, reason: aborted ? REASONS.timeout : REASONS.offline, code: aborted ? 'timeout' : 'offline' };
  } finally {
    clearTimeout(timer);
  }
}

/** Ask the server one thing: is an AI key set? The answer is yes or no, nothing about the key. */
export async function aiStatus(fetchImpl: typeof fetch = fetch): Promise<AiState> {
  try {
    const response = await fetchImpl('/api/point', { method: 'GET' });
    const data: { ready?: unknown } | null = await response.json();
    return data && typeof data.ready === 'boolean' ? (data.ready ? 'ready' : 'off') : 'unknown';
  } catch {
    return 'unknown';
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the older way */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const done = document.execCommand('copy');
    document.body.removeChild(area);
    return done;
  } catch {
    return false;
  }
}
