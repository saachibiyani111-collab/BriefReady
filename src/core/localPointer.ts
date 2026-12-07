/**
 * Rules-only mode: keyword pointers used when the AI step is not available.
 *
 * These pointers are deliberately weak. They go through the same six checks as
 * AI pointers, but a clean keyword match is shown as "Keyword match, not checked"
 * and can never confirm a decision on its own. The user can link it with one tap,
 * which runs the checks again on the user's behalf.
 */
import type { DecisionSlot, Heading, Pointer, Span } from './types';
import { canon, splitClauses, splitSentences } from './text';
import { findAbsoluteDates, findAmounts, findMonthOnly, findPageCounts, findRelativeDates } from './lexicon';
import { headingFor } from './catalog';

const W = '(?<![\\p{L}\\p{N}])';
const E = '(?![\\p{L}\\p{N}])';

const WHAT = new RegExp(
  `${W}(?:(?:an?|the|our|my)\\s+)?(?:(?:new|e-?commerce|online|portfolio|business|company|personal|web|mobile|android|ios|simple|small|modern)\\s+)*` +
    `(?:website|web\\s?site|web\\s?app|landing\\s+page|online\\s+(?:store|shop)|web\\s+portal|mobile\\s+app|app|logo|brochure|poster|flyer|banner|business\\s+card|presentation|video|portal|site)${E}`,
  'iu',
);

const FEATURES = new RegExp(
  `${W}(?:contact form|enquiry form|inquiry form|booking form|appointment form|registration form|sign-?up form|online orders?|online ordering|order online|online payments?|payment gateway|pay online|appointment booking|online booking|book (?:a |an )?(?:class|appointment|table|slot|room)s?(?: online)?|log ?in|sign ?up|user accounts?|shopping cart|checkout|search bar|photo gallery|gallery|live chat|whatsapp (?:button|chat)|newsletter|google maps?|reviews|testimonials|admin panel|dashboard|multilingual|multi-language|product catalogu?e?|wishlist|order tracking|subscriptions?|membership|faq|events calendar|donate button|blog)${E}`,
  'giu',
);

const CONTENT = new RegExp(
  `${W}(?:we|i|you|u|client|our\\s+[\\p{L}]+|my\\s+[\\p{L}]+)\\s+(?:(?:will|shall|can|would|have to|need to|should|must)\\s+)?(?:also\\s+)?(?:send|provide|give|share|supply|write|upload|create|arrange|prepare|handle)\\s+(?:you\\s+|us\\s+|me\\s+)?[^.!?\\n;]{0,50}?(?:text|content|copy|photos?|images?|pictures?|logo|materials?|write-?up|descriptions?|videos?)(?:\\s*(?:,|and)\\s*(?:(?:the|our|my|all)\\s+)*(?:text|content|copy|photos?|images?|pictures?|logo|videos?))*${E}`,
  'giu',
);

const REVISIONS = new RegExp(
  `${W}(?:\\d+|one|two|three|four|five|unlimited|free|a couple of|few)\\s+(?:rounds?\\s+of\\s+)?(?:revisions?|changes|iterations|edits|corrections|modifications)${E}`,
  'giu',
);

const HOSTING = new RegExp(
  `${W}(?:(?:already\\s+)?(?:have|has|own|bought|purchased|need|want|buy|get|got|arrange|provide)\\s+(?:(?:a|the|our|my|own)\\s+)*)?(?:domain(?:\\s+name)?|web\\s+hosting|hosting)(?:\\s+and\\s+(?:domain|hosting))?${E}`,
  'giu',
);

const DONE = new RegExp(`${W}(?:(?:done|finished|complete|completed)\\s+when\\s+[^.!?\\n]{3,80}|(?:consider|call)\\s+it\\s+(?:done|finished|complete)[^.!?\\n]{0,60})`, 'giu');
const URL = /(?:https?:\/\/|www\.)[^\s,)]+|[\w-]+\.(?:com|in|org|net|io|co|shop|store)\b(?:\/[^\s,)]*)?/gi;
const DESIGN_CUE = /(?<![\p{L}])(?:like|look|looks|design|style|similar|reference|references|inspiration|inspired|example)(?![\p{L}])/iu;
const DEADLINE_CUE = /(?<![\p{L}])(?:by|before|deadline|launch|launched|live|ready|deliver|delivered|delivery|finish|finished|complete|completed|due|need it|want it)(?![\p{L}])/iu;
const BUDGET_CUE = /(?<![\p{L}])(?:budget|spend|afford|pay|price|cost|quote)(?![\p{L}])/iu;

/** Point at words by keyword. Every quote is sliced from the message, so check 1 always passes. */
export function localPointers(text: string): Pointer[] {
  const c = canon(text);
  const out: Pointer[] = [];
  const add = (decision: DecisionSlot, span: Span, heading?: Heading) => {
    const quote = text.slice(span.start, span.end).trim().replace(/[.,;:!?]+$/, '');
    if (quote.length < 2) return;
    if (out.some((p) => p.decision === decision && p.quote === quote)) return;
    out.push({ decision, heading: heading ?? headingFor(decision), quote });
  };
  const each = (re: RegExp, decision: DecisionSlot) => {
    for (const m of c.matchAll(re)) add(decision, { start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  };

  const what = WHAT.exec(c);
  if (what) add('what', { start: what.index, end: what.index + what[0].length });
  for (const h of findPageCounts(c, { start: 0, end: c.length })) add('pages', h);
  each(FEATURES, 'features');
  each(CONTENT, 'content');
  each(REVISIONS, 'revisions');
  each(HOSTING, 'hosting');
  each(DONE, 'done');

  for (const s of splitSentences(c)) {
    for (const cl of splitClauses(c, s)) {
      const t = c.slice(cl.start, cl.end);
      if (DEADLINE_CUE.test(t)) {
        for (const d of findAbsoluteDates(c, cl)) add('deadline', d);
        for (const r of findRelativeDates(c, cl)) add('deadline', r);
        for (const m of findMonthOnly(c, cl)) add('deadline', m);
      }
      if (BUDGET_CUE.test(t)) for (const a of findAmounts(c, cl)) add('budget', a);
      if (DESIGN_CUE.test(t)) {
        for (const m of t.matchAll(URL)) add('design', { start: cl.start + (m.index ?? 0), end: cl.start + (m.index ?? 0) + m[0].length });
      }
    }
  }
  return out;
}
