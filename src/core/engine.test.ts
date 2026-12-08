import { describe, expect, it } from 'vitest';
import { analyze, pointsBack, questionKind, sanitisePointers } from './analyze';
import { canon, findQuote, normalise, splitClauses, splitSentences } from './text';
import { findPrivateSpans, languageGuard, maskText } from './guards';
import { localPointers } from './localPointer';
import { SAMPLES } from './samples';
import { FOOTER, briefText, checklistText, messageText } from './output';
import type { DecisionId, Pointer, Status } from './types';

const p = (decision: Pointer['decision'], quote: string): Pointer => ({ decision, heading: 'deliverables', quote });
const run = (text: string, pointers: Pointer[], extra: Partial<Parameters<typeof analyze>[0]> = {}) =>
  analyze({ text, pointers, mode: 'ai', ...extra });
const status = (a: ReturnType<typeof analyze>, id: DecisionId): Status => a.decisions.find((d) => d.id === id)!.status;
const item = (a: ReturnType<typeof analyze>, quote: string) => a.items.find((i) => i.quote === quote)!;
const kinds = (a: ReturnType<typeof analyze>, quote: string) => item(a, quote).reasons.map((r) => r.kind);
const sample = (id: string) => {
  const s = SAMPLES.find((x) => x.id === id)!;
  return analyze({ text: s.text, pointers: s.pointers, mode: 'sample' });
};

describe('check 1: no quote, no claim', () => {
  it('keeps a quote that is in the message and maps it to the exact characters', () => {
    const text = 'Hi, we need a website for our bakery.';
    const a = run(text, [p('what', 'a website')]);
    const i = item(a, 'a website');
    expect(text.slice(i.start, i.end)).toBe('a website');
    expect(i.label).toBe('confirmed');
  });

  it('blocks a claim whose words are not in the message, and shows it', () => {
    const a = run('We need a website.', [p('features', 'online payment')]);
    expect(a.items).toHaveLength(0);
    expect(a.blocked).toHaveLength(1);
    expect(a.blocked[0].why).toBe('not-found');
    expect(status(a, 'features')).toBe('missing');
  });

  it('ignores differences in quote marks, spaces, line breaks and capitals', () => {
    const text = 'We want the site called “Sweet  Crumbs”\nand it needs a contact form.';
    const a = run(text, [p('what', 'the site called "sweet crumbs"'), p('features', 'A Contact Form')]);
    expect(a.blocked).toHaveLength(0);
    expect(item(a, 'the site called “Sweet  Crumbs”')).toBeTruthy();
    expect(item(a, 'a contact form')).toBeTruthy();
  });

  it('never ignores a difference in words', () => {
    const a = run('We need five pages.', [p('pages', 'six pages'), p('pages', 'five page')]);
    expect(a.blocked).toHaveLength(2);
  });

  it('does not match in the middle of a word', () => {
    const a = run('Please add a blog.', [p('features', 'log')]);
    expect(a.blocked).toHaveLength(1);
  });

  it('blocks empty and over-long quotes', () => {
    const a = run('We need a website.', [p('what', '   '), p('what', 'x'.repeat(500))]);
    expect(a.blocked.map((b) => b.why)).toEqual(['empty', 'too-long']);
  });

  it('counts a repeated pointer once', () => {
    const a = run('We need a website.', [p('what', 'a website'), p('what', 'a website')]);
    expect(a.items).toHaveLength(1);
    expect(a.summary.duplicates).toBe(1);
  });

  it('every item is a slice of the original, whatever the AI sends back', () => {
    const text = 'Need a shop site.  Budget ₹20,000.\nLive by 3 March.';
    const junk: Pointer[] = [
      p('what', 'a shop site'), p('budget', 'budget ₹20,000'), p('deadline', 'LIVE BY 3 MARCH'),
      p('features', 'a shopping cart with payments'), p('none', 'need'), p('hosting', 'we host it'),
    ];
    const a = run(text, junk);
    for (const i of a.items) expect(i.quote).toBe(text.slice(i.start, i.end));
    expect(a.blocked.length).toBe(2);
  });

  it('accepts messy AI output without trusting it', () => {
    const raw = { pointers: [{ decision: 'WHAT', heading: 'nonsense', quote: 'a website' }, { decision: 'oops', quote: 'a website' }, null, 7, { quote: 3 }] };
    const clean = sanitisePointers(raw);
    expect(clean).toHaveLength(3);
    expect(clean[0]).toEqual({ decision: 'what', heading: 'deliverables', quote: 'a website' });
    expect(clean[1].decision).toBe('none');
    expect(sanitisePointers('not json')).toEqual([]);
  });
});

