/**
 * Scoring for the test set. The same function scores a live AI run, a recorded run
 * and the keyword-only baseline, so the three numbers always mean the same thing.
 */
import { analyze } from '../core/analyze';
import { localPointers } from '../core/localPointer';
import type { DecisionId, Pointer } from '../core/types';
import { CASES, type CaseType, type EvalCase } from './cases';

/** What the AI returned for one request, kept so that anyone can re-score the run. */
export interface RecordedCase {
  id: string;
  ok: boolean;
  pointers: Pointer[];
  error?: string;
}

export interface RecordedRun {
  ranAt: string;
  model: string;
  cases: RecordedCase[];
}

export interface CaseScore {
  id: string;
  type: CaseType;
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

export function scoreCase(c: EvalCase, pointers: unknown, mode: 'ai' | 'rules' = 'ai'): CaseScore {
  // The baseline treats keyword pointers as if the AI had sent them, so the two columns compare like with like.
  const a = analyze({ text: c.text, pointers, mode: 'ai' });
  void mode;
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

const settledCount = (id: string): number => CASES.find((c) => c.id === id)?.settled.length ?? 0;

/** Keyword pointers only: what the product can do with no AI at all. */
export function scoreBaseline(cases: EvalCase[] = CASES): { scores: CaseScore[]; totals: Totals } {
  const scores = cases.map((c) => scoreCase(c, localPointers(c.text)));
  return { scores, totals: totals(scores, settledCount) };
}

/** Re-score a recorded AI run with the engine as it is now. Requests the AI did not answer are left out. */
export function scoreRun(run: RecordedRun, cases: EvalCase[] = CASES): { scores: CaseScore[]; totals: Totals; skipped: string[] } {
  const scores: CaseScore[] = [];
  const skipped: string[] = [];
  for (const c of cases) {
    const rec = run.cases.find((r) => r.id === c.id);
    if (!rec || !rec.ok) {
      skipped.push(c.id);
      continue;
    }
    scores.push(scoreCase(c, rec.pointers));
  }
  return { scores, totals: totals(scores, settledCount), skipped };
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
