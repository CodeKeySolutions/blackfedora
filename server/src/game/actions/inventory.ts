import {
  CD,
  clamp,
  count,
  fmtDur,
  label,
  ln,
  MAXEN,
  maxHp,
  MAXNE,
  MIN,
  money,
  pawnPrice,
  qm,
  REC,
  SEC,
  skey,
  skLvl,
  TR,
  USE,
} from '../../../../shared/src/index.ts';
import type { Action } from '../action.ts';
import { addItem, no, ok, takeAny, takeKey } from '../context.ts';
import { recordTrade } from '../ledger.ts';
import { integer, stringArg } from './helpers.ts';

/* ---------------- workshop & stash ---------------- */
const craft: Action = async (context, args) => {
  const player = context.state;
  const quantity = clamp(integer(args.n) || 1, 1, 10);
  const recipe = REC[args.r];
  if (!recipe) return no('Unknown recipe.');
  if (skLvl(player, recipe.t) < recipe.lvl)
    return no('Needs ' + TR[recipe.t] + ' level ' + recipe.lvl + '.');
  if (player.q.length >= 3) return no('Your bench is full. Three jobs at a time.');
  const energyCost = recipe.en * quantity;
  if (player.en < energyCost) return no('Needs ' + energyCost + ' energy.');
  for (const [k, q] of Object.entries(recipe.in))
    if (count(player, k) < q * quantity) return no('Missing ' + q * quantity + '× ' + ln(k) + '.');
  const inputQualities: number[] = [];
  for (const [k, q] of Object.entries(recipe.in)) {
    const ingredients = takeAny(player, k, q * quantity)!;
    if (REC[k])
      ingredients.forEach((x) => {
        for (let i = 0; i < x.n; i++) inputQualities.push(x.q);
      });
  }
  const bonus = inputQualities.length
    ? (inputQualities.reduce((x, y) => x + y, 0) / inputQualities.length - 50) * 0.25
    : 0;
  player.en -= energyCost;
  player.q.push({
    r: args.r,
    n: quantity,
    done: context.now + recipe.sec * quantity * (quantity > 1 ? 0.85 : 1) * SEC,
    b: bonus,
  });
  return ok('Started ' + quantity + '× ' + recipe.n + '.');
};

const equip: Action = async (context, args) => {
  const player = context.state;
  const stack = player.inv.find((x) => skey(x) === args.key);
  const recipe = stack && REC[stack.k];
  if (!recipe || !recipe.slot) return no('That cannot be equipped.');
  const previous = player.eq[recipe.slot];
  const item = takeKey(player, args.key, 1)!;
  player.eq[recipe.slot] = { k: item.k, q: item.q, m: item.m, mn: item.mn, u: item.u };
  if (previous) addItem(player, previous.k, previous.q, previous.m, previous.mn, 1, previous.u);
  return ok('Equipped ' + label(item) + '.');
};

const unequip: Action = async (context, args) => {
  const player = context.state;
  const slot = args.slot as 'weapon';
  const item = player.eq[slot];
  if (!item) return no('Nothing there.');
  addItem(player, item.k, item.q, item.m, item.mn, 1, item.u);
  player.eq[slot] = null;
  return ok('Put it back in your stash.');
};

const use: Action = async (context, args) => {
  const player = context.state;
  const now = context.now;
  const stack = player.inv.find((x) => skey(x) === args.key);
  if (!stack) return no('Item not found.');
  const effect = USE[stack.k];
  if (!effect) return no('That is not something you can use.');
  if (effect.cd && (player.cd[effect.cd] || 0) > now)
    return no('Wait ' + fmtDur(player.cd[effect.cd] - now) + ' before another.');
  if (effect.jail && player.jail <= now) return no('You are not in jail.');
  if (effect.hosp && player.hosp <= now) return no('You are not in hospital.');
  const qualityMultiplier = qm(stack.q);
  const parts: string[] = [];
  takeKey(player, args.key, 1);
  if (effect.cd) player.cd[effect.cd] = now + CD[effect.cd] * SEC;
  if (effect.en) {
    const amount = Math.round(effect.en * qualityMultiplier);
    player.en = Math.min(MAXEN * 2, player.en + amount);
    parts.push('+' + amount + ' energy');
  }
  if (effect.ne) {
    const amount = Math.round(effect.ne * qualityMultiplier);
    player.ne = Math.min(MAXNE * 2, player.ne + amount);
    parts.push('+' + amount + ' nerve');
  }
  if (effect.hp) {
    const amount = Math.round(effect.hp * qualityMultiplier);
    player.hp = Math.min(maxHp(player), player.hp + amount);
    parts.push('+' + amount + ' life');
  }
  if (effect.hosp) {
    player.hosp = Math.max(now, player.hosp - Math.round(effect.hosp * qualityMultiplier) * MIN);
    parts.push('hospital time cut');
  }
  if (effect.jail) {
    player.jail = 0;
    parts.push('walked out of jail');
  }
  if (effect.heat) {
    const amount = Math.round(effect.heat * qualityMultiplier);
    player.heat = Math.max(0, player.heat - amount);
    parts.push('-' + amount + ' heat');
  }
  return ok('Used ' + label(stack) + ': ' + parts.join(', ') + '.');
};

const pawn: Action = async (context, args) => {
  const player = context.state;
  const quantity = integer(args.n);
  const stack = player.inv.find((x) => skey(x) === args.key);
  if (!stack || !(quantity > 0) || stack.n < quantity) return no('You do not hold that many.');
  const payment = pawnPrice(stack) * quantity;
  takeKey(player, args.key, quantity);
  player.cash += payment;
  return ok('The pawnbroker pays ' + money(payment) + '.');
};

const send: Action = async (context, args) => {
  const player = context.state;
  const quantity = integer(args.n);
  const recipientId = stringArg(args.to, 40);
  if (recipientId === context.uid) return no('Pick another player.');
  const recipient = await context.loadPlayer(recipientId);
  if (!recipient) return no('Pick another player.');
  const stack = player.inv.find((x) => skey(x) === args.key);
  if (!stack || !(quantity > 0) || stack.n < quantity) return no('You do not hold that many.');
  const item = takeKey(player, args.key, quantity)!;
  addItem(recipient, item.k, item.q, item.m, item.mn, item.n, item.u);
  context.note(
    recipient,
    player.name + ' sent you ' + quantity + '× ' + ln(item.k) + (item.q ? ' Q' + item.q : '') + '.',
  );
  context.save(recipient);
  await recordTrade(
    context,
    'send',
    player.name + ' sent ' + quantity + '× ' + label(item) + ' to ' + recipient.name,
    [{ from: context.uid, fn: player.name, to: recipientId, tn: recipient.name, item: item }],
  );
  return ok('Sent ' + quantity + '× ' + label(item) + ' to ' + recipient.name + '.');
};

export const inventoryActions = { craft, equip, unequip, use, pawn, send };