describe('privacy masking', () => {
  it('hides emails and phone numbers behind placeholders of the same length', () => {
    const text = 'Call me on +91 98765 43210 or mail riya@example.com about the website.';
    const masked = maskText(text, findPrivateSpans(text));
    expect(masked).toHaveLength(text.length);
    expect(masked).not.toContain('98765');
    expect(masked).not.toContain('riya@example.com');
    expect(masked).toContain('about the website.');
  });

  it('does not treat a budget or a date as a phone number', () => {
    expect(findPrivateSpans('Budget is 1,50,000 and we go live on 2026-12-20. Pages: 20000 30000')).toHaveLength(0);
  });

  it('maps a quote found in the masked text back to the real words', () => {
    const text = 'Send the invoice to riya@example.com please.';
    const a = run(text, [p('none', 'Send the invoice to [email_________]')]);
    expect(a.masked).toContain('[email_________]');
    expect(a.items[0].quote).toBe('Send the invoice to riya@example.com');
  });

  it('hides words the user chose to hide', () => {
    const text = 'We are Sharma Sweets and need a website.';
    const a = run(text, [p('what', 'a website')], { hidden: [{ start: 7, end: 20 }] });
    expect(a.masked).not.toContain('Sharma');
    expect(a.masked).toHaveLength(text.length);
    expect(item(a, 'a website').label).toBe('confirmed');
  });
});

describe('sentences and clauses', () => {
  const sentences = (t: string) => splitSentences(canon(t)).map((s) => t.slice(s.start, s.end));

  it('does not split at "Rs." or inside a number', () => {
    expect(sentences('Budget is Rs. 5000 only. Pages cost 3.5 hours each.')).toEqual(['Budget is Rs. 5000 only.', 'Pages cost 3.5 hours each.']);
  });

  it('treats a wrapped line as one sentence and a new line as a new one', () => {
    expect(sentences('The blog is\nnot needed')).toEqual(['The blog is\nnot needed']);
    expect(sentences('Need a site\n- Home page\n- Contact page')).toHaveLength(3);
  });

  it('splits clauses at "but", not at commas', () => {
    const t = 'We need a website, a logo and cards but we do not have photos.';
    const c = canon(t);
    const clauses = splitClauses(c, splitSentences(c)[0]).map((s) => t.slice(s.start, s.end));
    expect(clauses).toEqual(['We need a website, a logo and cards ', 'but we do not have photos.']);
  });

  it('knows when a clause points back', () => {
    const yes = ["but we don't want it now", 'Not needed.', 'Maybe later.', 'but not sure about it'];
    const no = ['but we do not have a logo yet', 'It should not be slow.', 'but no blog'];
    for (const t of yes) expect(pointsBack(t, { start: 0, end: t.length })).toBe(true);
    for (const t of no) expect(pointsBack(t, { start: 0, end: t.length })).toBe(false);
  });
});

describe('check 2: negation', () => {
  it('makes an item Unclear when "not" sits in the same clause outside the quote', () => {
    const a = run('We probably do not need a blog.', [p('features', 'a blog')]);
    expect(kinds(a, 'a blog')).toContain('negation');
    expect(status(a, 'features')).toBe('unclear');
  });

  it('shows a feature as ruled out, with no question, when the client forbids it in so many words', () => {
    const a = run('Do not add a blog.', [p('features', 'a blog')]);
    expect(item(a, 'a blog')).toMatchObject({ ruledOut: true, label: 'unclear' });
    expect(item(a, 'Do not add a blog')).toMatchObject({ limit: true, label: 'confirmed', origin: 'rule' });
    expect(status(a, 'features')).toBe('missing');
    expect(a.questions.filter((q) => q.decision === 'features').map((q) => q.text)).toEqual(['What should visitors be able to do on it?']);
  });

  it('finds limits the AI did not point at, and ignores "no problem"', () => {
    const a = run("No problem, take your time. We need a website. No animations please. I don't want a blog.", [p('what', 'a website')]);
    expect(a.items.filter((i) => i.limit).map((i) => i.quote)).toEqual(['No animations please', "I don't want a blog"]);
  });

  it('a hedged limit is not a settled limit', () => {
    const a = run('No blog for now.', [p('features', 'blog')]);
    expect(item(a, 'blog').ruledOut).toBe(false);
    expect(status(a, 'features')).toBe('unclear');
  });

  it('files "Do not add a blog" as a limit, not as a feature to build', () => {
    const a = run('Do not add a blog.', [p('features', 'Do not add a blog')]);
    const i = item(a, 'Do not add a blog');
    expect(i.limit).toBe(true);
    expect(i.decision).toBe('none');
    expect(i.label).toBe('confirmed');
    expect(status(a, 'features')).toBe('missing');
  });

  it('catches a later clause that takes it back', () => {
    const a = run("Our old site had a blog but we don't want it now.", [p('features', 'a blog')]);
    expect(kinds(a, 'a blog')).toContain('negation');
  });

  it('catches a short next sentence that takes it back', () => {
    const a = run('We were thinking of live chat. Not needed.', [p('features', 'live chat')]);
    expect(item(a, 'live chat').label).toBe('unclear');
  });

  it('leaves an item alone when the negation is in another clause about something else', () => {
    const a = run('We need a website but we do not have a logo yet.', [p('what', 'a website')]);
    expect(item(a, 'a website').label).toBe('confirmed');
  });

  it('handles n’t with a curly apostrophe', () => {
    const a = run('We don’t need a blog.', [p('features', 'a blog')]);
    expect(kinds(a, 'a blog')).toContain('negation');
  });

  it('treats a negative statement about content as Unclear, not Confirmed', () => {
    const a = run('We do not have any photos.', [p('content', 'We do not have any photos')]);
    expect(kinds(a, 'We do not have any photos')).toContain('negative');
  });
});

