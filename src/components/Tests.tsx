import { useMemo, useState } from 'react';
import { CASES, TYPE_NAMES, type CaseType } from '../eval/cases';
import { modelsOf, pct, runChecks, sameTotals, scoreBaseline, scoreRun, threeNumbers, type CaseScore, type RecordedCase, type RecordedRun, type Totals } from '../eval/score';
import recorded from '../eval/live-run.json';
import { sanitisePointers } from '../core/analyze';
import { findPrivateSpans, maskText } from '../core/guards';
import { decisionName } from '../core/catalog';
import type { DecisionId } from '../core/types';
import { copyText, pointWithAI } from '../api';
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

const SLOTS = ['what', 'pages', 'features', 'content', 'deadline', 'done', 'budget', 'design', 'revisions', 'hosting', 'none'];
const HEADS = ['deliverables', 'features', 'constraints', 'dates', 'responsibilities'];

/**
 * The same run in a short form, for carrying it off the page by hand: a pointer whose quote is in the
 * request becomes "decision.heading.start.length". Anything else is written out in full on its own line.
 * The checksums above prove that the long form rebuilt from this is exactly what the AI returned.
 */
function compactRun(run: RecordedRun): string {
  const out = [`HEAD ${JSON.stringify({ ranAt: run.ranAt, model: run.model, first: run.first })}`];
  for (const c of run.cases) {
    const text = CASES.find((x) => x.id === c.id)?.text ?? '';
    const full: unknown[] = [];
    const codes = c.pointers.map((p) => {
      const at = text.indexOf(p.quote);
      const d = SLOTS.indexOf(p.decision);
      const h = HEADS.indexOf(p.heading);
      if (at >= 0 && d >= 0 && h >= 0 && p.quote.length > 0 && Object.keys(p).join() === 'decision,heading,quote') return [d, h, at, p.quote.length].join('.');
      full.push(p);
      return 'L';
    });
    out.push([c.id, c.ok ? 1 : 0, c.model ?? '', codes.join(';')].join('|'));
    for (const p of full) out.push(`>${c.id} ${JSON.stringify(p)}`);
    if (!c.ok) out.push(`!${c.id} ${JSON.stringify(c.error ?? '')}`);
  }
  return out.join('\n');
}

/** A run that has just been made is kept in this browser until it is saved in the repository. */
const RUN_KEY = 'briefready.liverun.v1';
function keptRun(): RecordedRun | null {
  try {
    const raw = window.localStorage.getItem(RUN_KEY);
    const run = raw ? (JSON.parse(raw) as RecordedRun) : null;
    return run && Array.isArray(run.cases) ? run : null;
  } catch {
    return null;
  }
}

