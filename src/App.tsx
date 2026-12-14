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
import { loadUser, signOutUser, updateStudioName, type LocalUser } from './auth';
import { LANG_LABELS, loadLang, loadTheme, saveLang, saveTheme, ui, type Lang, type Theme } from './i18n';
import { inputOf, loadSessions, newId, newSession, saveSessions, upsert, type Choice, type Reply, type Session } from './store';
import { REPO_URL, TEAM } from './config';
import { AuthGate } from './components/AuthGate';
import { Start } from './components/Start';
import { Review } from './components/Review';
import { Tests } from './components/Tests';
import { AiBadge, Logo } from './components/bits';

/** What a brief keeps when its first message is read again: the user's own work, and the client's replies. */
const carried = (s: Session): Partial<Session> => ({
  added: s.added, userLinks: s.userLinks, removed: s.removed, kind: s.kind, replies: s.replies, choices: s.choices, client: s.client, edits: s.edits, ticked: s.ticked,
  sampleId: s.sampleId, title: s.title, status: s.status,
});

const LANGS: Lang[] = ['en', 'hi', 'mr'];

export default function App() {
  const [user, setUser] = useState<LocalUser | null>(() => loadUser());
  const [lang, setLang] = useState<Lang>(() => loadLang());
  const [theme, setTheme] = useState<Theme>(() => loadTheme());
  const [menuOpen, setMenuOpen] = useState(false);
  const [editingStudio, setEditingStudio] = useState(false);
  const [studioDraft, setStudioDraft] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    saveLang(lang);
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    saveTheme(theme);
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setEditingStudio(false);
      }
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [menuOpen]);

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

  const [hash, setHash] = useState(() => window.location.hash);
  const shown = useRef<Session | null>(null);
  const last = useRef<Session | null>(null);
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
        if (!id) window.history.replaceState({ brief: shown.current.id }, '');
        return;
      }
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

  useEffect(() => {
    if (!session) return;
    setSaved((prev) => {
      const next = upsert(prev, session);
      saveSessions(next);
      return next;
    });
  }, [session]);

  const analysis = useMemo(() => (session ? analyze(inputOf(session)) : null), [session]);

  const check = async (text: string, hiddenSpans: Span[], keep: Partial<Session> = {}, from?: Session) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    const own = clientWords(text, keep.client);
    const kind: ChecklistKind = keep.kind ?? detectKind(canon(own));
    const result = await pointWithAI(textForAI(text, hiddenSpans, keep.client), { kind });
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

  const askedOf = (a: Analysis): Asked[] =>
    a.decisions.filter((d) => d.status !== 'confirmed').slice(0, 12).map((d) => ({ decision: d.id, question: infoFor(d.id, a.kind).ask }));

  const readReply = async (s: Session, before: Analysis, text: string): Promise<Omit<Reply, 'id' | 'at'>> => {
    const result = await pointWithAI(textForAI(text, [], s.client), { kind: before.kind, asked: askedOf(before) });
    if (result.ok) {
      setAi({ state: 'on', model: result.model });
      return { text, pointers: sanitisePointers(result.pointers), mode: 'ai', model: result.model, ms: result.ms };
    }
    setAi({ state: result.code === 'no-key' ? 'off' : result.code === 'rate' ? 'limit' : 'trouble' });
    return { text, pointers: localPointers(clientWords(text, s.client), before.kind), mode: 'rules', aiNote: result.reason };
  };

  const addReply = async (text: string, savedPtrs?: Pointer[]) => {
    if (!session || !analysis || working.current) return;
    const from = session;
    const put = (reply: Omit<Reply, 'id' | 'at'>) =>
      setSession((s) =>
        s && s.id === from.id && !(s.replies ?? []).some((r) => r.text === reply.text)
          ? { ...s, replies: [...(s.replies ?? []), { id: newId(), at: Date.now(), ...reply }] }
          : s,
      );
    if (savedPtrs) {
      put({ text, pointers: savedPtrs, mode: 'sample' });
      return;
    }
    working.current = true;
    setBusy(true);
    put(await readReply(from, analysis, text));
    working.current = false;
    setBusy(false);
  };

  const retryReply = async (id: string) => {
    if (!session || working.current) return;
    const from = session;
    const index = (from.replies ?? []).findIndex((r) => r.id === id);
    if (index < 0) return;
    working.current = true;
    setBusy(true);
    const fresh = await readReply(from, analyze(inputOf(from, index)), from.replies![index].text);
    setSession((s) =>
      s && s.id === from.id
        ? { ...s, replies: (s.replies ?? []).map((r) => (r.id === id ? (fresh.mode === 'ai' ? { ...r, ...fresh, aiNote: undefined } : { ...r, aiNote: fresh.aiNote }) : r)) }
        : s,
    );
    working.current = false;
    setBusy(false);
  };

  const undoChoices = (s: Session, which: (c: Choice) => boolean): Partial<Session> => {
    const undone = (s.choices ?? []).filter(which);
    const back = new Set(undone.flatMap((c) => c.dropped.map((d) => d.id)));
    return { choices: (s.choices ?? []).filter((c) => !which(c)), removed: s.removed.filter((id) => !back.has(id)) };
  };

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

  const t = ui(lang);
  const handleSignOut = () => {
    signOutUser();
    setUser(null);
    setMenuOpen(false);
    setEditingStudio(false);
    setSession(null);
  };

  const handleSaveStudio = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = updateStudioName(studioDraft);
    if (updated) setUser(updated);
    setEditingStudio(false);
    setMenuOpen(false);
  };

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
        <span className="motto">{t.motto}</span>
        <AiBadge state={ai.state} model={ai.model} />
        <nav className="top-nav" aria-label="Site">
          <a className="top-link" href="#tests">
            {t.testSetLink}
          </a>
          <a className="top-link" href={REPO_URL} target="_blank" rel="noreferrer">
            {t.sourceCodeLink}
          </a>
          <div className="lang-switch" role="group" aria-label="Interface language">
            {LANGS.map((l) => (
              <button
                key={l}
                type="button"
                className={lang === l ? 'on' : ''}
                aria-pressed={lang === l}
                onClick={() => setLang(l)}
              >
                {LANG_LABELS[l]}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="theme-toggle"
            onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
            aria-label={theme === 'light' ? t.darkMode : t.lightMode}
            title={theme === 'light' ? t.darkMode : t.lightMode}
          >
            <span aria-hidden="true">{theme === 'light' ? '☾' : '☀'}</span>
            <span className="theme-label">{theme === 'light' ? t.darkMode : t.lightMode}</span>
          </button>
          {user && (
            <div className="profile-wrap" ref={menuRef}>
              <button
                type="button"
                className="profile-chip"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                onClick={() => {
                  setMenuOpen(!menuOpen);
                  setEditingStudio(false);
                }}
              >
                <span className="profile-name">{user.name}</span>
                <span aria-hidden="true">▾</span>
              </button>
              {menuOpen && (
                <div className="profile-menu" role="menu">
                  <div className="profile-head">
                    <strong>{user.name}</strong>
                    {user.studio && <span className="muted tiny">{user.studio}</span>}
                    {user.isDemo && <span className="tag">{t.demoBadge}</span>}
                  </div>
                  {editingStudio ? (
                    <form className="studio-form" onSubmit={handleSaveStudio}>
                      <input
                        type="text"
                        value={studioDraft}
                        onChange={(e) => setStudioDraft(e.target.value)}
                        placeholder={t.studioPlaceholder}
                        aria-label={t.studioLabel}
                        autoFocus
                      />
                      <div className="row">
                        <button type="submit" className="primary small">
                          {t.save}
                        </button>
                        <button type="button" className="ghost small" onClick={() => setEditingStudio(false)}>
                          {t.cancel}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        className="profile-item"
                        onClick={() => {
                          setStudioDraft(user.studio ?? '');
                          setEditingStudio(true);
                        }}
                      >
                        {t.editStudio}
                      </button>
                      <button type="button" role="menuitem" className="profile-item" onClick={handleSignOut}>
                        {t.switchAccount}
                      </button>
                      <button type="button" role="menuitem" className="profile-item danger" onClick={handleSignOut}>
                        {t.signOut}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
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
      ) : !user ? (
        <AuthGate lang={lang} onAuth={(u) => setUser(u)} />
      ) : session && analysis ? (
        <Review
          lang={lang}
          user={user}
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
          lang={lang}
          user={user}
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
          onUpdateSaved={(id, patch) => {
            setSaved((prev) => {
              const next = prev.map((item) => (item.id === id ? { ...item, ...patch } : item));
              saveSessions(next);
              return next;
            });
            if (last.current?.id === id) last.current = { ...last.current, ...patch };
          }}
          onDelete={(id) => {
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
            {t.sourceCodeLink}
          </a>
          <a href="#tests">{t.testSetLink}</a>
          <a href={`${REPO_URL}#how-ai-was-used-to-build-this`} target="_blank" rel="noreferrer">
            How AI was used to build this
          </a>
        </p>
      </footer>
    </div>
  );
}
