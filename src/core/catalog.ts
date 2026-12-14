/**
 * The fixed checklists. "Missing" is decided by code against these lists,
 * never by the AI: if nothing in the message points at a decision, it is missing.
 *
 * There are four lists: a website (ten decisions), a mobile app (ten), logo and
 * branding work (ten), and a general list of five for everything else.
 */
import type { ChecklistKind, DecisionId, DecisionSlot, Heading } from './types';

/** What the screen and the questions say about one decision. */
export interface DecisionText {
  name: string;
  /** Why an open decision matters. One line, shown on blockers. */
  why: string;
  /** The question when nothing was said. */
  ask: string;
  /** The question when a number or date was only approximate. */
  askExact?: string;
  /** The FORM of the answer wanted. Never a suggested answer. */
  hint: string;
}

export interface DecisionInfo extends DecisionText {
  /** On the website list: before a price (the first six) or before starting work (the last four). */
  tier: 'price' | 'start';
  heading: Heading;
  /** Wording that changes with the kind of job. */
  per?: Partial<Record<ChecklistKind, Partial<DecisionText>>>;
}

export const DECISIONS: Record<DecisionId, DecisionInfo> = {
  what: {
    name: 'What is being made',
    tier: 'price',
    heading: 'deliverables',
    why: 'You cannot price a job until you know what is being built.',
    ask: 'What exactly do you need made?',
    hint: 'one line',
    per: {
      app: { ask: 'In one line, what should the app do?' },
      brand: {
        name: 'What is included',
        why: 'A logo alone and a full brand kit are very different amounts of work.',
        ask: 'What exactly do you need: only a logo, or also colours, fonts, a visiting card or other items?',
        hint: 'a list',
      },
    },
  },
  pages: {
    name: 'Pages',
    tier: 'price',
    heading: 'deliverables',
    why: 'The number of pages drives most of the design and build time.',
    ask: 'Which pages should the website have?',
    askExact: 'How many pages exactly, and which ones?',
    hint: 'a list of page names',
  },
  features: {
    name: 'Features',
    tier: 'price',
    heading: 'features',
    why: 'Each feature (a form, orders, payments) adds build time and cost.',
    ask: 'What should visitors be able to do on it?',
    hint: 'a list',
    per: {
      app: {
        name: 'Screens and features',
        why: 'Each screen and feature (orders, payments, notifications) adds build time and cost.',
        ask: 'Which screens should the app have, and what should people be able to do in it?',
      },
    },
  },
  content: {
    name: 'Who provides the content',
    tier: 'price',
    heading: 'responsibilities',
    why: 'If you have to write the text or find the photos, that is extra work to price.',
    ask: 'Who will provide the text, photos and logo?',
    hint: 'you or me, for the text and for the images',
    per: {
      app: { ask: 'Who will provide the text, images, icons and logo for the app?', hint: 'you or me' },
      general: { name: 'Who provides the materials', ask: 'Who will provide the material I need (text, images, files)?' },
    },
  },
  deadline: {
    name: 'Deadline',
    tier: 'price',
    heading: 'dates',
    why: 'A rush job costs more, and you need a date to plan against.',
    ask: 'What date do you need it live by?',
    askExact: 'Which calendar date is that?',
    hint: 'a calendar date',
    per: {
      app: { ask: 'What date do you need the app ready by?' },
      brand: { ask: 'What date do you need the final files by?' },
      general: { ask: 'What date do you need it by?' },
    },
  },
  done: {
    name: 'Definition of done',
    tier: 'price',
    heading: 'deliverables',
    why: 'Without an agreed finish line, the job can keep growing.',
    ask: 'What must be working for you to call it finished?',
    hint: 'a short list',
  },
  budget: {
    name: 'Budget',
    tier: 'start',
    heading: 'constraints',
    why: 'Knowing the budget tells you what to offer and what to leave out.',
    ask: 'What budget have you set aside for this?',
    askExact: 'What is the exact budget figure?',
    hint: 'an amount',
  },
  design: {
    name: 'Design references',
    tier: 'start',
    heading: 'constraints',
    why: 'A reference saves rounds of guesswork about the look.',
    ask: 'Can you share two or three websites whose look you like?',
    hint: 'two or three links',
    per: {
      app: { ask: 'Can you share two or three apps whose look you like?', hint: 'two or three app names or links' },
      brand: {
        name: 'Style and references',
        ask: 'Can you share two or three logos you like, and any colours to use or avoid?',
        hint: 'two or three examples',
      },
    },
  },
  revisions: {
    name: 'Revisions',
    tier: 'start',
    heading: 'constraints',
    why: 'Unlimited changes can eat the whole profit of a job.',
    ask: 'How many rounds of changes should the price include?',
    hint: 'a number',
    per: {
      brand: { name: 'Revision rounds', ask: 'How many rounds of changes on the chosen design should the price include?' },
    },
  },
  hosting: {
    name: 'Hosting and domain',
    tier: 'start',
    heading: 'responsibilities',
    why: 'Someone has to buy and renew the domain and the hosting.',
    ask: 'Do you already have a domain name and hosting, or should I arrange them?',
    hint: 'yes or no for each',
  },

  /* ---- a mobile app ---- */
  platforms: {
    name: 'Platforms',
    tier: 'price',
    heading: 'deliverables',
    why: 'Android and iPhone are two builds and two rounds of testing. One or both changes the price.',
    ask: 'Should the app run on Android, on iPhone, or on both?',
    hint: 'Android, iPhone or both',
  },
  accounts: {
    name: 'Sign-in and accounts',
    tier: 'price',
    heading: 'features',
    why: 'Sign-in, user accounts and different kinds of user decide how much is built behind the screens.',
    ask: 'Do people need to sign in? If yes, how (phone number, email, Google), and are there different kinds of user?',
    hint: 'yes or no, and how',
  },
  publishing: {
    name: 'App store publishing',
    tier: 'start',
    heading: 'responsibilities',
    why: 'Someone has to own the Play Store and App Store accounts, pay their fees and submit the app.',
    ask: 'Who will publish the app on the Play Store and the App Store, and on whose developer accounts?',
    hint: 'you or me, for each store',
  },
  support: {
    name: 'Changes and support after launch',
    tier: 'start',
    heading: 'constraints',
    why: 'An app needs fixes and updates after launch. Unpaid support can eat the profit of the job.',
    ask: 'How many rounds of changes are included, and do you want support after the app is live?',
    hint: 'a number, and yes or no',
  },

  /* ---- logo and branding ---- */
  usage: {
    name: 'Where it will be used',
    tier: 'price',
    heading: 'deliverables',
    why: 'A shop board, packaging and an app icon each need their own version and size of the logo.',
    ask: 'Where will the logo be used (shop board, packaging, website, social media, print)?',
    hint: 'a list',
  },
  concepts: {
    name: 'Number of concepts',
    tier: 'price',
    heading: 'deliverables',
    why: 'Each first design option is separate work, so the number of options drives the price.',
    ask: 'How many first design options (concepts) do you want to choose from?',
    askExact: 'How many concepts exactly?',
    hint: 'a number',
  },
  rights: {
    name: 'Ownership and rights',
    tier: 'price',
    heading: 'responsibilities',
    why: 'Handing over full ownership is priced differently from a right to use, and it decides who keeps the source files.',
    ask: 'Will you own the final logo fully, with the editable source files, or only have the right to use it?',
    hint: 'full ownership, or right to use',
  },
  nametext: {
    name: 'Name and tagline',
    tier: 'start',
    heading: 'deliverables',
    why: 'The exact name and tagline are drawn into the logo. A spelling change later means redoing it.',
    ask: 'What is the exact name, and the tagline if any, that the logo should show?',
    hint: 'the exact spelling',
  },
  formats: {
    name: 'File formats',
    tier: 'start',
    heading: 'deliverables',
    why: 'Print needs vector files (SVG, PDF or AI) and screens need PNG. Asking later means exporting everything again.',
    ask: 'Which file formats do you need (PNG, SVG, PDF, the editable source file)?',
    hint: 'a list of formats',
  },
};

