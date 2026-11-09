import type { PrivateMessage } from '../../shared/src/index.ts';
import type { Store, Tx } from './store/types.ts';
import { hasVerifiedEmail } from './settings.ts';

export const MESSAGE_PAGE_SIZE = 50;

export async function messageStatus(transaction: Tx, uid: string) {
  const unread = await transaction.list<PrivateMessage>('privateMessages', {
    where: { to: uid, read: false },
  });
  return { canSend: await hasVerifiedEmail(transaction, uid), unread: unread.length };
}

/** A cursor is only usable within the caller's own selected folder. Emails never leave account settings. */
export async function getMessages(
  store: Store,
  uid: string,
  folder: 'inbox' | 'sent' = 'inbox',
  before = '',
) {
  return store.tx(async (transaction) => {
    const field = folder === 'sent' ? 'from' : 'to';
    const cursor = before
      ? await transaction.get<PrivateMessage>('privateMessages', before)
      : undefined;
    if (before && (!cursor || cursor[field] !== uid)) return { error: 'invalid_cursor' } as const;
    const rows = (
      await transaction.list<PrivateMessage>('privateMessages', { where: { [field]: uid } })
    )
      .sort((a, b) => b.doc.ts - a.doc.ts || b.id.localeCompare(a.id))
      .filter(
        (row) =>
          !cursor ||
          row.doc.ts < cursor.ts ||
          (row.doc.ts === cursor.ts && row.id.localeCompare(before) < 0),
      );
    const page = rows.slice(0, MESSAGE_PAGE_SIZE);
    return {
      ...(await messageStatus(transaction, uid)),
      folder,
      messages: page.map((row) => ({ id: row.id, ...row.doc })),
      next: rows.length > MESSAGE_PAGE_SIZE ? page.at(-1)!.id : '',
    };
  });
}
