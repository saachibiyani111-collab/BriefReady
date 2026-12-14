/**
 * Scoring for the test set. The same function scores a live AI run, a recorded run
 * and the keyword-only baseline, so the three numbers always mean the same thing.
 */
import { analyze, sanitisePointers } from '../core/analyze';
import { detectKind } from '../core/catalog';
import { clientWords } from '../core/chat';
import { localPointers } from '../core/localPointer';
import { canon } from '../core/text';
import type { ChecklistKind, DecisionId, Pointer } from '../core/types';
import { CASES, type EvalCase } from './cases';

/** What the AI returned for one request, kept so that anyone can re-score the run. */
export interface RecordedCase {
  id: string;
  ok: boolean;
  pointers: Pointer[];
  error?: string;
  /** Which model answered this request. The server may fall back to another model when one has no allowance left. */
  model?: string;
}

export interface RecordedRun {
  ranAt: string;
  model: string;
  cases: RecordedCase[];
  /**
   * The counts as they stood when the run was recorded. They are frozen: if a word rule is fixed later,
   * the re-scored numbers are shown as a second row beside these, never in place of them.
   */
  first?: Totals;
}

export interface CaseScore {
  id: string;
  type: EvalCase['type'];
  /** The checklist the request was scored against. */
  kind: ChecklistKind;
  /** Decisions the tool confirmed. */
  confirmed: DecisionId[];
  /** Confirmed by the tool, but not settled by the message. The number that matters most. */
  wrong: DecisionId[];
  /** Settled by the message, but not confirmed by the tool. */
  heldBack: DecisionId[];
  vagueTotal: number;
  vagueCaught: number;
  vagueMissed: string[];
  blocked: number;
  verdict: string;
  /** A pasted chat: who the tool took to be the client, and whether that is who we labelled. */
  client?: string;
  clientRight?: boolean;
  /** A pasted chat: labelled phrases of the other person that ended up inside a quote. Must be empty. */
  quotedOther?: string[];
}

export interface Totals {
  cases: number;
  confirmed: number;
  wrong: number;
  settled: number;
  heldBack: number;
  vagueTotal: number;
  vagueCaught: number;
  blocked: number;
}

/**
 * How the checklist was picked on 7 December 2026, for the three requests of set 1 that are not websites:
 * the general list of five, unless a pointer named a decision only the website list had.
 */
const WEBSITE_ONLY_THEN = ['pages', 'features', 'design', 'revisions', 'hosting'];
const kindOnTheDay = (pointers: unknown): ChecklistKind =>
  sanitisePointers(pointers).some((p) => WEBSITE_ONLY_THEN.includes(p.decision)) ? 'website' : 'general';

export interface ScoreOptions {
  /** Switch the Round 2 English-only guard back on, to show what it did to a Hinglish message. */
  englishOnly?: boolean;
}

export function scoreCase(c: EvalCase, pointers: unknown, options: ScoreOptions = {}): CaseScore {
  // The baseline treats keyword pointers as if the AI had sent them, so the two columns compare like with like.
  const a = analyze({ text: c.text, pointers, mode: 'ai', kind: c.before ? kindOnTheDay(pointers) : c.kind, englishOnly: options.englishOnly });
  const chat = a.parts[0].chat;
  const inQuote = (phrase: string): boolean => {
    let at = c.text.indexOf(phrase);
    while (at >= 0) {
      const end = at + phrase.length;
      // Only where the OTHER person wrote it: the client may use the same words in a line of their own.
      const theirs = a.outside.some((o) => o.start <= at && end <= o.end);
      if (theirs && [...a.items, ...a.wording].some((i) => i.start < end && at < i.end)) return true;
      at = c.text.indexOf(phrase, at + 1);
    }
    return false;
  };
  const confirmed = a.decisions.filter((d) => d.status === 'confirmed').map((d) => d.id);
  const flagged = [...a.items, ...a.wording].filter((i) => i.label === 'unclear');
  const vagueMissed: string[] = [];
  for (const phrase of c.vague) {
    const at = c.text.indexOf(phrase);
    const end = at + phrase.length;
    // Caught = an Unclear item sits on the phrase, or an Unclear item in the same sentence
    // gives a word from the phrase as its reason ("we will get back to you" holding back "a dark theme").
    const caught =
      at >= 0 &&
      flagged.some(
        (i) =>
          (i.start < end && at < i.end) ||
          (i.sentence.start < end && at < i.sentence.end && i.reasons.some((r) => r.word.length > 1 && phrase.toLowerCase().includes(r.word.toLowerCase()))),
      );
    if (!caught) vagueMissed.push(phrase);
  }
  return {
    id: c.id,
    type: c.type,
    kind: a.kind,
    ...(c.client !== undefined ? { client: chat?.client ?? '', clientRight: chat?.client === c.client } : {}),
    ...(c.other ? { quotedOther: c.other.filter(inQuote) } : {}),
    confirmed,
    wrong: confirmed.filter((d) => !c.settled.includes(d)),
    heldBack: c.settled.filter((d) => !confirmed.includes(d)),
    vagueTotal: c.vague.length,
    vagueCaught: c.vague.length - vagueMissed.length,
    vagueMissed,
    blocked: a.blocked.length,
    verdict: a.verdict.headline,
  };
}

