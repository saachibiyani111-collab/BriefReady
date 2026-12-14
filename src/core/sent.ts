/**
 * Exactly what leaves the browser for the AI step.
 *
 * Emails, phone numbers and words the user chose to hide are replaced by placeholders.
 * For a pasted chat, only the client's own lines are sent: the other person's lines,
 * the dates, the times and the names stay in the browser.
 */
import type { Span } from './types';
import { findPrivateSpans, maskText } from './guards';
import { blank, readChat, squeeze } from './chat';

export function textForAI(text: string, hidden: Span[] = [], client?: string): string {
  const masked = maskText(text, [...findPrivateSpans(text), ...hidden.map((h) => ({ start: h.start, end: h.end, kind: 'hidden' as const }))]);
  const chat = readChat(text, client);
  return chat ? squeeze(blank(masked, chat.outside)) : masked;
}
