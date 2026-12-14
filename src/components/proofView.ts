import type { DecisionId, Label } from '../core/types';
import type { Sample } from '../core/samples';
import { analyze } from '../core/analyze';
import { decisionName } from '../core/catalog';
import { segments } from './Original';

/** What the example card on the start page prints: the engine's result for one sample, and nothing else. */
export interface ProofView {
  text: string;
  segs: { start: number; end: number; cls: string }[];
  notes: { id: string; quote: string; label: Label; name: string; reason: string }[];
  missing: string[];
  verdict: string;
}

/**
 * Run the engine on a sample and keep what the card shows.
 * `npm run proof` saves this for the "Short and vague" sample in proof.saved.json, so the first screen
 * does not wait for the engine to start. A test fails if the saved copy ever differs from this.
 */
export function proofView(sample: Sample): ProofView {
  const a = analyze({ text: sample.text, pointers: sample.pointers, mode: 'sample' });
  const marks = [...a.items, ...a.wording];
  return {
    text: a.text,
    segs: segments(a.text, marks, []).map((s) => ({ start: s.start, end: s.end, cls: s.cls ?? '' })),
    notes: a.items
      .filter((i) => i.decision !== 'none')
      .sort((x, y) => x.start - y.start)
      .map((i) => ({
        id: i.id,
        quote: i.quote,
        label: i.label,
        name: decisionName(i.decision as DecisionId, a.kind),
        reason: i.reasons[0] ? i.reasons[0].text : 'The client said this, in these words.',
      })),
    missing: a.decisions.filter((d) => d.status === 'missing').map((d) => decisionName(d.id, a.kind)),
    verdict: a.verdict.headline,
  };
}
