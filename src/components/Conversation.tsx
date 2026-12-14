/**
 * The conversation: the client's reply, what it changed, and two answers side by side.
 * Nothing here decides anything. It shows what the same six checks found when the reply was added.
 */
import { useMemo, useState } from 'react';
import type { Analysis, Item } from '../core/types';
import { analyze } from '../core/analyze';
import { replyChanges } from '../core/changes';
import { SAMPLES } from '../core/samples';
import { clip } from '../core/text';
import { MAX_CHARS } from '../api';
import { inputOf, type Reply, type Session } from '../store';
import { Progress, StatusChip } from './bits';
import { ui, trVerdict, trCounter, trDecision, type Lang } from '../i18n';

const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/* ------------------------------------------------------------------ paste the reply */

export function ReplyBox({
  session, busy, onReply, lang = 'en',
}: {
  session: Session;
  busy: boolean;
  onReply: (text: string, saved?: Reply['pointers']) => void;
  lang?: Lang;
}) {
  const s = ui(lang);
  const [text, setText] = useState('');
  const [hint, setHint] = useState('');
  const count = session.replies?.length ?? 0;
  const sample = session.sampleId ? SAMPLES.find((s) => s.id === session.sampleId)?.reply : undefined;
  const sampleUsed = Boolean(sample && session.replies?.some((r) => r.text === sample.text));
  const tooLong = text.length > MAX_CHARS;

  const submit = () => {
    const t = text.trim();
    if (!t) {
      setHint('Paste the client’s reply first.');
      return;
    }
    if (t === session.text.trim() || session.replies?.some((r) => r.text.trim() === t)) {
      setHint('This text is already in the conversation. Paste only what the client wrote after it.');
      return;
    }
    if (busy || tooLong) return;
    setHint('');
    onReply(t);
    setText('');
  };

  return (
    <section className="card reply-card" id="reply" aria-label="The client's reply">
      <header className="card-head">
        <h2>{count ? s.replyHeadingNext : s.replyHeadingFirst}</h2>
      </header>
      <p className="muted">{s.replySub}</p>
      <label htmlFor="reply-text" className="field-label">
        {s.replyLabel}
      </label>
      <textarea
        id="reply-text"
        value={text}
        rows={4}
        spellCheck={false}
        placeholder={s.replyPlaceholder}
        onChange={(e) => {
          setText(e.target.value);
          setHint('');
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            submit();
          }
        }}
      />
      <div className="under-box">
        <span className={tooLong ? 'count bad' : 'count'}>
          {text.length.toLocaleString('en-IN')} / {MAX_CHARS.toLocaleString('en-IN')} characters
        </span>
      </div>
      {hint && <p className="hint-line">{hint}</p>}
      {tooLong && <p className="error">This is longer than 6,000 characters. Paste only the reply itself.</p>}
      {busy && <Progress lang={lang} />}
      <div className="actions">
        <button type="button" className="primary" onClick={submit} disabled={busy || tooLong}>
          {busy ? s.checking : s.updateBriefBtn}
        </button>
        {sample && !sampleUsed && (
          <button type="button" className="ghost" onClick={() => onReply(sample.text, sample.pointers)} disabled={busy}>
            {s.useSampleReplyBtn}
          </button>
        )}
      </div>
      {sample && !sampleUsed && (
        <p className="muted tiny">
          The sample reply settles three lines, leaves the budget vague and asks for the blog the first message ruled out.
        </p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ what the reply changed */

function ReplySource({ reply, analysis, part, busy, onRetry }: { reply: Reply; analysis: Analysis; part: number; busy: boolean; onRetry: () => void }) {
  const blocked = analysis.blocked.filter((b) => b.part === part).length;
  const found = reply.pointers.length - blocked;
  if (reply.mode === 'ai') {
    return (
      <p className="reply-source">
        Read by the live AI ({reply.model}
        {typeof reply.ms === 'number' ? `, ${(reply.ms / 1000).toFixed(1)} seconds` : ''}). It pointed at {reply.pointers.length}{' '}
        {reply.pointers.length === 1 ? 'phrase' : 'phrases'}; code found {found} in the reply and blocked {blocked}.
      </p>
    );
  }
  if (reply.mode === 'sample') {
    return (
      <p className="reply-source">
        Sample reply: saved pointers, no AI call.{blocked > 0 && <> One of them is not in the reply on purpose, and it is blocked.</>}{' '}
        <button type="button" className="linklike" onClick={onRetry} disabled={busy}>
          {busy ? 'Asking the AI…' : 'Read this reply with the live AI instead'}
        </button>
        {reply.aiNote && !busy && <span className="error"> The live AI did not answer: {reply.aiNote}</span>}
      </p>
    );
  }
  return (
    <p className="reply-source reply-source-warn">
      <b>The AI step did not run for this reply.</b> {reply.aiNote} Keyword rules pointed instead, and a keyword match confirms nothing: link
      the client&rsquo;s words yourself, or{' '}
      <button type="button" className="linklike" onClick={onRetry} disabled={busy}>
        {busy ? 'asking the AI…' : 'try the AI again'}
      </button>
      .
    </p>
  );
}

export function Changes({
  session, analysis, busy, onPick, onRetryReply, onRemoveReply, lang = 'en',
}: {
  session: Session;
  analysis: Analysis;
  busy: boolean;
  onPick: (id: string) => void;
  onRetryReply: (id: string) => void;
  onRemoveReply: () => void;
  lang?: Lang;
}) {
  const s = ui(lang);
  const replies = session.replies ?? [];
  // The same checks, run without each reply and with it.
  const lists = useMemo(
    () =>
      replies.map((_, i) => {
        const before = analyze(inputOf(session, i));
        const after = i === replies.length - 1 ? analysis : analyze(inputOf(session, i + 1));
        return replyChanges(before, after, i + 1);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session, analysis],
  );
  if (!replies.length) return null;
  const newestFirst = lists.map((list, i) => ({ list, reply: replies[i], i })).reverse();
  return (
    <section className="card changes-card" id="changes" aria-label="What the reply changed">
      <header className="card-head">
        <h2>{replies.length === 1 ? s.whatChangedOne : s.whatChangedMany}</h2>
      </header>
      {newestFirst.map(({ list, reply, i }) => (
        <div className="change-set" key={reply.id}>
          {replies.length > 1 && <h3 className="sub">Reply {i + 1}</h3>}
          {list.verdictMoved ? (
            <dl className="verdict-move">
              <div>
                <dt>{s.beforeReply}</dt>
                <dd className="was">{list.verdictBefore}</dd>
              </div>
              <div>
                <dt>{s.withReply}</dt>
                <dd>{trVerdict(analysis.verdict, lang).headline}</dd>
              </div>
            </dl>
          ) : (
            <p className="verdict-same">
              {s.verdictDidNotMove} <b>{list.verdictAfter}</b>
            </p>
          )}
          <p className="muted tiny counter-move">
            {list.counterBefore}
            <span aria-hidden="true">{' → '}</span>
            <span className="sr-only"> became </span>
            {i === replies.length - 1 ? trCounter(analysis.counts, lang, list.counterAfter) : list.counterAfter}
          </p>
          <ReplySource reply={reply} analysis={analysis} part={i + 1} busy={busy} onRetry={() => onRetryReply(reply.id)} />
          {list.changes.length === 0 ? (
            <p className="muted">
              Nothing in this reply speaks to a decision on the list, so no label moved.
              {list.blocked > 0 && ' What was pointed at is not in the reply, so it was blocked.'}
            </p>
          ) : (
            <ul className="change-list">
              {list.changes.map((c) => (
                <li key={c.decision} className={`change change-${c.kind}`}>
                  <div className="change-top">
                    <a className="change-name" href={`#decision-${c.decision}`}>
                      {c.number}. {lang === 'en' ? c.name : trDecision(c.decision, analysis.kind, lang).name}
                    </a>
                    <span className="change-move">
                      <StatusChip status={c.from} lang={lang} />
                      <span className="arrow" aria-hidden="true">
                        →
                      </span>
                      <span className="sr-only">became</span>
                      <StatusChip status={c.to} lang={lang} />
                    </span>
                  </div>
                  <p className="change-text">{c.text}</p>
                  <ul className="change-quotes" aria-label="The reply's own words">
                    {c.quotes.map((q) => (
                      <li key={q.id}>
                        <button
                          type="button"
                          className={`quote-link quote-${q.suggestion ? 'suggest' : q.label}`}
                          onClick={() => onPick(q.id)}
                          title="Show these words in the reply"
                        >
                          <q>{clip(q.quote, 120)}</q>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {c.why && <p className="change-why">{c.why}</p>}
                  {c.settles.map((q) => (
                    <p className="change-q" key={q}>
                      <b>{s.settlesQuestion}</b> {q}
                    </p>
                  ))}
                  {c.stillToAsk.map((q) => (
                    <p className="change-q" key={q}>
                      <b>{s.stillToAsk}</b> {q}
                    </p>
                  ))}
                  {c.answered.length > 0 && (
                    <p className="muted tiny">
                      Earlier wording it answers: {c.answered.map((a) => `“${clip(a.quote, 60)}”`).join(', ')}.
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
          {list.untouched.length > 0 && (
            <p className="muted change-rest">
              <b>Not answered by this reply:</b> {list.untouched.map((u) => u.name).join(', ')}. Their questions are still in the list below.
            </p>
          )}
          {list.blocked > 0 && list.changes.length > 0 && (
            <p className="muted tiny">
              {list.blocked} {list.blocked === 1 ? 'claim about this reply was' : 'claims about this reply were'} blocked, because the words are
              not in the reply. See <a href="#summary">Blocked claims</a>.
            </p>
          )}
          {i === replies.length - 1 && (
            <button type="button" className="linklike remove-reply" onClick={onRemoveReply} disabled={busy}>
              Remove {replies.length === 1 ? 'the reply' : 'this reply'}
            </button>
          )}
        </div>
      ))}
    </section>
  );
}

/* ------------------------------------------------------------------ two answers, side by side */

export interface Pair {
  /** The question that names both answers. */
  ask: string;
  items: Item[];
}

/** Every place where two messages give two answers. */
export function pairsOf(analysis: Analysis): Pair[] {
  const byAsk = new Map<string, Item[]>();
  for (const it of analysis.items) {
    if (it.answered) continue;
    for (const r of it.reasons) {
      if (r.kind !== 'conflict' || !r.ask) continue;
      const list = byAsk.get(r.ask) ?? [];
      if (!list.includes(it)) list.push(it);
      byAsk.set(r.ask, list);
    }
  }
  return [...byAsk.entries()].filter(([, items]) => items.length >= 2).map(([ask, items]) => ({ ask, items: items.sort((a, b) => a.start - b.start) }));
}

export function TwoAnswers({
  pair, analysis, onChoose, onPick,
}: {
  pair: Pair;
  analysis: Analysis;
  onChoose: (kept: Item, dropped: Item[]) => void;
  onPick: (id: string) => void;
}) {
  return (
    <div className="two-answers" role="group" aria-label="Two answers from the client">
      <p className="two-head">
        <span className="check-n">Check 5:</span> the client gave two answers. Only the client can say which one counts. If you already
        know, pick it: the other answer stays in the brief, marked as set aside.
      </p>
      <div className="two-grid">
        {pair.items.map((it) => (
          <div className="two-side" key={it.id}>
            <span className="two-from">{cap(analysis.turns[it.turn]?.name ?? 'the message')}</span>
            <button type="button" className="quote-link" onClick={() => onPick(it.id)} title="Show these words in the message">
              <q>{clip(it.quote, 140)}</q>
            </button>
            <button type="button" className="ghost small" onClick={() => onChoose(it, pair.items.filter((x) => x !== it))}>
              Go with this one
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
