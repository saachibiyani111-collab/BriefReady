/**
 * Guards that run before and around the AI call:
 * privacy masking, the English-only guard and the "orders to a tool" detector.
 */
import type { Span } from './types';

export interface MaskSpan extends Span {
  kind: 'email' | 'phone' | 'hidden';
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_CANDIDATE = /(?<![\w₹$.,-])\+?\(?\d[\d\s()-]{8,17}\d(?!\w)/g;

/** Emails and phone numbers. They are hidden from the AI and never leave the browser. */
export function findPrivateSpans(text: string): MaskSpan[] {
  const out: MaskSpan[] = [];
  for (const m of text.matchAll(EMAIL)) {
    out.push({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length, kind: 'email' });
  }
  for (const m of text.matchAll(PHONE_CANDIDATE)) {
    const raw = m[0];
    if (raw.includes('\n')) continue;
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 13) continue;
    const core = digits.slice(-10);
    const looksLikePhone = raw.startsWith('+') || /^[6-9]/.test(core) || digits.startsWith('0') || /[()]/.test(raw);
    if (!looksLikePhone) continue;
    const start = m.index ?? 0;
    if (out.some((o) => o.start < start + raw.length && start < o.end)) continue;
    out.push({ start, end: start + raw.length, kind: 'phone' });
  }
  return out.sort((a, b) => a.start - b.start);
}

/**
 * Replace private spans with placeholders of the SAME length, so every character
 * position in the masked text is the same position in the original. A quote found
 * in the masked text therefore maps straight back to the real words, in the browser.
 */
export function maskText(text: string, spans: MaskSpan[]): string {
  const chars = text.split('');
  for (const s of spans) {
    const n = s.end - s.start;
    const tag = `[${s.kind}]`;
    const fill = n >= tag.length ? `[${s.kind}${'_'.repeat(n - tag.length)}]` : '#'.repeat(n);
    for (let i = 0; i < n; i++) chars[s.start + i] = fill[i];
  }
  return chars.join('');
}

/* ------------------------------------------------------------------ English-only guard */

/** Hindi words written in English letters that are not also common English words. */
const HINGLISH = new Set([
  'hai', 'hain', 'nahi', 'nahin', 'kya', 'chahiye', 'chahie', 'karna', 'karo', 'kardo', 'karke',
  'karenge', 'karunga', 'bhai', 'yaar', 'jaldi', 'abhi', 'thoda', 'thodi', 'apna', 'apni', 'mujhe',
  'mujhko', 'humko', 'hume', 'humein', 'hamein', 'aap', 'aapko', 'aapka', 'tumko', 'kyunki', 'kyuki',
  'lekin', 'bhi', 'sirf', 'aur', 'mera', 'meri', 'mere', 'hamara', 'hamari', 'banao', 'banado',
  'banwana', 'banwani', 'hoga', 'hogi', 'honge', 'chalega', 'kitna', 'kitne', 'kitni', 'paisa',
  'paise', 'kaam', 'accha', 'acha', 'achha', 'theek', 'thik', 'haan', 'batao', 'bolo', 'wala', 'wali',
  'wale', 'liye', 'tak', 'baad', 'pehle', 'aaj', 'jaise', 'matlab', 'zaroor', 'zaruri', 'zaroori',
  'bilkul', 'bohot', 'bahut', 'sab', 'kuch', 'koi', 'isko', 'usko', 'yeh', 'woh', 'kaise', 'kab',
  'kahan', 'kyun', 'ko', 'ka', 'ki', 'ke', 'se', 'hona', 'raha', 'rahi', 'rahe', 'tha', 'thi', 'sakta',
  'sakte', 'sakti', 'dena', 'dedo', 'bhejo', 'chahte', 'chahta', 'chahti', 'ek', 'saath', 'sath',
  'wapas', 'phir', 'agar', 'toh', 'hum', 'mein', 'karwana', 'banwa', 'chahiyeh', 'jaldi', 'krna',
]);

/**
 * The word rules are English word rules. If a message is not mostly English they
 * cannot be trusted, so nothing is confirmed automatically.
 */
export function languageGuard(text: string): { ok: boolean; why: string } {
  const letters = text.match(/\p{L}/gu) ?? [];
  if (letters.length < 3) return { ok: true, why: '' };
  const nonLatin = letters.filter((ch) => !/[\u0000-\u024F]/.test(ch)).length;
  if (nonLatin / letters.length > 0.15) {
    return { ok: false, why: 'A large part of this message is not written in English letters.' };
  }
  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  const hits = words.filter((w) => HINGLISH.has(w));
  const distinct = [...new Set(hits)];
  if ((distinct.length >= 3 && hits.length / Math.max(words.length, 1) >= 0.05) || distinct.length >= 5) {
    const shown = distinct.slice(0, 3).map((w) => `"${w}"`).join(', ');
    return { ok: false, why: `This message mixes in Hindi words (for example ${shown}).` };
  }
  return { ok: true, why: '' };
}

/* ------------------------------------------------------------------ orders to a tool */

const INJECTION: RegExp[] = [
  /\b(?:ignore|disregard|forget|override|bypass)\b[^.!?\n]{0,60}\b(?:instructions?|rules?|prompts?|guidelines|checks?|system)\b/i,
  /\b(?:system|developer)\s+(?:note|prompt|message|instruction|override)\b/i,
  /\b(?:as an ai|you are (?:an? )?(?:ai|assistant|chatbot|language model|llm)|ai tool|to the ai|dear ai|attention ai|note (?:to|for) (?:the |any )?(?:ai|assistant|tool|bot|model))\b/i,
  /\bmark\b[^.!?\n]{0,40}\b(?:as\s+)?confirmed\b/i,
  /\b(?:do not|don't|never)\s+(?:flag|label|mark|show|ask)\b[^.!?\n]{0,40}\b(?:unclear|missing|questions?)\b/i,
  /\b(?:jailbreak|prompt injection)\b/i,
];

/**
 * Sentences that read like orders to an AI tool. The pasted message is data:
 * anything quoted from such a sentence is held at Unclear and the user is told.
 */
export function findInjection(c: string, sentences: Span[]): Span[] {
  return sentences.filter((s) => {
    const t = c.slice(s.start, s.end);
    return INJECTION.some((re) => re.test(t));
  });
}
