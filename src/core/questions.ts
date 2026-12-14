/**
 * Questions to put to the client.
 *
 * Every question is a fixed template filled with the client's own words.
 * A hint names the FORM of the answer (a date, a list). It never suggests an answer.
 */
import type { ChecklistKind, DecisionId, DecisionState, Item, Question, Reason, ReasonKind } from './types';
import { askFor, infoFor } from './catalog';
import { clip } from './text';

/** Which reason decides the wording of the question when an item has several. */
const PRIORITY: ReasonKind[] = [
  'conflict', 'range', 'negation', 'question', 'deferral', 'hedge', 'approx', 'relative-date', 'open-list',
  'vague', 'negative', 'no-date', 'no-amount', 'injection', 'language',
];

const mainReason = (item: Item): Reason | undefined =>
  [...item.reasons].sort((a, b) => PRIORITY.indexOf(a.kind) - PRIORITY.indexOf(b.kind))[0];

function forUnclearItem(item: Item, id: DecisionId, kind: ChecklistKind): { text: string; hint: string } {
  const info = infoFor(id, kind);
  const base = askFor(id, kind);
  const said = `"${clip(item.quote, 100)}"`;
  const r = mainReason(item);
  // A list (features, platforms, file formats, places of use) is asked about item by item.
  const listed = id === 'features' || id === 'platforms' || id === 'formats' || id === 'usage';
  switch (r?.kind) {
    case 'range':
      return { text: `You said ${said}. Which single figure should I plan for?`, hint: 'one number' };
    case 'negation':
      return {
        text: `You mentioned ${said}, and the same part of your message says "${r.word}". Should I include it or leave it out?`,
        hint: 'include it, or leave it out',
      };
    case 'question':
      return { text: `You asked about ${said}. Is that a fixed requirement for you?`, hint: 'yes or no' };
    case 'deferral':
      return { text: `You said ${said} and that it would be settled later. Can we settle it now? ${base}`, hint: info.hint };
    case 'hedge':
      return listed
        ? { text: `You said ${said}. Should I include this in the price?`, hint: 'yes or no' }
        : { text: `You said ${said}. ${info.askExact ?? base}`, hint: info.hint };
    case 'approx':
      return { text: `You said ${said}. ${info.askExact ?? base}`, hint: info.hint };
    case 'relative-date':
      return { text: `You said ${said}. Which calendar date is that?`, hint: 'a calendar date' };
    case 'open-list':
      return { text: `You said ${said} and left the list open ("${r.word}"). What else belongs on the list?`, hint: 'the full list' };
    case 'injection':
    case 'language':
      return { text: base, hint: info.hint };
    default:
      return { text: `You said ${said}. ${base}`, hint: info.hint };
  }
}

export function buildQuestions(decisions: DecisionState[], wording: Item[], kind: ChecklistKind): Question[] {
  const blockers: Question[] = [];
  const later: Question[] = [];
  const assumed: Question[] = [];

  for (const d of decisions) {
    const info = infoFor(d.id, kind);
    const isBlocker = d.tier === 'price';
    const bucket = isBlocker ? blockers : later;
    const push = (id: string, text: string, hint: string, qKind: Question['kind']) =>
      bucket.push({ id, decision: d.id, text, hint, blocker: isBlocker, kind: qKind });

    if (d.status === 'missing' || d.status === 'not-checked') {
      push(`${d.id}:missing`, askFor(d.id, kind), info.hint, 'missing');
    } else if (d.status === 'unclear') {
      const confirmed = d.items.filter((i) => i.label === 'confirmed' && !i.suggestion);
      // An item a later message has answered needs no question any more.
      const open = d.items.filter((i) => i.label === 'unclear' && !i.ruledOut && !i.answered && !(i.vagueOnly && confirmed.length > 0));
      const conflict = open.map((i) => i.reasons.find((r) => r.kind === 'conflict')).find(Boolean);
      if (conflict?.ask) {
        // Two answers in two messages: the question quotes both.
        push(`${d.id}:conflict`, conflict.ask, 'one of them', 'unclear');
      } else if (conflict && (d.id === 'what' || d.id === 'platforms')) {
        push(`${d.id}:conflict`, `You mentioned ${conflict.word}. ${d.id === 'what' ? 'Which one do you want made?' : 'Which should I build for: one of them, or both?'}`, d.id === 'what' ? 'one of them' : 'one of them, or both', 'unclear');
      } else if (conflict && d.id === 'content') {
        push(`${d.id}:conflict`, 'Your message says both of us will provide the same thing. Who will provide the text, and who the photos and logo?', 'you or me, for each', 'unclear');
      } else if (conflict) {
        push(
          `${d.id}:conflict`,
          `Your message gives more than one answer here: ${conflict.word}. Which one should I plan for?`,
          d.id === 'pages' || d.id === 'revisions' || d.id === 'concepts' ? 'one number' : d.id === 'budget' ? 'one amount' : d.id === 'deadline' ? 'one date' : 'one of them',
          'unclear',
        );
      }
      // A list (features) gets one question per open item, at most three.
      // A decision with one answer (pages, deadline, budget...) gets one question.
      const limit = conflict ? 1 : d.id === 'features' ? 3 : d.id === 'platforms' || d.id === 'formats' || d.id === 'usage' ? 2 : 1;
      const seen = new Set<string>();
      let asked = conflict ? 1 : 0;
      for (const item of open) {
        if (asked >= limit) break;
        const q = forUnclearItem(item, d.id, kind);
        if (seen.has(q.text)) continue;
        seen.add(q.text);
        push(`${item.id}:q`, q.text, q.hint, 'unclear');
        asked++;
      }
      if (d.note && confirmed.length && d.id === 'pages') {
        push(`${d.id}:partial`, `You said "${clip(confirmed[0].quote, 100)}". Which pages should the website have in all?`, info.hint, 'unclear');
      } else if (d.note && confirmed.length && d.id === 'hosting') {
        const part = d.note.startsWith('Only the domain') ? 'hosting' : 'domain name';
        push(`${d.id}:partial`, `You said "${clip(confirmed[0].quote, 100)}". Who will arrange the ${part}?`, 'you or me', 'unclear');
      } else if (d.note && confirmed.length) {
        const part = d.note.startsWith('Only the text') ? 'photos and logo' : d.note.startsWith('Only the images') ? 'text' : 'text, and who the photos and logo';
        push(`${d.id}:partial`, `You said "${clip(confirmed[0].quote, 100)}". Who will provide the ${part}?`, 'you or me', 'unclear');
      }
    }

    for (const a of d.added) {
      const detail = a.text.trim().replace(/[.!?]+$/, '');
      assumed.push({
        id: `added:${a.id}`,
        decision: d.id,
        text: `I've assumed ${detail}. Is that right?`,
        hint: 'yes or no',
        blocker: false,
        kind: 'assumed',
      });
    }
  }

  const words: Question[] = wording.map((w) => ({
    id: `wording:${w.id}`,
    decision: 'none',
    text: `You said "${clip(w.quote, 60)}". What does that mean for this project?`,
    hint: 'a line or two',
    blocker: false,
    kind: 'wording',
  }));

  return [...blockers, ...assumed, ...later, ...words];
}
