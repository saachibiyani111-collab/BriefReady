import { useMemo, useState } from 'react';
import { CASES, TYPE_NAMES, type CaseType } from '../eval/cases';
import { pct, scoreBaseline, scoreRun, threeNumbers, type CaseScore, type RecordedCase, type RecordedRun, type Totals } from '../eval/score';
import recorded from '../eval/live-run.json';
import { sanitisePointers } from '../core/analyze';
import { findPrivateSpans, maskText } from '../core/guards';
import { decisionName } from '../core/catalog';
import type { DecisionId } from '../core/types';
import { pointWithAI } from '../api';
import { clip } from '../core/text';

interface Props {
  /** Show the controls that run all 30 requests through the live AI (address ends in #tests-run). */
  canRun: boolean;
  onOpen: (text: string) => void;
  onBack: () => void;
}

const names = (ids: DecisionId[]): string => (ids.length ? ids.map((d) => decisionName(d, 'website')).join(', ') : 'none');
const sleep = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

function NumbersRow({ title, sub, t }: { title: string; sub: string; t: Totals | null }) {
  const n = t ? threeNumbers(t) : null;
  return (
    <tr>
      <th scope="row">
        {title}
        <span className="muted tiny block">{sub}</span>
      </th>
      {n ? (
        n.map((x) => (
          <td key={x.label}>
            <strong className="big">{x.value}</strong>
            <span className="muted tiny block">{x.detail}</span>
          </td>
        ))
      ) : (
        <td colSpan={3} className="muted">
          Not recorded yet.
        </td>
      )}
    </tr>
  );
}

