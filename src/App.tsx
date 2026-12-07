import { useEffect, useMemo, useState } from 'react';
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
  // The test set lives at #tests. No router: one hash, one extra screen.
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onHash = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const onTests = hash.startsWith('#tests');
  const leaveTests = () => {
    window.location.hash = '';
    setHash('');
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
    if (result.ok) {
      setAi({ state: 'on', model: result.model });
      setSession(newSession(text, hiddenSpans, sanitisePointers(result.pointers), 'ai', { model: result.model, ms: result.ms, ...keep }));
    } else {
      setAi({ state: result.code === 'no-key' ? 'off' : result.code === 'rate' ? 'limit' : 'trouble' });
      if (from?.mode === 'sample') setSession({ ...from, aiNote: result.reason });
      else setSession(newSession(text, hiddenSpans, localPointers(text), 'rules', { aiNote: result.reason, ...keep }));
    }
    setBusy(false);
    window.scrollTo?.({ top: 0 });
  };

  const openSample = (s: Sample) => {
    setDraft(s.text);
    setHidden([]);
    setSession(newSession(s.text, [], s.pointers, 'sample', { sampleId: s.id }));
    window.scrollTo?.({ top: 0 });
  };

  const update = (patch: (s: Session) => Partial<Session>) => setSession((s) => (s ? { ...s, ...patch(s) } : s));

  return (
    <div className="app">
      <header className="top">
        <button
          type="button"
          className="brand"
          onClick={() => {
            setSession(null);
            if (onTests) leaveTests();
          }}
          aria-label="BriefReady: back to the start"
        >
          <Logo />
          <span className="brand-name">BriefReady</span>
        </button>
        <span className="motto">No quote, no claim.</span>
        <nav className="top-nav" aria-label="Site">
          <AiBadge state={ai.state} model={ai.model} />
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
            setSession(null);
            setDraft(text);
            setHidden([]);
            leaveTests();
            window.scrollTo?.({ top: 0 });
          }}
        />
      ) : session && analysis ? (
        <Review
          session={session}
          analysis={analysis}
          update={update}
          busy={busy}
          onBack={() => setSession(null)}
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
            setSession(s);
          }}
          onDelete={(id) =>
            setSaved((prev) => {
              const next = prev.filter((s) => s.id !== id);
              saveSessions(next);
              return next;
            })
          }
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
