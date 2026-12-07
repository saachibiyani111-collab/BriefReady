import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';

const answer = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('the screen', () => {
  beforeEach(() => {
    window.localStorage.clear();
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
    await waitFor(() => screen.getByText(/Live AI is off: word rules only/));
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
    await waitFor(() => screen.getByText(/Live AI is on \(mock-model\)/));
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
    await waitFor(() => screen.getByText(/Live AI allowance is used up for now/));
    expect(screen.getByText(/service code 429 RESOURCE_EXHAUSTED/)).toBeTruthy();
  });
});
