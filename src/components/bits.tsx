import type { ChecklistKind, DecisionState, Item, Status } from '../core/types';
import { decisionName } from '../core/catalog';
import type { AiState } from '../api';

/** Every label is an icon AND a word, so it never depends on colour alone. */
export const STATUS: Record<Status, { icon: string; word: string }> = {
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
  if (item.setAside) {
    return (
      <span className="chip chip-added">
        <span aria-hidden="true">{'↷'}</span> Set aside by you
      </span>
    );
  }
  if (item.answered) {
    return (
      <span className="chip chip-not-checked">
        <span aria-hidden="true">{'↓'}</span> {item.ruledOut ? 'Ruled out earlier, asked for since' : 'Earlier wording, answered since'}
      </span>
    );
  }
  if (item.ruledOut) {
    return (
      <span className="chip chip-not-checked">
        <span aria-hidden="true">{'✕'}</span> Ruled out by the client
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

/** The mark: a sheet with one highlighted line. */
export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="#1f4fd8" />
      <rect x="5.5" y="12.6" width="21" height="7.6" rx="2.2" fill="#c9f2d0" />
      <rect x="8" y="7.4" width="12" height="2.6" rx="1.3" fill="#ffffff" />
      <rect x="8" y="15.1" width="16" height="2.6" rx="1.3" fill="#131a26" />
      <rect x="8" y="22.8" width="9" height="2.6" rx="1.3" fill="#ffffff" />
    </svg>
  );
}

export function Lock() {
  return (
    <svg className="icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <rect x="3" y="7" width="10" height="7" rx="1.6" fill="currentColor" />
      <path d="M5.2 7V5.2a2.8 2.8 0 0 1 5.6 0V7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

const RULES_ONLY = ': word rules only';
const AI_TEXT: Record<Exclude<AiState, 'unknown'>, { label: string; more?: string; title: string }> = {
  ready: { label: 'Live AI is ready', title: 'An AI key is set on this server. The first request you check shows whether the AI answers.' },
  on: { label: 'Live AI is on', title: 'The last request was answered by the AI, then checked by code.' },
  limit: { label: 'Live AI allowance is used up for now', more: RULES_ONLY, title: 'The free daily or per-minute allowance is used up. The word rules still run, and you can try again later.' },
  off: { label: 'Live AI is off', more: RULES_ONLY, title: 'No AI key is set on this server. Samples still work, and the word rules still run.' },
  trouble: { label: 'Live AI is not answering', more: RULES_ONLY, title: 'The last AI call failed. The word rules still run, and you can try again.' },
};

/**
 * Says whether a pasted request will reach the AI. It follows what the last real call did, not only a setting.
 * The second half (the model name, or "word rules only") is left out on a phone, where the header has one line for it.
 */
export function AiBadge({ state, model }: { state: AiState; model?: string }) {
  if (state === 'unknown') return null;
  const t = AI_TEXT[state];
  const tone = state === 'ready' || state === 'on' ? 'ok' : 'warn';
  const more = state === 'on' && model ? ` (${model})` : t.more;
  return (
    <span className={`ai ai-${tone} ai-${state}`} title={t.title} role="status">
      <span className="ai-dot" aria-hidden="true" />
      <span>
        {t.label}
        {more && <span className="ai-more">{more}</span>}
      </span>
    </span>
  );
}

/**
 * One block per decision, in checklist order, so the split between confirmed,
 * unclear and missing is seen at a glance. Each block is also a link to its decision.
 */
export function Meter({ decisions, kind, counter }: { decisions: DecisionState[]; kind: ChecklistKind; counter: string }) {
  const count = (s: Status) => decisions.filter((d) => d.status === s).length;
  return (
    <div className="meter" role="group" aria-label={counter}>
      <ol className="meter-blocks">
        {decisions.map((d) => {
          const name = `${decisionName(d.id, kind)}: ${STATUS[d.status].word.toLowerCase()}`;
          return (
            <li key={d.id}>
              <a href={`#decision-${d.id}`} className={`meter-block m-${d.status}`} title={name} aria-label={`${d.number}. ${name}`}>
                {d.number}
              </a>
            </li>
          );
        })}
      </ol>
      <ul className="meter-counts">
        {(['confirmed', 'unclear', 'missing', 'not-checked'] as Status[])
          .filter((s) => count(s) > 0)
          .map((s) => (
            <li key={s} className={`mc mc-${s}`}>
              <span className="mc-key" aria-hidden="true" />
              <b>{count(s)}</b> {STATUS[s].word.toLowerCase()}
            </li>
          ))}
      </ul>
    </div>
  );
}

const METHOD: { head: string; body: string }[] = [
  {
    head: 'The AI only points.',
    body: 'It may return three things per point: which decision, which heading, and the exact words it is pointing at. It never writes your brief.',
  },
  {
    head: 'Code checks every pointer.',
    body: 'If the words are not in the message, the claim is blocked and shown to you. Vague words, “maybe”, “not”, “next Friday” and two different answers all turn a point Unclear. So do “shayad”, “nahi” and “kal” in Hinglish.',
  },
  {
    head: 'You decide.',
    body: 'Link words yourself, add your own details (marked as yours, never as the client’s), then copy the brief and the questions. When the client replies, paste the reply: the same checks update the brief.',
  },
];

/** The three real steps, in order. */
export function Method() {
  return (
    <ol className="method-steps">
      {METHOD.map((m, i) => (
        <li key={m.head}>
          <span className="method-n" aria-hidden="true">
            {i + 1}
          </span>
          <p>
            <b>{m.head}</b> {m.body}
          </p>
        </li>
      ))}
    </ol>
  );
}

/** Shown while the AI answers: the wait explains the method instead of hiding it. */
export function Progress() {
  return (
    <ol className="progress" aria-label="Checking this request" role="status">
      <li className="p-done">
        <span className="p-mark" aria-hidden="true">
          {'✓'}
        </span>
        Private details hidden
      </li>
      <li className="p-now">
        <span className="p-mark p-spin" aria-hidden="true" />
        The AI is pointing at words
      </li>
      <li className="p-next">
        <span className="p-mark" aria-hidden="true">
          3
        </span>
        Code checks every pointer
      </li>
    </ol>
  );
}
