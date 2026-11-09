import type { Bounty } from '../../../../shared/src/index.ts';
import {
  fmtDur,
  HOUR,
  ln,
  lvl,
  maxHp,
  MIN,
  money,
  SEC,
  COMBAT_APPROACHES,
  combatMatchup,
  isApproach,
} from '../../../../shared/src/index.ts';
import type { Action } from '../action.ts';
import { GameContext, no, ok } from '../context.ts';
import { recordTrade } from '../ledger.ts';
import { checkAvailability, integer, stringArg, wearEquipment } from './helpers.ts';

/* ---------------- pvp ---------------- */
async function claimBounties(context: GameContext, targetId: string): Promise<number> {
  let total = 0;
  for (const r of await context.transaction.list<Bounty>('bounties', {
    where: { tid: targetId },
  })) {
    if (r.doc.pid === context.uid || !(r.doc.amt > 0)) continue;
    await context.transaction.del('bounties', r.id);
    total += r.doc.amt;
    await recordTrade(
      context,
      'bounty',
      context.state.name +
        ' collected ' +
        r.doc.pn +
        "'s " +
        money(r.doc.amt) +
        ' bounty on ' +
        r.doc.tn,
      [
        {
          from: r.doc.pid,
          fn: r.doc.pn,
          to: context.uid,
          tn: context.state.name,
          paid: r.doc.amt,
          got: r.doc.amt,
        },
      ],
    );
  }
  if (total) {
    context.invalidate('bounties');
    context.state.cash += total;
    context.state.st.earned += total;
    await context.feed('bounty', context.state.name + ' collected a ' + money(total) + ' bounty.');
  }
  return total;
}

const mug: Action = async (context, args) => {
  const player = context.state;
  const targetId = stringArg(args.tid, 40);
  const now = context.now;
  const approach = args.approach === undefined ? 'assault' : args.approach;
  if (!isApproach(approach)) return no('Choose assault, ambush or intimidation.');
  const blocked = checkAvailability(context, true);
  if (blocked) return blocked;
  if (targetId === context.uid) return no('Pick another player.');
  const target = await context.loadPlayer(targetId);
  if (!target) return no('Pick another player.');
  if (player.en < 10) return no('You need 10 energy.');
  if (now - target.created < 2 * HOUR)
    return no(target.name + ' just arrived. New faces are left alone for two hours.');
  const mf = await context.familyOf(context.uid);
  if (mf && (await context.familyOf(targetId)) === mf) return no('You do not mug your own family.');
  if (player.lastHit[targetId] && now - player.lastHit[targetId] < 30 * MIN)
    return no('You already worked ' + target.name + ' over recently.');
  if (target.hosp > now)
    return no(
      target.name + ' is laid up in hospital for another ' + fmtDur(target.hosp - now) + '.',
    );
  if (target.jail > now) return no(target.name + ' is in jail.');
  player.en -= 10;
  const matchup = combatMatchup(player, target, approach);
  const A = matchup.attack * (0.9 + 0.2 * context.random());
  const D = matchup.defence * (0.9 + 0.2 * context.random());
  const report =
    ' Combat report: ' +
    COMBAT_APPROACHES[approach].n +
    ' vs ' +
    COMBAT_APPROACHES[matchup.stance].n +
    '. ' +
    (matchup.counter === 1
      ? 'Your counter grants +15% attack. '
      : matchup.counter === -1
        ? 'Their counter grants +15% defence. '
        : 'No counter bonus. ') +
    'Attack ' +
    A.toFixed(1) +
    ' vs defence ' +
    D.toFixed(1) +
    ' (equipment, level and a 10% roll).';
  const w = player.eq.weapon;
  const wl = w
    ? ln(w.k) + ' Q' + w.q + (w.m && w.m !== context.uid ? ' made by ' + w.mn : '')
    : 'bare fists';
  wearEquipment(context, player, 'weapon');
  if (approach === 'ambush') wearEquipment(context, player, 'tool');
  if (approach === 'intimidation') wearEquipment(context, player, 'style');
  context.note(player, target.name + ':' + report);
  player.lastHit[targetId] = now;
  const win = A > D;
  let extra = '';
  if (win) {
    const exposed = Math.max(0, target.cash);
    const loot =
      exposed < 20
        ? 0
        : Math.min(Math.floor(exposed * (0.15 + 0.15 * context.random())), 300 + 400 * lvl(player));
    player.cash += loot;
    player.st.earned += loot;
    player.st.wins++;
    player.xp += 12;
    player.heat = Math.min(100, player.heat + 12);
    target.cash -= loot;
    target.st.mugged++;
    target.hosp = Math.max(target.hosp, now + context.randomInt(8, 20) * 60 * SEC);
    target.hp = Math.min(target.hp, Math.round(maxHp(target) * 0.25));
    wearEquipment(context, target, 'armor');
    context.note(
      target,
      player.name +
        ' mugged you for ' +
        money(loot) +
        ' with ' +
        wl +
        '.' +
        report
          .replaceAll('Your counter', 'Attacker counter')
          .replaceAll('Their counter', 'Defender counter'),
    );
    context.save(target);
    const b = await claimBounties(context, targetId);
    if (b) extra = ' Plus a ' + money(b) + ' bounty.';
    if (loot)
      await recordTrade(
        context,
        'mug',
        player.name + ' mugged ' + target.name + ' for ' + money(loot),
        [
          {
            from: targetId,
            fn: target.name,
            to: context.uid,
            tn: player.name,
            paid: loot,
            got: loot,
          },
        ],
      );
    await context.feed(
      'mug',
      player.name + ' mugged ' + target.name + ' for ' + money(loot) + ' using ' + wl + '.',
    );
    await context.death(target, 'mug', { by: player, w: w ? ln(w.k) : 'bare fists' });
    return ok('You roughed up ' + target.name + ' and took ' + money(loot) + '.' + extra + report);
  }
  player.hosp = Math.max(player.hosp, now + context.randomInt(6, 14) * MIN);
  player.hp = Math.min(player.hp, Math.round(maxHp(player) * 0.3));
  player.xp += 3;
  target.xp += 5;
  context.note(
    target,
    player.name +
      ' tried to mug you and got the worst of it.' +
      report
        .replaceAll('Your counter', 'Attacker counter')
        .replaceAll('Their counter', 'Defender counter'),
  );
  context.save(target);
  await context.feed('mug', player.name + ' tried to mug ' + target.name + ' and was beaten back.');
  await context.death(player, 'fight', { by: target });
  return no(
    target.name +
      ' got the better of you. You are hospitalised for ' +
      fmtDur(player.hosp - now) +
      '.' +
      report,
  );
};

