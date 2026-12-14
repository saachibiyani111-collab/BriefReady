import { useEffect, useMemo, useRef, useState } from 'react';
import type { Analysis, ChecklistKind, DecisionId, DecisionSlot, DecisionState, Heading, Item, Question, Span } from '../core/types';
import { HEADINGS, HEADING_NAMES, KINDS, KIND_NAMES, decisionName, infoFor, listFor } from '../core/catalog';
import { briefText, checklistRows, checklistText, messageText } from '../core/output';
import { clip } from '../core/text';
import { sanitisePointers } from '../core/analyze';
import { SAMPLES } from '../core/samples';
import { copyText } from '../api';
import { newId, type Reply, type Session } from '../store';
import { ItemChip, Meter, StatusChip } from './bits';
import { Changes, ReplyBox, TwoAnswers, pairsOf, type Pair } from './Conversation';
import { Original } from './Original';

type Patch = (s: Session) => Partial<Session>;

interface Props {
  session: Session;
  analysis: Analysis;
  update: (patch: Patch) => void;
  onBack: () => void;
  onLive: () => void;
  /** In a pasted chat: read another person's lines as the client's. */
  onClient: (name: string) => void;
  onReply: (text: string, saved?: Reply['pointers']) => void;
  onRetryReply: (id: string) => void;
  onRemoveReply: () => void;
  onUndoChoice: (ask: string) => void;
  busy: boolean;
}

const ORIGIN_NOTE: Record<Item['origin'], string> = {
  ai: 'pointed at by the AI',
  rule: 'flagged by a word rule',
  user: 'linked by you',
};

/* ------------------------------------------------------------------ one quoted item */

