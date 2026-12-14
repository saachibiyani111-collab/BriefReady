import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';
import { SAMPLES } from './core/samples';
import { proofView } from './components/proofView';
import savedProof from './components/proof.saved.json';
import { Safety } from './components/Safety';

const answer = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** The verdict at the top of the brief. */
const verdict = () => document.querySelector('.verdict-head')?.textContent ?? '';

/** The whole text of the AI status in the header. */
const aiStatus = () => document.querySelector('.ai')?.textContent ?? '';

describe('the screen', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('runs a sample from paste to verdict without any server', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Short and vague/ }));
    expect(screen.getByText('Not ready: 5 things to settle before you give a price')).toBeTruthy();
    expect(screen.getByRole('group', { name: '1 of 10 confirmed · 2 unclear · 7 missing' })).toBeTruthy();
    expect(screen.getByText(/Sample run\./)).toBeTruthy();
  });

  it('sends only the masked text, and shows what the AI pointed at', async () => {
    const fetchMock = vi.fn(async () =>
      answer({ model: 'mock', pointers: [{ decision: 'what', heading: 'deliverables', quote: 'a website' }, { decision: 'budget', heading: 'constraints', quote: 'a budget of one lakh' }] }),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);
    fireEvent.change(screen.getByLabelText(/The client.s message/), { target: { value: 'We need a website. Mail me at asha@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check this request' }));
    await waitFor(() => screen.getByText(/Checked with the live AI/));
    const calls = fetchMock.mock.calls as unknown as [string, { method: string; body: string }][];
    const sent = JSON.parse(calls.find((c) => c[1].method === 'POST')![1].body).text;
    expect(sent).not.toContain('asha@example.com');
    expect(sent).toContain('We need a website.');
    expect(screen.getByText('AI pointed at 2 phrases · 1 found · 1 blocked · 0 made Unclear by word rules')).toBeTruthy();
  });

  it('falls back to the word rules when the AI is not there', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer({ error: 'rate' }, 429)));
    render(<App />);
    fireEvent.change(screen.getByLabelText(/The client.s message/), { target: { value: 'Build a modern website quickly' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check this request' }));
    await waitFor(() => screen.getByText(/The AI step did not run\./));
    expect(screen.getByText(/The free AI allowance is used up/)).toBeTruthy();
    expect(screen.getByRole('group', { name: '0 of 10 confirmed · 2 unclear · 8 not checked' })).toBeTruthy();
  });

  it('marks a typed detail as the user’s own and asks the client to confirm it', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Short and vague/ }));
    const hosting = screen.getByRole('region', { name: /Hosting and domain/ });
    fireEvent.click(within(hosting).getByText('+ Add a detail yourself'));
    fireEvent.change(within(hosting).getByRole('textbox'), { target: { value: 'I will arrange the hosting' } });
    fireEvent.click(within(hosting).getByRole('button', { name: 'Add' }));
    expect(within(hosting).getByText(/You added \(not confirmed\)/)).toBeTruthy();
    expect(within(hosting).getByText('Missing')).toBeTruthy();
    expect(screen.getByText("I've assumed I will arrange the hosting. Is that right?")).toBeTruthy();
    expect(screen.getByRole('group', { name: '1 of 10 confirmed · 2 unclear · 7 missing' })).toBeTruthy();
  });

  it('removing a link changes the verdict, and the check is saved in the browser', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Short and vague/ }));
    const what = screen.getByRole('region', { name: /What is being made/ });
    fireEvent.click(within(what).getByRole('button', { name: /Remove the link/ }));
    expect(screen.getByText('Not ready: 6 things to settle before you give a price')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Check another request/ }));
    expect(screen.getByText('My Briefs')).toBeTruthy();
    expect(JSON.parse(window.localStorage.getItem('briefready.sessions.v1') ?? '[]')).toHaveLength(1);
  });

  it('lets the user edit the text before copying it', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Bakery message/ }));
    const box = screen.getByLabelText(/Questions for WhatsApp: edit before copying/) as HTMLTextAreaElement;
    expect(box.value).toContain('*What I still need from you:*');
    expect(box.value).toContain('• "a website"');
    fireEvent.change(box, { target: { value: 'My own words' } });
    expect(screen.getByText('Edited by you.')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Draft brief' }));
    const brief = screen.getByLabelText(/Draft brief: edit before copying/) as HTMLTextAreaElement;
    expect(brief.value.trim().endsWith('Items marked To be confirmed are not yet included in the price or timeline.')).toBe(true);
  });
  it('shows one real marked-up request on the start screen, taken from the engine', () => {
    render(<App />);
    const proof = screen.getByRole('complementary', { name: /An example, checked by BriefReady/ });
    expect(within(proof).getByText('Not ready: 5 things to settle before you give a price')).toBeTruthy();
    expect(within(proof).getByText(/7 decisions are not in the message/)).toBeTruthy();
    expect(within(proof).getAllByText('Unclear')).toHaveLength(2);
    fireEvent.click(within(proof).getByRole('button', { name: 'Open this example' }));
    expect(screen.getByText(/Sample run\./)).toBeTruthy();
  });

  it('says in the header whether the live AI is on, before anything is run', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer({ ready: false })));
    render(<App />);
    await waitFor(() => expect(aiStatus()).toBe('Live AI is off: word rules only'));
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async () => answer({ ready: true })));
    render(<App />);
    await waitFor(() => screen.getByText(/Live AI is ready/));
  });

  it('points at the box when the main button is pressed with nothing pasted', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Check this request' }));
    expect(screen.getByText(/Paste the client.s message first, or open a sample\./)).toBeTruthy();
  });

  it('draws one block per decision in the meter, each a link to its row', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Bakery message/ }));
    const meter = screen.getByRole('group', { name: '2 of 10 confirmed · 3 unclear · 5 missing' });
    const blocks = within(meter).getAllByRole('link');
    expect(blocks).toHaveLength(10);
    expect(blocks[1].getAttribute('href')).toBe('#decision-pages');
    expect(blocks[1].getAttribute('aria-label')).toBe('2. Pages: unclear');
    expect(document.getElementById('decision-pages')).toBeTruthy();
    expect(within(meter).getByText('missing').textContent).toBe('5 missing');
  });

  it('keeps a missing decision to its question, with the reason one tap away', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Bakery message/ }));
    const done = screen.getByRole('region', { name: /Definition of done/ });
    expect(within(done).getByText(/What must be working for you to call it finished\?/)).toBeTruthy();
    expect(within(done).queryByText(/Without an agreed finish line/)).toBeNull();
    fireEvent.click(within(done).getByRole('button', { name: 'Why it matters' }));
    expect(within(done).getByText(/Without an agreed finish line/)).toBeTruthy();
  });
  it('lets the header follow real calls: on after an answer, and plain about a used-up allowance', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: { method?: string }) =>
        init?.method === 'GET' ? answer({ ready: true }) : answer({ model: 'mock-model', pointers: [{ decision: 'what', heading: 'deliverables', quote: 'a website' }] }),
      ),
    );
    render(<App />);
    await waitFor(() => screen.getByText(/Live AI is ready/));
    fireEvent.change(screen.getByLabelText(/The client.s message/), { target: { value: 'We need a website.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check this request' }));
    await waitFor(() => expect(aiStatus()).toBe('Live AI is on (mock-model)'));
    cleanup();
    // A new visit, not a refresh of the open brief.
    window.history.replaceState(null, '', '/');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: { method?: string }) =>
        init?.method === 'GET' ? answer({ ready: true }) : answer({ error: 'rate', upstream: { status: 429, code: 'RESOURCE_EXHAUSTED' } }, 429),
      ),
    );
    render(<App />);
    fireEvent.change(screen.getByLabelText(/The client.s message/), { target: { value: 'We need a website.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check this request' }));
    await waitFor(() => expect(aiStatus()).toBe('Live AI allowance is used up for now: word rules only'));
    expect(screen.getByText(/service code 429 RESOURCE_EXHAUSTED/)).toBeTruthy();
  });

  it('lets the user confirm, with one tap, a line the language guard held back', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: { method?: string }) =>
        init?.method === 'GET'
          ? answer({ ready: true })
          : answer({ model: 'mock-model', pointers: [{ decision: 'what', heading: 'deliverables', quote: 'website' }, { decision: 'pages', heading: 'deliverables', quote: '5 pages' }] }),
      ),
    );
    render(<App />);
    fireEvent.change(screen.getByLabelText(/The client.s message/), { target: { value: 'எங்களுக்கு ஒரு website வேண்டும், 5 pages' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check this request' }));
    await waitFor(() => screen.getByText(/Language guard\./));
    expect(screen.getByRole('group', { name: /^0 of 10 confirmed/ })).toBeTruthy();
    const what = screen.getByRole('region', { name: /What is being made/ });
    fireEvent.click(within(what).getByRole('button', { name: 'Yes, the client said this: link it' }));
    expect(screen.getByRole('group', { name: /^1 of 10 confirmed/ })).toBeTruthy();
    expect(within(screen.getByRole('region', { name: /What is being made/ })).getByText(/linked by you/)).toBeTruthy();
    // The other line is still held until the user confirms it too.
    expect(within(screen.getByRole('region', { name: /^Pages/ })).getByText(/cannot read this message/)).toBeTruthy();
  });

  it('keeps one line per message in the recent checks, however many times it is run', async () => {
    let first = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: { method?: string }) => {
        if (init?.method === 'GET') return answer({ ready: true });
        if (first) {
          first = false;
          return answer({ error: 'timeout' }, 504);
        }
        return answer({ model: 'mock-model', pointers: [{ decision: 'what', heading: 'deliverables', quote: 'a website' }] });
      }),
    );
    render(<App />);
    fireEvent.change(screen.getByLabelText(/The client.s message/), { target: { value: 'We need a website.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check this request' }));
    await waitFor(() => screen.getByText(/The AI took too long to answer/));
    fireEvent.click(screen.getByRole('button', { name: 'Try the AI again' }));
    await waitFor(() => screen.getByText(/Checked with the live AI/));
    fireEvent.click(screen.getByRole('button', { name: 'Check another request' }));
    expect(screen.getAllByRole('button', { name: 'Delete this saved check' })).toHaveLength(1);
    // Opening the same sample twice also leaves one line for it.
    fireEvent.click(screen.getByRole('button', { name: /Short and vague/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Check another request' }));
    fireEvent.click(screen.getByRole('button', { name: /Short and vague/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Check another request' }));
    expect(screen.getAllByRole('button', { name: 'Delete this saved check' })).toHaveLength(2);
  });

  it('treats the start page and a brief as two pages: Back returns to the start, Forward to the brief', async () => {
    render(<App />);
    expect(window.location.hash).toBe('');
    fireEvent.click(screen.getByRole('button', { name: /Short and vague/ }));
    expect(screen.getByText(/Sample run\./)).toBeTruthy();
    expect(window.location.hash).toBe('#review');
    window.history.back();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Check this request' })).toBeTruthy());
    expect(window.location.hash).toBe('');
    expect(screen.queryByText(/Sample run\./)).toBeNull();
    window.history.forward();
    await waitFor(() => expect(screen.getByText(/Sample run\./)).toBeTruthy());
    expect(screen.getByRole('group', { name: '1 of 10 confirmed · 2 unclear · 7 missing' })).toBeTruthy();
  });

  it('returns to the brief, with its edits, when Back is pressed after “Check another request”', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Short and vague/ }));
    const what = screen.getByRole('region', { name: /What is being made/ });
    fireEvent.click(within(what).getByRole('button', { name: /Remove the link/ }));
    expect(screen.getByRole('group', { name: '0 of 10 confirmed · 2 unclear · 8 missing' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Check another request' }));
    expect(screen.getByRole('button', { name: 'Check this request' })).toBeTruthy();
    expect(window.location.hash).toBe('');
    window.history.back();
    await waitFor(() => expect(screen.getByRole('group', { name: '0 of 10 confirmed · 2 unclear · 8 missing' })).toBeTruthy());
  });

  it('shows the start page, at the start address, when the site is opened at an address inside a brief', () => {
    window.history.replaceState(null, '', '/#decision-budget');
    render(<App />);
    expect(screen.getByRole('button', { name: 'Check this request' })).toBeTruthy();
    expect(window.location.hash).toBe('');
  });

  it('lets a highlight in the message be opened from the keyboard', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Bakery message/ }));
    const highlight = screen.getByText('live by next Friday', { selector: '.original mark' });
    expect(highlight.getAttribute('tabindex')).toBe('0');
    expect(document.querySelector('.item.active')).toBeNull();
    fireEvent.keyDown(highlight, { key: 'Enter' });
    expect(document.querySelector('.item.active')?.textContent).toContain('next Friday');
  });

  it('shows every kind of miss on a test request, and opens a request in the checker', async () => {
    window.history.replaceState(null, '', '/#tests');
    render(<App />);
    expect(screen.getByText('Set 1: 30 requests in English')).toBeTruthy();
    // In the recorded live run, E4 has a wrong Confirmed and a clear detail held back. Both are on its row.
    const row = screen.getByText('E4').closest('summary') as HTMLElement;
    expect(within(row).getByText('1 wrong Confirmed')).toBeTruthy();
    expect(within(row).getByText('1 held back')).toBeTruthy();
    fireEvent.click(within(row.closest('details') as HTMLElement).getByRole('button', { name: 'Open this request in the checker' }));
    expect((screen.getByLabelText(/The client.s message/) as HTMLTextAreaElement).value).toContain('I need a logo for my cafe');
    expect(window.location.hash).toBe('');
    // Back returns to the test set.
    window.history.back();
    await waitFor(() => expect(screen.getByText('Set 1: 30 requests in English')).toBeTruthy());
  });

  it('publishes the second test set on the same page, with its chats checked for the right client', () => {
    window.history.replaceState(null, '', '/#tests');
    render(<App />);
    expect(screen.getByText('Set 2: 20 requests in Hinglish, as WhatsApp chats, and for apps and logos')).toBeTruthy();
    expect(document.querySelector('.chat-result')?.textContent).toMatch(/picked the right person as the client in 6 of 6, and 0 of the 12 labelled phrases/);
    const row = screen.getByText('W6').closest('details') as HTMLElement;
    expect(within(row).getByText(/Settled by Dr Mehta Clinic’s own lines/)).toBeTruthy();
    expect(within(row).getByText(/None was quoted\./)).toBeTruthy();
    // The row before the change: with the old guard, nothing in a Hinglish message was confirmed.
    expect(screen.getByText(/with the old English-only guard/)).toBeTruthy();
  });
  /* ------------------------------------------------------------------ Round 3 */

  it('reads a Hinglish request with the Hindi word rules instead of holding it back whole', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: { method?: string }) =>
        init?.method === 'GET'
          ? answer({ ready: true })
          : answer({
              model: 'mock-model',
              pointers: [
                { decision: 'what', heading: 'deliverables', quote: 'website' },
                { decision: 'pages', heading: 'deliverables', quote: '5 pages' },
                { decision: 'deadline', heading: 'dates', quote: 'jaldi launch' },
                { decision: 'features', heading: 'features', quote: 'blog' },
              ],
            }),
      ),
    );
    render(<App />);
    fireEvent.change(screen.getByLabelText(/The client.s message/), { target: { value: 'Mujhe ek website chahiye, 5 pages hone chahiye. Blog nahi chahiye. Jaldi launch karna hai.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check this request' }));
    await waitFor(() => screen.getByText(/^Hinglish\./));
    expect(screen.queryByText(/Language guard\./)).toBeNull();
    expect(screen.getByRole('group', { name: /^2 of 10 confirmed/ })).toBeTruthy();
    expect(within(screen.getByRole('region', { name: /^Deadline/ })).getByText(/is a vague word/)).toBeTruthy();
    expect(within(screen.getByRole('region', { name: /^Features/ })).getByText(/Ruled out by the client/)).toBeTruthy();
  });

  it('updates the open brief when the client replies: the verdict moves and every changed line quotes the reply', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Bakery message/ }));
    expect(verdict()).toBe('Not ready: 4 things to settle before you give a price');
    fireEvent.click(screen.getByRole('button', { name: 'Use the sample reply' }));
    expect(verdict()).toBe('Not ready: 1 thing to settle before you give a price');
    const changes = screen.getByRole('region', { name: 'What the reply changed' });
    expect(within(changes).getByText('Not ready: 4 things to settle before you give a price')).toBeTruthy();
    // Each changed line carries the reply's own words.
    const lines = changes.querySelectorAll('.change');
    expect(lines.length).toBeGreaterThanOrEqual(5);
    lines.forEach((line) => expect(line.querySelectorAll('.change-quotes q').length).toBeGreaterThan(0));
    expect(within(changes).getByText('5 pages')).toBeTruthy();
    expect(within(changes).getByText(/Not answered by this reply:/)).toBeTruthy();
    // The vague part of the reply stays Unclear.
    expect(within(screen.getByRole('region', { name: /^Budget/ })).getByText(/makes the number approximate/)).toBeTruthy();
    // The first message is still there, unchanged, with the reply under it.
    expect([...document.querySelectorAll('.part-name')].map((el) => el.textContent)).toEqual(['First message', 'The client’s reply']);
  });

  it('shows a reply that contradicts the first message as two answers, and lets the user pick and undo', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Bakery message/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Use the sample reply' }));
    const features = () => screen.getByRole('region', { name: /^Features/ });
    const two = within(features()).getByRole('group', { name: 'Two answers from the client' });
    expect(within(two).getByText('Do not add a blog')).toBeTruthy();
    expect(within(two).getByText('add a blog')).toBeTruthy();
    expect(within(two).getByText('The first message')).toBeTruthy();
    expect(within(two).getByText('The reply')).toBeTruthy();
    expect(screen.getAllByText(/Your first message says "Do not add a blog" and your reply says "add a blog"/).length).toBeGreaterThan(0);
    // Pick the reply's answer: the conflict is gone and the line is confirmed.
    fireEvent.click(within(two).getAllByRole('button', { name: 'Go with this one' })[1]);
    expect(within(features()).queryByRole('group', { name: 'Two answers from the client' })).toBeNull();
    expect(verdict()).toBe('Ready to give a price');
    // Nothing was deleted: the answer that was not picked is still in the brief, marked as set aside.
    expect(screen.getByText('Set aside by you')).toBeTruthy();
    expect(screen.getAllByText('Do not add a blog').length).toBeGreaterThan(0);
    // And it can be taken back.
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.queryByText('Set aside by you')).toBeNull();
    expect(within(features()).getByRole('group', { name: 'Two answers from the client' })).toBeTruthy();
    expect(verdict()).toBe('Not ready: 1 thing to settle before you give a price');
  });

  it('sends a pasted reply to the AI with the open questions, and never the first message again', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: { method?: string; body?: string }) => {
      if (init?.method === 'GET') return answer({ ready: true });
      const body = JSON.parse(init?.body ?? '{}');
      return body.asked
        ? answer({ model: 'mock-model', pointers: [{ decision: 'pages', heading: 'deliverables', quote: '6 pages' }, { decision: 'budget', heading: 'constraints', quote: 'a budget of two lakh' }] })
        : answer({ model: 'mock-model', pointers: [{ decision: 'what', heading: 'deliverables', quote: 'a website' }, { decision: 'pages', heading: 'deliverables', quote: 'maybe 5 pages' }] });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);
    fireEvent.change(screen.getByLabelText(/The client.s message/), { target: { value: 'We need a website, maybe 5 pages.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check this request' }));
    await waitFor(() => screen.getByText(/Checked with the live AI/));
    expect(within(screen.getByRole('region', { name: /^Pages/ })).getByText('Unclear')).toBeTruthy();
    // Nothing pasted: a hint, and no call.
    fireEvent.click(screen.getByRole('button', { name: 'Update the brief with this reply' }));
    expect(screen.getByText('Paste the client’s reply first.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('The client’s reply'), { target: { value: 'Make it 6 pages. Call me on 98765 43210.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update the brief with this reply' }));
    await waitFor(() => screen.getByRole('region', { name: 'What the reply changed' }));
    const posts = (fetchMock.mock.calls as unknown as [string, { method: string; body: string }][]).filter((c) => c[1].method === 'POST').map((c) => JSON.parse(c[1].body));
    expect(posts).toHaveLength(2);
    expect(posts[1].text).toBe('Make it 6 pages. Call me on [phone____].');
    expect(posts[1].text).not.toContain('We need a website');
    expect(posts[1].kind).toBe('website');
    expect(posts[1].asked.some((a: { decision: string }) => a.decision === 'pages')).toBe(true);
    // Only the open decisions and their standard questions go along: none of the client's earlier words.
    expect(JSON.stringify(posts[1].asked)).not.toContain('maybe 5 pages');
    expect(posts[1].asked.find((a: { decision: string }) => a.decision === 'pages').question).toBe('Which pages should the website have?');
    // The reply settles the pages, and the claim that is not in the reply is blocked.
    expect(within(screen.getByRole('region', { name: /^Pages/ })).getByText('Confirmed')).toBeTruthy();
    expect(screen.getByText(/code found 1 in the reply and blocked 1/)).toBeTruthy();
    // The same reply pasted twice is not added twice.
    fireEvent.change(screen.getByLabelText('The client’s reply'), { target: { value: 'Make it 6 pages. Call me on 98765 43210.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update the brief with this reply' }));
    expect(screen.getByText(/already in the conversation/)).toBeTruthy();
    expect(fetchMock.mock.calls.filter((c) => (c[1] as { method?: string } | undefined)?.method === 'POST')).toHaveLength(2);
    // Removing the reply puts the brief back as it was.
    fireEvent.click(screen.getByRole('button', { name: 'Remove the reply' }));
    expect(screen.queryByRole('region', { name: 'What the reply changed' })).toBeNull();
    expect(within(screen.getByRole('region', { name: /^Pages/ })).getByText('Unclear')).toBeTruthy();
  });

  it('falls back to keyword rules for a reply when the AI is busy, and confirms nothing from it', async () => {
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: { method?: string }) => {
        if (init?.method === 'GET') return answer({ ready: true });
        calls++;
        return calls === 1
          ? answer({ model: 'mock-model', pointers: [{ decision: 'what', heading: 'deliverables', quote: 'a website' }] })
          : answer({ error: 'upstream', upstream: { status: 503, code: 'UNAVAILABLE' } }, 502);
      }),
    );
    render(<App />);
    fireEvent.change(screen.getByLabelText(/The client.s message/), { target: { value: 'We need a website.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check this request' }));
    await waitFor(() => screen.getByText(/Checked with the live AI/));
    fireEvent.change(screen.getByLabelText('The client’s reply'), { target: { value: 'It needs 5 pages and the budget is 20,000.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update the brief with this reply' }));
    await waitFor(() => screen.getByText(/The AI step did not run for this reply\./));
    expect(screen.getByText(/service code 503 UNAVAILABLE/)).toBeTruthy();
    expect(screen.getByRole('group', { name: /^1 of 10 confirmed/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'try the AI again' })).toBeTruthy();
  });

  it('reads a pasted WhatsApp chat: only the client is quoted, and the other person can be picked instead', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /WhatsApp chat in Hinglish/ }));
    expect(screen.getByText(/^WhatsApp chat\./)).toBeTruthy();
    expect(screen.getByRole('group', { name: '4 of 10 confirmed · 2 unclear · 4 missing' })).toBeTruthy();
    // The other person's line is on the page, greyed out, and the claim quoting it is blocked.
    expect(document.querySelector('.original .outside')?.textContent).toContain('Meera Sweets:');
    expect([...document.querySelectorAll('.original .outside')].some((el) => el.textContent?.includes('Budget 40,000'))).toBe(true);
    expect([...document.querySelectorAll('.original mark')].some((el) => el.textContent?.includes('40,000'))).toBe(false);
    expect(screen.getByText('Budget 40,000')).toBeTruthy();
    expect(screen.getByText(/these words are not in the client’s lines/)).toBeTruthy();
    // The chat is read in order.
    expect(within(screen.getByRole('region', { name: /^Pages/ })).getByText(/Earlier wording, answered since/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Wrong person\? The client is Aarav/ })).toBeTruthy();
  });

  it('says on the start page whose chat lines will be read, before anything is sent', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText(/The client.s message/), {
      target: { value: '[12/12/26, 6:40:12 PM] Meera: I need a logo for my shop\n[12/12/26, 6:41:00 PM] Aarav: Sure, how many options?\n[12/12/26, 6:42:00 PM] Meera: 3 options' },
    });
    expect(screen.getByText('This is a WhatsApp chat.')).toBeTruthy();
    const note = document.querySelector('.chat-note')!;
    expect(note.textContent).toContain('Only Meera’s lines will be read');
    fireEvent.click(screen.getByRole('button', { name: 'The client is Aarav' }));
    expect(document.querySelector('.chat-note')!.textContent).toContain('Only Aarav’s lines will be read');
  });

  it('adds a reply once, however fast the button is pressed twice', async () => {
    let posts = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: { method?: string }) => {
        if (init?.method === 'GET') return answer({ ready: true });
        posts++;
        return answer({ model: 'mock-model', pointers: [{ decision: 'what', heading: 'deliverables', quote: 'a website' }, { decision: 'pages', heading: 'deliverables', quote: '6 pages' }] });
      }),
    );
    render(<App />);
    fireEvent.change(screen.getByLabelText(/The client.s message/), { target: { value: 'We need a website.' } });
    const go = screen.getByRole('button', { name: 'Check this request' });
    fireEvent.click(go);
    fireEvent.click(go);
    await waitFor(() => screen.getByText(/Checked with the live AI/));
    expect(posts).toBe(1);
    fireEvent.change(screen.getByLabelText('The client’s reply'), { target: { value: 'Make it 6 pages.' } });
    const update = screen.getByRole('button', { name: 'Update the brief with this reply' });
    fireEvent.click(update);
    fireEvent.click(update);
    await waitFor(() => screen.getByRole('region', { name: 'What the reply changed' }));
    expect(posts).toBe(2);
    expect(document.querySelectorAll('.part-name')).toHaveLength(2);
    // The sample reply too: two presses, one reply.
    cleanup();
    window.history.replaceState(null, '', '/');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Bakery message/ }));
    const sample = screen.getByRole('button', { name: 'Use the sample reply' });
    fireEvent.click(sample);
    fireEvent.click(sample);
    expect(document.querySelectorAll('.part-name')).toHaveLength(2);
  });

  it('keeps the sample reply on offer after the sample is run through the live AI', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: { method?: string }) =>
        init?.method === 'GET' ? answer({ ready: true }) : answer({ model: 'mock-model', pointers: [{ decision: 'what', heading: 'deliverables', quote: 'a website' }] }),
      ),
    );
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Bakery message/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Run this message through the live AI instead' }));
    await waitFor(() => screen.getByText(/Checked with the live AI/));
    fireEvent.click(screen.getByRole('button', { name: 'Use the sample reply' }));
    expect(screen.getByRole('region', { name: 'What the reply changed' })).toBeTruthy();
    expect(screen.getByText(/Sample reply: saved pointers, no AI call/)).toBeTruthy();
  });

  it('picks the checklist from the client\'s words before the AI is asked, says so, and asks again when the user switches', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: { method?: string; body?: string }) =>
      init?.method === 'GET'
        ? answer({ ready: true })
        : answer({ model: 'mock-model', pointers: [{ decision: 'what', heading: 'deliverables', quote: 'an Android app for our salon' }, { decision: 'platforms', heading: 'deliverables', quote: 'Android' }] }),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);
    fireEvent.change(screen.getByLabelText(/The client.s message/), { target: { value: 'We need an Android app for our salon. Customers log in with OTP.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check this request' }));
    await waitFor(() => screen.getByText(/Checked with the live AI/));
    const posts = () => (fetchMock.mock.calls as unknown as [string, { method: string; body: string }][]).filter((c) => c[1].method === 'POST').map((c) => JSON.parse(c[1].body));
    expect(posts()[0].kind).toBe('app');
    expect(screen.getByRole('button', { name: 'Mobile app' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('picked from the client’s words')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: /^Platforms/ })).getByText('Confirmed')).toBeTruthy();
    // The user switches: the page says who picked, and offers to ask the AI again with that list.
    fireEvent.click(screen.getByRole('button', { name: 'Website' }));
    expect(screen.getByText(/picked by you\./)).toBeTruthy();
    expect(screen.getByText(/The AI was asked with the mobile app checklist\./)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ask the AI again with the website checklist' }));
    await waitFor(() => expect(posts()).toHaveLength(2));
    expect(posts()[1].kind).toBe('website');
    await waitFor(() => expect(screen.queryByText(/The AI was asked with the mobile app checklist\./)).toBeNull());
    // And back to the tool's own pick.
    fireEvent.click(screen.getByRole('button', { name: /Pick it from the client.s words/ }));
    expect(screen.getByRole('button', { name: 'Mobile app' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('shows on the start page the engine\'s own result for the problem statement\'s sentence, saved and not drawn', () => {
    const sample = SAMPLES.find((x) => x.id === 'short')!;
    // The card is printed from a saved copy so the first screen does not wait for the engine. The copy must be the engine's result.
    expect(savedProof).toEqual(proofView(sample));
    render(<App />);
    const card = screen.getByRole('complementary', { name: 'An example, checked by BriefReady' });
    expect(within(card).getByText('Not ready: 5 things to settle before you give a price')).toBeTruthy();
    expect(within(card).getByText('modern', { selector: 'q' })).toBeTruthy();
    expect(within(card).getByText(/7 decisions are not in the message\./)).toBeTruthy();
    // Opening it runs the engine now, and the verdict is the same.
    fireEvent.click(within(card).getByRole('button', { name: 'Open this example' }));
    expect(verdict()).toBe('Not ready: 5 things to settle before you give a price');
  });

  it('writes the same first screen into the page itself, so it is drawn before the script and read without it', () => {
    const page = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html');
    const written = page.querySelector('#root .first-paint')!;
    render(<App />);
    const words = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
    // The heading, the opening lines and the header are the app's own, word for word.
    expect(words(written.querySelector('h1'))).toBe(words(document.querySelector('.hero-copy h1')));
    expect(words(written.querySelector('.lead'))).toBe(words(document.querySelector('.hero-copy .lead')));
    expect(words(written.querySelector('.brand-name'))).toBe(words(document.querySelector('header .brand-name')));
    expect(words(written.querySelector('.motto'))).toBe(words(document.querySelector('header .motto')));
    expect([...written.querySelectorAll('.top-link')].map(words)).toEqual([...document.querySelectorAll('header .top-link')].map(words));
    expect(written.querySelector('.top-link[target]')!.getAttribute('href')).toBe(document.querySelector('header .top-link[target]')!.getAttribute('href'));
    // It has no boxes or buttons of its own that could be mistaken for the real ones.
    expect(written.querySelectorAll('textarea, input, [id]')).toHaveLength(0);
    // And it says what the site does, for a reader or a tool that does not run scripts.
    const notes = words(written.querySelector('[data-first-paint-notes]'));
    for (const said of ['Confirmed, Unclear or Missing', 'Client-reply update', 'Hinglish requests and pasted WhatsApp chats', 'a website, a mobile app, and logo or branding work', 'Nothing is stored on a server']) expect(notes).toContain(said);
  });

  it('shows a plain message with a way back, not an empty screen, if the page itself fails to draw', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const Broken = (): never => {
      throw new Error('a part of the page failed');
    };
    render(
      <Safety>
        <Broken />
      </Safety>,
    );
    expect(screen.getByRole('alert').textContent).toContain('This page could not be shown');
    expect(screen.getByRole('alert').textContent).toContain('the checks saved in this browser are still there');
    expect(screen.getByRole('button', { name: 'Back to the start' })).toBeTruthy();
    quiet.mockRestore();
  });

  it('puts one of each kind of request first on the start page, and the sample reply one click from the top', () => {
    render(<App />);
    const names = [...document.querySelectorAll('.sample strong')].map((el) => el.textContent);
    expect(names.slice(0, 4)).toEqual(['Bakery message', 'WhatsApp chat in Hinglish', 'Mobile app', 'Logo and branding']);
    expect(names).toHaveLength(7);
    fireEvent.click(screen.getByRole('button', { name: /Bakery message/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Add the sample reply' }));
    expect(screen.getByRole('region', { name: 'What the reply changed' })).toBeTruthy();
    expect(verdict()).toBe('Not ready: 1 thing to settle before you give a price');
  });

  it('prints the brief as a sheet from one button', () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Bakery message/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Print or save as PDF' }));
    expect(print).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Project brief (draft)')).toBeTruthy();
  });

  it('keeps the open brief, with its reply, when the page is refreshed', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Bakery message/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Use the sample reply' }));
    expect(window.location.hash).toBe('#review');
    cleanup();
    // The same address and the same history entry, loaded again.
    render(<App />);
    expect(verdict()).toBe('Not ready: 1 thing to settle before you give a price');
    expect(screen.getByRole('region', { name: 'What the reply changed' })).toBeTruthy();
  });

  /* ------------------------------------------------------------------ Final Round Upgrades */

  it('deduplicates multiple Confirmed quotes in the same sentence under 3 Features on the Bakery sample + reply', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Bakery message/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Add the sample reply' }));
    const features = screen.getByRole('region', { name: /^Features/ });
    const quotes = [...features.querySelectorAll('blockquote')].map((b) => b.textContent ?? '');
    const orderSentenceCount = quotes.filter((q) => q.includes('Yes, take online orders, with cash on delivery.')).length;
    expect(orderSentenceCount).toBe(1);
    const card = [...features.querySelectorAll('blockquote')].find((b) => b.textContent?.includes('Yes, take online orders, with cash on delivery.'))!;
    expect([...card.querySelectorAll('strong')].map((s) => s.textContent)).toEqual(['take online orders', 'cash on delivery']);
  });

  it('supports local-first Sign Out, AuthGate, 1-Click Priya Demo, Sign-Up, ?demo=priya, and Hello greeting', () => {
    render(<App />);
    expect(screen.getByText('Hello, Priya')).toBeTruthy();
    // Sign out via Profile Chip -> shows AuthGate
    fireEvent.click(screen.getByRole('button', { name: /Priya/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    expect(screen.getByRole('button', { name: 'Continue as Priya (1-Click Demo)' })).toBeTruthy();
    // 1-Click Priya Demo enters immediately as Priya / Priya Studio
    fireEvent.click(screen.getByRole('button', { name: 'Continue as Priya (1-Click Demo)' }));
    expect(screen.getByText('Hello, Priya')).toBeTruthy();
    expect(screen.getByText('Priya Studio')).toBeTruthy();
    // Sign out and create a custom local profile
    fireEvent.click(screen.getByRole('button', { name: /Priya/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    fireEvent.change(screen.getByLabelText(/Your name/), { target: { value: 'Aarav' } });
    fireEvent.change(screen.getByLabelText(/Studio/), { target: { value: 'PixelCraft' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create profile & enter' }));
    expect(screen.getByText('Hello, Aarav')).toBeTruthy();
    expect(screen.getByText('PixelCraft')).toBeTruthy();
    expect(JSON.parse(window.localStorage.getItem('briefready.user.v1') ?? '{}').name).toBe('Aarav');
    // ?demo=priya URL parameter switches straight into Priya Demo
    cleanup();
    window.history.replaceState(null, '', '/?demo=priya');
    render(<App />);
    expect(screen.getByText('Hello, Priya')).toBeTruthy();
  });

  it('switches EN | हिंदी | मराठी while keeping client quotes verbatim, and toggles dark mode', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Bakery message/ }));
    // Switch to Hindi
    fireEvent.click(screen.getByRole('button', { name: 'हिंदी' }));
    expect(screen.getByRole('heading', { level: 1, name: /तैयार नहीं:/ })).toBeTruthy();
    // Client quote remains verbatim in English inside the WhatsApp box
    const waBox = screen.getByLabelText(/Edit before copying|edit before copying/i) as HTMLTextAreaElement;
    expect(waBox.value).toContain('"a website"');
    expect(waBox.value).toContain('मुझे आपसे ये बातें और जाननी हैं');
    // Switch to Marathi
    fireEvent.click(screen.getByRole('button', { name: 'मराठी' }));
    expect(screen.getByRole('heading', { level: 1, name: /तयार नाही:/ })).toBeTruthy();
    expect(waBox.value).toContain('"a website"');
    // Dark mode toggle sets data-theme="dark" and persists in localStorage
    fireEvent.click(screen.getByRole('button', { name: 'डार्क' }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(window.localStorage.getItem('briefready.theme.v1')).toBe('dark');
  });

  it('provides Copy Sign-Off, Open in WhatsApp link, branded print header, My Briefs management, and Scope-Creep Check', async () => {
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Bakery message/ }));
    // Branded print header includes Priya — Priya Studio
    expect(screen.getByText(/Prepared by Priya — Priya Studio/)).toBeTruthy();
    // Open in WhatsApp link encodes wa.me/?text=
    const waLink = screen.getByRole('link', { name: 'Open in WhatsApp' });
    expect(waLink.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/\?text=/);
    // Copy Sign-Off copies verbatim confirmed decisions + lock-in line
    fireEvent.click(screen.getByRole('button', { name: 'Copy Sign-Off' }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const copiedSignOff = writeText.mock.calls[0][0] as string;
    expect(copiedSignOff).toContain('Please reply "Confirmed" to lock this scope before we start.');
    // Mid-project Scope-Creep Check
    fireEvent.click(screen.getByRole('button', { name: 'Check Scope Creep' }));
    const scopeSection = screen.getByRole('region', { name: 'Mid-Project Scope-Creep Check' });
    fireEvent.change(within(scopeSection).getByRole('textbox'), {
      target: { value: 'Can you also add a Gallery page and WhatsApp chatbot?' },
    });
    fireEvent.click(within(scopeSection).getByRole('button', { name: 'Check Scope Creep' }));
    expect(within(scopeSection).getAllByText('New Scope Request — Outside Original Brief').length).toBeGreaterThanOrEqual(2);
    // Back to My Briefs: rename and update status
    fireEvent.click(screen.getByRole('button', { name: 'Check another request' }));
    fireEvent.click(screen.getByRole('button', { name: 'Rename brief' }));
    fireEvent.change(screen.getByLabelText('Rename brief'), { target: { value: 'Pune Bakery Site' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Pune Bakery Site')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Brief status'), { target: { value: 'Won' } });
    expect(JSON.parse(window.localStorage.getItem('briefready.sessions.v1') ?? '[]')[0].status).toBe('Won');
  });
});
