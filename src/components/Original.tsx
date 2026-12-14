import { useEffect, useMemo, useRef, useState } from 'react';
import type { Analysis, ChecklistKind, DecisionSlot, Heading, Item, Span } from '../core/types';
import { HEADINGS, decisionName, listFor } from '../core/catalog';
import { findPrivateSpans } from '../core/guards';
import { textForAI } from '../core/sent';
import { clip } from '../core/text';
import { trDecision, ui, type Lang } from '../i18n';

interface Seg {
  start: number;
  end: number;
  ids: string[];
  cls: string;
  masked: boolean;
  /** Not the client's own words: a chat header, or the other person's line. */
  outside: boolean;
}

/** Cut the message into runs, so overlapping items can each be highlighted. `cuts` are places a run may never cross. */
export function segments(text: string, marks: Item[], masks: Span[], cuts: Span[] = []): Seg[] {
  const points = new Set<number>([0, text.length]);
  for (const m of [...marks, ...masks, ...cuts]) {
    points.add(Math.max(0, Math.min(text.length, m.start)));
    points.add(Math.max(0, Math.min(text.length, m.end)));
  }
  const sorted = [...points].sort((a, b) => a - b);
  const out: Seg[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const start = sorted[i];
    const end = sorted[i + 1];
    if (end <= start) continue;
    const cover = marks.filter((m) => m.start <= start && end <= m.end);
    // An item the client ruled out takes the colour of the limit it sits in.
    // A line a later message answered is history: it keeps a quiet mark, not a warning.
    const shown = cover.filter((m) => !m.ruledOut && !m.answered);
    const cls =
      shown.length === 0
        ? cover.length ? 'suggest' : ''
        : shown.some((m) => m.label === 'unclear')
          ? 'unclear'
          : shown.every((m) => m.suggestion)
            ? 'suggest'
            : 'confirmed';
    out.push({
      start,
      end,
      ids: cover.map((m) => m.id),
      cls,
      masked: masks.some((m) => m.start <= start && end <= m.end),
      outside: cuts.some((m) => m.start <= start && end <= m.end && (m as { outside?: boolean }).outside === true),
    });
  }
  return out;
}

/** Turn a DOM selection point into a character position in the original message. */
function positionOf(node: Node, offset: number): number | null {
  if (node.nodeType === Node.TEXT_NODE) {
    const el = node.parentElement?.closest('[data-s]');
    return el ? Number(el.getAttribute('data-s')) + offset : null;
  }
  const el = node as Element;
  const child = el.childNodes[offset] as Element | undefined;
  if (child && typeof child.getAttribute === 'function') {
    const target = child.hasAttribute('data-s') ? child : child.querySelector('[data-s]');
    if (target) return Number(target.getAttribute('data-s'));
  }
  const all = el.querySelectorAll('[data-s]');
  const last = all[all.length - 1];
  return last ? Number(last.getAttribute('data-s')) + (last.textContent?.length ?? 0) : null;
}

interface Props {
  analysis: Analysis;
  hidden: Span[];
  active: string | null;
  onPick: (id: string) => void;
  onLink: (decision: DecisionSlot, span: Span, heading?: Heading) => void;
  lang?: Lang;
}

