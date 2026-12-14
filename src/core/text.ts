/**
 * Text plumbing: position-safe cleaning, quote matching, sentences and clauses.
 *
 * Everything here keeps character positions exact, because every label in the
 * product must map back to the exact characters of the client's message.
 */
import type { Span } from './types';

/**
 * Hindi written in English letters ("blog nahi chahiye") needs its own word lists. They are switched on
 * only while a message that mixes in Hindi words is being checked, so they can never change how an
 * English message is read. analyze() sets the switch at its start and clears it at its end.
 */
let hinglish = false;
export const setHinglish = (on: boolean): void => {
  hinglish = on;
};
export const hinglishOn = (): boolean => hinglish;

/** Characters replaced one-for-one, so positions never move. */
const SAME_LENGTH: Record<string, string> = {
  // single quotes and apostrophes
  '\u2018': "'", '\u2019': "'", '\u201A': "'", '\u201B': "'", '\u00B4': "'", '`': "'",
  // double quotes
  '\u201C': '"', '\u201D': '"', '\u201E': '"', '\u201F': '"', '\u00AB': '"', '\u00BB': '"',
  // dashes
  '\u2013': '-', '\u2014': '-', '\u2212': '-', '\u2011': '-',
  // spaces that are not the plain space
  '\u00A0': ' ', '\u2009': ' ', '\u202F': ' ', '\u200B': ' ', '\t': ' ', '\r': ' ',
};

/**
 * A cleaned copy with the SAME length as the input: curly quotes become straight,
 * long dashes become "-", odd spaces become " ". Index i means the same character
 * in both strings, so rules can run on the clean copy and point at the original.
 */
export function canon(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    out += SAME_LENGTH[ch] ?? ch;
  }
  return out;
}

export interface Normalised {
  norm: string;
  /** map[k] = index in the original text of the character behind norm[k]. */
  map: number[];
}

/**
 * Normal form used ONLY for finding a quote: lower case, runs of white space
 * collapsed to one space, quote marks and dashes unified. Words are never changed.
 */
export function normalise(text: string): Normalised {
  const c = canon(text);
  let norm = '';
  const map: number[] = [];
  let lastWasSpace = true;
  for (let i = 0; i < c.length; i++) {
    const ch = c[i];
    if (/\s/.test(ch)) {
      if (!lastWasSpace) {
        norm += ' ';
        map.push(i);
        lastWasSpace = true;
      }
      continue;
    }
    const low = ch === '\u2026' ? '...' : ch.toLowerCase();
    for (let k = 0; k < low.length; k++) {
      norm += low[k];
      map.push(i);
    }
    lastWasSpace = false;
  }
  if (norm.endsWith(' ')) {
    norm = norm.slice(0, -1);
    map.pop();
  }
  return { norm, map };
}

const isWordChar = (ch: string | undefined): boolean => ch !== undefined && /[\p{L}\p{N}\p{M}]/u.test(ch);

/** A match may not start or end in the middle of a word ("log" must not match inside "blog"). */
function wholeWords(s: string, a: number, b: number): boolean {
  const cutsStart = isWordChar(s[a - 1]) && isWordChar(s[a]);
  const cutsEnd = isWordChar(s[b - 1]) && isWordChar(s[b]);
  return !cutsStart && !cutsEnd;
}