/** Before giving a price: 1 to 6. Before starting work: 7 to 10. The same split holds on every ten-decision list. */
export const WEBSITE_LIST: DecisionId[] = [
  'what', 'pages', 'features', 'content', 'deadline', 'done', 'budget', 'design', 'revisions', 'hosting',
];

/** A mobile app has decisions a website does not: platforms, sign-in, and who publishes it. */
export const APP_LIST: DecisionId[] = [
  'what', 'platforms', 'features', 'accounts', 'content', 'deadline', 'budget', 'design', 'publishing', 'support',
];

/** Logo and branding work: how many concepts, which files, who owns the result. */
export const BRAND_LIST: DecisionId[] = [
  'what', 'usage', 'concepts', 'revisions', 'rights', 'deadline', 'budget', 'nametext', 'design', 'formats',
];

/** For requests that are none of the three. */
export const GENERAL_LIST: DecisionId[] = ['what', 'deadline', 'content', 'done', 'budget'];

const LISTS: Record<ChecklistKind, DecisionId[]> = { website: WEBSITE_LIST, app: APP_LIST, brand: BRAND_LIST, general: GENERAL_LIST };
/** How many decisions, from the top of each list, must be settled before a price can be given. */
const BEFORE_A_PRICE: Record<ChecklistKind, number> = { website: 6, app: 6, brand: 6, general: 4 };

export const KINDS: ChecklistKind[] = ['website', 'app', 'brand', 'general'];
export const KIND_NAMES: Record<ChecklistKind, string> = {
  website: 'Website',
  app: 'Mobile app',
  brand: 'Logo and branding',
  general: 'Other project',
};

export const listFor = (kind: ChecklistKind): DecisionId[] => LISTS[kind];

