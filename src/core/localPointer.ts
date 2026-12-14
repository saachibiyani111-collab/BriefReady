/**
 * Rules-only mode: keyword pointers used when the AI step is not available.
 *
 * These pointers are deliberately weak. They go through the same six checks as
 * AI pointers, but a clean keyword match is shown as "Keyword match, not checked"
 * and can never confirm a decision on its own. The user can link it with one tap,
 * which runs the checks again on the user's behalf.
 */
import type { ChecklistKind, DecisionSlot, Heading, Pointer, Span } from './types';
import { canon, splitClauses, splitSentences } from './text';
import { findAbsoluteDates, findAmounts, findMonthOnly, findPageCounts, findRelativeDates } from './lexicon';
import { detectKind, headingFor } from './catalog';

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

/* ---- a mobile app ---- */
const PLATFORMS = new RegExp(
  `${W}(?:android(?:\\s*(?:and|&|or|\\+|,)\\s*(?:ios|iphone))?|(?:ios|iphone)(?:\\s*(?:and|&|or|\\+|,)\\s*android)?|both\\s+platforms)${E}`,
  'giu',
);
const ACCOUNTS = new RegExp(
  `${W}(?:log\\s?in|sign\\s?in|sign\\s?up|otp|user\\s+accounts?|registration)(?:\\s+(?:with|via|by|using|through)\\s+[^.!?\\n,;]{2,40})?`,
  'giu',
);
const PUBLISHING = new RegExp(
  `${W}(?:(?:publish|upload|put|release|submit|list)[^.!?\\n]{0,30}?(?:play\\s?store|app\\s?store|stores?)|(?:play\\s?store|app\\s?store)(?:\\s+(?:and|&)\\s+(?:the\\s+)?(?:play\\s?store|app\\s?store))?)${E}`,
  'giu',
);
/* ---- logo and branding ---- */
const CONCEPTS = new RegExp(
  `${W}(?:\\d+(?:\\s*(?:-|to|or)\\s*\\d+)?|one|two|three|four|five|a few|a couple of)\\s+(?:(?:logo|design|initial|first|different)\\s+)?(?:concepts?|options?|designs?|samples?|variations?)${E}`,
  'giu',
);
const FORMAT = '(?:png|jpe?g|svg|pdf|eps|psd|vector(?:\\s+files?)?|source\\s+files?|editable\\s+files?|ai\\s+files?)';
const FORMATS = new RegExp(`${W}${FORMAT}(?:\\s*(?:,|and|&|\\+)\\s*(?:the\\s+)?${FORMAT})*${E}`, 'giu');
const RIGHTS = new RegExp(`${W}(?:copyrights?|ownership|full\\s+rights|all\\s+rights|rights\\s+to\\s+(?:the\\s+)?(?:logo|design)|own\\s+the\\s+(?:logo|design|files))${E}`, 'giu');
const PLACE = '(?:shop\\s+board|sign\\s?board|packaging|boxes|cups|menu|visiting\\s+cards?|business\\s+cards?|instagram|facebook|social\\s+media|website|uniforms?|stationery|stickers?|banners?)';
const USAGE = new RegExp(`${W}(?:the\\s+|our\\s+|my\\s+)?${PLACE}(?:\\s*(?:,|and|&)\\s*(?:the\\s+|our\\s+)?${PLACE})*${E}`, 'giu');
const LOGIN_LIKE = /log\s?in|sign\s?in|sign\s?up|user\s+accounts?/i;

