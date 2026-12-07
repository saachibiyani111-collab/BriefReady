/**
 * Step 2: one call to the AI, for pointers only.
 * Only the MASKED text leaves the browser (emails, phone numbers and hidden words replaced).
 */
export const MAX_CHARS = 6000;

export type PointResult =
  | { ok: true; pointers: unknown; model: string }
  | { ok: false; reason: string };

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

export async function pointWithAI(masked: string, fetchImpl: typeof fetch = fetch): Promise<PointResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 28_000);
  try {
    const response = await fetchImpl('/api/point', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: masked }),
      signal: controller.signal,
    });
    let data: { pointers?: unknown; model?: string; error?: string } | null = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (response.ok && data && Array.isArray(data.pointers)) {
      return { ok: true, pointers: data.pointers, model: data.model ?? 'AI' };
    }
    return { ok: false, reason: REASONS[data?.error ?? ''] ?? REASONS.upstream };
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    return { ok: false, reason: aborted ? REASONS.timeout : REASONS.offline };
  } finally {
    clearTimeout(timer);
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
