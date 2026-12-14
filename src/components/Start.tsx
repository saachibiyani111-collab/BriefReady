import { useEffect, useRef, useState } from 'react';
import type { Span } from '../core/types';
import { SAMPLES, type Sample } from '../core/samples';
import { findPrivateSpans } from '../core/guards';
import { analyze } from '../core/analyze';
import { readChat } from '../core/chat';
import { clip } from '../core/text';
import { MAX_CHARS } from '../api';
import type { LocalUser } from '../auth';
import { ui, trVerdict, type Lang } from '../i18n';
import { BRIEF_STATUSES, inputOf, type BriefStatus, type Session } from '../store';
import { Lock, Method, Progress } from './bits';
import { ProofSheet } from './ProofSheet';

interface Props {
  lang: Lang;
  user: LocalUser;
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
  onUpdateSaved: (id: string, patch: Partial<Session>) => void;
  onDelete: (id: string) => void;
}

/**
 * The order of the sample buttons: first one of each thing the tool can read (a message with its reply,
 * a chat, an app, a logo), then the three harder messages.
 */
const SAMPLE_ORDER = ['bakery', 'chat', 'app', 'logo', 'short', 'contradict', 'orders'];

const headlineOf = (s: Session, lang: Lang): string => trVerdict(analyze(inputOf(s)).verdict, lang).headline;

interface SpeechRecLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const SPEECH_LANG: Record<Lang, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  mr: 'mr-IN',
};

