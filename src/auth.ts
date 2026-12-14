/**
 * 100% local-first profile and demo store.
 * Everything lives exclusively in this browser's localStorage — zero servers, zero external auth, zero tracking.
 */

export interface LocalUser {
  id: string;
  name: string;
  studio?: string;
  email?: string;
  /** Local-only PIN/password hash. Never transmitted anywhere. */
  pinHash?: string;
  isDemo?: boolean;
  createdAt: number;
}

const USER_KEY = 'briefready.user.v1';
const ACCOUNTS_KEY = 'briefready.accounts.v1';
const SIGNED_OUT_KEY = 'briefready.auth.signedout.v1';

export const DEMO_USER: LocalUser = {
  id: 'priya-demo',
  name: 'Priya',
  studio: 'Priya Studio',
  isDemo: true,
  createdAt: 0,
};

/** Local-only deterministic hash for optional PIN/password verification. */
export function hashPin(pin: string): string {
  const raw = `briefready.local.v1:${pin}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function loadAccounts(): LocalUser[] {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_KEY);
    const list = raw ? (JSON.parse(raw) as LocalUser[]) : [];
    return Array.isArray(list) ? list.filter((u) => u && typeof u.id === 'string' && typeof u.name === 'string' && u.name.trim() !== '') : [];
  } catch {
    return [];
  }
}

function saveAccounts(list: LocalUser[]): void {
  try {
    window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list.slice(0, 20)));
  } catch {
    /* ignore storage limits */
  }
}

export function saveUser(user: LocalUser): void {
  try {
    window.localStorage.removeItem(SIGNED_OUT_KEY);
    window.localStorage.setItem(USER_KEY, JSON.stringify(user));
    if (!user.isDemo) {
      const existing = loadAccounts().filter((a) => a.id !== user.id);
      saveAccounts([user, ...existing]);
    }
  } catch {
    /* ignore storage limits */
  }
}

export function loadUser(): LocalUser | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const demoParam = params.get('demo');
    if (demoParam === 'priya' || demoParam === '1' || demoParam === 'true') {
      const demo = { ...DEMO_USER };
      saveUser(demo);
      return demo;
    }
  } catch {
    /* ignore URL parsing issues */
  }
  try {
    const raw = window.localStorage.getItem(USER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalUser;
      if (parsed && typeof parsed.name === 'string' && parsed.name.trim() !== '') return parsed;
    }
  } catch {
    /* ignore corrupt storage */
  }
  // In automated tests (Vitest), default to the demo session unless explicitly signed out.
  try {
    const isTest = import.meta.env?.MODE === 'test';
    if (isTest && window.localStorage.getItem(SIGNED_OUT_KEY) !== '1') {
      return { ...DEMO_USER };
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function loginAsDemo(): LocalUser {
  const demo = { ...DEMO_USER };
  saveUser(demo);
  return demo;
}

export function signUpLocal(input: { name: string; studio?: string; email?: string; pin?: string }): LocalUser {
  const name = input.name.trim();
  const studio = input.studio?.trim() || undefined;
  const email = input.email?.trim() || undefined;
  const pin = input.pin?.trim();
  const user: LocalUser = {
    id: Math.random().toString(36).slice(2, 9) + Date.now().toString(36),
    name,
    ...(studio ? { studio } : {}),
    ...(email ? { email } : {}),
    ...(pin ? { pinHash: hashPin(pin) } : {}),
    createdAt: Date.now(),
  };
  saveUser(user);
  return user;
}

export function signInLocal(accountId: string, pin = ''): { ok: true; user: LocalUser } | { ok: false; error: string } {
  const acc = loadAccounts().find((a) => a.id === accountId);
  if (!acc) return { ok: false, error: 'Profile not found in this browser.' };
  if (acc.pinHash && hashPin(pin.trim()) !== acc.pinHash) {
    return { ok: false, error: 'Incorrect PIN / password.' };
  }
  saveUser(acc);
  return { ok: true, user: acc };
}

export function updateStudioName(studio: string, name?: string): LocalUser | null {
  const current = loadUser();
  if (!current) return null;
  const next: LocalUser = {
    ...current,
    ...(name && name.trim() ? { name: name.trim() } : {}),
    studio: studio.trim() || undefined,
  };
  saveUser(next);
  return next;
}

export function signOutUser(): void {
  try {
    window.localStorage.removeItem(USER_KEY);
    window.localStorage.setItem(SIGNED_OUT_KEY, '1');
  } catch {
    /* ignore */
  }
}
