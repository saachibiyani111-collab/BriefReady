import { useMemo, useState } from 'react';
import { CASES, TYPE_NAMES, type EvalCase } from '../eval/cases';
import { CASES_2, TYPE_NAMES_2 } from '../eval/cases2';
import { kindFor, modelsOf, pct, runChecks, sameTotals, scoreBaseline, scoreRun, threeNumbers, type CaseScore, type RecordedCase, type RecordedRun, type Totals } from '../eval/score';
import recorded from '../eval/live-run.json';
import recorded2 from '../eval/live-run-2.json';
import { sanitisePointers } from '../core/analyze';
import { findPrivateSpans, maskText } from '../core/guards';
import { textForAI } from '../core/sent';
import { decisionName } from '../core/catalog';
import type { ChecklistKind, DecisionId } from '../core/types';
import { copyText, pointWithAI } from '../api';
import { clip } from '../core/text';

/** A published test set: its requests, its recorded live run, and where a fresh run is kept until it is saved. */
interface TestSet {
  id: 'one' | 'two';
  name: string;
  title: string;
  cases: EvalCase[];
  types: Record<string, string>;
  recorded: RecordedRun | null;
  file: string;
  runKey: string;
}

const SETS: TestSet[] = [
  {
    id: 'one',
    name: 'Set 1',
    title: 'Set 1: 30 requests in English',
    cases: CASES,
    types: TYPE_NAMES,
    recorded: recorded as RecordedRun | null,
    file: 'src/eval/live-run.json',
    runKey: 'briefready.liverun.v1',
  },
  {
    id: 'two',
    name: 'Set 2',
    title: 'Set 2: 20 requests in Hinglish, as WhatsApp chats, and for apps and logos',
    cases: CASES_2,
    types: TYPE_NAMES_2,
    recorded: recorded2 as RecordedRun | null,
    file: 'src/eval/live-run-2.json',
    runKey: 'briefready.liverun2.v1',
  },
];

interface Props {
  /** Show the controls that run a whole set through the live AI (address ends in #tests-run). */
  canRun: boolean;
  onOpen: (text: string) => void;
  onBack: () => void;
}

const names = (ids: DecisionId[], kind: ChecklistKind = 'website'): string => (ids.length ? ids.map((d) => decisionName(d, kind)).join(', ') : 'none');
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

// New decisions are added at the END, so the numbers of the first ten never change.
const SLOTS = [
  'what', 'pages', 'features', 'content', 'deadline', 'done', 'budget', 'design', 'revisions', 'hosting', 'none',
  'platforms', 'accounts', 'publishing', 'support', 'usage', 'concepts', 'rights', 'nametext', 'formats',
];
const HEADS = ['deliverables', 'features', 'constraints', 'dates', 'responsibilities'];

/**
 * The same run in a short form, for carrying it off the page by hand: a pointer whose quote is in the
 * request becomes "decision.heading.start.length". Anything else is written out in full on its own line.
 * The checksums above prove that the long form rebuilt from this is exactly what the AI returned.
 */