const bounty: Action = async (context, args) => {
  const player = context.state;
  const targetId = stringArg(args.tid, 40);
  const amount = integer(args.amt);
  const target = await context.loadPlayer(targetId);
  if (!target || targetId === context.uid) return no('Pick another player.');
  if (!(amount >= 500)) return no('Minimum bounty is $500.');
  if (amount > 100000000) return no('That bounty is not serious.');
  const cost = Math.ceil(amount * 1.1);
  if (player.cash < cost) return no('You need ' + money(cost) + ' (includes a 10% broker fee).');
  player.cash -= cost;
  await context.transaction.put('bounties', context.transaction.newId(), {
    tid: targetId,
    tn: target.name,
    pid: context.uid,
    pn: player.name,
    amt: amount,
    ts: context.now,
  } satisfies Bounty);
  context.invalidate('bounties');
  await context.feed(
    'bounty',
    player.name + ' put ' + money(amount) + ' on ' + target.name + "'s head.",
  );
  return ok('Bounty posted on ' + target.name + '.');
};

const withdrawBounty: Action = async (context, args) => {
  const id = stringArg(args.id, 40);
  const bounty = await context.transaction.get<Bounty>('bounties', id, { lock: true });
  if (!bounty || !(bounty.amt > 0)) return no('Already claimed.');
  if (bounty.pid !== context.uid) return no('Not your bounty.');
  await context.transaction.del('bounties', id);
  context.invalidate('bounties');
  context.state.cash += bounty.amt;
  return ok('Bounty withdrawn. ' + money(bounty.amt) + ' back (broker fee kept).');
};

const setStance: Action = async (context, args) => {
  if (!isApproach(args.stance)) return no('Choose assault, ambush or intimidation.');
  context.state.stance = args.stance;
  return ok('Defensive stance: ' + COMBAT_APPROACHES[args.stance].n + '.');
};

export const combatActions = { mug, bounty, uncbounty: withdrawBounty, stance: setStance };