export function Tests({ canRun, onOpen, onBack }: Props) {
  const [fresh, setFresh] = useState<RecordedRun | null>(() => (canRun ? keptRun() : null));
  const [run, setRun] = useState<RecordedRun | null>(() => fresh ?? (recorded as RecordedRun | null));
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [copied, setCopied] = useState(false);
  const baseline = useMemo(() => scoreBaseline(), []);
  const live = useMemo(() => (run ? scoreRun(run) : null), [run]);
  const shown: CaseScore[] = live ? live.scores : baseline.scores;
  // If a rule was fixed after the run was recorded, the first numbers stay and the new ones get their own row.
  const rescored = Boolean(run?.first && live && !sameTotals(run.first, live.totals));

  /** One request every 7 seconds, so the shared free AI allowance and the per-visitor limit are respected. */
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
        cases.push({ id: c.id, ok: true, pointers: sanitisePointers(result.pointers), model: result.model });
      } else {
        cases.push({ id: c.id, ok: false, pointers: [], error: result.reason });
      }
      if (i < CASES.length - 1) await sleep(7_000);
    }
    const made: RecordedRun = { ranAt: new Date().toISOString(), model, cases };
    // Freeze the counts as the rules stand right now. A later rule fix can add a second row, never change this one.
    made.first = scoreRun(made).totals;
    try {
      window.localStorage.setItem(RUN_KEY, JSON.stringify(made));
    } catch {
      /* storage can be full or switched off: the run is still on screen */
    }
    setFresh(made);
    setRun(made);
    setProgress('done');
    setBusy(false);
  };

  return (
    <main className="tests">
      <section className="card">
        <header className="card-head">
          <h1 className="h1">Test set: 30 requests, three numbers</h1>
          <button type="button" className="ghost" onClick={onBack}>
            Back to the checker
          </button>
        </header>
        <p className="lead">
          We wrote 30 client requests in five types, six of each, and labelled every one before running it: which decisions the message
          really settles, and which phrases are vague, hedged, put off or tied to a relative date. Then we count three things.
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
                title={rescored ? 'Live AI, as first recorded' : 'Live AI'}
                sub={run ? `Recorded ${run.ranAt.slice(0, 10)} with ${modelsOf(run)}${live && live.skipped.length ? `; ${live.skipped.length} not answered` : ''}` : 'One call per request, then the six checks'}
                t={run ? (run.first ?? live?.totals ?? null) : null}
              />
              {rescored && live && (
                <NumbersRow title="Live AI, same answers, rules as they are now" sub="Re-scored after rule fixes made once the first run was seen. The fixes are listed in the README." t={live.totals} />
              )}
              <NumbersRow
                title="Keyword pointers, no AI"
                sub="The same six checks, fed by plain keyword pointers instead of the AI. In the product itself, rules-only mode confirms nothing by keyword alone."
                t={baseline.totals}
              />
            </tbody>
          </table>
        </div>
        <p className="muted">
          Blocked claims in the live run: {live ? live.totals.blocked : 'not recorded yet'}. A blocked claim is a phrase the AI pointed at
          that is not in the message. It is shown to the user and used nowhere.
        </p>

        <h2 className="sub">What these numbers are, and what they are not</h2>
        <ul className="plain">
          <li>
            The requests and their labels were drafted with the AI assistant that helped build this project, not by the tool being tested,
            and there is one set of labels, not two independent ones. The word rules were improved while the requests were being written.
            So this is a check on known cases, not a forecast for messages nobody has seen.
          </li>
          <li>
            {run ? 'The recorded AI answers are saved' : 'When a live run is recorded, the AI answers are saved'} in the repository
            (src/eval/live-run.json). Anyone can re-score them with <code>npm run eval</code>.
          </li>
          <li>One request (D4) holds a contradiction that only meaning shows: &ldquo;No online payment needed&rdquo; against &ldquo;Add a Pay Now button&rdquo;. No word rule can see it. We kept it in on purpose.</li>
          {live?.scores.some((s) => s.id === 'E4' && s.wrong.includes('revisions')) && (
            <li>
              In the recorded run the AI filed a real quote under the wrong decision (E4): &ldquo;3 concepts&rdquo;, the number of logo options, went
              under Revisions. The checks prove the quoted words are in the message. They do not prove the words sit under the right decision,
              which is why every quote is shown beside its label and one tap removes the link.
            </li>
          )}
        </ul>
      </section>

      {canRun && (
        <section className="card">
          <h2>Run all 30 through the live AI</h2>
          <p className="muted">This makes 30 AI calls, one every 7 seconds (about 4 minutes). It is for recording a run, not for everyday use.</p>
          <div className="row">
            <button type="button" className="primary" onClick={runAll} disabled={busy}>
              {busy ? `Running… ${progress}` : 'Run the 30 requests now'}
            </button>
            {progress === 'done' && <span className="muted">Finished. The recorded run is below.</span>}
          </div>
          {fresh && (
            <>
              <p className="muted">
                Recorded {fresh.ranAt} with {fresh.model || 'no model'}: {fresh.cases.filter((c) => c.ok).length} of {fresh.cases.length} answered.
                To publish it, save the text below as <code>src/eval/live-run.json</code>.
              </p>
              <div className="row">
                <button
                  type="button"
                  className="ghost small"
                  onClick={async () => {
                    setCopied(await copyText(JSON.stringify(fresh)));
                    window.setTimeout(() => setCopied(false), 2500);
                  }}
                >
                  {copied ? '✓ Copied' : 'Copy the recorded run'}
                </button>
              </div>
              <pre className="sent" data-testid="run-check">{runChecks(fresh)}</pre>
              <pre className="sent" data-testid="run-compact">{compactRun(fresh)}</pre>
              <pre className="sent" data-testid="run-json">{JSON.stringify(fresh)}</pre>
            </>
          )}
        </section>
      )}

      <section className="card">
        <h2>By type {live ? '(live AI, rules as they are now)' : '(keyword pointers, no AI)'}</h2>
        <p className="muted">{CASES.length / Object.keys(TYPE_NAMES).length} requests of each type.</p>
        <div className="raw-wrap">
          <table className="raw by-type">
            <thead>
              <tr>
                <th>Type</th>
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
                    <td>
                      {sum((s) => s.wrong.length)} of {sum((s) => s.confirmed.length)}
                    </td>
                    <td>
                      {sum((s) => s.heldBack.length)} of {settled}
                    </td>
                    <td>
                      {sum((s) => s.vagueCaught)} of {sum((s) => s.vagueTotal)}{' '}
                      <span className="nowrap">({pct(sum((s) => s.vagueCaught), sum((s) => s.vagueTotal))})</span>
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
                {/* Every kind of miss gets its own chip, so a row never looks cleaner than it is. */}
                <span className="case-marks">
                  {!s && <span className="chip chip-not-checked">not answered</span>}
                  {clean && <span className="chip chip-confirmed">as labelled</span>}
                  {s && s.wrong.length > 0 && <span className="chip chip-missing">{s.wrong.length} wrong Confirmed</span>}
                  {s && s.heldBack.length > 0 && <span className="chip chip-unclear">{s.heldBack.length} held back</span>}
                  {s && s.vagueMissed.length > 0 && <span className="chip chip-unclear">{s.vagueMissed.length} vague missed</span>}
                </span>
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