function compactRun(run: RecordedRun, cases: EvalCase[]): string {
  const out = [`HEAD ${JSON.stringify({ ranAt: run.ranAt, model: run.model, first: run.first })}`];
  for (const c of run.cases) {
    const text = cases.find((x) => x.id === c.id)?.text ?? '';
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
function keptRun(key: string): RecordedRun | null {
  try {
    const raw = window.localStorage.getItem(key);
    const run = raw ? (JSON.parse(raw) as RecordedRun) : null;
    return run && Array.isArray(run.cases) ? run : null;
  } catch {
    return null;
  }
}

function SetView({ set, canRun, onOpen, onBack, first }: Props & { set: TestSet; first: boolean }) {
  const CASES = set.cases;
  const TYPE_NAMES = set.types;
  const [fresh, setFresh] = useState<RecordedRun | null>(() => (canRun ? keptRun(set.runKey) : null));
  const [run, setRun] = useState<RecordedRun | null>(() => fresh ?? set.recorded);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [copied, setCopied] = useState(false);
  const baseline = useMemo(() => scoreBaseline(CASES), [CASES]);
  const live = useMemo(() => (run ? scoreRun(run, CASES) : null), [run, CASES]);
  // Set 2 only: the same answers with the Round 2 English-only guard switched back on.
  const guarded = useMemo(
    () => (set.id === 'two' ? (run ? scoreRun(run, CASES, { englishOnly: true }) : scoreBaseline(CASES, { englishOnly: true })) : null),
    [set.id, run, CASES],
  );
  const chats = (live ? live.scores : baseline.scores).filter((x) => x.client !== undefined);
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
      // Set 1 is sent the way it was first recorded. Newer requests go the way the checker sends them today:
      // only the client's own lines, and with the checklist those words pick.
      const masked = set.id === 'one' ? maskText(c.text, findPrivateSpans(c.text)) : textForAI(c.text);
      const options = set.id === 'one' ? {} : { kind: kindFor(c) };
      let result = await pointWithAI(masked, options);
      if (!result.ok) {
        await sleep(20_000);
        result = await pointWithAI(masked, options);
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
    made.first = scoreRun(made, CASES).totals;
    try {
      window.localStorage.setItem(set.runKey, JSON.stringify(made));
    } catch {
      /* storage can be full or switched off: the run is still on screen */
    }
    setFresh(made);
    setRun(made);
    setProgress('done');
    setBusy(false);
  };

  return (
    <>
      <section className="card" id={`set-${set.id}`}>
        <header className="card-head">
          {first ? <h1 className="h1">{set.title}</h1> : <h2 className="h1">{set.title}</h2>}
          {first && (
            <button type="button" className="ghost" onClick={onBack}>
              Back to the checker
            </button>
          )}
        </header>
        {set.id === 'one' ? (
          <>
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
          </>
        ) : (
          <p className="lead">
            The second set covers what the last round added: 8 Hinglish messages, 6 pasted WhatsApp chats (in the layouts WhatsApp writes on
            Android, on iPhone and on the web), 3 app requests and 3 logo requests. They are labelled the same way, by hand and before they
            were run, and counted with the same three numbers. A chat has two labels more: who the client is, and phrases of the other
            person that must never be quoted.
          </p>
        )}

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
              {guarded && (
                <NumbersRow
                  title={`Before: ${run ? 'the same live answers' : 'keyword pointers'} with the old English-only guard`}
                  sub="How the tool read these requests until 9 December 2026: a Hinglish message was held back whole, so nothing in it was confirmed."
                  t={guarded.totals}
                />
              )}
            </tbody>
          </table>
        </div>
        <p className="muted">
          Blocked claims in the live run: {live ? live.totals.blocked : 'not recorded yet'}. A blocked claim is a phrase the AI pointed at
          that is not in the message{set.id === 'two' ? ', or that is in the other person’s lines of a chat' : ''}. It is shown to the user and
          used nowhere.
        </p>
        {chats.length > 0 && (
          <p className="chat-result">
            <b>The {chats.length} chats:</b> the tool picked the right person as the client in {chats.filter((x) => x.clientRight).length} of{' '}
            {chats.length}, and {chats.reduce((n, x) => n + (x.quotedOther?.length ?? 0), 0)} of the{' '}
            {CASES.reduce((n, c) => n + (c.other?.length ?? 0), 0)} labelled phrases of the other person ended up inside a quote
            {live ? ' in the live run' : ' with keyword pointers'}.
          </p>
        )}

        <h2 className="sub">What these numbers are, and what they are not</h2>
        {set.id === 'one' ? (
          <ul className="plain">
            <li>
              The requests and their labels were drafted with the AI assistant that helped build this project, not by the tool being tested,
              and there is one set of labels, not two independent ones. The word rules were improved while the requests were being written.
              So this is a check on known cases, not a forecast for messages nobody has seen.
            </li>
            <li>
              {run ? 'The recorded AI answers are saved' : 'When a live run is recorded, the AI answers are saved'} in the repository
              ({set.file}). Anyone can re-score them with <code>npm run eval</code>.
            </li>
            <li>
              This run was recorded on 7 December 2026 with the prompt as it stood then. The prompt has grown since (the app and logo
              checklists, and a rule for Hinglish), so these are the numbers of that day, kept as they were.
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
        ) : (
          <ul className="plain">
            <li>
              These 20 requests were written on the same day as the Hinglish word lists, with the same AI assistant, and labelled once. The
              lists and the requests are not independent, so this is a check on known cases, the same as set 1.
            </li>
            <li>
              A dry run with pointers written by hand, made before any live run, showed two gaps in the Hindi lists (&ldquo;sab formats&rdquo; and
              &ldquo;nahi chahiye abhi&rdquo;). Both were added. The labels were not changed.
            </li>
            <li>
              One label is kept against the tool on purpose. In W4 the client changes the page count (&ldquo;Actually make it 8 pages&rdquo;). A
              person reads 8 as the answer. The tool shows 5 and 8 as two answers and waits for a pick, so it counts as a clear detail held
              back.
            </li>
            <li>
              Only Hindi in English letters is covered. A message in Devanagari, or in another language, is still held back whole, and the
              page says so. In a chat, the other person&rsquo;s questions are not read, so a one-word answer such as &ldquo;haan&rdquo; or &ldquo;5&rdquo; settles
              nothing.
            </li>
            <li>
              {run ? 'The recorded AI answers are saved' : 'When a live run is recorded, the AI answers are saved'} in the repository ({set.file}).
              Anyone can re-score them with <code>npm run eval</code>.
            </li>
          </ul>
        )}
      </section>

      {canRun && (
        <section className="card">
          <h2>
            Run all {CASES.length} of {set.name.toLowerCase()} through the live AI
          </h2>
          <p className="muted">
            This makes {CASES.length} AI calls, one every 7 seconds (about {Math.ceil((CASES.length * 7.5) / 60)} minutes). It is for recording a run,
            not for everyday use.
          </p>
          <div className="row">
            <button type="button" className="primary" onClick={runAll} disabled={busy}>
              {busy ? `Running… ${progress}` : `Run the ${CASES.length} requests of ${set.name.toLowerCase()} now`}
            </button>
            {progress === 'done' && <span className="muted">Finished. The recorded run is below.</span>}
          </div>
          {fresh && (
            <>
              <p className="muted">
                Recorded {fresh.ranAt} with {fresh.model || 'no model'}: {fresh.cases.filter((c) => c.ok).length} of {fresh.cases.length} answered.
                To publish it, save the text below as <code>{set.file}</code>.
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
              <pre className="sent" data-testid={`run-check-${set.id}`}>{runChecks(fresh)}</pre>
              <pre className="sent" data-testid={`run-compact-${set.id}`}>{compactRun(fresh, CASES)}</pre>
              <pre className="sent" data-testid={`run-json-${set.id}`}>{JSON.stringify(fresh)}</pre>
            </>
          )}
        </section>
      )}

      <section className="card">
        <h2>
          {set.name} by type {live ? '(live AI, rules as they are now)' : '(keyword pointers, no AI)'}
        </h2>
        {set.id === 'one' && <p className="muted">{CASES.length / Object.keys(TYPE_NAMES).length} requests of each type.</p>}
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
              {Object.keys(TYPE_NAMES).map((type) => {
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
        <h2>
          The {CASES.length} requests of {set.name.toLowerCase()}
        </h2>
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
                <b>Settled by {c.client ? `${c.client}’s own lines` : 'the message'} (our label):</b> {names(c.settled, s?.kind ?? kindFor(c))}
              </p>
              {c.vague.length > 0 && (
                <p>
                  <b>Vague phrases (our label):</b> {c.vague.map((v) => `“${v}”`).join(', ')}
                </p>
              )}
              {c.other && c.other.length > 0 && (
                <p>
                  <b>The other person&rsquo;s words, never to be quoted (our label):</b> {c.other.map((v) => `“${v}”`).join(', ')}
                  {s?.quotedOther && (s.quotedOther.length ? <span className="error"> Quoted: {s.quotedOther.join(', ')}.</span> : <span className="muted"> None was quoted.</span>)}
                </p>
              )}
              {c.note && <p className="muted">{c.note}</p>}
              {s && (
                <p>
                  <b>The tool confirmed:</b> {names(s.confirmed, s.kind)}
                  {s.wrong.length > 0 && <span className="error"> Wrong: {names(s.wrong, s.kind)}.</span>}
                  {s.heldBack.length > 0 && <span className="warn-text"> Held back: {names(s.heldBack, s.kind)}.</span>}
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
    </>
  );
}

export function Tests(props: Props) {
  return (
    <main className="tests">
      <nav className="set-nav" aria-label="Test sets">
        <span className="muted">Two test sets, 50 requests, the same three numbers:</span>
        {SETS.map((set) => (
          <a key={set.id} href={`#set-${set.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(`set-${set.id}`)?.scrollIntoView({ behavior: 'smooth' }); }}>
            {set.name}: {set.id === 'one' ? 'English' : 'Hinglish, chats, apps, logos'}
          </a>
        ))}
      </nav>
      {SETS.map((set, i) => (
        <SetView key={set.id} set={set} first={i === 0} {...props} />
      ))}
    </main>
  );
}
