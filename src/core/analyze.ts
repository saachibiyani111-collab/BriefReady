/**
 * The checking engine.
 *
 *   pointers (from the AI, a saved sample, keyword rules or the user)
 *     -> check 1  the quoted words must exist in the message, or the claim is blocked
 *     -> check 2  a negation in the same clause, outside the quote, makes it Unclear
 *     -> check 3  vague words, hedges, questions and put-offs make it Unclear
 *     -> check 4  relative dates make it Unclear (no date is ever worked out)
 *     -> check 5  two different answers to one decision make it Unclear
 *     -> check 6  a decision nobody pointed at is Missing
 *     -> the verdict is a count of labels
 *
 * Rules only ever make a label MORE cautious. Nothing in this file writes a
 * sentence about the project: every piece of text shown as "Client said" is a
 * slice of the original message.
 */
import type {
  Added, Analysis, Blocked, ChecklistKind, Counts, DecisionId, DecisionSlot, DecisionState, Heading,
  Item, Mode, Origin, Part, Pointer, Reason, ReplyInput, Span, Status, Summary, Turn, UserLink, Verdict,
} from './types';
import { canon, clip, contains, findQuote, hinglishOn, normalise, overlaps, setHinglish, splitClauses, splitNegationParts, splitSegments, splitSentences, stripJoiner, wordsOf } from './text';
import { blank, readChat } from './chat';
import * as lex from './lexicon';
import { findInjection, findPrivateSpans, languageGuard, maskText, type MaskSpan } from './guards';
import { DECISION_IDS, HEADINGS, detectKind, headingFor, listFor, tierFor } from './catalog';
import { buildQuestions } from './questions';

export interface AnalyzeInput {
  text: string;
  pointers: unknown;
  mode: Mode;
  hidden?: Span[];
  userLinks?: UserLink[];
  removed?: string[];
  added?: Added[];
  kind?: ChecklistKind;
  /** What the client wrote back, in order. Each reply is checked like the first message. */
  replies?: ReplyInput[];
  /** In a pasted chat: whose lines are the client's. Left out, the tool picks the person asking for the work. */
  client?: string;
  /** Where the client gave two answers and the user picked one: the ids of the answers that were NOT picked. */
  setAside?: string[];
  /** Hold a Hinglish message back whole, as the tool did until 9 December 2026. For comparing old and new. */
  englishOnly?: boolean;
}

/** What stands between two messages of a conversation in the one text they share. */
export const BREAK = '\n\n';

/** "the first message", "the reply", "reply 2". */
const partName = (index: number, replies: number): string =>
  index === 0 ? 'the first message' : replies === 1 ? 'the reply' : `reply ${index}`;
const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** Decisions whose answer is a list. A reply about one thing on the list does not settle the others. */
const LISTS_OF_THINGS = new Set<string>(['features', 'usage', 'formats', 'platforms']);
const FILLER = new Set([
  'the', 'and', 'for', 'with', 'our', 'your', 'also', 'please', 'add', 'yes', 'take', 'want', 'need', 'make', 'have',
  'that', 'this', 'too', 'after', 'all', 'now', 'later', 'maybe', 'possible', 'should', 'would', 'could', 'can', 'will',
]);
const contentWords = (quote: string): string[] =>
  (quote.toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu) ?? []).filter((w) => w.length >= 3 && !FILLER.has(w));

/** Accept whatever came back from the AI and keep only well-formed three-slot pointers. */
export function sanitisePointers(raw: unknown): Pointer[] {
  const list: unknown[] = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { pointers?: unknown }).pointers)
      ? ((raw as { pointers: unknown[] }).pointers)
      : [];
  const out: Pointer[] = [];
  for (const entry of list.slice(0, 80)) {
    if (!entry || typeof entry !== 'object') continue;
    const p = entry as Record<string, unknown>;
    const quote = typeof p.quote === 'string' ? p.quote : '';
    const d = typeof p.decision === 'string' ? p.decision.trim().toLowerCase() : 'none';
    const decision: DecisionSlot = DECISION_IDS.has(d) ? (d as DecisionId) : 'none';
    const h = typeof p.heading === 'string' ? p.heading.trim().toLowerCase() : '';
    const heading: Heading = (HEADINGS as string[]).includes(h) ? (h as Heading) : headingFor(decision);
    out.push({ decision, heading, quote });
  }
  return out;
}

/* ------------------------------------------------------------------ pointing back */

