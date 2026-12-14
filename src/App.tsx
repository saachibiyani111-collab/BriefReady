import { useEffect, useMemo, useRef, useState } from 'react';
import type { Analysis, ChecklistKind, Pointer, Span } from './core/types';
import { canon } from './core/text';
import { detectKind, infoFor } from './core/catalog';
import { BREAK, analyze, sanitisePointers } from './core/analyze';
import { localPointers } from './core/localPointer';
import { clientWords } from './core/chat';
import { textForAI } from './core/sent';
import type { Sample } from './core/samples';
import { aiStatus, pointWithAI, type AiState, type Asked } from './api';
import { inputOf, loadSessions, newId, newSession, saveSessions, upsert, type Choice, type Reply, type Session } from './store';
import { REPO_URL, TEAM } from './config';
import { Start } from './components/Start';
import { Review } from './components/Review';
import { Tests } from './components/Tests';
import { AiBadge, Logo } from './components/bits';

/** What a brief keeps when its first message is read again: the user's own work, and the client's replies. */
const carried = (s: Session): Partial<Session> => ({
  added: s.added, userLinks: s.userLinks, removed: s.removed, kind: s.kind, replies: s.replies, choices: s.choices, client: s.client, edits: s.edits, ticked: s.ticked,
  sampleId: s.sampleId,
});

