/**
 * One check = one Session. Sessions are saved in THIS browser only (localStorage).
 * There is no server storage and no account.
 */
import type { Added, ChecklistKind, Mode, Pointer, Span, UserLink } from './core/types';
import { BREAK, type AnalyzeInput } from './core/analyze';

/** What the client wrote back, pasted into an open brief. It is checked the same way as the first message. */
export interface Reply {
  id: string;
  at: number;
  text: string;
  pointers: Pointer[];
  mode: Mode;
  model?: string;
  ms?: number;
  /** Why the AI step did not run for this reply. */
  aiNote?: string;
}

/** The user chose between two answers the client gave. The other answer stays on show, marked as set aside. */
export interface Choice {
  /** The question that named both answers. */
  ask: string;
  kept: string;
  dropped: { id: string; quote: string }[];
}

export type BriefStatus = 'Needs Reply' | 'Quoted' | 'Won' | 'Lost';
export const BRIEF_STATUSES: BriefStatus[] = ['Needs Reply', 'Quoted', 'Won', 'Lost'];

export interface Session {
  id: string;
  createdAt: number;
  text: string;
  hidden: Span[];
  pointers: Pointer[];
  mode: Mode;
  /** The model that answered, when the AI step ran. */
  model?: string;
  /** How long the AI call took, in milliseconds. */
  ms?: number;
  /** Why the AI step did not run (rules-only mode). */
  aiNote?: string;
  /** Which sample this is, when it came from a sample button. */
  sampleId?: string;
  kind?: ChecklistKind;
  /** The checklist the AI was given when it pointed. Its decisions are the only ones it could name. */
  aiKind?: ChecklistKind;
  userLinks: UserLink[];
  removed: string[];
  added: Added[];
  /** Question ticks. Unset = the first five. */
  ticked?: Record<string, boolean>;
  /** Question wording the user changed. */
  edits: Record<string, string>;
  hints: boolean;
  /** The client's replies, in the order they were pasted. */
  replies?: Reply[];
  /** Where the user picked one of two answers. */
  choices?: Choice[];
  /** In a pasted chat: whose lines are the client's, when the user said so. */
  client?: string;
  /** Editable brief title for "My Briefs". */
  title?: string;
  /** Freelancer workflow status (default 'Needs Reply'). */
  status?: BriefStatus;
}

const KEY = 'briefready.sessions.v1';
const KEEP = 25;

export const newId = (): string => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export function newSession(text: string, hidden: Span[], pointers: Pointer[], mode: Mode, extra: Partial<Session> = {}): Session {
  return {
    id: newId(),
    createdAt: Date.now(),
    text,
    hidden,
    pointers,
    mode,
    userLinks: [],
    removed: [],
    added: [],
    edits: {},
    hints: true,
    ...extra,
  };
}

export function loadSessions(): Session[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as Session[]) : [];
    // A saved check must have the shape this version reads. Anything else is left out, never guessed at.
    const whole = (s: Session): boolean =>
      Boolean(s) && typeof s.id === 'string' && typeof s.text === 'string' && Array.isArray(s.pointers) &&
      Array.isArray(s.userLinks) && Array.isArray(s.removed) && Array.isArray(s.added) && typeof s.edits === 'object' && s.edits !== null &&
      (s.replies === undefined || (Array.isArray(s.replies) && s.replies.every((r) => r && typeof r.text === 'string' && Array.isArray(r.pointers))));
    return Array.isArray(list) ? list.filter(whole) : [];
  } catch {
    return [];
  }
}

export function saveSessions(list: Session[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list.slice(0, KEEP)));
  } catch {
    /* storage can be full or switched off: the app still works without it */
  }
}

/** True when the user has changed nothing in this check. */
const untouched = (s: Session): boolean =>
  s.userLinks.length === 0 && s.removed.length === 0 && s.added.length === 0 && Object.keys(s.edits).length === 0 && s.ticked === undefined &&
  !s.replies?.length && !s.title && (!s.status || s.status === 'Needs Reply');

/**
 * Put a session at the front of the list, replacing an older copy of itself.
 * An older check of the same message goes too when nothing was changed in it,
 * so the list shows one line per message, not one per attempt.
 */
export const upsert = (list: Session[], s: Session): Session[] =>
  [s, ...list.filter((x) => x.id !== s.id && !(x.text === s.text && untouched(x)))].slice(0, KEEP);

/**
 * What the checks are run on. `upTo` leaves out the later replies: 0 is the first message alone,
 * 1 is the first message and the first reply. That is how "what the reply changed" is worked out:
 * the same checks, run without the reply and with it.
 */
export function inputOf(s: Session, upTo?: number): AnalyzeInput {
  const all = s.replies ?? [];
  const replies = upTo === undefined ? all : all.slice(0, upTo);
  // A link made in a later reply points past the end of a shorter conversation. It does not belong to it.
  const length = s.text.length + replies.reduce((n, r) => n + BREAK.length + r.text.length, 0);
  return {
    text: s.text,
    pointers: s.pointers,
    mode: s.mode,
    hidden: s.hidden,
    userLinks: s.userLinks.filter((l) => l.end <= length),
    removed: s.removed,
    added: s.added,
    kind: s.kind,
    client: s.client,
    // Answers the user did not pick stay in the brief, marked as set aside.
    setAside: (s.choices ?? []).flatMap((c) => c.dropped.map((d) => d.id)),
    replies: replies.map((r) => ({ text: r.text, pointers: r.pointers, mode: r.mode })),
  };
}
