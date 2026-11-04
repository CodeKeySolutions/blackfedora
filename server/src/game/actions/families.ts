import { lvl, slug } from '../../../../shared/src/index.ts';
import { blockedName, filterSettings } from '../../filter.ts';
import type { Action } from '../action.ts';
import { GameContext, no, ok } from '../context.ts';
import { stringArg } from './helpers.ts';

/* ---------------- families ---------------- */
async function claimName(
  context: GameContext,
  coll: string,
  name: string,
  owner: string,
): Promise<boolean> {
  const key = slug(name);
  const cur = await context.transaction.get<{
    o: string;
  }>(coll, key, { lock: true });
  if (cur && cur.o && cur.o !== owner) return false;
  await context.transaction.put(coll, key, { o: owner, n: name, ts: context.now });
  return true;
}

const foundFamily: Action = async (context, args) => {
  const player = context.state;
  const name = stringArg(args.name, 40).trim();
  const tag = stringArg(args.tag, 10).trim().toUpperCase();
  if (await context.familyOf(context.uid)) return no('Leave your current family first.');
  if (lvl(player) < 3) return no('Reach level 3 first.');
  if (player.cash < 5000) return no('Founding a family costs $5,000.');
  if (!/^[A-Za-z0-9 '\-]{3,22}$/.test(name)) return no('Name: 3 to 22 letters, numbers or spaces.');
  if (!/^[A-Z0-9]{2,4}$/.test(tag)) return no('Tag: 2 to 4 letters or numbers.');
  if (Object.values(await context.families()).some((f) => f.tag === tag))
    return no('That tag is taken.');
  if (blockedName(name + ' ' + tag, await filterSettings(context.transaction)))
    return no('Pick a different family name or tag.');
  const familyId = context.transaction.newId();
  if (!(await claimName(context, 'fnames', name, familyId)))
    return no('That family name is taken.');
  await context.putFam(familyId, {
    name,
    tag,
    don: context.uid,
    dn: player.name,
    ts: context.now,
    motto: '',
    crest: '',
  });
  await context.putRoster(familyId + '_' + context.uid, {
    fid: familyId,
    uid: context.uid,
    st: 'm',
    role: 'don',
    ts: context.now,
    n: player.name,
  });
  player.cash -= 5000;
  await context.feed('family', player.name + ' founded the ' + name + ' [' + tag + '] family.');
  return ok('The ' + name + ' family is open for business.');
};

const applyToFamily: Action = async (context, args) => {
  const familyId = stringArg(args.id, 40);
  const family = (await context.families())[familyId];
  if (await context.familyOf(context.uid)) return no('You already belong to a family.');
  if (!family) return no('No such family.');
  await context.putRoster(familyId + '_' + context.uid, {
    fid: familyId,
    uid: context.uid,
    st: 'p',
    role: 'sol',
    ts: context.now,
    n: context.state.name,
  });
  return ok('Application sent to ' + family.dn + '.');
};

const acceptApplication: Action = async (context, args) => {
  const rosterId = stringArg(args.id, 80);
  const roster = await context.roster();
  const membership = roster[rosterId];
  const family = membership && (await context.families())[membership.fid];
  if (!family || family.don !== context.uid) return no('Only the Don decides.');
  if (await context.familyOf(membership.uid)) {
    await context.delRoster(rosterId);
    return no(membership.n + ' already joined another family.');
  }
  await context.putRoster(rosterId, { ...membership, st: 'm', ts: context.now });
  await context.feed('family', membership.n + ' was made a member of ' + family.name + '.');
  return ok(membership.n + ' is in.');
};

const removeMember: Action = async (context, args) => {
  const rosterId = stringArg(args.id, 80);
  const membership = (await context.roster())[rosterId];
  const family = membership && (await context.families())[membership.fid];
  if (!membership || !family) return no('Gone already.');
  if (family.don !== context.uid && membership.uid !== context.uid)
    return no('Only the Don can do that.');
  if (membership.role === 'don') return no('Hand the family over first.');
  await context.delRoster(rosterId);
  return ok(membership.uid === context.uid ? 'You left the family.' : membership.n + ' is out.');
};

const transferLeadership: Action = async (context, args) => {
  const roster = await context.roster();
  const rosterId = stringArg(args.id, 80);
  const membership = roster[rosterId];
  const family = membership && (await context.families())[membership.fid];
  if (
    !family ||
    family.don !== context.uid ||
    membership.st !== 'm' ||
    membership.uid === context.uid
  )
    return no('Pick a member.');
  await context.putFam(membership.fid, { ...family, don: membership.uid, dn: membership.n });
  await context.putRoster(membership.fid + '_' + context.uid, {
    ...roster[membership.fid + '_' + context.uid],
    role: 'cap',
  });
  await context.putRoster(rosterId, { ...membership, role: 'don' });
  await context.feed(
    'family',
    context.state.name + ' handed ' + family.name + ' to ' + membership.n + '.',
  );
  return ok(membership.n + ' is the new Don.');
};

const disbandFamily: Action = async (context) => {
  const familyId = await context.familyOf(context.uid);
  const family = (await context.families())[familyId];
  if (!family || family.don !== context.uid) return no('Only the Don can close the books.');
  const roster = await context.roster();
  if (
    Object.values(roster).filter(
      (membership) => membership.fid === familyId && membership.st === 'm',
    ).length > 1
  )
    return no('Remove the other members first.');
  for (const [id, r] of Object.entries(roster)) if (r.fid === familyId) await context.delRoster(id);
  await context.delFam(familyId);
  await context.transaction.del('fnames', slug(family.name));
  return ok('Family disbanded.');
};

const setFamilyMotto: Action = async (context, args) => {
  const familyId = await context.familyOf(context.uid);
  const family = (await context.families())[familyId];
  if (!family || family.don !== context.uid) return no('Only the Don sets the motto.');
  const motto = stringArg(args.text, 80);
  if (blockedName(motto, await filterSettings(context.transaction)))
    return no('Pick different words for the motto.');
  await context.putFam(familyId, { ...family, motto });
  return ok('Motto updated.');
};

export const familiesActions = {
  fnew: foundFamily,
  fapply: applyToFamily,
  fok: acceptApplication,
  fkick: removeMember,
  fhand: transferLeadership,
  fdis: disbandFamily,
  fmotto: setFamilyMotto,
};
