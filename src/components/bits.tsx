import type { Item, Status } from '../core/types';

/** Every label is an icon AND a word, so it never depends on colour alone. */
const STATUS: Record<Status, { icon: string; word: string }> = {
  confirmed: { icon: '✓', word: 'Confirmed' },
  unclear: { icon: '?', word: 'Unclear' },
  missing: { icon: '○', word: 'Missing' },
  'not-checked': { icon: '–', word: 'Not checked' },
};

export function StatusChip({ status }: { status: Status }) {
  const s = STATUS[status];
  return (
    <span className={`chip chip-${status}`}>
      <span aria-hidden="true">{s.icon}</span> {s.word}
    </span>
  );
}

export function ItemChip({ item }: { item: Item }) {
  if (item.ruledOut) {
    return (
      <span className="chip chip-not-checked">
        <span aria-hidden="true">{'\u2715'}</span> Ruled out by the client
      </span>
    );
  }
  if (item.suggestion && item.label === 'confirmed') {
    return (
      <span className="chip chip-not-checked">
        <span aria-hidden="true">{'–'}</span> Keyword match, not checked
      </span>
    );
  }
  return item.label === 'confirmed' ? (
    <span className="chip chip-confirmed">
      <span aria-hidden="true">{'✓'}</span> {item.limit ? 'Client said (a limit)' : 'Client said'}
    </span>
  ) : (
    <span className="chip chip-unclear">
      <span aria-hidden="true">?</span> To be confirmed
    </span>
  );
}

const STEPS = ['Paste the request', 'AI points at words', 'Code checks every pointer', 'You review and edit', 'Copy and send'];

export function Steps({ at }: { at: number }) {
  return (
    <ol className="steps" aria-label="How BriefReady works">
      {STEPS.map((label, i) => (
        <li key={label} className={i + 1 === at ? 'now' : i + 1 < at ? 'done' : ''} aria-current={i + 1 === at ? 'step' : undefined}>
          <span className="step-n">{i + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}
