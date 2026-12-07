/**
 * Shared types for BriefReady.
 *
 * The one idea behind every type here: "no quote, no claim".
 * The AI (or a keyword rule, or the user) only POINTS at words in the client's
 * message. Code checks every pointer and decides every label.
 */

/** The ten decisions a freelancer needs settled for a website job. */
export type DecisionId =
  | 'what'
  | 'pages'
  | 'features'
  | 'content'
  | 'deadline'
  | 'done'
  | 'budget'
  | 'design'
  | 'revisions'
  | 'hosting';

/** A pointer may also carry a stated point that fits none of the ten decisions. */
export type DecisionSlot = DecisionId | 'none';

/** The five headings a stated point is filed under. */
export type Heading = 'deliverables' | 'features' | 'constraints' | 'dates' | 'responsibilities';

/** A label belongs to one quoted item. Only code sets it. */
export type Label = 'confirmed' | 'unclear';

/** A status belongs to one decision. "missing" is decided by code, never by the AI. */
export type Status = 'confirmed' | 'unclear' | 'missing' | 'not-checked';

/** Where the pointers came from. */
export type Mode = 'ai' | 'sample' | 'rules';

export type ChecklistKind = 'website' | 'general';

/** Who pointed at the words. */
export type Origin = 'ai' | 'rule' | 'user';

export interface Span {
  start: number;
  end: number;
}

/** The only thing the AI is allowed to return: three slots. */
export interface Pointer {
  decision: DecisionSlot;
  heading: Heading;
  quote: string;
}

export type ReasonKind =
  | 'negation'
  | 'negative'
  | 'vague'
  | 'open-list'
  | 'hedge'
  | 'deferral'
  | 'question'
  | 'approx'
  | 'range'
  | 'relative-date'
  | 'no-date'
  | 'no-amount'
  | 'conflict'
  | 'language'
  | 'injection';

/** Why an item is Unclear. `check` is the number of the check that fired (0 = a guard). */
export interface Reason {
  check: 0 | 2 | 3 | 4 | 5;
  kind: ReasonKind;
  word: string;
  text: string;
}

export interface Item {
  /** Stable id: decision + position, so a removal survives a re-check. */
  id: string;
  decision: DecisionSlot;
  heading: Heading;
  start: number;
  end: number;
  /** Always sliced from the original message. Never text written by the AI. */
  quote: string;
  /** The whole sentence the quote sits in (check 2 shows it). */
  sentence: Span;
  label: Label;
  reasons: Reason[];
  origin: Origin;
  /** The quote is nothing but a vague word, e.g. "quickly". */
  vagueOnly: boolean;
  /** A stated limit, e.g. "Do not add a blog". */
  limit: boolean;
  /** Rules-only mode: a keyword match the AI never checked. It cannot confirm a decision. */
  suggestion: boolean;
  /** The client ruled this out in so many words ("Do not add a blog"), so there is nothing to ask. */
  ruledOut: boolean;
}

/** A pointer that failed check 1. It is shown, never used. */
export interface Blocked {
  pointer: Pointer;
  why: 'not-found' | 'too-long' | 'empty';
  origin: Origin;
}

/** A detail the user typed. It is never treated as something the client said. */
export interface Added {
  id: string;
  decision: DecisionId;
  text: string;
}

export interface UserLink {
  decision: DecisionSlot;
  start: number;
  end: number;
  /** For a point that fits no decision: which of the five headings to file it under. */
  heading?: Heading;
}

export interface DecisionState {
  id: DecisionId;
  number: number;
  tier: 'price' | 'start';
  status: Status;
  items: Item[];
  added: Added[];
  /** A decision-level remark, e.g. "Only the text is covered." */
  note: string;
  /** Check 5, said once for the whole decision instead of on every item. */
  conflict: string;
}

export interface Question {
  id: string;
  decision: DecisionSlot;
  text: string;
  /** The FORM of the answer wanted (a date, a list). Never a suggested answer. */
  hint: string;
  blocker: boolean;
  kind: 'missing' | 'unclear' | 'assumed' | 'wording';
}

export interface Verdict {
  level: 'not-ready' | 'price-ready' | 'start-ready';
  headline: string;
  detail: string;
  blockers: DecisionId[];
}

export interface Summary {
  pointed: number;
  found: number;
  blocked: number;
  duplicates: number;
  unclearByRules: number;
  addedByRules: number;
  userLinked: number;
}

export interface Counts {
  total: number;
  confirmed: number;
  unclear: number;
  missing: number;
  notChecked: number;
}

export interface Analysis {
  text: string;
  /** What was (or would be) sent to the AI: same length as `text`, private parts replaced. */
  masked: string;
  kind: ChecklistKind;
  mode: Mode;
  english: { ok: boolean; why: string };
  /** Sentences that look like orders to an AI tool. */
  injection: Span[];
  sentences: Span[];
  items: Item[];
  /** Vague words that belong to no decision, e.g. "simple". */
  wording: Item[];
  blocked: Blocked[];
  decisions: DecisionState[];
  verdict: Verdict;
  counts: Counts;
  counter: string;
  questions: Question[];
  summary: Summary;
  summaryLine: string;
}
