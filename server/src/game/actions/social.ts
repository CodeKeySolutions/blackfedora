import { cleanChat, filterSettings } from '../../filter.ts';
import { isActive, sanctionsOf } from '../../moderation.ts';
import type { Action } from '../action.ts';
import { no, ok } from '../context.ts';
import { stringArg } from './helpers.ts';

const chat: Action = async (context, args) => {
  const raw = stringArg(args.text, 200).trim();
  if (!raw) return no('Say something.');
  if ((context.state.cd.chat || 0) > context.now) return no('Slow down.');
  const mute = (await sanctionsOf(context.transaction, context.uid)).mute;
  if (isActive(mute, context.now))
    return no(
      'You are muted' +
        (mute.until ? ' until ' + new Date(mute.until).toUTCString() : '') +
        '. Reason: ' +
        mute.reason,
    );
  context.state.cd.chat = context.now + 2000;
  const cleaned = cleanChat(raw, await filterSettings(context.transaction));
  if ('error' in cleaned) return no(cleaned.error);
  const familyId = await context.familyOf(context.uid);
  const family = familyId ? (await context.families())[familyId] : undefined;
  await context.transaction.put('chat', context.transaction.newId(), {
    u: context.uid,
    n: context.state.name,
    t: family ? family.tag : '',
    x: cleaned.text,
    ts: context.now,
  });
  context.invalidate('chat');
  return ok('');
};

/* ---------------- reports and ignore ---------------- */
/** Flags a player, or one of their street-talk messages, for the staff. */
const report: Action = async (context, args) => {
  const why = stringArg(args.why, 200).trim();
  const messageId = stringArg(args.mid, 60);
  let targetId = stringArg(args.tid, 60);
  let text = '';
  if (messageId) {
    const message = await context.transaction.get<{
      u: string;
      x: string;
    }>('chat', messageId);
    if (!message) return no('That message is already gone.');
    targetId = message.u;
    text = message.x;
  }
  if (!targetId || targetId === context.uid) return no('Pick someone else to report.');
  const target = await context.transaction.get<{
    name: string;
  }>('pub', targetId);
  if (!target) return no('No such player.');
  if (why.length < 3) return no('Say briefly what happened.');
  if ((context.state.cd.report || 0) > context.now)
    return no('You just sent a report. Give the staff a moment.');
  const mine = await context.transaction.list<{
    tid: string;
    mid: string;
  }>('reports', { where: { by: context.uid, st: 'open' } });
  if (mine.some((r) => r.doc.tid === targetId && r.doc.mid === messageId))
    return no('You already reported that. The staff will look at it.');
  if (mine.length >= 10)
    return no('You have 10 open reports. Wait for the staff to work through them.');
  context.state.cd.report = context.now + 20000;
  await context.transaction.put('reports', context.transaction.newId(), {
    by: context.uid,
    byn: context.state.name,
    tid: targetId,
    tn: target.name,
    mid: messageId,
    text,
    why,
    st: 'open',
    ts: context.now,
  });
  return ok('Report sent to the staff. Thanks.');
};

/** Hides (or shows again) a player's street talk for this player only. */
const ignore: Action = async (context, args) => {
  const targetId = stringArg(args.tid, 60);
  const on = !!args.on;
  const player = context.state;
  const ignored = player.ign || [];
  if (!targetId || targetId === context.uid) return no('Pick someone else.');
  const target = await context.transaction.get<{
    name: string;
  }>('pub', targetId);
  if (!target) return no('No such player.');
  if (on && !ignored.includes(targetId)) {
    if (ignored.length >= 200) return no('Your ignore list is full.');
    player.ign = [...ignored, targetId];
  }
  if (!on) player.ign = ignored.filter((id) => id !== targetId);
  return ok(
    on
      ? 'You will no longer see street talk from ' + target.name + '.'
      : 'You can see ' + target.name + "'s street talk again.",
  );
};

export const socialActions = { chat, report, ignore };