function ItemRow({
  item, analysis, active, onPick, onRemove, onLink, conflictShownAbove = false,
}: {
  item: Item;
  analysis: Analysis;
  active: boolean;
  onPick: () => void;
  onRemove: () => void;
  onLink?: () => void;
  /** The decision card already says "two different answers" once, so the item need not repeat it. */
  conflictShownAbove?: boolean;
}) {
  const reasons = item.reasons.filter((r) => !(conflictShownAbove && r.kind === 'conflict'));
  const { text } = analysis;
  // Each message of a conversation has its own source: a saved pointer set, the AI, or keyword rules.
  const mode = analysis.parts[item.part]?.mode ?? analysis.mode;
  const before = text.slice(item.sentence.start, item.start);
  const after = text.slice(item.end, item.sentence.end);
  const origin = item.origin === 'ai' && mode === 'sample' ? 'saved pointer' : item.suggestion ? 'found by keyword' : ORIGIN_NOTE[item.origin];
  // In a conversation, every quote says which message it is from.
  const from = analysis.turns.length > 1 ? analysis.turns[item.turn]?.name.replace(/^the /, '') : '';
  // The words were found, and the only thing holding the line back is that the word rules cannot read this language.
  // The user can read it, so the user may confirm it.
  const heldByLanguageOnly = item.origin !== 'user' && item.label === 'unclear' && item.reasons.length > 0 && item.reasons.every((r) => r.kind === 'language');
  return (
    <div
      className={`item item-${item.ruledOut ? 'ruled' : item.answered ? 'answered' : item.suggestion && item.label === 'confirmed' ? 'suggest' : item.label}${active ? ' active' : ''}`}
      id={`item-${item.id}`}
    >
      <div className="item-top">
        <ItemChip item={item} />
        <span className="where">
          {from && <b className="from">{from}</b>}
          {from && ' · '}
          {HEADING_NAMES[item.heading]}, {origin}
        </span>
        <button type="button" className="linklike remove" onClick={onRemove} aria-label={`Remove the link to "${clip(item.quote, 40)}"`}>
          Remove
        </button>
      </div>
      <blockquote onClick={onPick} title="Show these words in the original message">
        {before.length > 140 ? '…' + before.slice(-120) : before}
        <strong>{item.quote}</strong>
        {after.length > 140 ? after.slice(0, 120) + '…' : after}
      </blockquote>
      {item.setAside && (
        <p className="muted tiny answered-note">
          The client gave two answers and you picked the other one. This one is kept as the client wrote it, and it is not used.
        </p>
      )}
      {item.answered && !item.setAside && (
        <p className="muted tiny answered-note">
          {item.ruledOut
            ? 'A later message asks for this, and that is the answer in use now. This line is kept as it was written.'
            : 'A later message answers this clearly, so it no longer needs asking. This line is kept as it was written.'}
        </p>
      )}
      {!item.answered && reasons.length === 0 && item.label === 'unclear' && <p className="muted tiny">Held back by the two different answers noted above.</p>}
      {!item.answered && reasons.length > 0 && (
        <ul className="reasons">
          {reasons.map((r, i) => (
            <li key={i}>
              <span className="check-n">{r.check ? `Check ${r.check}:` : 'Guard:'}</span> {r.text}
            </li>
          ))}
        </ul>
      )}
      {onLink && !item.answered && ((item.suggestion && item.label === 'confirmed') || heldByLanguageOnly) && (
        <button type="button" className="ghost small" onClick={onLink}>
          Yes, the client said this: link it
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ one decision */

function AddDetail({ onAdd, onClose }: { onAdd: (text: string) => void; onClose: () => void }) {
  const [value, setValue] = useState('');
  const submit = () => {
    const t = value.trim();
    if (!t) return;
    onAdd(t);
    setValue('');
    onClose();
  };
  return (
    <form
      className="add-detail"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label>
        <span>Your detail. It will be marked &ldquo;You added (not confirmed)&rdquo; and a question will ask the client to confirm it.</span>
        <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="For example: I will set up the hosting" autoFocus />
      </label>
      <div className="row">
        <button type="submit" className="primary small" disabled={!value.trim()}>
          Add
        </button>
        <button type="button" className="ghost small" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function DecisionCard({
  d, analysis, session, update, active, setActive, pairs, onChoose,
}: {
  d: DecisionState;
  analysis: Analysis;
  session: Session;
  update: (patch: Patch) => void;
  active: string | null;
  setActive: (id: string) => void;
  /** Places where two messages give two answers to this decision. */
  pairs: Pair[];
  onChoose: (pair: Pair, kept: Item, dropped: Item[]) => void;
}) {
  const info = infoFor(d.id, analysis.kind);
  const asks = analysis.questions.filter((q) => q.decision === d.id && q.kind !== 'assumed');
  // A decision the message says nothing about is one short row: its question, and a way to add a detail.
  const short = d.status === 'missing' || (d.status === 'not-checked' && d.items.length === 0);
  const [showWhy, setShowWhy] = useState(false);
  const [adding, setAdding] = useState(false);
  return (
    <section
      className={`decision decision-${d.status}${short ? ' short' : ''}`}
      id={`decision-${d.id}`}
      aria-label={`${decisionName(d.id, analysis.kind)}: ${d.status}`}
    >
      <header>
        <span className="num">{d.number}</span>
        <h4>{decisionName(d.id, analysis.kind)}</h4>
        {!adding && (
          <button type="button" className="linklike add-link" onClick={() => setAdding(true)}>
            + Add a detail yourself
          </button>
        )}
        <StatusChip status={d.status} />
      </header>

      {pairs.map((pair) => (
        <TwoAnswers key={pair.ask} pair={pair} analysis={analysis} onPick={setActive} onChoose={(kept, dropped) => onChoose(pair, kept, dropped)} />
      ))}
      {d.conflict && pairs.length === 0 && (
        <p className="conflict">
          <span className="check-n">Check 5:</span> {d.conflict}
        </p>
      )}
      {d.items.map((item) => (
        <ItemRow
          key={item.id}
          item={item}
          analysis={analysis}
          conflictShownAbove={Boolean(d.conflict)}
          active={active === item.id}
          onPick={() => setActive(item.id)}
          onRemove={() => update((s) => ({ removed: [...s.removed, item.id], userLinks: s.userLinks.filter((l) => `${l.decision}:${l.start}:${l.end}` !== item.id) }))}
          onLink={() => update((s) => ({ userLinks: [...s.userLinks, { decision: d.id, start: item.start, end: item.end }] }))}
        />
      ))}
      {d.note && <p className="note">{d.note}</p>}
      {d.status !== 'confirmed' && (
        <div className="ask">
          {short && (
            <p className="nothing">
              {d.status === 'missing'
                ? analysis.parts.length > 1
                  ? 'Nothing in the conversation speaks to this.'
                  : 'Nothing in the message speaks to this.'
                : 'Not checked, because the AI step did not run. Select words in the message to link them yourself.'}
            </p>
          )}
          {d.tier === 'price' && (!short || showWhy) && (
            <p className="why">
              <b>Why it matters:</b> {info.why}
            </p>
          )}
          {asks.map((q) => (
            <p className="q" key={q.id}>
              <b>Ask:</b> {session.edits[q.id] ?? q.text}
            </p>
          ))}
          {short && d.tier === 'price' && (
            <button type="button" className="linklike why-toggle" onClick={() => setShowWhy(!showWhy)} aria-expanded={showWhy}>
              {showWhy ? 'Hide why it matters' : 'Why it matters'}
            </button>
          )}
        </div>
      )}

      {d.added.map((a) => (
        <div className="item item-added" key={a.id}>
          <div className="item-top">
            <span className="chip chip-added">
              <span aria-hidden="true">+</span> You added (not confirmed)
            </span>
            <button type="button" className="linklike remove" onClick={() => update((s) => ({ added: s.added.filter((x) => x.id !== a.id) }))}>
              Remove
            </button>
          </div>
          <p className="added-text">{a.text}</p>
        </div>
      ))}
      {adding && <AddDetail onClose={() => setAdding(false)} onAdd={(text) => update((s) => ({ added: [...s.added, { id: newId(), decision: d.id, text }] }))} />}
    </section>
  );
}

/* ------------------------------------------------------------------ questions */

function Questions({
  analysis, session, update, isTicked,
}: {
  analysis: Analysis;
  session: Session;
  update: (patch: Patch) => void;
  isTicked: (q: Question, index: number) => boolean;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const qs = analysis.questions;
  const count = qs.filter(isTicked).length;
  if (!qs.length) {
    return <p className="muted">No open questions. Every decision on the list is confirmed in the client&rsquo;s own words.</p>;
  }
  return (
    <>
      <p className="muted">
        Tick the ones to send. Blockers come first and the first five are ticked for you. <b>{count}</b> of {qs.length} selected.
      </p>
      <ul className="questions">
        {qs.map((q, i) => {
          const text = session.edits[q.id] ?? q.text;
          return (
            <li key={q.id} className={isTicked(q, i) ? 'on' : ''}>
              <input
                type="checkbox"
                id={`q-${q.id}`}
                checked={isTicked(q, i)}
                onChange={(e) => {
                  const all: Record<string, boolean> = {};
                  qs.forEach((x, k) => (all[x.id] = isTicked(x, k)));
                  all[q.id] = e.target.checked;
                  update(() => ({ ticked: all }));
                }}
              />
              <div className="q-body">
                {editing === q.id ? (
                  <textarea
                    aria-label="Edit this question"
                    value={text}
                    rows={2}
                    autoFocus
                    onChange={(e) => update((s) => ({ edits: { ...s.edits, [q.id]: e.target.value } }))}
                    onBlur={() => setEditing(null)}
                  />
                ) : (
                  <label htmlFor={`q-${q.id}`}>{text}</label>
                )}
                <div className="q-meta">
                  {q.blocker && <span className="tag tag-blocker">Blocks the price</span>}
                  {q.kind === 'assumed' && <span className="tag">Your assumption</span>}
                  {q.kind === 'wording' && <span className="tag">Vague wording</span>}
                  <span className="hint">Answer wanted: {q.hint}</span>
                  <button type="button" className="linklike" onClick={() => setEditing(editing === q.id ? null : q.id)}>
                    {editing === q.id ? 'Done' : 'Edit'}
                  </button>
                  {session.edits[q.id] !== undefined && (
                    <button
                      type="button"
                      className="linklike"
                      onClick={() =>
                        update((s) => {
                          const edits = { ...s.edits };
                          delete edits[q.id];
                          return { edits };
                        })
                      }
                    >
                      Undo edit
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <label className="toggle">
        <input type="checkbox" checked={session.hints} onChange={(e) => update(() => ({ hints: e.target.checked }))} /> Add a short note to
        each question saying what kind of answer is wanted (a date, a list). It never suggests the answer.
      </label>
    </>
  );
}

/* ------------------------------------------------------------------ copy */

type Tab = 'whatsapp' | 'email' | 'brief' | 'checklist';
const TABS: { id: Tab; label: string; short: string }[] = [
  { id: 'whatsapp', label: 'Questions for WhatsApp', short: 'WhatsApp message' },
  { id: 'email', label: 'Questions for email', short: 'Email' },
  { id: 'brief', label: 'Draft brief', short: 'Brief' },
  { id: 'checklist', label: 'Deliverables checklist', short: 'Checklist' },
];

function CopyPanel({
  tab, setTab, value, isEdited, onEdit, onReset, onCopy, copied,
}: {
  tab: Tab;
  setTab: (t: Tab) => void;
  value: string;
  isEdited: boolean;
  onEdit: (text: string) => void;
  onReset: () => void;
  onCopy: () => void;
  copied: Tab | 'failed' | null;
}) {
  return (
    <div className="copy-panel">
      <div className="tabs" role="tablist" aria-label="What to copy">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'tab on' : 'tab'} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <textarea
        className="copy-text"
        aria-label={`${TABS.find((t) => t.id === tab)!.label}: edit before copying`}
        value={value}
        rows={14}
        spellCheck={false}
        onChange={(e) => onEdit(e.target.value)}
      />
      <div className="row">
        <button type="button" className="primary" onClick={onCopy}>
          {copied === tab ? '\u2713 Copied' : 'Copy this text'}
        </button>
        {isEdited && (
          <>
            <span className="muted tiny">Edited by you.</span>
            <button type="button" className="ghost small" onClick={onReset}>
              Reset to the generated text
            </button>
          </>
        )}
        {copied === 'failed' && <span className="error">Copy was blocked by the browser. Select the text and copy it by hand.</span>}
        <span className="muted tiny grow">You can edit this text before you copy it.</span>
      </div>
      <div className="row print-row">
        <button type="button" className="ghost" onClick={() => window.print()}>
          Print or save as PDF
        </button>
        <span className="muted tiny grow">
          A clean sheet of the brief: the client&rsquo;s messages, every decision with its source, the checklist and the open questions.
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ the review screen */

/** The general list uses the website's decisions, so the AI's pointers serve both. */
const vocabulary = (kind: ChecklistKind): ChecklistKind => (kind === 'general' ? 'website' : kind);

export function Review({ session, analysis, update, onBack, onLive, onClient, onReply, onRetryReply, onRemoveReply, onUndoChoice, busy }: Props) {
  const [active, setActive] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'open' | 'confirmed'>('all');
  const [showRaw, setShowRaw] = useState(false);
  const [tab, setTab] = useState<Tab>('whatsapp');
  const [edited, setEdited] = useState<Partial<Record<Tab, string>>>({});
  const [copied, setCopied] = useState<Tab | 'failed' | null>(null);
  useEffect(() => setEdited({}), [session.id]);

  const isTicked = (q: Question, index: number) => session.ticked?.[q.id] ?? index < 5;
  const selected = analysis.questions.filter(isTicked);
  const generated: Record<Tab, string> = useMemo(
    () => ({
      whatsapp: messageText(analysis, { style: 'whatsapp', questions: selected, hints: session.hints, edits: session.edits }),
      email: messageText(analysis, { style: 'email', questions: selected, hints: session.hints, edits: session.edits }),
      brief: briefText(analysis),
      checklist: checklistText(analysis),
    }),
    // `selected` is rebuilt on every render, so depend on what it is made from.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [analysis, session.ticked, session.hints, session.edits],
  );
  const textOf = (t: Tab) => edited[t] ?? generated[t];
  /** One tap: copy the brief, the checklist or the message. */
  const copyNow = async (t: Tab) => {
    const ok = await copyText(textOf(t));
    setCopied(ok ? t : 'failed');
    window.setTimeout(() => setCopied(null), 2500);
  };
  const price = analysis.decisions.filter((d) => d.tier === 'price');
  const start = analysis.decisions.filter((d) => d.tier === 'start');
  const show = (d: DecisionState) => filter === 'all' || (filter === 'confirmed' ? d.status === 'confirmed' : d.status !== 'confirmed');
  const others = analysis.items.filter((i) => i.decision === 'none');
  const rows = checklistRows(analysis);
  const raw = sanitisePointers(session.pointers);
  const replies = session.replies ?? [];
  const blockedFirst = analysis.blocked.filter((b) => b.part === 0).length;
  // Of the phrases the AI pointed at in the first message, how many the word rules held back.
  const heldFirst = analysis.items.filter((i) => i.part === 0 && i.origin === 'ai' && i.label === 'unclear' && !i.ruledOut).length;
  // The AI is given one checklist. If the user switches to another, it has to be asked again to point at that list's decisions.
  const askedWithAnother = session.mode === 'ai' && vocabulary(analysis.kind) !== vocabulary(session.aiKind ?? 'website');
  const chat = analysis.parts[0].chat;
  const sampleReply = session.sampleId ? SAMPLES.find((x) => x.id === session.sampleId)?.reply : undefined;
  const pairs = pairsOf(analysis);
  /**
   * The user knows which of two answers counts. Nothing is deleted: the other answer stays in the brief,
   * marked "Set aside by you", and the choice can be taken back.
   */
  const choose = (pair: Pair, kept: Item, dropped: Item[]) =>
    update((s) => ({
      choices: [...(s.choices ?? []).filter((c) => c.ask !== pair.ask), { ask: pair.ask, kept: kept.id, dropped: dropped.map((x) => ({ id: x.id, quote: x.quote })) }],
    }));

  const pick = (id: string) => {
    setActive(id);
    const el = document.getElementById(`item-${id}`);
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const link = (decision: DecisionSlot, span: Span, heading?: Heading) =>
    update((s) => ({
      userLinks: [...s.userLinks.filter((l) => !(l.decision === decision && l.start === span.start && l.end === span.end)), { decision, ...span, heading }],
      removed: s.removed.filter((id) => id !== `${decision}:${span.start}:${span.end}`),
    }));
  const removeItem = (item: Item) =>
    update((s) => ({ removed: [...s.removed, item.id], userLinks: s.userLinks.filter((l) => !(l.start === item.start && l.end === item.end)) }));

  const group = (title: string, list: DecisionState[]) =>
    list.some(show) && (
      <div className="group">
        <h3>{title}</h3>
        {list.filter(show).map((d) => (
          <DecisionCard
            key={d.id}
            d={d}
            analysis={analysis}
            session={session}
            update={update}
            active={active}
            setActive={pick}
            pairs={pairs.filter((x) => x.items.some((i) => i.decision === d.id))}
            onChoose={choose}
          />
        ))}
      </div>
    );

  // The bar can take one row or two. Whatever sticks below it, or scrolls into view, starts under its real height.
  const bar = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = bar.current;
    const root = sheet.current;
    if (!el || !root) return;
    const measure = () => root.style.setProperty('--bar-h', `${Math.round(el.getBoundingClientRect().height)}px`);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <main className="review" ref={sheet}>
      <header className="print-only print-head">
        <p className="print-title">Project brief (draft)</p>
        <p>
          Checked with BriefReady on {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}. Every line
          marked &ldquo;Client said&rdquo; is a quote from the client&rsquo;s own words. Items marked &ldquo;To be confirmed&rdquo; are not yet
          included in the price or timeline.
        </p>
      </header>
      <section className={`verdict verdict-${analysis.verdict.level}`} aria-live="polite">
        <div className="verdict-main">
          <h1 className="verdict-head">{analysis.verdict.headline}</h1>
          <p className="verdict-detail">{analysis.verdict.detail}</p>
          <Meter decisions={analysis.decisions} kind={analysis.kind} counter={analysis.counter} />
        </div>
        <div className="verdict-side">
          <a className="ghost button-link" href="#reply">
            {replies.length ? 'Add another reply' : 'Add the client’s reply'}
          </a>
          <button type="button" className="ghost" onClick={onBack}>
            Check another request
          </button>
        </div>
      </section>

      {session.mode === 'sample' && (
        <p className="banner banner-info">
          <b>Sample run.</b> Saved pointers, no AI call.
          {blockedFirst > 0 && <> One of them is not in the message on purpose: see &ldquo;Blocked claims&rdquo; below.</>}{' '}
          {sampleReply && replies.length === 0 && (
            <>
              <button type="button" className="primary small banner-act" onClick={() => onReply(sampleReply.text, sampleReply.pointers)} disabled={busy}>
                Add the sample reply
              </button>{' '}
              to see the brief update.{' '}
            </>
          )}
          <button type="button" className="linklike" onClick={onLive} disabled={busy}>
            {busy ? 'Asking the AI…' : 'Run this message through the live AI instead'}
          </button>
          {session.aiNote && !busy && <span className="error"> The live AI did not answer: {session.aiNote} Still showing the saved pointers.</span>}
        </p>
      )}
      {session.mode === 'rules' && (
        <p className="banner banner-warn">
          <b>The AI step did not run.</b> {session.aiNote} The word rules still ran, so vague words, hedges and relative dates are flagged.
          Nothing is confirmed by keyword alone: decisions read &ldquo;Not checked&rdquo; until you link the client&rsquo;s words yourself.{' '}
          <button type="button" className="linklike" onClick={onLive} disabled={busy}>
            {busy ? 'Asking the AI…' : 'Try the AI again'}
          </button>
        </p>
      )}
      {session.mode === 'ai' && (
        <p className="banner banner-live">
          <b>Checked with the live AI</b> ({session.model}
          {typeof session.ms === 'number' ? `, ${(session.ms / 1000).toFixed(1)} seconds` : ''}). It pointed at {raw.length}{' '}
          {raw.length === 1 ? 'phrase' : 'phrases'}; code found {raw.length - blockedFirst} in the message, blocked {blockedFirst} and held{' '}
          {heldFirst} at Unclear. The AI only pointed at words. Every label below was decided by code.
        </p>
      )}
      {chat && (
        <p className="banner banner-info">
          <b>WhatsApp chat.</b>{' '}
          {chat.senders.length > 1 ? (
            <>
              Only <b>{chat.client}</b>&rsquo;s lines are read as the client&rsquo;s words. What{' '}
              {chat.senders.filter((x) => x.name !== chat.client).map((x) => x.name).join(' and ')} wrote, and every date, time and name, is
              greyed out and can never be quoted.
              {analysis.turns.length > 1 && <> It is read in order: a later clear line settles an earlier vague one.</>}{' '}
              {chat.senders
                .filter((x) => x.name !== chat.client)
                .map((x) => (
                  <button key={x.name} type="button" className="linklike" onClick={() => onClient(x.name)} disabled={busy}>
                    {busy ? 'Reading…' : `Wrong person? The client is ${x.name}`}
                  </button>
                ))}
            </>
          ) : (
            <>
              Only <b>{chat.client}</b> wrote in it. The dates, times and names are greyed out and can never be quoted.
            </>
          )}
        </p>
      )}
      {analysis.hinglish.length > 0 && (
        <p className="banner banner-info">
          <b>Hinglish.</b> Hindi words were noticed ({analysis.hinglish.slice(0, 3).map((w) => `“${w}”`).join(', ')}), so the Hindi word rules
          ran too: <i>nahi</i>, <i>shayad</i>, <i>baad mein</i>, <i>jaldi</i>, <i>kal</i> and the like. That list is shorter than the English
          one, so read each Confirmed line once.
        </p>
      )}
      {!analysis.english.ok && (
        <p className="banner banner-warn">
          <b>Language guard.</b> {analysis.english.why} The word rules read English, and Hindi written in English letters. They cannot read
          this, so nothing is confirmed automatically. Read each line below and press &ldquo;Yes, the client said this&rdquo; on the ones that
          are right.
        </p>
      )}
      {analysis.injection.length > 0 && (
        <p className="banner banner-warn">
          <b>This message contains text that reads like orders to an AI tool.</b> BriefReady treats the whole message as data. Anything
          quoted from that sentence is held at Unclear.
        </p>
      )}

      <nav className="bar" aria-label="Sections and copy" ref={bar}>
        <div className="bar-links">
          {replies.length > 0 && <a href="#changes">What changed</a>}
          <a href="#brief">Brief</a>
          <a href="#checklist">
            Checklist <span className="n">{rows.length}</span>
          </a>
          <a href="#questions">
            Questions <span className="n">{analysis.questions.length}</span>
          </a>
          <a href="#copy">Edit and copy</a>
          <a href="#reply">Client replied?</a>
          <a href="#summary">Check summary</a>
        </div>
        <div className="bar-copy" role="group" aria-label="Copy in one tap">
          <span className="bar-label" aria-hidden="true">Copy</span>
          {TABS.map((t) => (
            <button key={t.id} type="button" className="ghost small" onClick={() => copyNow(t.id)} title={`Copy: ${t.label}`}>
              {copied === t.id ? '✓ Copied' : t.short}
            </button>
          ))}
        </div>
      </nav>

      <div className="split">
        <div className="left">
          <Original analysis={analysis} hidden={session.hidden} active={active} onPick={pick} onLink={link} />
        </div>

        <div className="right">
          <Changes session={session} analysis={analysis} busy={busy} onPick={pick} onRetryReply={onRetryReply} onRemoveReply={onRemoveReply} />
          <section className="card" id="brief">
            <header className="card-head">
              <h2>Draft brief</h2>
              <div className="seg" role="group" aria-label="Which decisions to show">
                {(['all', 'open', 'confirmed'] as const).map((f) => (
                  <button key={f} type="button" className={filter === f ? 'on' : ''} onClick={() => setFilter(f)} aria-pressed={filter === f}>
                    {f === 'all' ? 'All' : f === 'open' ? 'Unclear and missing' : 'Confirmed'}
                  </button>
                ))}
              </div>
            </header>
            <div className="kind-row">
              <span className="muted">Checklist:</span>
              <div className="seg" role="group" aria-label="Which checklist to use">
                {KINDS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={analysis.kind === k ? 'on' : ''}
                    aria-pressed={analysis.kind === k}
                    title={`${listFor(k).length} decisions`}
                    onClick={() => update(() => ({ kind: k }))}
                  >
                    {KIND_NAMES[k]}
                  </button>
                ))}
              </div>
              <span className="muted kind-how">
                {session.kind ? (
                  <>
                    picked by you.{' '}
                    <button type="button" className="linklike" onClick={() => update(() => ({ kind: undefined }))}>
                      Pick it from the client&rsquo;s words
                    </button>
                  </>
                ) : (
                  'picked from the client’s words'
                )}
              </span>
            </div>
            {askedWithAnother && (
              <p className="banner banner-warn kind-note">
                <b>The AI was asked with the {KIND_NAMES[session.aiKind ?? 'website'].toLowerCase()} checklist.</b> It could only point at that
                list&rsquo;s decisions, so some lines on this one may read Missing.{' '}
                <button type="button" className="linklike" onClick={onLive} disabled={busy}>
                  {busy ? 'Asking the AI…' : `Ask the AI again with the ${KIND_NAMES[analysis.kind].toLowerCase()} checklist`}
                </button>
              </p>
            )}

            {(session.choices ?? []).length > 0 && (
              <ul className="choices" aria-label="Answers you picked">
                {(session.choices ?? []).map((c) => {
                  const kept = analysis.items.find((i) => i.id === c.kept);
                  return (
                    <li key={c.ask}>
                      You went with {kept ? <q>{clip(kept.quote, 60)}</q> : 'one answer'} over{' '}
                      {c.dropped.map((x, i) => (
                        <span key={x.id}>
                          {i > 0 && ' and '}
                          <q>{clip(x.quote, 60)}</q>
                        </span>
                      ))}
                      . The other answer is kept below, marked &ldquo;Set aside by you&rdquo;.{' '}
                      <button type="button" className="linklike" onClick={() => onUndoChoice(c.ask)}>
                        Undo
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {group('Needed before giving a price', price)}
            {group('Needed before starting work', start)}

            {(others.length > 0 || analysis.wording.length > 0) && filter === 'all' && (
              <div className="group">
                <h3>{analysis.parts.length > 1 ? 'Other points in the conversation' : 'Other points in the message'}</h3>
                {HEADINGS.map((h) => {
                  const list = others.filter((i) => i.heading === h);
                  return list.length ? (
                    <div key={h} className="decision decision-none">
                      <header>
                        <h4>{HEADING_NAMES[h]}</h4>
                      </header>
                      {list.map((item) => (
                        <ItemRow key={item.id} item={item} analysis={analysis} active={active === item.id} onPick={() => setActive(item.id)} onRemove={() => removeItem(item)} />
                      ))}
                    </div>
                  ) : null;
                })}
                {analysis.wording.length > 0 && (
                  <div className="decision decision-none">
                    <header>
                      <h4>Unclear wording</h4>
                    </header>
                    {analysis.wording.map((item) => (
                      <ItemRow key={item.id} item={item} analysis={analysis} active={active === item.id} onPick={() => setActive(item.id)} onRemove={() => removeItem(item)} />
                    ))}
                  </div>
                )}
              </div>
            )}
            <p className="footer-line">Items marked To be confirmed are not yet included in the price or timeline.</p>
          </section>

          <section className="card" id="checklist">
            <header className="card-head">
              <h2>Deliverables checklist</h2>
            </header>
            {rows.length === 0 ? (
              <p className="muted">Nothing to deliver is stated clearly yet. The questions below will get you there.</p>
            ) : (
              <>
                {(['deliver', 'limit'] as const).map((groupName) => {
                  const list = rows.filter((r) => r.group === groupName);
                  if (!list.length) return groupName === 'deliver' ? <p key={groupName} className="muted">Nothing to build is stated clearly yet.</p> : null;
                  return (
                    <div key={groupName}>
                      <h3 className="sub">{groupName === 'deliver' ? 'To deliver' : 'Must not include'}</h3>
                      <ul className="checklist">
                        {list.map((r) => (
                          <li key={r.id} className={r.group}>
                            <span className="box" aria-hidden="true" />
                            <span className="row-text">{r.tag === 'You added (not confirmed)' ? r.text : <q>{r.text}</q>}</span>
                            <span className={`chip ${r.tag.startsWith('Client said') ? 'chip-confirmed' : r.tag.startsWith('You added') ? 'chip-added' : 'chip-unclear'}`}>{r.tag}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </>
            )}
          </section>

          <section className="card" id="questions">
            <header className="card-head">
              <h2>Questions for the client</h2>
            </header>
            <Questions analysis={analysis} session={session} update={update} isTicked={isTicked} />
          </section>

          <section className="card" id="copy">
            <header className="card-head">
              <h2>Edit and copy</h2>
            </header>
            <CopyPanel
              tab={tab}
              setTab={setTab}
              value={textOf(tab)}
              isEdited={edited[tab] !== undefined}
              onEdit={(text) => setEdited({ ...edited, [tab]: text })}
              onReset={() => {
                const next = { ...edited };
                delete next[tab];
                setEdited(next);
              }}
              onCopy={() => copyNow(tab)}
              copied={copied}
            />
          </section>

          <ReplyBox session={session} busy={busy} onReply={onReply} />

          <section className="card" id="summary">
            <header className="card-head">
              <h2>Check summary</h2>
            </header>
            <p className="summary-line">{analysis.summaryLine}</p>
            <h3 className="sub">Blocked claims</h3>
            {analysis.blocked.length === 0 ? (
              <p className="muted">None. Every phrase that was pointed at is in the message it was pointed at in.</p>
            ) : (
              <ul className="blocked">
                {analysis.blocked.map((b, i) => (
                  <li key={i}>
                    <span className="chip chip-missing">
                      <span aria-hidden="true">{'✕'}</span> Blocked
                    </span>{' '}
                    <q>{clip(b.pointer.quote, 120)}</q>{' '}
                    <span className="muted">
                      {b.why === 'not-found'
                        ? `was pointed at for “${b.pointer.decision === 'none' ? 'other point' : decisionName(b.pointer.decision as DecisionId, analysis.kind)}”, but these words are not in ${analysis.parts.length > 1 ? analysis.parts[b.part].name : analysis.parts[0].chat ? 'the client’s lines' : 'the message'}. It is not used anywhere.`
                        : b.why === 'too-long'
                          ? 'is too long to be a quote. It is not used anywhere.'
                          : 'was empty. It is not used anywhere.'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className="linklike" onClick={() => setShowRaw(!showRaw)} aria-expanded={showRaw}>
              {showRaw ? 'Hide' : 'Show'} the raw pointers ({raw.length + replies.reduce((n, r) => n + r.pointers.length, 0)})
            </button>
            {showRaw && (
              <div className="raw-wrap">
                <table className="raw">
                  <thead>
                    <tr>
                      {replies.length > 0 && <th>Message</th>}
                      <th>Decision</th>
                      <th>Heading</th>
                      <th>Quote</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[raw, ...replies.map((r) => r.pointers)].flatMap((set, part) =>
                      set.map((r, i) => (
                        <tr key={`${part}-${i}`}>
                          {replies.length > 0 && <td>{analysis.parts[part]?.name.replace(/^the /, '')}</td>}
                          <td>{r.decision}</td>
                          <td>{r.heading}</td>
                          <td>{r.quote}</td>
                        </tr>
                      )),
                    )}
                  </tbody>
                </table>
                <p className="muted tiny">
                  {session.mode === 'ai'
                    ? 'This is everything the AI returned: three slots per pointer, nothing else.'
                    : session.mode === 'sample'
                      ? 'Saved pointer set for this sample, in the same three-slot form the AI returns.'
                      : 'Keyword pointers, in the same three-slot form the AI returns.'}
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
