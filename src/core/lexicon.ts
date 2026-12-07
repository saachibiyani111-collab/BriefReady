/**
 * Word lists and finders for checks 2 to 5.
 *
 * Every finder takes the canon() copy of the message plus a span, and returns
 * hits with positions in the original message. Lists are plain data on purpose:
 * a rule that fires can always be explained by naming the word that fired it.
 */
import type { Span } from './types';

export interface WordHit extends Span {
  word: string;
}

const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Build one whole-word, case-insensitive pattern from a list of words and phrases. */
function phrases(list: string[], flags = 'giu'): RegExp {
  const body = [...new Set(list)]
    .sort((a, b) => b.length - a.length)
    .map((p) => esc(p).replace(/ /g, '\\s+').replace(/-/g, '[-\\s]?'))
    .join('|');
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${body})(?![\\p{L}\\p{N}])`, flags);
}

function scan(re: RegExp, c: string, span: Span): WordHit[] {
  const seg = c.slice(span.start, span.end);
  const out: WordHit[] = [];
  for (const m of seg.matchAll(re)) {
    const at = span.start + (m.index ?? 0);
    out.push({ start: at, end: at + m[0].length, word: m[0] });
  }
  return out;
}

const dropInside = (hits: WordHit[], covers: Span[]): WordHit[] =>
  hits.filter((h) => !covers.some((c) => c.start <= h.start && h.end <= c.end));

/* ------------------------------------------------------------------ check 2: negation */

const NEGATION =
  /(?<![\p{L}\p{N}'])(?:no(?!\s+(?:problem|problems|issue|issues|worries|doubt)\b)|not|never|without|except|excluding|exclude|avoid|skip|neither|nor|none|nothing|cannot|dont|doesnt|didnt|cant|wont|isnt|arent|shouldnt|wouldnt|couldnt|[a-z]+n't)(?![\p{L}\p{N}])/giu;

export const findNegations = (c: string, span: Span): WordHit[] => scan(NEGATION, c, span);

/* ------------------------------------------------------------------ check 3: hedges */

const HEDGES = phrases([
  'maybe', 'may be', 'perhaps', 'possibly', 'probably', 'might', 'likely',
  'not sure', 'unsure', 'not certain', 'uncertain', 'i think', 'we think', 'i guess', 'i suppose',
  'i feel', 'i believe', 'thinking of', 'thinking about', 'was thinking', 'were thinking', 'am thinking',
  'are thinking', 'considering', 'ideally', 'preferably',
  'hopefully', 'hoping', 'hope to', 'would be nice', 'would be great', 'would be good', 'nice to have',
  'good to have', 'optional', 'optionally', 'or something', 'or maybe', "let's see", 'lets see',
  "we'll see", 'we will see', 'will see', 'tentative', 'tentatively',
  'for now', 'at some point', 'eventually', 'in future', 'in the future', 'down the line', 'later on',
  'phase 2', 'phase two', 'second phase', 'next phase', 'to be decided', 'to be confirmed',
  'to be finalised', 'to be finalized', 'tbd', 'tbc', 'not decided', 'undecided', "haven't decided",
  'have not decided', 'havent decided', 'yet to decide', 'yet to be decided', 'not finalised',
  'not finalized', 'not final', 'not fixed', 'open to', 'flexible', 'either', 'kind of', 'sort of',
  'somewhat', 'wondering', 'what if', 'any chance', 'is it possible', 'would it be possible', 'try to',
  'not mandatory', 'not compulsory', 'more or less', 'as far as i know',
]);
/** "may" the verb, not "May" the month; "could", but not the polite "could you". */
const HEDGE_MAY = /(?<![\p{L}\p{N}])(?<!\d\s?)(?<!(?:in|by|of|before|after|until|till|from|since|this|next|last|early|mid|late)\s)may(?!\s*\d)(?![\p{L}\p{N}])/gu;
const HEDGE_COULD = /(?<![\p{L}\p{N}])could(?!\s+(?:you|u)\b)(?![\p{L}\p{N}])/giu;

const DEFERRALS = phrases([
  'we will discuss', "we'll discuss", 'will discuss', "let's discuss", 'lets discuss', 'can discuss',
  'to discuss', 'discuss later', 'discuss it later', 'talk about it later', 'talk later',
  'will let you know', 'let you know', 'will get back', 'get back to you', 'will confirm',
  'confirm later', 'will decide', 'decide later', 'will finalise', 'will finalize', 'finalise later',
  'finalize later', 'will tell you', 'tell you later', 'will update you', 'need to check',
  'have to check', 'will check', 'need to ask', 'have to ask', 'ask my partner', 'talk to my partner',
  'check with my partner', 'check with my team', 'up to you', 'you decide', 'your call',
  'whatever you think', 'whatever works', 'as you see fit', 'you can decide', 'you suggest',
  'please suggest', 'suggest', 'recommend', 'advise', 'your suggestion', 'your suggestions',
  'you can choose', 'your choice', 'anything is fine', 'anything works', 'anything will do',
  "doesn't matter", 'does not matter', 'doesnt matter', "don't mind", 'no preference',
  'not yet decided', "haven't thought", 'have not thought', 'no idea', "don't know", 'do not know',
  'dont know', 'do you think', 'what do you think', 'still deciding', 'are deciding', 'is deciding',
  'yet to finalise', 'yet to finalize', 'you tell me', 'u tell me', 'tell me which', 'which is better',
]);

/**
 * A condition: "add a blog if the budget allows". Not the "if" of a polite request
 * ("let me know if you can build it").
 */
const CONDITION =
  /(?<![\p{L}\p{N}])(?<!(?<![\p{L}\p{N}])(?:know|me|see|check|ask|asking|wonder|wondering|sure|confirm|as|even)\s)(?:if (?:at all )?possible|if (?:you|we) can|if feasible|if required|if needed|if necessary|if (?:the )?budget (?:allows|permits)|if time (?:permits|allows)|if it fits|if (?:it is |it's )?not too (?:costly|expensive)|if affordable|only if|if|unless|provided that|providing that|as long as|depending on|depends on|depending|depends|subject to|in case|assuming)(?![\p{L}\p{N}])/giu;

export interface HedgeHit extends WordHit {
  /**
   * hedge:     "maybe" - acts on what follows it, and on what it is attached to
   * deferral:  "we will discuss" - the decision is put off
   * condition: "if", "unless" - the point depends on something else
   */
  kind: 'hedge' | 'deferral' | 'condition';
}

export function findHedges(c: string, span: Span): HedgeHit[] {
  const deferrals = scan(DEFERRALS, c, span).map((h) => ({ ...h, kind: 'deferral' as const }));
  const hedges = [...scan(HEDGES, c, span), ...scan(HEDGE_MAY, c, span), ...scan(HEDGE_COULD, c, span)].map(
    (h) => ({ ...h, kind: 'hedge' as const }),
  );
  // "if possible" is already a hedge phrase: do not report its "if" a second time.
  const conditions = dropInside(scan(CONDITION, c, span), [...hedges, ...deferrals]).map((h) => ({ ...h, kind: 'condition' as const }));
  return [...deferrals, ...hedges, ...conditions].sort((a, b) => a.start - b.start);
}

/* ------------------------------------------------------------------ check 3: vague words */

export type VagueKind = 'style' | 'speed' | 'cost' | 'amount' | 'scope' | 'compare' | 'featureset';

export interface VagueHit extends WordHit {
  kind: VagueKind;
}

const VAGUE: Record<Exclude<VagueKind, 'compare'>, RegExp> = {
  style: phrases([
    'modern', 'clean', 'sleek', 'stylish', 'elegant', 'classy', 'professional', 'professional looking',
    'attractive', 'beautiful', 'pretty', 'nice', 'nice looking', 'good looking', 'cool', 'stunning',
    'eye-catching', 'catchy', 'premium', 'luxurious', 'luxury', 'fancy', 'trendy', 'fresh', 'minimal',
    'minimalist', 'minimalistic', 'aesthetic', 'creative', 'unique', 'awesome', 'amazing',
    'world-class', 'top-notch', 'high-end', 'polished', 'slick', 'vibrant', 'funky', 'user-friendly',
    'easy to use', 'impressive', 'classic', 'bold',
  ]),
  speed: phrases([
    'quickly', 'asap', 'a.s.a.p', 'as soon as possible', 'soon', 'soonest', 'urgent', 'urgently',
    'immediately', 'right away', 'straight away', 'at the earliest', 'earliest', 'shortly', 'rush',
    'rushed', 'on priority', 'top priority', 'high priority', 'short notice', 'tight deadline',
    'tight timeline', 'no rush', 'no hurry', 'whenever possible', 'whenever you can', 'when you can',
    'at your convenience', 'sometime', 'some time', 'in a hurry', 'quick turnaround', 'fast turnaround',
    'quick delivery', 'fast delivery',
  ]),
  cost: phrases([
    'cheap', 'cheaply', 'cheapest', 'affordable', 'low budget', 'tight budget', 'small budget',
    'limited budget', 'shoestring', 'budget-friendly', 'inexpensive', 'economical', 'reasonable',
    'reasonable price', 'reasonably priced', 'not too expensive', 'not expensive', 'not too costly',
    'not costly', 'pocket-friendly', 'minimum cost', 'minimal cost', 'low-cost', 'lowest price',
    'best price', 'good price', 'market rate', 'negotiable', 'nominal', 'within budget',
    'budget is not an issue', 'budget is no issue', 'money is not an issue', 'no budget constraints',
    'any budget', 'decent budget', 'good budget', 'very little money', 'little money', 'not much money',
    'not much budget', 'low on budget', 'short on budget', 'limited funds', 'shoestring budget',
  ]),
  amount: phrases([
    'some', 'few', 'a few', 'several', 'many', 'multiple', 'various', 'a couple of', 'couple of',
    'a lot of', 'lots of', 'a bunch of', 'plenty of', 'numerous', 'a handful of', 'a bit of',
    'n number of', 'or two', 'or three',
  ]),
  scope: phrases([
    'simple', 'basic', 'small', 'big', 'large', 'huge', 'standard', 'typical',
    'usual', 'the usual', 'full-fledged', 'fully functional',
    'advanced', 'robust', 'scalable', 'powerful', 'interactive',
    'state of the art', 'feature-rich', 'comprehensive', 'as required', 'as needed', 'as per requirement',
    'as per requirements', 'as discussed', 'as usual', 'same as before', 'like last time', 'generic',
    'lightweight', 'medium', 'mid-size', 'high-quality', 'good quality', 'best quality', 'top quality',
  ]),
  /** "all the features" names no feature at all: it leaves the feature list open. */
  featureset: phrases([
    'all the features', 'all features', 'all the usual features', 'all the usual', 'necessary features',
    'required features', 'standard features', 'basic features', 'usual features', 'common features',
    'the works', 'everything needed', 'all that is needed', 'whatever is needed', 'whatever is required',
    'full functionality', 'all functionality', 'complete functionality', 'all the functionality',
    'all the bells and whistles', 'all the necessary things', 'all necessary features',
  ]),
};

/** "Budget is low", "money is tight". */
const COST_IS = /(?<![\p{L}\p{N}])(?:budget|money)\s+is\s+(?:(?:very|quite|really|a bit|a little)\s+)?(?:low|tight|small|limited|less|minimal|short|flexible|open|negotiable)(?![\p{L}\p{N}])/giu;

/** "fast" means a deadline only when it is not about page speed ("fast loading"). */
const SPEED_FAST = /(?<![\p{L}\p{N}])(?:fast|faster)(?!\s+(?:loading|load|website|site|performance|pages?|speed|and\s+responsive)\b)(?![\p{L}\p{N}-])/giu;

const BRANDS =
  'amazon|flipkart|myntra|zomato|swiggy|apple|nike|airbnb|uber|instagram|facebook|youtube|netflix|shopify|meesho|nykaa|zara|ikea|tesla|google|linkedin|pinterest|spotify|ola|paytm|canva';
/** "like Amazon", "similar to nike.com". Not "we would like Home and About" (there "like" is a verb). */
const NOT_A_VERB = "(?<!(?<![\\p{L}\\p{N}])(?:would|we|i|you|they|also|really)\\s)(?<!'d\\s)";
const COMPARE_NAMED = new RegExp(
  `(?<![\\p{L}\\p{N}])${NOT_A_VERB}(?:[Ll]ike|[Ss]imilar to|[Ss]ame as|[Ii]nspired by|on the lines of|along the lines of)\\s+(?:the\\s+)?(?:[A-Z][\\w-]*(?:\\.[\\w-]+)*(?:'s)?|[\\w-]+\\.(?:com|in|org|net|io|co|shop|store)\\b)`,
  'gu',
);
const COMPARE_BRAND = new RegExp(
  `(?<![\\p{L}\\p{N}])${NOT_A_VERB}(?:like|similar to|same as|inspired by)\\s+(?:the\\s+)?(?:${BRANDS})(?:'s)?(?![\\p{L}\\p{N}])`,
  'giu',
);
const COMPARE_PHRASE = phrases([
  'something like', 'such as', 'like the one', 'like this', 'like that', 'like ours', 'like theirs',
  'similar to', 'same as', 'just like', 'type of thing', 'kind of thing',
]);

/** Markers that a list was left open: "Home, About, Contact etc." */
const OPEN_LIST = phrases([
  'etc', 'and so on', 'and so forth', 'and more', 'and all', 'and stuff', 'and things like that',
  'things like that', 'and others', 'and other things', 'among others', 'and the like', 'and such',
  'and whatever',
]);

export const findOpenList = (c: string, span: Span): WordHit[] => scan(OPEN_LIST, c, span);

/** Every vague word in a span, longest match first, none counted twice. */
export function findVague(c: string, span: Span): VagueHit[] {
  const hedgeCover = findHedges(c, span);
  const all: VagueHit[] = [];
  const add = (hits: WordHit[], kind: VagueKind) => {
    for (const h of dropInside(hits, hedgeCover)) all.push({ ...h, kind });
  };
  add(scan(VAGUE.speed, c, span), 'speed');
  add(scan(SPEED_FAST, c, span), 'speed');
  add(scan(VAGUE.cost, c, span), 'cost');
  add(scan(COST_IS, c, span), 'cost');
  add(scan(VAGUE.featureset, c, span), 'featureset');
  add(scan(COMPARE_NAMED, c, span), 'compare');
  add(scan(COMPARE_BRAND, c, span), 'compare');
  add(scan(COMPARE_PHRASE, c, span), 'compare');
  add(scan(VAGUE.scope, c, span), 'scope');
  add(scan(VAGUE.style, c, span), 'style');
  add(scan(VAGUE.amount, c, span), 'amount');
  // Keep the longest hit when two overlap ("not too expensive" beats nothing shorter inside it).
  all.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const kept: VagueHit[] = [];
  for (const h of all) {
    if (!kept.some((k) => k.start < h.end && h.start < k.end)) kept.push(h);
  }
  return kept.sort((a, b) => a.start - b.start);
}

const PROJECT_NOUN =
  /^(?:website|websites|site|sites|webpage|page|pages|homepage|app|application|design|layout|look|feel|theme|logo|store|shop|portal|platform|system|form|forms|feature|features|functionality|functions|solution|ui|ux|interface|dashboard|version|one|thing|stuff|product|project|work|job|blog|gallery|menu|catalogue|catalog|cart|checkout|brochure|poster|video|banner|presentation|deck)$/;
const LOOK_CUE = /^(?:look|looks|looking|feel|feels|design|style|theme|vibe|something|be|it)$/;

/** Is a free-standing vague adjective about the project ("a simple website") or not ("a small studio")? */
export function inProjectContext(c: string, hit: VagueHit, clause: Span): boolean {
  if (hit.kind === 'speed' || hit.kind === 'cost' || hit.kind === 'compare' || hit.kind === 'featureset') return true;
  const after = (c.slice(hit.end, clause.end).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, 3);
  if (after.some((w) => PROJECT_NOUN.test(w))) return true;
  const before = (c.slice(clause.start, hit.start).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).slice(-4);
  if (hit.kind === 'style' && before.some((w) => LOOK_CUE.test(w))) return true;
  // "something simple", "nothing fancy", "keep it basic"
  if (/(?:something|anything|nothing|keep it|make it)(?:\s+(?:very|really|quite|too|more|a bit))?\s*$/i.test(c.slice(clause.start, hit.start))) return true;
  return false;
}

/* ------------------------------------------------------------------ check 3: approximate numbers */

const NUMBER_WORD = '(?:\\d[\\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|fifty|hundred|half|a dozen)';
const APPROX_WORDS = '(?:about|around|approx\\.?|approximately|roughly|nearly|almost|at least|at most|up to|upto|max|maximum|min|minimum|not more than|no more than|not less than|less than|more than|under|over|below|above|~)';
const CURRENCY_OPT = '(?:₹|rs\\.?\\s*|inr\\s*|\\$)?';
const APPROX_BEFORE = new RegExp(`(?<![\\p{L}\\p{N}])(${APPROX_WORDS})\\s*${CURRENCY_OPT}${NUMBER_WORD}`, 'giu');
const APPROX_SUFFIX = '(\\+|ish\\b|or so\\b|or more\\b|or less\\b|max\\b|maximum\\b|minimum\\b|at most\\b|at least\\b|odd\\b|approx\\b|plus\\b)';
const APPROX_AFTER = new RegExp(`${NUMBER_WORD}\\s*(?:k|lakhs?|lacs?)?\\s*${APPROX_SUFFIX}`, 'giu');
const APPROX_LEAD = new RegExp(`(${APPROX_WORDS})\\s*${CURRENCY_OPT}$`, 'iu');
const APPROX_TAIL = new RegExp(`^\\s*(?:pages?\\s*)?(?:k|lakhs?|lacs?)?\\s*${APPROX_SUFFIX}`, 'iu');

/** Words that make a number approximate, inside the quote or touching it. */
export function findApprox(c: string, clause: Span, item: Span): WordHit[] {
  const out: WordHit[] = [];
  const seg = c.slice(item.start, item.end);
  for (const re of [APPROX_BEFORE, APPROX_AFTER]) {
    for (const m of seg.matchAll(re)) {
      const at = item.start + (m.index ?? 0);
      out.push({ start: at, end: at + m[0].length, word: m[1] });
    }
  }
  if (/^\s*(?:₹|rs\.?\s*|inr\s*|\$)?(?:\d|one|two|three|four|five|six|seven|eight|nine|ten)/i.test(seg)) {
    const before = c.slice(clause.start, item.start);
    const m = before.match(APPROX_LEAD);
    if (m) out.push({ start: item.start - m[0].length, end: item.start, word: m[1] });
  }
  if (/\d/.test(seg)) {
    const after = c.slice(item.end, clause.end);
    const m = after.match(APPROX_TAIL);
    if (m) out.push({ start: item.end, end: item.end + m[0].length, word: m[1] });
  }
  return out.map((h) => ({ ...h, word: h.word.replace(/\s+/g, ' ').trim() }));
}

const RANGE = /(?<![\p{L}\p{N}.])(?:₹|rs\.?\s*)?\d[\d,.]*\s*(?:k|thousand|lakhs?|lacs?)?\s*(?:-|to|or)\s*(?:₹|rs\.?\s*)?\d[\d,.]*\s*(?:k|thousand|lakhs?|lacs?|crores?)?(?![\p{L}\p{N}])/giu;

/** "5-8 pages", "20 to 25k": two numbers where one is needed. */
export const findRanges = (c: string, span: Span): WordHit[] => scan(RANGE, c, span);

/* ------------------------------------------------------------------ check 4: dates */

const WEEKDAY = '(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)';
const UNIT = '(?:days?|weeks?|months?|years?|hours?|hrs?|fortnights?|weekends?|quarters?)';
const COUNT = '(?:\\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|a couple of|couple of|a few|few|several)';
const EVENT =
  "(?:diwali|deepavali|christmas|xmas|new year|new years|eid|holi|navratri|ganesh chaturthi|ganpati|dussehra|dasara|rakhi|raksha bandhan|pongal|onam|durga puja|independence day|republic day|valentine'?s(?: day)?|black friday|the festival|festive season|festival season|the wedding|the launch|the event|the exhibition|the opening|the inauguration|inauguration|the sale|exams|the exam|summer|winter|monsoon|the season|the holidays|vacation|the conference|the meeting|the fair|the expo)";

const RELATIVE = new RegExp(
  '(?<![\\p{L}\\p{N}])(?:' +
    [
      'day after tomorrow|today|tomorrow|tmrw|tmrow|tonight|yesterday',
      `(?:the\\s+)?(?:next|this|coming|upcoming|following|last)\\s+(?:${WEEKDAY}|${UNIT})`,
      `(?:in|within|after|under|inside)\\s+(?:the\\s+)?(?:next\\s+)?${COUNT}\\s+${UNIT}`,
      `${COUNT}\\s+${UNIT}(?:'s)?\\s+(?:from now|from today|later|before that|after that|before|after|time)`,
      `(?:by|before|at|till|until|around)\\s+(?:the\\s+)?(?:end|start|beginning|middle|mid)\\s+of\\s+(?:the\\s+|this\\s+|next\\s+)?(?:week|month|year|day|quarter)`,
      '(?:end|start|beginning|middle)\\s+of\\s+(?:the\\s+|this\\s+|next\\s+)?(?:week|month|year|quarter)',
      'month[-\\s]?end|year[-\\s]?end|eod|eow|eom|mid[-\\s]?month',
      `(?:before|by|after|around|for|till|until|in time for)\\s+(?:the\\s+)?${EVENT}`,
      'before that|after that|by then|the same day|the day before|the day after|the week before|the week after|by the weekend|over the weekend|the weekend',
      WEEKDAY,
    ].join('|') +
    ')(?![\\p{L}\\p{N}])',
  'giu',
);
const DURATION = new RegExp(`(?<![\\p{L}\\p{N}])${COUNT}\\s+${UNIT}(?![\\p{L}\\p{N}])`, 'giu');

const MONTH_NAMES = [
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october',
  'november', 'december',
];
const MONTH_SHORT: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};
const MONTH = `(?:${MONTH_NAMES.join('|')}|${Object.keys(MONTH_SHORT).join('|')})`;
const monthIndex = (m: string): number => {
  const k = m.toLowerCase().replace('.', '');
  const full = MONTH_NAMES.indexOf(k);
  return full >= 0 ? full + 1 : MONTH_SHORT[k] ?? 0;
};