const DONE = new RegExp(`${W}(?:(?:done|finished|complete|completed)\\s+when\\s+[^.!?\\n]{3,80}|(?:consider|call)\\s+it\\s+(?:done|finished|complete)[^.!?\\n]{0,60})`, 'giu');
const URL = /(?:https?:\/\/|www\.)[^\s,)]+|[\w-]+\.(?:com|in|org|net|io|co|shop|store)\b(?:\/[^\s,)]*)?/gi;
const DESIGN_CUE = /(?<![\p{L}])(?:like|look|looks|design|style|similar|reference|references|inspiration|inspired|example)(?![\p{L}])/iu;
const BUDGET_CUE = /(?<![\p{L}\p{M}])(?:budget|spend|afford|pay|price|cost|quote|rupaye|rupees?|paisa|paise|kharcha|kharch|बजेट|बजट|रुपये|किंमत|खर्च)(?![\p{L}\p{M}])/iu;
const DEADLINE_CUE = /(?<![\p{L}\p{M}])(?:by|before|deadline|launch|launched|live|ready|deliver|delivered|delivery|finish|finished|complete|completed|due|need it|want it|डिलिव्हरी|लॉन्च|तयार|तारीख)(?![\p{L}\p{M}])/iu;

/** Point at words by keyword. Every quote is sliced from the message, so check 1 always passes. */
export function localPointers(text: string, forKind?: ChecklistKind): Pointer[] {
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

  // The same word list picks the checklist here and in the engine, so the keywords match the list on screen.
  const kind = forKind ?? detectKind(c);
  const what = WHAT.exec(c);
  if (what) add('what', { start: what.index, end: what.index + what[0].length });
  if (kind === 'app') {
    each(PLATFORMS, 'platforms');
    each(ACCOUNTS, 'accounts');
    each(PUBLISHING, 'publishing');
    // Signing in has its own decision on the app list, so it is not listed as a feature as well.
    for (const m of c.matchAll(FEATURES)) {
      if (!LOGIN_LIKE.test(m[0])) add('features', { start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
    }
    each(CONTENT, 'content');
  } else if (kind === 'brand') {
    each(CONCEPTS, 'concepts');
    each(FORMATS, 'formats');
    each(RIGHTS, 'rights');
    each(USAGE, 'usage');
    each(REVISIONS, 'revisions');
  } else {
    for (const h of findPageCounts(c, { start: 0, end: c.length })) add('pages', h);
    each(FEATURES, 'features');
    each(CONTENT, 'content');
    each(REVISIONS, 'revisions');
    each(HOSTING, 'hosting');
    each(DONE, 'done');
  }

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
  // Inline fill-in-the-blank WhatsApp reply lines: "1. Pages — ...: 5 pages (Home, About)"
  const LABEL_TO_ID: [RegExp, DecisionSlot][] = [
    [/^(?:What is being made|What is included)/i, 'what'],
    [/^Pages/i, 'pages'],
    [/^(?:Screens and features|Features)/i, 'features'],
    [/^Who provides (?:the )?(?:content|materials)/i, 'content'],
    [/^Deadline/i, 'deadline'],
    [/^Definition of done/i, 'done'],
    [/^Budget/i, 'budget'],
    [/^(?:Style and references|Design references)/i, 'design'],
    [/^Revision/i, 'revisions'],
    [/^Hosting and domain/i, 'hosting'],
    [/^Platforms/i, 'platforms'],
    [/^Sign-in and accounts/i, 'accounts'],
    [/^App store publishing/i, 'publishing'],
    [/^Changes and support/i, 'support'],
    [/^Where it will be used/i, 'usage'],
    [/^Number of concepts/i, 'concepts'],
    [/^Ownership and rights/i, 'rights'],
    [/^Name and tagline/i, 'nametext'],
    [/^File formats/i, 'formats'],
  ];
  let offset = 0;
  for (const line of c.split('\n')) {
    const m = line.match(/^\s*\d+\.\s*([^—:\n]{3,40}?)\s*(?:—|:|-)\s*.*?(?::|—)\s*([^_\n][^\n]*)$/);
    if (m) {
      const label = m[1].trim();
      const ans = m[2].trim();
      const hit = LABEL_TO_ID.find(([re]) => re.test(label));
      if (hit && ans && !/^_+$/.test(ans)) {
        const at = line.lastIndexOf(m[2]);
        if (at >= 0) add(hit[1], { start: offset + at, end: offset + at + m[2].length });
      }
    }
    offset += line.length + 1;
  }

  return out;
}