function quoteVariants(quote: string): string[] {
  const v1 = normalise(quote).norm;
  const v2 = v1.replace(/^["'(\[]+/, '').replace(/["')\]]+$/, '').trim();
  const v3 = v2.replace(/^[.,;:!?\s]+/, '').replace(/[.,;:!?\s]+$/, '');
  return [...new Set([v1, v2, v3])].filter((v) => v.length >= 2 && /[\p{L}\p{N}]/u.test(v));
}

/**
 * Check 1. Find a quote in the message. Returns every place it occurs, as spans
 * in the original text. Empty array = the words are not there = the claim is blocked.
 */
export function findQuote(hay: Normalised, quote: string): Span[] {
  for (const q of quoteVariants(quote)) {
    const hits: Span[] = [];
    let from = 0;
    for (;;) {
      const at = hay.norm.indexOf(q, from);
      if (at < 0) break;
      const end = at + q.length;
      if (wholeWords(hay.norm, at, end)) {
        hits.push({ start: hay.map[at], end: hay.map[end - 1] + 1 });
      }
      from = at + 1;
    }
    if (hits.length) return hits;
  }
  return [];
}

/** Words that end in a dot without ending a sentence. */
const ABBREVIATIONS = new Set([
  'rs', 'mr', 'mrs', 'ms', 'dr', 'no', 'nos', 'approx', 'eg', 'ie', 'vs', 'inc', 'ltd', 'pvt',
  'st', 'jr', 'sr', 'prof', 'fig', 'est', 'min', 'max', 'tel', 'ph', 'mob', 'dept', 'govt', 'co',
]);

/**
 * Split into sentences. When unsure, this MERGES rather than splits: a longer
 * sentence spreads caution words over more items, which is the safe direction.
 * `c` must be the canon() copy.
 */
export function splitSentences(c: string): Span[] {
  const out: Span[] = [];
  let start = 0;
  const push = (end: number) => {
    let s = start;
    let e = end;
    while (s < e && /\s/.test(c[s])) s++;
    while (e > s && /\s/.test(c[e - 1])) e--;
    if (e > s) out.push({ start: s, end: e });
    start = end;
  };
  let i = 0;
  while (i < c.length) {
    const ch = c[i];
    if (ch === '\n') {
      let j = i;
      let newlines = 0;
      while (j < c.length && /\s/.test(c[j])) {
        if (c[j] === '\n') newlines++;
        j++;
      }
      let p = i - 1;
      while (p >= start && /\s/.test(c[p])) p--;
      const prev = p >= start ? c[p] : '';
      const next = j < c.length ? c[j] : '';
      // A single line break before a lower-case word is a wrapped line, not a new sentence.
      const wrapped = newlines === 1 && /[a-z]/.test(next) && prev !== '' && !/[.!?:;।॥]/.test(prev);
      if (!wrapped) push(i);
      i = j;
      continue;
    }
    if (ch === '.' || ch === '!' || ch === '?' || ch === '।' || ch === '॥') {
      let j = i;
      while (j < c.length && /[.!?।॥]/.test(c[j])) j++;
      const run = j - i;
      while (j < c.length && /["')\]]/.test(c[j])) j++;
      const atEnd = j >= c.length;
      if (atEnd || /\s/.test(c[j])) {
        let boundary = true;
        if (ch === '.' && run === 1) {
          let t = i - 1;
          while (t >= 0 && isWordChar(c[t])) t--;
          const token = c.slice(t + 1, i).toLowerCase();
          let n = j;
          while (n < c.length && c[n] === ' ') n++;
          const nextCh = n < c.length ? c[n] : '';
          const lineEnds = nextCh === '' || nextCh === '\n';
          if (token === 'etc') boundary = lineEnds || /[A-Z]/.test(nextCh);
          else if (ABBREVIATIONS.has(token) && !lineEnds) boundary = false;
          else if (token.length === 1 && /[a-z]/i.test(token) && !lineEnds) boundary = false;
        }
        if (boundary) {
          push(j);
          i = j;
          continue;
        }
      }
      i = j;
      continue;
    }
    i++;
  }
  push(c.length);
  return out;
}

const CONNECTOR = /(?<![\p{L}\p{N}])(?:but|however|although|though|because|whereas)(?![\p{L}\p{N}])/giu;
const LEADING_JOINER = /^[\s,;-]*(?:(?:but|however|although|though|because|whereas|and|or|also|then)[\s,]+)*/i;
// Hinglish & Devanagari: "lekin", "magar", "लेकिन", "पण" are "but"; "kyunki" is "because". ("par" is left out here because it is also "on".)
const CONNECTOR_HI = /(?<![\p{L}\p{N}\p{M}])(?:but|however|although|though|because|whereas|lekin|magar|parantu|kyunki|kyuki|kyonki|warna|varna|लेकिन|मगर|परंतु|पण|कारण|क्योंकि)(?![\p{L}\p{N}\p{M}])/giu;
const LEADING_JOINER_HI = /^[\s,;-]*(?:(?:but|however|although|though|because|whereas|and|or|also|then|lekin|magar|parantu|kyunki|kyuki|kyonki|warna|varna|aur|ya|phir|fir|toh|bas|haan|han|ji|acha|accha|achha|ok|okay|लेकिन|मगर|परंतु|पण|और|आणि|किंवा|या|तो|हां|हाँ|जी|अच्छा)(?![\p{L}\p{N}\p{M}])[\s,]+)*/iu;

/**
 * Split one sentence into clauses. A clause ends at ";", at a spaced dash, or
 * before but / however / although / though / because / whereas.
 * Commas and "and" do NOT split: "Blog, we don't need" must stay one clause.
 */
export function splitClauses(c: string, sentence: Span): Span[] {
  const text = c.slice(sentence.start, sentence.end);
  const cuts: number[] = [];
  for (const m of text.matchAll(hinglish ? CONNECTOR_HI : CONNECTOR)) {
    if (m.index !== undefined && m.index > 0) cuts.push(m.index);
  }
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ';') cuts.push(i + 1);
    else if (text[i] === '-' && text[i - 1] === ' ' && text[i + 1] === ' ') cuts.push(i);
  }
  cuts.sort((a, b) => a - b);
  const out: Span[] = [];
  let from = 0;
  for (const cut of [...cuts, text.length]) {
    if (cut <= from) continue;
    const piece = text.slice(from, cut).replace(hinglish ? LEADING_JOINER_HI : LEADING_JOINER, '');
    const hasWords = /[\p{L}\p{N}]/u.test(piece);
    if (!hasWords) {
      // An empty piece (for example a trailing "though.") joins its neighbour.
      if (out.length) {
        out[out.length - 1].end = sentence.start + cut;
        from = cut;
      }
      continue;
    }
    out.push({ start: sentence.start + from, end: sentence.start + cut });
    from = cut;
  }
  if (!out.length) return [{ ...sentence }];
  out[out.length - 1].end = sentence.end;
  return out;
}

/**
 * Split a clause at commas (never inside a number such as 25,000).
 * Used only to decide how far a hedge word reaches; negation never uses it.
 */
export function splitSegments(c: string, clause: Span): Span[] {
  const out: Span[] = [];
  let from = clause.start;
  for (let i = clause.start; i < clause.end; i++) {
    if (c[i] === ',' && /\s/.test(c[i + 1] ?? ' ')) {
      if (/[\p{L}\p{N}]/u.test(c.slice(from, i))) {
        out.push({ start: from, end: i + 1 });
        from = i + 1;
      }
    }
  }
  if (from < clause.end) {
    if (out.length && !/[\p{L}\p{N}]/u.test(c.slice(from, clause.end))) out[out.length - 1].end = clause.end;
    else out.push({ start: from, end: clause.end });
  }
  return out.length ? out : [{ ...clause }];
}

/**
 * Split a clause for negation/removal scoping: at commas (via splitSegments) and at positive
 * conjunction turns ("Skip the blog and add a Gallery page", "Blog nahi chahiye aur gallery chahiye"),
 * while never splitting "Do not add a blog" or "Blog aur login nahi chahiye".
 */
export function splitNegationParts(c: string, clause: Span): Span[] {
  const segs = splitSegments(c, clause);
  const out: Span[] = [];
  const ADD_RE = /(?<![\p{L}\p{N}\p{M}])(?:(?:and|also|aur|और|आणि)\s+)?(?=(?:add|include|keep|put|make|build|create|need|want|chahiye|chahie|chaiye|rakhna|rakho|dalna|dalo|lagana|lagao|पाहिजे|करा|ठेवा|जोडा)(?![\p{L}\p{N}\p{M}]))/giu;
  const NOT_BEFORE_ADD = /(?:do\s+not|don't|dont|did\s+not|didn't|never|not|no|without|avoid|skip|to|nahi|nahin|nhi|mat|नाही|नहीं|नको|मत)\s*$/iu;
  const POST_NEG_CONJ = /(?<![\p{L}\p{N}\p{M}])(?:nahi|nahin|nhi|nahee|mat|chahiye|chahie|chaiye|rakho|rakhna|karo|karna|dalo|dalna|hai|hain|नको|नाही|नहीं|पाहिजे|करा|ठेवा|skip|avoid|without|cancelled|dropped)\s+(?=(?:par|aur|ani|आणि|पण|पर|और)(?![\p{L}\p{N}\p{M}]))/giu;

  for (const seg of segs) {
    const text = c.slice(seg.start, seg.end);
    const cuts: number[] = [];
    for (const m of text.matchAll(ADD_RE)) {
      const idx = m.index ?? 0;
      if (idx === 0) continue;
      // Only split at bare "add" or "and add..." when what precedes it is NOT a negation verb ("Do not add...").
      const matchText = m[0];
      const before = text.slice(0, idx);
      if (matchText.trim().length > 0) {
        // Starts with "and/also/aur ..." before the positive verb: split before "and/also/aur" unless preceded by "no/without".
        if (!/(?:not|never|no|without|nahi|mat)\s*$/iu.test(before) && /[\p{L}\p{N}\p{M}]/u.test(before)) {
          cuts.push(idx);
        }
      } else {
        // Zero-width lookahead right before "add/include/..." (no "and/aur"): split if preceded by a word and NOT "Do not"/"don't"/etc.
        if (/\s$/.test(before) && /[\p{L}\p{N}\p{M}]/u.test(before) && !NOT_BEFORE_ADD.test(before)) {
          const afterWord = text.slice(idx).match(/^\S+/)?.[0] ?? '';
          if (/^(?:add|include|keep|put|chahiye|rakho|पाहिजे)$/iu.test(afterWord)) cuts.push(idx);
        }
      }
    }
    for (const m of text.matchAll(POST_NEG_CONJ)) {
      const idx = (m.index ?? 0) + m[0].length;
      if (idx > 0 && idx < text.length) cuts.push(idx);
    }
    const sorted = [...new Set(cuts)].sort((a, b) => a - b);
    let from = 0;
    for (const cut of [...sorted, text.length]) {
      if (cut <= from) continue;
      if (/[\p{L}\p{N}\p{M}]/u.test(text.slice(from, cut))) {
        out.push({ start: seg.start + from, end: seg.start + cut });
        from = cut;
      }
    }
    if (from < text.length && out.length) out[out.length - 1].end = seg.end;
    else if (from === 0) out.push(seg);
  }
  return out.length ? out : [{ ...clause }];
}

export function stripJoiner(clause: string): string {
  return clause.replace(hinglish ? LEADING_JOINER_HI : LEADING_JOINER, '');
}

export function wordsOf(s: string): string[] {
  return (s.toLowerCase().match(/[\p{L}\p{N}\p{M}']+/gu) ?? []).map((w) => w.replace(/^'+|'+$/g, '')).filter(Boolean);
}

export const overlaps = (a: Span, b: Span): boolean => a.start < b.end && b.start < a.end;
export const contains = (outer: Span, inner: Span): boolean => outer.start <= inner.start && inner.end <= outer.end;

/** Shorten a quote for display inside a sentence, never changing its words. */
export function clip(s: string, max = 90): string {
  const flat = s.replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : flat.slice(0, max - 1).trimEnd() + '…';
}
