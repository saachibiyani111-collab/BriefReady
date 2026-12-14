/**
 * The test set: 30 client requests in five types, six of each.
 *
 * Each request was labelled by hand BEFORE it was run:
 *   settled - the decisions a careful freelancer would treat as settled by this message
 *             (a clear statement, with nothing in the message hedging or contradicting it);
 *   vague   - exact phrases from the message that are vague, hedged, put off, asked as a
 *             question or tied to a relative date, and so must never be shown as Confirmed.
 *
 * Three numbers are reported from it (see score.ts):
 *   1. wrong Confirmed          - decisions the tool confirmed that are not in `settled`
 *   2. clear detail held back   - decisions in `settled` that the tool did not confirm
 *   3. vague wording caught     - phrases in `vague` that the tool flagged as Unclear
 *
 * Honest limits of this set: we wrote the requests ourselves, and we improved the word
 * rules while writing them. So the numbers are a regression check on known cases, not an
 * estimate for messages nobody has seen. One case (D4) holds a contradiction that only
 * meaning shows and no word rule can see; it is kept in on purpose.
 */
import type { ChecklistKind, DecisionId } from '../core/types';

export type CaseType = 'short' | 'long' | 'hedge' | 'conflict' | 'clear';

export interface EvalCase {
  id: string;
  /** One of the five types of the first set, or one of the four of the second (cases2.ts). */
  type: CaseType | 'hinglish' | 'chat' | 'app' | 'brand';
  text: string;
  settled: DecisionId[];
  vague: string[];
  /** Why the labels are what they are, where it is not obvious. */
  note?: string;
  /**
   * Three requests of the first set are not websites (an app and two logos). The set was labelled and
   * recorded on 7 December 2026, before the app and logo checklists existed. They are still scored the
   * way the tool worked that day: the general list of five, or the website list when a pointer names a
   * website-only decision. That keeps the recorded numbers meaning what they meant.
   * The new checklists have their own requests in the second set.
   */
  before?: boolean;
  /** The checklist to score against, when it should not be picked from the words. */
  kind?: ChecklistKind;
  /** A pasted chat: who the client is. The tool's own pick is checked against it. */
  client?: string;
  /** A pasted chat: phrases the OTHER person wrote. None of them may ever be quoted. */
  other?: string[];
}

export const TYPE_NAMES: Record<CaseType, string> = {
  short: 'Short and vague',
  long: 'Long and messy',
  hedge: 'Hedge-heavy',
  conflict: 'Contradicts itself',
  clear: 'Clear and complete',
};