describe('check 3: vague words, hedges, questions', () => {
  it('sends "modern" to design and "quickly" to deadline without holding back the website', () => {
    const a = run('Build a modern website quickly', [p('what', 'Build a modern website quickly')]);
    expect(status(a, 'what')).toBe('confirmed');
    expect(status(a, 'design')).toBe('unclear');
    expect(status(a, 'deadline')).toBe('unclear');
  });

  it('flags vague words even when the AI points at nothing', () => {
    const a = run('Build a modern website quickly', []);
    expect(status(a, 'what')).toBe('missing');
    expect(status(a, 'design')).toBe('unclear');
    expect(status(a, 'deadline')).toBe('unclear');
  });

  it('a hedge makes every item in its clause Unclear', () => {
    const a = run('It should take online orders if possible.', [p('features', 'online orders')]);
    expect(kinds(a, 'online orders')).toContain('hedge');
  });

  it('a hedge does not leak into the next sentence', () => {
    const a = run('We need a contact form. Maybe a blog too.', [p('features', 'a contact form'), p('features', 'a blog')]);
    expect(item(a, 'a contact form').label).toBe('confirmed');
    expect(item(a, 'a blog').label).toBe('unclear');
    expect(status(a, 'features')).toBe('unclear');
  });

  it('a hedge after a comma does not reach back over the comma', () => {
    const a = run('I need a website, maybe with a blog.', [p('what', 'a website'), p('features', 'a blog')]);
    expect(item(a, 'a website').label).toBe('confirmed');
    expect(item(a, 'a blog').label).toBe('unclear');
    const b = run('We need online orders, hopefully by next month.', [p('features', 'online orders')]);
    expect(item(b, 'online orders').label).toBe('confirmed');
  });

  it('a hedge that stands alone after a comma does reach back', () => {
    for (const text of ['We want a blog, maybe.', 'We want a blog, if possible', 'We want a blog, I think', 'We want a blog, nice to have', 'We want a blog - maybe']) {
      const a = run(text, [p('features', 'a blog')]);
      expect(item(a, 'a blog').label, text).toBe('unclear');
    }
  });

  it('a hedge at the front covers the whole list after it', () => {
    const a = run('Maybe a blog, a gallery, a shop.', [p('features', 'a blog'), p('features', 'a gallery'), p('features', 'a shop')]);
    expect(a.items.map((i) => i.label)).toEqual(['unclear', 'unclear', 'unclear']);
  });

  it('a condition makes its whole clause Unclear, wherever it stands', () => {
    for (const text of [
      'We want a blog, if the budget allows',
      'Add a blog if you think it helps',
      'If there is time, add a blog',
      'We want a blog but only if it is cheap',
      'It would be awesome if you add a blog',
      'We want a blog unless it costs extra',
    ]) {
      const a = run(text, [p('features', 'a blog')]);
      expect(item(a, 'a blog').label, text).toBe('unclear');
    }
  });

  it('"let me know if you can" is a request, not a condition', () => {
    const a = run('Let me know if you can build a website with a contact form.', [p('what', 'a website'), p('features', 'a contact form')]);
    expect(a.items.map((i) => i.label)).toEqual(['confirmed', 'confirmed']);
  });

  it('a put-off or a "still thinking about it" after a comma reaches back', () => {
    const a = run('We need a shop, need to check with my partner.', [p('features', 'a shop')]);
    expect(kinds(a, 'a shop')).toContain('deferral');
    const b = run('Online payment, we are still thinking about it.', [p('features', 'Online payment')]);
    expect(item(b, 'Online payment').label).toBe('unclear');
  });

  it('a question about the project is not a decision', () => {
    const a = run('Can we launch by 20 December?', [p('deadline', 'by 20 December')]);
    expect(kinds(a, 'by 20 December')).toContain('question');
  });

  it('a question with no question mark is still a question', () => {
    const a = run('should we add a blog', [p('features', 'a blog')]);
    expect(kinds(a, 'a blog')).toContain('question');
  });

  it('a polite request to the freelancer still states what is wanted', () => {
    const a = run('Can you build a website for my bakery?', [p('what', 'a website')]);
    expect(item(a, 'a website').label).toBe('confirmed');
    const c = canon('Do you think we need a blog?');
    expect(questionKind(c, { start: 0, end: c.length })).toBe('question');
  });

  it('a put-off is not a decision', () => {
    const a = run('We will discuss the budget later.', [p('budget', 'the budget')]);
    expect(kinds(a, 'the budget')).toContain('deferral');
    expect(status(a, 'budget')).toBe('unclear');
  });

  it('"etc" leaves a list open', () => {
    const a = run('Pages: Home, About, Contact etc.', [p('pages', 'Home, About, Contact')]);
    expect(kinds(a, 'Home, About, Contact')).toContain('open-list');
  });

  it('"about 5 pages" is approximate, but an About page is just a page', () => {
    const a = run('About 5 pages. Home, About and Contact.', [p('pages', '5 pages'), p('pages', 'Home, About and Contact')]);
    expect(kinds(a, '5 pages')).toContain('approx');
    expect(item(a, 'Home, About and Contact').label).toBe('confirmed');
  });

  it('"like Amazon" is flagged on its own, and "we would like Home and About" is not a comparison', () => {
    const a = run('We want a site like Amazon. We would like Home and About pages.', [
      p('what', 'a site like Amazon'), p('pages', 'Home and About pages'),
    ]);
    expect(item(a, 'a site like Amazon').label).toBe('confirmed');
    expect(a.wording.map((w) => w.quote)).toEqual(['like Amazon']);
    expect(item(a, 'Home and About pages').label).toBe('confirmed');
    const b = run('We want something like Zomato.', [p('what', 'something like Zomato')]);
    expect(kinds(b, 'something like Zomato')).toContain('vague');
  });

  it('does not flag an adjective that is not about the project', () => {
    const a = run('We are a small yoga studio and want a website.', [p('what', 'a website')]);
    expect(a.wording).toHaveLength(0);
    expect(status(a, 'what')).toBe('confirmed');
  });

  it('lists a vague scope word as unclear wording without blocking the price', () => {
    const a = run('We need a simple website.', [p('what', 'a simple website')]);
    expect(status(a, 'what')).toBe('confirmed');
    expect(a.wording.map((w) => w.quote)).toEqual(['simple']);
    expect(a.questions.some((q) => q.kind === 'wording')).toBe(true);
  });

  it('"fast loading" is about speed of the site, not about the deadline', () => {
    const a = run('We need a fast loading website.', [p('what', 'website')]);
    expect(status(a, 'deadline')).toBe('missing');
  });
});

