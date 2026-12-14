import { describe, expect, it } from 'vitest';
import { analyze, pointsBack, questionKind, sanitisePointers } from './analyze';
import { canon, findQuote, normalise, splitClauses, splitSentences } from './text';
import { findPrivateSpans, languageGuard, maskText } from './guards';
import { localPointers } from './localPointer';
import { SAMPLES } from './samples';
import { FOOTER, briefText, checklistText, messageText, signOffText } from './output';
import { checkScopeCreep } from './changes';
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

  it('"and all" leaves a list open only when nothing specific follows it', () => {
    // Found on the live site: "and all files in PNG and SVG" was read as an open list, and held back the date beside it.
    const a = run('I need a logo. Need it by 20 December 2026, and all files in PNG and SVG.', [p('what', 'a logo'), p('deadline', 'by 20 December 2026'), p('formats', 'PNG and SVG')], { kind: 'brand' });
    expect(status(a, 'deadline')).toBe('confirmed');
    expect(status(a, 'formats')).toBe('confirmed');
    // At the end of a list it still means "and the rest".
    const b = run('We need a website with a gallery, a contact form and all.', [p('features', 'a gallery, a contact form')]);
    expect(status(b, 'features')).toBe('unclear');
    expect(b.items.find((i) => i.decision === 'features')!.reasons.some((r) => r.kind === 'open-list')).toBe(true);
    const c = run('Pages: Home, About, Contact and all that.', [p('pages', 'Home, About, Contact')]);
    expect(status(c, 'pages')).toBe('unclear');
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

  it('uses the general checklist of five for a request that is not a website, an app or a logo', () => {
    const a = run('I need a brochure for my bakery by 5 January.', [p('what', 'a brochure'), p('deadline', 'by 5 January')]);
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
  // The word rules read English, Hinglish, and Devanagari Hindi/Marathi. Another script (such as Tamil) they cannot read.
  const OTHER_SCRIPT = 'எங்களுக்கு ஒரு website வேண்டும், 5 pages';

  it('nothing is confirmed when the message is in a script the word rules cannot read', () => {
    expect(languageGuard(OTHER_SCRIPT).ok).toBe(false);
    const a = run(OTHER_SCRIPT, [p('what', 'website'), p('pages', '5 pages')]);
    expect(a.counts.confirmed).toBe(0);
    expect(kinds(a, 'website')).toContain('language');
  });

  it('lets the user confirm a line by hand in such a message, and still holds what the AI pointed at', () => {
    const at = OTHER_SCRIPT.indexOf('website');
    const a = run(OTHER_SCRIPT, [p('what', 'website'), p('pages', '5 pages')], { userLinks: [{ decision: 'what', start: at, end: at + 'website'.length }] });
    expect(status(a, 'what')).toBe('confirmed');
    expect(item(a, 'website').origin).toBe('user');
    expect(status(a, 'pages')).toBe('unclear');
    expect(kinds(a, '5 pages')).toContain('language');
  });

  it('reads Devanagari and Hinglish, blocks unsupported scripts, and leaves plain English alone', () => {
    expect(languageGuard('எங்களுக்கு ஒரு वेबसाइट வேண்டும் website').ok).toBe(false);
    const deva = languageGuard('हमें एक वेबसाइट चाहिए website');
    expect(deva.ok).toBe(true);
    expect(deva.hinglish).toBe(true);
    expect(deva.devanagari).toBe(true);
    const english = languageGuard('Hi, we run a bakery in Pune and need a website.');
    expect(english.ok).toBe(true);
    expect(english.hinglish).toBe(false);
    const hinglish = languageGuard('Bhai ek website chahiye jaldi, 5 pages ka, budget kam hai.');
    expect(hinglish.ok).toBe(true);
    expect(hinglish.hinglish).toBe(true);
    // How the tool worked until 9 December 2026: the same message was held back whole.
    expect(languageGuard('Bhai ek website chahiye jaldi, 5 pages ka, budget kam hai.', true).ok).toBe(false);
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

describe('more project types: a mobile app, and logo and branding work', () => {
  const kindOf = (text: string, pointers: Pointer[] = []) => run(text, pointers).kind;

  it('picks the checklist from the words of the message, and a website word wins', () => {
    expect(kindOf('We need a mobile app for our gym.')).toBe('app');
    expect(kindOf('Android app chahiye, Play Store par daalna hai.')).toBe('app');
    expect(kindOf('Please design a logo for my cafe.')).toBe('brand');
    expect(kindOf('Need branding and a visiting card for my firm.')).toBe('brand');
    expect(kindOf('We need a website and a logo.')).toBe('website');
    expect(kindOf('We want a web app for bookings.')).toBe('website');
    expect(kindOf('I need a brochure by Friday.')).toBe('general');
  });

  it('does not take "we will send our logo" for a logo job', () => {
    expect(kindOf('I need a brochure. We will send our logo and the photos.')).toBe('general');
    expect(kindOf('Need a poster. I have a logo already.')).toBe('general');
  });

  it('follows the pointers when the words do not say', () => {
    expect(kindOf('Something for Android and iPhone, both.', [p('platforms', 'Android and iPhone, both')])).toBe('app');
    expect(kindOf('Three options please, in PNG.', [p('concepts', 'Three options'), p('formats', 'PNG')])).toBe('brand');
  });

  it('gives a mobile app its own ten decisions, six of them before a price', () => {
    const a = sample('app');
    expect(a.kind).toBe('app');
    expect(a.decisions.map((d) => d.id)).toEqual(['what', 'platforms', 'features', 'accounts', 'content', 'deadline', 'budget', 'design', 'publishing', 'support']);
    expect(a.decisions.filter((d) => d.tier === 'price').map((d) => d.id)).toEqual(['what', 'platforms', 'features', 'accounts', 'content', 'deadline']);
  });

  it('checks the app sample the same way as a website: quotes, labels, verdict, questions', () => {
    const a = sample('app');
    expect(a.counter).toBe('5 of 10 confirmed · 3 unclear · 2 missing');
    expect(a.verdict.headline).toBe('Not ready: 2 things to settle before you give a price');
    expect(status(a, 'platforms')).toBe('unclear');
    expect(item(a, 'Android first').label).toBe('confirmed');
    expect(kinds(a, 'iPhone maybe later')).toContain('hedge');
    expect(kinds(a, 'before Diwali')).toContain('relative-date');
    expect(status(a, 'accounts')).toBe('confirmed');
    expect(status(a, 'publishing')).toBe('confirmed');
    expect(status(a, 'support')).toBe('missing');
    // The saved pointers hold one claim that is not in the message. It is blocked.
    expect(a.blocked.map((b) => b.pointer.quote)).toEqual(['one year of free support is included']);
    expect(a.questions.slice(0, 2).map((q) => q.text)).toEqual([
      'You said "iPhone maybe later". Should I include this in the price?',
      'You said "before Diwali". Which calendar date is that?',
    ]);
    expect(a.questions.map((q) => q.text)).toContain('How many rounds of changes are included, and do you want support after the app is live?');
  });

  it('gives logo work its own ten decisions and checks the logo sample', () => {
    const a = sample('logo');
    expect(a.kind).toBe('brand');
    expect(a.decisions.map((d) => d.id)).toEqual(['what', 'usage', 'concepts', 'revisions', 'rights', 'deadline', 'budget', 'nametext', 'design', 'formats']);
    expect(a.counter).toBe('6 of 10 confirmed · 2 unclear · 2 missing');
    expect(a.verdict.headline).toBe('Not ready: 3 things to settle before you give a price');
    expect(kinds(a, '2-3 options')).toEqual(['range']);
    expect(kinds(a, 'minimal and classy')).toEqual(['vague', 'vague']);
    expect(status(a, 'formats')).toBe('confirmed');
    expect(status(a, 'rights')).toBe('missing');
    expect(a.blocked.map((b) => b.pointer.quote)).toEqual(['full copyright will be handed over']);
    expect(a.questions.filter((q) => q.blocker).map((q) => q.text)).toEqual([
      'You said "2-3 options". Which single figure should I plan for?',
      'How many rounds of changes on the chosen design should the price include?',
      'Will you own the final logo fully, with the editable source files, or only have the right to use it?',
    ]);
  });

  it('holds "Android or iPhone" as two answers, and asks which', () => {
    const a = run('We need an app. Android or iPhone, you decide.', [p('what', 'an app'), p('platforms', 'Android or iPhone')]);
    expect(status(a, 'platforms')).toBe('unclear');
    expect(kinds(a, 'Android or iPhone')).toContain('conflict');
    expect(a.questions.find((q) => q.decision === 'platforms')?.text).toContain('Which should I build for: one of them, or both?');
  });

  it('does not confirm file formats on "all formats", or a number of concepts given twice', () => {
    const a = run('I need a logo. Send it in all formats. Show me 3 concepts first. My partner wants 5 concepts.', [
      p('what', 'a logo'), p('formats', 'all formats'), p('concepts', '3 concepts'), p('concepts', '5 concepts'),
    ]);
    expect(a.kind).toBe('brand');
    expect(kinds(a, 'all formats')).toContain('vague');
    expect(status(a, 'formats')).toBe('unclear');
    expect(status(a, 'concepts')).toBe('unclear');
    expect(a.decisions.find((d) => d.id === 'concepts')?.conflict).toContain('different numbers of concepts');
  });

  it('keeps a client limit as a limit on the new lists too', () => {
    const a = run('We need a food delivery app. No ads please.', [p('what', 'a food delivery app'), p('none', 'No ads please')]);
    expect(a.items.find((i) => i.limit)?.quote).toBe('No ads please');
    expect(status(a, 'what')).toBe('confirmed');
  });

  it('points by keyword at the decisions of the checklist in rules-only mode', () => {
    const text = 'Need an Android app with login by OTP. Please publish it on the Play Store.';
    const found = localPointers(text).map((x) => x.decision);
    expect(found).toEqual(expect.arrayContaining(['what', 'platforms', 'accounts', 'publishing']));
    const logo = localPointers('I need a logo. 3 concepts, files in PNG and SVG, for the shop board and Instagram.').map((x) => x.decision);
    expect(logo).toEqual(expect.arrayContaining(['what', 'concepts', 'formats', 'usage']));
    // Rules-only mode confirms nothing by itself, on any list.
    const a = analyze({ text, pointers: localPointers(text), mode: 'rules' });
    expect(a.kind).toBe('app');
    expect(a.counts.confirmed).toBe(0);
  });

  it('has a name, a question, a reason and an answer form for every decision on every list', async () => {
    const { KINDS, infoFor, listFor, tierFor } = await import('./catalog');
    for (const kind of KINDS) {
      const list = listFor(kind);
      expect(list.length).toBe(kind === 'general' ? 5 : 10);
      for (const id of list) {
        const info = infoFor(id, kind);
        for (const text of [info.name, info.ask, info.why, info.hint]) expect(text.length).toBeGreaterThan(3);
      }
      expect(list.filter((id) => tierFor(id, kind) === 'price').length).toBe(kind === 'general' ? 4 : 6);
    }
  });
});

/* ================================================================== Round 3 */

describe('a reply from the client: the brief is updated, not started again', () => {
  const bakery = SAMPLES.find((x) => x.id === 'bakery')!;
  const first = () => analyze({ text: bakery.text, pointers: bakery.pointers, mode: 'sample' });
  const withReply = (text = bakery.reply!.text, pointers: Pointer[] = bakery.reply!.pointers) =>
    analyze({ text: bakery.text, pointers: bakery.pointers, mode: 'sample', replies: [{ text, pointers, mode: 'sample' }] });

  it('moves the verdict on the bakery sample', () => {
    const before = first();
    const after = withReply();
    expect(before.verdict.headline).toBe('Not ready: 4 things to settle before you give a price');
    expect(after.verdict.headline).toBe('Not ready: 1 thing to settle before you give a price');
    expect(before.counts.confirmed).toBe(2);
    expect(after.counts.confirmed).toBe(5);
  });

  it('keeps every position of the first message where it was', () => {
    const before = first();
    const after = withReply();
    expect(after.text.startsWith(bakery.text)).toBe(true);
    expect(after.parts).toHaveLength(2);
    for (const it of before.items) expect(after.items.find((x) => x.id === it.id)?.quote).toBe(it.quote);
  });

  it('quotes the reply for every line that changed', async () => {
    const { replyChanges } = await import('./changes');
    const list = replyChanges(first(), withReply(), 1);
    expect(list.verdictMoved).toBe(true);
    expect(list.changes.length).toBeGreaterThanOrEqual(5);
    for (const change of list.changes) {
      expect(change.quotes.length).toBeGreaterThan(0);
      for (const q of change.quotes) expect(bakery.reply!.text).toContain(q.quote);
    }
    expect(list.changes.find((x) => x.decision === 'pages')).toMatchObject({ from: 'unclear', to: 'confirmed', kind: 'settled' });
    expect(list.changes.find((x) => x.decision === 'deadline')).toMatchObject({ from: 'unclear', to: 'confirmed', kind: 'settled' });
    expect(list.changes.find((x) => x.decision === 'done')).toMatchObject({ from: 'missing', to: 'confirmed', kind: 'settled' });
  });

  it('says so when a reply reopens what was confirmed', async () => {
    const { replyChanges } = await import('./changes');
    const text = 'We need a website. 5 pages.';
    const base: Pointer[] = [p('what', 'a website'), p('pages', '5 pages')];
    const before = analyze({ text, pointers: base, mode: 'ai' });
    const after = analyze({ text, pointers: base, mode: 'ai', replies: [{ text: 'Maybe 8 pages, not sure yet.', pointers: [p('pages', '8 pages')] }] });
    expect(status(before, 'pages')).toBe('confirmed');
    expect(status(after, 'pages')).toBe('unclear');
    const change = replyChanges(before, after, 1).changes.find((x) => x.decision === 'pages')!;
    expect(change).toMatchObject({ from: 'confirmed', to: 'unclear', kind: 'reopened' });
    expect(change.why).toMatch(/Maybe|not sure/i);
  });

  it('ties each answer to the question it settles', async () => {
    const { replyChanges } = await import('./changes');
    const before = first();
    const list = replyChanges(before, withReply(), 1);
    const pages = list.changes.find((x) => x.decision === 'pages')!;
    expect(pages.settles).toEqual(['Your message gives more than one answer here: "5 pages" and "8". Which one should I plan for?']);
    expect(list.changes.find((x) => x.decision === 'deadline')!.settles).toEqual(['You said "live by next Friday". Which calendar date is that?']);
    expect(list.changes.find((x) => x.decision === 'done')!.settles).toEqual(['What must be working for you to call it finished?']);
    // Every question a settled line names was really in the list before the reply.
    for (const c of list.changes) for (const q of c.settles) expect(before.questions.map((x) => x.text)).toContain(q);
    // What the reply left open still has something to ask.
    expect(list.changes.find((x) => x.decision === 'budget')!.stillToAsk).toEqual(['You said "Budget is around 25,000". What is the exact budget figure?']);
    expect(list.changes.find((x) => x.decision === 'features')!.stillToAsk[0]).toMatch(/Which one should I go with\?$/);
  });

  it('a later clear answer settles an earlier vague one, and the old words stay on show', () => {
    const after = withReply();
    expect(status(after, 'pages')).toBe('confirmed');
    const old = item(after, 'About 5 pages');
    expect(old.label).toBe('unclear');
    expect(old.answered).toBe(true);
    expect(item(after, 'live by next Friday').answered).toBe(true);
    expect(status(after, 'deadline')).toBe('confirmed');
    // An answered line asks nothing any more.
    expect(after.questions.some((q) => /next Friday/.test(q.text))).toBe(false);
  });

  it('leaves what the reply says vaguely at Unclear', () => {
    const after = withReply();
    expect(status(after, 'budget')).toBe('unclear');
    expect(kinds(after, 'Budget is around 25,000')).toContain('approx');
    const list = withReply('Maybe 6 pages. We will decide the budget later.', [p('pages', '6 pages'), p('budget', 'decide the budget later')]);
    expect(status(list, 'pages')).toBe('unclear');
    expect(item(list, 'About 5 pages').answered).toBe(false);
  });

  it('shows a reply that contradicts the first message as two answers, with both quotes', () => {
    const after = withReply();
    expect(status(after, 'features')).toBe('unclear');
    const blog = item(after, 'add a blog');
    expect(blog.label).toBe('unclear');
    const reason = blog.reasons.find((r) => r.kind === 'conflict')!;
    expect(reason.check).toBe(5);
    expect(reason.text).toContain('"Do not add a blog"');
    expect(reason.text).toContain('"add a blog"');
    expect(after.questions[0].text).toBe('Your first message says "Do not add a blog" and your reply says "add a blog". Which one should I go with?');
    expect(after.questions[0].blocker).toBe(true);
  });

  it('two clear answers that differ are two answers, not a quiet overwrite', () => {
    const text = 'We need a website. 5 pages. Budget is 20,000.';
    const base: Pointer[] = [p('what', 'a website'), p('pages', '5 pages'), p('budget', 'Budget is 20,000')];
    const a = analyze({ text, pointers: base, mode: 'ai', replies: [{ text: 'Make it 8 pages. Budget is 30,000.', pointers: [p('pages', '8 pages'), p('budget', 'Budget is 30,000')] }] });
    expect(status(a, 'pages')).toBe('unclear');
    expect(status(a, 'budget')).toBe('unclear');
    expect(item(a, '5 pages').reasons.some((r) => r.kind === 'conflict')).toBe(true);
    expect(item(a, '8 pages').reasons.some((r) => r.kind === 'conflict')).toBe(true);
    // The same answer said twice is not a conflict.
    const same = analyze({ text, pointers: base, mode: 'ai', replies: [{ text: 'Yes, 5 pages.', pointers: [p('pages', '5 pages')] }] });
    expect(status(same, 'pages')).toBe('confirmed');
  });

  it('picking one of two answers deletes nothing: the other answer stays, set aside, and is not used', () => {
    const base = { text: bakery.text, pointers: bakery.pointers, mode: 'sample' as const, replies: [{ text: bakery.reply!.text, pointers: bakery.reply!.pointers, mode: 'sample' as const }] };
    const after = withReply();
    const limit = after.items.find((i) => i.limit && i.quote === 'Do not add a blog')!;
    // The user goes with the reply: "add a blog".
    const picked = analyze({ ...base, setAside: [limit.id] });
    expect(item(picked, 'add a blog').label).toBe('confirmed');
    expect(status(picked, 'features')).toBe('confirmed');
    expect(picked.verdict.headline).toBe('Ready to give a price');
    const kept = picked.items.find((i) => i.quote === 'Do not add a blog')!;
    expect(kept.setAside).toBe(true);
    expect(briefText(picked)).toContain('Set aside by you (you picked the other answer): "Do not add a blog"');
    expect(checklistText(picked)).not.toContain('Must not include');
    expect(picked.questions.some((q) => /Which one should I go with/.test(q.text))).toBe(false);
    // The user goes with the first message: the blog stays out, and the reply's request is kept as history.
    const other = analyze({ ...base, setAside: [item(after, 'add a blog').id] });
    expect(other.items.find((i) => i.limit)?.label).toBe('confirmed');
    expect(item(other, 'add a blog').setAside).toBe(true);
    expect(status(other, 'features')).toBe('confirmed');
    expect(checklistText(other)).toContain('"Do not add a blog"');
    expect(checklistText(other)).not.toContain('"add a blog"');
    // A confirmed answer that was set aside confirms nothing.
    const two = analyze({
      text: 'We need a website. 5 pages.',
      pointers: [p('what', 'a website'), p('pages', '5 pages')],
      mode: 'ai',
      replies: [{ text: 'Make it 8 pages.', pointers: [p('pages', '8 pages')] }],
    });
    expect(status(two, 'pages')).toBe('unclear');
    const eight = analyze({
      text: 'We need a website. 5 pages.',
      pointers: [p('what', 'a website'), p('pages', '5 pages')],
      mode: 'ai',
      replies: [{ text: 'Make it 8 pages.', pointers: [p('pages', '8 pages')] }],
      setAside: [item(two, '5 pages').id],
    });
    expect(status(eight, 'pages')).toBe('confirmed');
    expect(item(eight, '5 pages').setAside).toBe(true);
    expect(checklistText(eight)).toContain('"8 pages"');
    expect(checklistText(eight)).not.toContain('"5 pages"');
  });

  it('a pointer made for the reply cannot claim words from the first message', () => {
    const a = withReply('Sounds good.', [p('content', 'We will send all the text, photos and our logo'), p('hosting', 'we already have a domain')]);
    expect(a.blocked.filter((b) => b.part === 1)).toHaveLength(2);
    expect(a.items.filter((i) => i.part === 1)).toHaveLength(0);
  });

  it('a reply read by keyword rules alone confirms nothing', () => {
    const a = analyze({ text: bakery.text, pointers: bakery.pointers, mode: 'sample', replies: [{ text: '5 pages is enough.', pointers: [p('pages', '5 pages')], mode: 'rules' }] });
    expect(item(a, '5 pages').suggestion).toBe(true);
    expect(status(a, 'pages')).toBe('unclear');
    expect(item(a, 'About 5 pages').answered).toBe(false);
  });

  it('a clear "no" in the reply rules out what the first message only hedged', () => {
    const a = analyze({
      text: 'We need a website. Online payment if possible.',
      pointers: [p('what', 'a website'), p('features', 'Online payment')],
      mode: 'ai',
      replies: [{ text: 'No online payment.', pointers: [{ decision: 'none', heading: 'constraints', quote: 'No online payment' }] }],
    });
    expect(item(a, 'Online payment').ruledOut).toBe(true);
    expect(a.questions.some((q) => /Online payment/.test(q.text))).toBe(false);
  });

  it('writes the reply into the brief and the message, each quote with its message', () => {
    const after = withReply();
    const brief = briefText(after);
    expect(brief).toContain("CLIENT'S REPLY (unchanged)");
    expect(brief).toContain('ORIGINAL REQUEST (unchanged)');
    expect(brief).toContain('Client said (the reply): "5 pages"');
    expect(brief).toContain('Earlier wording, answered since (the first message): "About 5 pages"');
    expect(brief.endsWith(FOOTER)).toBe(true);
    const msg = messageText(after, { style: 'whatsapp', questions: after.questions.slice(0, 2), hints: false });
    expect(msg).toContain('Thanks for your reply');
    expect(checklistText(after)).not.toContain('About 5 pages');
  });

  it('a reply in a script the word rules cannot read holds back the reply, not the whole brief', () => {
    const a = analyze({
      text: 'We need a website. 5 pages.',
      pointers: [p('what', 'a website'), p('pages', '5 pages')],
      mode: 'ai',
      replies: [{ text: 'எங்களுக்கு blog வேண்டும் மற்றும் budget 20000', pointers: [p('features', 'blog'), p('budget', 'budget 20000')] }],
    });
    expect(a.english.ok).toBe(false);
    expect(a.english.why).toMatch(/^The reply: /);
    expect(status(a, 'what')).toBe('confirmed');
    expect(status(a, 'pages')).toBe('confirmed');
    expect(kinds(a, 'blog')).toContain('language');
    expect(status(a, 'budget')).toBe('unclear');
  });

  it('rewrites the message to the client after a reply: settled questions go, the new answers are read back', () => {
    const before = first();
    const after = withReply();
    const msg = messageText(after, { style: 'whatsapp', questions: after.questions.slice(0, 5), hints: false });
    expect(msg).toContain('Thanks for your reply');
    // The three questions the reply settled are gone.
    for (const q of before.questions.filter((x) => x.blocker && /5 pages|next Friday|call it finished/.test(x.text))) expect(msg).not.toContain(q.text);
    expect(msg).not.toContain('Which calendar date is that?');
    expect(msg).not.toContain('What must be working');
    // What is still open is asked, with both answers quoted.
    expect(msg).toContain('Your first message says "Do not add a blog" and your reply says "add a blog". Which one should I go with?');
    expect(msg).toContain('What is the exact budget figure?');
    // The read-back leads with what the reply said.
    expect(msg).toContain('"5 pages"');
    expect(msg).toContain('"live by 20 December 2026"');
    expect(msg).not.toContain('"About 5 pages"');
  });

  it('handles a second reply the same way', () => {
    const a = analyze({
      text: bakery.text,
      pointers: bakery.pointers,
      mode: 'sample',
      replies: [
        { text: bakery.reply!.text, pointers: bakery.reply!.pointers, mode: 'sample' },
        { text: 'Budget is 25,000 final.', pointers: [p('budget', 'Budget is 25,000')], mode: 'ai' },
      ],
    });
    expect(a.parts.map((x) => x.name)).toEqual(['the first message', 'reply 1', 'reply 2']);
    expect(status(a, 'budget')).toBe('confirmed');
    expect(item(a, 'Budget is around 25,000').answered).toBe(true);
  });
});

describe('Hinglish: Hindi words in English letters get their own word rules', () => {
  const hi = (text: string, pointers: Pointer[]) => run(text, pointers);

  it('switches the Hindi lists on for a Hinglish message and off again afterwards', () => {
    const a = hi('Bhai ek website chahiye jaldi, 5 pages ka, budget kam hai.', [p('what', 'website'), p('pages', '5 pages'), p('deadline', 'jaldi'), p('budget', 'budget kam hai')]);
    expect(a.english.ok).toBe(true);
    expect(a.hinglish.length).toBeGreaterThan(1);
    expect(status(a, 'what')).toBe('confirmed');
    expect(status(a, 'pages')).toBe('confirmed');
    expect(kinds(a, 'jaldi')).toContain('vague');
    expect(kinds(a, 'budget kam hai')).toContain('vague');
    // An English message straight after it is read by the English lists only.
    const english = run('We sell yoga mat sets. We need a website.', [p('what', 'a website')]);
    expect(english.hinglish).toEqual([]);
    expect(status(english, 'what')).toBe('confirmed');
  });

  it('reads "nahi chahiye" after the thing as the client ruling it out', () => {
    const a = hi('Mujhe website chahiye. 5 pages honge. Blog nahi chahiye.', [p('what', 'website'), p('pages', '5 pages'), p('features', 'Blog')]);
    expect(a.items.find((i) => i.limit)?.quote).toBe('Blog nahi chahiye');
    expect(item(a, 'Blog').ruledOut).toBe(true);
    expect(status(a, 'pages')).toBe('confirmed');
    const mat = hi('Website chahiye mujhe. Online payment mat rakho abhi.', [p('what', 'Website'), p('features', 'Online payment')]);
    expect(item(mat, 'Online payment').label).toBe('unclear');
  });

  it('holds back hedges and put-offs: shayad, baad mein, dekhte hain', () => {
    const a = hi('Website chahiye hume. Online payment shayad baad mein. Blog ka dekhte hain.', [p('what', 'Website'), p('features', 'Online payment'), p('features', 'Blog')]);
    expect(kinds(a, 'Online payment')).toEqual(expect.arrayContaining(['hedge']));
    expect(kinds(a, 'Blog')).toContain('deferral');
    expect(status(a, 'features')).toBe('unclear');
    expect(status(a, 'what')).toBe('confirmed');
  });

  it('keeps "not now" on the thing it stands beside', () => {
    const a = hi('App banwana hai mujhe. Android pe chahiye, iPhone abhi nahi.', [p('what', 'App'), p('platforms', 'Android'), p('platforms', 'iPhone')]);
    expect(item(a, 'Android').label).toBe('confirmed');
    expect(item(a, 'iPhone').label).toBe('unclear');
  });

  it('never works out a Hinglish date either: kal, agle hafte, 10 din me, Diwali se pehle', () => {
    for (const when of ['kal tak', 'agle hafte tak', '10 din me', 'Diwali se pehle', 'is mahine ke end tak']) {
      const text = `Mujhe website chahiye, ${when} de dena bhai.`;
      const a = hi(text, [p('what', 'website'), p('deadline', when)]);
      expect(status(a, 'deadline'), when).toBe('unclear');
      expect(kinds(a, when), when).toContain('relative-date');
    }
    const fixed = hi('Mujhe website chahiye, 20 December 2026 tak de dena bhai.', [p('deadline', '20 December 2026 tak')]);
    expect(status(fixed, 'deadline')).toBe('confirmed');
  });

  it('flags Hinglish ranges and rough numbers', () => {
    const a = hi('Logo banana hai mere cafe ke liye. Do teen options bhej dena. Budget lagbhag 5000 hai.', [p('what', 'Logo'), p('concepts', 'Do teen options'), p('budget', 'Budget lagbhag 5000')]);
    expect(a.kind).toBe('brand');
    expect(kinds(a, 'Do teen options')).toContain('range');
    expect(kinds(a, 'Budget lagbhag 5000')).toContain('approx');
    const b = hi('Website chahiye bhai, budget 20k ke around hai.', [p('budget', 'budget 20k')]);
    expect(kinds(b, 'budget 20k')).toContain('approx');
    const c = hi('Website chahiye bhai, budget 20 hazaar hai.', [p('budget', 'budget 20 hazaar')]);
    expect(status(c, 'budget')).toBe('confirmed');
  });

  it('treats a Hinglish question about the project as a question, and a price request as a request', () => {
    const q = hi('Website chahiye mujhe. Kya blog bhi ho sakta hai?', [p('what', 'Website'), p('features', 'blog')]);
    expect(item(q, 'blog').label).toBe('unclear');
    const r = hi('Kya aap website bana sakte ho mere liye?', [p('what', 'website')]);
    expect(status(r, 'what')).toBe('confirmed');
  });

  it('switches the Hindi lists on for one Hindi caution word in an English sentence', () => {
    const a = hi('I need a logo for my shop. 3 options. Budget 5000 ke around.', [p('what', 'a logo'), p('concepts', '3 options'), p('budget', 'Budget 5000 ke around')]);
    expect(a.hinglish).toEqual(['ke']);
    expect(status(a, 'budget')).toBe('unclear');
    expect(kinds(a, 'Budget 5000 ke around')).toContain('approx');
    expect(status(a, 'concepts')).toBe('confirmed');
    const b = hi('We need a website with a blog shayad, and 5 pages.', [p('features', 'a blog'), p('pages', '5 pages')]);
    expect(item(b, 'a blog').label).toBe('unclear');
    // One word that is also English does not: "a mere 5 pages".
    expect(run('We need a mere 5 pages for the launch site.', [p('pages', '5 pages')]).hinglish).toEqual([]);
    expect(run('The app must run on the iPhone SE as well.', [p('platforms', 'iPhone SE')]).hinglish).toEqual([]);
  });

  it('lets a Hindi "nahi" rule out what stands before it, and not what comes after the next comma', () => {
    const a = hi('Website chahiye mujhe. Itna nahi, 20k tak hi budget hai.', [p('what', 'Website'), p('budget', '20k tak hi budget')]);
    expect(item(a, '20k tak hi budget').label).toBe('confirmed');
    // What stands BEFORE the "nahi" is ruled out, however long the list is.
    const b = hi('Website chahiye mujhe. Blog, login, payment nahi chahiye.', [p('what', 'Website'), p('features', 'Blog'), p('features', 'login')]);
    expect(item(b, 'Blog').label).toBe('unclear');
    expect(item(b, 'login').label).toBe('unclear');
  });

  it('reads "nahi chahiye abhi" as not needed for now, which keeps it open', () => {
    const a = hi('Website chahiye mujhe. Online payment nahi chahiye abhi.', [p('what', 'Website'), p('features', 'Online payment')]);
    expect(item(a, 'Online payment').ruledOut).toBe(false);
    expect(kinds(a, 'Online payment')).toContain('hedge');
    const b = hi('Logo chahiye bhai. Files sab formats me de dena.', [p('what', 'Logo'), p('formats', 'sab formats')]);
    expect(status(b, 'formats')).toBe('unclear');
  });

  it('leaves the list open on "wagairah"', () => {
    const a = hi('Website chahiye jisme Home, About, Contact wagairah pages ho.', [p('pages', 'Home, About, Contact')]);
    expect(kinds(a, 'Home, About, Contact')).toContain('open-list');
  });
});

describe('a pasted WhatsApp chat: only the client\'s own lines are read', () => {
  const chat = [
    '12/12/26, 10:15 pm - Riya Bakes: Hi, website chahiye mere bakery ke liye',
    '12/12/26, 10:16 pm - Riya Bakes: 5-6 pages, online order bhi',
    '12/12/26, 10:17 pm - Saachi: Sure! Kitne pages chahiye exactly? Blog bhi add kar du?',
    '12/12/26, 10:18 pm - Riya Bakes: 6 pages final',
    'blog nahi chahiye',
    '12/12/26, 10:19 pm - Saachi: Budget 30000 lagega',
    '12/12/26, 10:21 pm - Riya Bakes: budget 20k ke around hai',
    '12/12/26, 10:22 pm - Riya Bakes: 20 December tak chahiye',
  ].join('\n');
  const pointers: Pointer[] = [
    p('what', 'website'), p('pages', '5-6 pages'), p('features', 'online order'), p('pages', '6 pages'),
    { decision: 'none', heading: 'constraints', quote: 'blog nahi chahiye' }, p('features', 'blog'),
    p('budget', 'Budget 30000'), p('budget', 'budget 20k ke around'), p('deadline', '20 December tak'),
  ];

  it('recognises the senders and the times in the three common layouts', async () => {
    const { readChat } = await import('./chat');
    const android = readChat(chat)!;
    expect(android.senders.map((x) => x.name)).toEqual(['Riya Bakes', 'Saachi']);
    expect(android.client).toBe('Riya Bakes');
    expect(android.turns.map((t) => t.time)).toEqual(['10:15 pm', '10:18 pm', '10:21 pm']);
    const iphone = readChat('[12/12/26, 10:15:03 PM] Riya: I need a logo for my cafe\n[12/12/26, 10:15:40 PM] Saachi: Sure, how many options?\n[12/12/26, 10:16:10 PM] Riya: 3 options. PNG and SVG files.')!;
    expect(iphone.client).toBe('Riya');
    expect(iphone.turns).toHaveLength(2);
    const web = readChat('[10:15 pm, 12/12/2026] Riya: App chahiye tiffin service ke liye\n[10:16 pm, 12/12/2026] Dev Studio: Android ya iPhone?\n[10:17 pm, 12/12/2026] Riya: Android first')!;
    expect(web.senders).toHaveLength(2);
    expect(web.turns.map((t) => t.time)).toEqual(['10:15 pm', '10:17 pm']);
    // An ordinary message is not a chat, even when it holds a date and a colon.
    expect(readChat('Hi, I need a website. Launch: 12/12/26, 10:15 pm. Budget: 20k')).toBeNull();
    expect(readChat('Notes from the call\n12/12/26, 10:15 pm - Riya: hello')).toBeNull();
  });

  it('uses only the client\'s lines as the source, and blocks a quote from the other person', () => {
    const a = run(chat, pointers);
    expect(a.parts[0].chat?.client).toBe('Riya Bakes');
    expect(a.blocked.map((b) => b.pointer.quote)).toEqual(['Budget 30000']);
    expect(a.masked).not.toContain('Saachi');
    expect(a.masked).not.toContain('30000');
    expect(a.masked).not.toContain('10:15');
    expect(a.masked).toContain('website chahiye mere bakery ke liye');
    for (const it of a.items) expect(a.outside.some((o) => o.start < it.end && it.start < o.end)).toBe(false);
  });

  it('never lets a quote run across a chat header', () => {
    const a = run(chat, [p('pages', 'online order bhi 6 pages final')]);
    expect(a.items.some((i) => i.decision === 'pages')).toBe(false);
    expect(a.blocked).toHaveLength(1);
    for (const it of a.items) expect(it.quote).not.toMatch(/10:1\d|Riya|Saachi/);
  });

  it('does not let the user link the other person\'s words either', () => {
    const at = chat.indexOf('Budget 30000');
    const a = run(chat, [], { userLinks: [{ decision: 'budget', start: at, end: at + 'Budget 30000'.length }] });
    expect(a.items.filter((i) => i.origin === 'user')).toHaveLength(0);
    expect(status(a, 'budget')).toBe('missing');
  });

  it('reads the chat as a conversation: a later clear line settles an earlier vague one', () => {
    const a = run(chat, pointers);
    expect(a.turns.map((t) => t.name)).toEqual(['the 10:15 pm message', 'the 10:18 pm message', 'the 10:21 pm message']);
    expect(status(a, 'pages')).toBe('confirmed');
    expect(item(a, '5-6 pages').answered).toBe(true);
    expect(item(a, '6 pages').label).toBe('confirmed');
    expect(item(a, 'blog').ruledOut).toBe(true);
    expect(status(a, 'budget')).toBe('unclear');
    expect(status(a, 'deadline')).toBe('confirmed');
  });

  it('shows two clear answers in one chat as two answers, naming both times', () => {
    const text = '[12/12/26, 10:15:03 PM] Riya: I need a logo for my cafe. 3 options please.\n[12/12/26, 10:15:40 PM] Saachi: Sure\n[12/12/26, 10:20:10 PM] Riya: Make it 5 options.';
    const a = run(text, [p('what', 'a logo'), p('concepts', '3 options'), p('concepts', '5 options')]);
    expect(status(a, 'concepts')).toBe('unclear');
    expect(a.questions.map((q) => q.text)).toContain('Your 10:15 pm message says "3 options" and your 10:20 pm message says "5 options". Which one should I go with?');
  });

  it('reads the other person instead when the user says they are the client', () => {
    const a = run(chat, [p('budget', 'Budget 30000'), p('what', 'website')], { client: 'Saachi' });
    expect(a.parts[0].chat).toMatchObject({ client: 'Saachi', guessed: false });
    expect(item(a, 'Budget 30000').label).toBe('confirmed');
    expect(a.blocked.map((b) => b.pointer.quote)).toEqual(['website']);
  });

  it('reads a chat whose client is an unsaved phone number, and sends neither the number nor the other person', async () => {
    const { readChat } = await import('./chat');
    const { textForAI } = await import('./sent');
    const text = [
      '14/12/26, 9:02 am - +91 98201 44510: Hi, need a website for my shop',
      '14/12/26, 9:03 am - Dev Studio: Sure, kitne pages chahiye?',
      '14/12/26, 9:05 am - +91 98201 44510: 5 pages. Call me on 98201 44510 after 6',
    ].join('\n');
    const read = readChat(text)!;
    expect(read.senders.map((x) => x.name)).toEqual(['+91 98201 44510', 'Dev Studio']);
    expect(read.client).toBe('+91 98201 44510');
    const sent = textForAI(text);
    expect(sent).not.toContain('98201');
    expect(sent).not.toContain('Dev Studio');
    expect(sent).not.toContain('kitne pages');
    expect(sent).toContain('need a website for my shop');
    expect(sent).toContain('5 pages. Call me on [phone');
    const a = run(text, [p('what', 'a website'), p('pages', '5 pages'), p('pages', 'kitne pages')]);
    expect(a.parts[0].chat?.client).toBe('+91 98201 44510');
    expect(status(a, 'what')).toBe('confirmed');
    expect(status(a, 'pages')).toBe('confirmed');
    expect(a.blocked.map((b) => b.pointer.quote)).toEqual(['kitne pages']);
  });

  it('skips the lines WhatsApp writes itself: media, deleted and edited marks, the encryption notice', async () => {
    const { textForAI } = await import('./sent');
    const text = [
      '12/12/26, 6:39 pm - Messages and calls are end-to-end encrypted. Only people in this chat can read, listen to, or share them.',
      '12/12/26, 6:40 pm - Meera: <Media omitted>',
      '12/12/26, 6:40 pm - Meera: This message was deleted',
      '12/12/26, 6:41 pm - Meera: I need a logo, 3 options <This message was edited>',
      '12/12/26, 6:42 pm - Aarav: image omitted',
    ].join('\n');
    expect(textForAI(text)).toBe('I need a logo, 3 options');
    const a = run(text, [p('what', 'a logo'), p('concepts', '3 options'), p('none', 'Media omitted'), p('none', 'This message was deleted'), p('none', 'end-to-end encrypted')]);
    expect(a.blocked).toHaveLength(3);
    expect(status(a, 'concepts')).toBe('confirmed');
    for (const it of a.items) expect(it.quote).not.toMatch(/omitted|deleted|edited|encrypted/);
  });

  it('keeps a plain message exactly as it was: one part, one turn, nothing outside', () => {
    const a = run('We need a website. 5 pages.', [p('what', 'a website'), p('pages', '5 pages')]);
    expect(a.parts).toHaveLength(1);
    expect(a.turns).toHaveLength(1);
    expect(a.outside).toEqual([]);
    expect(a.items.every((i) => i.part === 0 && i.turn === 0 && !i.answered)).toBe(true);
  });
});

/* ================================================================== Final Round Upgrades */

describe('Hindi budget ceilings and comma-scoped removal words', () => {
  it('recognizes Hindi budget ceilings ("se zyada nahi", "ke andar", "se upar nahi", "tak max") as confirmed', () => {
    for (const [text, quote] of [
      ['Website chahiye. Budget 50 hazaar se zyada nahi.', 'Budget 50 hazaar se zyada nahi'],
      ['Website chahiye. Budget 50,000 ke andar.', 'Budget 50,000 ke andar'],
      ['Website chahiye. Budget 50k se upar nahi.', 'Budget 50k se upar nahi'],
      ['Website chahiye. Budget 50 hazaar tak max.', 'Budget 50 hazaar tak max'],
      ['Website chahiye. Budget maximum 50k tak.', 'Budget maximum 50k tak'],
    ]) {
      const a = run(text, [p('what', 'Website'), p('budget', quote)]);
      expect(status(a, 'budget'), text).toBe('confirmed');
      expect(item(a, quote).label, text).toBe('confirmed');
    }
    // Approximate Hinglish budgets remain Unclear.
    for (const [text, quote] of [
      ['Website chahiye. Budget 50 hazaar ke around hai.', 'Budget 50 hazaar ke around'],
      ['Website chahiye. Budget lagbhag 50,000 hai.', 'Budget lagbhag 50,000'],
    ]) {
      const a = run(text, [p('what', 'Website'), p('budget', quote)]);
      expect(status(a, 'budget'), text).toBe('unclear');
    }
  });

  it('scopes removal words to local comma and conjunction segments', () => {
    const a = run('Skip the blog, add a Gallery page.', [p('features', 'the blog'), p('pages', 'Gallery page'), p('features', 'Gallery page')]);
    expect(item(a, 'the blog').ruledOut).toBe(true);
    expect(item(a, 'Gallery page').label).toBe('confirmed');
    expect(status(a, 'features')).toBe('confirmed');

    const b = run('No blog, add a Gallery page.', [p('features', 'blog'), p('features', 'Gallery page')]);
    expect(item(b, 'blog').ruledOut).toBe(true);
    expect(item(b, 'Gallery page').label).toBe('confirmed');

    const c = run('Skip the blog and add a Gallery page.', [p('features', 'blog'), p('features', 'Gallery page')]);
    expect(item(c, 'blog').ruledOut).toBe(true);
    expect(item(c, 'Gallery page').label).toBe('confirmed');

    const d = run('Blog nahi chahiye aur gallery page add karo.', [p('features', 'Blog'), p('features', 'gallery page')]);
    expect(item(d, 'Blog').ruledOut).toBe(true);
    expect(item(d, 'gallery page').label).toBe('confirmed');

    // "Do not add a blog" stays intact and is not split at "add".
    const e = run('Do not add a blog.', [p('features', 'a blog')]);
    expect(item(e, 'a blog').ruledOut).toBe(true);
  });
});

describe('Devanagari Hindi and Marathi support', () => {
  it('allows Devanagari Hindi & Marathi through the language guard and flags negations, hedges, vague words and relative dates', () => {
    const mr = run(
      'मला वेबसाइट पाहिजे, 5 pages. ब्लॉग नको. ऑनलाइन पेमेंट कदाचित नंतर. लवकर हवी आहे, पुढच्या आठवड्यात. बजेट अंदाजे 25000.',
      [
        p('what', 'वेबसाइट'),
        p('pages', '5 pages'),
        p('features', 'ब्लॉग'),
        p('features', 'ऑनलाइन पेमेंट'),
        p('deadline', 'पुढच्या आठवड्यात'),
        p('budget', 'बजेट अंदाजे 25000'),
      ],
    );
    expect(mr.english.ok).toBe(true);
    expect(mr.devanagari).toBe(true);
    expect(status(mr, 'what')).toBe('confirmed');
    expect(status(mr, 'pages')).toBe('confirmed');
    expect(item(mr, 'ब्लॉग').ruledOut).toBe(true);
    expect(kinds(mr, 'ऑनलाइन पेमेंट')).toContain('hedge');
    expect(kinds(mr, 'पुढच्या आठवड्यात')).toContain('relative-date');
    expect(kinds(mr, 'बजेट अंदाजे 25000')).toContain('approx');

    const hi = run(
      'मुझे वेबसाइट चाहिए। ब्लॉग नहीं चाहिए। पेमेंट शायद बाद में या अभी नहीं। कल तक चाहिए, लगभग 20000 बजट।',
      [
        p('what', 'वेबसाइट'),
        p('features', 'ब्लॉग'),
        p('features', 'पेमेंट'),
        p('deadline', 'कल तक'),
        p('budget', 'लगभग 20000 बजट'),
      ],
    );
    expect(hi.english.ok).toBe(true);
    expect(hi.devanagari).toBe(true);
    expect(status(hi, 'what')).toBe('confirmed');
    expect(item(hi, 'ब्लॉग').ruledOut).toBe(true);
    expect(item(hi, 'पेमेंट').label).toBe('unclear');
    expect(kinds(hi, 'कल तक')).toContain('relative-date');
    expect(kinds(hi, 'लगभग 20000 बजट')).toContain('approx');
  });

  it('catches Marathi "नाही", "उद्या", and "अजून नाही"', () => {
    const a = run('वेबसाइट हवी आहे. गॅलरी नाही. पेमेंट अजून नाही. उद्या द्या.', [
      p('what', 'वेबसाइट'),
      p('features', 'गॅलरी'),
      p('features', 'पेमेंट'),
      p('deadline', 'उद्या'),
    ]);
    expect(status(a, 'what')).toBe('confirmed');
    expect(item(a, 'गॅलरी').label).toBe('unclear');
    expect(kinds(a, 'गॅलरी')).toContain('negation');
    expect(kinds(a, 'पेमेंट')).toContain('hedge');
    expect(kinds(a, 'उद्या')).toContain('relative-date');
  });
});

describe('sign-off, fill-in-the-blank WhatsApp prompts, and scope-creep check', () => {
  it('generates a verbatim Client Sign-Off message ending with the lock-in prompt', () => {
    const a = run('We need a website with 4 pages: Home, Menu, About, Contact. Do not add a blog. Budget is Rs 25,000.', [
      p('what', 'a website'),
      p('pages', '4 pages: Home, Menu, About, Contact'),
      p('budget', 'Budget is Rs 25,000'),
    ]);
    const signOff = signOffText(a, 'en');
    expect(signOff).toContain('*What is being made:* "a website"');
    expect(signOff).toContain('*Pages:* "4 pages: Home, Menu, About, Contact"');
    expect(signOff).toContain('*Budget:* "Budget is Rs 25,000"');
    expect(signOff).toContain('Do not add a blog');
    expect(signOff.trim().endsWith('Please reply "Confirmed" to lock this scope before we start.')).toBe(true);

    // Hindi/Marathi sign-off keeps client quotes verbatim and untranslated.
    const hiSignOff = signOffText(a, 'hi');
    expect(hiSignOff).toContain('"4 pages: Home, Menu, About, Contact"');
    expect(hiSignOff).toContain('"Budget is Rs 25,000"');
    expect(hiSignOff).toContain('"Confirmed"');
  });

  it('formats WhatsApp questions with numbered fill-in-the-blank prompts and parses inline replies', () => {
    const a = sample('short');
    const wa = messageText(a, { style: 'whatsapp', questions: a.questions.slice(0, 3), hints: true, lang: 'en' });
    expect(wa).toContain('1. Pages — Which pages should the website have? (Answer: a list of page names): ___');
    expect(wa).toContain('2. Features — What should visitors be able to do on it? (Answer: a list): ___');

    const reply = '1. Pages — Which pages should the website have?: Home, About, Menu, Contact\n2. Features — What should visitors be able to do on it?: Contact form and WhatsApp chat';
    const ptrs = localPointers(reply, 'website');
    expect(ptrs.some((x) => x.decision === 'pages' && x.quote === 'Home, About, Menu, Contact')).toBe(true);
    expect(ptrs.some((x) => x.decision === 'features' && x.quote.includes('Contact form'))).toBe(true);
  });

  it('flags newly requested features and pages outside the original confirmed brief', () => {
    const orig = run('We need a website with 4 pages: Home, Menu, About, Contact. It needs a contact form. Do not add a blog.', [
      p('what', 'a website'),
      p('pages', '4 pages: Home, Menu, About, Contact'),
      p('features', 'a contact form'),
      p('features', 'a blog'),
    ]);
    const report = checkScopeCreep(orig, 'Can you also add a contact form, a blog, a Gallery page, and WhatsApp chatbot?');
    expect(report.inScope.some((i) => /contact form/i.test(i.quote))).toBe(true);
    expect(report.newRequests.some((i) => /blog/i.test(i.quote) && i.previouslyRuledOut)).toBe(true);
    expect(report.newRequests.some((i) => /Gallery page/i.test(i.quote))).toBe(true);
    expect(report.newRequests.some((i) => /WhatsApp chatbot/i.test(i.quote))).toBe(true);
  });
});
