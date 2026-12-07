import { describe, expect, it } from 'vitest';
import { CASES, TYPE_NAMES, type CaseType } from './cases';
import { scoreBaseline, scoreCase, scoreRun, threeNumbers, type RecordedRun } from './score';
import { DECISION_IDS } from '../core/catalog';
import recorded from './live-run.json';

describe('the test set', () => {
  it('has 30 requests, six of each type, with unique ids', () => {
    expect(CASES).toHaveLength(30);
    for (const type of Object.keys(TYPE_NAMES) as CaseType[]) {
      expect(CASES.filter((c) => c.type === type), type).toHaveLength(6);
    }
    expect(new Set(CASES.map((c) => c.id)).size).toBe(30);
  });

  it('labels only real decisions, and every vague phrase is in its message word for word', () => {
    for (const c of CASES) {
      for (const d of c.settled) expect(DECISION_IDS.has(d), `${c.id}: ${d}`).toBe(true);
      for (const phrase of c.vague) expect(c.text.includes(phrase), `${c.id}: "${phrase}"`).toBe(true);
    }
  });

  it('scores a perfect set of pointers as perfect, and an invented one as blocked', () => {
    const c = CASES.find((x) => x.id === 'A1')!;
    const good = scoreCase(c, [
      { decision: 'what', heading: 'deliverables', quote: 'website' },
      { decision: 'design', heading: 'constraints', quote: 'modern' },
      { decision: 'deadline', heading: 'dates', quote: 'quickly' },
      { decision: 'budget', heading: 'constraints', quote: 'a budget of one lakh' },
    ]);
    expect(good).toMatchObject({ wrong: [], heldBack: [], vagueCaught: 2, vagueTotal: 2, blocked: 1 });
  });

  it('counts a wrong Confirmed when a pointer claims what the message does not settle', () => {
    const c = CASES.find((x) => x.id === 'D4')!;
    const s = scoreCase(c, [{ decision: 'features', heading: 'features', quote: 'a Pay Now button for the workshop fee' }]);
    expect(s.wrong).toEqual(['features']);
  });

  it('keyword rules alone never confirm more than one decision wrongly on this set', () => {
    const { totals } = scoreBaseline();
    expect(totals.cases).toBe(30);
    expect(totals.wrong).toBeLessThanOrEqual(1);
    expect(threeNumbers(totals)).toHaveLength(3);
  });

  it('a recorded live run, when there is one, covers the set and can be re-scored', () => {
    const run = recorded as RecordedRun | null;
    if (!run) return;
    const { scores, skipped } = scoreRun(run);
    expect(scores.length + skipped.length).toBe(30);
  });
});
