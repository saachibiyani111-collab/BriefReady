/**
 * The fixed checklist. "Missing" is decided by code against this list,
 * never by the AI: if nothing in the message points at a decision, it is missing.
 */
import type { ChecklistKind, DecisionId, DecisionSlot, Heading } from './types';

export interface DecisionInfo {
  /** Name on the ten-decision website list. */
  name: string;
  /** Name on the five-decision general list (when different). */
  generalName?: string;
  tier: 'price' | 'start';
  heading: Heading;
  /** Why an open decision blocks a price. One line, shown on blockers. */
  why: string;
  /** The question when nothing was said. */
  ask: string;
  askGeneral?: string;
  /** The question when a number or date was only approximate. */
  askExact?: string;
  /** The FORM of the answer wanted. Never a suggested answer. */
  hint: string;
}

export const DECISIONS: Record<DecisionId, DecisionInfo> = {
  what: {
    name: 'What is being made',
    tier: 'price',
    heading: 'deliverables',
    why: 'You cannot price a job until you know what is being built.',
    ask: 'What exactly do you need made?',
    hint: 'one line',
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
  },
  content: {
    name: 'Who provides the content',
    generalName: 'Who provides the materials',
    tier: 'price',
    heading: 'responsibilities',
    why: 'If you have to write the text or find the photos, that is extra work to price.',
    ask: 'Who will provide the text, photos and logo?',
    askGeneral: 'Who will provide the material I need (text, images, files)?',
    hint: 'you or me, for the text and for the images',
  },
  deadline: {
    name: 'Deadline',
    tier: 'price',
    heading: 'dates',
    why: 'A rush job costs more, and you need a date to plan against.',
    ask: 'What date do you need it live by?',
    askGeneral: 'What date do you need it by?',
    askExact: 'Which calendar date is that?',
    hint: 'a calendar date',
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
  },
  revisions: {
    name: 'Revisions',
    tier: 'start',
    heading: 'constraints',
    why: 'Unlimited changes can eat the whole profit of a job.',
    ask: 'How many rounds of changes should the price include?',
    hint: 'a number',
  },
  hosting: {
    name: 'Hosting and domain',
    tier: 'start',
    heading: 'responsibilities',
    why: 'Someone has to buy and renew the domain and the hosting.',
    ask: 'Do you already have a domain name and hosting, or should I arrange them?',
    hint: 'yes or no for each',
  },
};

/** Before giving a price: 1 to 6. Before starting work: 7 to 10. */
export const WEBSITE_LIST: DecisionId[] = [
  'what', 'pages', 'features', 'content', 'deadline', 'done', 'budget', 'design', 'revisions', 'hosting',
];

/** For requests that are not about a website. */
export const GENERAL_LIST: DecisionId[] = ['what', 'deadline', 'content', 'done', 'budget'];

export const listFor = (kind: ChecklistKind): DecisionId[] => (kind === 'website' ? WEBSITE_LIST : GENERAL_LIST);

export const DECISION_IDS = new Set<string>(WEBSITE_LIST);
export const HEADINGS: Heading[] = ['deliverables', 'features', 'constraints', 'dates', 'responsibilities'];

export const HEADING_NAMES: Record<Heading, string> = {
  deliverables: 'Deliverables',
  features: 'Features',
  constraints: 'Constraints',
  dates: 'Dates',
  responsibilities: 'Responsibilities',
};

export const headingFor = (d: DecisionSlot): Heading => (d === 'none' ? 'constraints' : DECISIONS[d].heading);

export function decisionName(id: DecisionId, kind: ChecklistKind): string {
  const d = DECISIONS[id];
  return kind === 'general' && d.generalName ? d.generalName : d.name;
}

export function askFor(id: DecisionId, kind: ChecklistKind): string {
  const d = DECISIONS[id];
  return kind === 'general' && d.askGeneral ? d.askGeneral : d.ask;
}

const WEBSITE_WORDS = /(?<![\p{L}\p{N}])(?:web\s?sites?|web\s?pages?|web\s?apps?|landing\s+pages?|e-?commerce|online\s+(?:store|shop|orders?|ordering|payments?|booking)|wordpress|shopify|wix|home\s?page|web\s+portal|sites?|pages?|blog|domain|hosting|contact\s+form|checkout|seo)(?![\p{L}\p{N}])/iu;

/** Decisions that only exist on the website list. A pointer at one of them means a website job. */
const WEBSITE_ONLY = new Set<string>(['pages', 'features', 'design', 'revisions', 'hosting']);

/** Website requests get the ten-decision list; everything else gets the general five. */
export const detectKind = (c: string, pointedAt: string[] = []): ChecklistKind =>
  WEBSITE_WORDS.test(c) || pointedAt.some((d) => WEBSITE_ONLY.has(d)) ? 'website' : 'general';
