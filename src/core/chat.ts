/**
 * A pasted WhatsApp chat.
 *
 * A chat has two voices, and only one of them is the client. This file finds the
 * message headers (date, time, sender), works out who said what, and marks every
 * character that is NOT the client's own words. Those characters are blanked before
 * anything else runs, so neither the AI nor a word rule can quote them, and check 1
 * blocks any pointer that tries.
 *
 * Three layouts are read, because WhatsApp writes the header differently by device:
 *   [12/12/26, 10:15:03 PM] Riya: text        an iPhone export, or messages copied on a phone
 *   [10:15 pm, 12/12/2026] Riya: text         messages copied from WhatsApp Web
 *   12/12/26, 10:15 pm - Riya: text           an Android export
 * Nothing here reads meaning. A line belongs to whoever's name is on its header.
 */
import type { Span } from './types';

const TIME = String.raw`\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:[\s  ]*[ap]\.?m\.?)?`;
const DATE = String.raw`\d{1,4}[\/.\-]\d{1,2}(?:[\/.\-]\d{2,4})?`;
const NAME = String.raw`[^:\n\[\]]{1,40}?`;
const LEAD = String.raw`^[ \t‎‏‪-‮﻿]*`;
const HEADERS: RegExp[] = [
  new RegExp(`${LEAD}\\[${DATE},?\\s+(?<t>${TIME})\\]\\s*(?:(?<n>${NAME}):(?=\\s|$))?`, 'iu'),
  new RegExp(`${LEAD}\\[(?<t>${TIME}),?\\s+${DATE}\\]\\s*(?:(?<n>${NAME}):(?=\\s|$))?`, 'iu'),
  new RegExp(`${LEAD}${DATE},?\\s+(?<t>${TIME})\\s+[-\\u2013\\u2014]\\s+(?:(?<n>${NAME}):(?=\\s|$))?`, 'iu'),
];

/** Lines WhatsApp writes itself. They are nobody's words. */
const NOT_WORDS =
  /^[\s‎‏]*(?:<media omitted>|<attached:[^>]*>|(?:image|video|audio|sticker|gif|document|contact card|voice message|photo) omitted|this message was deleted\.?|you deleted this message\.?|missed (?:voice|video) call.*|null|waiting for this message.*)[\s‎‏]*$/i;
const EDITED = /\s*<this message was edited>\s*$/i;

/** Words that mark the person asking for the work. Used only to guess who the client is. */
const ASKS_FOR_WORK =
  /\b(?:(?:i|we)\s+(?:need|want|require|would like)|(?:am|are)\s+looking\s+for|looking\s+for\s+(?:a|an|someone)|need\s+(?:a|an|to)\b|want\s+(?:a|an|to)\b|chahiye|chahie|chaiye|banwana|banwani|banwane|banana\s+hai|banani\s+hai|karwana|karwani|my\s+(?:shop|business|company|store|cafe|brand|clinic|salon|gym|startup)|our\s+(?:shop|business|company|store|cafe|brand|clinic|salon|gym|startup)|mera\s+(?:shop|business|dukan|kaam)|hamara\s+(?:shop|business|dukan|kaam))\b/i;
const NEVER_THE_CLIENT = /^(?:you|me|myself|i)$/i;

export interface ChatMessage extends Span {
  /** '' for a line WhatsApp wrote itself. */
  sender: string;
  /** The time as written on the header: "10:15 pm". */
  time: string;
  /** The words of the message, without the header. */
  body: Span;
}

export interface ChatRead {
  messages: ChatMessage[];
  senders: { name: string; messages: number }[];
  /** Whose lines are read as the client's. */
  client: string;
  /** True when the tool picked the client. The user can switch. */
  guessed: boolean;
  /** Every stretch that is not the client's own words: headers, the other person's lines, system lines. */
  outside: Span[];
  /** The client's words, in time order. Lines sent one after another, with nobody else in between, are one turn. */
  turns: { start: number; end: number; time: string; bodies: Span[] }[];
}

const tidyName = (n: string): string => n.replace(/^[~\s‎‏‪-‮]+/, '').replace(/[\s‎‏‪-‮]+$/, '');
const tidyTime = (t: string): string => t.replace(/[\s  ]+/g, ' ').replace(/(\d{1,2}[:.]\d{2})[:.]\d{2}/, '$1').toLowerCase();

