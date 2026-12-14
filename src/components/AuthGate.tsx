import { useState } from 'react';
import { loadAccounts, loginAsDemo, signInLocal, signUpLocal, type LocalUser } from '../auth';
import { ui, type Lang } from '../i18n';
import { Lock } from './bits';

interface Props {
  lang: Lang;
  onAuth: (user: LocalUser) => void;
}

export function AuthGate({ lang, onAuth }: Props) {
  const s = ui(lang);
  const accounts = loadAccounts();
  const [tab, setTab] = useState<'create' | 'saved'>(accounts.length > 0 ? 'saved' : 'create');
  const [name, setName] = useState('');
  const [studio, setStudio] = useState('');
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [selectedId, setSelectedId] = useState(accounts[0]?.id ?? '');
  const [loginPin, setLoginPin] = useState('');
  const [error, setError] = useState('');

  const handleDemo = () => {
    onAuth(loginAsDemo());
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(s.nameLabel);
      return;
    }
    setError('');
    onAuth(signUpLocal({ name, studio, email, pin }));
  };

  const handleSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    const res = signInLocal(selectedId, loginPin);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError('');
    onAuth(res.user);
  };

  const selectedAccount = accounts.find((a) => a.id === selectedId);

  return (
    <main className="auth-page" aria-label={s.authHeading}>
      <section className="card auth-card">
        <div className="auth-hero">
          <h1>{s.authHeading}</h1>
          <p className="muted">{s.authSub}</p>
        </div>

        <div className="demo-entry-box">
          <button type="button" className="demo-entry-btn" onClick={handleDemo}>
            {s.demoBtn}
          </button>
          <p className="muted tiny">{s.demoHint}</p>
        </div>

        <div className="auth-divider">
          <span>{s.orCreateProfile}</span>
        </div>

        {accounts.length > 0 && (
          <div className="seg auth-tabs" role="tablist" aria-label={s.orCreateProfile}>
            <button type="button" role="tab" aria-selected={tab === 'saved'} className={tab === 'saved' ? 'on' : ''} onClick={() => { setTab('saved'); setError(''); }}>
              {s.savedProfilesTab} ({accounts.length})
            </button>
            <button type="button" role="tab" aria-selected={tab === 'create'} className={tab === 'create' ? 'on' : ''} onClick={() => { setTab('create'); setError(''); }}>
              {s.createProfileTab}
            </button>
          </div>
        )}

        {tab === 'saved' && accounts.length > 0 ? (
          <form className="auth-form" onSubmit={handleSignIn}>
            <label className="auth-field">
              <span>{s.savedProfilesTab}</span>
              <select value={selectedId} onChange={(e) => { setSelectedId(e.target.value); setError(''); }}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}{a.studio ? ` — ${a.studio}` : ''}
                  </option>
                ))}
              </select>
            </label>
            {selectedAccount?.pinHash && (
              <label className="auth-field">
                <span>{s.pinLabel}</span>
                <input type="password" value={loginPin} onChange={(e) => setLoginPin(e.target.value)} autoComplete="current-password" />
              </label>
            )}
            {error && <p className="error">{error}</p>}
            <button type="submit" className="primary">
              {s.signInBtn}
            </button>
          </form>
        ) : (
          <form className="auth-form" onSubmit={handleCreate}>
            <label className="auth-field">
              <span>{s.nameLabel}</span>
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Aarav Mehta" />
            </label>
            <label className="auth-field">
              <span>{s.studioLabel}</span>
              <input type="text" value={studio} onChange={(e) => setStudio(e.target.value)} placeholder="e.g. PixelCraft Studio" />
            </label>
            <label className="auth-field">
              <span>{s.emailLabel}</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="e.g. aarav@pixelcraft.in" />
            </label>
            <label className="auth-field">
              <span>{s.pinLabel}</span>
              <input type="password" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="Optional 4-digit PIN or password" />
            </label>
            {error && <p className="error">{error}</p>}
            <button type="submit" className="primary">
              {s.createEnterBtn}
            </button>
          </form>
        )}

        <p className="privacy auth-lock">
          <Lock />
          <span>{s.localPrivacyLock}</span>
        </p>
      </section>
    </main>
  );
}
