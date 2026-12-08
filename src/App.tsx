import { useEffect, useMemo, useRef, useState } from 'react';
import type { Span } from './core/types';
import { analyze, sanitisePointers } from './core/analyze';
import { localPointers } from './core/localPointer';
import { findPrivateSpans, maskText } from './core/guards';
import type { Sample } from './core/samples';
import { aiStatus, pointWithAI, type AiState } from './api';
import { loadSessions, newSession, saveSessions, upsert, type Session } from './store';
import { REPO_URL, TEAM } from './config';
import { Start } from './components/Start';
import { Review } from './components/Review';
import { Tests } from './components/Tests';
import { AiBadge, Logo } from './components/bits';

export default function App() {
  const [saved, setSaved] = useState<Session[]>(() => loadSessions());
  const [session, setSession] = useState<Session | null>(null);
  const [draft, setDraft] = useState('');
  const [hidden, setHidden] = useState<Span[]>([]);
  const [busy, setBusy] = useState(false);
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
    // A page loaded at an address inside a brief has no brief to show. It is the start page, so it gets the start address.
    const first = window.location.hash;
    if (first !== '' && !first.startsWith('#tests')) {
      window.history.replaceState(null, '', startAddress());
      setHash('');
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

  const analysis = useMemo(
    () =>
      session
        ? analyze({
            text: session.text,
            pointers: session.pointers,
            mode: session.mode,
            hidden: session.hidden,
            userLinks: session.userLinks,
            removed: session.removed,
            added: session.added,
            kind: session.kind,
          })
        : null,
    [session],
  );

  /**
   * Steps 2 and 3: one AI call for pointers, then the checks.
   * If the AI is not there: a fresh check falls back to the word rules; a sample keeps its saved pointers.
   */
  const check = async (text: string, hiddenSpans: Span[], keep: Partial<Session> = {}, from?: Session) => {
    setBusy(true);
    const masked = maskText(text, [...findPrivateSpans(text), ...hiddenSpans.map((h) => ({ ...h, kind: 'hidden' as const }))]);
    const result = await pointWithAI(masked);
    // Trying the AI again on the same check replaces that check; it does not add a second one to the saved list.
    const same = from && from.mode !== 'sample' ? { id: from.id } : {};
    if (result.ok) {
      setAi({ state: 'on', model: result.model });
      show(newSession(text, hiddenSpans, sanitisePointers(result.pointers), 'ai', { model: result.model, ms: result.ms, ...keep, ...same }));
    } else {
      setAi({ state: result.code === 'no-key' ? 'off' : result.code === 'rate' ? 'limit' : 'trouble' });
      if (from?.mode === 'sample') {
        setSession({ ...from, aiNote: result.reason });
        window.scrollTo?.({ top: 0 });
      } else show(newSession(text, hiddenSpans, localPointers(text), 'rules', { aiNote: result.reason, ...keep, ...same }));
    }
    setBusy(false);
  };

  const openSample = (s: Sample) => {
    setDraft(s.text);
    setHidden([]);
    show(newSession(s.text, [], s.pointers, 'sample', { sampleId: s.id }));
  };

  const update = (patch: (s: Session) => Partial<Session>) => setSession((s) => (s ? { ...s, ...patch(s) } : s));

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
          onLive={() => check(session.text, session.hidden, { added: session.added, userLinks: session.userLinks, kind: session.kind }, session)}
        />
      ) : (
        <Start
          draft={draft}
          setDraft={setDraft}
          hidden={hidden}
          setHidden={setHidden}
          busy={busy}
          onCheck={() => check(draft, hidden)}
          onSample={openSample}
          saved={saved}
          onOpen={(s) => {
            setDraft(s.text);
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
