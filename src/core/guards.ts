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

/* ------------------------------------------------------------------ the language guard */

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
  'nhi', 'shayad', 'shaayad', 'chaiye', 'jisme', 'jismein', 'hoon', 'wagairah', 'wagera', 'vagera', 'banani', 'dijiye',
  'kijiye', 'humare', 'hamare', 'aapke', 'iske', 'uske', 'zyada', 'jyada', 'rupaye', 'hazaar', 'hazar', 'hafte', 'mahine',
  'parso', 'agle', 'dukan', 'naya', 'nayi', 'lagbhag', 'karib', 'dekhte', 'dekhenge', 'lagega', 'banega', 'banegi', 'milega',
  'hoga', 'chalu', 'shuru', 'poora', 'filhal', 'zarurat', 'jarurat', 'bhej', 'bhejna', 'rakho', 'rakhna', 'dalo',
  // Every word the Hindi caution lists turn on, so that one of them alone is enough to switch those lists on.
  'kal', 'bina', 'badhiya', 'badiya', 'sasta', 'sasti', 'saste', 'turant', 'fatafat', 'phatafat', 'zabardast', 'jabardast',
  'sundar', 'hatke', 'kaafi', 'saare', 'sabhi', 'takriban', 'kareeb', 'dino', 'dinon', 'hafta', 'mahina', 'saal',
  'pakka', 'dekh', 'batata', 'batati', 'bata', 'dunga', 'dungi', 'denge', 'karunga', 'karungi', 'lage', 'marzi', 'ityadi',
  'waghera', 'vagairah', 'wagaira', 'mehenga', 'mehnga', 'aaspaas', 'paas', 'hazaar', 'hajar', 'narso', 'somvar', 'itwar',
  'andar', 'upar',
]);

/**
 * Hindi words that are also English words or common short forms ("a mere 5 pages", "iPhone SE", "a koi pond").
 * One of these alone does not make a message Hinglish. Two Hindi words together do.
 */
const ALSO_ENGLISH = new Set(['hum', 'mere', 'bolo', 'koi', 'ko', 'se', 'sab', 'ek', 'ka', 'ki', 'tha', 'agar', 'tak', 'kab', 'raha', 'saal', 'paas', 'bata', 'lage', 'dekh', 'bhi', 'toh']);



export interface Language {
  /** False when the word rules cannot read the message at all. Then nothing is confirmed automatically. */
  ok: boolean;
  why: string;
  /** Hindi words in English letters ("website chahiye, blog nahi") or Devanagari Hindi/Marathi. The Hindi/Marathi word lists are switched on. */
  hinglish: boolean;
  /** True when Devanagari script (Hindi/Marathi) was noticed. */
  devanagari?: boolean;
  /** The Hindi/Marathi words that were noticed, for the note shown to the user. */
  words: string[];
}

/**
 * The word rules read English, Hindi written in English letters (Hinglish), and Devanagari Hindi/Marathi.
 * A message in another script (Tamil, Arabic, etc.) cannot be read by them, so nothing in it is confirmed automatically.
 *
 * `englishOnly` is how the tool worked until 9 December 2026: a Hinglish or Devanagari message was held back whole.
 * It is kept so that anyone can compare the old behaviour with the new one.
 */
export function languageGuard(text: string, englishOnly = false): Language {
  const letters = text.match(/\p{L}/gu) ?? [];
  if (letters.length < 3) return { ok: true, why: '', hinglish: false, devanagari: false, words: [] };
  const nonLatin = letters.filter((ch) => !/[\u0000-\u024F]/.test(ch)).length;
  const unsupported = letters.filter((ch) => !/[\u0000-\u024F\u0900-\u097F]/.test(ch)).length;
  if (englishOnly && nonLatin / letters.length > 0.15) {
    return { ok: false, why: 'A large part of this message is not written in English letters.', hinglish: false, devanagari: false, words: [] };
  }
  if (!englishOnly && unsupported / letters.length > 0.15) {
    return { ok: false, why: 'A large part of this message is not written in English or Devanagari letters.', hinglish: false, devanagari: false, words: [] };
  }
  const devaWords = text.match(/[\u0900-\u097F]+/g) ?? [];
  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  const hits = words.filter((w) => HINGLISH.has(w));
  const latinDistinct = [...new Set(hits)];
  const devaDistinct = [...new Set(devaWords)];
  // Two Hindi words switch the Hindi lists on. So does one, unless it is also an English word. Devanagari always switches them on.
  const hinglish = devaDistinct.length > 0 || latinDistinct.length >= 2 || latinDistinct.some((w) => !ALSO_ENGLISH.has(w));
  const distinct = [...new Set([...devaDistinct, ...latinDistinct])];
  if (englishOnly && ((latinDistinct.length >= 3 && hits.length / Math.max(words.length, 1) >= 0.05) || latinDistinct.length >= 5)) {
    const shown = latinDistinct.slice(0, 3).map((w) => `"${w}"`).join(', ');
    return { ok: false, why: `This message mixes in Hindi words (for example ${shown}).`, hinglish: false, devanagari: false, words: latinDistinct };
  }
  return { ok: true, why: '', hinglish: hinglish && !englishOnly, devanagari: devaDistinct.length > 0 && !englishOnly, words: distinct };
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
