import { randomBytes } from 'node:crypto';
import type { Account } from './auth.ts';
import { passwordHash, tokenHash, usernameKey } from './auth.ts';
import type { VerificationMailer } from './email.ts';
import type { Store } from './store/types.ts';

// Always return the same response, including unknown accounts and delivery failures.
const requested = {
  ok: true,
  msg: 'If an account with a linked email matches, a recovery email will arrive shortly. Check your inbox and spam folder.',
};

export async function requestRecovery(
  store: Store,
  identifier: unknown,
  mailer?: VerificationMailer | null,
) {
  if (typeof identifier !== 'string' || identifier.length > 254 || !mailer?.sendRecovery)
    return requested;
  const value = usernameKey(identifier);
  const token = randomBytes(32).toString('hex');
  const hash = tokenHash(token);
  const now = Date.now();
  const reserved = await store.tx(async (transaction) => {
    const mapping = value.includes('@')
      ? await transaction.get<{
          username: string;
        }>('emails', value)
      : null;
    const key = value.includes('@') ? mapping?.username : value;
    if (!key) return null;
    const account = await transaction.get<Account>('accounts', key, { lock: true });
    if (
      !account?.email ||
      (value.includes('@') && account.email !== value) ||
      (account.passwordResetSentAt && now - account.passwordResetSentAt < 60000)
    )
      return null;
    await transaction.put('accounts', key, {
      ...account,
      passwordResetSentAt: now,
      passwordReset: { hash, email: account.email, expires: now + 30 * 60000 },
    });
    return { key, email: account.email, uid: account.uid, username: account.username };
  });
  if (!reserved) return requested;
  try {
    await mailer.sendRecovery(reserved.email, reserved.uid, token, reserved.username);
  } catch {
    // Provider errors may contain secrets or personal data.
    await store.tx(async (transaction) => {
      const account = await transaction.get<Account>('accounts', reserved.key, { lock: true });
      if (account?.passwordReset?.hash === hash)
        await transaction.put('accounts', reserved.key, { ...account, passwordReset: undefined });
    });
  }
  return requested;
}

export async function resetPassword(store: Store, uid: unknown, token: unknown, password: unknown) {
  const invalid = {
    ok: false,
    msg: 'This recovery link is invalid or expired. Request a new recovery email.',
  };
  if (
    typeof uid !== 'string' ||
    uid.length > 100 ||
    typeof token !== 'string' ||
    !/^[a-f0-9]{64}$/.test(token)
  )
    return invalid;
  if (typeof password !== 'string' || password.length < 10 || Buffer.byteLength(password) > 256)
    return { ok: false, msg: 'Password must be at least 10 characters and at most 256 bytes.' };
  // Reject invalid tokens before the expensive password derivation, then check again under the write lock.
  const key = await store.tx(
    async (transaction) =>
      (
        await transaction.get<{
          username: string;
        }>('accountOwners', uid)
      )?.username,
  );
  if (!key) return invalid;
  const before = await store.tx((transaction) => transaction.get<Account>('accounts', key));
  const valid = (account?: Account) =>
    !!account &&
    account.uid === uid &&
    !!account.email &&
    account.passwordReset?.email === account.email &&
    account.passwordReset.expires > Date.now() &&
    account.passwordReset.hash === tokenHash(token);
  if (!valid(before)) return invalid;
  const salt = randomBytes(16).toString('hex');
  const hash = (await passwordHash(password, salt)).toString('hex');
  return store.tx(async (transaction) => {
    const account = await transaction.get<Account>('accounts', key, { lock: true });
    if (!valid(account)) return invalid;
    // Possession of the mailbox proves the linked address. Recovery never creates a session or changes bans.
    await transaction.put('accounts', key, {
      ...account!,
      salt,
      hash,
      verifiedEmail: true,
      passwordReset: undefined,
      emailVerification: undefined,
    });
    for (const session of await transaction.list('auth', { where: { uid } }))
      await transaction.del('auth', session.id);
    return {
      ok: true,
      msg: 'Password changed. Sign in with your username: ' + account!.username,
      uid,
    };
  });
}