const ABS_DAY_MONTH = new RegExp(`(?<![\\p{L}\\p{N}])(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+of)?\\s+(${MONTH})\\.?(?:,?\\s*(\\d{4}))?(?![\\p{L}\\p{N}])`, 'giu');
const ABS_MONTH_DAY = new RegExp(`(?<![\\p{L}\\p{N}])(${MONTH})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\d)(?:,?\\s*(\\d{4}))?(?![\\p{L}\\p{N}])`, 'giu');
const ABS_NUMERIC = /(?<![\p{L}\p{N}/.-])(\d{1,2})([/.-])(\d{1,2})(?:\2(\d{2,4}))?(?![\p{L}\p{N}/-])/gu;

export interface DateHit extends WordHit {
  /** day-month, so "20 December" and "Dec 20" compare equal. */
  key: string;
}

/** Calendar dates that name a day and a month. Nothing is ever calculated from them. */
export function findAbsoluteDates(c: string, span: Span): DateHit[] {
  const seg = c.slice(span.start, span.end);
  const out: DateHit[] = [];
  const push = (m: RegExpMatchArray, day: number, month: number) => {
    if (day < 1 || day > 31 || month < 1 || month > 12) return;
    const at = span.start + (m.index ?? 0);
    out.push({ start: at, end: at + m[0].length, word: m[0], key: `${day}-${month}` });
  };
  for (const m of seg.matchAll(ABS_DAY_MONTH)) push(m, +m[1], monthIndex(m[2]));
  for (const m of seg.matchAll(ABS_MONTH_DAY)) push(m, +m[2], monthIndex(m[1]));
  for (const m of seg.matchAll(ABS_NUMERIC)) {
    // "20/12" counts. "5-10" (a range) and "3.5" (a decimal) only count with a year: "20-12-2026".
    if (m[2] !== '/' && !m[4]) continue;
    push(m, +m[1], +m[3]);
  }
  const kept: DateHit[] = [];
  for (const h of out.sort((a, b) => a.start - b.start)) {
    if (!kept.some((k) => k.start < h.end && h.start < k.end)) kept.push(h);
  }
  return kept;
}

