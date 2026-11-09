import type { PrivateMessage } from '../../../../shared/src/index.ts';
import { HOUR } from '../../../../shared/src/index.ts';
import { cleanChat, filterSettings } from '../../filter.ts';
import { isActive, sanctionsOf, accountOf } from '../../moderation.ts';
import { hasVerifiedEmail } from '../../settings.ts';
import type { Action } from '../action.ts';
import { no, ok } from '../context.ts';
import { stringArg } from './helpers.ts';

const send: Action = async (context, args) => {
  if (!(await hasVerifiedEmail(context.transaction, context.uid, true)))
    return no('Link and verify your email in Settings before sending private messages.');
  const to = stringArg(args.tid, 60);
  if (!to || to === context.uid) return no('Choose another player.');
  if (typeof args.text !== 'string' || !args.text.trim() || args.text.length > 1000)
    return no('Write a message of 1 to 1,000 characters.');
  const senderSanctions = await sanctionsOf(context.transaction, context.uid);
  if (isActive(senderSanctions.mute, context.now) || isActive(senderSanctions.ban, context.now))
    return no('You cannot send private messages while muted or banned.');
  const target = await context.loadPlayer(to);
  if (!target) return no('That player is unavailable.');
  const targetSanctions = await sanctionsOf(context.transaction, to);
  const targetAccount = await accountOf(context.transaction, to);
  if (
    isActive(targetSanctions.ban, context.now) ||
    targetAccount?.account.roles?.includes('banned')
  )
    return no('That player is unavailable.');
  if (target.ign?.includes(context.uid) || context.state.ign?.includes(to))
    return no('Private messages are blocked between these players.');
  const cd = context.state.cd;
  if ((cd.pmSend || 0) > context.now) return no('Wait 10 seconds between private messages.');
  const count = (cd.pmWindow || 0) + HOUR > context.now ? cd.pmCount || 0 : 0;
  if (count >= 60) return no('You can send up to 60 private messages per hour. Try again later.');
  const cleaned = cleanChat(args.text.trim(), await filterSettings(context.transaction));
  if ('error' in cleaned) return no(cleaned.error.replace('street talk', 'private messages'));
  const message: PrivateMessage = {
    from: context.uid,
    to,
    fn: context.state.name,
    tn: target.name,
    text: cleaned.text,
    ts: context.now,
    read: false,
  };
  await context.transaction.put('privateMessages', context.transaction.newId(), message);
  cd.pmSend = context.now + 10_000;
  if (!count) cd.pmWindow = context.now;
  cd.pmCount = count + 1;
  // A private invalidation: no message text, sender or recipient goes into public topics or activity logs.
  context.users.add(to);
  return ok('Private message sent.');
};

const read: Action = async (context, args) => {
  const id = stringArg(args.id, 60);
  const message = await context.transaction.get<PrivateMessage>('privateMessages', id, {
    lock: true,
  });
  if (!message || message.to !== context.uid) return no('Message not found.');
  if (!message.read)
    await context.transaction.put('privateMessages', id, { ...message, read: true });
  return ok('Message marked as read.');
};

export const privateMessageActions = { pmsend: send, pmread: read };