const REJECTS: RegExp[] = [
  /(?:don't|dont|do not|doesn't|doesnt|does not|won't|wont|will not|wouldn't|never|not|no longer)\s+(?:\w+\s+){0,2}?(?:want|need|require|add|include|use|like|do|build|make|have|keep)\s+(?:any of\s+)?(?:it|that|this|them|those|these)\b/i,
  /\b(?:skip|drop|remove|leave|forget|ignore|avoid|cancel|scrap)\s+(?:it|that|this|them|those|these)\b/i,
  /\b(?:it|that|this|they|those|these)(?:'s|\s+is|\s+are|\s+was|\s+were|\s+will be)?\s+(?:not|never|no longer)\s+(?:needed|required|necessary|wanted|important|a priority|mandatory|sure|decided|final|fixed|confirmed)\b/i,
  /\bno need (?:for|of) (?:it|that|this|them|those|these)\b/i,
  /\b(?:not sure|unsure|undecided|haven't decided|have not decided)\s+(?:about|on|of|if|whether)?\s*(?:it|that|this|them|those|these)\b/i,
];

const ELLIPTICAL = new Set([
  'not', 'no', 'never', 'maybe', 'perhaps', 'probably', 'possibly', 'sure', 'unsure', 'now', 'yet',
  'later', 'needed', 'required', 'necessary', 'really', 'anymore', 'mandatory', 'important', 'decided',
  'final', 'fixed', 'confirmed', 'urgent', 'immediately', 'soon', 'right', 'away', 'for', 'the',
  'moment', 'time', 'being', 'at', 'all', 'is', 'are', 'be', 'will', 'would', 'must', 'should', 'so',
  'very', 'too', 'much', 'just', 'only', 'if', 'possible', 'though', 'it', 'that', 'this', 'them',
  'those', 'these', 'about', 'on', 'of', 'i', 'we', 'am', 'think', 'guess', 'but', 'and', 'or',
  'actually', 'well', 'hmm', 'ok', 'okay', 'optional', "let's", 'lets', 'see', "we'll", 'depends',
  'tbd', 'tbc', 'to', 'decide', 'discuss', 'either', 'yes', 'could', 'might', "i'm", 'im', 'tentatively',
  'optionally', 'ideally', 'hopefully', 'preferably', 'eventually', 'confirm', 'let', 'you', 'know', 'nice',
  'great', 'good', 'have', 'still', 'thinking', 'unless',
]);

/** "we are still thinking about it", "will decide on that": the pronoun at the end points back. */
const OBJECT_PRONOUN_END = /\b(?:about|on|of|for|consider|considering|decide|discuss|confirm|finalise|finalize|check)\s+(?:it|that|this|them|those|these)\s*[.!?]*$/i;
/** A clause that opens with a condition hangs on what came before: "but only if it is cheap". */
const CONDITION_START = /^(?:only\s+)?(?:if|unless|provided|providing|depending|depends|subject to|as long as|assuming|in case)\b/i;

/**
 * Does this clause or short sentence refer back to what came before it?
 * "but we don't want it now", "Not needed.", "Maybe later."
 */
export function pointsBack(c: string, span: Span): boolean {
  const t = stripJoiner(c.slice(span.start, span.end));
  if (REJECTS.some((re) => re.test(t)) || OBJECT_PRONOUN_END.test(t.trim())) return true;
  const hi = hinglishOn();
  if (hi && REJECTS_HI.some((re) => re.test(t))) return true;
  const words = wordsOf(t);
  return words.length > 0 && words.length <= 6 && words.every((w) => ELLIPTICAL.has(w) || (hi && ELLIPTICAL_HI.has(w)));
}

/* Hinglish & Devanagari: "ye abhi nahi", "rehne do", "ते नंतर", "अजून नको" point back in the same way. */
const REJECTS_HI: RegExp[] = [
  /(?<![\p{L}\p{M}])(?:ye|yeh|wo|woh|isko|usko|iski|uski|iska|uska|isse|usse|हे|ते|त्याला)\s+(?:\S+\s+){0,2}?(?:nahi|nahin|nhi|mat|नाही|नहीं|नको|मत)(?![\p{L}\p{M}])/iu,
  /(?<![\p{L}\p{M}])(?:rehne\s+do|rehne\s+dijiye|rehne\s+dete\s+hain|chhod\s+do|chod\s+do|hata\s+do|hatao|nikal\s+do|राहू\s+द्या|सोडा|नको\s+आहे)(?![\p{L}\p{M}])/iu,
];
const ELLIPTICAL_HI = new Set([
  'nahi', 'nahin', 'nhi', 'abhi', 'baad', 'bad', 'mein', 'me', 'main', 'shayad', 'dekhte', 'dekhenge', 'hain', 'hai', 'pata',
  'zaruri', 'zaroori', 'jaruri', 'chahiye', 'mat', 'karo', 'karna', 'rehne', 'do', 'filhal', 'filhaal', 'phir', 'fir', 'kabhi',
  'ho', 'sake', 'to', 'toh', 'agar', 'lekin', 'magar', 'ye', 'yeh', 'wo', 'woh', 'isko', 'usko', 'iski', 'uski', 'zarurat',
  'zaroorat', 'jarurat', 'koi', 'bhi', 'pakka', 'ke', 'liye', 'ki', 'ka', 'haan', 'han', 'ji', 'theek', 'thik', 'accha', 'acha',
  'नाही', 'नहीं', 'नको', 'अजून', 'अभी', 'नंतर', 'बाद', 'में', 'कदाचित', 'शायद', 'बघू', 'पाहू', 'पाहिजे', 'चाहिए', 'माहित', 'माहीत', 'पता', 'हो', 'आहे', 'है', 'हैं',
]);

/** Inside one sentence, a clause that opens with a condition also points back. */
const hangsOnEarlier = (c: string, span: Span): boolean =>
  pointsBack(c, span) || CONDITION_START.test(stripJoiner(c.slice(span.start, span.end)));

/* ------------------------------------------------------------------ questions in the message */

const GREETING = /^(?:(?:hi|hii+|hello|hey|dear|sir|madam|mam|bro|team|there|so|also|and|ok|okay|please|pls|kindly|well)[\s,!.-]+)+/i;
const INVERTED = /^(?:can|could|should|shall|will|would|do|does|did|is|are|may|might|must)\s+(?:we|i|it|they|the|this|that|there|our|my)\b/i;
const REQUEST =
  /^(?:(?:can|could|will|would)\s+(?:you|u|someone|anyone|your team)(?!\s+(?:please\s+)?(?:suggest|recommend|advise|tell|think|check|confirm|let)\b)|would you be able|is it possible for you|are you able|do you (?:make|build|design|develop|create|do|offer|provide)\b|how\s+(?:much|long|soon|fast|many\s+(?:days|weeks))\b|what(?:'s| is| are| would| will)?\s+(?:be\s+)?(?:the\s+|your\s+)?(?:cost|price|pricing|charge|charges|rate|rates|quote|quotation|estimate|fee|fees|timeline|turnaround)|what (?:would|will|does) it cost|what do you charge|when (?:can|will|could) you|any idea (?:how much|what))/i;

/**
 * 'question': the client is asking about the project itself ("Can we launch by 20 December?").
 * 'request':  the client is asking the freelancer to do the job ("Can you build us a website?").
 *             A request states what is wanted, so it does not make its items Unclear.
 */
export function questionKind(c: string, sentence: Span): 'none' | 'request' | 'question' {
  const t = c.slice(sentence.start, sentence.end).trim();
  const body = t.replace(GREETING, '');
  const marked = /\?["')\]]*$/.test(t);
  const hi = hinglishOn();
  if (!marked && !INVERTED.test(body) && !(hi && QUESTION_HI.test(body))) return 'none';
  return REQUEST.test(body) || (hi && REQUEST_HI.test(body)) ? 'request' : 'question';
}

/** Hinglish & Devanagari: a sentence that opens with "kya", "kitne", "क्या", "काय" is a question even with no question mark. */
const QUESTION_HI = /^(?:kya|kitna|kitne|kitni|kab|kaise|kaun|kaunsa|kahan|kis|क्या|कितना|कितने|कितनी|कब|कैसे|काय|किती|कधी)(?![\p{L}\p{M}])/iu;
/** "kitna lagega", "kab tak ho jayega", "bana sakte ho": asking the freelancer for a price, a time or the job itself. */
const REQUEST_HI =
  /(?<![\p{L}\p{M}])(?:kitna\s+(?:lagega|lagenge|charge|paisa|paise|kharcha|kharch|cost|time|din|hoga)|kitne\s+(?:paise|rupaye|rupay|din|me|mein|ka|ki|hazaar|hazar)|kitne\s+(?:din|time)|kya\s+(?:rate|charge|price|cost)|kab\s+tak\s+(?:ho|ban|mil|de|kar|ready)|(?:bana|banwa|kar|design\s+kar)\s+(?:sakte|sakti|doge|dogi|denge|dengi|paoge|paogi|do\s+ge)|ho\s+(?:jayega|jayegi|jaega|sakta\s+hai)\s*\??$|quotation|quote\s+(?:bhejo|bhej|do|de)|कितना\s+(?:लगेगा|खर्च)|किती\s+(?:खर्च|वेळ|दिवस)|बनवून\s+देऊ\s+शकता)(?![\p{L}\p{M}])/iu;

/* ------------------------------------------------------------------ the engine */

const HOME: Partial<Record<lex.VagueKind, DecisionId>> = { style: 'design', speed: 'deadline', cost: 'budget', featureset: 'features' };

/** A clause in which the client rules something out: "Do not add a blog", "No animations please". */
const LIMIT_CLAUSE =
  /^(?:(?:and|also|please|but|so)\s+)*(?:(?:i|we)\s+)?(?:(?:do not|don't|dont|never)\s+(?:want|need|add|include|use|make|put|have|require|show|build|create|do)\b|no\s+(?!problem|rush|hurry|worries|issue|issues|idea|doubt|need to|thanks|thank|one\b|longer)|without\s+|avoid\s+|skip\s+)/i;

/** The other common way to rule something out: "online payment is not needed". */
const LIMIT_TAIL = /(?<![\p{L}])(?:(?:is|are|was|were)\s+)?not\s+(?:needed|required|necessary|wanted)(?![\p{L}])/iu;

/** Hinglish & Devanagari: the thing comes first and the "no" after it. "blog nahi chahiye", "ब्लॉग नको", "ब्लॉग नहीं चाहिए". */
const LIMIT_TAIL_HI =
  /(?<![\p{L}\p{M}])(?:(?:nahi|nahin|nhi|nahee)\s+(?:chahiye|chahie|chaiye|chahiyeh|karna|karni|karne|rakhna|rakhni|rakho|dalna|dalni|dalo|banana|banani|lagana|lagani|hona|hoga|hogi|dena|lena|add\s+karna|include\s+karna)|mat\s+(?:karo|karna|rakho|rakhna|dalo|dalna|banao|banana|lagao|lagana|do|dena|jodo|jodna|add\s+karo|include\s+karo)|(?:ki|ka|ke)\s+(?:zaroorat|zarurat|jarurat|need)\s+(?:nahi|nahin|nhi)(?:\s+hai)?|(?:नहीं\s+(?:चाहिए|करना|रखना|डालना|लगाना|होगा)|मत\s+(?:करो|रखो|डालो)|(?:की|ची)\s+(?:जरूरत|गरज)\s+(?:नहीं|नाही)|(?:नाही\s+(?:पाहिजे|हवे|हवा|करायचे)|नको(?:य|\s+आहे)?)))(?![\p{L}\p{M}])/iu;
const LIMIT_CLAUSE_HI = /^(?:(?:aur|lekin|par|bas|और|आणि|पण)\s+)*(?:bina|बिना|शिवाय)\s+/i;
const isLimit = (body: string): boolean =>
  LIMIT_CLAUSE.test(body) || LIMIT_TAIL.test(body) || (hinglishOn() && (LIMIT_TAIL_HI.test(body) || LIMIT_CLAUSE_HI.test(body)));

/** A budget is usually given as a ceiling. "Max 15,000" is a clear budget, not an approximate one. */
const CEILING = /^(?:max|maximum|up to|upto|not more than|no more than|under|below|within|less than|at most)$/i;

/** Who the message says will provide something. */
const CLIENT_GIVES =
  /(?<![\p{L}])(?:i|we|our\s+[\p{L}]+|my\s+[\p{L}]+|client)\s+(?:(?:will|shall|can|would|'ll)\s+)?(?:also\s+)?(?:send|provide|give|share|supply|write|upload|click|shoot|arrange|prepare|handle)(?![\p{L}])|(?<![\p{L}])(?:shared|provided|sent|given|supplied|written)\s+by\s+(?:us|our|me|my)(?![\p{L}])|(?<![\p{L}])(?:myself|ourselves)(?![\p{L}])/iu;
const FREELANCER_GIVES =
  /(?<![\p{L}])(?:you|u)\s+(?:(?:will|shall|can|should|have to|need to|must)\s+)?(?:also\s+)?(?:write|create|make|provide|arrange|source|shoot|click|do|prepare|handle)(?![\p{L}])|(?<![\p{L}])please\s+(?:write|create|arrange|source|prepare)(?![\p{L}])|(?<![\p{L}])(?:sourced|written|created|arranged|provided)\s+by\s+you(?![\p{L}])/iu;

/** Words that mark a date as a deadline, or as a change of mind about one. */
const DEADLINE_CUE =
  /(?<![\p{L}])(?:by|before|deadline|launch|launched|launching|live|ready|deliver|delivered|delivery|finish|finished|complete|completed|due|need it|want it|make it|actually|instead|rather|better|wait|sorry|correction|change|changed|moved|postponed|extended|new date|latest|timeline|go-live)(?![\p{L}])/iu;
/** Words that mark a date as something else: an event the site is for, the day the message was sent. */
const EVENT_CUE =
  /(?<![\p{L}])(?:webinar|event|wedding|birthday|party|sale|opens|opening|open|inauguration|exhibition|conference|meeting|call|festival|exam|exams|trip|holiday|holidays|leave|start|starts|starting|started|begin|begins|beginning|founded|established|since|born|workshop|class|classes|batch|course|season|offer|campaign|today|dated|sent on|show|concert|match|tournament|anniversary|annual|admissions|term|session|function|ceremony|seminar|fair|expo)(?![\p{L}])/iu;
const BUDGET_CUE =
  /(?<![\p{L}])(?:budget|pay|spend|afford|price|quote|charge|fee|rate|max|maximum|upto|up to|within|under)(?![\p{L}])/iu;
/** Words that mark an amount as something other than the budget for this job. */
const OTHER_MONEY_CUE =
  /(?<![\p{L}])(?:advance|deposit|token|per month|monthly|a month|per year|yearly|a year|emi|each|per item|per product|per page|per hour|hourly|discount|off|worth|sells?|selling|priced|costs?|mrp|salary|rent|revenue|turnover|sales|profit|earn|earns|income|products?|items?|plans?|packages?|tickets?|membership|subscription)(?![\p{L}])/iu;

/** "8-10 pages" quoted as "10 pages", "20 to 25k" quoted as "25k": look at what touches the number. */
const NUMBER_ON_THE_LEFT =
  /(?:(?:about|around|approx\.?|approximately|roughly|nearly|almost|at least|at most|up to|upto|max|maximum|min|minimum|between|from|~)\s*)?(?:₹|rs\.?\s*|inr\s*)?\d[\d,.]*\s*(?:k|thousand|lakhs?|lacs?)?\s*(?:-|to|or|and)\s*(?:₹|rs\.?\s*|inr\s*)?$/i;
const NUMBER_ON_THE_RIGHT = /^\s*(?:pages?\s*)?(?:-|to|or)\s*(?:₹|rs\.?\s*|inr\s*)?\d[\d,.]*\s*(?:k|thousand|lakhs?|lacs?|pages?)?/i;
const hasUrl = (s: string): boolean => /(?:https?:\/\/|www\.)\S+|[\w-]+\.(?:com|in|org|net|io|co|shop|store)\b/i.test(s);
const quoted = (list: string[]): string => [...new Set(list)].map((w) => `"${w}"`).join(' and ');

export function analyze(input: AnalyzeInput): Analysis {
  try {
    return run(input);
  } finally {
    setHinglish(false);
  }
}

function run(input: AnalyzeInput): Analysis {
  // A conversation is one text: the first message, then each reply after a blank line.
  // Positions in the first message never move, so a link or a removal made before a reply stays valid.
  const mode = input.mode;
  const replies = (input.replies ?? []).filter((r) => r && typeof r.text === 'string' && r.text.trim() !== '');
  const messages = [input.text ?? '', ...replies.map((r) => r.text)];
  const text = messages.join(BREAK);
  const parts: Part[] = [];
  messages.reduce((at, m, index) => {
    parts.push({ index, start: at, end: at + m.length, name: partName(index, replies.length), mode: index === 0 ? mode : (replies[index - 1].mode ?? mode) });
    return at + m.length + BREAK.length;
  }, 0);
  const partAt = (pos: number): number => {
    for (let i = parts.length - 1; i > 0; i--) if (pos >= parts[i].start) return i;
    return 0;
  };
  // A pasted chat has two voices. Only the client's own lines count: everything else is blanked
  // before the AI text is made and before any rule runs, so it can never be quoted.
  const outside: Span[] = [];
  const turns: Turn[] = [];
  const inside: Span[] = [];
  for (const p of parts) {
    const chat = readChat(text.slice(p.start, p.end), input.client);
    if (!chat) {
      turns.push({ index: turns.length, part: p.index, start: p.start, end: p.end, name: p.name });
      inside.push({ start: p.start, end: p.end });
      continue;
    }
    p.chat = { senders: chat.senders, client: chat.client, guessed: chat.guessed };
    for (const o of chat.outside) outside.push({ start: p.start + o.start, end: p.start + o.end });
    for (const t of chat.turns) {
      const same = turns.filter((x) => x.part === p.index && x.time === t.time).length;
      const name = `the ${t.time} message${same ? ` (${same + 1})` : ''}`;
      turns.push({ index: turns.length, part: p.index, start: p.start + t.start, end: p.start + t.end, name, time: t.time });
      // In a chat every line is its own sentence: a line break there is never a wrapped line.
      for (const b of t.bodies) {
        let at = p.start + b.start;
        for (const line of text.slice(p.start + b.start, p.start + b.end).split('\n')) {
          if (line.trim() !== '') inside.push({ start: at, end: at + line.length });
          at += line.length + 1;
        }
      }
    }
    // A chat in which the client wrote no words at all still needs a turn to hang its (empty) result on.
    if (!chat.turns.length) turns.push({ index: turns.length, part: p.index, start: p.start, end: p.start, name: p.name });
  }
  const turnAt = (pos: number): number => {
    for (let i = turns.length - 1; i > 0; i--) if (pos >= turns[i].start) return i;
    return 0;
  };
  const isOutside = (span: Span): boolean => outside.some((o) => o.start < span.end && span.start < o.end);
  const own = blank(text, outside);
  const c = canon(own);
  // The language is decided message by message: a reply in another script holds back the reply, not the whole brief.
  const guards = parts.map((p) => languageGuard(c.slice(p.start, p.end), input.englishOnly));
  const unread = guards.findIndex((g) => !g.ok);
  const english = {
    ok: unread < 0,
    why: unread < 0 ? '' : parts.length > 1 ? `${cap(parts[unread].name)}: ${guards[unread].why.charAt(0).toLowerCase()}${guards[unread].why.slice(1)}` : guards[unread].why,
    hinglish: guards.some((g) => g.hinglish),
    devanagari: guards.some((g) => Boolean(g.devanagari)),
    words: [...new Set(guards.flatMap((g) => (g.hinglish ? g.words : [])))],
  };
  setHinglish(english.hinglish);
  const privateSpans: MaskSpan[] = [
    ...findPrivateSpans(text),
    ...(input.hidden ?? []).map((h) => ({ start: h.start, end: h.end, kind: 'hidden' as const })),
  ];
  const masked = blank(maskText(text, privateSpans), outside);
  const hay = normalise(masked);
  // Sentences never run from one message into the next, or across a chat header.
  const sentences = inside.flatMap((seg) => splitSentences(c.slice(seg.start, seg.end)).map((x) => ({ start: x.start + seg.start, end: x.end + seg.start })));
  const clauses = sentences.map((x) => splitClauses(c, x));
  const injection = findInjection(c, sentences);
  const whole: Span = { start: 0, end: c.length };

  const sentenceIndex = (pos: number): number => {
    for (let i = 0; i < sentences.length; i++) if (pos < sentences[i].end) return i;
    return Math.max(0, sentences.length - 1);
  };
  const clauseAt = (pos: number): Span => {
    const si = sentenceIndex(pos);
    return (clauses[si] ?? []).find((cl) => pos >= cl.start && pos < cl.end) ?? sentences[si] ?? whole;
  };

  /** Reasons attached before the per-item checks run (vague words, negative statements). */
  const pre = new Map<string, Reason[]>();
  const sameReason = (a: Reason, b: Reason) => a.kind === b.kind && a.word.toLowerCase() === b.word.toLowerCase();
  const addPre = (id: string, r: Reason) => {
    const l = pre.get(id) ?? [];
    if (!l.some((x) => sameReason(x, r))) l.push(r);
    pre.set(id, l);
  };

  const make = (decision: DecisionSlot, heading: Heading, span: Span, origin: Origin, extra: Partial<Item> = {}): Item | null => {
    let { start, end } = span;
    start = Math.max(0, start);
    end = Math.min(text.length, end);
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /\s/.test(text[end - 1])) end--;
    if (end <= start) return null;
    // Words that are not the client's own (a chat header, the other person's line) are never quoted.
    if (isOutside({ start, end })) return null;
    const first = sentences[sentenceIndex(start)];
    const last = sentences[sentenceIndex(end - 1)];
    return {
      id: `${decision}:${start}:${end}`,
      decision,
      heading,
      start,
      end,
      quote: text.slice(start, end),
      sentence: { start: Math.min(first?.start ?? start, start), end: Math.max(last?.end ?? end, end) },
      label: 'confirmed',
      reasons: [],
      origin,
      vagueOnly: false,
      limit: false,
      suggestion: false,
      ruledOut: false,
      part: partAt(start),
      turn: turnAt(start),
      answered: false,
      setAside: false,
      ...extra,
    };
  };

  /* ---- check 1: the quote must exist --------------------------------------------- */
  let items: Item[] = [];
  const blocked: Blocked[] = [];
  let duplicates = 0;
  // Every message has its own pointers, and a quote must be in the message it was made for:
  // a pointer made for the reply cannot claim words from the first message, or the other way round.
  const pointerSets = [{ raw: input.pointers, part: parts[0] }, ...replies.map((r, i) => ({ raw: r.pointers, part: parts[i + 1] }))];
  let pointerCount = 0;
  for (const set of pointerSets) {
    const pointerOrigin: Origin = set.part.mode === 'rules' ? 'rule' : 'ai';
    for (const p of sanitisePointers(set.raw)) {
      pointerCount++;
      const q = p.quote.trim();
      if (!q) {
        blocked.push({ pointer: p, why: 'empty', origin: pointerOrigin, part: set.part.index });
        continue;
      }
      if (q.length > 400) {
        blocked.push({ pointer: p, why: 'too-long', origin: pointerOrigin, part: set.part.index });
        continue;
      }
      const hits = findQuote(hay, q).filter((h) => h.start >= set.part.start && h.end <= set.part.end && !isOutside(h));
      if (!hits.length) {
        blocked.push({ pointer: p, why: 'not-found', origin: pointerOrigin, part: set.part.index });
        continue;
      }
      const free = hits.find((h) => !items.some((it) => it.decision === p.decision && overlaps(it, h)));
      if (!free) {
        duplicates++;
        continue;
      }
      const it = make(p.decision, p.heading, free, pointerOrigin, { suggestion: set.part.mode === 'rules' });
      if (it) items.push(it);
    }
  }

  /* ---- words the user pointed at: same checks, no shortcut ------------------------ */
  let userLinked = 0;
  for (const l of input.userLinks ?? []) {
    const it = make(l.decision, l.heading ?? headingFor(l.decision), l, 'user');
    if (!it) continue;
    const clash = items.findIndex((x) => x.decision === it.decision && overlaps(x, it));
    if (clash >= 0) {
      if (items[clash].origin === 'user') continue;
      items.splice(clash, 1);
    }
    items.push(it);
    userLinked++;
  }

  // The checklist is picked from the first message. A reply that mentions a website does not turn an app job into one.
  const kind = input.kind ?? detectKind(c.slice(0, parts[0].end), items.filter((i) => i.part === 0).map((i) => i.decision));
  const list = listFor(kind);

  /* ---- a negation INSIDE the quote: a stated limit, or a negative statement ------- */
  for (const it of items) {
    const ceilings = lex.findBudgetCeilings(c, it);
    const neg = lex.findNegations(c, it).filter((n) => !ceilings.some((ce) => contains(ce, n)));
    if (!neg.length) continue;
    const wordsBefore = wordsOf(c.slice(it.start, neg[0].start)).length;
    const listLike = it.decision === 'none' || it.decision === 'what' || it.decision === 'pages' || it.decision === 'features';
    // (In Hinglish/Devanagari the "no" comes last, so the thing ruled out stands before it: "online payment nahi chahiye".)
    if (listLike && (wordsBefore <= 2 || (hinglishOn() && wordsBefore <= 6 && LIMIT_TAIL_HI.test(c.slice(it.start, it.end))))) {
      // "Do not add a blog" is a limit the client set, not a feature to build.
      it.limit = true;
      it.decision = 'none';
      it.heading = 'constraints';
      it.id = `none:${it.start}:${it.end}`;
    } else if (it.decision !== 'none') {
      addPre(it.id, {
        check: 2,
        kind: 'negative',
        word: neg[0].word,
        text: `A negative statement ("${neg[0].word}"). It says what is not there, not what was decided.`,
      });
    }
  }

  /* ---- limits the client stated, wherever they are (run on the WHOLE message) ------ */
  const derived: Item[] = [];
  sentences.forEach((_, si) => {
    for (const cl of clauses[si] ?? []) {
      for (const part of splitNegationParts(c, cl)) {
        const raw = c.slice(part.start, part.end);
        const body = stripJoiner(raw);
        // "but we don't want it now" points back at something else; it is not a limit on its own.
        if (!isLimit(body) || pointsBack(c, part)) continue;
        const end = part.start + raw.replace(/[\s.!?;:,]+$/, '').length;
        const span = { start: part.start + (raw.length - body.length), end };
        if (items.some((x) => x.limit && overlaps(x, span))) continue;
        const lim = make('none', 'constraints', span, 'rule', { limit: true });
        if (lim) derived.push(lim);
      }
    }
  });
  items.push(...derived);

  /* ---- check 3, part 1: vague words (run on the WHOLE message, not just on pointers) */
  const vague = lex.findVague(c, whole);
  const flagged: Item[] = [];
  let wording: Item[] = [];
  for (const hit of vague) {
    const hosts = items.filter((it) => contains(it, hit));
    // "all the features" belongs to Features. On a list without that decision it is flagged on its own.
    const home = HOME[hit.kind] && list.includes(HOME[hit.kind] as DecisionId) ? HOME[hit.kind] : undefined;
    const reason: Reason = {
      check: 3,
      kind: 'vague',
      word: hit.word,
      text: `"${hit.word}" is a vague word. It can mean one thing to you and another to the client.`,
    };
    let wantsOwnEntry = hosts.length === 0 && hit.kind !== 'amount' && lex.inProjectContext(c, hit, clauseAt(hit.start));
    let homeFlagged = false;
    for (const host of hosts) {
      const inHost = vague.filter((v) => contains(host, v));
      const hasContent = lex.hasContentWords(c, host, inHost);
      if (home) {
        if (host.decision === home) {
          const anchored =
            (home === 'deadline' && lex.findAbsoluteDates(c, host).length > 0) ||
            (home === 'budget' && lex.findAmounts(c, host, true).length > 0) ||
            (home === 'design' && hasUrl(host.quote));
          if (anchored) {
            // "quickly, by 20 December": the date settles it; the vague word is flagged on its own.
            wantsOwnEntry = true;
          } else {
            addPre(host.id, reason);
            homeFlagged = true;
            if (!hasContent) host.vagueOnly = true;
          }
        } else {
          // "a modern website": "modern" is about the look, so it goes to Design
          // and does not hold back what is being made.
          if (!hasContent) addPre(host.id, reason);
          wantsOwnEntry = true;
        }
      } else if (hit.kind === 'amount') {
        addPre(host.id, reason);
      } else if (hit.kind === 'scope') {
        if (host.decision === 'what' && hasContent) wantsOwnEntry = true;
        else addPre(host.id, reason);
      } else if (hit.kind === 'compare') {
        // "an online store like Flipkart" still says what is being made; the comparison is flagged on its own.
        // For Design, a named reference is exactly what is asked for.
        // What counts is what stands BEFORE the comparison: "a site like Amazon" names a site,
        // "something like Zomato" names nothing.
        const namesSomething = lex.hasContentWords(c, { start: host.start, end: hit.start }, []);
        if (host.decision === 'what' && namesSomething) wantsOwnEntry = true;
        else if (host.decision !== 'design') addPre(host.id, reason);
      }
    }
    if (!wantsOwnEntry || homeFlagged) continue;
    if (home) {
      const same = (x: Item) => x.decision === home && x.start === hit.start && x.end === hit.end;
      if (items.some(same) || flagged.some(same)) continue;
      // "all the features" keeps the feature list open, so it blocks even beside a clear feature.
      const d = make(home, headingFor(home), hit, 'rule', { vagueOnly: hit.kind !== 'featureset' });
      if (d) {
        flagged.push(d);
        derived.push(d);
        addPre(d.id, reason);
      }
    } else {
      const w = make('none', 'constraints', hit, 'rule', { vagueOnly: true });
      if (w && !wording.some((x) => x.id === w.id)) {
        wording.push(w);
        addPre(w.id, reason);
      }
    }
  }
  items.push(...flagged);

  // One entry per id, then drop what the user removed.
  const seen = new Set<string>();
  items = items.filter((it) => (seen.has(it.id) ? false : (seen.add(it.id), true)));
  const removed = new Set(input.removed ?? []);
  items = items.filter((it) => !removed.has(it.id));
  wording = wording.filter((w) => !removed.has(w.id));

  /* ---- check 5 groundwork: more than one answer anywhere in ONE message -------------
   * Two answers in two messages are a matter for the conversation rules further down. */
  const lastMatch = (re: RegExp, t: string): number => {
    let at = -1;
    for (const m of t.matchAll(new RegExp(re.source, 'giu'))) at = m.index ?? at;
    return at;
  };
  const distinct = <T extends { word: string }>(hits: T[], key: (h: T) => string): string[] => {
    const byKey = new Map<string, string>();
    for (const h of hits) if (!byKey.has(key(h))) byKey.set(key(h), h.word.trim().replace(/[.,]+$/, ''));
    return [...byKey.values()];
  };
  const answersIn = (part: Turn): Partial<Record<DecisionId, string[]>> => {
    const mine = items.filter((it) => it.turn === part.index);
    const myClauses = clauses.flat().filter((cl) => cl.start >= part.start && cl.end <= part.end);
    const pageItems = mine.filter((it) => it.decision === 'pages');
    const pageCounts = [
      ...lex.findPageCounts(c, part),
      ...pageItems.flatMap((it) => lex.findSmallNumbers(c, it)),
    ];
    // Every date and every amount in the message counts as a competing answer, unless the nearest
    // cue word before it says it is about something else ("webinar on 20 December", "an advance of
    // Rs 5,000"). No cue at all means it counts: when in doubt, the cautious reading wins.
    const competing = <T extends Span>(own: RegExp, other: RegExp, find: (span: Span) => T[]): T[] =>
      myClauses.flatMap((cl) =>
        find(cl).filter((hit) => {
          const before = c.slice(cl.start, hit.start);
          const elsewhere = lastMatch(other, before);
          return elsewhere < 0 || lastMatch(own, before) > elsewhere;
        }),
      );
    const amountHits = [
      ...competing(BUDGET_CUE, OTHER_MONEY_CUE, (cl) => lex.findAmounts(c, cl)),
      ...mine.filter((it) => it.decision === 'budget').flatMap((it) => lex.findAmounts(c, it, true)),
    ];
    const dateHits = [
      ...competing(DEADLINE_CUE, EVENT_CUE, (cl) => lex.findAbsoluteDates(c, cl)),
      ...mine.filter((it) => it.decision === 'deadline').flatMap((it) => lex.findAbsoluteDates(c, it)),
    ];
    const revisionRounds = mine
      .filter((it) => it.decision === 'revisions')
      .flatMap((it) => [
        ...lex.findSmallNumbers(c, it).map((h) => ({ word: h.word, key: String(h.value) })),
        ...(/unlimited|any number of|as many/i.test(it.quote) ? [{ word: 'unlimited', key: 'unlimited' }] : []),
      ]);
    // "3 concepts" in one place and "5 options" in another are two answers.
    // ("2-3 options" in one quote is a range: check 3 already says so, and it is not counted here.)
    const conceptCounts = mine
      .filter((it) => it.decision === 'concepts' && lex.findRanges(c, it).length === 0)
      .flatMap((it) => lex.findSmallNumbers(c, it).slice(0, 1).map((h) => ({ word: h.word, key: String(h.value) })));
    const found: Partial<Record<DecisionId, string[]>> = {
      pages: distinct(pageCounts, (h) => String(h.value)),
      budget: distinct(amountHits, (h) => String(Math.round(h.value))),
      deadline: distinct(dateHits, (h) => h.key),
      revisions: distinct(revisionRounds, (h) => h.key),
      concepts: distinct(conceptCounts, (h) => h.key),
    };
    // "A 5 page website. Home, About, Menu, Gallery, Contact and Blog." names six pages, not five.
    // More names than the stated count is a contradiction. Fewer may just be a partial list.
    if (found.pages?.length === 1 && pageCounts.length) {
      const named = lex.longestNameList(own.slice(part.start, part.end));
      if (named >= 3 && named > pageCounts[0].value) found.pages.push(`${named} page names`);
    }
    return found;
  };
  const conflictsByTurn = turns.map(answersIn);

  // Who provides the text, and who provides the images: the same part promised by both sides is a conflict.
  const contentClash = new Map<string, string>();
  {
    const givers: Record<'text' | 'images', { client: Item[]; freelancer: Item[] }> = {
      text: { client: [], freelancer: [] },
      images: { client: [], freelancer: [] },
    };
    for (const it of items.filter((x) => x.decision === 'content')) {
      const quote = c.slice(it.start, it.end);
      const client = CLIENT_GIVES.test(quote);
      const freelancer = FREELANCER_GIVES.test(quote);
      if (client === freelancer) continue; // nobody named, or both in one quote: too unsure to call
      const parts = lex.contentParts(quote);
      for (const part of ['text', 'images'] as const) {
        if (parts[part]) givers[part][client ? 'client' : 'freelancer'].push(it);
      }
    }
    for (const part of ['text', 'images'] as const) {
      const g = givers[part];
      if (g.client.length && g.freelancer.length) {
        for (const it of [...g.client, ...g.freelancer]) contentClash.set(it.id, part);
      }
    }
  }

  /* ---- checks 2 to 5 for one item ------------------------------------------------- */
  const reasonsFor = (it: Item): Reason[] => {
    const out: Reason[] = [...(pre.get(it.id) ?? [])];
    const add = (r: Reason) => {
      if (!out.some((x) => sameReason(x, r))) out.push(r);
    };
    const si = sentenceIndex(it.start);
    const sj = Math.max(si, sentenceIndex(it.end - 1));
    const own: Span[] = [];
    for (let k = si; k <= sj; k++) for (const cl of clauses[k] ?? []) if (overlaps(cl, it)) own.push(cl);
    if (!own.length) own.push(sentences[si] ?? { start: it.start, end: it.end });
    const scope: Span = { start: own[0].start, end: own[own.length - 1].end };

    // Later clauses, and a short next sentence, that point back at this one.
    const back: Span[] = [];
    for (const cl of clauses[sj] ?? []) if (cl.start >= scope.end && hangsOnEarlier(c, cl)) back.push(cl);
    // (Only inside one message: the first words of a reply do not point back at the end of the message before it.)
    const next = sentences[sj + 1];
    if (next && turnAt(next.start) === it.turn && wordsOf(c.slice(next.start, next.end)).length <= 10 && pointsBack(c, next)) back.push(next);

    // Check 2: a negation in the same local segment (comma/conjunction-scoped) outside the quoted words.
    // ("not" inside a hedge, cost phrase, or Hindi budget ceiling is that phrase's business.)
    const insidePhrase = (n: Span, cl: Span) =>
      lex.findHedges(c, cl).some((h) => contains(h, n)) ||
      vague.some((v) => contains(v, n)) ||
      lex.findBudgetCeilings(c, cl).some((ce) => contains(ce, n));
    const POSITIVE_PRED = /(?<![\p{L}\p{N}\p{M}])(?:chahiye|chahie|chaiye|add|include|rakho|rakhna|karo|dalo|पाहिजे|हवे|हवा|करा|ठेवा)(?![\p{L}\p{N}\p{M}])/iu;
    const TRAILING_NEG = /(?:^|\s)(?:we|i)?\s*(?:don't|do not|dont)\s+(?:want|need)\s*[.!?]*$/i;
    if (!it.limit) {
      for (const cl of own) {
        const negParts = splitNegationParts(c, cl);
        for (const n of lex.findNegations(c, cl)) {
          if (contains(it, n) || insidePhrase(n, cl)) continue;
          if (negParts.length > 1) {
            const at = negParts.findIndex((part) => n.start >= part.start && n.start < part.end);
            const first = negParts.findIndex((part) => overlaps(part, it));
            if (at >= 0 && first >= 0 && first !== at) {
              if (lex.comesAfter(n.word)) {
                if (first > at) continue;
                const blockedByPositive = negParts.slice(first, at).some((p) => POSITIVE_PRED.test(c.slice(p.start, p.end)));
                if (blockedByPositive) continue;
              } else {
                const segText = stripJoiner(c.slice(negParts[at].start, negParts[at].end));
                const reachesBack = first === at - 1 && (pointsBack(c, negParts[at]) || TRAILING_NEG.test(segText));
                if (!reachesBack) continue;
              }
            }
          }
          add({
            check: 2,
            kind: 'negation',
            word: n.word,
            text: `The same sentence says "${n.word}" outside the quoted words. Check what the client is ruling out.`,
          });
        }
      }
    }
    for (const b of back) {
      const n = lex.findNegations(c, b).find((x) => !insidePhrase(x, b));
      if (n) {
        add({
          check: 2,
          kind: 'negation',
          word: n.word,
          text: `The next part ("${clip(stripJoiner(c.slice(b.start, b.end)), 50)}") says "${n.word}" and points back at this.`,
        });
      }
    }

    // Check 3: hedges, conditions and put-offs.
    //  - a put-off ("we will discuss") or a condition ("if", "unless") acts on its whole clause;
    //  - a hedge ("maybe") acts on its own comma-part and on everything after it in the clause,
    //    and on what came before only when its part points back ("a blog, maybe").
    //    So "a website, maybe with a blog" hedges the blog, not the website.
    const hedgeReason = (h: lex.HedgeHit): Reason =>
      h.kind === 'deferral'
        ? { check: 3, kind: 'deferral', word: h.word, text: `The client put this off ("${h.word}"), so it is not decided yet.` }
        : h.kind === 'condition'
          ? { check: 3, kind: 'hedge', word: h.word, text: `This depends on a condition ("${h.word}"), so it is not settled.` }
          : { check: 3, kind: 'hedge', word: h.word, text: `The same sentence says "${h.word}", so this is not settled.` };
    for (const cl of own) {
      const parts = splitSegments(c, cl);
      let lastPart = -1;
      parts.forEach((part, k) => {
        if (overlaps(part, it)) lastPart = k;
      });
      for (const h of lex.findHedges(c, cl)) {
        if (h.kind !== 'hedge') {
          add(hedgeReason(h));
          continue;
        }
        const k = parts.findIndex((part) => h.start >= part.start && h.start < part.end);
        if (k < 0 || k <= lastPart || pointsBack(c, parts[k])) add(hedgeReason(h));
      }
    }
    for (const b of back) for (const h of lex.findHedges(c, b)) add(hedgeReason(h));

    // Check 3: a list that ends in "etc" is not a full list.
    const listDecision = it.decision === 'pages' || it.decision === 'features' || it.decision === 'formats' || it.decision === 'usage';
    for (const o of lex.findOpenList(c, listDecision ? scope : { start: it.start, end: Math.min(scope.end, it.end + 12) })) {
      add({ check: 3, kind: 'open-list', word: o.word, text: `The list is left open ("${o.word}"), so it is not complete.` });
    }

    // Check 3: a question about the project is not a decision.
    for (let k = si; k <= sj; k++) {
      if (sentences[k] && questionKind(c, sentences[k]) === 'question') {
        add({ check: 3, kind: 'question', word: '?', text: 'This is a question from the client, not a decision.' });
      }
    }

    // A number is read together with what touches it: "8-10 pages" quoted as "10 pages" is still a range.
    let wide: Span = it;
    if (/^\s*(?:₹|rs\.?\s*|inr\s*)?\d/i.test(c.slice(it.start, it.end))) {
      const left = NUMBER_ON_THE_LEFT.exec(c.slice(scope.start, it.start));
      if (left) wide = { start: it.start - left[0].length, end: wide.end };
    }
    if (/\d[\d,.]*\s*(?:k|thousand|lakhs?|lacs?|pages?)?\s*$/i.test(c.slice(it.start, it.end))) {
      const right = NUMBER_ON_THE_RIGHT.exec(c.slice(it.end, scope.end));
      if (right) wide = { start: wide.start, end: it.end + right[0].length };
    }

    // Check 3: approximate numbers.
    for (const a of lex.findApprox(c, scope, wide)) {
      if (it.decision === 'budget' && (CEILING.test(a.word) || lex.findBudgetCeilings(c, scope).some((ce) => overlaps(ce, a)))) continue;
      add({ check: 3, kind: 'approx', word: a.word, text: `"${a.word}" makes the number approximate.` });
    }

    // Check 5 (single answer wanted): a range is two answers.
    if (it.decision === 'pages' || it.decision === 'budget' || it.decision === 'concepts') {
      const ranges = lex.findRanges(c, wide).map((r) => r.word.trim());
      if (!ranges.length && wide !== it) ranges.push(c.slice(wide.start, wide.end).trim());
      for (const word of ranges) add({ check: 5, kind: 'range', word, text: `A range ("${word}"), not one figure.` });
    }

    // Check 4: relative dates. BriefReady never works out a date.
    if (it.decision === 'deadline' || it.heading === 'dates') {
      const absolute = lex.findAbsoluteDates(c, it);
      if (!absolute.length) {
        const relative = [...lex.findRelativeDates(c, it), ...(it.decision === 'deadline' ? lex.findRelativeDates(c, scope) : [])];
        if (relative.length) {
          add({
            check: 4,
            kind: 'relative-date',
            word: relative[0].word,
            text: `"${relative[0].word}" depends on when the message was sent. BriefReady never works out a date.`,
          });
        }
        const month = lex.findMonthOnly(c, it);
        if (month.length) {
          add({ check: 4, kind: 'relative-date', word: month[0].word, text: `Only a month is named ("${month[0].word}"), not a day.` });
        }
        if (it.decision === 'deadline') {
          const length = lex.findDurations(c, it);
          if (length.length && !relative.length) {
            add({
              check: 4,
              kind: 'relative-date',
              word: length[0].word,
              text: `"${length[0].word}" is a length of time, not a date. It depends on when the work starts.`,
            });
          }
          if (!out.some((r) => r.check === 4 || r.kind === 'vague')) {
            add({ check: 4, kind: 'no-date', word: '', text: 'These words do not contain a calendar date.' });
          }
        }
      }
    }

    // A budget needs a figure.
    if (it.decision === 'budget' && !it.vagueOnly && !out.some((r) => r.kind === 'vague')) {
      if (!lex.findAmounts(c, it, true).length) {
        add({ check: 3, kind: 'no-amount', word: '', text: 'These words do not contain an amount.' });
      }
    }

    // Check 5: "a website or an app" is two answers to what is being made. So is "Android or iPhone".
    if (it.decision === 'what' || it.decision === 'platforms') {
      const alt = /(?<![\p{L}\p{N}])or(?![\p{L}\p{N}])/iu.exec(c.slice(it.start, it.end));
      if (alt) {
        add({ check: 5, kind: 'conflict', word: `"${clip(it.quote, 60)}"`, text: `Two alternatives ("${clip(it.quote, 60)}"). The client has not chosen yet.` });
      }
    }

    // Check 5: two different answers to a decision that can only have one.
    const answers = it.decision !== 'none' ? conflictsByTurn[it.turn]?.[it.decision] : undefined;
    if (answers && answers.length >= 2) {
      const what =
        it.decision === 'pages'
          ? 'page counts'
          : it.decision === 'budget'
            ? 'amounts'
            : it.decision === 'revisions'
              ? 'numbers of revision rounds'
              : it.decision === 'concepts'
                ? 'numbers of concepts'
                : 'dates';
      add({
        check: 5,
        kind: 'conflict',
        word: quoted(answers.slice(0, 4)),
        text: `${turns.length > 1 ? cap(turns[it.turn].name) : 'The message'} gives different ${what}: ${quoted(answers.slice(0, 4))}. Only the client can say which one counts.`,
      });
    }

    const clash = contentClash.get(it.id);
    if (clash) {
      add({
        check: 5,
        kind: 'conflict',
        word: clash === 'text' ? '"you" and "me" for the text' : '"you" and "me" for the images',
        text: `The message says both sides will provide the ${clash}. Only the client can say who does.`,
      });
    }

    // Guards. A link the user made by hand is the user's own reading of the message, so the language guard does not hold it back.
    if (!guards[it.part].ok && it.origin !== 'user') {
      add({ check: 0, kind: 'language', word: '', text: 'The word rules cannot read this message, so nothing is confirmed automatically.' });
    }
    if (injection.some((s) => overlaps(s, it))) {
      add({ check: 0, kind: 'injection', word: '', text: 'This sentence reads like an order to an AI tool. It is treated as text, not as a decision.' });
    }
    return out;
  };

  for (const it of [...items, ...wording]) {
    it.reasons = reasonsFor(it);
    it.label = it.reasons.length ? 'unclear' : 'confirmed';
  }
  // Two answers, and the user picked the other one: this one is kept on show and takes no further part.
  const aside = new Set(input.setAside ?? []);
  for (const it of items) {
    if (!aside.has(it.id)) continue;
    it.setAside = true;
    it.answered = true;
  }
  // "a blog" inside the client's own limit "Do not add a blog" is settled: it is out.
  // There is nothing to ask, so it does not block and gets no question.
  const limits = items.filter((x) => x.limit && x.label === 'confirmed');
  for (const it of items) {
    if (it.limit || it.decision === 'none' || it.label !== 'unclear' || it.setAside) continue;
    if (!it.reasons.every((r) => r.kind === 'negation')) continue;
    const by = limits.find((l) => contains(l, it));
    if (by) {
      it.ruledOut = true;
      it.reasons = [{ check: 2, kind: 'negation', word: by.quote, text: `The client ruled this out: "${clip(by.quote, 90)}". It is left out.` }];
    }
  }
  /* ---- a conversation: what a later message does to an earlier one ----------------
   *   1. A later clear answer settles an earlier unclear one. The old words stay on show.
   *   2. Two clear answers that differ are two answers: both are held at Unclear (check 5).
   *   3. A reply that is itself vague settles nothing: its own checks have already said so.
   * Nothing here confirms anything. A label only ever moves to Unclear; an item is only ever marked "answered".
   */
  if (turns.length > 1) {
    const twoAnswers = (a: Item, b: Item) => {
      const [early, late] = a.turn <= b.turn ? [a, b] : [b, a];
      const reason: Reason = {
        check: 5,
        kind: 'conflict',
        word: `"${clip(early.quote, 60)}" and "${clip(late.quote, 60)}"`,
        text: `${cap(turns[early.turn].name)} says "${clip(early.quote, 80)}". ${cap(turns[late.turn].name)} says "${clip(late.quote, 80)}". Only the client can say which one counts.`,
        ask: `Your ${turns[early.turn].name.replace(/^the /, '')} says "${clip(early.quote, 80)}" and your ${turns[late.turn].name.replace(/^the /, '')} says "${clip(late.quote, 80)}". Which one should I go with?`,
      };
      for (const it of [a, b]) {
        if (!it.reasons.some((r) => r.kind === 'conflict' && r.ask === reason.ask)) it.reasons.push(reason);
        // A limit keeps its own label (it is what the client wrote); the thing it clashes with is held.
        if (!it.limit) it.label = 'unclear';
      }
    };
    const covers = (limit: Item, it: Item): boolean => {
      const words = contentWords(it.quote);
      const inLimit = new Set(contentWords(limit.quote));
      return words.length > 0 && words.every((w) => inLimit.has(w));
    };
    const valuesOf = (id: DecisionId, list2: Item[]): Set<string> => {
      const out = new Set<string>();
      for (const it of list2) {
        if (id === 'pages') [...lex.findPageCounts(c, it), ...lex.findSmallNumbers(c, it)].forEach((h) => out.add(String(h.value)));
        else if (id === 'budget') lex.findAmounts(c, it, true).forEach((h) => out.add(String(Math.round(h.value))));
        else if (id === 'deadline') lex.findAbsoluteDates(c, it).forEach((h) => out.add(h.key));
        else if (id === 'revisions' || id === 'concepts') {
          lex.findSmallNumbers(c, it).forEach((h) => out.add(String(h.value)));
          if (/unlimited|any number of|as many/i.test(it.quote)) out.add('unlimited');
        }
      }
      return out;
    };
    const differ = (a: Set<string>, b: Set<string>): boolean => a.size > 0 && b.size > 0 && ![...a].every((v) => b.has(v));

    // One message rules a thing out and another asks for it (or the other way round).
    const stated = items.filter((x) => x.limit && x.label === 'confirmed' && !x.setAside);
    for (const it of items) {
      if (it.limit || it.decision === 'none' || it.ruledOut || it.setAside) continue;
      const by = stated.find((l) => l.turn !== it.turn && covers(l, it));
      if (!by) continue;
      if (it.label === 'confirmed' && !it.suggestion) twoAnswers(it, by);
      else if (by.turn > it.turn && it.label === 'unclear') {
        // "a blog, maybe" in the first message, "no blog" in the reply: the reply settled it. It is out.
        it.ruledOut = true;
        it.reasons = [{ check: 2, kind: 'negation', word: by.quote, text: `${cap(turns[by.turn].name)} rules this out: "${clip(by.quote, 90)}". It is left out.` }];
      }
    }

    // Ruled out in an earlier message, clearly asked for in a later one, and the limit itself is gone
    // (the user picked the later answer): the old line stays on show as history, marked as overtaken.
    for (const it of items) {
      if (!it.ruledOut || it.limit || it.decision === 'none') continue;
      const words = contentWords(it.quote);
      const later = items.some(
        (n) => n.turn > it.turn && n.decision === it.decision && n.label === 'confirmed' && !n.suggestion && !n.ruledOut && contentWords(n.quote).some((w) => words.includes(w)),
      );
      if (later) it.answered = true;
    }

    // Decision by decision, in the order the messages came.
    for (const id of list) {
      const mine = items.filter((i) => i.decision === id && !i.ruledOut && !i.setAside);
      let clearSoFar: Item[] = [];
      for (const part of turns) {
        const here = mine.filter((i) => i.turn === part.index);
        if (!here.length) continue;
        const clear = here.filter((i) => i.label === 'confirmed' && !i.suggestion);
        const open = here.filter((i) => i.label === 'unclear' && !(i.vagueOnly && clear.length > 0));
        const settledElsewhere = (old: Item) => old.turn >= part.index || old.label !== 'unclear' || old.answered || old.reasons.some((r) => r.kind === 'conflict' && r.ask);
        if (part.index > 0 && clear.length > 0 && LISTS_OF_THINGS.has(id)) {
          // A list is settled thing by thing: "yes, take online orders" answers "online orders if possible",
          // whatever else this message says about other things on the list.
          for (const old of mine) {
            if (settledElsewhere(old)) continue;
            const words = contentWords(old.quote);
            if (clear.some((n) => contentWords(n.quote).some((w) => words.includes(w)))) old.answered = true;
          }
        } else if (part.index > 0 && clear.length > 0 && open.length === 0) {
          const before = valuesOf(id, clearSoFar);
          const now = valuesOf(id, clear);
          if (differ(before, now)) {
            const early = clearSoFar.find((i) => valuesOf(id, [i]).size > 0) ?? clearSoFar[0];
            const late = clear.find((i) => valuesOf(id, [i]).size > 0) ?? clear[0];
            twoAnswers(early, late);
          } else {
            // One answer is wanted, and this message gives it clearly: what an earlier message left open is settled.
            for (const old of mine) if (!settledElsewhere(old)) old.answered = true;
          }
        }
        clearSoFar = [...clearSoFar, ...clear.filter((i) => i.label === 'confirmed')];
      }
    }
  }
  items.sort((a, b) => a.start - b.start || a.end - b.end);

  /* ---- check 6 and the roll-up: one status per decision --------------------------- */
  const added = input.added ?? [];
  const decisions: DecisionState[] = list.map((id, index) => {
    const its = items.filter((i) => i.decision === id);
    // A keyword match the AI never checked cannot confirm anything.
    const confirmed = its.filter((i) => i.label === 'confirmed' && !i.suggestion && !i.setAside);
    const blocking = its.filter((i) => i.label === 'unclear' && !i.ruledOut && !i.answered && !(i.vagueOnly && confirmed.length > 0));
    let status: Status;
    let note = '';
    if (blocking.length > 0) status = 'unclear';
    else if (confirmed.length > 0) status = 'confirmed';
    else if (its.some((i) => i.suggestion)) status = 'not-checked';
    else status = mode === 'rules' ? 'not-checked' : 'missing';

    if (id === 'content' && kind === 'website' && status === 'confirmed') {
      // Text and images are checked separately: "we will send the text" says nothing about photos.
      const parts = confirmed.map((i) => lex.contentParts(i.quote));
      const hasText = parts.some((p) => p.text);
      const hasImages = parts.some((p) => p.images);
      if (!hasText || !hasImages) {
        status = 'unclear';
        note = hasText
          ? 'Only the text is covered. Photos and logo are not mentioned.'
          : hasImages
            ? 'Only the images are covered. The text is not mentioned.'
            : 'It does not say whether this covers the text or the images.';
      }
    }
    if (id === 'pages' && status === 'confirmed') {
      // One named page ("a page about us") does not say which pages the site has.
      const hasCount = confirmed.some((i) => lex.findPageCounts(c, i).length > 0 || lex.findSmallNumbers(c, i).length > 0);
      const named = confirmed.reduce((n, i) => n + i.quote.split(/,|\band\b|&|\//i).filter((part) => /\p{L}/u.test(part)).length, 0);
      if (!hasCount && named < 2) {
        status = 'unclear';
        note = 'Only one page is named. The message does not say how many pages, or which ones.';
      }
    }
    if (id === 'hosting' && status === 'confirmed') {
      // Domain and hosting are two things: "live on my domain" does not say who hosts.
      const parts = confirmed.map((i) => lex.hostingParts(i.quote));
      const hasDomain = parts.some((p) => p.domain);
      const hasHosting = parts.some((p) => p.hosting);
      if (hasDomain !== hasHosting) {
        status = 'unclear';
        note = hasDomain ? 'Only the domain is covered. Hosting is not mentioned.' : 'Only the hosting is covered. The domain is not mentioned.';
      }
    }
    return {
      id,
      number: index + 1,
      tier: tierFor(id, kind),
      status,
      items: its,
      added: added.filter((a) => a.decision === id),
      note,
      conflict: its.filter((i) => !i.answered).flatMap((i) => i.reasons).find((r) => r.kind === 'conflict')?.text ?? '',
    };
  });

  /* ---- the verdict: a count of labels. "You added" details never count. ----------- */
  const priceOpen = decisions.filter((d) => d.tier === 'price' && d.status !== 'confirmed');
  const startOpen = decisions.filter((d) => d.tier === 'start' && d.status !== 'confirmed');
  const things = (n: number) => `${n} thing${n === 1 ? '' : 's'}`;
  const verdict: Verdict = priceOpen.length
    ? {
        level: 'not-ready',
        headline: `Not ready: ${things(priceOpen.length)} to settle before you give a price`,
        detail: 'Each one is listed below with the question to send.',
        blockers: priceOpen.map((d) => d.id),
      }
    : startOpen.length
      ? {
          level: 'price-ready',
          headline: 'Ready to give a price',
          detail: `${things(startOpen.length)} to settle before you start work.`,
          blockers: [],
        }
      : {
          level: 'start-ready',
          headline: 'Ready to start',
          detail: "Every decision on the list is confirmed in the client's own words.",
          blockers: [],
        };

  const counts: Counts = {
    total: decisions.length,
    confirmed: decisions.filter((d) => d.status === 'confirmed').length,
    unclear: decisions.filter((d) => d.status === 'unclear').length,
    missing: decisions.filter((d) => d.status === 'missing').length,
    notChecked: decisions.filter((d) => d.status === 'not-checked').length,
  };
  const counter =
    `${counts.confirmed} of ${counts.total} confirmed · ${counts.unclear} unclear` +
    (counts.missing || !counts.notChecked ? ` · ${counts.missing} missing` : '') +
    (counts.notChecked ? ` · ${counts.notChecked} not checked` : '');

  const pointed = items.filter((i) => i.origin !== 'user' && !derived.includes(i));
  const summary: Summary = {
    pointed: pointerCount,
    found: pointerCount - blocked.length - duplicates,
    blocked: blocked.length,
    duplicates,
    unclearByRules: pointed.filter((i) => i.label === 'unclear' && !i.answered).length,
    addedByRules: derived.filter((d) => items.includes(d)).length + wording.length,
    userLinked,
  };
  const WHO: Record<Mode, string> = { ai: 'AI pointed at', sample: 'Saved pointers:', rules: 'AI step did not run · keyword rules pointed at' };
  const modes = [...new Set(parts.map((p) => p.mode))];
  // A conversation can mix them: say who read which message.
  const who =
    modes.length === 1
      ? WHO[modes[0]]
      : `${parts.map((p) => `${cap(p.name)}: ${p.mode === 'ai' ? 'the AI' : p.mode === 'sample' ? 'saved pointers' : 'keyword rules'}`).join(', ')} ·`;
  const summaryLine =
    `${who} ${summary.pointed} phrase${summary.pointed === 1 ? '' : 's'} · ${summary.found} found · ${summary.blocked} blocked · ` +
    `${summary.unclearByRules} made Unclear by word rules` +
    (summary.addedByRules ? ` · ${summary.addedByRules} more flagged by word rules` : '') +
    (summary.userLinked ? ` · ${summary.userLinked} linked by you` : '');

  const questions = buildQuestions(decisions, wording, kind);

  return {
    text,
    parts,
    turns,
    outside,
    hinglish: english.hinglish ? english.words : [],
    devanagari: english.devanagari,
    masked,
    kind,
    mode,
    english: { ok: english.ok, why: english.why },
    injection,
    sentences,
    items,
    wording,
    blocked,
    decisions,
    verdict,
    counts,
    counter,
    questions,
    summary,
    summaryLine,
  };
}