const MONTH_ONLY = /(?<![\p{L}\p{N}])(?:january|february|march|april|june|july|august|september|october|november|december|jan|feb|apr|jun|jul|aug|sept|sep|oct|nov|dec)(?![\p{L}\p{N}])/giu;
const MAY_MONTH = /(?<=(?:in|by|before|after|until|till|of|early|mid|late|this|next)\s)May(?![\p{L}\p{N}])/gu;

/** A month with no day ("by December"): not a date you can plan against. */
export function findMonthOnly(c: string, span: Span): WordHit[] {
  const dates = findAbsoluteDates(c, span);
  return dropInside([...scan(MONTH_ONLY, c, span), ...scan(MAY_MONTH, c, span)], dates);
}

/** Dates that depend on when the message was sent ("next Friday", "in two weeks", "before Diwali"). */
export function findRelativeDates(c: string, span: Span): WordHit[] {
  const dates = findAbsoluteDates(c, span);
  // A weekday right next to a real date ("Friday, 18 December") is not relative.
  const touching = (h: WordHit) => dates.some((d) => Math.abs(d.start - h.end) <= 3 || Math.abs(h.start - d.end) <= 3);
  return scan(RELATIVE, c, span).filter((h) => !(new RegExp(`^${WEEKDAY}$`, 'i').test(h.word) && touching(h)));
}

