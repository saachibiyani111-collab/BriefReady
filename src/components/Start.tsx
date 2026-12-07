import { useRef, useState } from 'react';
import type { Span } from '../core/types';
import { SAMPLES, type Sample } from '../core/samples';
import { findPrivateSpans } from '../core/guards';
import { analyze } from '../core/analyze';
import { clip } from '../core/text';
import { MAX_CHARS } from '../api';
import type { Session } from '../store';
import { Steps } from './bits';

interface Props {
  draft: string;
  setDraft: (t: string) => void;
  hidden: Span[];
  setHidden: (h: Span[]) => void;
  busy: boolean;
  onCheck: () => void;
  onSample: (s: Sample) => void;
  saved: Session[];
  onOpen: (s: Session) => void;
  onDelete: (id: string) => void;
}

const headlineOf = (s: Session): string =>
  analyze({ text: s.text, pointers: s.pointers, mode: s.mode, hidden: s.hidden, userLinks: s.userLinks, removed: s.removed, added: s.added, kind: s.kind })
    .verdict.headline;

export function Start({ draft, setDraft, hidden, setHidden, busy, onCheck, onSample, saved, onOpen, onDelete }: Props) {
  const box = useRef<HTMLTextAreaElement>(null);
  const [hint, setHint] = useState('');
  const priv = findPrivateSpans(draft);
  const emails = priv.filter((p) => p.kind === 'email').length;
  const phones = priv.filter((p) => p.kind === 'phone').length;
  const tooLong = draft.length > MAX_CHARS;
  const empty = draft.trim().length === 0;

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
      <Steps at={1} />
      <section className="card paste">
        <h1>Check a client&rsquo;s request before you give a price</h1>
        <p className="lead">
          Paste the message a client sent you. BriefReady shows what is <b>confirmed</b>, what is <b>unclear</b> and what is{' '}
          <b>missing</b>, in the client&rsquo;s own words, and gives you the questions to send back. It never fills a gap with a guess.
        </p>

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
            setHint('');
          }}
          placeholder="Paste the request here, exactly as the client wrote it."
          rows={9}
          spellCheck={false}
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
        <p className="privacy">
          <span aria-hidden="true">{'🔒'}</span>{' '}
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
        </p>

        {tooLong && <p className="error">This is longer than 6,000 characters. Paste only the request itself.</p>}
        <div className="actions">
          <button type="button" className="primary" onClick={onCheck} disabled={busy || empty || tooLong}>
            {busy ? 'Checking… the AI is pointing at words' : 'Check this request'}
          </button>
        </div>
      </section>

      <section className="card samples">
        <h2>No request at hand? Try a sample</h2>
        <p className="muted">
          Samples open at once with a saved set of AI pointers, so they work even when the AI is busy. Each saved set includes one
          claim that is not in the message, so you can see it being blocked.
        </p>
        <div className="sample-grid">
          {SAMPLES.map((s) => (
            <button type="button" key={s.id} className="sample" onClick={() => onSample(s)} disabled={busy}>
              <strong>{s.label}</strong>
              <span>{s.blurb}</span>
              <em>&ldquo;{clip(s.text, 70)}&rdquo;</em>
            </button>
          ))}
        </div>
      </section>

      {saved.length > 0 && (
        <section className="card saved">
          <h2>Your recent checks</h2>
          <p className="muted">Saved in this browser only. Nobody else can see them.</p>
          <ul>
            {saved.map((s) => (
              <li key={s.id}>
                <button type="button" className="saved-open" onClick={() => onOpen(s)}>
                  <span className="saved-text">&ldquo;{clip(s.text, 80)}&rdquo;</span>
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

      <section className="card rule">
        <h2>The rule behind it: no quote, no claim</h2>
        <ul className="plain">
          <li>
            <b>The AI only points.</b> It may return three things per point: which decision, which heading, and the exact words it is
            pointing at. It never writes your brief.
          </li>
          <li>
            <b>Code checks every pointer.</b> If the words are not in the message, the claim is blocked and shown to you. Vague words,
            &ldquo;maybe&rdquo;, &ldquo;not&rdquo;, &ldquo;next Friday&rdquo; and two different answers all turn a point Unclear.
          </li>
          <li>
            <b>You decide.</b> Link words yourself, add your own details (marked as yours, never as the client&rsquo;s), then copy the
            brief and the questions.
          </li>
        </ul>
      </section>
    </main>
  );
}
