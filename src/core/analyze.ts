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
  Item, Mode, Origin, Pointer, Reason, Span, Status, Summary, UserLink, Verdict,
} from './types';
import { canon, clip, contains, findQuote, normalise, overlaps, splitClauses, splitSegments, splitSentences, stripJoiner, wordsOf } from './text';
import * as lex from './lexicon';
import { findInjection, findPrivateSpans, languageGuard, maskText, type MaskSpan } from './guards';
import { DECISIONS, DECISION_IDS, HEADINGS, detectKind, headingFor, listFor } from './catalog';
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
}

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
  const words = wordsOf(t);
  return words.length > 0 && words.length <= 6 && words.every((w) => ELLIPTICAL.has(w));
}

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
  if (!marked && !INVERTED.test(body)) return 'none';
  return REQUEST.test(body) ? 'request' : 'question';
}

/* ------------------------------------------------------------------ the engine */

const HOME: Partial<Record<lex.VagueKind, DecisionId>> = { style: 'design', speed: 'deadline', cost: 'budget', featureset: 'features' };

/** A clause in which the client rules something out: "Do not add a blog", "No animations please". */
const LIMIT_CLAUSE =
  /^(?:(?:and|also|please|but|so)\s+)*(?:(?:i|we)\s+)?(?:(?:do not|don't|dont|never)\s+(?:want|need|add|include|use|make|put|have|require|show|build|create|do)\b|no\s+(?!problem|rush|hurry|worries|issue|issues|idea|doubt|need to|thanks|thank|one\b|longer)|without\s+|avoid\s+|skip\s+)/i;

/** The other common way to rule something out: "online payment is not needed". */
const LIMIT_TAIL = /(?<![\p{L}])(?:(?:is|are|was|were)\s+)?not\s+(?:needed|required|necessary|wanted)(?![\p{L}])/iu;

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
  const text = input.text ?? '';
  const c = canon(text);
  const mode = input.mode;
  const privateSpans: MaskSpan[] = [
    ...findPrivateSpans(text),
    ...(input.hidden ?? []).map((h) => ({ start: h.start, end: h.end, kind: 'hidden' as const })),
  ];
  const masked = maskText(text, privateSpans);
  const hay = normalise(masked);
  const sentences = splitSentences(c);
  const clauses = sentences.map((s) => splitClauses(c, s));
  const english = languageGuard(text);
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
      ...extra,
    };
  };

  /* ---- check 1: the quote must exist --------------------------------------------- */
  let items: Item[] = [];
  const blocked: Blocked[] = [];
  let duplicates = 0;
  const pointers = sanitisePointers(input.pointers);
  const pointerOrigin: Origin = mode === 'rules' ? 'rule' : 'ai';
  for (const p of pointers) {
    const q = p.quote.trim();
    if (!q) {
      blocked.push({ pointer: p, why: 'empty', origin: pointerOrigin });
      continue;
    }
    if (q.length > 400) {
      blocked.push({ pointer: p, why: 'too-long', origin: pointerOrigin });
      continue;
    }
    const hits = findQuote(hay, q);
    if (!hits.length) {
      blocked.push({ pointer: p, why: 'not-found', origin: pointerOrigin });
      continue;
    }
    const free = hits.find((h) => !items.some((it) => it.decision === p.decision && overlaps(it, h)));
    if (!free) {
      duplicates++;
      continue;
    }
    const it = make(p.decision, p.heading, free, pointerOrigin, { suggestion: mode === 'rules' });
    if (it) items.push(it);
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

  const kind = input.kind ?? detectKind(c, items.map((i) => i.decision));
  const list = listFor(kind);

  /* ---- a negation INSIDE the quote: a stated limit, or a negative statement ------- */
  for (const it of items) {
    const neg = lex.findNegations(c, it);
    if (!neg.length) continue;
    const wordsBefore = wordsOf(c.slice(it.start, neg[0].start)).length;
    const listLike = it.decision === 'none' || it.decision === 'what' || it.decision === 'pages' || it.decision === 'features';
    if (listLike && wordsBefore <= 2) {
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
      const raw = c.slice(cl.start, cl.end);
      const body = stripJoiner(raw);
      // "but we don't want it now" points back at something else; it is not a limit on its own.
      if (!(LIMIT_CLAUSE.test(body) || LIMIT_TAIL.test(body)) || pointsBack(c, cl)) continue;
      const end = cl.start + raw.replace(/[\s.!?;:,]+$/, '').length;
      const span = { start: cl.start + (raw.length - body.length), end };
      if (items.some((x) => x.limit && overlaps(x, span))) continue;
      const lim = make('none', 'constraints', span, 'rule', { limit: true });
      if (lim) derived.push(lim);
    }
  });
  items.push(...derived);

  /* ---- check 3, part 1: vague words (run on the WHOLE message, not just on pointers) */
  const vague = lex.findVague(c, whole);
  const flagged: Item[] = [];
  let wording: Item[] = [];
  for (const hit of vague) {
    const hosts = items.filter((it) => contains(it, hit));
    const home = HOME[hit.kind];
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

  /* ---- check 5 groundwork: more than one answer anywhere in the message ----------- */
  const pageItems = items.filter((it) => it.decision === 'pages');
  const pageCounts = [
    ...lex.findPageCounts(c, whole),
    ...pageItems.flatMap((it) => lex.findSmallNumbers(c, it)),
  ];
  // Every date and every amount in the message counts as a competing answer, unless the nearest
  // cue word before it says it is about something else ("webinar on 20 December", "an advance of
  // Rs 5,000"). No cue at all means it counts: when in doubt, the cautious reading wins.
  const lastMatch = (re: RegExp, t: string): number => {
    let at = -1;
    for (const m of t.matchAll(new RegExp(re.source, 'giu'))) at = m.index ?? at;
    return at;
  };
  const competing = <T extends Span>(mine: RegExp, other: RegExp, find: (span: Span) => T[]): T[] =>
    clauses.flat().flatMap((cl) =>
      find(cl).filter((hit) => {
        const before = c.slice(cl.start, hit.start);
        const elsewhere = lastMatch(other, before);
        return elsewhere < 0 || lastMatch(mine, before) > elsewhere;
      }),
    );
  const amountHits = [
    ...competing(BUDGET_CUE, OTHER_MONEY_CUE, (cl) => lex.findAmounts(c, cl)),
    ...items.filter((it) => it.decision === 'budget').flatMap((it) => lex.findAmounts(c, it, true)),
  ];
  const dateHits = [
    ...competing(DEADLINE_CUE, EVENT_CUE, (cl) => lex.findAbsoluteDates(c, cl)),
    ...items.filter((it) => it.decision === 'deadline').flatMap((it) => lex.findAbsoluteDates(c, it)),
  ];
  const distinct = <T extends { word: string }>(hits: T[], key: (h: T) => string): string[] => {
    const byKey = new Map<string, string>();
    for (const h of hits) if (!byKey.has(key(h))) byKey.set(key(h), h.word.trim().replace(/[.,]+$/, ''));
    return [...byKey.values()];
  };
  const revisionRounds = items
    .filter((it) => it.decision === 'revisions')
    .flatMap((it) => [
      ...lex.findSmallNumbers(c, it).map((h) => ({ word: h.word, key: String(h.value) })),
      ...(/unlimited|any number of|as many/i.test(it.quote) ? [{ word: 'unlimited', key: 'unlimited' }] : []),
    ]);
  const conflicts: Partial<Record<DecisionId, string[]>> = {
    pages: distinct(pageCounts, (h) => String(h.value)),
    budget: distinct(amountHits, (h) => String(Math.round(h.value))),
    deadline: distinct(dateHits, (h) => h.key),
    revisions: distinct(revisionRounds, (h) => h.key),
  };
  // "A 5 page website. Home, About, Menu, Gallery, Contact and Blog." names six pages, not five.
  // More names than the stated count is a contradiction. Fewer may just be a partial list.
  if (conflicts.pages?.length === 1 && pageCounts.length) {
    const named = lex.longestNameList(text);
    if (named >= 3 && named > pageCounts[0].value) conflicts.pages.push(`${named} page names`);
  }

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
    const next = sentences[sj + 1];
    if (next && wordsOf(c.slice(next.start, next.end)).length <= 10 && pointsBack(c, next)) back.push(next);

    // Check 2: a negation in the same clause but outside the quoted words.
    // ("not" inside a hedge or cost phrase, as in "if it is not too costly", is that phrase's business.)
    const insidePhrase = (n: Span, cl: Span) =>
      lex.findHedges(c, cl).some((h) => contains(h, n)) || vague.some((v) => contains(v, n));
    if (!it.limit) {
      for (const cl of own) {
        for (const n of lex.findNegations(c, cl)) {
          if (contains(it, n) || insidePhrase(n, cl)) continue;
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
    const listDecision = it.decision === 'pages' || it.decision === 'features';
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
      if (it.decision === 'budget' && CEILING.test(a.word)) continue;
      add({ check: 3, kind: 'approx', word: a.word, text: `"${a.word}" makes the number approximate.` });
    }

    // Check 5 (single answer wanted): a range is two answers.
    if (it.decision === 'pages' || it.decision === 'budget') {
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

    // Check 5: "a website or an app" is two answers to what is being made.
    if (it.decision === 'what') {
      const alt = /(?<![\p{L}\p{N}])or(?![\p{L}\p{N}])/iu.exec(c.slice(it.start, it.end));
      if (alt) {
        add({ check: 5, kind: 'conflict', word: `"${clip(it.quote, 60)}"`, text: `Two alternatives ("${clip(it.quote, 60)}"). The client has not chosen yet.` });
      }
    }

    // Check 5: two different answers to a decision that can only have one.
    const answers = it.decision !== 'none' ? conflicts[it.decision] : undefined;
    if (answers && answers.length >= 2) {
      const what =
        it.decision === 'pages' ? 'page counts' : it.decision === 'budget' ? 'amounts' : it.decision === 'revisions' ? 'numbers of revision rounds' : 'dates';
      add({
        check: 5,
        kind: 'conflict',
        word: quoted(answers.slice(0, 4)),
        text: `The message gives different ${what}: ${quoted(answers.slice(0, 4))}. Only the client can say which one counts.`,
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
    if (!english.ok && it.origin !== 'user') {
      add({ check: 0, kind: 'language', word: '', text: 'The message is not mostly English, so nothing is confirmed automatically.' });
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
  // "a blog" inside the client's own limit "Do not add a blog" is settled: it is out.
  // There is nothing to ask, so it does not block and gets no question.
  const limits = items.filter((x) => x.limit && x.label === 'confirmed');
  for (const it of items) {
    if (it.limit || it.decision === 'none' || it.label !== 'unclear') continue;
    if (!it.reasons.every((r) => r.kind === 'negation')) continue;
    const by = limits.find((l) => contains(l, it));
    if (by) {
      it.ruledOut = true;
      it.reasons = [{ check: 2, kind: 'negation', word: by.quote, text: `The client ruled this out: "${clip(by.quote, 90)}". It is left out.` }];
    }
  }
  items.sort((a, b) => a.start - b.start || a.end - b.end);

  /* ---- check 6 and the roll-up: one status per decision --------------------------- */
  const added = input.added ?? [];
  const decisions: DecisionState[] = list.map((id, index) => {
    const its = items.filter((i) => i.decision === id);
    // A keyword match the AI never checked cannot confirm anything.
    const confirmed = its.filter((i) => i.label === 'confirmed' && !i.suggestion);
    const blocking = its.filter((i) => i.label === 'unclear' && !i.ruledOut && !(i.vagueOnly && confirmed.length > 0));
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
      tier: kind === 'general' ? (id === 'budget' ? 'start' : 'price') : DECISIONS[id].tier,
      status,
      items: its,
      added: added.filter((a) => a.decision === id),
      note,
      conflict: its.flatMap((i) => i.reasons).find((r) => r.kind === 'conflict')?.text ?? '',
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
    pointed: pointers.length,
    found: pointers.length - blocked.length - duplicates,
    blocked: blocked.length,
    duplicates,
    unclearByRules: pointed.filter((i) => i.label === 'unclear').length,
    addedByRules: derived.filter((d) => items.includes(d)).length + wording.length,
    userLinked,
  };
  const who = mode === 'ai' ? 'AI pointed at' : mode === 'sample' ? 'Saved pointers:' : 'AI step did not run · keyword rules pointed at';
  const summaryLine =
    `${who} ${summary.pointed} phrase${summary.pointed === 1 ? '' : 's'} · ${summary.found} found · ${summary.blocked} blocked · ` +
    `${summary.unclearByRules} made Unclear by word rules` +
    (summary.addedByRules ? ` · ${summary.addedByRules} more flagged by word rules` : '') +
    (summary.userLinked ? ` · ${summary.userLinked} linked by you` : '');

  const questions = buildQuestions(decisions, wording, kind);

  return {
    text,
    masked,
    kind,
    mode,
    english,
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
