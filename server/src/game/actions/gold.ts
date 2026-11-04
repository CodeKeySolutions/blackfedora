import type { GoldListing } from '../../../../shared/src/index.ts';
import {
  DAY,
  GOLD_FEE,
  GOLD_HOLD,
  heldGold,
  maxHp,
  money,
  sellableGold,
  slug,
  STORE_ITEMS,
  TITLES,
} from '../../../../shared/src/index.ts';
import { blockedName, filterSettings } from '../../filter.ts';
import { logGold, spendGold } from '../../payments.ts';
import type { Action } from '../action.ts';
import { no, ok } from '../context.ts';
import { recordTrade } from '../ledger.ts';
import { integer, stringArg } from './helpers.ts';

/* ---------------- store (gold) ---------------- */
const NAME_RE = /^[A-Za-z0-9 _'\-]{3,16}$/;

/** Spends gold on one store item. Gold only buys looks and conveniences (see STORE_ITEMS). */
const shop: Action = async (context, args) => {
  const player = context.state;
  const id = stringArg(args.id, 40);
  const item = Object.hasOwn(STORE_ITEMS, id) ? STORE_ITEMS[id] : undefined;
  if (!item) return no('The store does not sell that.');
  if ((player.gold || 0) < item.gold)
    return no('That costs ' + item.gold + ' gold. You have ' + (player.gold || 0) + '.');
  if (item.kind === 'cosmetic' && (player.perks || []).includes(id))
    return no('You already own ' + item.n + '.');
  let msg = '';
  if (id === 'lawyer') {
    if (player.jail <= context.now) return no('You are not in jail.');
    player.jail = 0;
    msg = 'Your mouthpiece talks you out of the cells.';
  } else if (id === 'doctor') {
    if (player.hosp <= context.now) return no('You are not in hospital.');
    player.hosp = 0;
    player.hp = Math.max(player.hp, Math.round(maxHp(player) * 0.5));
    msg = 'The doctor signs you out.';
  } else if (id === 'papers') {
    const newName = stringArg(args.name, 16).trim();
    const oldKey = slug(player.name);
    const newKey = slug(newName);
    if (!NAME_RE.test(newName)) return no('New alias: 3 to 16 letters, numbers or spaces.');
    if (newName === player.name) return no('That is already your name.');
    if (blockedName(newName, await filterSettings(context.transaction)))
      return no('Pick a different alias.');
    const held = await context.transaction.get<{
      o: string;
    }>('names', newKey, { lock: true });
    if (held && held.o !== context.uid) return no('Somebody already uses that alias.');
    if (oldKey !== newKey) await context.transaction.del('names', oldKey);
    await context.transaction.put('names', newKey, { o: context.uid, n: newName, ts: context.now });
    for (const [rid, r] of Object.entries(await context.roster()))
      if (r.uid === context.uid) await context.putRoster(rid, { ...r, n: newName });
    msg = 'New papers: you are ' + newName + ' now (was ' + player.name + ').';
    player.name = newName;
  } else {
    player.perks = [...(player.perks || []), id];
    if (id.startsWith('t_')) player.title = id.slice(2);
    msg =
      id === 'gild' ? 'Your name is gilded.' : 'You are known as ' + TITLES[id.slice(2)] + ' now.';
  }
  await spendGold(
    context.transaction,
    context.uid,
    player,
    item.gold,
    item.n + (id === 'papers' ? ' (' + player.name + ')' : ''),
    context.now,
  );
  return ok(msg + ' (' + item.gold + ' gold spent.)');
};

/** Shows one of the player's owned titles under their name, or none. */
const title: Action = async (context, args) => {
  const player = context.state;
  const titleId = stringArg(args.id, 40);
  if (!titleId) {
    player.title = '';
    return ok('Title hidden.');
  }
  if (!Object.hasOwn(TITLES, titleId) || !(player.perks || []).includes('t_' + titleId))
    return no('You do not own that title.');
  player.title = titleId;
  return ok('You are known as ' + TITLES[titleId] + '.');
};

/* ---------------- gold market ---------------- */
// Players sell gold to each other for cash. Gold bought with money is held for GOLD_HOLD first, so a stolen card
// cannot be turned into cash before the dispute arrives. Every sale goes into the trade history (staff can reverse it).
const MAX_GOLD_LISTINGS = 10;

const gold = (n: number) => n.toLocaleString('en-US') + ' gold';

const listGold: Action = async (context, args) => {
  const player = context.state;
  const quantity = integer(args.n);
  const price = integer(args.price);
  if (!(quantity > 0) || !(price > 0)) return no('Enter how much gold and a price per gold.');
  if (player.gfz) return no('Gold selling is paused on your account while staff review a payment.');
  if (price > 10000000) return no('That price is not serious.');
  const available = sellableGold(player, context.now);
  if (quantity > available) {
    const held = Math.min(player.gold || 0, heldGold(player, context.now));
    return no(
      (available
        ? 'You can sell up to ' + gold(available) + ' right now.'
        : 'You have no gold you can sell yet.') +
        (held > 0
          ? ' Bought gold can be sold ' + Math.round(GOLD_HOLD / DAY) + ' days after the purchase.'
          : ''),
    );
  }
  if (
    (await context.transaction.list('goldmkt', { where: { sid: context.uid } })).length >=
    MAX_GOLD_LISTINGS
  )
    return no('You can keep ' + MAX_GOLD_LISTINGS + ' gold listings open.');
  player.gold = (player.gold || 0) - quantity;
  const id = context.transaction.newId();
  await context.transaction.put('goldmkt', id, {
    sid: context.uid,
    sn: player.name,
    n: quantity,
    p: price,
    ts: context.now,
  } satisfies GoldListing);
  context.invalidate('goldmkt');
  await logGold(
    context.transaction,
    context.uid,
    -quantity,
    player.gold,
    'Listed on the gold market at ' + money(price) + ' each',
    context.now,
    id,
  );
  return ok('Listed ' + gold(quantity) + ' at ' + money(price) + ' each.');
};

const buyGold: Action = async (context, args) => {
  const player = context.state;
  const quantity = integer(args.n);
  const id = stringArg(args.id, 40);
  if (!(quantity > 0)) return no('Enter how much gold.');
  const listing = await context.transaction.get<GoldListing>('goldmkt', id, { lock: true });
  if (!listing || !(listing.n > 0)) return no('That gold is gone.');
  if (listing.sid === context.uid) return no('That is your own listing.');
  if (listing.n < quantity) return no('Only ' + gold(listing.n) + ' left.');
  const total = listing.p * quantity;
  if (player.cash < total) return no('You cannot afford that.');
  const seller = await context.loadPlayer(listing.sid);
  const fee = Math.floor(total * GOLD_FEE);
  const sellerPayment = total - fee;
  if (seller) {
    seller.cash += sellerPayment;
    seller.st.earned += sellerPayment;
    context.note(
      seller,
      'Sold ' +
        gold(quantity) +
        ' to ' +
        player.name +
        ': +' +
        money(sellerPayment) +
        ' (house cut ' +
        money(fee) +
        ').',
    );
    context.save(seller);
  }
  if (listing.n - quantity > 0)
    await context.transaction.put('goldmkt', id, { ...listing, n: listing.n - quantity });
  else await context.transaction.del('goldmkt', id);
  context.invalidate('goldmkt');
  player.cash -= total;
  player.gold = (player.gold || 0) + quantity;
  const x =
    player.name + ' bought ' + gold(quantity) + ' from ' + listing.sn + ' for ' + money(total);
  const tradeId = await recordTrade(context, 'gold', x, [
    {
      from: context.uid,
      fn: player.name,
      to: listing.sid,
      tn: listing.sn,
      paid: total,
      got: seller ? sellerPayment : 0,
    },
    { from: listing.sid, fn: listing.sn, to: context.uid, tn: player.name, gold: quantity },
  ]);
  await logGold(
    context.transaction,
    context.uid,
    quantity,
    player.gold,
    'Bought from ' + listing.sn + ' for ' + money(total),
    context.now,
    tradeId,
  );
  return ok('Bought ' + gold(quantity) + ' for ' + money(total) + '.');
};

const withdrawGoldListing: Action = async (context, args) => {
  const id = stringArg(args.id, 40);
  const listing = await context.transaction.get<GoldListing>('goldmkt', id, { lock: true });
  if (!listing) return no('Already sold.');
  if (listing.sid !== context.uid) return no('Not your listing.');
  await context.transaction.del('goldmkt', id);
  context.invalidate('goldmkt');
  context.state.gold = (context.state.gold || 0) + listing.n;
  await logGold(
    context.transaction,
    context.uid,
    listing.n,
    context.state.gold,
    'Pulled a gold market listing',
    context.now,
    id,
  );
  return ok('Pulled the listing. ' + gold(listing.n) + ' is back with you.');
};

export const goldActions = {
  shop,
  title,
  glist: listGold,
  gbuy: buyGold,
  gunlist: withdrawGoldListing,
};
