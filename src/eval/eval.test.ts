import { describe, expect, it } from 'vitest';
import { CASES, TYPE_NAMES, type CaseType } from './cases';
import { checksum, modelsOf, runChecks, sameTotals, scoreBaseline, scoreCase, scoreRun, threeNumbers, type RecordedRun } from './score';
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
  it('gives a recorded run a checksum that any other program can repeat', () => {
    // FNV-1a, 32 bits, over UTF-8 bytes: these are the published test values.
    expect(checksum('')).toBe('811c9dc5');
    expect(checksum('a')).toBe('e40c292c');
    expect(checksum('foobar')).toBe('bf9cf968');
    const run: RecordedRun = {
      ranAt: '2026-12-08T00:00:00.000Z',
      model: 'test',
      cases: [
        { id: 'A1', ok: true, pointers: [{ decision: 'what', heading: 'deliverables', quote: 'a “smart” website for ₹25,000' }] },
        { id: 'A2', ok: false, pointers: [], error: 'The AI took too long to answer.' },
      ],
    };
    const lines = runChecks(run).split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(`run ${JSON.stringify(run).length} ${checksum(JSON.stringify(run))}`);
    expect(lines[1].startsWith('A1 ')).toBe(true);
    expect(lines[2].startsWith('A2 ')).toBe(true);
  });
  it('keeps the first recorded numbers apart from a later re-score, and says which models answered', () => {
    const base = scoreBaseline();
    expect(sameTotals(base.totals, { ...base.totals })).toBe(true);
    expect(sameTotals(base.totals, { ...base.totals, wrong: base.totals.wrong + 1 })).toBe(false);
    const run: RecordedRun = {
      ranAt: '2026-12-08T00:00:00.000Z',
      model: 'model-b',
      cases: [
        { id: 'A1', ok: true, pointers: [], model: 'model-a' },
        { id: 'A2', ok: true, pointers: [], model: 'model-a' },
        { id: 'A3', ok: true, pointers: [], model: 'model-b' },
        { id: 'A4', ok: false, pointers: [], error: 'x' },
      ],
    };
    expect(modelsOf(run)).toBe('model-a (2), model-b (1)');
    expect(modelsOf({ ...run, cases: run.cases.slice(0, 2) })).toBe('model-a');
  });
});