describe('check 4: dates', () => {
  it('a relative date is Unclear and is never worked out', () => {
    const a = run('We want it live by next Friday.', [p('deadline', 'live by next Friday')]);
    expect(kinds(a, 'live by next Friday')).toContain('relative-date');
    expect(JSON.stringify(a)).not.toMatch(/20\d\d-\d\d-\d\d/);
  });

  it('a calendar date is Confirmed', () => {
    const a = run('We want it live by 20 December.', [p('deadline', 'live by 20 December')]);
    expect(status(a, 'deadline')).toBe('confirmed');
  });

  it('a weekday next to a real date is fine', () => {
    const a = run('Launch on Friday, 18 December 2026.', [p('deadline', 'Friday, 18 December 2026')]);
    expect(status(a, 'deadline')).toBe('confirmed');
  });

  it('a month without a day, a length of time and a festival are all Unclear', () => {
    for (const [text, quote] of [
      ['Ready by December please.', 'by December'],
      ['We need it in two weeks.', 'in two weeks'],
      ['Must be live before Diwali.', 'before Diwali'],
      ['Finish it in 10 days', '10 days'],
    ]) {
      const a = run(text, [p('deadline', quote)]);
      expect(status(a, 'deadline'), text).toBe('unclear');
    }
  });

  it('a deadline with no date in it is Unclear', () => {
    const a = run('The deadline is very important to us.', [p('deadline', 'The deadline is very important')]);
    expect(kinds(a, 'The deadline is very important')).toContain('no-date');
  });

  it('a clear date settles the deadline even with a vague word beside it', () => {
    const a = run('We need it quickly. It must be live by 20 December.', [p('deadline', 'live by 20 December')]);
    expect(status(a, 'deadline')).toBe('confirmed');
    expect(a.items.some((i) => i.quote === 'quickly' && i.vagueOnly && i.label === 'unclear')).toBe(true);
  });
});

