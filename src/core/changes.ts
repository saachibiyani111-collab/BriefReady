/**
 * What a reply changed.
 *
 * Two runs of the same checks are compared: the conversation without the reply,
 * and the conversation with it. Nothing here decides anything. It only reports
 * which labels moved, and it quotes the reply words that moved them.
 */
import type { Analysis, DecisionId, DecisionSlot, Item, Pointer, Status } from './types';
import { decisionName } from './catalog';
import { localPointers } from './localPointer';
import { findNegations } from './lexicon';
import { canon, findQuote, normalise, overlaps, splitClauses, splitNegationParts, splitSentences } from './text';

export type ChangeKind = 'settled' | 'two-answers' | 'still-open' | 'reopened' | 'new-detail' | 'moved';

export interface Change {
  decision: DecisionId;
  number: number;
  name: string;
  from: Status;
  to: Status;
  kind: ChangeKind;
  /** The reply's own words for this decision. Never empty: a line with no reply quote is not a change. */
  quotes: Item[];
  /** Earlier words this reply answered. */
  answered: Item[];
  /** One plain line saying what happened. The reply's own words are in `quotes`. */
  text: string;
  /** For a line that is still open: the check that held it. */
  why: string;
  /** The questions that were waiting for this answer, and that the reply settled. */
  settles: string[];
  /** For a line that is still open: what there is to ask now. */
  stillToAsk: string[];
}

export interface ChangeList {
  /** Which message this is about. */
  part: number;
  verdictBefore: string;
  verdictAfter: string;
  verdictMoved: boolean;
  counterBefore: string;
  counterAfter: string;
  changes: Change[];
  /** Pointers made for this reply whose words are not in it. */
  blocked: number;
  /** Decisions that were open before the reply and that the reply says nothing about. */
  untouched: { decision: DecisionId; name: string; status: Status }[];
}

const STATUS: Record<Status, string> = { confirmed: 'Confirmed', unclear: 'Unclear', missing: 'Missing', 'not-checked': 'Not checked' };
export const statusWord = (s: Status): string => STATUS[s];

/** `before` is the conversation up to the reply, `after` includes it. `part` is the reply's index. */
export function replyChanges(before: Analysis, after: Analysis, part: number): ChangeList {
  const changes: Change[] = [];
  const untouched: ChangeList['untouched'] = [];
  for (const d of after.decisions) {
    const was = before.decisions.find((x) => x.id === d.id);
    const from: Status = was?.status ?? 'missing';
    const quotes = d.items.filter((i) => i.part === part);
    const name = decisionName(d.id, after.kind);
    if (!quotes.length) {
      if (from !== 'confirmed') untouched.push({ decision: d.id, name, status: d.status });
      continue;
    }
    const answered = d.items.filter((i) => i.part < part && i.answered && !was?.items.find((x) => x.id === i.id)?.answered);
    const twoAnswers = quotes.some((q) => q.reasons.some((r) => r.kind === 'conflict' && r.ask)) || Boolean(d.items.some((i) => i.part < part && i.reasons.some((r) => r.kind === 'conflict' && r.ask) && !was?.items.find((x) => x.id === i.id)?.reasons.some((r) => r.kind === 'conflict' && r.ask)));
    let kind: ChangeKind;
    let text: string;
    let why = '';
    if (twoAnswers) {
      kind = 'two-answers';
      text = 'The reply does not agree with an earlier message. Both answers are shown side by side, and this stays Unclear until one is picked.';
    } else if (d.status === 'confirmed' && from !== 'confirmed') {
      kind = 'settled';
      text = 'Settled by the reply.';
    } else if (d.status === 'confirmed') {
      kind = 'new-detail';
      text = 'Already confirmed. The reply adds to it.';
    } else if (d.status === 'unclear' && from === 'confirmed') {
      // A reply can only ever make a label more cautious. Here it did.
      kind = 'reopened';
      text = 'This was Confirmed. The reply brings it up again without settling it, so it is open again.';
      why = quotes.flatMap((q) => q.reasons)[0]?.text ?? d.note;
    } else if (d.status === 'unclear') {
      kind = 'still-open';
      text = quotes.some((q) => q.suggestion)
        ? 'The reply mentions this, but the AI did not read it. A keyword match confirms nothing.'
        : 'The reply speaks to this, but not clearly enough to settle it.';
      why = quotes.flatMap((q) => q.reasons)[0]?.text ?? d.note;
    } else {
      kind = 'moved';
      text = 'The reply mentions this.';
    }
    // Each answer is tied to the question it settles: the questions that were open for this decision before the reply.
    const askedBefore = before.questions.filter((q) => q.decision === d.id && q.kind !== 'assumed').map((q) => q.text);
    const askedNow = after.questions.filter((q) => q.decision === d.id && q.kind !== 'assumed').map((q) => q.text);
    const settles = d.status === 'confirmed' ? askedBefore.filter((q) => !askedNow.includes(q)) : [];
    const stillToAsk = d.status === 'confirmed' ? [] : askedNow;
    changes.push({ decision: d.id, number: d.number, name, from, to: d.status, kind, quotes, answered, text, why, settles, stillToAsk });
  }
  return {
    part,
    verdictBefore: before.verdict.headline,
    verdictAfter: after.verdict.headline,
    verdictMoved: before.verdict.headline !== after.verdict.headline,
    counterBefore: before.counter,
    counterAfter: after.counter,
    changes,
    blocked: after.blocked.filter((b) => b.part === part).length,
    untouched,
  };
}