function getSpeechCtor(): (new () => SpeechRecLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecLike;
    webkitSpeechRecognition?: new () => SpeechRecLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function Start({
  lang, user, draft, setDraft, hidden, setHidden, client, setClient, busy, onCheck, onSample, saved, onOpen, onUpdateSaved, onDelete,
}: Props) {
  const s = ui(lang);
  const box = useRef<HTMLTextAreaElement>(null);
  const [hint, setHint] = useState('');
  const [search, setSearch] = useState('');
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState('');
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecLike | null>(null);
  const speechSupported = Boolean(getSpeechCtor());

  useEffect(() => {
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        /* ignore */
      }
    };
  }, []);

  const toggleMic = () => {
    if (listening) {
      try {
        recRef.current?.stop();
      } catch {
        /* ignore */
      }
      setListening(false);
      return;
    }
    const Ctor = getSpeechCtor();
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.lang = SPEECH_LANG[lang];
      rec.continuous = false;
      rec.interimResults = false;
      rec.onresult = (ev) => {
        const parts: string[] = [];
        for (let i = 0; i < ev.results.length; i++) {
          const item = ev.results[i]?.[0]?.transcript;
          if (item) parts.push(item.trim());
        }
        const spoken = parts.join(' ').trim();
        if (spoken) {
          setDraft(draft.trim() ? `${draft.trimEnd()} ${spoken}` : spoken);
        }
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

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
      setHint(s.emptyHint);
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
      setHint(s.selectWordsHint);
      return;
    }
    setHint('');
    setHidden([...hidden.filter((h) => h.end <= start || h.start >= end), { start, end }].sort((a, b) => a.start - b.start));
  };

  const q = search.trim().toLowerCase();
  const filteredSaved = q
    ? saved.filter((item) => (item.title ?? '').toLowerCase().includes(q) || item.text.toLowerCase().includes(q))
    : saved;

  const commitTitle = (id: string) => {
    onUpdateSaved(id, { title: titleDraft.trim() || undefined });
    setEditingTitleId(null);
  };

  return (
    <main className="start">
      <section className="hero">
        <div className="hero-copy">
          <div className="greeting-bar">
            <span className="greeting-text">{s.hello(user.name)}</span>
            {user.studio && <span className="greeting-studio">{user.studio}</span>}
          </div>
          <h1>{s.heroTitle}</h1>
          <p className="lead">
            {s.heroLeadBefore}
            <b>{s.heroLeadConfirmed}</b>
            {s.heroLeadMid1}
            <b>{s.heroLeadUnclear}</b>
            {s.heroLeadMid2}
            <b>{s.heroLeadMissing}</b>
            {s.heroLeadAfter}
          </p>

          <div className="paste">
            <label htmlFor="request" className="field-label">
              {s.pasteLabel}
            </label>
            <div className="textarea-wrap">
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
                placeholder={s.pastePlaceholder}
                rows={4}
                spellCheck={false}
                autoFocus={typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches}
              />
              {speechSupported && (
                <button
                  type="button"
                  className={listening ? 'mic-btn listening' : 'mic-btn'}
                  onClick={toggleMic}
                  aria-pressed={listening}
                  aria-label={listening ? s.micStop : s.micStart}
                  title={listening ? s.micStop : `${s.micStart} (${SPEECH_LANG[lang]})`}
                >
                  <svg className="mic-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path
                      fill="currentColor"
                      d="M12 14a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v5a3 3 0 0 0 3 3Zm5-3a1 1 0 1 1 2 0 7 7 0 0 1-6 6.92V20h3a1 1 0 1 1 0 2H8a1 1 0 1 1 0-2h3v-2.08A7 7 0 0 1 5 11a1 1 0 1 1 2 0 5 5 0 0 0 10 0Z"
                    />
                  </svg>
                  {listening && <span className="mic-label">{s.micListening}</span>}
                </button>
              )}
            </div>
            <div className="under-box">
              <span className={tooLong ? 'count bad' : 'count'}>
                {draft.length.toLocaleString('en-IN')} / {MAX_CHARS.toLocaleString('en-IN')} {s.characters}
              </span>
              <button type="button" className="ghost small" onClick={hideSelection} disabled={empty}>
                {s.hideSelected}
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
            {busy && <Progress lang={lang} />}
            <div className="actions">
              <button type="button" className="primary" onClick={tryCheck} disabled={busy || tooLong}>
                {busy ? s.checking : s.checkRequest}
              </button>
              {!busy && <span className="muted tiny keys">{s.orCtrlEnter}</span>}
            </div>
          </div>

          <div className="samples">
            <h2>{s.samplesHeading}</h2>
            <div className="sample-grid">
              {SAMPLE_ORDER.map((id) => SAMPLES.find((x) => x.id === id))
                .filter((x): x is Sample => Boolean(x))
                .map((sample) => (
                  <button type="button" key={sample.id} className="sample" onClick={() => onSample(sample)} disabled={busy}>
                    <strong>{sample.label}</strong>
                    <span>{sample.blurb}</span>
                  </button>
                ))}
            </div>
            <div className="small-print">
              <p className="muted tiny">{s.samplesPrintNote}</p>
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
                    <>{s.privacyDefault}</>
                  )}
                </span>
              </p>
            </div>
          </div>
        </div>

        <ProofSheet onOpen={onSample} lang={lang} />
      </section>

      {saved.length > 0 && (
        <section className="saved my-briefs" aria-label={s.myBriefs}>
          <div className="my-briefs-head">
            <div>
              <h2>{s.myBriefs}</h2>
              <p className="muted">{s.myBriefsSub}</p>
            </div>
            <input
              type="search"
              className="brief-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={s.searchBriefsPlaceholder}
              aria-label={s.searchBriefsPlaceholder}
            />
          </div>
          {filteredSaved.length === 0 ? (
            <p className="muted">{s.noMatchingBriefs}</p>
          ) : (
            <ul>
              {filteredSaved.map((item) => {
                const status: BriefStatus = item.status ?? 'Needs Reply';
                const statusClass = status.toLowerCase().replace(/\s+/g, '-');
                return (
                  <li key={item.id} className="brief-row">
                    {editingTitleId === item.id ? (
                      <form
                        className="brief-title-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          commitTitle(item.id);
                        }}
                      >
                        <input
                          type="text"
                          value={titleDraft}
                          onChange={(e) => setTitleDraft(e.target.value)}
                          placeholder={clip(item.text, 50)}
                          aria-label={s.editTitle}
                          autoFocus
                        />
                        <button type="submit" className="primary small">
                          {s.save}
                        </button>
                        <button type="button" className="ghost small" onClick={() => setEditingTitleId(null)}>
                          {s.cancel}
                        </button>
                      </form>
                    ) : (
                      <button type="button" className="saved-open" onClick={() => onOpen(item)}>
                        <span className="saved-title-row">
                          <span className="saved-text">
                            {item.title ? item.title : `“${clip(item.text, 80)}”`}
                            {item.replies?.length ? (
                              <span className="saved-replies">
                                {' '}
                                + {item.replies.length === 1 ? 'the reply' : `${item.replies.length} replies`}
                              </span>
                            ) : null}
                          </span>
                        </span>
                        <span className="saved-verdict">{headlineOf(item, lang)}</span>
                      </button>
                    )}
                    <div className="brief-controls">
                      <select
                        className={`brief-status status-${statusClass}`}
                        aria-label="Brief status"
                        value={status}
                        onChange={(e) => onUpdateSaved(item.id, { status: e.target.value as BriefStatus })}
                      >
                        {BRIEF_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {s.briefStatuses[st]}
                          </option>
                        ))}
                      </select>
                      {editingTitleId !== item.id && (
                        <button
                          type="button"
                          className="ghost small"
                          onClick={() => {
                            setEditingTitleId(item.id);
                            setTitleDraft(item.title ?? '');
                          }}
                          aria-label={s.editTitle}
                        >
                          {s.editTitle}
                        </button>
                      )}
                      <button
                        type="button"
                        className="ghost small"
                        onClick={() => onDelete(item.id)}
                        aria-label={s.deleteCheckAria}
                      >
                        {s.deleteBtn}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <section className="method">
        <h2>{s.methodHeading}</h2>
        <Method lang={lang} />
      </section>
    </main>
  );
}