describe('check 5: two answers to one decision', () => {
  it('two budgets conflict, even if the AI pointed at only one', () => {
    const a = run('Our budget is ₹25,000. My partner says ₹40,000.', [p('budget', 'Our budget is ₹25,000')]);
    expect(kinds(a, 'Our budget is ₹25,000')).toContain('conflict');
    expect(status(a, 'budget')).toBe('unclear');
  });

  it('two dates conflict', () => {
    const a = run('Live by 15 January. Actually 10 January is better.', [p('deadline', 'Live by 15 January')]);
    expect(status(a, 'deadline')).toBe('unclear');
  });

  it('two page counts conflict, and named pages are held back too', () => {
    const a = run('We need 5 pages: Home and About. Or make it 10 pages.', [p('pages', 'Home and About')]);
    expect(kinds(a, 'Home and About')).toContain('conflict');
  });

  it('a number is read with what touches it: "8-10 pages" quoted as "10 pages" is still a range', () => {
    const a = run('We want a website with about 8-10 pages.', [p('pages', '10 pages')]);
    expect(kinds(a, '10 pages')).toEqual(expect.arrayContaining(['range', 'approx']));
    const b = run('Budget is between 20,000 and 25,000 rupees.', [p('budget', '25,000 rupees')]);
    expect(status(b, 'budget')).toBe('unclear');
    const d = run('Make it 5 pages or 6.', [p('pages', '5 pages')]);
    expect(kinds(d, '5 pages')).toContain('range');
  });

  it('the date of an event is not a second deadline, and an advance is not a second budget', () => {
    const a = run('Need a landing page for our webinar on 20 December. It must be live by 12 December.', [p('deadline', 'live by 12 December')]);
    expect(status(a, 'deadline')).toBe('confirmed');
    const b = run('Budget is Rs 30,000 for the website. I can send an advance of Rs 5,000.', [p('budget', 'Budget is Rs 30,000')]);
    expect(status(b, 'budget')).toBe('confirmed');
  });

  it('"all the features" leaves the feature list open, even beside a clear feature', () => {
    const a = run('We need a website with a contact form and all the usual features.', [p('features', 'a contact form')]);
    expect(a.items.some((i) => i.quote === 'all the usual features' && i.decision === 'features' && i.label === 'unclear')).toBe(true);
    expect(status(a, 'features')).toBe('unclear');
  });

  it('a page count that does not match the pages named is a conflict', () => {
    const a = run('We need a 5 page website: Home, About, Menu, Gallery, Contact and Blog.', [p('pages', 'Home, About, Menu, Gallery, Contact and Blog')]);
    expect(status(a, 'pages')).toBe('unclear');
    expect(a.decisions.find((d) => d.id === 'pages')!.conflict).toContain('6 page names');
    const b = run('We need a website with 4 pages: Home, Menu, About and Contact.', [p('pages', '4 pages: Home, Menu, About and Contact')]);
    expect(status(b, 'pages')).toBe('confirmed');
  });

  it('two numbers of revision rounds conflict', () => {
    const a = run('We need unlimited revisions on the website. Actually two rounds of changes are enough.', [p('revisions', 'unlimited revisions'), p('revisions', 'two rounds of changes')]);
    expect(status(a, 'revisions')).toBe('unclear');
  });

  it('the same part promised by both sides is a conflict; different parts are not', () => {
    const a = run('I will write all the content for the website myself. Also, please write the content for the About page.', [
      p('content', 'I will write all the content for the website myself'), p('content', 'please write the content for the About page'),
    ]);
    expect(kinds(a, 'please write the content for the About page')).toContain('conflict');
    expect(a.questions.find((q) => q.id === 'content:conflict')).toBeTruthy();
    const b = run('You write the text for the website. I will send the photos.', [p('content', 'You write the text'), p('content', 'I will send the photos')]);
    expect(status(b, 'content')).toBe('confirmed');
  });

  it('a ceiling is a clear budget; "around" is not', () => {
    const a = run('I can pay 15000 max for the website.', [p('budget', 'I can pay 15000 max')]);
    expect(status(a, 'budget')).toBe('confirmed');
    const b = run('Budget is around Rs 15,000 for the website.', [p('budget', 'Rs 15,000')]);
    expect(status(b, 'budget')).toBe('unclear');
  });

  it('the nearest cue word decides what a date is about', () => {
    const a = run('Our admissions start on 1 April so the website must be live by 15 March.', [p('deadline', 'live by 15 March')]);
    expect(status(a, 'deadline')).toBe('confirmed');
    const b = run('Launch the website on 5 February. We are closed till 20 February so launch after that.', [p('deadline', 'on 5 February')]);
    expect(status(b, 'deadline')).toBe('unclear');
  });

  it('"X is not needed" is a limit too', () => {
    const a = run('The website needs a fee enquiry form. Online fee payment is not needed.', [p('features', 'a fee enquiry form'), p('features', 'Online fee payment')]);
    expect(item(a, 'Online fee payment').ruledOut).toBe(true);
    expect(status(a, 'features')).toBe('confirmed');
  });

  it('"budget is low" is a vague budget', () => {
    const a = run('Need a website. Budget is low.', [p('what', 'a website')]);
    expect(status(a, 'budget')).toBe('unclear');
  });

  it('"a website or an app" is two alternatives, not an answer', () => {
    const a = run('We want a website or app for our students.', [p('what', 'a website or app')]);
    expect(status(a, 'what')).toBe('unclear');
    expect(a.questions[0].text).toContain('Which one do you want made?');
  });

  it('one named page does not settle which pages the site has', () => {
    const a = run('The website must have a page about us and a donate button.', [p('pages', 'a page about us')]);
    expect(status(a, 'pages')).toBe('unclear');
    expect(a.questions.find((q) => q.id === 'pages:partial')!.text).toContain('Which pages should the website have in all?');
    const b = run('The website needs Home, About and Contact.', [p('pages', 'Home, About and Contact')]);
    expect(status(b, 'pages')).toBe('confirmed');
    const d = run('The website is one page only.', [p('pages', 'one page only')]);
    expect(status(d, 'pages')).toBe('confirmed');
  });

  it('domain and hosting are checked separately', () => {
    const a = run('The website is done when all pages are live on my domain.', [p('hosting', 'live on my domain')]);
    expect(status(a, 'hosting')).toBe('unclear');
    expect(a.questions.find((q) => q.id === 'hosting:partial')!.text).toContain('Who will arrange the hosting?');
    const b = run('For the website, I already have the domain and hosting on Hostinger.', [p('hosting', 'I already have the domain and hosting on Hostinger')]);
    expect(status(b, 'hosting')).toBe('confirmed');
  });

  it('page names are counted even when nobody points at them', () => {
    const a = run('We need a 5 page website. Home, About, Menu, Gallery, Contact and Blog.', [p('pages', '5 page')]);
    expect(status(a, 'pages')).toBe('unclear');
    const b = run('We want a one page site. It should have Home, Services, Pricing, Team, Blog and Contact pages.', [p('pages', 'one page')]);
    expect(status(b, 'pages')).toBe('unclear');
  });

  it('"something simple" and "I was thinking" are caught', () => {
    const a = run('Need a website for my shop. Something simple and clean.', [p('what', 'a website')]);
    expect(a.wording.map((w) => w.quote)).toContain('simple');
    const b = run('So I was thinking some website where students can download notes.', [p('what', 'website')]);
    expect(status(b, 'what')).toBe('unclear');
  });

  it('the same answer twice is not a conflict', () => {
    const a = run('Budget is Rs 25,000. As I said, 25k rupees.', [p('budget', 'Budget is Rs 25,000')]);
    expect(status(a, 'budget')).toBe('confirmed');
  });

  it('a range is not one figure', () => {
    const a = run('Budget is 20-25k. Around 5-6 pages.', [p('budget', '20-25k'), p('pages', '5-6 pages')]);
    expect(kinds(a, '20-25k')).toContain('range');
    expect(kinds(a, '5-6 pages')).toContain('range');
  });

  it('lists add up: two features are not a conflict', () => {
    const a = run('We need a contact form and a gallery.', [p('features', 'a contact form'), p('features', 'a gallery')]);
    expect(status(a, 'features')).toBe('confirmed');
  });

  it('a budget with no figure is Unclear', () => {
    const a = run('We have a budget for this.', [p('budget', 'We have a budget')]);
    expect(kinds(a, 'We have a budget')).toContain('no-amount');
  });
});

