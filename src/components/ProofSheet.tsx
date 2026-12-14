import { SAMPLES, type Sample } from '../core/samples';
import { STATUS } from './bits';
import type { ProofView } from './proofView';
import saved from './proof.saved.json';

/**
 * The first thing a visitor sees: one real request, marked up.
 * Nothing here is drawn by hand. It is the engine's result for the saved "Short and vague" sample,
 * stored by `npm run proof` so the first screen does not wait for the engine to start, and a test
 * fails if the stored copy ever differs from what the engine returns. "Open this example" runs it live.
 */
export function ProofSheet({ onOpen }: { onOpen: (s: Sample) => void }) {
  const sample = SAMPLES.find((s) => s.id === 'short') ?? SAMPLES[0];
  const a = saved as ProofView;

  return (
    <aside className="proof" aria-label="An example, checked by BriefReady">
      <div className="proof-sheet">
        <p className="proof-tag">Example, already checked</p>
        <p className="proof-label">A client writes</p>
        <p className="proof-msg">
          {'“'}
          {a.segs.map((s) =>
            s.cls ? (
              <mark key={s.start} className={s.cls}>
                {a.text.slice(s.start, s.end)}
              </mark>
            ) : (
              <span key={s.start}>{a.text.slice(s.start, s.end)}</span>
            ),
          )}
          {'”'}
        </p>

        <p className="proof-label">BriefReady answers</p>
        <ul className="proof-notes">
          {a.notes.map((i) => (
            <li key={i.id} className={`pn pn-${i.label}`}>
              <div className="pn-head">
                <q>{i.quote}</q>
                <span className={`chip chip-${i.label}`}>
                  <span aria-hidden="true">{STATUS[i.label].icon}</span> {STATUS[i.label].word}
                </span>
              </div>
              <p className="pn-body">
                <b>{i.name}.</b> {i.reason}
              </p>
            </li>
          ))}
        </ul>

        {a.missing.length > 0 && (
          <div className="proof-missing">
            <p>
              <b>{a.missing.length} decisions are not in the message.</b> They become questions, never guesses.
            </p>
            <ul>
              {a.missing.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </div>
        )}

        <p className="proof-verdict">{a.verdict}</p>
        <div className="proof-foot">
          <button type="button" className="ghost small" onClick={() => onOpen(sample)}>
            Open this example
          </button>
          <span className="muted tiny">The engine&rsquo;s own result for the sentence in the problem statement, not a drawing.</span>
        </div>
      </div>
    </aside>
  );
}
