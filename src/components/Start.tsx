import { useRef, useState } from 'react';
import type { Span } from '../core/types';
import { SAMPLES, type Sample } from '../core/samples';
import { findPrivateSpans } from '../core/guards';
import { analyze } from '../core/analyze';
import { readChat } from '../core/chat';
import { clip } from '../core/text';
import { MAX_CHARS } from '../api';
import { inputOf, type Session } from '../store';
import { Lock, Method, Progress } from './bits';
import { ProofSheet } from './ProofSheet';

interface Props {
  draft: string;
  setDraft: (t: string) => void;
  hidden: Span[];
  setHidden: (h: Span[]) => void;
  busy: boolean;
  /** In a pasted chat: whose lines are the client's. Unset = the tool's own pick. */
  client: string | undefined;
  setClient: (name: string | undefined) => void;
  onCheck: () => void;
  onSample: (s: Sample) => void;
  saved: Session[];
  onOpen: (s: Session) => void;
  onDelete: (id: string) => void;
}

/**
 * The order of the sample buttons: first one of each thing the tool can read (a message with its reply,
 * a chat, an app, a logo), then the three harder messages.
 */
const SAMPLE_ORDER = ['bakery', 'chat', 'app', 'logo', 'short', 'contradict', 'orders'];

const headlineOf = (s: Session): string => analyze(inputOf(s)).verdict.headline;