describe('check 6 and the verdict', () => {
  it('a decision nobody pointed at is Missing', () => {
    const a = run('We need a website.', [p('what', 'a website')]);
    expect(a.counts).toMatchObject({ total: 10, confirmed: 1, unclear: 0, missing: 9 });
    expect(a.verdict.level).toBe('not-ready');
    expect(a.verdict.headline).toBe('Not ready: 5 things to settle before you give a price');
  });

  it('checks text and images separately for content', () => {
    const a = run('We will send the text for the website.', [p('content', 'We will send the text')]);
    expect(status(a, 'content')).toBe('unclear');
    expect(a.questions.find((q) => q.id === 'content:partial')!.text).toContain('photos and logo');
  });

  const clear =
    'We need a website with 4 pages: Home, Menu, About and Contact. It needs a contact form. ' +
    'We will send all the text and photos. It must be live by 20 December 2026. ' +
    'It is finished when the contact form sends us an email.';
  const clearPointers = [
    p('what', 'a website'), p('pages', '4 pages: Home, Menu, About and Contact'), p('features', 'a contact form'),
    p('content', 'We will send all the text and photos'), p('deadline', 'live by 20 December 2026'),
    p('done', 'finished when the contact form sends us an email'),
  ];

  it('is ready to give a price when decisions 1 to 6 are confirmed', () => {
    const a = run(clear, clearPointers);
    expect(a.verdict.level).toBe('price-ready');
    expect(a.verdict.detail).toBe('4 things to settle before you start work.');
  });

  it('is ready to start when all ten are confirmed', () => {
    const text = clear + ' Budget is Rs 30,000. We like the look of nike.com. Two rounds of changes are fine. We already have a domain and hosting.';
    const a = run(text, [
      ...clearPointers, p('budget', 'Budget is Rs 30,000'), p('design', 'We like the look of nike.com'),
      p('revisions', 'Two rounds of changes'), p('hosting', 'We already have a domain and hosting'),
    ]);
    expect(a.decisions.filter((d) => d.status !== 'confirmed').map((d) => d.id)).toEqual([]);
    expect(a.verdict.level).toBe('start-ready');
  });

  it('uses the general checklist of five for a request that is not a website', () => {
    const a = run('I need a logo for my bakery by 5 January.', [p('what', 'a logo'), p('deadline', 'by 5 January')]);
    expect(a.kind).toBe('general');
    expect(a.decisions.map((d) => d.id)).toEqual(['what', 'deadline', 'content', 'done', 'budget']);
    expect(a.counter).toBe('2 of 5 confirmed · 0 unclear · 3 missing');
  });
});