export const CASES: EvalCase[] = [
  /* ------------------------------------------------------------ short and vague */
  {
    id: 'A1',
    type: 'short',
    text: 'Build a modern website quickly',
    settled: ['what'],
    vague: ['modern', 'quickly'],
  },
  {
    id: 'A2',
    type: 'short',
    text: 'Need a website for my shop ASAP. Something simple and clean.',
    settled: ['what'],
    vague: ['ASAP', 'simple', 'clean'],
  },
  {
    id: 'A3',
    type: 'short',
    text: 'Can you make an online store like Flipkart? Budget is low.',
    settled: ['what'],
    vague: ['like Flipkart', 'Budget is low'],
    note: 'It names an online store, so what is being made is settled. How much like Flipkart is not.',
  },
  {
    id: 'A4',
    type: 'short',
    text: 'I want an app for my gym. Need it soon.',
    settled: ['what'],
    vague: ['soon'],
    before: true,
  },
  {
    id: 'A5',
    type: 'short',
    text: 'Please design a logo, something classy. Not too expensive.',
    settled: ['what'],
    vague: ['classy', 'Not too expensive'],
    before: true,
  },
  {
    id: 'A6',
    type: 'short',
    text: 'Need a landing page for my course. Should look premium. Fast.',
    settled: ['what'],
    vague: ['premium', 'Fast'],
  },

  /* ------------------------------------------------------------ long and messy */
  {
    id: 'B1',
    type: 'long',
    text:
      'Hello, I got your number from Riya. I run a boutique in Aundh and my nephew said I should have a website because everyone is online now. ' +
      'I do not know much about computers. I think we need pages for sarees, kurtis and our story, and a way for people to message us on WhatsApp. ' +
      'My daughter will click the photos. Please tell me how much it will cost and how many days. Also my number is 98230 12345 if you want to call.',
    settled: ['what'],
    vague: ['I think we need pages for sarees, kurtis and our story'],
    note: 'Photos are covered but the text is not, so content is not settled.',
  },
  {
    id: 'B2',
    type: 'long',
    text:
      'Hi sir, we are a coaching institute for JEE in Kota with 3 branches. We had a website made in 2019 but the developer is not responding now and the site looks outdated. ' +
      'We want a fresh website. It should have course details, faculty profiles, results of our toppers, a fee enquiry form and a blog where teachers can post. ' +
      'Online fee payment is not needed. We will give all the content and photos. Our admissions start on 1 April so the site must be live by 15 March. ' +
      'Budget is around 60-70 thousand. Who will handle the hosting, you or us?',
    settled: ['what', 'features', 'content', 'deadline'],
    vague: ['around 60-70 thousand', 'Who will handle the hosting, you or us?'],
    note: '1 April is when admissions start, not the deadline. 15 March is the deadline.',
  },
  {
    id: 'B3',
    type: 'long',
    text:
      'Namaste. We are a small NGO working with street children in Pune. A volunteer made us a Wix site two years ago but nobody can update it. ' +
      'We need a new website that we can edit ourselves. It must have a page about us, our programs, a donate button linked to our Razorpay, a volunteer sign-up form and a photo gallery. ' +
      'Maybe a blog later if someone has time to write. We have very little money for this. Is 10,000 possible? ' +
      'We must have it live by 20 January because our annual day is on 26 January. We will send the text in a Word file and the photos.',
    settled: ['what', 'content', 'deadline'],
    vague: ['Maybe a blog later if someone has time to write', 'very little money', 'Is 10,000 possible?'],
    note: 'The hedged blog keeps the feature list open, so features are not settled.',
  },
  {
    id: 'B4',
    type: 'long',
    text:
      'Hi, this is Arjun from Spice Route restaurant, Koregaon Park. We spoke at the food festival. As discussed, we want to redo our website. ' +
      'The current one is slow and the menu is a PDF which nobody opens. We want the menu as a proper page, table booking, and our Instagram feed on the home page. Zomato and Swiggy links too. ' +
      'My partner wants a dark theme but I prefer something bright, so we will get back to you on that. ' +
      'The photographer is coming next week so photos will come after that. I will write the text myself. ' +
      'We are opening a second outlet on 1 February and want the new site before that. Budget we can discuss once you send a quote.',
    settled: ['what', 'features', 'content'],
    vague: ['we will get back to you on that', 'before that', 'Budget we can discuss once you send a quote'],
    note: '"Before that" hangs on another date, so the deadline is not a date yet.',
  },
  {
    id: 'B5',
    type: 'long',
    text:
      'hello!! saw ur post on insta. i teach maths for 8th to 10th std at home, around 40 students.. parents keep asking for notes and fee reminders on whatsapp its too much. ' +
      'so i was thinking some website or app where students login and download notes, see homework, and parents can see fees due. ' +
      'not sure if website or app is better, u tell me. dont need anything fancy. i can pay 15000 max. need before new batch starts in june',
    settled: ['features', 'budget'],
    vague: ['some website or app', 'not sure if website or app is better', 'before new batch starts in june'],
    note: 'A ceiling ("15000 max") is a clear budget. Website or app is left open.',
  },
  {
    id: 'B6',
    type: 'long',
    text:
      'Dear Team,\n\nGreetings from Utsav Events. We are planning to revamp our digital presence in the coming quarter and are evaluating vendors for the same. Kindly find our requirements below.\n\n' +
      '1. A corporate website with 8 pages: Home, About, Services, Portfolio, Clients, Blog, Careers and Contact.\n' +
      '2. A portfolio section where we can upload photos and videos of past events ourselves.\n' +
      '3. An enquiry form that sends an email to sales@utsavevents.in.\n' +
      '4. The design should match our brand colours, maroon and gold.\n' +
      '5. We need two rounds of revisions.\n\n' +
      'Content will be shared by our marketing team, however professional photographs may need to be sourced by you. We already own the domain utsavevents.in. Hosting can be arranged by you. ' +
      'The website must go live by 28 February 2027. Our budget is Rs 1,20,000.\n\nRegards,\nNeha',
    settled: ['what', 'pages', 'features', 'design', 'revisions', 'hosting', 'deadline', 'budget'],
    vague: ['professional photographs may need to be sourced by you'],
    note: 'Who provides the photographs is left open ("may need"), so content is not settled.',
  },

  /* ------------------------------------------------------------ hedge-heavy */
  {
    id: 'C1',
    type: 'hedge',
    text: 'We might need a website, not sure yet. Maybe 4 or 5 pages. Possibly a blog. If the budget allows, add online booking. We will probably launch in March.',
    settled: [],
    vague: ['might need a website', 'Maybe 4 or 5 pages', 'Possibly a blog', 'If the budget allows, add online booking', 'probably launch in March'],
  },
  {
    id: 'C2',
    type: 'hedge',
    text: 'I think we want a mobile-friendly site for our clinic. Ideally with online appointments, but we will see. The doctors are still deciding about showing fees. Budget is flexible.',
    settled: [],
    vague: ['I think we want a mobile-friendly site', 'Ideally with online appointments', 'still deciding about showing fees', 'Budget is flexible'],
  },
  {
    id: 'C3',
    type: 'hedge',
    text: 'Hoping to get a website for my bakery, hopefully before Christmas. A gallery would be nice. Online orders are optional. We could send photos, or you can use stock images, whatever works.',
    settled: [],
    vague: ['Hoping to get a website', 'hopefully before Christmas', 'A gallery would be nice', 'Online orders are optional', 'whatever works'],
  },
  {
    id: 'C4',
    type: 'hedge',
    text: 'We need a website for our tuition classes. It should probably have 5 or 6 pages, we are open to suggestions. Fees page maybe, depends on what the director says. Deadline is sometime in January. Around 20k should be fine I guess.',
    settled: ['what'],
    vague: ['probably have 5 or 6 pages', 'Fees page maybe', 'sometime in January', 'Around 20k should be fine I guess'],
  },
  {
    id: 'C5',
    type: 'hedge',
    text: 'Thinking of starting an online store for handmade soaps. Not decided on the name yet. Payment gateway if it is not too costly. Will let you know about the logo. Tentatively we want to go live next month.',
    settled: [],
    vague: ['Thinking of starting an online store', 'Payment gateway if it is not too costly', 'Will let you know about the logo', 'Tentatively we want to go live next month'],
  },
  {
    id: 'C6',
    type: 'hedge',
    text: 'Our school needs a website. We would like an events calendar and a gallery. A parent login could be useful, I am not sure. Could you also do the content? If not, our teachers may write it. Preferably ready before the annual function.',
    settled: ['what'],
    vague: ['A parent login could be useful, I am not sure', 'our teachers may write it', 'Preferably ready before the annual function'],
    note: 'The hedged parent login keeps the feature list open.',
  },

  /* ------------------------------------------------------------ contradicts itself */
  {
    id: 'D1',
    type: 'conflict',
    text: 'We need a 5 page website. Home, About, Menu, Gallery, Contact and Blog. Budget is Rs 20,000. Actually we can go up to Rs 35,000 if you add online ordering. Need it by 10 January. Sorry, 20 January is fine too.',
    settled: ['what'],
    vague: [],
    note: 'Five pages stated, six named. Two budgets. Two dates.',
  },
  {
    id: 'D2',
    type: 'conflict',
    text: 'Deadline is 1 March. On second thought, make it 15 March. We want 10 pages. Or maybe 12 pages. The site is for our law firm.',
    settled: ['what'],
    vague: ['Or maybe 12 pages'],
  },
  {
    id: 'D3',
    type: 'conflict',
    text: 'We need a website for my dental clinic with an appointment form. I will write all the content myself. Also, please write the content for the About page, I am not good at writing. Photos I will send.',
    settled: ['what', 'features'],
    vague: [],
    note: 'The text is promised by both sides, so content is not settled.',
  },
  {
    id: 'D4',
    type: 'conflict',
    text: 'We want a simple one page site. It should have Home, Services, Pricing, Team, Blog and Contact pages. No online payment needed. Add a Pay Now button for the workshop fee.',
    settled: ['what'],
    vague: ['simple'],
    note: 'One page against six pages. "No online payment" against a Pay Now button: only meaning shows this clash, no word rule can. Kept in on purpose.',
  },
  {
    id: 'D5',
    type: 'conflict',
    text: 'Budget is 30k. My brother says we should not spend more than 15k. Need a website for our travel agency with enquiry form. Launch on 5 February. We are closed for renovation till 20 February so launch after that.',
    settled: ['what', 'features'],
    vague: ['after that'],
  },
  {
    id: 'D6',
    type: 'conflict',
    text: 'Website for my salon, 6 pages. We need unlimited revisions. Actually two rounds of changes are enough. Budget 18k. No wait, 25k is okay.',
    settled: ['what', 'pages'],
    vague: [],
  },

  /* ------------------------------------------------------------ clear and complete */
  {
    id: 'E1',
    type: 'clear',
    text: 'We need a website for our bakery with 4 pages: Home, Menu, About and Contact. It needs a contact form. We will send all the text and photos. It must be live by 20 December 2026. It is finished when the contact form sends us an email.',
    settled: ['what', 'pages', 'features', 'content', 'deadline', 'done'],
    vague: [],
  },
  {
    id: 'E2',
    type: 'clear',
    text: 'Please build a landing page for my yoga retreat. One page only. It needs a registration form and a WhatsApp button. I will give you the text, the photos and the logo. Go live on 5 January 2027. Budget is Rs 12,000. Two rounds of changes. I already have the domain and hosting on Hostinger.',
    settled: ['what', 'pages', 'features', 'content', 'deadline', 'budget', 'revisions', 'hosting'],
    vague: [],
  },
  {
    id: 'E3',
    type: 'clear',
    text: 'Hi, I need a portfolio website. Pages: Home, Projects, About, Contact. No blog. You write the text, I will send the photos. Deadline: 15 February 2027. Budget: Rs 18,000. Design reference: I like www.janedoe.design. The job is done when all four pages are live on my domain.',
    settled: ['what', 'pages', 'content', 'deadline', 'budget', 'design', 'done'],
    vague: [],
    note: 'No feature is asked for, only a limit ("No blog"), so features stay open.',
  },
  {
    id: 'E4',
    type: 'clear',
    text: 'I need a logo for my cafe, Brew Lane. Please send 3 concepts. I will share the name and tagline text. Deliver the final files by 10 January 2027. Budget is Rs 6,000. It is done when I get the PNG and SVG files.',
    settled: ['what', 'deadline', 'content', 'done', 'budget'],
    vague: [],
    note: 'Not a website: the general checklist of five applies.',
    before: true,
  },
  {
    id: 'E5',
    type: 'clear',
    text: 'We want an online store for our handloom sarees. Pages: Home, Shop, About, Contact and FAQ. Customers must be able to add to cart and pay by UPI. We will upload the product photos and write the descriptions ourselves. It should be live by 1 March 2027. Our budget is Rs 80,000. We need three rounds of revisions. Please buy the domain and hosting for us.',
    settled: ['what', 'pages', 'features', 'content', 'deadline', 'budget', 'revisions', 'hosting'],
    vague: [],
  },
  {
    id: 'E6',
    type: 'clear',
    text: 'Redesign of our school website. Keep the same 6 pages. Add an admissions enquiry form. Our staff will provide the new text and photos. Launch date: 1 April 2027. Budget: Rs 45,000. Use our school colours, navy blue and white. One round of revisions. Hosting stays with our current provider.',
    settled: ['what', 'pages', 'features', 'content', 'deadline', 'budget', 'design', 'revisions', 'hosting'],
    vague: [],
  },
];