export function Start({ draft, setDraft, hidden, setHidden, client, setClient, busy, onCheck, onSample, saved, onOpen, onDelete }: Props) {
  const box = useRef<HTMLTextAreaElement>(null);
  const [hint, setHint] = useState('');
  const priv = findPrivateSpans(draft);
  const emails = priv.filter((p) => p.kind === 'email').length;
  const phones = priv.filter((p) => p.kind === 'phone').length;
  const tooLong = draft.length > MAX_CHARS;
  const empty = draft.trim().length === 0;
  // A pasted WhatsApp chat has two voices. Say whose lines will be read, before anything is sent.
  const chat = empty ? null : readChat(draft, client);
  const others = chat ? chat.senders.filter((x) => x.name !== chat.client) : [];

  const tryCheck = () => {
    if (empty) {
      setHint('Paste the client’s message first, or open a sample.');
      box.current?.focus();
      return;
    }
    if (!busy && !tooLong) onCheck();
  };

  const hideSelection = () => {
    const el = box.current;
    if (!el) return;
    let start = el.selectionStart ?? 0;
    let end = el.selectionEnd ?? 0;
    while (start < end && /\s/.test(draft[start])) start++;
    while (end > start && /\s/.test(draft[end - 1])) end--;
    if (end <= start) {
      setHint('Select the words in the box first, then press this button.');
      return;
    }
    setHint('');
    setHidden([...hidden.filter((h) => h.end <= start || h.start >= end), { start, end }].sort((a, b) => a.start - b.start));
  };

  return (
    <main className="start">
      <section className="hero">
        <div className="hero-copy">
          <h1>Check a client&rsquo;s request before you give a price</h1>
          <p className="lead">
            Paste the message a client sent you. BriefReady shows what is <b>confirmed</b>, what is <b>unclear</b> and what is{' '}
            <b>missing</b>, in the client&rsquo;s own words, and gives you the questions to send back. When the client replies, paste the
            reply and the brief is updated. It never fills a gap with a guess.
          </p>

          <div className="paste">
            <label htmlFor="request" className="field-label">
              The client&rsquo;s message
            </label>
            <textarea
              id="request"
              ref={box}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (hidden.length) setHidden([]);
                if (client !== undefined) setClient(undefined);
                setHint('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  tryCheck();
                }
              }}
              placeholder="Paste the request here, exactly as the client wrote it. English, Hinglish or a WhatsApp chat."
              rows={4}
              spellCheck={false}
              autoFocus={typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches}
            />
            <div className="under-box">
              <span className={tooLong ? 'count bad' : 'count'}>
                {draft.length.toLocaleString('en-IN')} / {MAX_CHARS.toLocaleString('en-IN')} characters
              </span>
              <button type="button" className="ghost small" onClick={hideSelection} disabled={empty}>
                Hide selected words from the AI
              </button>
            </div>
            {hint && <p className="hint-line">{hint}</p>}
            {chat && (
              <div className="chat-note" role="status">
                <p>
                  <b>This is a WhatsApp chat.</b>{' '}
                  {chat.senders.length === 1 ? (
                    <>
                      Only <b>{chat.client}</b> wrote in it. The dates, times and names are left out.
                    </>
                  ) : (
                    <>
                      Only <b>{chat.client}</b>&rsquo;s lines will be read as the client&rsquo;s words. Everything{' '}
                      {others.map((x) => x.name).join(' and ')} wrote, and every date, time and name, is left out and can never be quoted.
                    </>
                  )}
                </p>
                {others.length > 0 && (
                  <p className="chat-switch">
                    <span className="muted">Is the client someone else?</span>
                    {others.map((x) => (
                      <button type="button" key={x.name} className="ghost small" onClick={() => setClient(x.name)}>
                        The client is {x.name}
                      </button>
                    ))}
                  </p>
                )}
              </div>
            )}
            {hidden.length > 0 && (
              <p className="hidden-list">
                Hidden from the AI:{' '}
                {hidden.map((h) => (
                  <span className="pill" key={`${h.start}-${h.end}`}>
                    {clip(draft.slice(h.start, h.end), 30)}
                    <button
                      type="button"
                      aria-label={`Stop hiding ${draft.slice(h.start, h.end)}`}
                      onClick={() => setHidden(hidden.filter((x) => x !== h))}
                    >
                      {'×'}
                    </button>
                  </span>
                ))}
              </p>
            )}
            {tooLong && <p className="error">This is longer than 6,000 characters. Paste only the request itself.</p>}
            {busy && <Progress />}
            <div className="actions">
              <button type="button" className="primary" onClick={tryCheck} disabled={busy || tooLong}>
                {busy ? 'Checking…' : 'Check this request'}
              </button>
              {!busy && <span className="muted tiny keys">or press Ctrl + Enter</span>}
            </div>
          </div>

          <div className="samples">
            <h2>No request at hand? Try a sample</h2>
            <div className="sample-grid">
              {SAMPLE_ORDER.map((id) => SAMPLES.find((x) => x.id === id))
                .filter((x): x is Sample => Boolean(x))
                .map((s) => (
                  <button type="button" key={s.id} className="sample" onClick={() => onSample(s)} disabled={busy}>
                    <strong>{s.label}</strong>
                    <span>{s.blurb}</span>
                  </button>
                ))}
            </div>
            <div className="small-print">
              <p className="muted tiny">
                Samples open at once with a saved set of AI pointers, so they work even when the AI is busy. Most of them include one
                claim that is not in the message, so you can see it being blocked. The bakery sample also has a reply from the client
                to add.
              </p>
              <p className="privacy">
              <Lock />
              <span>
                {emails + phones > 0 ? (
                  <>
                    Found {emails > 0 && `${emails} email address${emails === 1 ? '' : 'es'}`}
                    {emails > 0 && phones > 0 && ' and '}
                    {phones > 0 && `${phones} phone number${phones === 1 ? '' : 's'}`}: hidden from the AI before anything is sent.{' '}
                  </>
                ) : (
                  <>Phone numbers and email addresses are hidden from the AI before anything is sent. </>
                )}
                Nothing is stored on a server.
              </span>
            </p>
            </div>
          </div>
        </div>

        <ProofSheet onOpen={onSample} />
      </section>

      {saved.length > 0 && (
        <section className="saved">
          <h2>Your recent checks</h2>
          <p className="muted">Saved in this browser only. Nobody else can see them.</p>
          <ul>
            {saved.map((s) => (
              <li key={s.id}>
                <button type="button" className="saved-open" onClick={() => onOpen(s)}>
                  <span className="saved-text">
                    &ldquo;{clip(s.text, 80)}&rdquo;
                    {s.replies?.length ? <span className="saved-replies"> + {s.replies.length === 1 ? 'the reply' : `${s.replies.length} replies`}</span> : null}
                  </span>
                  <span className="saved-verdict">{headlineOf(s)}</span>
                </button>
                <button type="button" className="ghost small" onClick={() => onDelete(s.id)} aria-label="Delete this saved check">
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="method">
        <h2>The rule behind it: no quote, no claim</h2>
        <Method />
      </section>
    </main>
  );
}
