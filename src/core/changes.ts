/**
 * What a reply changed.
 *
 * Two runs of the same checks are compared: the conversation without the reply,
 * and the conversation with it. Nothing here decides anything. It only reports
 * which labels moved, and it quotes the reply words that moved them.
 */
import type { Analysis, DecisionId, Item, Status } from './types';
import { decisionName } from './catalog';

export type ChangeKind = 'settled' | 'two-answers' | 'still-open' | 'reopened' | 'new-detail' | 'moved';

export interface Change {
  decision: DecisionId;
  number: number;
  name: string;
  from: Status;
  to: Status;
  kind: ChangeKind;
  /** The reply's own words for this decision. Never empty: a line with no reply quote is not a change. */
  quotes: Item[];
  /** Earlier words this reply answered. */
  answered: Item[];
  /** One plain line saying what happened. The reply's own words are in `quotes`. */
  text: string;
  /** For a line that is still open: the check that held it. */
  why: string;
  /** The questions that were waiting for this answer, and that the reply settled. */
  settles: string[];
  /** For a line that is still open: what there is to ask now. */
  stillToAsk: string[];
}

export interface ChangeList {
  /** Which message this is about. */
  part: number;
  verdictBefore: string;
  verdictAfter: string;
  verdictMoved: boolean;
  counterBefore: string;
  counterAfter: string;
  changes: Change[];
  /** Pointers made for this reply whose words are not in it. */
  blocked: number;
  /** Decisions that were open before the reply and that the reply says nothing about. */
  untouched: { decision: DecisionId; name: string; status: Status }[];
}

const STATUS: Record<Status, string> = { confirmed: 'Confirmed', unclear: 'Unclear', missing: 'Missing', 'not-checked': 'Not checked' };
export const statusWord = (s: Status): string => STATUS[s];

/** `before` is the conversation up to the reply, `after` includes it. `part` is the reply's index. */
export function replyChanges(before: Analysis, after: Analysis, part: number): ChangeList {
  const changes: Change[] = [];
  const untouched: ChangeList['untouched'] = [];
  for (const d of after.decisions) {
    const was = before.decisions.find((x) => x.id === d.id);
    const from: Status = was?.status ?? 'missing';
    const quotes = d.items.filter((i) => i.part === part);
    const name = decisionName(d.id, after.kind);
    if (!quotes.length) {
      if (from !== 'confirmed') untouched.push({ decision: d.id, name, status: d.status });
      continue;
    }
    const answered = d.items.filter((i) => i.part < part && i.answered && !was?.items.find((x) => x.id === i.id)?.answered);
    const twoAnswers = quotes.some((q) => q.reasons.some((r) => r.kind === 'conflict' && r.ask)) || Boolean(d.items.some((i) => i.part < part && i.reasons.some((r) => r.kind === 'conflict' && r.ask) && !was?.items.find((x) => x.id === i.id)?.reasons.some((r) => r.kind === 'conflict' && r.ask)));
    let kind: ChangeKind;
    let text: string;
    let why = '';
    if (twoAnswers) {
      kind = 'two-answers';
      text = 'The reply does not agree with an earlier message. Both answers are shown side by side, and this stays Unclear until one is picked.';
    } else if (d.status === 'confirmed' && from !== 'confirmed') {
      kind = 'settled';
      text = 'Settled by the reply.';
    } else if (d.status === 'confirmed') {
      kind = 'new-detail';
      text = 'Already confirmed. The reply adds to it.';
    } else if (d.status === 'unclear' && from === 'confirmed') {
      // A reply can only ever make a label more cautious. Here it did.
      kind = 'reopened';
      text = 'This was Confirmed. The reply brings it up again without settling it, so it is open again.';
      why = quotes.flatMap((q) => q.reasons)[0]?.text ?? d.note;
    } else if (d.status === 'unclear') {
      kind = 'still-open';
      text = quotes.some((q) => q.suggestion)
        ? 'The reply mentions this, but the AI did not read it. A keyword match confirms nothing.'
        : 'The reply speaks to this, but not clearly enough to settle it.';
      why = quotes.flatMap((q) => q.reasons)[0]?.text ?? d.note;
    } else {
      kind = 'moved';
      text = 'The reply mentions this.';
    }
    // Each answer is tied to the question it settles: the questions that were open for this decision before the reply.
    const askedBefore = before.questions.filter((q) => q.decision === d.id && q.kind !== 'assumed').map((q) => q.text);
    const askedNow = after.questions.filter((q) => q.decision === d.id && q.kind !== 'assumed').map((q) => q.text);
    const settles = d.status === 'confirmed' ? askedBefore.filter((q) => !askedNow.includes(q)) : [];
    const stillToAsk = d.status === 'confirmed' ? [] : askedNow;
    changes.push({ decision: d.id, number: d.number, name, from, to: d.status, kind, quotes, answered, text, why, settles, stillToAsk });
  }
  return {
    part,
    verdictBefore: before.verdict.headline,
    verdictAfter: after.verdict.headline,
    verdictMoved: before.verdict.headline !== after.verdict.headline,
    counterBefore: before.counter,
    counterAfter: after.counter,
    changes,
    blocked: after.blocked.filter((b) => b.part === part).length,
    untouched,
  };
}
