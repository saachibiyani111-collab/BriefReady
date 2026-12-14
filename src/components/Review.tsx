import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Analysis, ChecklistKind, DecisionId, DecisionSlot, DecisionState, Heading, Item, Question, Span } from '../core/types';
import { HEADINGS, KINDS, decisionName, listFor } from '../core/catalog';
import { briefText, checklistRows, checklistText, messageText, signOffText } from '../core/output';
import { checkScopeCreep, type ScopeCreepReport } from '../core/changes';
import { clip } from '../core/text';
import { sanitisePointers } from '../core/analyze';
import { SAMPLES } from '../core/samples';
import { copyText } from '../api';
import type { LocalUser } from '../auth';
import { trCounter, trDecision, trQuestion, trReason, trVerdict, ui, type Lang } from '../i18n';
import { newId, type Reply, type Session } from '../store';
import { ItemChip, Meter, StatusChip } from './bits';
import { Changes, ReplyBox, TwoAnswers, pairsOf, type Pair } from './Conversation';
import { Original } from './Original';

type Patch = (s: Session) => Partial<Session>;

interface Props {
  lang?: Lang;
  user?: LocalUser;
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

/**
 * Group multiple Confirmed claims within the same decision that point to the exact same
 * containing sentence, so one sentence card displays all matched quotes together instead of
 * rendering duplicate sentence cards back-to-back.
 */
function groupItems(items: Item[]): Item[][] {
  const groups: Item[][] = [];
  const bySentence = new Map<string, Item[]>();
  for (const item of items) {
    const isGroupable = item.label === 'confirmed' && !item.suggestion && !item.ruledOut && !item.answered && !item.setAside;
    if (!isGroupable) {
      groups.push([item]);
      continue;
    }
    const key = `${item.part}:${item.sentence.start}:${item.sentence.end}`;
    const existing = bySentence.get(key);
    if (existing) existing.push(item);
    else {
      const bucket = [item];
      bySentence.set(key, bucket);
      groups.push(bucket);
    }
  }
  return groups;
}

/* ------------------------------------------------------------------ one quoted item (or grouped sentence card) */

function ItemRow({
  items, analysis, active, onPick, onRemove, onLink, conflictShownAbove = false, lang = 'en',
}: {
  items: Item[];
  analysis: Analysis;
  active: string | null;
  onPick: (id: string) => void;
  onRemove: (items: Item[]) => void;
  onLink?: (item: Item) => void;
  /** The decision card already says "two different answers" once, so the item need not repeat it. */
  conflictShownAbove?: boolean;
  lang?: Lang;
}) {
  const t = ui(lang);
  const item = items[0];
  const reasons = item.reasons.filter((r) => !(conflictShownAbove && r.kind === 'conflict'));
  const { text } = analysis;
  const sorted = [...items].sort((a, b) => a.start - b.start || a.end - b.end);
  const firstStart = sorted[0].start;
  const lastEnd = sorted[sorted.length - 1].end;
  const before = text.slice(item.sentence.start, firstStart);
  const after = text.slice(lastEnd, item.sentence.end);
  const origins = [
    ...new Set(
      items.map((it) => {
        const mode = analysis.parts[it.part]?.mode ?? analysis.mode;
        return it.origin === 'ai' && mode === 'sample' ? 'saved pointer' : it.suggestion ? 'found by keyword' : ORIGIN_NOTE[it.origin];
      }),
    ),
  ].join(', ');
  const from = analysis.turns.length > 1 ? analysis.turns[item.turn]?.name.replace(/^the /, '') : '';
  const heldByLanguageOnly =
    item.origin !== 'user' && item.label === 'unclear' && item.reasons.length > 0 && item.reasons.every((r) => r.kind === 'language');
  const isActive = Boolean(active && items.some((x) => x.id === active));

  const middle: ReactNode[] = [];
  let cursor = firstStart;
  for (const it of sorted) {
    if (it.start > cursor) middle.push(text.slice(cursor, it.start));
    const s = Math.max(cursor, it.start);
    if (it.end > s) middle.push(<strong key={it.id}>{text.slice(s, it.end)}</strong>);
    cursor = Math.max(cursor, it.end);
  }

  return (
    <div
      className={`item item-${item.ruledOut ? 'ruled' : item.answered ? 'answered' : item.suggestion && item.label === 'confirmed' ? 'suggest' : item.label}${isActive ? ' active' : ''}`}
      id={`item-${item.id}`}
      data-item-ids={items.map((x) => x.id).join(' ')}
    >
      <div className="item-top">
        <ItemChip item={item} lang={lang} />
        <span className="where">
          {from && <b className="from">{from}</b>}
          {from && ' · '}
          {t.headingNames[item.heading]}, {origins}
        </span>
        <button
          type="button"
          className="linklike remove"
          onClick={() => onRemove(items)}
          aria-label={`Remove the link to "${clip(items.map((x) => x.quote).join(', '), 40)}"`}
        >
          {t.removeBtn}
        </button>
      </div>
      <blockquote onClick={() => onPick(item.id)} title="Show these words in the original message">
        {before.length > 140 ? '…' + before.slice(-120) : before}
        {middle}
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
      {!item.answered && reasons.length === 0 && item.label === 'unclear' && (
        <p className="muted tiny">Held back by the two different answers noted above.</p>
      )}
      {!item.answered && reasons.length > 0 && (
        <ul className="reasons">
          {reasons.map((r, i) => (
            <li key={i}>
              <span className="check-n">{r.check ? `Check ${r.check}:` : 'Guard:'}</span>{' '}
              {trReason(r.check, r.kind, r.word, r.text, lang)}
            </li>
          ))}
        </ul>
      )}
      {onLink && !item.answered && ((item.suggestion && item.label === 'confirmed') || heldByLanguageOnly) && (
        <button type="button" className="ghost small" onClick={() => onLink(item)}>
          {t.linkItBtn}
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ one decision */

function AddDetail({ onAdd, onClose, lang = 'en' }: { onAdd: (text: string) => void; onClose: () => void; lang?: Lang }) {
  const t = ui(lang);
  const [value, setValue] = useState('');
  const submit = () => {
    const text = value.trim();
    if (!text) return;
    onAdd(text);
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
        <span>Your detail. It will be marked &ldquo;{t.youAddedNotConfirmed}&rdquo; and a question will ask the client to confirm it.</span>
        <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="For example: I will set up the hosting" autoFocus />
      </label>
      <div className="row">
        <button type="submit" className="primary small" disabled={!value.trim()}>
          Add
        </button>
        <button type="button" className="ghost small" onClick={onClose}>
          {t.cancel}
        </button>
      </div>
    </form>
  );
}

function DecisionCard({
  d, analysis, session, update, active, setActive, pairs, onChoose, lang = 'en',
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
  lang?: Lang;
}) {
  const t = ui(lang);
  const info = trDecision(d.id, analysis.kind, lang);
  const enName = decisionName(d.id, analysis.kind);
  const asks = analysis.questions.filter((q) => q.decision === d.id && q.kind !== 'assumed');
  const short = d.status === 'missing' || (d.status === 'not-checked' && d.items.length === 0);
  const [showWhy, setShowWhy] = useState(false);
  const [adding, setAdding] = useState(false);
  const groups = useMemo(() => groupItems(d.items), [d.items]);

  return (
    <section
      className={`decision decision-${d.status}${short ? ' short' : ''}`}
      id={`decision-${d.id}`}
      aria-label={`${enName}: ${d.status}`}
    >
      <header>
        <span className="num">{d.number}</span>
        <h4>{info.name}</h4>
        {!adding && (
          <button type="button" className="linklike add-link" onClick={() => setAdding(true)}>
            {t.addDetailLink}
          </button>
        )}
        <StatusChip status={d.status} lang={lang} />
      </header>

      {pairs.map((pair) => (
        <TwoAnswers key={pair.ask} pair={pair} analysis={analysis} onPick={setActive} onChoose={(kept, dropped) => onChoose(pair, kept, dropped)} />
      ))}
      {d.conflict && pairs.length === 0 && (
        <p className="conflict">
          <span className="check-n">Check 5:</span> {d.conflict}
        </p>
      )}
      {groups.map((grp) => (
        <ItemRow
          key={grp[0].id}
          items={grp}
          analysis={analysis}
          conflictShownAbove={Boolean(d.conflict)}
          active={active}
          lang={lang}
          onPick={(id) => setActive(id)}
          onRemove={(removedItems) => {
            const ids = new Set(removedItems.map((x) => x.id));
            update((s) => ({
              removed: [...s.removed, ...ids],
              userLinks: s.userLinks.filter((l) => !ids.has(`${l.decision}:${l.start}:${l.end}`)),
            }));
          }}
          onLink={(it) => update((s) => ({ userLinks: [...s.userLinks, { decision: d.id, start: it.start, end: it.end }] }))}
        />
      ))}
      {d.note && <p className="note">{d.note}</p>}
      {d.status !== 'confirmed' && (
        <div className="ask">
          {short && (
            <p className="nothing">
              {d.status === 'missing'
                ? analysis.parts.length > 1
                  ? t.nothingConv
                  : t.nothingMsg
                : t.nothingNotChecked}
            </p>
          )}
          {d.tier === 'price' && (!short || showWhy) && (
            <p className="why">
              <b>{lang === 'hi' ? 'यह क्यों ज़रूरी है:' : lang === 'mr' ? 'हे का महत्त्वाचे आहे:' : 'Why it matters:'}</b> {info.why}
            </p>
          )}
          {asks.map((q) => {
            const qText = session.edits[q.id] ?? trQuestion(q, lang, analysis.kind).text;
            return (
              <p className="q" key={q.id}>
                <b>{t.askLabel}</b> {qText}
              </p>
            );
          })}
          {short && d.tier === 'price' && (
            <button type="button" className="linklike why-toggle" onClick={() => setShowWhy(!showWhy)} aria-expanded={showWhy}>
              {showWhy ? t.hideWhy : t.whyItMatters}
            </button>
          )}
        </div>
      )}

      {d.added.map((a) => (
        <div className="item item-added" key={a.id}>
          <div className="item-top">
            <span className="chip chip-added">
              <span aria-hidden="true">+</span> {t.youAddedNotConfirmed}
            </span>
            <button type="button" className="linklike remove" onClick={() => update((s) => ({ added: s.added.filter((x) => x.id !== a.id) }))}>
              {t.removeBtn}
            </button>
          </div>
          <p className="added-text">{a.text}</p>
        </div>
      ))}
      {adding && <AddDetail lang={lang} onClose={() => setAdding(false)} onAdd={(text) => update((s) => ({ added: [...s.added, { id: newId(), decision: d.id, text }] }))} />}
    </section>
  );
}

/* ------------------------------------------------------------------ questions */

function Questions({
  analysis, session, update, isTicked, lang = 'en',
}: {
  analysis: Analysis;
  session: Session;
  update: (patch: Patch) => void;
  isTicked: (q: Question, index: number) => boolean;
  lang?: Lang;
}) {
  const t = ui(lang);
  const [editing, setEditing] = useState<string | null>(null);
  const qs = analysis.questions;
  const count = qs.filter(isTicked).length;
  if (!qs.length) {
    return <p className="muted">{t.noOpenQuestions}</p>;
  }
  return (
    <>
      <p className="muted">{t.questionsIntro(count, qs.length)}</p>
      <ul className="questions">
        {qs.map((q, i) => {
          const translated = trQuestion(q, lang, analysis.kind);
          const text = session.edits[q.id] ?? translated.text;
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
                  {q.blocker && <span className="tag tag-blocker">{t.blocksPrice}</span>}
                  {q.kind === 'assumed' && <span className="tag">{t.yourAssumption}</span>}
                  {q.kind === 'wording' && <span className="tag">{t.vagueWordTag}</span>}
                  <span className="hint">
                    {t.answerWanted} {translated.hint}
                  </span>
                  <button type="button" className="linklike" onClick={() => setEditing(editing === q.id ? null : q.id)}>
                    {editing === q.id ? t.doneBtn : t.editBtn}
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
                      {t.undoEditBtn}
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <label className="toggle">
        <input type="checkbox" checked={session.hints} onChange={(e) => update(() => ({ hints: e.target.checked }))} /> {t.hintsToggle}
      </label>
    </>
  );
}

/* ------------------------------------------------------------------ copy */

type Tab = 'whatsapp' | 'email' | 'brief' | 'checklist';

function CopyPanel({
  tab, setTab, value, whatsappText, isEdited, onEdit, onReset, onCopy, onCopySignOff, copied, lang = 'en',
}: {
  tab: Tab;
  setTab: (t: Tab) => void;
  value: string;
  whatsappText: string;
  isEdited: boolean;
  onEdit: (text: string) => void;
  onReset: () => void;
  onCopy: () => void;
  onCopySignOff: () => void;
  copied: Tab | 'signoff' | 'scope' | 'failed' | null;
  lang?: Lang;
}) {
  const s = ui(lang);
  const tabs: { id: Tab; label: string; short: string }[] = [
    { id: 'whatsapp', label: s.tabWhatsapp, short: s.shortWhatsapp },
    { id: 'email', label: s.tabEmail, short: s.shortEmail },
    { id: 'brief', label: s.tabBrief, short: s.shortBrief },
    { id: 'checklist', label: s.tabChecklist, short: s.shortChecklist },
  ];
  const waHref = `https://wa.me/?text=${encodeURIComponent(tab === 'whatsapp' ? value : whatsappText)}`;
  return (
    <div className="copy-panel">
      <div className="tabs" role="tablist" aria-label="What to copy">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'tab on' : 'tab'} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <textarea
        className="copy-text"
        aria-label={`${tabs.find((t) => t.id === tab)!.label}: edit before copying`}
        value={value}
        rows={14}
        spellCheck={false}
        onChange={(e) => onEdit(e.target.value)}
      />
      <div className="row">
        <button type="button" className="primary" onClick={onCopy}>
          {copied === tab ? s.copiedLabel : s.copyThisText}
        </button>
        <button type="button" className="ghost" onClick={onCopySignOff}>
          {copied === 'signoff' ? s.copiedLabel : s.copySignOff}
        </button>
        <a className="ghost button-link wa-link" href={waHref} target="_blank" rel="noopener noreferrer">
          {s.openInWhatsApp}
        </a>
        {isEdited && (
          <>
            <span className="muted tiny">{s.editedByYou}</span>
            <button type="button" className="ghost small" onClick={onReset}>
              {s.resetGenerated}
            </button>
          </>
        )}
        {copied === 'failed' && <span className="error">Copy was blocked by the browser. Select the text and copy it by hand.</span>}
        <span className="muted tiny grow">{s.editBeforeCopyNote}</span>
      </div>
      <div className="row print-row">
        <button type="button" className="ghost" onClick={() => window.print()}>
          {s.printBtn}
        </button>
        <span className="muted tiny grow">{s.printDesc}</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ the review screen */

/** The general list uses the website's decisions, so the AI's pointers serve both. */
const vocabulary = (kind: ChecklistKind): ChecklistKind => (kind === 'general' ? 'website' : kind);

export function Review({
  lang = 'en', user, session, analysis, update, onBack, onLive, onClient, onReply, onRetryReply, onRemoveReply, onUndoChoice, busy,
}: Props) {
  const s = ui(lang);
  const [active, setActive] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'open' | 'confirmed'>('all');
  const [showRaw, setShowRaw] = useState(false);
  const [tab, setTab] = useState<Tab>('whatsapp');
  const [edited, setEdited] = useState<Partial<Record<Tab, string>>>({});
  const [copied, setCopied] = useState<Tab | 'signoff' | 'scope' | 'failed' | null>(null);
  const [showScope, setShowScope] = useState(false);
  const [scopeDraft, setScopeDraft] = useState('');
  const [scopeReport, setScopeReport] = useState<ScopeCreepReport | null>(null);
  useEffect(() => {
    setEdited({});
    setScopeDraft('');
    setScopeReport(null);
  }, [session.id]);

  const isTicked = (q: Question, index: number) => session.ticked?.[q.id] ?? index < 5;
  const selected = analysis.questions.filter(isTicked);
  const generated: Record<Tab, string> = useMemo(
    () => ({
      whatsapp: messageText(analysis, { style: 'whatsapp', questions: selected, hints: session.hints, edits: session.edits, lang }),
      email: messageText(analysis, { style: 'email', questions: selected, hints: session.hints, edits: session.edits, lang }),
      brief: briefText(analysis),
      checklist: checklistText(analysis),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [analysis, session.ticked, session.hints, session.edits, lang],
  );
  const textOf = (t: Tab) => edited[t] ?? generated[t];
  /** One tap: copy the brief, the checklist, the message, or sign-off. */
  const copyNow = async (t: Tab) => {
    const ok = await copyText(textOf(t));
    setCopied(ok ? t : 'failed');
    window.setTimeout(() => setCopied(null), 2500);
  };
  const copySignOff = async () => {
    const ok = await copyText(signOffText(analysis, lang));
    setCopied(ok ? 'signoff' : 'failed');
    window.setTimeout(() => setCopied(null), 2500);
  };

  const runScopeCheck = () => {
    if (!scopeDraft.trim()) return;
    setScopeReport(checkScopeCreep(analysis, scopeDraft));
  };

  const copyScopeReply = async () => {
    if (!scopeReport?.newRequests.length) return;
    const bullets = scopeReport.newRequests.map((r) => `• "${r.quote}"`).join('\n');
    const msg =
      lang === 'hi'
        ? `नमस्ते! आपके नए संदेश के ये बिंदु मूल स्वीकृत ब्रीफ से बाहर हैं:\n${bullets}\n\nक्या आप इन्हें अलग से जोड़ने के लिए अपडेटेड कीमत और समय चाहते हैं?`
        : lang === 'mr'
          ? `नमस्कार! तुमच्या नवीन संदेशातील या बाबी मूळ निश्चित ब्रीफबाहेरच्या आहेत:\n${bullets}\n\nयासाठी वेगळा खर्च आणि वेळ सांगू का?`
          : `Hi! These items from your message are outside our originally confirmed brief:\n${bullets}\n\nWould you like me to share a separate quote and timeline to add them?`;
    const ok = await copyText(msg);
    setCopied(ok ? 'scope' : 'failed');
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
  const heldFirst = analysis.items.filter((i) => i.part === 0 && i.origin === 'ai' && i.label === 'unclear' && !i.ruledOut).length;
  const askedWithAnother = session.mode === 'ai' && vocabulary(analysis.kind) !== vocabulary(session.aiKind ?? 'website');
  const chat = analysis.parts[0].chat;
  const sampleReply = session.sampleId ? SAMPLES.find((x) => x.id === session.sampleId)?.reply : undefined;
  const pairs = pairsOf(analysis);
  const choose = (pair: Pair, kept: Item, dropped: Item[]) =>
    update((st) => ({
      choices: [...(st.choices ?? []).filter((c) => c.ask !== pair.ask), { ask: pair.ask, kept: kept.id, dropped: dropped.map((x) => ({ id: x.id, quote: x.quote })) }],
    }));

  const pick = (id: string) => {
    setActive(id);
    const el = document.getElementById(`item-${id}`) ?? document.querySelector(`[data-item-ids~="${id}"]`);
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const link = (decision: DecisionSlot, span: Span, heading?: Heading) =>
    update((st) => ({
      userLinks: [...st.userLinks.filter((l) => !(l.decision === decision && l.start === span.start && l.end === span.end)), { decision, ...span, heading }],
      removed: st.removed.filter((id) => id !== `${decision}:${span.start}:${span.end}`),
    }));
  const removeItem = (items: Item[]) => {
    const ids = new Set(items.map((x) => x.id));
    update((st) => ({
      removed: [...st.removed, ...ids],
      userLinks: st.userLinks.filter((l) => !ids.has(`${l.decision}:${l.start}:${l.end}`)),
    }));
  };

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
            lang={lang}
          />
        ))}
      </div>
    );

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

  const verdictTr = trVerdict(analysis.verdict, lang);
  const counterText = trCounter(analysis.counts, lang, analysis.counter);
  const tabs: { id: Tab; label: string; short: string }[] = [
    { id: 'whatsapp', label: s.tabWhatsapp, short: s.shortWhatsapp },
    { id: 'email', label: s.tabEmail, short: s.shortEmail },
    { id: 'brief', label: s.tabBrief, short: s.shortBrief },
    { id: 'checklist', label: s.tabChecklist, short: s.shortChecklist },
  ];
  const preparedBy = user ? `Prepared by ${user.name}${user.studio ? ` — ${user.studio}` : ''}` : '';
  const todayStr = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <main className="review" ref={sheet}>
      <header className="print-only print-head">
        <p className="print-title">Project brief (draft)</p>
        {preparedBy && (
          <p className="print-brand">
            <b>{preparedBy}</b> · {todayStr} · {verdictTr.headline}
          </p>
        )}
        <p>
          Checked with BriefReady on {todayStr}. Every line marked &ldquo;Client said&rdquo; is a quote from the client&rsquo;s own words. Items
          marked &ldquo;To be confirmed&rdquo; are not yet included in the price or timeline.
        </p>
      </header>
      <section className={`verdict verdict-${analysis.verdict.level}`} aria-live="polite">
        <div className="verdict-main">
          <h1 className="verdict-head">{verdictTr.headline}</h1>
          <p className="verdict-detail">{verdictTr.detail}</p>
          <Meter decisions={analysis.decisions} kind={analysis.kind} counter={counterText} lang={lang} />
        </div>
        <div className="verdict-side">
          <a className="ghost button-link" href="#reply">
            {replies.length ? s.addAnotherReplyBtn : s.addReplyBtn}
          </a>
          <button
            type="button"
            className="ghost"
            onClick={() => {
              setShowScope(true);
              window.setTimeout(() => document.getElementById('scope-creep')?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }), 20);
            }}
          >
            {s.checkScopeCreepBtn}
          </button>
          <button type="button" className="ghost" onClick={onBack}>
            {s.checkAnotherBtn}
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
          <b>{analysis.devanagari ? 'Devanagari (Hindi / Marathi).' : 'Hinglish.'}</b>{' '}
          {analysis.devanagari ? 'Hindi / Marathi words' : 'Hindi words'} were noticed (
          {analysis.hinglish.slice(0, 3).map((w) => `“${w}”`).join(', ')}), so the Hindi &amp; Marathi word rules ran too:{' '}
          <i>nahi</i>, <i>shayad</i>, <i>baad mein</i>, <i>jaldi</i>, <i>kal</i>, <i>नाही</i>, <i>नको</i>, <i>कदाचित</i>, <i>लवकर</i> and the like. That list is shorter than the English one, so read each Confirmed line once.
        </p>
      )}
      {!analysis.english.ok && (
        <p className="banner banner-warn">
          <b>Language guard.</b> {analysis.english.why} The word rules read English, Hinglish, and Devanagari Hindi/Marathi. They cannot read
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
          {replies.length > 0 && <a href="#changes">{s.navWhatChanged}</a>}
          <a href="#brief">{s.navBrief}</a>
          <a href="#checklist">
            {s.navChecklist} <span className="n">{rows.length}</span>
          </a>
          <a href="#questions">
            {s.navQuestions} <span className="n">{analysis.questions.length}</span>
          </a>
          <a href="#copy">{s.navEditCopy}</a>
          <a href="#reply">{s.navClientReplied}</a>
          <a href="#summary">{s.navCheckSummary}</a>
        </div>
        <div className="bar-copy" role="group" aria-label="Copy in one tap">
          <span className="bar-label" aria-hidden="true">
            {s.copyQuickLabel}
          </span>
          {tabs.map((t) => (
            <button key={t.id} type="button" className="ghost small" onClick={() => copyNow(t.id)} title={`Copy: ${t.label}`}>
              {copied === t.id ? s.copiedLabel : t.short}
            </button>
          ))}
        </div>
      </nav>

      <div className="split">
        <div className="left">
          <Original analysis={analysis} hidden={session.hidden} active={active} onPick={pick} onLink={link} lang={lang} />
        </div>

        <div className="right">
          <Changes session={session} analysis={analysis} busy={busy} onPick={pick} onRetryReply={onRetryReply} onRemoveReply={onRemoveReply} lang={lang} />

          {showScope && (
            <section className="card scope-card" id="scope-creep" aria-label={s.scopeTitle}>
              <header className="card-head">
                <h2>{s.scopeTitle}</h2>
                <button type="button" className="ghost small" onClick={() => setShowScope(false)}>
                  {s.cancel}
                </button>
              </header>
              <p className="muted">{s.scopeSub}</p>
              <textarea
                value={scopeDraft}
                onChange={(e) => setScopeDraft(e.target.value)}
                placeholder={s.scopePlaceholder}
                rows={3}
                spellCheck={false}
              />
              <div className="actions">
                <button type="button" className="primary small" onClick={runScopeCheck} disabled={!scopeDraft.trim()}>
                  {s.scopeRunBtn}
                </button>
                {scopeReport && scopeReport.newRequests.length > 0 && (
                  <button type="button" className="ghost small" onClick={copyScopeReply}>
                    {copied === 'scope' ? s.copiedLabel : s.scopeCopyReply}
                  </button>
                )}
              </div>
              {scopeReport && (
                <div className="scope-results">
                  {scopeReport.items.length === 0 ? (
                    <p className="muted">{s.scopeNoneFound}</p>
                  ) : (
                    <ul className="scope-list">
                      {scopeReport.items.map((item) => (
                        <li key={item.id} className={`scope-item scope-${item.status}`}>
                          <span className={`chip ${item.status === 'new-scope' ? 'chip-missing' : 'chip-confirmed'}`}>
                            {item.status === 'new-scope' ? s.scopeNewBadge : s.scopeInBadge}
                          </span>
                          <q className="scope-quote">{item.quote}</q>
                          {item.previouslyRuledOut && <span className="tag tag-blocker">{s.scopeRuledOutNote}</span>}
                          {item.matchedOriginal && (
                            <span className="muted tiny">
                              ({trDecision(item.decision as DecisionId, analysis.kind, lang).name}: &ldquo;{item.matchedOriginal}&rdquo;)
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>
          )}

          <section className="card" id="brief">
            <header className="card-head">
              <h2>{s.draftBrief}</h2>
              <div className="seg" role="group" aria-label="Which decisions to show">
                {(['all', 'open', 'confirmed'] as const).map((f) => (
                  <button key={f} type="button" className={filter === f ? 'on' : ''} onClick={() => setFilter(f)} aria-pressed={filter === f}>
                    {f === 'all' ? s.filterAll : f === 'open' ? s.filterOpen : s.filterConfirmed}
                  </button>
                ))}
              </div>
            </header>
            <div className="kind-row">
              <span className="muted">{s.checklistLabel}</span>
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
                    {s.kindNames[k]}
                  </button>
                ))}
              </div>
              <span className="muted kind-how">
                {session.kind ? (
                  <>
                    {s.pickedByYou}{' '}
                    <button type="button" className="linklike" onClick={() => update(() => ({ kind: undefined }))}>
                      {s.pickFromWordsBtn}
                    </button>
                  </>
                ) : (
                  s.pickedFromWords
                )}
              </span>
            </div>
            {askedWithAnother && (
              <p className="banner banner-warn kind-note">
                <b>The AI was asked with the {s.kindNames[session.aiKind ?? 'website'].toLowerCase()} checklist.</b> It could only point at that
                list&rsquo;s decisions, so some lines on this one may read Missing.{' '}
                <button type="button" className="linklike" onClick={onLive} disabled={busy}>
                  {busy ? 'Asking the AI…' : `Ask the AI again with the ${s.kindNames[analysis.kind].toLowerCase()} checklist`}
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

            {group(s.priceGroup, price)}
            {group(s.startGroup, start)}

            {(others.length > 0 || analysis.wording.length > 0) && filter === 'all' && (
              <div className="group">
                <h3>{analysis.parts.length > 1 ? s.otherPointsConv : s.otherPointsMsg}</h3>
                {HEADINGS.map((h) => {
                  const list = others.filter((i) => i.heading === h);
                  return list.length ? (
                    <div key={h} className="decision decision-none">
                      <header>
                        <h4>{s.headingNames[h]}</h4>
                      </header>
                      {groupItems(list).map((grp) => (
                        <ItemRow
                          key={grp[0].id}
                          items={grp}
                          analysis={analysis}
                          active={active}
                          lang={lang}
                          onPick={(id) => setActive(id)}
                          onRemove={removeItem}
                        />
                      ))}
                    </div>
                  ) : null;
                })}
                {analysis.wording.length > 0 && (
                  <div className="decision decision-none">
                    <header>
                      <h4>{s.unclearWording}</h4>
                    </header>
                    {analysis.wording.map((item) => (
                      <ItemRow
                        key={item.id}
                        items={[item]}
                        analysis={analysis}
                        active={active}
                        lang={lang}
                        onPick={(id) => setActive(id)}
                        onRemove={removeItem}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
            <p className="footer-line">{s.footerRule}</p>
          </section>

          <section className="card" id="checklist">
            <header className="card-head">
              <h2>{s.deliverablesHeading}</h2>
            </header>
            {rows.length === 0 ? (
              <p className="muted">{s.nothingDeliverYet}</p>
            ) : (
              <>
                {(['deliver', 'limit'] as const).map((groupName) => {
                  const list = rows.filter((r) => r.group === groupName);
                  if (!list.length) return groupName === 'deliver' ? <p key={groupName} className="muted">{s.nothingBuildYet}</p> : null;
                  return (
                    <div key={groupName}>
                      <h3 className="sub">{groupName === 'deliver' ? s.toDeliver : s.mustNotInclude}</h3>
                      <ul className="checklist">
                        {list.map((r) => (
                          <li key={r.id} className={r.group}>
                            <span className="box" aria-hidden="true" />
                            <span className="row-text">{r.tag === 'You added (not confirmed)' ? r.text : <q>{r.text}</q>}</span>
                            <span className={`chip ${r.tag.startsWith('Client said') ? 'chip-confirmed' : r.tag.startsWith('You added') ? 'chip-added' : 'chip-unclear'}`}>
                              {r.tag}
                            </span>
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
              <h2>{s.questionsHeading}</h2>
            </header>
            <Questions analysis={analysis} session={session} update={update} isTicked={isTicked} lang={lang} />
          </section>

          <section className="card" id="copy">
            <header className="card-head">
              <h2>{s.editAndCopyHeading}</h2>
            </header>
            <CopyPanel
              tab={tab}
              setTab={setTab}
              value={textOf(tab)}
              whatsappText={textOf('whatsapp')}
              isEdited={edited[tab] !== undefined}
              onEdit={(text) => setEdited({ ...edited, [tab]: text })}
              onReset={() => {
                const next = { ...edited };
                delete next[tab];
                setEdited(next);
              }}
              onCopy={() => copyNow(tab)}
              onCopySignOff={copySignOff}
              copied={copied}
              lang={lang}
            />
          </section>

          <ReplyBox session={session} busy={busy} onReply={onReply} lang={lang} />

          <section className="card" id="summary">
            <header className="card-head">
              <h2>{s.checkSummaryHeading}</h2>
            </header>
            <p className="summary-line">{analysis.summaryLine}</p>
            <h3 className="sub">{s.blockedClaimsHeading}</h3>
            {analysis.blocked.length === 0 ? (
              <p className="muted">{s.noBlockedClaims}</p>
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
              {showRaw ? s.hideRawPointers : s.showRawPointers} ({raw.length + replies.reduce((n, r) => n + r.pointers.length, 0)})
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
