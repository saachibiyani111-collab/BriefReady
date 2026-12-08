/**
 * The three things the user copies: the draft brief, the deliverables checklist
 * and the message to the client. All three are built from labels and quotes;
 * no sentence about the project is written by a model.
 */
import type { Analysis, DecisionState, Item, Question } from './types';
import { DECISIONS, HEADINGS, HEADING_NAMES, decisionName } from './catalog';
import { clip } from './text';

/** The fixed last line of every brief. */
export const FOOTER = 'Items marked To be confirmed are not yet included in the price or timeline.';

const STATUS_WORD: Record<DecisionState['status'], string> = {
  confirmed: 'CONFIRMED',
  unclear: 'UNCLEAR (To be confirmed)',
  missing: 'MISSING (To be confirmed)',
  'not-checked': 'NOT CHECKED (To be confirmed)',
};

export function sourceTag(item: Item): string {
  if (item.ruledOut) return 'Ruled out by the client';
  if (item.suggestion && item.label === 'confirmed') return 'Keyword match, not checked';
  return item.label === 'confirmed' ? 'Client said' : 'To be confirmed';
}

/** Why an item is Unclear. A conflict is printed once per decision, not on every item. */
const reasonLine = (item: Item, skipConflict = false): string => {
  const reasons = item.reasons.filter((r) => !(skipConflict && r.kind === 'conflict'));
  if (!reasons.length) return '';
  return `     ${item.ruledOut ? '' : 'Unclear because: '}${reasons.map((r) => r.text).join(' ')}`;
};

function decisionBlock(a: Analysis, d: DecisionState): string[] {
  const lines = [`${d.number}. ${decisionName(d.id, a.kind)}: ${STATUS_WORD[d.status]}`];
  if (d.conflict) lines.push(`   ! ${d.conflict}`);
  for (const item of d.items) {
    lines.push(`   - ${sourceTag(item)}: "${clip(item.quote, 160)}"`);
    const why = reasonLine(item, true);
    if (why) lines.push(why);
  }
  if (d.note) lines.push(`   - ${d.note}`);
  if (d.status === 'missing') lines.push('   - Not mentioned in the message.');
  if (d.status === 'not-checked' && !d.items.length) lines.push('   - Not checked: the AI step did not run.');
  for (const add of d.added) lines.push(`   - You added (not confirmed): ${add.text}`);
  return lines;
}

export function briefText(a: Analysis): string {
  const out: string[] = ['PROJECT BRIEF (DRAFT)', '', `Status: ${a.verdict.headline}`, a.counter, ''];
  const price = a.decisions.filter((d) => d.tier === 'price');
  const start = a.decisions.filter((d) => d.tier === 'start');
  out.push('NEEDED BEFORE GIVING A PRICE');
  for (const d of price) out.push(...decisionBlock(a, d));
  if (start.length) {
    out.push('', 'NEEDED BEFORE STARTING WORK');
    for (const d of start) out.push(...decisionBlock(a, d));
  }

  const others = a.items.filter((i) => i.decision === 'none');
  if (others.length || a.wording.length) {
    out.push('', 'OTHER POINTS IN THE MESSAGE');
    for (const h of HEADINGS) {
      const group = others.filter((i) => i.heading === h);
      if (!group.length) continue;
      out.push(`${HEADING_NAMES[h]}:`);
      for (const item of group) {
        out.push(`   - ${item.limit && item.label === 'confirmed' ? 'Client said (a limit)' : sourceTag(item)}: "${clip(item.quote, 160)}"`);
        const why = reasonLine(item);
        if (why) out.push(why);
      }
    }
    if (a.wording.length) {
      out.push('Unclear wording:');
      for (const w of a.wording) out.push(`   - To be confirmed: "${w.quote}" (a vague word)`);
    }
  }

  out.push('', 'ORIGINAL REQUEST (unchanged)');
  out.push(`"${a.text.trim().length > 1500 ? a.text.trim().slice(0, 1500) + '…' : a.text.trim()}"`);
  out.push('', FOOTER);
  return out.join('\n');
}

export interface ChecklistRow {
  id: string;
  text: string;
  tag: 'Client said' | 'To be confirmed' | 'You added (not confirmed)' | 'Client said (a limit)';
  group: 'deliver' | 'limit';
}

/**
 * True when `inner` only repeats words that `outer` already quotes: "5 page" inside "5 page website".
 * Two quotes of exactly the same words count once, the first one.
 */
function repeats(inner: Item, outer: Item, list: Item[]): boolean {
  if (inner === outer || outer.start > inner.start || inner.end > outer.end) return false;
  const longer = outer.end - outer.start > inner.end - inner.start;
  return longer || list.indexOf(outer) < list.indexOf(inner);
}

