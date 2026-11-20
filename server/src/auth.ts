import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { createPlayer } from './game/players.ts';
import { activeBan, banMessage } from './moderation.ts';
import type { Store, Tx } from './store/types.ts';

const derivePasswordKey = promisify(scrypt);

export const SESSION_SECONDS = 30 * 24 * 3600;

export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

export interface Account {
  uid: string;
  username: string;
  salt: string;
  hash: string;
  email?: string;
  verifiedEmail?: boolean;
  emailVerification?: { hash: string; email: string; expires: number };
  emailVerificationSentAt?: number;
  passwordReset?: { hash: string; email: string; expires: number };
  passwordResetSentAt?: number;
  lastLogin: Date;
  createdDate: Date;
  roles: string[];
  viewedTutorials?: string[];
  characterName?: string;
  booze: number; // Premium currency, used for cosmetic items and other perks.
  theme?: 'system' | 'light' | 'dark';
}

export const usernameKey = (value: unknown) =>
  typeof value === 'string' ? value.trim().toLowerCase() : '';

function validateCredentials(username: unknown, password: unknown): string | null {
  if (!/^[a-z0-9_]{3,24}$/.test(usernameKey(username)))
    return 'Username must be 3–24 letters, numbers or underscores.';
  if (typeof password !== 'string' || password.length < 10 || Buffer.byteLength(password) > 256)
    return 'Password must be at least 10 characters and at most 256 bytes.';
  return null;
}

export async function passwordHash(password: string, salt: string): Promise<Buffer> {
  return (await derivePasswordKey(password, salt, 64)) as Buffer;
}

async function createSession(transaction: Tx, playerId: string) {
  // Expired sessions are discarded whenever this player signs in.
  for (const storedSession of await transaction.list<{ expires?: number }>('auth', {
    where: { uid: playerId },
  })) {
    if (storedSession.doc.expires !== undefined && storedSession.doc.expires <= Date.now())
      await transaction.del('auth', storedSession.id);
  }
  const sessionToken = randomBytes(32).toString('hex');
  await transaction.put('auth', tokenHash(sessionToken), {
    uid: playerId,
    expires: Date.now() + SESSION_SECONDS * 1000,
  });
  return { uid: playerId, token: sessionToken };
}

export async function hasAccount(store: Store, playerId: string) {
  return store.tx(async (transaction) => !!(await transaction.get('accountOwners', playerId)));
}

/** A legacy player can attach credentials once, while proving ownership with their old token. */
export async function registerAccount(
  store: Store,
  username: unknown,
  password: unknown,
  characterName?: string,
  legacyPlayerId?: string,
) {
  const validationError = validateCredentials(username, password);
  if (validationError) return { error: validationError };
  const normalizedUsername = usernameKey(username),
    salt = randomBytes(16).toString('hex');
  const derivedPasswordHash = (await passwordHash(password as string, salt)).toString('hex');
  return store.tx(async (transaction) => {
    if (await transaction.get('accounts', normalizedUsername, { lock: true }))
      return { error: 'That username is already taken.' };
    if (legacyPlayerId && (await transaction.get('accountOwners', legacyPlayerId, { lock: true })))
      return {
        error: 'This player already has a login. Sign in with your username and password.',
      };
    const player = legacyPlayerId
      ? { uid: legacyPlayerId }
      : await createPlayer(transaction, characterName || String(username).trim().slice(0, 16));
    if ('error' in player) return player;
    await transaction.put('accounts', normalizedUsername, {
      uid: player.uid,
      username: String(username).trim(),
      salt,
      hash: derivedPasswordHash,
      lastLogin: new Date(),
      createdDate: new Date(),
      roles: [],
      viewedTutorials: [],
      email: undefined,
      verifiedEmail: false,
      characterName: undefined,
      booze: 0,
    });
    await transaction.put('accountOwners', player.uid, {
      username: normalizedUsername,
      roles: [],
    });
    if (legacyPlayerId) {
      for (const storedSession of await transaction.list('auth', {
        where: { uid: legacyPlayerId },
      }))
        await transaction.del('auth', storedSession.id);
    }

    fetch('https://ads-api.reddit.com/api/v3/pixels/p2_19zhgaghc6g80/conversion_events', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.REDDIT_PIXEL_TOKEN}`,
      },
      body: JSON.stringify({
        data: {
          events: [
            {
              event_at: Date.now(),
              action_source: 'website',
              type: {
                tracking_type: 'CUSTOM',
                custom_event_name: 'account_registration',
              },
            },
          ],
        },
      }),
    }).catch((err) => console.error('Failed to send Reddit pixel event:', err));

    return createSession(transaction, player.uid);
  }
  );
}

export async function login(store: Store, username: unknown, password: unknown) {
  if (
    typeof password !== 'string' ||
    Buffer.byteLength(password) > 256 ||
    typeof username !== 'string' ||
    username.length > 24
  )
    return { error: 'Invalid username or password.' };
  const account = await store.tx((transaction) =>
    transaction.get<Account>('accounts', usernameKey(username)),
  );
  // Run the same expensive derivation for unknown usernames.
  const candidatePasswordHash = await passwordHash(
    password,
    account?.salt ?? '00000000000000000000000000000000',
  );
  if (!account || !timingSafeEqual(candidatePasswordHash, Buffer.from(account.hash, 'hex')))
    return { error: 'Invalid username or password.' };

  if (account.roles?.includes('banned')) return { error: 'This account has been banned.' };
  const ban = await activeBan(store, account.uid);
  if (ban) return { error: banMessage(ban) };
  await store.tx((transaction) =>
    transaction.put('accounts', usernameKey(username), {
      ...account,
      lastLogin: new Date(),
    }),
  );
  return store.tx((transaction) => createSession(transaction, account.uid));
}

export async function logout(store: Store, sessionToken: string | null | undefined) {
  if (sessionToken)
    await store.tx((transaction) => transaction.del('auth', tokenHash(sessionToken)));
}

export async function getSessionPlayerId(
  store: Store,
  token: string | undefined | null,
): Promise<string | null> {
  if (!token || token.length < 20 || token.length > 200) return null;
  return store.tx(async (transaction) => {
    const session = await transaction.get<{
      uid: string;
      expires?: number;
    }>('auth', tokenHash(token));
    if (!session || (session.expires !== undefined && session.expires <= Date.now())) return null;
    return session.uid;
  });
}