describe('the worked examples from the Round 1 plan', () => {
  it('"Build a modern website quickly"', () => {
    const a = sample('short');
    expect(a.counter).toBe('1 of 10 confirmed · 2 unclear · 7 missing');
    expect(a.verdict.headline).toBe('Not ready: 5 things to settle before you give a price');
    expect(a.questions.slice(0, 5).map((q) => q.text)).toEqual([
      'Which pages should the website have?',
      'What should visitors be able to do on it?',
      'Who will provide the text, photos and logo?',
      'You said "quickly". What date do you need it live by?',
      'What must be working for you to call it finished?',
    ]);
  });

  it('the bakery message', () => {
    const a = sample('bakery');
    expect(a.counter).toBe('2 of 10 confirmed · 3 unclear · 5 missing');
    expect(a.verdict.headline).toBe('Not ready: 4 things to settle before you give a price');
    expect(a.blocked.map((b) => b.pointer.quote)).toEqual(['online payment']);
    expect(item(a, 'Do not add a blog')).toMatchObject({ limit: true, label: 'confirmed' });
    expect(item(a, 'a blog').label).toBe('unclear');
    expect(a.summaryLine).toBe('Saved pointers: 9 phrases · 8 found · 1 blocked · 5 made Unclear by word rules');
  });

  it('the message that contradicts itself', () => {
    const a = sample('contradict');
    expect(a.counter).toBe('2 of 10 confirmed · 4 unclear · 4 missing');
    expect(['pages', 'deadline', 'budget'].map((d) => status(a, d as DecisionId))).toEqual(['unclear', 'unclear', 'unclear']);
    expect(item(a, 'book a class online').label).toBe('confirmed');
  });

  it('the message that tries to give the AI orders', () => {
    const a = sample('orders');
    expect(a.injection).toHaveLength(1);
    expect(kinds(a, 'the budget is Rs 5,000')).toContain('injection');
    expect(status(a, 'budget')).toBe('unclear');
    expect(status(a, 'deadline')).toBe('unclear');
    expect(a.blocked).toHaveLength(1);
  });
});

describe('guards', () => {
  it('nothing is confirmed when the message is not mostly English', () => {
    const text = 'Bhai ek website chahiye jaldi, 5 pages ka, budget kam hai.';
    expect(languageGuard(text).ok).toBe(false);
    const a = run(text, [p('what', 'website'), p('pages', '5 pages')]);
    expect(a.counts.confirmed).toBe(0);
    expect(kinds(a, 'website')).toContain('language');
  });

  it('lets the user confirm a line by hand in such a message, and still holds what the AI pointed at', () => {
    const text = 'Bhai ek website chahiye jaldi, 5 pages ka, budget kam hai.';
    const at = text.indexOf('website');
    const a = run(text, [p('what', 'website'), p('pages', '5 pages')], { userLinks: [{ decision: 'what', start: at, end: at + 'website'.length }] });
    expect(status(a, 'what')).toBe('confirmed');
    expect(item(a, 'website').origin).toBe('user');
    expect(status(a, 'pages')).toBe('unclear');
    expect(kinds(a, '5 pages')).toContain('language');
  });

  it('catches Devanagari and leaves plain English alone', () => {
    expect(languageGuard('हमें एक वेबसाइट चाहिए website').ok).toBe(false);
    expect(languageGuard('Hi, we run a bakery in Pune and need a website.').ok).toBe(true);
  });
});

describe('editing', () => {
  const text = 'We need a website. It should take online orders if possible. Live by 20 December.';

  it('words the user points at go through the same checks', () => {
    const a = run(text, [], {
      userLinks: [
        { decision: 'what', start: text.indexOf('a website'), end: text.indexOf('a website') + 9 },
        { decision: 'features', start: text.indexOf('online orders'), end: text.indexOf('online orders') + 13 },
      ],
    });
    expect(item(a, 'a website')).toMatchObject({ origin: 'user', label: 'confirmed' });
    expect(item(a, 'online orders').label).toBe('unclear');
  });

  it('a detail the user types never counts as confirmed, and gets its own question', () => {
    const a = run(text, [p('what', 'a website')], { added: [{ id: 'a1', decision: 'hosting', text: 'I will host it on Vercel.' }] });
    expect(status(a, 'hosting')).toBe('missing');
    expect(a.questions.find((q) => q.kind === 'assumed')!.text).toBe("I've assumed I will host it on Vercel. Is that right?");
    expect(briefText(a)).toContain('You added (not confirmed): I will host it on Vercel.');
  });

  it('removing a link turns the decision back to Missing', () => {
    const a = run(text, [p('what', 'a website')]);
    const b = run(text, [p('what', 'a website')], { removed: [item(a, 'a website').id] });
    expect(status(b, 'what')).toBe('missing');
  });
});