/* ------------------------------------------------------------------ mid-project scope-creep check */

export interface ScopeItem {
  id: string;
  decision: DecisionSlot;
  quote: string;
  start: number;
  end: number;
  status: 'new-scope' | 'in-scope';
  previouslyRuledOut: boolean;
  matchedOriginal?: string;
}

export interface ScopeCreepReport {
  items: ScopeItem[];
  newRequests: ScopeItem[];
  inScope: ScopeItem[];
}

const SCOPE_DECISIONS = new Set<DecisionSlot>(['what', 'pages', 'features', 'platforms', 'accounts', 'formats', 'usage']);
const SCOPE_STOP = new Set([
  'the', 'a', 'an', 'and', 'or', 'also', 'please', 'can', 'you', 'we', 'i', 'need', 'want', 'add', 'include',
  'make', 'build', 'create', 'new', 'one', 'page', 'pages', 'feature', 'features', 'section', 'with', 'for', 'to',
  'chahiye', 'paise', 'karo', 'kardo', 'bhi', 'ek', 'aur', 'पाहिजे', 'जोडा',
]);

const stem = (w: string): string => (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
const scopeWords = (s: string): string[] =>
  (s.toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu) ?? [])
    .map(stem)
    .filter((w) => w.length >= 2 && !SCOPE_STOP.has(w));

/**
 * Compare a mid-project client message against the original Confirmed brief.
 * Every flagged item is sliced verbatim from `message` — never rewritten or invented.
 */
