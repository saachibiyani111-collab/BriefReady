/**
 * Shared types for BriefReady.
 *
 * The one idea behind every type here: "no quote, no claim".
 * The AI (or a keyword rule, or the user) only POINTS at words in the client's
 * message. Code checks every pointer and decides every label.
 */

/**
 * Every decision BriefReady knows. A checklist is a list of ten of them (five for the general list).
 * The first ten are the website list. The next four belong to a mobile app, the last five to logo and branding work.
 */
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
  | 'hosting'
  | 'platforms'
  | 'accounts'
  | 'publishing'
  | 'support'
  | 'usage'
  | 'concepts'
  | 'rights'
  | 'nametext'
  | 'formats';

/** A pointer may also carry a stated point that fits none of the decisions. */
export type DecisionSlot = DecisionId | 'none';

/** The five headings a stated point is filed under. */
export type Heading = 'deliverables' | 'features' | 'constraints' | 'dates' | 'responsibilities';

/** A label belongs to one quoted item. Only code sets it. */
export type Label = 'confirmed' | 'unclear';

/** A status belongs to one decision. "missing" is decided by code, never by the AI. */
export type Status = 'confirmed' | 'unclear' | 'missing' | 'not-checked';

/** Where the pointers came from. */
export type Mode = 'ai' | 'sample' | 'rules';

/** Which checklist a request is checked against. */
export type ChecklistKind = 'website' | 'app' | 'brand' | 'general';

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
  /** For two answers given in two messages: the question to send, with both quotes in it. */
  ask?: string;
}

/**
 * One message of a conversation: the first message, or a reply pasted later.
 * All of them sit in one text, so every position means the same thing everywhere.
 */
export interface Part extends Span {
  /** 0 is the first message, 1 the first reply. */
  index: number;
  /** "the first message", "the reply", "reply 2". */
  name: string;
  /** Where this message's pointers came from. */
  mode: Mode;
  /** Set when this message is a pasted WhatsApp chat: who is in it, and whose lines are read as the client's. */
  chat?: { senders: { name: string; messages: number }[]; client: string; guessed: boolean };
}

/**
 * One stretch of the client's own words, in the order they were written.
 * A plain message is one turn. A pasted chat has one turn each time the client speaks.
 * The conversation rules ("a later clear answer settles an earlier vague one") run turn by turn.
 */
export interface Turn extends Span {
  index: number;
  /** The pasted message this turn is in. */
  part: number;
  /** "the first message", "the reply", "the 10:15 pm message". */
  name: string;
  /** The time on the chat header, when there is one. */
  time?: string;
}

/** A reply from the client, checked the same way as the first message. */
export interface ReplyInput {
  text: string;
  pointers: unknown;
  mode?: Mode;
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
  /** Which message of the conversation the words are in: 0 is the first message. */
  part: number;
  /** Which turn of the conversation the words are in. Same as `part` unless a message is a pasted chat. */
  turn: number;
  /** A later message gave a clear answer to this, so it no longer needs asking. The words stay on show. */
  answered: boolean;
  /**
   * The client gave two answers and the user picked the other one. This one stays on show, exactly as the
   * client wrote it, but it is not used: it confirms nothing, blocks nothing and rules nothing out.
   */
  setAside: boolean;
}

/** A pointer that failed check 1. It is shown, never used. */
export interface Blocked {
  pointer: Pointer;
  why: 'not-found' | 'too-long' | 'empty';
  origin: Origin;
  /** Which message the pointer was made for. A quote must be in that message, not in another one. */
  part: number;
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
  /** The whole conversation as one text: the first message, then each reply after a blank line. */
  text: string;
  /** Where each message starts and ends in `text`. One entry when there is no reply. */
  parts: Part[];
  /** The client's turns, in order. One per message, or one each time the client speaks in a pasted chat. */
  turns: Turn[];
  /** Every stretch that is not the client's own words (chat headers, the other person's lines). Never quoted. */
  outside: Span[];
  /** Hindi/Marathi words (in English letters or Devanagari) were noticed, so the Hindi/Marathi word lists were used too. */
  hinglish: string[];
  /** True when Devanagari script (Hindi or Marathi) was noticed in the message. */
  devanagari?: boolean;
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