export function totals(scores: CaseScore[], settledOf: (id: string) => number): Totals {
  return {
    cases: scores.length,
    confirmed: scores.reduce((n, s) => n + s.confirmed.length, 0),
    wrong: scores.reduce((n, s) => n + s.wrong.length, 0),
    settled: scores.reduce((n, s) => n + settledOf(s.id), 0),
    heldBack: scores.reduce((n, s) => n + s.heldBack.length, 0),
    vagueTotal: scores.reduce((n, s) => n + s.vagueTotal, 0),
    vagueCaught: scores.reduce((n, s) => n + s.vagueCaught, 0),
    blocked: scores.reduce((n, s) => n + s.blocked, 0),
  };
}

const settledIn = (cases: EvalCase[]) => (id: string): number => cases.find((c) => c.id === id)?.settled.length ?? 0;

/** The checklist the product would pick for a request: from the client's own words, as the checker does. */
export const kindFor = (c: EvalCase): ChecklistKind => c.kind ?? detectKind(canon(clientWords(c.text)));

/** Keyword pointers only: what the product can do with no AI at all. */
export function scoreBaseline(cases: EvalCase[] = CASES, options: ScoreOptions = {}): { scores: CaseScore[]; totals: Totals } {
  const scores = cases.map((c) =>
    // The first set is scored exactly as it always was. Newer requests go the way the checker sends them:
    // only the client's own words, and the checklist those words pick.
    scoreCase(c, cases === CASES ? localPointers(c.text, c.before ? 'website' : c.kind) : localPointers(clientWords(c.text), kindFor(c)), options),
  );
  return { scores, totals: totals(scores, settledIn(cases)) };
}

/** Re-score a recorded AI run with the engine as it is now. Requests the AI did not answer are left out. */
export function scoreRun(run: RecordedRun, cases: EvalCase[] = CASES, options: ScoreOptions = {}): { scores: CaseScore[]; totals: Totals; skipped: string[] } {
  const scores: CaseScore[] = [];
  const skipped: string[] = [];
  for (const c of cases) {
    const rec = run.cases.find((r) => r.id === c.id);
    if (!rec || !rec.ok) {
      skipped.push(c.id);
      continue;
    }
    scores.push(scoreCase(c, rec.pointers, options));
  }
  return { scores, totals: totals(scores, settledIn(cases)), skipped };
}

export const pct = (part: number, whole: number): string => (whole === 0 ? 'n/a' : `${Math.round((part / whole) * 1000) / 10}%`);

/** The three numbers, as one line each. */
export function threeNumbers(t: Totals): { label: string; value: string; detail: string }[] {
  return [
    { label: 'Wrong Confirmed', value: pct(t.wrong, t.confirmed), detail: `${t.wrong} of ${t.confirmed} confirmed decisions` },
    { label: 'Clear detail held back', value: pct(t.heldBack, t.settled), detail: `${t.heldBack} of ${t.settled} settled decisions` },
    { label: 'Vague wording caught', value: pct(t.vagueCaught, t.vagueTotal), detail: `${t.vagueCaught} of ${t.vagueTotal} vague phrases` },
  ];
}

/** A short checksum (FNV-1a, 32 bits, over UTF-8 bytes). Used to show that a saved run is exactly what the AI returned. */
export function checksum(text: string): string {
  let h = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    h ^= byte;
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** One line per request: id, length, checksum of that request's recorded answer. The first line covers the whole run. */
export function runChecks(run: RecordedRun): string {
  const whole = JSON.stringify(run);
  const lines = [`run ${whole.length} ${checksum(whole)}`];
  for (const c of run.cases) {
    const one = JSON.stringify(c);
    lines.push(`${c.id} ${one.length} ${checksum(one)}`);
  }
  return lines.join('\n');
}

const TOTAL_KEYS: (keyof Totals)[] = ['cases', 'confirmed', 'wrong', 'settled', 'heldBack', 'vagueTotal', 'vagueCaught', 'blocked'];

/** True when two sets of counts are the same, number for number. */
export const sameTotals = (a: Totals, b: Totals): boolean => TOTAL_KEYS.every((k) => a[k] === b[k]);

/** Which models answered, with how many requests each: "gemini-x (28), gemini-y (2)". */
export function modelsOf(run: RecordedRun): string {
  const count = new Map<string, number>();
  for (const c of run.cases) {
    if (!c.ok) continue;
    const name = c.model || run.model || 'unknown model';
    count.set(name, (count.get(name) ?? 0) + 1);
  }
  const list = [...count.entries()];
  if (list.length === 0) return 'no model';
  return list.length === 1 ? list[0][0] : list.map(([name, n]) => `${name} (${n})`).join(', ');
}