export function checkScopeCreep(original: Analysis, message: string, aiPointers?: Pointer[]): ScopeCreepReport {
  const c = canon(message);
  const hay = normalise(message);
  const candidates: { decision: DecisionSlot; start: number; end: number; quote: string }[] = [];
  const addCandidate = (decision: DecisionSlot, start: number, end: number) => {
    while (start < end && /\s/.test(message[start])) start++;
    while (end > start && /[\s.,;:!?]/.test(message[end - 1])) end--;
    if (end <= start) return;
    const quote = message.slice(start, end);
    if (!scopeWords(quote).length) return;
    const overlapping = candidates.filter((x) => overlaps(x, { start, end }));
    if (overlapping.length) {
      // Prefer the longer span when one strictly encompasses the other (e.g. "Gallery page" over "Gallery").
      if (overlapping.every((x) => start <= x.start && x.end <= end && end - start > x.end - x.start)) {
        for (const x of overlapping) candidates.splice(candidates.indexOf(x), 1);
      } else {
        return;
      }
    }
    candidates.push({ decision, start, end, quote });
  };

  const ptrs = [...(aiPointers ?? []), ...localPointers(message, original.kind)];
  for (const p of ptrs) {
    if (!SCOPE_DECISIONS.has(p.decision)) continue;
    for (const hit of findQuote(hay, p.quote)) {
      addCandidate(p.decision, hit.start, hit.end);
    }
  }

  // Also capture explicit "add X" / "also X" / "include X" requests in clauses when not covered by keywords.
  const ADD_PHRASE = /(?:^|\b(?:please|also|can\s+you(?:\s+also)?|could\s+you(?:\s+also)?|we\s+(?:also\s+)?(?:need|want)|i\s+(?:also\s+)?(?:need|want)|add|include|ek)\s+)(?:(?:a|an|the)\s+)?([^.!?\n,;]+?)(?=$|[.!?\n,;]|(?:\s+(?:too|as\s+well|please|bhi)\b))/giu;
  for (const s of splitSentences(c)) {
    for (const cl of splitClauses(c, s)) {
      for (const part of splitNegationParts(c, cl)) {
        if (findNegations(c, part).length > 0) continue;
        const seg = c.slice(part.start, part.end);
        // Split comma/and-separated requested nouns inside an add/need phrase
        for (const m of seg.matchAll(ADD_PHRASE)) {
          const phrase = m[1];
          if (!phrase || phrase.trim().length < 3) continue;
          const base = part.start + (m.index ?? 0) + m[0].indexOf(phrase);
          for (const piece of phrase.split(/\s*(?:,|&|\band\b|\baur\b|\bआणि\b)\s*/i)) {
            const pTrim = piece.trim().replace(/^(?:a|an|the|new|some)\s+/i, '');
            if (pTrim.length < 3) continue;
            const at = seg.indexOf(pTrim, Math.max(0, base - part.start));
            if (at >= 0) {
              const spanStart = part.start + at;
              const spanEnd = spanStart + pTrim.length;
              if (!candidates.some((x) => overlaps(x, { start: spanStart, end: spanEnd }))) {
                const dec: DecisionSlot = /\bpages?\b/i.test(pTrim) ? 'pages' : 'features';
                addCandidate(dec, spanStart, spanEnd);
              }
            }
          }
        }
      }
    }
  }

  // Also catch standalone named pages like "Gallery page" or "FAQ page" not covered yet.
  for (const m of c.matchAll(/(?<![\p{L}\p{N}])([A-Za-z][\w-]*(?:\s+[A-Za-z][\w-]*)?\s+pages?)(?![\p{L}\p{N}])/giu)) {
    const start = m.index ?? 0;
    const end = start + m[0].length;
    if (findNegations(c, { start: Math.max(0, start - 20), end }).length === 0) {
      addCandidate('pages', start, end);
    }
  }

  const confirmedOriginal = original.items.filter(
    (i) => i.label === 'confirmed' && !i.suggestion && !i.ruledOut && !i.answered && !i.setAside && SCOPE_DECISIONS.has(i.decision),
  );
  const ruledOutOriginal = original.items.filter((i) => i.ruledOut || (i.decision === 'none' && i.limit && !i.setAside));

  const items: ScopeItem[] = candidates
    .sort((a, b) => a.start - b.start)
    .map((cand) => {
      const cw = scopeWords(cand.quote);
      const match = confirmedOriginal.find((orig) => {
        const ow = new Set(scopeWords(orig.quote));
        return cw.length > 0 && cw.every((w) => ow.has(w));
      });
      const ruled = ruledOutOriginal.some((orig) => {
        const ow = new Set(scopeWords(orig.quote));
        return cw.length > 0 && cw.every((w) => ow.has(w));
      });
      return {
        id: `scope:${cand.start}:${cand.end}`,
        decision: cand.decision,
        quote: cand.quote,
        start: cand.start,
        end: cand.end,
        status: match ? 'in-scope' : 'new-scope',
        previouslyRuledOut: ruled && !match,
        matchedOriginal: match?.quote,
      };
    });

  return {
    items,
    newRequests: items.filter((i) => i.status === 'new-scope'),
    inScope: items.filter((i) => i.status === 'in-scope'),
  };
}
