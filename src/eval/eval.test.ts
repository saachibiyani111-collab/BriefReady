import { describe, expect, it } from 'vitest';
import { CASES, TYPE_NAMES, type CaseType } from './cases';
import { CASES_2, TYPE_NAMES_2 } from './cases2';
import { checksum, kindFor, modelsOf, runChecks, sameTotals, scoreBaseline, scoreCase, scoreRun, threeNumbers, type RecordedRun } from './score';
import { DECISION_IDS, listFor } from '../core/catalog';
import { readChat } from '../core/chat';
import recorded from './live-run.json';
import recorded2 from './live-run-2.json';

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

  it('re-scores the first recorded run to the numbers that were frozen with it', () => {
    const run = recorded as RecordedRun | null;
    if (!run?.first) return;
    expect(sameTotals(run.first, scoreRun(run).totals)).toBe(true);
  });
});

describe('the second test set: Hinglish, chats, apps and logos', () => {
  it('has 20 requests: 8 Hinglish, 6 chats, 3 apps and 3 logos, with ids of their own', () => {
    expect(CASES_2).toHaveLength(20);
    const count = (type: string) => CASES_2.filter((c) => c.type === type).length;
    expect([count('hinglish'), count('chat'), count('app'), count('brand')]).toEqual([8, 6, 3, 3]);
    expect(Object.keys(TYPE_NAMES_2).sort()).toEqual(['app', 'brand', 'chat', 'hinglish']);
    const ids = [...CASES, ...CASES_2].map((c) => c.id);
    expect(new Set(ids).size).toBe(50);
  });

  it('labels only decisions that are on the request\'s own checklist, and only phrases that are in it word for word', () => {
    for (const c of CASES_2) {
      const list = listFor(kindFor(c));
      for (const d of c.settled) expect(list.includes(d), `${c.id}: ${d} is not on the ${kindFor(c)} list`).toBe(true);
      for (const phrase of [...c.vague, ...(c.other ?? [])]) expect(c.text.includes(phrase), `${c.id}: "${phrase}"`).toBe(true);
    }
  });

  it('picks the checklist from the client\'s own words', () => {
    const kind = (id: string) => kindFor(CASES_2.find((c) => c.id === id)!);
    expect(['W2', 'L1', 'L2', 'L3'].map(kind)).toEqual(['brand', 'brand', 'brand', 'brand']);
    expect(['W3', 'W5', 'P1', 'P2', 'P3'].map(kind)).toEqual(['app', 'app', 'app', 'app', 'app']);
    expect(['H1', 'H8', 'W1', 'W4', 'W6'].map(kind)).toEqual(['website', 'website', 'website', 'website', 'website']);
  });

  it('reads every chat: the right person is the client, in each of the three layouts', () => {
    for (const c of CASES_2.filter((x) => x.type === 'chat')) {
      const chat = readChat(c.text);
      expect(chat, c.id).not.toBeNull();
      expect(chat!.client, c.id).toBe(c.client);
      // What the labels say the other person wrote is outside the client's words, at least once.
      for (const phrase of c.other ?? []) {
        const at = c.text.indexOf(phrase);
        expect(chat!.outside.some((o) => o.start <= at && at + phrase.length <= o.end), `${c.id}: "${phrase}"`).toBe(true);
      }
    }
  });

  it('never quotes the other person, even when a pointer names their exact words', () => {
    for (const c of CASES_2.filter((x) => x.other?.length)) {
      const pointers = c.other!.flatMap((quote) => [
        { decision: 'budget' as const, heading: 'constraints' as const, quote },
        { decision: 'pages' as const, heading: 'deliverables' as const, quote },
        { decision: 'none' as const, heading: 'constraints' as const, quote },
      ]);
      const s = scoreCase(c, pointers);
      expect(s.quotedOther, c.id).toEqual([]);
    }
    // W6: the other person names a page count, a price and a time. Not one of them is confirmed.
    const w6 = CASES_2.find((c) => c.id === 'W6')!;
    const s = scoreCase(w6, [
      { decision: 'pages', heading: 'deliverables', quote: '5 page ki website' },
      { decision: 'budget', heading: 'constraints', quote: '15,000' },
      { decision: 'deadline', heading: 'dates', quote: '7 din me' },
    ]);
    expect(s.confirmed).toEqual([]);
    expect(s.blocked).toBe(3);
  });

  it('keyword rules alone confirm nothing wrongly on this set', () => {
    const { totals, scores } = scoreBaseline(CASES_2);
    expect(totals.cases).toBe(20);
    expect(totals.wrong).toBe(0);
    expect(scores.filter((x) => x.client !== undefined).every((x) => x.clientRight)).toBe(true);
  });

  it('shows what the old English-only guard did: every Hinglish message held back whole', () => {
    const hinglish = CASES_2.filter((c) => c.type === 'hinglish');
    const before = scoreBaseline(hinglish, { englishOnly: true });
    expect(before.totals.confirmed).toBe(0);
    expect(before.totals.heldBack).toBe(before.totals.settled);
    const now = scoreBaseline(hinglish);
    expect(now.totals.confirmed).toBeGreaterThan(10);
    expect(now.totals.wrong).toBe(0);
  });

  it('a recorded live run of this set, when there is one, covers it and can be re-scored', () => {
    const run = recorded2 as RecordedRun | null;
    if (!run) return;
    const { scores, skipped } = scoreRun(run, CASES_2);
    expect(scores.length + skipped.length).toBe(20);
    if (run.first) expect(scores.flatMap((x) => x.quotedOther ?? [])).toEqual([]);
  });
});