/** The same quotes, without the ones that only repeat part of another quote in the list. */
export function withoutRepeats(items: Item[], same: (a: Item, b: Item) => boolean = () => true): Item[] {
  return items.filter((inner) => !items.some((outer) => same(inner, outer) && repeats(inner, outer, items)));
}

/** What will be handed over, in the client's own words, each line with its source. */
export function checklistRows(a: Analysis): ChecklistRow[] {
  const rows: ChecklistRow[] = [];
  const tagOf = (item: Item): ChecklistRow['tag'] => (item.label === 'confirmed' && !item.suggestion ? 'Client said' : 'To be confirmed');
  const listed = a.decisions
    .filter((d) => d.id === 'what' || d.id === 'pages' || d.id === 'features')
    .flatMap((d) => d.items.filter((item) => !item.vagueOnly && !item.ruledOut));
  // A quote shown under two decisions ("5 page website" and "5 page") is one line to deliver, as long as both carry the same source tag.
  const kept = new Set(withoutRepeats(listed, (x, y) => tagOf(x) === tagOf(y)));
  for (const d of a.decisions) {
    if (d.id !== 'what' && d.id !== 'pages' && d.id !== 'features') continue;
    for (const item of d.items) {
      if (!kept.has(item)) continue;
      rows.push({
        id: item.id,
        text: clip(item.quote, 140),
        tag: tagOf(item),
        group: 'deliver',
      });
    }
    for (const add of d.added) rows.push({ id: add.id, text: add.text, tag: 'You added (not confirmed)', group: 'deliver' });
  }
  for (const item of a.items) {
    if (item.decision === 'none' && item.limit) {
      rows.push({
        id: item.id,
        text: clip(item.quote, 140),
        tag: item.label === 'confirmed' ? 'Client said (a limit)' : 'To be confirmed',
        group: 'limit',
      });
    }
  }
  return rows;
}

export function checklistText(a: Analysis): string {
  const rows = checklistRows(a);
  const deliver = rows.filter((r) => r.group === 'deliver');
  const limits = rows.filter((r) => r.group === 'limit');
  const out: string[] = ['DELIVERABLES CHECKLIST (DRAFT)', ''];
  if (!deliver.length) out.push('Nothing to deliver is stated clearly yet. See the questions for the client.');
  for (const r of deliver) out.push(`[ ] ${r.tag === 'You added (not confirmed)' ? r.text : `"${r.text}"`}  (${r.tag})`);
  if (limits.length) {
    out.push('', 'Must not include:');
    for (const r of limits) out.push(`[ ] "${r.text}"  (${r.tag})`);
  }
  out.push('', FOOTER);
  return out.join('\n');
}

/** The read-back: the client's own words, so they can see what was understood. */
export function readBack(a: Analysis): string[] {
  const confirmed = withoutRepeats(a.items.filter((i) => i.label === 'confirmed' && !i.suggestion && !i.vagueOnly));
  return confirmed.slice(0, 6).map((i) => `"${clip(i.quote, 110)}"`);
}

export interface MessageOptions {
  style: 'whatsapp' | 'email';
  questions: Question[];
  hints: boolean;
  /** Question text the user edited, by question id. */
  edits?: Record<string, string>;
}

export function messageText(a: Analysis, opts: MessageOptions): string {
  const wa = opts.style === 'whatsapp';
  const bold = (s: string) => (wa ? `*${s}*` : s);
  const bullet = wa ? '•' : '-';
  const understood = readBack(a);
  const lines: string[] = [];
  if (!wa) lines.push('Subject: A few questions before I send you a price', '');
  lines.push(wa ? 'Hi! Thanks for your message.' : 'Hi,', '');
  if (!wa) lines.push('Thank you for your message.');
  lines.push('Before I send a price, I want to be sure I have understood it correctly.', '');
  if (understood.length) {
    lines.push(bold('What I have understood so far, in your words:'));
    for (const u of understood) lines.push(`${bullet} ${u}`);
  } else {
    lines.push(bold('You wrote:'));
    lines.push(`"${clip(a.text, 220)}"`);
  }
  lines.push('');
  if (opts.questions.length) {
    lines.push(bold('What I still need from you:'));
    opts.questions.forEach((q, i) => {
      const text = (opts.edits?.[q.id] ?? q.text).trim();
      lines.push(`${i + 1}. ${text}${opts.hints && q.hint ? ` (Answer: ${q.hint})` : ''}`);
    });
    lines.push('', 'Once I have these, I will send you the price and the timeline.');
  } else {
    lines.push('I have what I need for now. I will send you the price and the timeline.');
  }
  if (!wa) lines.push('', 'Thanks,');
  return lines.join('\n');
}

/** A one-line reason a decision blocks a price. */
export const whyItMatters = (d: DecisionState): string => DECISIONS[d.id].why;
