/**
 * One check = one Session. Sessions are saved in THIS browser only (localStorage).
 * There is no server storage and no account.
 */
import type { Added, ChecklistKind, Mode, Pointer, Span, UserLink } from './core/types';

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
  userLinks: UserLink[];
  removed: string[];
  added: Added[];
  /** Question ticks. Unset = the first five. */
  ticked?: Record<string, boolean>;
  /** Question wording the user changed. */
  edits: Record<string, string>;
  hints: boolean;
}

const KEY = 'briefready.sessions.v1';
const KEEP = 6;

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
    return Array.isArray(list) ? list.filter((s) => s && typeof s.text === 'string' && Array.isArray(s.pointers)) : [];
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
  s.userLinks.length === 0 && s.removed.length === 0 && s.added.length === 0 && Object.keys(s.edits).length === 0 && s.ticked === undefined;

/**
 * Put a session at the front of the list, replacing an older copy of itself.
 * An older check of the same message goes too when nothing was changed in it,
 * so the list shows one line per message, not one per attempt.
 */
export const upsert = (list: Session[], s: Session): Session[] =>
  [s, ...list.filter((x) => x.id !== s.id && !(x.text === s.text && untouched(x)))].slice(0, KEEP);
