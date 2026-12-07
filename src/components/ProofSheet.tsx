import { useMemo } from 'react';
import type { DecisionId } from '../core/types';
import { SAMPLES, type Sample } from '../core/samples';
import { analyze } from '../core/analyze';
import { decisionName } from '../core/catalog';
import { segments } from './Original';
import { STATUS } from './bits';

/**
 * The first thing a visitor sees: one real request, marked up.
 * Nothing here is drawn by hand. The engine checks the saved "Short and vague"
 * sample and this component prints what it says, so the picture cannot drift
 * from what the tool really does.
 */
export function ProofSheet({ onOpen }: { onOpen: (s: Sample) => void }) {
  const sample = SAMPLES.find((s) => s.id === 'short') ?? SAMPLES[0];
  const a = useMemo(() => analyze({ text: sample.text, pointers: sample.pointers, mode: 'sample' }), [sample]);
  const marks = [...a.items, ...a.wording];
  const segs = segments(a.text, marks, []);
  const notes = a.items.filter((i) => i.decision !== 'none').sort((x, y) => x.start - y.start);
  const missing = a.decisions.filter((d) => d.status === 'missing');

  return (
    <aside className="proof" aria-label="An example, checked by BriefReady">
      <div className="proof-sheet">
        <p className="proof-tag">Example, already checked</p>
        <p className="proof-label">A client writes</p>
        <p className="proof-msg">
          {'“'}
          {segs.map((s) =>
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
          {notes.map((i) => (
            <li key={i.id} className={`pn pn-${i.label}`}>
              <div className="pn-head">
                <q>{i.quote}</q>
                <span className={`chip chip-${i.label}`}>
                  <span aria-hidden="true">{STATUS[i.label].icon}</span> {STATUS[i.label].word}
                </span>
              </div>
              <p className="pn-body">
                <b>{decisionName(i.decision as DecisionId, a.kind)}.</b>{' '}
                {i.reasons[0] ? i.reasons[0].text : 'The client said this, in these words.'}
              </p>
            </li>
          ))}
        </ul>

        {missing.length > 0 && (
          <div className="proof-missing">
            <p>
              <b>{missing.length} decisions are not in the message.</b> They become questions, never guesses.
            </p>
            <ul>
              {missing.map((d) => (
                <li key={d.id}>{decisionName(d.id, a.kind)}</li>
              ))}
            </ul>
          </div>
        )}

        <p className="proof-verdict">{a.verdict.headline}</p>
        <div className="proof-foot">
          <button type="button" className="ghost small" onClick={() => onOpen(sample)}>
            Open this example
          </button>
          <span className="muted tiny">The real result for the sentence in the problem statement, not a drawing.</span>
        </div>
      </div>
    </aside>
  );
}
