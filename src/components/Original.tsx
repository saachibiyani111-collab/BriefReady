import { useEffect, useMemo, useRef, useState } from 'react';
import type { Analysis, ChecklistKind, DecisionSlot, Heading, Item, Span } from '../core/types';
import { HEADINGS, HEADING_NAMES, decisionName, listFor } from '../core/catalog';
import { findPrivateSpans } from '../core/guards';
import { clip } from '../core/text';

interface Seg {
  start: number;
  end: number;
  ids: string[];
  cls: string;
  masked: boolean;
}

/** Cut the message into runs, so overlapping items can each be highlighted. */
export function segments(text: string, marks: Item[], masks: Span[]): Seg[] {
  const points = new Set<number>([0, text.length]);
  for (const m of [...marks, ...masks]) {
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
    const shown = cover.filter((m) => !m.ruledOut);
    const cls =
      shown.length === 0
        ? cover.length ? 'suggest' : ''
        : shown.some((m) => m.label === 'unclear')
          ? 'unclear'
          : shown.every((m) => m.suggestion)
            ? 'suggest'
            : 'confirmed';
    out.push({ start, end, ids: cover.map((m) => m.id), cls, masked: masks.some((m) => m.start <= start && end <= m.end) });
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
}

export function Original({ analysis, hidden, active, onPick, onLink }: Props) {
  const { text } = analysis;
  const ref = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<Span | null>(null);
  const [target, setTarget] = useState<string>('what');
  const [showSent, setShowSent] = useState(false);
  const kind: ChecklistKind = analysis.kind;
  const masks = useMemo<Span[]>(() => [...findPrivateSpans(text), ...hidden], [text, hidden]);
  const segs = useMemo(() => segments(text, [...analysis.items, ...analysis.wording], masks), [text, analysis.items, analysis.wording, masks]);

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
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /\s/.test(text[end - 1])) end--;
    if (end > start) setSel({ start, end });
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
        <h2>Original message</h2>
        <span className="unchanged">unchanged</span>
      </header>
      <div className="original" ref={ref} onMouseUp={readSelection} onKeyUp={readSelection} onTouchEnd={readSelection}>
        {segs.map((s) =>
          s.cls ? (
            <mark
              key={s.start}
              data-s={s.start}
              data-ids={s.ids.join(' ')}
              className={`${s.cls}${s.masked ? ' masked' : ''}${active && s.ids.includes(active) ? ' active' : ''}`}
              tabIndex={0}
              title="Show why these words have this label"
              onClick={() => {
                if (window.getSelection()?.isCollapsed !== false) onPick(s.ids[0]);
              }}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                onPick(s.ids[0]);
              }}
            >
              {text.slice(s.start, s.end)}
            </mark>
          ) : (
            <span key={s.start} data-s={s.start} className={s.masked ? 'masked' : undefined}>
              {text.slice(s.start, s.end)}
            </span>
          ),
        )}
      </div>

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
                    {decisionName(id, kind)}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Another point the client stated">
                {HEADINGS.map((h) => (
                  <option key={h} value={`none:${h}`}>
                    Other: {HEADING_NAMES[h]}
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
          <b>Tip:</b> select any words above to link them to a decision yourself. Click a highlight to see why it has its label.
        </p>
      )}

      <ul className="legend" aria-label="What the highlights mean">
        <li>
          <mark className="confirmed">{'✓'} Confirmed</mark>
        </li>
        <li>
          <mark className="unclear">? Unclear</mark>
        </li>
        {analysis.mode === 'rules' && (
          <li>
            <mark className="suggest">{'–'} Keyword match</mark>
          </li>
        )}
        {masks.length > 0 && (
          <li>
            <span className="masked">hidden from the AI</span>
          </li>
        )}
      </ul>

      <button type="button" className="linklike sent-toggle" onClick={() => setShowSent(!showSent)} aria-expanded={showSent}>
        {showSent ? 'Hide' : 'Show'} exactly what {analysis.mode === 'ai' ? 'was' : 'would be'} sent to the AI
      </button>
      {showSent && <pre className="sent">{analysis.masked}</pre>}
    </section>
  );
}