/** "two weeks", "10 days": a length of time, not a date. */
export const findDurations = (c: string, span: Span): WordHit[] => scan(DURATION, c, span);

/* ------------------------------------------------------------------ check 5: amounts and counts */

const NUM = '\\d[\\d,]*(?:\\.\\d+)?';
const MULT = '(?:k|thousand|lakhs?|lacs?|crores?|cr|million|mn)';
const CUR_PRE = '(?:₹|rs\\.?|inr|\\$|usd|€|eur|£|gbp)';
const CUR_POST = '(?:₹|rs\\.?|inr|rupees?|bucks|usd|dollars?|\\$|euros?|pounds?|/-)';
const AMOUNT = new RegExp(
  `(?<![\\p{L}\\p{N}.])(?:${CUR_PRE}\\s*(${NUM})\\s*(${MULT})?(?![\\p{L}\\p{N}])|(${NUM})\\s*(${MULT})?\\s*${CUR_POST}(?![\\p{L}\\p{N}])|(${NUM})\\s*(${MULT})(?![\\p{L}\\p{N}]))`,
  'giu',
);
const MULTIPLIER: Record<string, number> = {
  k: 1e3, thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, crore: 1e7, crores: 1e7, cr: 1e7,
  million: 1e6, mn: 1e6,
};