export default function App() {
  const [saved, setSaved] = useState<Session[]>(() => loadSessions());
  const [session, setSession] = useState<Session | null>(null);
  const [draft, setDraft] = useState('');
  const [hidden, setHidden] = useState<Span[]>([]);
  // In a pasted chat: whose lines are the client's, when the user has said so on the start page.
  const [draftClient, setDraftClient] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  // One AI call at a time. A second press while one is running does nothing, however fast it comes.
  const working = useRef(false);
  // Is the live AI there? Asked once on load, then kept up to date by what each real call returns.
  const [ai, setAi] = useState<{ state: AiState; model?: string }>({ state: 'unknown' });
  useEffect(() => {
    let alive = true;
    aiStatus().then((state) => {
      if (alive) setAi((prev) => (prev.state === 'unknown' ? { state } : prev));
    });
    return () => {
      alive = false;
    };
  }, []);
  // Three screens, three addresses: the start page has no hash, a brief is at #review and the test set at #tests.
  // No router. The browser's Back and Forward buttons move between them like pages, so Back from a brief
  // returns to the start page instead of leaving the site.
  const [hash, setHash] = useState(() => window.location.hash);
  const shown = useRef<Session | null>(null); // the brief on screen now
  const last = useRef<Session | null>(null); // the brief shown most recently
  const kept = useRef<Session[]>(saved);
  useEffect(() => {
    shown.current = session;
    if (session) last.current = session;
  }, [session]);
  useEffect(() => {
    kept.current = saved;
  }, [saved]);
  const startAddress = () => window.location.pathname + window.location.search;
  useEffect(() => {
    // A page loaded at an address inside a brief: after a refresh, the browser still knows which brief
    // that was, and it is saved in this browser, so it is shown again. With no brief to show, it is the start page.
    const first = window.location.hash;
    if (first !== '' && !first.startsWith('#tests')) {
      const id: unknown = window.history.state?.brief;
      const again = typeof id === 'string' ? kept.current.find((s) => s.id === id) : undefined;
      if (again) setSession(again);
      else {
        window.history.replaceState(null, '', startAddress());
        setHash('');
      }
    }
    const sync = () => {
      const h = window.location.hash;
      setHash(h);
      if (h === '') {
        setSession(null);
        return;
      }
      if (h.startsWith('#tests')) return;
      const id: unknown = window.history.state?.brief;
      if (shown.current) {
        // A jump inside the open brief. Note which brief this history entry belongs to.
        if (!id) window.history.replaceState({ brief: shown.current.id }, '');
        return;
      }
      // Back or Forward landed on a brief: show it again, as it was last saved in this browser.
      const again = kept.current.find((s) => s.id === id) ?? last.current;
      if (again) setSession(again);
    };
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);
  const onTests = hash.startsWith('#tests');

  /** Put a brief on screen. Opened from the start page, it gets its own history entry. */
  const show = (s: Session) => {
    setSession(s);
    window.scrollTo?.({ top: 0 });
    const h = window.location.hash;
    // A check that finishes while the test set is open waits behind it.
    if (h.startsWith('#tests')) return;
    if (h === '') window.history.pushState({ brief: s.id }, '', '#review');
    else window.history.replaceState({ brief: s.id }, '', h);
    setHash(window.location.hash);
  };
  /** The start page, as a new history entry: Back returns to the brief the user just left. */
  const home = () => {
    setSession(null);
    if (window.location.hash !== '') window.history.pushState(null, '', startAddress());
    setHash('');
  };
  /** From the test set back to what the checker was showing: the open brief, or the start page. */
  const leaveTests = () => {
    window.history.pushState(session ? { brief: session.id } : null, '', session ? '#review' : startAddress());
    setHash(session ? '#review' : '');
  };

  // Results are kept in this browser, so a refresh or a busy AI does not lose work.
  useEffect(() => {
    if (!session) return;
    setSaved((prev) => {
      const next = upsert(prev, session);
      saveSessions(next);
      return next;
    });
  }, [session]);

  const analysis = useMemo(() => (session ? analyze(inputOf(session)) : null), [session]);

  /**
   * Steps 2 and 3: one AI call for pointers, then the checks.
   * If the AI is not there: a fresh check falls back to the word rules; a sample keeps its saved pointers.
   */
  const check = async (text: string, hiddenSpans: Span[], keep: Partial<Session> = {}, from?: Session) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    // For a pasted chat only the client's own lines count: they pick the checklist, and they are all the AI is sent.
    const own = clientWords(text, keep.client);
    // The checklist is picked from the words of the message (or by the user), and the AI is given that checklist's decisions.
    const kind: ChecklistKind = keep.kind ?? detectKind(canon(own));
    const result = await pointWithAI(textForAI(text, hiddenSpans, keep.client), { kind });
    // Trying the AI again on the same check replaces that check; it does not add a second one to the saved list.
    const same = from && from.mode !== 'sample' ? { id: from.id } : {};
    if (result.ok) {
      setAi({ state: 'on', model: result.model });
      show(newSession(text, hiddenSpans, sanitisePointers(result.pointers), 'ai', { model: result.model, ms: result.ms, aiKind: kind, ...keep, ...same }));
    } else {
      setAi({ state: result.code === 'no-key' ? 'off' : result.code === 'rate' ? 'limit' : 'trouble' });
      if (from?.mode === 'sample') {
        setSession({ ...from, aiNote: result.reason });
        window.scrollTo?.({ top: 0 });
      } else show(newSession(text, hiddenSpans, localPointers(own, kind), 'rules', { aiNote: result.reason, ...keep, ...same }));
    }
    working.current = false;
    setBusy(false);
  };

  const openSample = (s: Sample) => {
    setDraft(s.text);
    setHidden([]);
    setDraftClient(undefined);
    show(newSession(s.text, [], s.pointers, 'sample', { sampleId: s.id }));
  };

  const update = (patch: (s: Session) => Partial<Session>) => setSession((s) => (s ? { ...s, ...patch(s) } : s));

  /**
   * What is still open, sent along with a reply so the AI knows what a short answer belongs to.
   * Only the decision and its standard question go: never the client's earlier words, and never anything the user typed.
   */
  const askedOf = (a: Analysis): Asked[] =>
    a.decisions.filter((d) => d.status !== 'confirmed').slice(0, 12).map((d) => ({ decision: d.id, question: infoFor(d.id, a.kind).ask }));

  /** One AI call for one reply. If the AI is not there, keyword rules point instead, and confirm nothing. */
  const readReply = async (s: Session, before: Analysis, text: string): Promise<Omit<Reply, 'id' | 'at'>> => {
    const result = await pointWithAI(textForAI(text, [], s.client), { kind: before.kind, asked: askedOf(before) });
    if (result.ok) {
      setAi({ state: 'on', model: result.model });
      return { text, pointers: sanitisePointers(result.pointers), mode: 'ai', model: result.model, ms: result.ms };
    }
    setAi({ state: result.code === 'no-key' ? 'off' : result.code === 'rate' ? 'limit' : 'trouble' });
    return { text, pointers: localPointers(clientWords(text, s.client), before.kind), mode: 'rules', aiNote: result.reason };
  };

  /**
   * The client wrote back. The reply is added to the open brief and checked the same way as the first message.
   * `saved` is the pointer set of a built-in sample reply: it needs no AI call.
   */
  const addReply = async (text: string, saved?: Pointer[]) => {
    if (!session || !analysis || working.current) return;
    const from = session;
    // The same reply is never added twice, even when the button is pressed twice before the page redraws.
    const put = (reply: Omit<Reply, 'id' | 'at'>) =>
      setSession((s) =>
        s && s.id === from.id && !(s.replies ?? []).some((r) => r.text === reply.text)
          ? { ...s, replies: [...(s.replies ?? []), { id: newId(), at: Date.now(), ...reply }] }
          : s,
      );
    if (saved) {
      put({ text, pointers: saved, mode: 'sample' });
      return;
    }
    working.current = true;
    setBusy(true);
    put(await readReply(from, analysis, text));
    working.current = false;
    setBusy(false);
  };

  /** Read one reply again with the live AI (after the AI was busy, or for a sample reply). */
  const retryReply = async (id: string) => {
    if (!session || working.current) return;
    const from = session;
    const index = (from.replies ?? []).findIndex((r) => r.id === id);
    if (index < 0) return;
    working.current = true;
    setBusy(true);
    const fresh = await readReply(from, analyze(inputOf(from, index)), from.replies![index].text);
    // A failed second try keeps what was there, and says why.
    setSession((s) =>
      s && s.id === from.id
        ? { ...s, replies: (s.replies ?? []).map((r) => (r.id === id ? (fresh.mode === 'ai' ? { ...r, ...fresh, aiNote: undefined } : { ...r, aiNote: fresh.aiNote }) : r)) }
        : s,
    );
    working.current = false;
    setBusy(false);
  };

  /** Take back a choice between two answers: the link that was removed comes back. */
  const undoChoices = (s: Session, which: (c: Choice) => boolean): Partial<Session> => {
    const undone = (s.choices ?? []).filter(which);
    const back = new Set(undone.flatMap((c) => c.dropped.map((d) => d.id)));
    return { choices: (s.choices ?? []).filter((c) => !which(c)), removed: s.removed.filter((id) => !back.has(id)) };
  };

  /** Remove the last reply, with every link, removal and choice that was made inside it. */
  const removeLastReply = () =>
    update((s) => {
      const replies = s.replies ?? [];
      if (!replies.length) return {};
      const rest = replies.slice(0, -1);
      const from = s.text.length + rest.reduce((n, r) => n + BREAK.length + r.text.length, 0);
      const inReply = (id: string) => Number(id.split(':')[1]) >= from;
      const undone = undoChoices(s, (c) => inReply(c.kept) || c.dropped.some((d) => inReply(d.id)));
      return { ...undone, replies: rest, userLinks: s.userLinks.filter((l) => l.start < from), removed: (undone.removed ?? s.removed).filter((id) => !inReply(id)) };
    });

  return (
    <div className="app">
      <header className="top">
        <button
          type="button"
          className="brand"
          onClick={home}
          aria-label="BriefReady: back to the start"
        >
          <Logo />
          <span className="brand-name">BriefReady</span>
        </button>
        <span className="motto">No quote, no claim.</span>
        <AiBadge state={ai.state} model={ai.model} />
        <nav className="top-nav" aria-label="Site">
          <a className="top-link" href="#tests">
            Test set and results
          </a>
          <a className="top-link" href={REPO_URL} target="_blank" rel="noreferrer">
            Source code
          </a>
        </nav>
      </header>

      {onTests ? (
        <Tests
          canRun={hash === '#tests-run'}
          onBack={leaveTests}
          onOpen={(text) => {
            setDraft(text);
            setHidden([]);
            setDraftClient(undefined);
            home();
            window.scrollTo?.({ top: 0 });
          }}
        />
      ) : session && analysis ? (
        <Review
          session={session}
          analysis={analysis}
          update={update}
          busy={busy}
          onBack={home}
          onLive={() => check(session.text, session.hidden, carried(session), session)}
          onClient={(name) => check(session.text, session.hidden, { added: session.added, client: name, replies: [], removed: [], userLinks: [], choices: [] }, session)}
          onReply={addReply}
          onRetryReply={retryReply}
          onRemoveReply={removeLastReply}
          onUndoChoice={(ask) => update((s) => undoChoices(s, (c) => c.ask === ask))}
        />
      ) : (
        <Start
          draft={draft}
          setDraft={setDraft}
          hidden={hidden}
          setHidden={setHidden}
          busy={busy}
          client={draftClient}
          setClient={setDraftClient}
          onCheck={() => check(draft, hidden, draftClient ? { client: draftClient } : {})}
          onSample={openSample}
          saved={saved}
          onOpen={(s) => {
            setDraft(s.text);
            setDraftClient(s.client);
            show(s);
          }}
          onDelete={(id) => {
            // A deleted check is gone for the Back and Forward buttons too.
            if (last.current?.id === id) last.current = null;
            setSaved((prev) => {
              const next = prev.filter((s) => s.id !== id);
              saveSessions(next);
              return next;
            });
          }}
        />
      )}

      <footer className="bottom">
        <p>
          <b>BriefReady</b> by {TEAM} for CodeAstra India 2026. The AI only points at words; code checks every pointer; you decide.
        </p>
        <p>The verdict is advice. Nothing is locked, and nothing you paste is stored on a server.</p>
        <p className="bottom-links">
          <a href={REPO_URL} target="_blank" rel="noreferrer">
            Source code
          </a>
          <a href="#tests">Test set and results</a>
          <a href={`${REPO_URL}#how-ai-was-used-to-build-this`} target="_blank" rel="noreferrer">
            How AI was used to build this
          </a>
        </p>
      </footer>
    </div>
  );
}