export const tierFor = (id: DecisionId, kind: ChecklistKind): 'price' | 'start' => {
  const at = LISTS[kind].indexOf(id);
  return at >= 0 && at < BEFORE_A_PRICE[kind] ? 'price' : 'start';
};

export const DECISION_IDS = new Set<string>(Object.keys(DECISIONS));
export const HEADINGS: Heading[] = ['deliverables', 'features', 'constraints', 'dates', 'responsibilities'];

export const HEADING_NAMES: Record<Heading, string> = {
  deliverables: 'Deliverables',
  features: 'Features',
  constraints: 'Constraints',
  dates: 'Dates',
  responsibilities: 'Responsibilities',
};

export const headingFor = (d: DecisionSlot): Heading => (d === 'none' ? 'constraints' : DECISIONS[d].heading);

/** The wording for one decision on one checklist. */
export function infoFor(id: DecisionId, kind: ChecklistKind): DecisionText {
  const d = DECISIONS[id];
  return { name: d.name, why: d.why, ask: d.ask, askExact: d.askExact, hint: d.hint, ...(d.per?.[kind] ?? {}) };
}

export const decisionName = (id: DecisionId, kind: ChecklistKind): string => infoFor(id, kind).name;
export const askFor = (id: DecisionId, kind: ChecklistKind): string => infoFor(id, kind).ask;

/* ------------------------------------------------------------------ which checklist? */

const W = '(?<![\\p{L}\\p{N}])';
const E = '(?![\\p{L}\\p{N}])';

/** Words that say plainly "this is a website job". */
const WEBSITE_STRONG = new RegExp(
  `${W}(?:web\\s?sites?|web\\s?pages?|web\\s?apps?|landing\\s+pages?|e-?commerce|online\\s+(?:store|shop)|wordpress|shopify|wix|home\\s?page|web\\s+portal|sites?|blog|domain|hosting|seo)${E}`,
  'iu',
);
/** Words that usually mean a website, but also turn up in other jobs ("5 pages", "checkout"). */
const WEBSITE_WEAK = new RegExp(`${W}(?:online\\s+(?:orders?|ordering|payments?|booking)|pages?|contact\\s+form|checkout)${E}`, 'iu');
const APP_WORDS = new RegExp(
  `${W}(?:(?:mobile|android|ios|iphone|phone)\\s+(?:app|application)s?|apps?(?!\\s*store)|android|ios|iphone|play\\s?store|app\\s?store|apk|flutter|react\\s+native)${E}`,
  'iu',
);
const BRAND_WORDS = new RegExp(
  `${W}(?:logos?|branding|rebranding|brand\\s+(?:identity|kit|guidelines?|book|design)|visual\\s+identity|visiting\\s+cards?|business\\s+cards?|letterheads?|mascot|packaging\\s+design|label\\s+design)${E}`,
  'giu',
);
/** "We will send our logo" is a client handing over a logo they have, not a request for one. */
const HAS_ONE_ALREADY = /(?<![\p{L}])(?:our|my|their|his|her|your|existing|current|old|same|send|sending|share|sharing|provide|attach|attached|have|has|got|use|using|with)(?![\p{L}])/iu;

function asksForBranding(c: string): boolean {
  for (const m of c.matchAll(BRAND_WORDS)) {
    const at = m.index ?? 0;
    const before = c.slice(Math.max(0, at - 28), at).split(/[.!?\n]/).pop() ?? '';
    const lastWords = before.trim().split(/\s+/).slice(-3).join(' ');
    if (!/^logos?$/i.test(m[0]) || !HAS_ONE_ALREADY.test(lastWords)) return true;
  }
  return false;
}

const APP_ONLY = new Set<string>(['platforms', 'accounts', 'publishing', 'support']);
const BRAND_ONLY = new Set<string>(['usage', 'concepts', 'rights', 'nametext', 'formats']);
/** Decisions that only exist on the website list. A pointer at one of them means a website job. */
const WEBSITE_ONLY = new Set<string>(['pages', 'hosting']);
/** Before the new lists existed these also meant "website". They still do when nothing says app or logo. */
const WEBSITE_LEANING = new Set<string>(['features', 'design', 'revisions']);

/**
 * Pick the checklist from the message. A plain website word wins, so a request for
 * "a website and a logo" is checked as a website. An app or a logo job is picked only
 * when the message names one and does not name a website.
 */
export function detectKind(c: string, pointedAt: string[] = []): ChecklistKind {
  if (WEBSITE_STRONG.test(c)) return 'website';
  if (APP_WORDS.test(c)) return 'app';
  if (asksForBranding(c)) return 'brand';
  if (WEBSITE_WEAK.test(c) || pointedAt.some((d) => WEBSITE_ONLY.has(d))) return 'website';
  if (pointedAt.some((d) => APP_ONLY.has(d))) return 'app';
  if (pointedAt.some((d) => BRAND_ONLY.has(d))) return 'brand';
  if (pointedAt.some((d) => WEBSITE_LEANING.has(d))) return 'website';
  return 'general';
}