export function Original({ analysis, hidden, active, onPick, onLink, lang = 'en' }: Props) {
  const s = ui(lang);
  const { text } = analysis;
  const ref = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<Span | null>(null);
  const [target, setTarget] = useState<string>('what');
  const [showSent, setShowSent] = useState(false);
  const [note, setNote] = useState('');
  const kind: ChecklistKind = analysis.kind;
  const { parts, outside } = analysis;
  const masks = useMemo<Span[]>(() => [...findPrivateSpans(text), ...hidden], [text, hidden]);
  const segs = useMemo(
    () => segments(text, [...analysis.items, ...analysis.wording], masks, [...parts, ...outside.map((o) => ({ ...o, outside: true }))]),
    [text, analysis.items, analysis.wording, masks, parts, outside],
  );
  const partTitle = (index: number): string => (index === 0 ? 'First message' : parts.length === 2 ? 'The client’s reply' : `Reply ${index}`);

  useEffect(() => {
    if (!active || !ref.current) return;
    const el = ref.current.querySelector(`[data-ids~="${active}"]`);
    if (el && typeof (el as HTMLElement).scrollIntoView === 'function') {
      (el as HTMLElement).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [active]);

  const readSelection = () => {
    const s = window.getSelection();
    if (!s || s.isCollapsed || s.rangeCount === 0 || !ref.current) {
      return;
    }
    const range = s.getRangeAt(0);
    if (!ref.current.contains(range.startContainer) || !ref.current.contains(range.endContainer)) return;
    let start = positionOf(range.startContainer, range.startOffset);
    let end = positionOf(range.endContainer, range.endOffset);
    if (start === null || end === null) return;
    if (start > end) [start, end] = [end, start];
    // A link stays inside one message, and inside the client's own words.
    const home = parts.find((p) => start! >= p.start && start! < p.end);
    if (home) end = Math.min(end, home.end);
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /\s/.test(text[end - 1])) end--;
    if (end <= start) return;
    if (outside.some((o) => o.start < end! && start! < o.end)) {
      setSel(null);
      setNote('Only the client’s own words can be linked. The greyed-out parts are the other person’s lines, or the chat’s dates, times and names.');
      return;
    }
    setNote('');
    setSel({ start, end });
  };

  const link = () => {
    if (!sel) return;
    // "none:dates" = a point that fits no decision, filed under the Dates heading.
    if (target.startsWith('none:')) onLink('none', sel, target.slice(5) as Heading);
    else onLink(target as DecisionSlot, sel);
    setSel(null);
    window.getSelection()?.removeAllRanges();
  };

  return (
    <section className="card original-card" aria-label="Original message">
      <header className="card-head">
        <h2>{parts.length > 1 ? s.theConversation : parts[0].chat ? s.originalChat : s.originalMessage}</h2>
        <span className="unchanged">{s.unchanged}</span>
      </header>
      <div className="original-wrap" ref={ref} onMouseUp={readSelection} onKeyUp={readSelection} onTouchEnd={readSelection}>
        {parts.map((part) => (
          <div className="part" key={part.index} id={`part-${part.index}`}>
            {parts.length > 1 && <h3 className="part-name">{partTitle(part.index)}</h3>}
            <div className="original">
              {segs
                .filter((x) => x.start >= part.start && x.end <= part.end)
                .map((x) =>
                  x.cls ? (
                    <mark
                      key={x.start}
                      data-s={x.start}
                      data-ids={x.ids.join(' ')}
                      className={`${x.cls}${x.masked ? ' masked' : ''}${active && x.ids.includes(active) ? ' active' : ''}`}
                      tabIndex={0}
                      title="Show why these words have this label"
                      onClick={() => {
                        if (window.getSelection()?.isCollapsed !== false) onPick(x.ids[0]);
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter' && e.key !== ' ') return;
                        e.preventDefault();
                        onPick(x.ids[0]);
                      }}
                    >
                      {text.slice(x.start, x.end)}
                    </mark>
                  ) : (
                    <span key={x.start} data-s={x.start} className={x.outside ? 'outside' : x.masked ? 'masked' : undefined}>
                      {text.slice(x.start, x.end)}
                    </span>
                  ),
                )}
            </div>
          </div>
        ))}
      </div>
      {note && <p className="hint-line">{note}</p>}

      {sel ? (
        <div className="linker" role="group" aria-label="Link the selected words">
          <p>
            Selected: <q>{clip(text.slice(sel.start, sel.end), 70)}</q>
          </p>
          <div className="linker-row">
            <label htmlFor="link-to">Link to</label>
            <select id="link-to" value={target} onChange={(e) => setTarget(e.target.value)}>
              <optgroup label="A decision">
                {listFor(kind).map((id) => (
                  <option key={id} value={id}>
                    {lang === 'en' ? decisionName(id, kind) : trDecision(id, kind, lang).name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Another point the client stated">
                {HEADINGS.map((h) => (
                  <option key={h} value={`none:${h}`}>
                    Other: {s.headingNames[h]}
                  </option>
                ))}
              </optgroup>
            </select>
            <button type="button" className="primary small" onClick={link}>
              Link
            </button>
            <button type="button" className="ghost small" onClick={() => setSel(null)}>
              Cancel
            </button>
          </div>
          <p className="muted tiny">The same checks run on words you link. They are shown as &ldquo;Client said&rdquo; only if they pass.</p>
        </div>
      ) : (
        <p className="tip">
          <b>Tip:</b> {s.tipText}
          {parts.some((x) => x.chat) && (
            <>
              {' '}
              A one-word answer such as &ldquo;haan&rdquo; or &ldquo;5&rdquo; is not read, because the question it answers is the other
              person&rsquo;s. Select it and link it yourself.
            </>
          )}
        </p>
      )}

      <ul className="legend" aria-label="What the highlights mean">
        <li>
          <mark className="confirmed">{'✓'} {s.status.confirmed}</mark>
        </li>
        <li>
          <mark className="unclear">? {s.status.unclear}</mark>
        </li>
        {parts.some((x) => x.mode === 'rules') && (
          <li>
            <mark className="suggest">{'–'} Keyword match</mark>
          </li>
        )}
        {masks.length > 0 && (
          <li>
            <span className="masked">hidden from the AI</span>
          </li>
        )}
        {outside.length > 0 && (
          <li>
            <span className="outside">not the client&rsquo;s words</span>
          </li>
        )}
      </ul>

      <button type="button" className="linklike sent-toggle" onClick={() => setShowSent(!showSent)} aria-expanded={showSent}>
        {showSent ? 'Hide' : 'Show'} exactly what {parts.every((x) => x.mode === 'ai') ? 'was' : 'would be'} sent to the AI
      </button>
      {showSent &&
        parts.map((part) => (
          <div key={part.index}>
            {parts.length > 1 && <p className="muted tiny sent-name">{partTitle(part.index)} (its own call):</p>}
            <pre className="sent">{textForAI(text.slice(part.start, part.end), part.index === 0 ? hidden : [], part.chat?.client)}</pre>
          </div>
        ))}
    </section>
  );
}