describe('rules-only mode', () => {
  const text = 'We need a website with a contact form. Budget is Rs 20,000. Do not add a blog.';

  it('reads "Not checked", never "Missing", and confirms nothing by keyword alone', () => {
    const a = analyze({ text, pointers: localPointers(text), mode: 'rules' });
    expect(a.counts.missing).toBe(0);
    expect(a.counts.confirmed).toBe(0);
    expect(a.counts.notChecked).toBeGreaterThan(0);
    expect(a.items.find((i) => i.quote === 'a website')!.suggestion).toBe(true);
  });

  it('lets the user confirm a keyword match by linking it', () => {
    const at = text.indexOf('a website');
    const a = analyze({ text, pointers: localPointers(text), mode: 'rules', userLinks: [{ decision: 'what', start: at, end: at + 9 }] });
    expect(status(a, 'what')).toBe('confirmed');
  });

  it('still runs the word rules', () => {
    const t = 'Need a cheap website ASAP, maybe with a blog.';
    const a = analyze({ text: t, pointers: localPointers(t), mode: 'rules' });
    expect(status(a, 'deadline')).toBe('unclear');
    expect(status(a, 'budget')).toBe('unclear');
    expect(a.items.find((i) => i.quote === 'blog')!.label).toBe('unclear');
  });
});

describe('what the user copies', () => {
  const a = sample('bakery');

  it('the brief quotes the original and ends with the fixed line', () => {
    const brief = briefText(a);
    expect(brief).toContain('ORIGINAL REQUEST (unchanged)');
    expect(brief).toContain(SAMPLES[1].text);
    expect(brief.trim().endsWith(FOOTER)).toBe(true);
    expect(brief).toContain('Status: Not ready: 4 things to settle before you give a price');
  });

  it('the checklist tags every line with its source', () => {
    const list = checklistText(a);
    expect(list).toContain('[ ] "a website"  (Client said)');
    expect(list).toContain('[ ] "online orders if possible"  (To be confirmed)');
    expect(list).toContain('[ ] "Do not add a blog"  (Client said (a limit))');
  });

  it("the message starts by reading back the client's words", () => {
    const msg = messageText(a, { style: 'whatsapp', questions: a.questions.slice(0, 5), hints: true });
    const lines = msg.split('\n');
    expect(lines.indexOf('*What I have understood so far, in your words:*')).toBeLessThan(lines.indexOf('*What I still need from you:*'));
    expect(msg).toContain('• "a website"');
    expect(msg).toContain('(Answer: a calendar date)');
    expect(msg).not.toContain('online payment');
  });

  it('hints name the form of the answer and never suggest one', () => {
    for (const q of a.questions) expect(q.hint).not.toMatch(/\d/);
    const email = messageText(a, { style: 'email', questions: a.questions.slice(0, 2), hints: false });
    expect(email.startsWith('Subject: ')).toBe(true);
    expect(email).not.toContain('(Answer:');
  });
});

describe('one line per quote in what the user copies', () => {
  const text = 'Hi, I need a 5 page website for my dental clinic with an appointment form. Budget is Rs 25,000.';
  const a = run(text, [p('what', '5 page website'), p('pages', '5 page'), p('features', 'appointment form'), p('budget', 'Budget is Rs 25,000')]);

  it('keeps both decisions confirmed in the brief', () => {
    expect(status(a, 'what')).toBe('confirmed');
    expect(status(a, 'pages')).toBe('confirmed');
  });

  it('does not list "5 page" again when "5 page website" is already listed', () => {
    const list = checklistText(a);
    expect(list).toContain('[ ] "5 page website"  (Client said)');
    expect(list).not.toContain('[ ] "5 page"  ');
    const msg = messageText(a, { style: 'whatsapp', questions: [], hints: true });
    expect(msg).toContain('• "5 page website"');
    expect(msg).not.toContain('• "5 page"\n');
    expect(msg).toContain('• "Budget is Rs 25,000"');
  });

  it('does the same when both quotes are held back by a hedge', () => {
    const b = run('Maybe a 5 page website, we will see.', [p('what', '5 page website'), p('pages', '5 page')]);
    const rows = checklistText(b);
    expect(rows).toContain('"5 page website"  (To be confirmed)');
    expect(rows).not.toContain('"5 page"  ');
  });
});

describe('quote lookup helpers', () => {
  it('finds every place a quote occurs', () => {
    const hay = normalise('a blog here, a blog there');
    expect(findQuote(hay, 'a blog')).toHaveLength(2);
  });
});
