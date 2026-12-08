import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';

const answer = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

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
    expect(screen.getByText('Your recent checks')).toBeTruthy();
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

  it('lets the user confirm, with one tap, a line the English-only guard held back', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: { method?: string }) =>
        init?.method === 'GET'
          ? answer({ ready: true })
          : answer({ model: 'mock-model', pointers: [{ decision: 'what', heading: 'deliverables', quote: 'website' }, { decision: 'pages', heading: 'deliverables', quote: '5 pages' }] }),
      ),
    );
    render(<App />);
    fireEvent.change(screen.getByLabelText(/The client.s message/), { target: { value: 'Mujhe ek website chahiye, 5 pages hone chahiye, aur jaldi launch karna hai.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check this request' }));
    await waitFor(() => screen.getByText(/English-only guard\./));
    expect(screen.getByRole('group', { name: /^0 of 10 confirmed/ })).toBeTruthy();
    const what = screen.getByRole('region', { name: /What is being made/ });
    fireEvent.click(within(what).getByRole('button', { name: 'Yes, the client said this: link it' }));
    expect(screen.getByRole('group', { name: /^1 of 10 confirmed/ })).toBeTruthy();
    expect(within(screen.getByRole('region', { name: /What is being made/ })).getByText(/linked by you/)).toBeTruthy();
    // The other line is still held until the user confirms it too.
    expect(within(screen.getByRole('region', { name: /^Pages/ })).getByText(/not mostly English/)).toBeTruthy();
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
    expect(screen.getByText('Test set: 30 requests, three numbers')).toBeTruthy();
    // In the recorded live run, E4 has a wrong Confirmed and a clear detail held back. Both are on its row.
    const row = screen.getByText('E4').closest('summary') as HTMLElement;
    expect(within(row).getByText('1 wrong Confirmed')).toBeTruthy();
    expect(within(row).getByText('1 held back')).toBeTruthy();
    fireEvent.click(within(row.closest('details') as HTMLElement).getByRole('button', { name: 'Open this request in the checker' }));
    expect((screen.getByLabelText(/The client.s message/) as HTMLTextAreaElement).value).toContain('I need a logo for my cafe');
    expect(window.location.hash).toBe('');
    // Back returns to the test set.
    window.history.back();
    await waitFor(() => expect(screen.getByText('Test set: 30 requests, three numbers')).toBeTruthy());
  });
});
