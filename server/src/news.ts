import type { NewsPost } from '../../shared/src/index.ts';
import type { FilterSettings } from './filter.ts';
import { filterSettings, normalize } from './filter.ts';
import type { ModLogEntry } from './moderation.ts';
import { accountOf, isActive, rolesOf, sanctionsOf } from './moderation.ts';
import type { Store, Tx } from './store/types.ts';

// The Marrow Bay Ledger: articles on the home page. Players with "newsagent" in accounts.roles write them;
// staff (moderator and up) can write and pull them too. Stored in the `news` collection, sent as the `news` world topic.
export const TITLE_MAX = 90;

// The Marrow Bay Ledger: articles on the home page. Players with "newsagent" in accounts.roles write them;
// staff (moderator and up) can write and pull them too. Stored in the `news` collection, sent as the `news` world topic.
export const BODY_MAX = 3000;

// The Marrow Bay Ledger: articles on the home page. Players with "newsagent" in accounts.roles write them;
// staff (moderator and up) can write and pull them too. Stored in the `news` collection, sent as the `news` world topic.
export const OPEN_MAX = 30;

const str = (v: unknown, max: number) =>
  (typeof v === 'string' ? v : '').replace(/\r\n?/g, '\n').trim().slice(0, max);

/** "newsagent" when the account carries it; staff roles are checked separately. */
export async function isNewsagent(transaction: Tx, uid: string): Promise<boolean> {
  return !!(await accountOf(transaction, uid))?.account.roles?.includes('newsagent');
}

const LINK =
  /(https?:\/\/|www\.|discord\.gg|\b[a-z0-9-]+\.(com|net|org|gg|io|xyz|ru|ly|me|co|tv|link|app)\b)/i;

const TOKEN = /[\p{L}\p{N}@$]+/gu;

/** Articles are refused outright rather than masked: a printed word should not come out as "f***". */
function rejected(text: string, s: FilterSettings): string {
  if (s.links && LINK.test(text)) return 'Links are not allowed in the paper.';
  const words = new Set(s.words);
  return (text.match(TOKEN) || []).some((tok) => words.has(normalize(tok)))
    ? 'The editor will not print that language. Reword it.'
    : '';
}

export interface NewsOutcome {
  ok: boolean;
  msg: string;
  changed: boolean;
  denied?: boolean;
}

const fail = (msg: string, denied = false): NewsOutcome => ({
  ok: false,
  msg,
  changed: false,
  denied,
});

/** Publishes or pulls one article atomically. Both are written to the audit log. */
export async function runNewsAction(
  store: Store,
  uid: string,
  name: string,
  args: Record<string, any>,
  now = Date.now(),
): Promise<NewsOutcome> {
  return store.tx(async (transaction) => {
    const staff = (await rolesOf(transaction, uid)).length > 0;
    const writer = staff || (await isNewsagent(transaction, uid));
    const me = await transaction.get<{
      name: string;
    }>('pub', uid);
    const byn = me?.name || uid;
    const log = (a: string, tid: string, tn: string, reason: string, detail = '') =>
      transaction.put('modlog', transaction.newId(), {
        a,
        by: uid,
        byn,
        tid,
        tn,
        reason,
        detail,
        ts: now,
      } satisfies ModLogEntry);
    if (name === 'post') {
      if (!writer) return fail('Only reporters can write for the paper.', true);
      const mute = (await sanctionsOf(transaction, uid)).mute;
      if (isActive(mute, now))
        return fail(
          'You are muted' +
            (mute.until ? ' until ' + new Date(mute.until).toUTCString() : '') +
            ' and cannot publish.',
        );
      const title = str(args.title, TITLE_MAX).replace(/\s+/g, ' ');
      const body = str(args.body, BODY_MAX).replace(/\n{3,}/g, '\n\n');
      if (title.length < 4) return fail('Give the article a headline (at least 4 characters).');
      if (body.length < 20) return fail('The article needs at least 20 characters of copy.');
      const bad = rejected(title + '\n' + body, await filterSettings(transaction));
      if (bad) return fail(bad);
      const recent = await transaction.list<NewsPost>('news', {
        where: { by: uid },
        orderBy: 'ts',
        desc: true,
        limit: 1,
      });
      if (recent[0] && recent[0].doc.ts > now - 60000)
        return fail('The presses are still warm. Wait a minute between articles.');
      const id = transaction.newId();
      await transaction.put('news', id, { title, body, by: uid, byn, ts: now } satisfies NewsPost);
      await log('news', id, title, 'published', body.length + ' characters');
      // Keep the paper to the latest OPEN_MAX articles
      for (const r of await transaction
        .list<NewsPost>('news', { orderBy: 'ts', desc: true, limit: 500 })
        .then((rows) => rows.slice(OPEN_MAX)))
        await transaction.del('news', r.id);
      return { ok: true, msg: 'Article published.', changed: true };
    }
    if (name === 'remove') {
      const id = str(args.id, 60);
      const post = id ? await transaction.get<NewsPost>('news', id) : undefined;
      if (!post) return fail('That article is already gone.');
      const own = post.by === uid;
      if (!staff && !(own && writer))
        return fail("Only staff can pull another reporter's article.", true);
      await transaction.del('news', id);
      await log(
        'delnews',
        id,
        post.title,
        own ? 'pulled by its author' : 'pulled by staff',
        'by ' + post.byn,
      );
      return { ok: true, msg: 'Article pulled.', changed: true };
    }
    return fail('Unknown news action.');
  });
}