export interface AmountHit extends WordHit {
  value: number;
}

/** Money amounts. With `anyNumber`, a bare number of 100 or more also counts (inside a budget quote). */
export function findAmounts(c: string, span: Span, anyNumber = false): AmountHit[] {
  const seg = c.slice(span.start, span.end);
  const out: AmountHit[] = [];
  for (const m of seg.matchAll(AMOUNT)) {
    const num = m[1] ?? m[3] ?? m[5];
    const mult = (m[2] ?? m[4] ?? m[6] ?? '').toLowerCase();
    const value = parseFloat(num.replace(/,/g, '')) * (MULTIPLIER[mult] ?? 1);
    const at = span.start + (m.index ?? 0);
    if (Number.isFinite(value)) out.push({ start: at, end: at + m[0].length, word: m[0].trim().replace(/,+$/, ''), value });
  }
  if (anyNumber) {
    for (const m of seg.matchAll(/(?<![\p{L}\p{N}.,])\d[\d,]*(?:\.\d+)?(?![\p{L}\p{N}])/gu)) {
      const at = span.start + (m.index ?? 0);
      const value = parseFloat(m[0].replace(/,/g, ''));
      const covered = out.some((o) => o.start <= at && at < o.end);
      if (!covered && value >= 100) out.push({ start: at, end: at + m[0].length, word: m[0], value });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

const WORD_NUMBER: Record<string, number> = {
  one: 1, single: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20,
};
const PAGE_COUNT = new RegExp(`(?<![\\p{L}\\p{N}.])(\\d{1,3}|${Object.keys(WORD_NUMBER).join('|')})[-\\s]*(?:web\\s*)?(?:pages?|pager)(?![\\p{L}\\p{N}])`, 'giu');

export interface CountHit extends WordHit {
  value: number;
}

/** "5 pages", "ten pages", "single page". */
export function findPageCounts(c: string, span: Span): CountHit[] {
  const seg = c.slice(span.start, span.end);
  const out: CountHit[] = [];
  for (const m of seg.matchAll(PAGE_COUNT)) {
    const raw = m[1].toLowerCase();
    const value = WORD_NUMBER[raw] ?? parseInt(raw, 10);
    const at = span.start + (m.index ?? 0);
    out.push({ start: at, end: at + m[0].length, word: m[0], value });
  }
  return out;
}

/** Any small number in a span (digits or words), used inside a "pages" quote. */
export function findSmallNumbers(c: string, span: Span): CountHit[] {
  const seg = c.slice(span.start, span.end);
  const out: CountHit[] = [];
  const re = new RegExp(`(?<![\\p{L}\\p{N}.,])(\\d{1,3}|${Object.keys(WORD_NUMBER).filter((w) => w !== 'single').join('|')})(?![\\p{L}\\p{N}])`, 'giu');
  for (const m of seg.matchAll(re)) {
    const raw = m[1].toLowerCase();
    const at = span.start + (m.index ?? 0);
    out.push({ start: at, end: at + m[0].length, word: m[0], value: WORD_NUMBER[raw] ?? parseInt(raw, 10) });
  }
  return out;
}

/* ------------------------------------------------------------------ content parts */

const TEXT_PART = /(?<![\p{L}\p{N}])(?:text|texts|content|contents|copy|write-?up|wording|words|descriptions?|articles?|write|writing|written|matter|captions?|details|information|info)(?![\p{L}\p{N}])/iu;
const IMAGE_PART = /(?<![\p{L}\p{N}])(?:photos?|photographs?|images?|pictures?|pics?|logo|logos|graphics?|videos?|banners?|illustrations?|icons?|artwork|photography|photoshoot|visuals?|media)(?![\p{L}\p{N}])/iu;
const BOTH_PARTS = /(?<![\p{L}\p{N}])(?:everything|all (?:the )?(?:materials?|assets|stuff)|materials?|assets)(?![\p{L}\p{N}])/iu;

export function contentParts(quote: string): { text: boolean; images: boolean } {
  const both = BOTH_PARTS.test(quote);
  return { text: both || TEXT_PART.test(quote), images: both || IMAGE_PART.test(quote) };
}

const DOMAIN_PART = /(?<![\p{L}\p{N}])(?:domain|domains|url|web address)(?![\p{L}\p{N}])|[\w-]+\.(?:com|in|org|net|io|co|shop|store)(?![\p{L}\p{N}])/iu;
const HOSTING_PART = /(?<![\p{L}\p{N}])(?:hosting|host|hosted|server|hostinger|godaddy|bluehost|siteground|vercel|netlify|aws|wix|shopify)(?![\p{L}\p{N}])/iu;

/** "Hosting and domain" is two things. "Live on my domain" says nothing about hosting. */
export function hostingParts(quote: string): { domain: boolean; hosting: boolean } {
  return { domain: DOMAIN_PART.test(quote), hosting: HOSTING_PART.test(quote) };
}

const NAME = "[A-Z][\\w&']*(?:\\s[A-Z][\\w&']*){0,2}";
const NAME_LIST = new RegExp(`${NAME}(?:\\s*,\\s*${NAME}){2,}(?:\\s*,?\\s*(?:and|&)\\s*${NAME})?`, 'gu');

/** A run of three or more capitalised names: "Home, About, Menu, Gallery, Contact and Blog". Returns how many. */
export function longestNameList(text: string): number {
  let best = 0;
  for (const m of text.matchAll(NAME_LIST)) {
    const names = m[0].split(/,|\band\b|&/).map((n) => n.trim()).filter(Boolean);
    best = Math.max(best, names.length);
  }
  return best;
}

/* ------------------------------------------------------------------ words that carry no meaning of their own */

const STOP = new Set([
  'a', 'an', 'the', 'some', 'something', 'of', 'for', 'to', 'and', 'or', 'with', 'very', 'really',
  'quite', 'kind', 'sort', 'type', 'please', 'need', 'want', 'we', 'i', 'you', 'it', 'is', 'are', 'be',
  'should', 'would', 'like', 'look', 'looking', 'feel', 'design', 'style', 'build', 'make', 'create',
  'get', 'have', 'our', 'my', 'us', 'me', 'that', 'this', 'in', 'on', 'by', 'as', 'so', 'too', 'done',
  'made', 'new',
]);

/** Does a quote say anything once its vague words and filler are taken out? */
export function hasContentWords(c: string, item: Span, vague: Span[]): boolean {
  let rest = '';
  for (let i = item.start; i < item.end; i++) {
    rest += vague.some((v) => v.start <= i && i < v.end) ? ' ' : c[i];
  }
  const words = rest.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.some((w) => !STOP.has(w));
}
