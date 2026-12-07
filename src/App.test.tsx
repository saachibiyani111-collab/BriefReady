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
    expect(screen.getByText('1 of 10 confirmed · 2 unclear · 7 missing')).toBeTruthy();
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
    const sent = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, { body: string }])[1].body).text;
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
    expect(screen.getByText('0 of 10 confirmed · 2 unclear · 8 not checked')).toBeTruthy();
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
    expect(screen.getByText('1 of 10 confirmed · 2 unclear · 7 missing')).toBeTruthy();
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
});