/** Read a pasted chat. Returns null when the text is not a chat: then all of it is the client's. */
export function readChat(text: string, client?: string): ChatRead | null {
  const messages: ChatMessage[] = [];
  let at = 0;
  let seenWords = false;
  for (const line of text.split('\n')) {
    const start = at;
    const end = at + line.length;
    at = end + 1;
    let head: RegExpMatchArray | null = null;
    for (const re of HEADERS) {
      head = line.match(re);
      if (head) break;
    }
    if (head) {
      const name = head.groups?.n ? tidyName(head.groups.n) : '';
      // "Riya changed the subject to: New site" is a system line, not a sender called "Riya changed the subject to".
      const isName = name !== '' && name.split(/\s+/).length <= 4;
      const bodyStart = isName ? start + head[0].length : start + head[0].length - (head.groups?.n ? head.groups.n.length + 1 : 0);
      messages.push({ start, end, sender: isName ? name : '', time: tidyTime(head.groups?.t ?? ''), body: { start: Math.min(bodyStart, end), end } });
      continue;
    }
    if (!messages.length) {
      // Words before the first header: this is not a chat export.
      if (line.trim() !== '') seenWords = true;
      continue;
    }
    // A line with no header carries on the message above it.
    const last = messages[messages.length - 1];
    last.end = end;
    last.body.end = end;
  }
  const spoken = messages.filter((m) => m.sender !== '');
  if (seenWords || spoken.length === 0) return null;

  const count = new Map<string, { messages: number; chars: number; asks: number; first: number }>();
  for (const m of spoken) {
    const words = text.slice(m.body.start, m.body.end);
    const c = count.get(m.sender) ?? { messages: 0, chars: 0, asks: 0, first: m.start };
    c.messages++;
    if (!NOT_WORDS.test(words)) {
      c.chars += words.trim().length;
      if (ASKS_FOR_WORK.test(words) && !/\?\s*$/.test(words.trim())) c.asks++;
    }
    count.set(m.sender, c);
  }
  const senders = [...count.entries()].map(([name, c]) => ({ name, ...c }));
  const able = senders.filter((s) => !NEVER_THE_CLIENT.test(s.name));
  const pool = able.length ? able : senders;
  // The client is the one asking for the work. Failing that, the one who wrote the most; failing that, the first to write.
  const guess = [...pool].sort((a, b) => b.asks - a.asks || b.chars - a.chars || a.first - b.first)[0].name;
  const picked = client !== undefined && senders.some((s) => s.name === client);
  const who = picked ? (client as string) : guess;

  const outside: Span[] = [];
  const turns: ChatRead['turns'] = [];
  let cursor = 0;
  let open: ChatRead['turns'][number] | null = null;
  const skip = (to: number) => {
    if (to > cursor) outside.push({ start: cursor, end: to });
    cursor = Math.max(cursor, to);
  };
  for (const m of messages) {
    if (m.sender === '') continue; // a system line: it does not end the client's turn, and it is not words
    if (m.sender !== who) {
      open = null;
      continue;
    }
    let { start, end } = m.body;
    const words = text.slice(start, end);
    if (NOT_WORDS.test(words)) continue;
    const edited = words.match(EDITED);
    if (edited) end -= edited[0].length;
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /\s/.test(text[end - 1])) end--;
    if (end <= start) continue;
    skip(start);
    cursor = end;
    if (open) {
      open.end = end;
      open.bodies.push({ start, end });
    } else {
      open = { start, end, time: m.time, bodies: [{ start, end }] };
      turns.push(open);
    }
  }
  skip(text.length);
  return { messages, senders: senders.map((s) => ({ name: s.name, messages: s.messages })), client: who, guessed: !picked, outside, turns };
}

/** A same-length copy in which everything outside the given spans' complement is blanked. Line breaks are kept. */
export function blank(text: string, spans: Span[]): string {
  if (!spans.length) return text;
  const chars = text.split('');
  for (const s of spans) for (let i = Math.max(0, s.start); i < Math.min(chars.length, s.end); i++) if (chars[i] !== '\n') chars[i] = ' ';
  return chars.join('');
}

/** Only the client's words, at the same positions. A text that is not a chat comes back unchanged. */
export function clientWords(text: string, client?: string): string {
  const chat = readChat(text, client);
  return chat ? blank(text, chat.outside) : text;
}

/**
 * What is sent to the AI for a chat: the client's lines only, without the long runs of blanks.
 * Quotes are found by their words, not by position, so squeezing the blanks changes nothing downstream.
 */
export const squeeze = (masked: string): string =>
  masked
    .split('\n')
    .map((l) => l.replace(/[ \t]{2,}/g, ' ').trim())
    .filter((l) => l !== '')
    .join('\n');
