import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Store, Tx } from './store/types.ts';
import { passwordHash, tokenHash } from './auth.ts';
import type { Account } from './auth.ts';
import type { VerificationMailer } from './email.ts';

// Player settings: colour theme, linked email and password. All of it lives on the player's row in `accounts`;
// `emails` maps each linked address (lower case) to its username so one address belongs to one account.

export type Theme = 'system' | 'light' | 'dark';
const THEMES: Theme[] = ['system', 'light', 'dark'];
const EMAIL_RE = /^[^\s@<>()",;:]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export interface SettingsView { username: string; email: string; verified: boolean; theme: Theme }
export interface SettingsOutcome { ok: boolean; msg: string; settings?: SettingsView; needsPassword?: boolean }

async function accountFor(tx: Tx, uid: string, lock = false) {
  const owner = await tx.get<{ username: string }>('accountOwners', uid);
  const account = owner && await tx.get<Account>('accounts', owner.username, { lock });
  return account ? { key: owner.username, account } : null;
}
const view = (a: Account): SettingsView => ({
  username: a.username, email: a.email || '', verified: !!(a.email && a.verifiedEmail), theme: THEMES.includes(a.theme as Theme) ? a.theme! : 'system',
});

export async function getSettings(store: Store, uid: string): Promise<SettingsView | null> {
  return store.tx(async tx => { const f = await accountFor(tx, uid); return f ? view(f.account) : null; });
}
/** The theme only, for /api/me: players without an account follow their system. */
export async function themeOf(tx: Tx, uid: string): Promise<Theme> {
  const f = await accountFor(tx, uid);
  return f ? view(f.account).theme : 'system';
}

async function passwordMatches(a: Account, password: unknown) {
  if (typeof password !== 'string' || !password || Buffer.byteLength(password) > 256) return false;
  return timingSafeEqual(await passwordHash(password, a.salt), Buffer.from(a.hash, 'hex'));
}

/** Changes one setting. Email and password changes need the current password. `session` is the caller's token, kept signed in on a password change. */
export async function updateSettings(store: Store, uid: string, name: string, args: Record<string, any>, session?: string | null): Promise<SettingsOutcome> {
  const fail = (msg: string): SettingsOutcome => ({ ok: false, msg });
  const current = await getSettings(store, uid);
  if (!current) return fail('Set up a username and password first.');

  if (name === 'theme') {
    const theme = args.theme as Theme;
    if (!THEMES.includes(theme)) return fail('Pick system, light or dark.');
    return store.tx(async tx => {
      const f = (await accountFor(tx, uid, true))!;
      await tx.put('accounts', f.key, { ...f.account, theme });
      return { ok: true, msg: '', settings: view({ ...f.account, theme }) };
    });
  }

  if (name !== 'email' && name !== 'password') return fail('Unknown setting.');
  // Check the password outside the transaction: the key derivation is slow on purpose.
  const before = await store.tx(async tx => (await accountFor(tx, uid))!.account);
  if (!await passwordMatches(before, args.password)) return { ...fail('That is not your current password.'), needsPassword: true };

  if (name === 'email') {
    const email = (typeof args.email === 'string' ? args.email : '').trim().toLowerCase();
    if (email && (email.length > 254 || !EMAIL_RE.test(email))) return fail('That does not look like an email address.');
    return store.tx(async tx => {
      const f = (await accountFor(tx, uid, true))!, old = (f.account.email || '').toLowerCase();
      if (f.account.hash !== before.hash) return fail('Your password just changed. Try again.');
      if (email === old) return fail(email ? 'That address is already linked.' : 'No email is linked.');
      if (email) {
        const held = await tx.get<{ username: string }>('emails', email, { lock: true });
        if (held && held.username !== f.key) return fail('That address is linked to another account.');
        await tx.put('emails', email, { username: f.key });
      }
      if (old) await tx.del('emails', old);
      const account = { ...f.account, email: email || undefined, verifiedEmail: false, emailVerification: undefined, passwordReset: undefined };
      await tx.put('accounts', f.key, account);
      return { ok: true, msg: email ? 'Email linked.' : 'Email removed.', settings: view(account) };
    });
  }

  const next = args.newPassword;
  if (typeof next !== 'string' || next.length < 10 || Buffer.byteLength(next) > 256) return fail('New password must be at least 10 characters and at most 256 bytes.');
  if (next === args.password) return fail('Pick a password you have not just used.');
  const salt = randomBytes(16).toString('hex'), hash = (await passwordHash(next, salt)).toString('hex');
  return store.tx(async tx => {
    const f = (await accountFor(tx, uid, true))!;
    if (f.account.hash !== before.hash) return fail('Your password just changed. Try again.');
    await tx.put('accounts', f.key, { ...f.account, salt, hash, passwordReset: undefined });
    // Sign out every other session; this one stays.
    const keep = session ? tokenHash(session) : '';
    for (const r of await tx.list('auth', { where: { uid } })) if (r.id !== keep) await tx.del('auth', r.id);
    return { ok: true, msg: 'Password changed. Other devices have been signed out.', settings: view(f.account) };
  });
}

/** Reserve before delivery so concurrent requests and address changes cannot bypass the cooldown. */
export async function sendVerification(store: Store, uid: string, mailer?: VerificationMailer | null): Promise<SettingsOutcome> {
  if (!mailer) return { ok: false, msg: 'Email verification is not available yet.' };
  const token = randomBytes(32).toString('hex'), hash = tokenHash(token), now = Date.now();
  const reserved = await store.tx(async tx => {
    const f = await accountFor(tx, uid, true);
    if (!f?.account.email) return { error: 'Link an email address first.' };
    if (f.account.verifiedEmail) return { error: 'Your email is already verified.' };
    if (f.account.emailVerificationSentAt && now - f.account.emailVerificationSentAt < 60_000)
      return { error: 'Wait a minute before requesting another verification email.' };
    await tx.put('accounts', f.key, { ...f.account, emailVerificationSentAt: now,
      emailVerification: { hash, email: f.account.email, expires: now + 24 * 3600_000 } });
    return { email: f.account.email };
  });
  if ('error' in reserved) return { ok: false, msg: reserved.error! };
  try {
    await mailer.send(reserved.email, uid, token);
    return { ok: true, msg: 'Verification email sent. Check your inbox and spam folder.' };
  } catch {
    // Do not log provider errors: they can include addresses, credentials or links.
    await store.tx(async tx => {
      const f = await accountFor(tx, uid, true);
      if (f?.account.emailVerification?.hash === hash)
        await tx.put('accounts', f.key, { ...f.account, emailVerification: undefined });
    });
    return { ok: false, msg: 'Could not send the verification email. Wait a minute and try again.' };
  }
}

export async function verifyEmail(store: Store, uid: unknown, token: unknown): Promise<SettingsOutcome> {
  const invalid = { ok: false, msg: 'This verification link is invalid or expired. Request a new email in Settings.' };
  if (typeof uid !== 'string' || uid.length > 100 || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return invalid;
  return store.tx(async tx => {
    const f = await accountFor(tx, uid, true), pending = f?.account.emailVerification;
    if (!f || !pending || pending.expires <= Date.now() || pending.email !== f.account.email ||
        pending.hash !== tokenHash(token)) return invalid;
    await tx.put('accounts', f.key, { ...f.account, verifiedEmail: true, emailVerification: undefined });
    return { ok: true, msg: 'Your email is verified. You can return to BlackFedora.' };
  });
}