export function Tests({ canRun, onOpen, onBack }: Props) {
  const [run, setRun] = useState<RecordedRun | null>(recorded as RecordedRun | null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const baseline = useMemo(() => scoreBaseline(), []);
  const live = useMemo(() => (run ? scoreRun(run) : null), [run]);
  const shown: CaseScore[] = live ? live.scores : baseline.scores;

  /** One request every 5.5 seconds, so the shared free AI allowance and the per-visitor limit are respected. */
  const runAll = async () => {
    setBusy(true);
    const cases: RecordedCase[] = [];
    let model = '';
    for (let i = 0; i < CASES.length; i++) {
      const c = CASES[i];
      setProgress(`${i + 1} of ${CASES.length}: ${c.id}`);
      const masked = maskText(c.text, findPrivateSpans(c.text));
      let result = await pointWithAI(masked);
      if (!result.ok) {
        await sleep(20_000);
        result = await pointWithAI(masked);
      }
      if (result.ok) {
        model = result.model;
        cases.push({ id: c.id, ok: true, pointers: sanitisePointers(result.pointers) });
      } else {
        cases.push({ id: c.id, ok: false, pointers: [], error: result.reason });
      }
      if (i < CASES.length - 1) await sleep(5_500);
    }
    setRun({ ranAt: new Date().toISOString(), model, cases });
    setProgress('done');
    setBusy(false);
  };

  return (
    <main className="tests">
      <section className="card">
        <header className="card-head">
          <h1 className="h1">Test set: 30 requests, three numbers</h1>
          <button type="button" className="ghost" onClick={onBack}>
            {'←'} Back to the checker
          </button>
        </header>
        <p className="lead">
          We wrote 30 client requests in five types, six of each, and labelled every one by hand before running it: which decisions the
          message really settles, and which phrases are vague, hedged, put off or tied to a relative date. Then we count three things.
        </p>
        <ul className="plain">
          <li>
            <b>Wrong Confirmed:</b> of the decisions the tool marked Confirmed, how many the message does not really settle. This is the
            number that matters most. A wrong Confirmed is an assumption shown as a fact.
          </li>
          <li>
            <b>Clear detail held back:</b> of the decisions the message does settle, how many the tool left Unclear or Missing. This is
            the price of being cautious.
          </li>
          <li>
            <b>Vague wording caught:</b> of the vague phrases we marked, how many the tool flagged as Unclear.
          </li>
        </ul>

        <div className="raw-wrap">
          <table className="numbers">
            <thead>
              <tr>
                <th scope="col">Run</th>
                <th scope="col">Wrong Confirmed</th>
                <th scope="col">Clear detail held back</th>
                <th scope="col">Vague wording caught</th>
              </tr>
            </thead>
            <tbody>
              <NumbersRow
                title="Live AI"
                sub={run ? `Recorded ${run.ranAt.slice(0, 10)} with ${run.model}${live && live.skipped.length ? `; ${live.skipped.length} not answered` : ''}` : 'One call per request, then the six checks'}
                t={live ? live.totals : null}
              />
              <NumbersRow title="Keyword rules only" sub="No AI at all: what rules-only mode can find by itself" t={baseline.totals} />
            </tbody>
          </table>
        </div>
        <p className="muted">
          Blocked claims in the live run: {live ? live.totals.blocked : 'not recorded yet'}. A blocked claim is a phrase the AI pointed at
          that is not in the message. It is shown to the user and used nowhere.
        </p>

        <h2 className="sub">What these numbers are, and what they are not</h2>
        <ul className="plain">
          <li>We wrote the requests ourselves and improved the word rules while writing them. So this is a check on known cases, not a forecast for messages nobody has seen.</li>
          <li>
            {run ? 'The recorded AI answers are saved' : 'When a live run is recorded, the AI answers are saved'} in the repository
            (src/eval/live-run.json). Anyone can re-score them with <code>npm run eval</code>.
          </li>
          <li>One request (D4) holds a contradiction that only meaning shows: &ldquo;No online payment needed&rdquo; against &ldquo;Add a Pay Now button&rdquo;. No word rule can see it. We kept it in on purpose.</li>
        </ul>
      </section>

      {canRun && (
        <section className="card">
          <h2>Run all 30 through the live AI</h2>
          <p className="muted">This makes 30 AI calls, one every 5.5 seconds (about 3 minutes). It is for recording a run, not for everyday use.</p>
          <div className="row">
            <button type="button" className="primary" onClick={runAll} disabled={busy}>
              {busy ? `Running… ${progress}` : 'Run the 30 requests now'}
            </button>
            {progress === 'done' && <span className="muted">Finished. The recorded run is below.</span>}
          </div>
          {run && progress === 'done' && <pre className="sent" data-testid="run-json">{JSON.stringify(run)}</pre>}
        </section>
      )}

      <section className="card">
        <h2>By type {live ? '(live AI)' : '(keyword rules only)'}</h2>
        <div className="raw-wrap">
          <table className="raw">
            <thead>
              <tr>
                <th>Type</th>
                <th>Requests</th>
                <th>Wrong Confirmed</th>
                <th>Clear detail held back</th>
                <th>Vague wording caught</th>
              </tr>
            </thead>
            <tbody>
              {(Object.keys(TYPE_NAMES) as CaseType[]).map((type) => {
                const group = shown.filter((s) => s.type === type);
                const sum = (f: (s: CaseScore) => number) => group.reduce((n, s) => n + f(s), 0);
                const settled = group.reduce((n, s) => n + (CASES.find((c) => c.id === s.id)?.settled.length ?? 0), 0);
                return (
                  <tr key={type}>
                    <td>{TYPE_NAMES[type]}</td>
                    <td>{group.length}</td>
                    <td>
                      {sum((s) => s.wrong.length)} of {sum((s) => s.confirmed.length)}
                    </td>
                    <td>
                      {sum((s) => s.heldBack.length)} of {settled}
                    </td>
                    <td>
                      {sum((s) => s.vagueCaught)} of {sum((s) => s.vagueTotal)} ({pct(sum((s) => s.vagueCaught), sum((s) => s.vagueTotal))})
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>The 30 requests</h2>
        <p className="muted">Open any of them in the checker to run it through the live AI yourself.</p>
        {CASES.map((c) => {
          const s = shown.find((x) => x.id === c.id);
          const clean = s && !s.wrong.length && !s.heldBack.length && !s.vagueMissed.length;
          return (
            <details key={c.id} className="case">
              <summary>
                <span className="case-id">{c.id}</span>
                <span className="tag">{TYPE_NAMES[c.type]}</span>
                <span className="case-text">{clip(c.text, 80)}</span>
                {s ? (
                  s.wrong.length ? (
                    <span className="chip chip-missing">{s.wrong.length} wrong Confirmed</span>
                  ) : clean ? (
                    <span className="chip chip-confirmed">as labelled</span>
                  ) : (
                    <span className="chip chip-unclear">{s.heldBack.length ? `${s.heldBack.length} held back` : `${s.vagueMissed.length} vague missed`}</span>
                  )
                ) : (
                  <span className="chip chip-not-checked">not answered</span>
                )}
              </summary>
              <blockquote className="case-full">{c.text}</blockquote>
              <p>
                <b>Settled by the message (our label):</b> {names(c.settled)}
              </p>
              {c.vague.length > 0 && (
                <p>
                  <b>Vague phrases (our label):</b> {c.vague.map((v) => `“${v}”`).join(', ')}
                </p>
              )}
              {c.note && <p className="muted">{c.note}</p>}
              {s && (
                <p>
                  <b>The tool confirmed:</b> {names(s.confirmed)}
                  {s.wrong.length > 0 && <span className="error"> Wrong: {names(s.wrong)}.</span>}
                  {s.heldBack.length > 0 && <span className="warn-text"> Held back: {names(s.heldBack)}.</span>}
                  {s.vagueMissed.length > 0 && <span className="warn-text"> Vague phrases not flagged: {s.vagueMissed.map((v) => `“${v}”`).join(', ')}.</span>}
                </p>
              )}
              <button type="button" className="ghost small" onClick={() => onOpen(c.text)}>
                Open this request in the checker
              </button>
            </details>
          );
        })}
      </section>
    </main>
  );
}
