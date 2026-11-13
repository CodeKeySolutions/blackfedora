import type { PlayerState } from '../../../../shared/src/index.ts';
import { lvl, maxHp, MIN, money } from '../../../../shared/src/index.ts';
import type { Action } from '../action.ts';
import { no, ok } from '../context.ts';
import { integer } from './helpers.ts';

/* ---------------- services ---------------- */
const deposit: Action = async (context, args) => {
  const player = context.state;
  const amount = integer(args.a);
  if (!(amount > 0) || amount > player.cash) return no('Not that much cash on you.');
  const fee = Math.ceil(amount * 0.02);
  player.cash -= amount;
  player.bank += amount - fee;
  return ok('Deposited ' + money(amount - fee) + ' (handling ' + money(fee) + ').');
};

const withdraw: Action = async (context, args) => {
  const player = context.state;
  const amount = integer(args.a);
  if (!(amount > 0) || amount > player.bank) return no('Not that much in the vault.');
  player.bank -= amount;
  player.cash += amount;
  return ok('Withdrew ' + money(amount) + '. It is exposed to thieves now.');
};

const hospitalCost = (player: PlayerState, now: number) =>
  Math.ceil((player.hosp - now) / MIN) * (6 + lvl(player) * 2);

const bailCost = (player: PlayerState, now: number) =>
  Math.ceil((player.jail - now) / MIN) * (10 + lvl(player) * 3);

const clinic: Action = async (context, args) => {
  if (args.tid !== undefined && (typeof args.tid !== 'string' || !args.tid || args.tid.length > 60))
    return no('Choose a valid player.');
  const id = args.tid ?? context.uid;
  const player = await context.loadPlayer(id);
  if (!player) return no('No such player.');
  if (player.hosp <= context.now)
    return no(id === context.uid ? 'You are not in hospital.' : 'That player is not in hospital.');
  const cost = hospitalCost(player, context.now);
  if (context.state.cash < cost) return no('The clinic wants ' + money(cost) + '.');
  context.state.cash -= cost;
  player.hosp = 0;
  player.hp = Math.max(player.hp, Math.round(maxHp(player) * 0.5));
  context.save(player);
  if (id !== context.uid)
    context.note(
      player,
      context.state.name + ' paid ' + money(cost) + ' for your hospital treatment and discharge.',
    );
  return ok(player.name + ' discharged for ' + money(cost) + '.');
};

const bail: Action = async (context, args) => {
  if (args.tid !== undefined && (typeof args.tid !== 'string' || !args.tid || args.tid.length > 60))
    return no('Choose a valid player.');
  const id = args.tid ?? context.uid;
  const player = await context.loadPlayer(id);
  if (!player) return no('No such player.');
  if (player.jail <= context.now)
    return no(id === context.uid ? 'You are not in jail.' : 'That player is not in jail.');
  const cost = bailCost(player, context.now);
  if (context.state.cash < cost) return no('Bail is ' + money(cost) + '.');
  context.state.cash -= cost;
  player.jail = 0;
  context.save(player);
  if (id !== context.uid)
    context.note(player, context.state.name + ' posted your bail of ' + money(cost) + '.');
  return ok('Bail paid for ' + player.name + ': ' + money(cost) + '.');
};

export const servicesActions = { dep: deposit, wd: withdraw, clinic, bail };
