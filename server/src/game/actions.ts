import { createActionRegistry } from './action.ts';
// Every rule of the game. Each action runs on the server, inside one store transaction, so cross-player
// effects (a sale, a mugging, a bounty, street tax) apply directly and atomically. No client is trusted.
import {
  REC,
  RAW,
  DIST,
  CRIMES,
  USE,
  CD,
  TR,
  MAXEN,
  MAXNE,
  FEE,
  MIN,
  SEC,
  HOUR,
  DAY,
  lvl,
  maxHp,
  skLvl,
  gv,
  guard,
  qm,
  count,
  ln,
  label,
  skey,
  fmtDur,
  money,
  clamp,
  slug,
  pawnPrice,
  statusOf,
  crimeBlock,
  crimeP,
  turfOwner,
  cleanArt,
  STORE_ITEMS,
  TITLES,
  GOLD_FEE,
  GOLD_HOLD,
  sellableGold,
  heldGold,
} from '../../../shared/src/index.ts';
import type {
  PlayerState,
  Listing,
  Order,
  Bounty,
  Family,
  Roster,
  GoldListing,
} from '../../../shared/src/index.ts';
import { GameContext, ok, no, addItem, takeKey, takeAny } from './context.ts';
import { recordTrade } from './ledger.ts';
import { logGold, spendGold } from '../payments.ts';
import { isActive, sanctionsOf } from '../moderation.ts';
import { blockedName, cleanChat, filterSettings } from '../filter.ts';
import type { Result } from '../../../shared/src/index.ts';

type ActionArgs = Record<string, any>;
export type Action = (context: GameContext, action: ActionArgs) => Promise<Result>;

const int = (value: unknown) => Math.floor(Number(value) || 0);
const str = (value: unknown, maxLength = 200) =>
  String(value == null ? '' : value).slice(0, maxLength);

function wear(
  context: GameContext,
  player: PlayerState,
  slot: 'weapon' | 'armor' | 'style' | 'tool',
) {
  const item = player.eq[slot];
  if (!item) return;
  item.u--;
  if (item.u <= 0) {
    context.note(player, 'Your ' + ln(item.k) + ' fell apart.');
    player.eq[slot] = null;
  }
}

function preflight(context: GameContext, mustBeFree: boolean): Result | null {
  const status = statusOf(context.state, context.now);
  if (status.jail)
    return no('You are in jail for ' + fmtDur(context.state.jail - context.now) + '.');
  if (mustBeFree && status.hosp)
    return no('You are in hospital for ' + fmtDur(context.state.hosp - context.now) + '.');
  return null;
}

/** Street tax: outsiders pay 8% to whichever family holds the district (paid straight to its Don); the holders get +10%. */
async function settle(context: GameContext, grossAmount: number, districtId: string) {
  const world = await context.world(),
    turf = turfOwner(world, districtId, context.now),
    family = await context.familyOf(context.uid);
  let cash = grossAmount,
    tax = 0;
  if (turf) {
    if (family && family === turf.fid) cash = Math.round(grossAmount * 1.1);
    else {
      const donId = world.fams[turf.fid].don;
      const donPlayer = donId !== context.uid ? await context.loadPlayer(donId) : undefined;
      if (donPlayer) {
        tax = Math.round(grossAmount * 0.08);
        cash = grossAmount - tax;
        donPlayer.cash += tax;
        donPlayer.st.earned += tax;
        context.save(donPlayer);
      }
    }
  }
  return { cash, tax };
}

/* ---------------- streets ---------------- */
const hustle: Action = async (context, action) => {
  const player = context.state,
    preflightError = preflight(context, false);
  if (preflightError) return preflightError;
  const districtId = str(action.d, 20),
    district = DIST[districtId];
  if (!district) return no('Unknown district.');
  if (player.en < 5) return no('You need 5 energy.');
  player.en -= 5;
  player.dist = districtId;
  const totalDropWeight = district.drops.reduce((total, drop) => total + drop[1], 0),
    collectedItems: Record<string, number> = {};
  const dropCount = 2 + (context.random() < 0.5 ? 1 : 0) + Math.floor(lvl(player) / 10);
  for (let index = 0; index < dropCount; index++) {
    let remainingWeight = context.random() * totalDropWeight,
      selectedItem = district.drops[0][0];
    for (const [itemKey, weight] of district.drops) {
      if (remainingWeight < weight) {
        selectedItem = itemKey;
        break;
      }
      remainingWeight -= weight;
    }
    collectedItems[selectedItem] = (collectedItems[selectedItem] || 0) + 1;
  }
  for (const [itemKey, quantity] of Object.entries(collectedItems))
    addItem(player, itemKey, 0, '', '', quantity, 0);
  const payout = await settle(context, context.randomInt(8, 22) + lvl(player), districtId);
  player.cash += payout.cash;
  player.st.earned += payout.cash;
  player.xp += 2;
  await context.addTurf(districtId, 2);
  const itemSummary = Object.entries(collectedItems)
    .map(([itemKey, quantity]) => quantity + '× ' + ln(itemKey))
    .join(', ');
  return ok(
    'Worked ' +
      district.n +
      ': ' +
      itemSummary +
      ' and ' +
      money(payout.cash) +
      (payout.tax ? ' (street tax ' + money(payout.tax) + ')' : '') +
      '.',
  );
};

const crime: Action = async (context, action) => {
  const player = context.state,
    crimeInfo = CRIMES.find((candidate) => candidate.id === action.id);
  if (!crimeInfo) return no('Unknown job.');
  const preflightError = preflight(context, true);
  if (preflightError) return preflightError;
  const districtId = DIST[action.d] ? String(action.d) : player.dist;
  const requirement = crimeBlock(player, crimeInfo);
  if (requirement) return no('Requires: ' + requirement + '.');
  if (player.ne < crimeInfo.ne) return no('You need ' + crimeInfo.ne + ' nerve.');
  const world = await context.world(),
    familyId = await context.familyOf(context.uid),
    successChance = crimeP(player, world, familyId, crimeInfo, districtId, context.now);
  player.ne -= crimeInfo.ne;
  let ingredientValue = 0;
  if (crimeInfo.need)
    for (const [itemKey, quantity] of Object.entries(crimeInfo.need))
      (takeAny(player, itemKey, quantity) || []).forEach((itemStack) => {
        ingredientValue += itemStack.n * REC[itemKey].v * qm(itemStack.q) * (crimeInfo.mult || 1);
      });
  player.heat = Math.min(100, player.heat + crimeInfo.heat);
  player.st.crimes++;
  player.dist = districtId;
  wear(context, player, 'style');
  if (crimeInfo.gear && crimeInfo.gear.weapon) wear(context, player, 'weapon');
  if (crimeInfo.tool) wear(context, player, 'tool');
  if (context.random() < successChance) {
    const grossPayout = Math.round(
        (context.randomInt(crimeInfo.cash[0], crimeInfo.cash[1]) + ingredientValue) *
          (1 + 0.01 * (lvl(player) - 1)),
      ),
      payout = await settle(context, grossPayout, districtId);
    player.cash += payout.cash;
    player.st.earned += payout.cash;
    player.xp += crimeInfo.xp;
    await context.addTurf(districtId, crimeInfo.ne * 1.2);
    if (payout.cash >= 1000)
      await context.feed(
        'heist',
        player.name +
          ' pulled off "' +
          crimeInfo.n +
          '" in ' +
          DIST[districtId].n +
          ' for ' +
          money(payout.cash) +
          '.',
      );
    return ok(
      'Success: ' +
        crimeInfo.n +
        '. You clear ' +
        money(payout.cash) +
        (payout.tax ? ' after ' + money(payout.tax) + ' street tax' : '') +
        '.',
    );
  }
  await context.addTurf(districtId, crimeInfo.ne * 0.4);
  player.xp += Math.ceil(crimeInfo.xp / 4);
  if (context.random() < 0.55 + player.heat / 250) {
    const jailMinutes = Math.round(
      context.randomInt(crimeInfo.jail[0], crimeInfo.jail[1]) * (1 + player.heat / 100),
    );
    player.jail = context.now + jailMinutes * MIN;
    if (crimeInfo.ne >= 6)
      await context.feed(
        'jail',
        player.name + ' was pinched on "' + crimeInfo.n + '" and got ' + jailMinutes + ' minutes.',
      );
    return no('Busted. ' + jailMinutes + ' minutes in the cells.');
  }
  const damage = context.randomInt(10, 30);
  player.hp -= damage;
  let resultMessage = 'Botched it and took ' + damage + ' in damage.';
  if (player.hp <= 0) {
    player.hp = Math.round(maxHp(player) * 0.2);
    player.hosp = context.now + context.randomInt(8, 16) * MIN;
    resultMessage =
      'Botched it and ended up in hospital for ' + fmtDur(player.hosp - context.now) + '.';
    await context.death(player, 'job', { x: crimeInfo.n });
  }
  return no(resultMessage);
};

/* ---------------- workshop & stash ---------------- */
const craft: Action = async (context, action) => {
  const player = context.state,
    batchCount = clamp(int(action.n) || 1, 1, 10),
    recipe = REC[action.r];
  if (!recipe) return no('Unknown recipe.');
  if (skLvl(player, recipe.t) < recipe.lvl)
    return no('Needs ' + TR[recipe.t] + ' level ' + recipe.lvl + '.');
  if (player.q.length >= 3) return no('Your bench is full. Three jobs at a time.');
  const energyCost = recipe.en * batchCount;
  if (player.en < energyCost) return no('Needs ' + energyCost + ' energy.');
  for (const [itemKey, quantity] of Object.entries(recipe.in))
    if (count(player, itemKey) < quantity * batchCount)
      return no('Missing ' + quantity * batchCount + '× ' + ln(itemKey) + '.');
  const ingredientQualities: number[] = [];
  for (const [itemKey, quantity] of Object.entries(recipe.in)) {
    const consumedItems = takeAny(player, itemKey, quantity * batchCount)!;
    if (REC[itemKey])
      consumedItems.forEach((itemStack) => {
        for (let index = 0; index < itemStack.n; index++) ingredientQualities.push(itemStack.q);
      });
  }
  const qualityBonus = ingredientQualities.length
    ? (ingredientQualities.reduce((total, quality) => total + quality, 0) /
        ingredientQualities.length -
        50) *
      0.25
    : 0;
  player.en -= energyCost;
  player.q.push({
    r: action.r,
    n: batchCount,
    done: context.now + recipe.sec * batchCount * (batchCount > 1 ? 0.85 : 1) * SEC,
    b: qualityBonus,
  });
  return ok('Started ' + batchCount + '× ' + recipe.n + '.');
};

const equip: Action = async (context, action) => {
  const player = context.state,
    inventoryItem = player.inv.find((item) => skey(item) === action.key),
    recipe = inventoryItem && REC[inventoryItem.k];
  if (!recipe || !recipe.slot) return no('That cannot be equipped.');
  const previousEquipment = player.eq[recipe.slot],
    equippedItem = takeKey(player, action.key, 1)!;
  player.eq[recipe.slot] = {
    k: equippedItem.k,
    q: equippedItem.q,
    m: equippedItem.m,
    mn: equippedItem.mn,
    u: equippedItem.u,
  };
  if (previousEquipment)
    addItem(
      player,
      previousEquipment.k,
      previousEquipment.q,
      previousEquipment.m,
      previousEquipment.mn,
      1,
      previousEquipment.u,
    );
  return ok('Equipped ' + label(equippedItem) + '.');
};
const unequip: Action = async (context, action) => {
  const player = context.state,
    slot = action.slot as 'weapon',
    it = player.eq[slot];
  if (!it) return no('Nothing there.');
  addItem(player, it.k, it.q, it.m, it.mn, 1, it.u);
  player.eq[slot] = null;
  return ok('Put it back in your stash.');
};
const use: Action = async (context, action) => {
  const player = context.state,
    now = context.now,
    inventoryItem = player.inv.find((item) => skey(item) === action.key);
  if (!inventoryItem) return no('Item not found.');
  const effect = USE[inventoryItem.k];
  if (!effect) return no('That is not something you can use.');
  if (effect.cd && (player.cd[effect.cd] || 0) > now)
    return no('Wait ' + fmtDur(player.cd[effect.cd] - now) + ' before another.');
  if (effect.jail && player.jail <= now) return no('You are not in jail.');
  if (effect.hosp && player.hosp <= now) return no('You are not in hospital.');
  const qualityMultiplier = qm(inventoryItem.q),
    parts: string[] = [];
  takeKey(player, action.key, 1);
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
  return ok('Used ' + label(inventoryItem) + ': ' + parts.join(', ') + '.');
};
const pawn: Action = async (context, action) => {
  const player = context.state,
    n = int(action.n),
    inventoryItem = player.inv.find((item) => skey(item) === action.key);
  if (!inventoryItem || !(n > 0) || inventoryItem.n < n) return no('You do not hold that many.');
  const salePrice = pawnPrice(inventoryItem) * n;
  takeKey(player, action.key, n);
  player.cash += salePrice;
  return ok('The pawnbroker pays ' + money(salePrice) + '.');
};

/* ---------------- market ---------------- */
const MAX_LISTINGS = 25,
  MAX_ORDERS = 10;

const list: Action = async (context, action) => {
  const player = context.state,
    n = int(action.n),
    price = int(action.price);
  if (!(n > 0) || !(price > 0)) return no('Enter a quantity and a price.');
  if (price > 10000000) return no('That price is not serious.');
  const inventoryItem = player.inv.find((item) => skey(item) === action.key);
  if (!inventoryItem || inventoryItem.n < n) return no('You do not hold that many.');
  const mine = await context.transaction.list('market', { where: { sid: context.uid } });
  if (mine.length >= MAX_LISTINGS)
    return no('You can only keep ' + MAX_LISTINGS + ' listings open.');
  const it = takeKey(player, action.key, n)!;
  const doc: Listing = {
    sid: context.uid,
    sn: player.name,
    k: it.k,
    q: it.q,
    m: it.m,
    mn: it.mn,
    u: it.u,
    n,
    p: price,
    ts: context.now,
  };
  await context.transaction.put('market', context.transaction.newId(), doc);
  context.invalidate('market');
  return ok('Listed ' + n + '× ' + label(it) + ' at ' + money(price) + ' each.');
};
const buy: Action = async (context, action) => {
  const player = context.state,
    qty = int(action.qty);
  if (!(qty > 0)) return no('Enter a quantity.');
  const listing = await context.transaction.get<Listing>('market', str(action.id, 40), {
    lock: true,
  });
  if (!listing || !(listing.n > 0)) return no('That listing is gone.');
  if (listing.sid === context.uid) return no('That is your own listing.');
  if (listing.n < qty) return no('Only ' + listing.n + ' left.');
  const total = listing.p * qty;
  if (player.cash < total) return no('You cannot afford that.');
  const seller = await context.loadPlayer(listing.sid);
  const fee = Math.floor(total * FEE),
    net = total - fee;
  if (seller) {
    seller.cash += net;
    seller.st.sold += qty;
    seller.st.earned += net;
    context.note(
      seller,
      'Sold ' +
        qty +
        '× ' +
        label(listing) +
        ' to ' +
        player.name +
        ': +' +
        money(net) +
        ' (cut ' +
        money(fee) +
        ').',
    );
    context.save(seller);
  }
  if (listing.n - qty > 0)
    await context.transaction.put('market', action.id, { ...listing, n: listing.n - qty });
  else await context.transaction.del('market', action.id);
  context.invalidate('market');
  player.cash -= total;
  addItem(player, listing.k, listing.q, listing.m, listing.mn, qty, listing.u);
  await recordTrade(
    context,
    'buy',
    player.name +
      ' bought ' +
      qty +
      '× ' +
      label(listing) +
      ' from ' +
      listing.sn +
      ' for ' +
      money(total),
    [
      {
        from: context.uid,
        fn: player.name,
        to: listing.sid,
        tn: listing.sn,
        paid: total,
        got: seller ? net : 0,
      },
      {
        from: listing.sid,
        fn: listing.sn,
        to: context.uid,
        tn: player.name,
        item: { k: listing.k, q: listing.q, m: listing.m, mn: listing.mn, u: listing.u, n: qty },
      },
    ],
  );
  await context.feed(
    'sale',
    player.name +
      ' bought ' +
      qty +
      '× ' +
      label(listing) +
      (listing.m ? ' (made by ' + listing.mn + ')' : '') +
      ' from ' +
      listing.sn +
      ' for ' +
      money(total) +
      '.',
  );
  return ok('Bought ' + qty + '× ' + label(listing) + ' for ' + money(total) + '.');
};
const unlist: Action = async (context, action) => {
  const listing = await context.transaction.get<Listing>('market', str(action.id, 40), {
    lock: true,
  });
  if (!listing) return no('Already sold.');
  if (listing.sid !== context.uid) return no('Not your listing.');
  await context.transaction.del('market', action.id);
  context.invalidate('market');
  addItem(context.state, listing.k, listing.q, listing.m, listing.mn, listing.n, listing.u);
  return ok('Pulled the listing. Items are back in your stash.');
};
const order: Action = async (context, action) => {
  const player = context.state,
    k = str(action.k, 20),
    n = int(action.n),
    price = int(action.price),
    minQ = clamp(int(action.minQ), 0, 99);
  if (!(RAW[k] || REC[k])) return no('Pick an item.');
  if (!(n > 0) || !(price > 0)) return no('Enter a quantity and a price.');
  if (price > 10000000) return no('That price is not serious.');
  if (
    (await context.transaction.list('orders', { where: { rid: context.uid } })).length >= MAX_ORDERS
  )
    return no('You can keep ' + MAX_ORDERS + ' requests open.');
  const total = n * price;
  if (player.cash < total) return no('You need ' + money(total) + ' to escrow.');
  player.cash -= total;
  const doc: Order = {
    rid: context.uid,
    rn: player.name,
    k,
    mq: RAW[k] ? 0 : minQ,
    n,
    p: price,
    ts: context.now,
  };
  await context.transaction.put('orders', context.transaction.newId(), doc);
  context.invalidate('orders');
  await context.feed(
    'order',
    player.name +
      ' wants ' +
      n +
      '× ' +
      ln(k) +
      (doc.mq ? ' Q' + doc.mq + '+' : '') +
      ' at ' +
      money(price) +
      ' each.',
  );
  return ok('Request posted. ' + money(total) + ' held in escrow.');
};
const fill: Action = async (context, action) => {
  const player = context.state;
  let quantity = int(action.n);
  const id = str(action.id, 40),
    order = await context.transaction.get<Order>('orders', id, { lock: true });
  if (!order || !(order.n > 0)) return no('That request is gone.');
  if (order.rid === context.uid) return no('That is your own request.');
  if (!(quantity > 0)) return no('Enter a quantity.');
  quantity = Math.min(quantity, order.n);
  const taken = takeAny(player, order.k, quantity, order.mq || 0);
  if (!taken)
    return no(
      'You need ' +
        quantity +
        '× ' +
        ln(order.k) +
        (order.mq ? ' of Q' + order.mq + ' or better' : '') +
        '.',
    );
  const buyer = await context.loadPlayer(order.rid);
  if (buyer) {
    taken.forEach((itemStack) =>
      addItem(buyer, itemStack.k, itemStack.q, itemStack.m, itemStack.mn, itemStack.n, itemStack.u),
    );
    context.note(buyer, 'Delivered by ' + player.name + ': ' + quantity + '× ' + ln(order.k) + '.');
    context.save(buyer);
  } else
    taken.forEach((itemStack) =>
      addItem(
        player,
        itemStack.k,
        itemStack.q,
        itemStack.m,
        itemStack.mn,
        itemStack.n,
        itemStack.u,
      ),
    );
  if (order.n - quantity > 0)
    await context.transaction.put('orders', id, { ...order, n: order.n - quantity });
  else await context.transaction.del('orders', id);
  context.invalidate('orders');
  const totalPayment = order.p * quantity,
    fee = Math.floor(totalPayment * 0.03);
  player.cash += totalPayment - fee;
  player.st.sold += quantity;
  player.st.earned += totalPayment - fee;
  await recordTrade(
    context,
    'fill',
    player.name +
      ' delivered ' +
      quantity +
      '× ' +
      ln(order.k) +
      ' to ' +
      order.rn +
      ' for ' +
      money(totalPayment),
    [
      {
        from: order.rid,
        fn: order.rn,
        to: context.uid,
        tn: player.name,
        paid: totalPayment,
        got: totalPayment - fee,
      },
      ...(buyer
        ? taken.map((itemStack) => ({
            from: context.uid,
            fn: player.name,
            to: order.rid,
            tn: order.rn,
            item: itemStack,
          }))
        : []),
    ],
  );
  await context.feed(
    'order',
    player.name +
      ' delivered ' +
      quantity +
      '× ' +
      ln(order.k) +
      ' to ' +
      order.rn +
      ' for ' +
      money(totalPayment) +
      '.',
  );
  return ok(
    'Delivered ' +
      quantity +
      '× ' +
      ln(order.k) +
      ' for ' +
      money(totalPayment - fee) +
      ' (3% cut).',
  );
};
const uncancel: Action = async (context, action) => {
  const id = str(action.id, 40),
    order = await context.transaction.get<Order>('orders', id, { lock: true });
  if (!order || !(order.n > 0)) return no('Already filled.');
  if (order.rid !== context.uid) return no('Not your request.');
  await context.transaction.del('orders', id);
  context.invalidate('orders');
  context.state.cash += order.n * order.p;
  return ok('Request cancelled. ' + money(order.n * order.p) + ' refunded.');
};
const send: Action = async (context, action) => {
  const player = context.state,
    quantity = int(action.n),
    recipientId = str(action.to, 40);
  if (recipientId === context.uid) return no('Pick another player.');
  const targetPlayer = await context.loadPlayer(recipientId);
  if (!targetPlayer) return no('Pick another player.');
  const inventoryItem = player.inv.find((item) => skey(item) === action.key);
  if (!inventoryItem || !(quantity > 0) || inventoryItem.n < quantity)
    return no('You do not hold that many.');
  const transferredItem = takeKey(player, action.key, quantity)!;
  addItem(
    targetPlayer,
    transferredItem.k,
    transferredItem.q,
    transferredItem.m,
    transferredItem.mn,
    transferredItem.n,
    transferredItem.u,
  );
  context.note(
    targetPlayer,
    player.name +
      ' sent you ' +
      quantity +
      '× ' +
      ln(transferredItem.k) +
      (transferredItem.q ? ' Q' + transferredItem.q : '') +
      '.',
  );
  context.save(targetPlayer);
  await recordTrade(
    context,
    'send',
    player.name + ' sent ' + quantity + '× ' + label(transferredItem) + ' to ' + targetPlayer.name,
    [
      {
        from: context.uid,
        fn: player.name,
        to: recipientId,
        tn: targetPlayer.name,
        item: transferredItem,
      },
    ],
  );
  return ok('Sent ' + quantity + '× ' + label(transferredItem) + ' to ' + targetPlayer.name + '.');
};

/* ---------------- pvp ---------------- */
async function claimBounties(context: GameContext, targetId: string): Promise<number> {
  let totalBounty = 0;
  for (const bountyRecord of await context.transaction.list<Bounty>('bounties', {
    where: { tid: targetId },
  })) {
    if (bountyRecord.doc.pid === context.uid || !(bountyRecord.doc.amt > 0)) continue;
    await context.transaction.del('bounties', bountyRecord.id);
    totalBounty += bountyRecord.doc.amt;
    await recordTrade(
      context,
      'bounty',
      context.state.name +
        ' collected ' +
        bountyRecord.doc.pn +
        "'s " +
        money(bountyRecord.doc.amt) +
        ' bounty on ' +
        bountyRecord.doc.tn,
      [
        {
          from: bountyRecord.doc.pid,
          fn: bountyRecord.doc.pn,
          to: context.uid,
          tn: context.state.name,
          paid: bountyRecord.doc.amt,
          got: bountyRecord.doc.amt,
        },
      ],
    );
  }
  if (totalBounty) {
    context.invalidate('bounties');
    context.state.cash += totalBounty;
    context.state.st.earned += totalBounty;
    await context.feed(
      'bounty',
      context.state.name + ' collected a ' + money(totalBounty) + ' bounty.',
    );
  }
  return totalBounty;
}
const mug: Action = async (context, action) => {
  const player = context.state,
    targetId = str(action.tid, 40),
    currentTime = context.now,
    preflightError = preflight(context, true);
  if (preflightError) return preflightError;
  if (targetId === context.uid) return no('Pick another player.');
  const targetPlayer = await context.loadPlayer(targetId);
  if (!targetPlayer) return no('Pick another player.');
  if (player.en < 10) return no('You need 10 energy.');
  if (currentTime - targetPlayer.created < 2 * HOUR)
    return no(targetPlayer.name + ' just arrived. New faces are left alone for two hours.');
  const familyId = await context.familyOf(context.uid);
  if (familyId && (await context.familyOf(targetId)) === familyId)
    return no('You do not mug your own family.');
  if (player.lastHit[targetId] && currentTime - player.lastHit[targetId] < 30 * MIN)
    return no('You already worked ' + targetPlayer.name + ' over recently.');
  if (targetPlayer.hosp > currentTime)
    return no(
      targetPlayer.name +
        ' is laid up in hospital for another ' +
        fmtDur(targetPlayer.hosp - currentTime) +
        '.',
    );
  if (targetPlayer.jail > currentTime) return no(targetPlayer.name + ' is in jail.');
  player.en -= 10;
  const attackPower =
    (25 + 5 * lvl(player) + gv(player, 'weapon', 'pow') + 0.5 * gv(player, 'style', 'chm')) *
    (0.75 + 0.5 * context.random());
  const defensePower =
    (25 + 5 * lvl(targetPlayer) + guard(targetPlayer)) * (0.75 + 0.5 * context.random());
  const weapon = player.eq.weapon,
    weaponLabel = weapon
      ? ln(weapon.k) +
        ' Q' +
        weapon.q +
        (weapon.m && weapon.m !== context.uid ? ' made by ' + weapon.mn : '')
      : 'bare fists';
  wear(context, player, 'weapon');
  player.lastHit[targetId] = currentTime;
  const wonFight = attackPower > defensePower;
  let additionalReward = '';
  if (wonFight) {
    const exposedCash = Math.max(0, targetPlayer.cash),
      lootAmount =
        exposedCash < 20
          ? 0
          : Math.min(
              Math.floor(exposedCash * (0.15 + 0.15 * context.random())),
              300 + 400 * lvl(player),
            );
    player.cash += lootAmount;
    player.st.earned += lootAmount;
    player.st.wins++;
    player.xp += 12;
    player.heat = Math.min(100, player.heat + 12);
    targetPlayer.cash -= lootAmount;
    targetPlayer.st.mugged++;
    targetPlayer.hosp = Math.max(
      targetPlayer.hosp,
      currentTime + context.randomInt(8, 20) * 60 * SEC,
    );
    targetPlayer.hp = Math.min(targetPlayer.hp, Math.round(maxHp(targetPlayer) * 0.25));
    wear(context, targetPlayer, 'armor');
    context.note(
      targetPlayer,
      player.name + ' mugged you for ' + money(lootAmount) + ' with ' + weaponLabel + '.',
    );
    context.save(targetPlayer);
    const bountyAmount = await claimBounties(context, targetId);
    if (bountyAmount) additionalReward = ' Plus a ' + money(bountyAmount) + ' bounty.';
    if (lootAmount)
      await recordTrade(
        context,
        'mug',
        player.name + ' mugged ' + targetPlayer.name + ' for ' + money(lootAmount),
        [
          {
            from: targetId,
            fn: targetPlayer.name,
            to: context.uid,
            tn: player.name,
            paid: lootAmount,
            got: lootAmount,
          },
        ],
      );
    await context.feed(
      'mug',
      player.name +
        ' mugged ' +
        targetPlayer.name +
        ' for ' +
        money(lootAmount) +
        ' using ' +
        weaponLabel +
        '.',
    );
    await context.death(targetPlayer, 'mug', {
      by: player,
      w: weapon ? ln(weapon.k) : 'bare fists',
    });
    return ok(
      'You roughed up ' +
        targetPlayer.name +
        ' and took ' +
        money(lootAmount) +
        '.' +
        additionalReward,
    );
  }
  player.hosp = Math.max(player.hosp, currentTime + context.randomInt(6, 14) * MIN);
  player.hp = Math.min(player.hp, Math.round(maxHp(player) * 0.3));
  player.xp += 3;
  targetPlayer.xp += 5;
  context.note(targetPlayer, player.name + ' tried to mug you and got the worst of it.');
  context.save(targetPlayer);
  await context.feed(
    'mug',
    player.name + ' tried to mug ' + targetPlayer.name + ' and was beaten back.',
  );
  await context.death(player, 'fight', { by: targetPlayer });
  return no(
    targetPlayer.name +
      ' got the better of you. You are hospitalised for ' +
      fmtDur(player.hosp - currentTime) +
      '.',
  );
};
const bounty: Action = async (context, action) => {
  const player = context.state,
    tid = str(action.tid, 40),
    amt = int(action.amt),
    targetPlayer = await context.loadPlayer(tid);
  if (!targetPlayer || tid === context.uid) return no('Pick another player.');
  if (!(amt >= 500)) return no('Minimum bounty is $500.');
  if (amt > 100000000) return no('That bounty is not serious.');
  const cost = Math.ceil(amt * 1.1);
  if (player.cash < cost) return no('You need ' + money(cost) + ' (includes a 10% broker fee).');
  player.cash -= cost;
  await context.transaction.put('bounties', context.transaction.newId(), {
    tid,
    tn: targetPlayer.name,
    pid: context.uid,
    pn: player.name,
    amt,
    ts: context.now,
  } satisfies Bounty);
  context.invalidate('bounties');
  await context.feed(
    'bounty',
    player.name + ' put ' + money(amt) + ' on ' + targetPlayer.name + "'s head.",
  );
  return ok('Bounty posted on ' + targetPlayer.name + '.');
};
const uncbounty: Action = async (context, action) => {
  const id = str(action.id, 40),
    b = await context.transaction.get<Bounty>('bounties', id, { lock: true });
  if (!b || !(b.amt > 0)) return no('Already claimed.');
  if (b.pid !== context.uid) return no('Not your bounty.');
  await context.transaction.del('bounties', id);
  context.invalidate('bounties');
  context.state.cash += b.amt;
  return ok('Bounty withdrawn. ' + money(b.amt) + ' back (broker fee kept).');
};

/* ---------------- families ---------------- */
async function claimName(
  context: GameContext,
  coll: string,
  name: string,
  owner: string,
): Promise<boolean> {
  const key = slug(name),
    cur = await context.transaction.get<{ o: string }>(coll, key, { lock: true });
  if (cur && cur.o && cur.o !== owner) return false;
  await context.transaction.put(coll, key, { o: owner, n: name, ts: context.now });
  return true;
}
const fnew: Action = async (context, action) => {
  const player = context.state,
    name = str(action.name, 40).trim(),
    tag = str(action.tag, 10).trim().toUpperCase();
  if (await context.familyOf(context.uid)) return no('Leave your current family first.');
  if (lvl(player) < 3) return no('Reach level 3 first.');
  if (player.cash < 5000) return no('Founding a family costs $5,000.');
  if (!/^[A-Za-z0-9 '\-]{3,22}$/.test(name)) return no('Name: 3 to 22 letters, numbers or spaces.');
  if (!/^[A-Z0-9]{2,4}$/.test(tag)) return no('Tag: 2 to 4 letters or numbers.');
  if (Object.values(await context.families()).some((f) => f.tag === tag))
    return no('That tag is taken.');
  if (blockedName(name + ' ' + tag, await filterSettings(context.transaction)))
    return no('Pick a different family name or tag.');
  const fid = context.transaction.newId();
  if (!(await claimName(context, 'fnames', name, fid))) return no('That family name is taken.');
  await context.putFam(fid, {
    name,
    tag,
    don: context.uid,
    dn: player.name,
    ts: context.now,
    motto: '',
    crest: '',
  });
  await context.putRoster(fid + '_' + context.uid, {
    fid,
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
const fapply: Action = async (context, action) => {
  const fid = str(action.id, 40),
    f = (await context.families())[fid];
  if (await context.familyOf(context.uid)) return no('You already belong to a family.');
  if (!f) return no('No such family.');
  await context.putRoster(fid + '_' + context.uid, {
    fid,
    uid: context.uid,
    st: 'p',
    role: 'sol',
    ts: context.now,
    n: context.state.name,
  });
  return ok('Application sent to ' + f.dn + '.');
};
const fok: Action = async (context, action) => {
  const rid = str(action.id, 80),
    roster = await context.roster(),
    r = roster[rid],
    f = r && (await context.families())[r.fid];
  if (!f || f.don !== context.uid) return no('Only the Don decides.');
  if (await context.familyOf(r.uid)) {
    await context.delRoster(rid);
    return no(r.n + ' already joined another family.');
  }
  await context.putRoster(rid, { ...r, st: 'm', ts: context.now });
  await context.feed('family', r.n + ' was made a member of ' + f.name + '.');
  return ok(r.n + ' is in.');
};
const fkick: Action = async (context, action) => {
  const rid = str(action.id, 80),
    r = (await context.roster())[rid],
    f = r && (await context.families())[r.fid];
  if (!r || !f) return no('Gone already.');
  if (f.don !== context.uid && r.uid !== context.uid) return no('Only the Don can do that.');
  if (r.role === 'don') return no('Hand the family over first.');
  await context.delRoster(rid);
  return ok(r.uid === context.uid ? 'You left the family.' : r.n + ' is out.');
};
const fhand: Action = async (context, action) => {
  const roster = await context.roster(),
    rid = str(action.id, 80),
    r = roster[rid],
    f = r && (await context.families())[r.fid];
  if (!f || f.don !== context.uid || r.st !== 'm' || r.uid === context.uid)
    return no('Pick a member.');
  await context.putFam(r.fid, { ...f, don: r.uid, dn: r.n });
  await context.putRoster(r.fid + '_' + context.uid, {
    ...roster[r.fid + '_' + context.uid],
    role: 'cap',
  });
  await context.putRoster(rid, { ...r, role: 'don' });
  await context.feed('family', context.state.name + ' handed ' + f.name + ' to ' + r.n + '.');
  return ok(r.n + ' is the new Don.');
};
const fdis: Action = async (context) => {
  const fid = await context.familyOf(context.uid),
    f = (await context.families())[fid];
  if (!f || f.don !== context.uid) return no('Only the Don can close the books.');
  const roster = await context.roster();
  if (Object.values(roster).filter((r) => r.fid === fid && r.st === 'm').length > 1)
    return no('Remove the other members first.');
  for (const [id, r] of Object.entries(roster)) if (r.fid === fid) await context.delRoster(id);
  await context.delFam(fid);
  await context.transaction.del('fnames', slug(f.name));
  return ok('Family disbanded.');
};
const fmotto: Action = async (context, action) => {
  const fid = await context.familyOf(context.uid),
    f = (await context.families())[fid];
  if (!f || f.don !== context.uid) return no('Only the Don sets the motto.');
  const motto = str(action.text, 80);
  if (blockedName(motto, await filterSettings(context.transaction)))
    return no('Pick different words for the motto.');
  await context.putFam(fid, { ...f, motto });
  return ok('Motto updated.');
};

/* ---------------- art ---------------- */
const artuse: Action = async (context, action) => {
  const inner = cleanArt(action.inner);
  if (!inner) return no('That drawing could not be used.');
  if (action.kind === 'portrait') {
    context.state.art = inner;
    return ok('Portrait updated.');
  }
  const fid = await context.familyOf(context.uid),
    f = (await context.families())[fid];
  if (!f || f.don !== context.uid) return no('Only the Don sets the crest.');
  await context.putFam(fid, { ...f, crest: inner });
  return ok('Crest updated.');
};
const artclear: Action = async (context, action) => {
  if (action.kind === 'portrait') {
    context.state.art = '';
    return ok('Portrait removed.');
  }
  const fid = await context.familyOf(context.uid),
    f = (await context.families())[fid];
  if (!f || f.don !== context.uid) return no('Only the Don sets the crest.');
  await context.putFam(fid, { ...f, crest: '' });
  return ok('Crest removed.');
};

/* ---------------- services ---------------- */
const dep: Action = async (context, action) => {
  const player = context.state,
    x = int(action.a);
  if (!(x > 0) || x > player.cash) return no('Not that much cash on you.');
  const fee = Math.ceil(x * 0.02);
  player.cash -= x;
  player.bank += x - fee;
  return ok('Deposited ' + money(x - fee) + ' (handling ' + money(fee) + ').');
};
const wd: Action = async (context, action) => {
  const player = context.state,
    x = int(action.a);
  if (!(x > 0) || x > player.bank) return no('Not that much in the vault.');
  player.bank -= x;
  player.cash += x;
  return ok('Withdrew ' + money(x) + '. It is exposed to thieves now.');
};
const hospCost = (player: PlayerState, now: number) =>
  Math.ceil((player.hosp - now) / MIN) * (6 + lvl(player) * 2);
const bailCost = (player: PlayerState, now: number) =>
  Math.ceil((player.jail - now) / MIN) * (10 + lvl(player) * 3);
const clinic: Action = async (context) => {
  const player = context.state;
  if (player.hosp <= context.now) return no('You are not in hospital.');
  const cost = hospCost(player, context.now);
  if (player.cash < cost) return no('The clinic wants ' + money(cost) + '.');
  player.cash -= cost;
  player.hosp = 0;
  player.hp = Math.max(player.hp, Math.round(maxHp(player) * 0.5));
  return ok('Discharged for ' + money(cost) + '.');
};
const bail: Action = async (context) => {
  const player = context.state;
  if (player.jail <= context.now) return no('You are not in jail.');
  const cost = bailCost(player, context.now);
  if (player.cash < cost) return no('Bail is ' + money(cost) + '.');
  player.cash -= cost;
  player.jail = 0;
  return ok('Bail paid: ' + money(cost) + '.');
};
const chat: Action = async (context, action) => {
  const raw = str(action.text, 200).trim();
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
  const fid = await context.familyOf(context.uid),
    f = fid ? (await context.families())[fid] : undefined;
  await context.transaction.put('chat', context.transaction.newId(), {
    u: context.uid,
    n: context.state.name,
    t: f ? f.tag : '',
    x: cleaned.text,
    ts: context.now,
  });
  context.invalidate('chat');
  return ok('');
};

/* ---------------- reports and ignore ---------------- */
/** Flags a player, or one of their street-talk messages, for the staff. */
const report: Action = async (context, action) => {
  const why = str(action.why, 200).trim(),
    mid = str(action.mid, 60);
  let tid = str(action.tid, 60),
    text = '';
  if (mid) {
    const reportedMessage = await context.transaction.get<{ u: string; x: string }>('chat', mid);
    if (!reportedMessage) return no('That message is already gone.');
    tid = reportedMessage.u;
    text = reportedMessage.x;
  }
  if (!tid || tid === context.uid) return no('Pick someone else to report.');
  const targetPlayer = await context.transaction.get<{ name: string }>('pub', tid);
  if (!targetPlayer) return no('No such player.');
  if (why.length < 3) return no('Say briefly what happened.');
  if ((context.state.cd.report || 0) > context.now)
    return no('You just sent a report. Give the staff a moment.');
  const mine = await context.transaction.list<{ tid: string; mid: string }>('reports', {
    where: { by: context.uid, st: 'open' },
  });
  if (mine.some((r) => r.doc.tid === tid && r.doc.mid === mid))
    return no('You already reported that. The staff will look at it.');
  if (mine.length >= 10)
    return no('You have 10 open reports. Wait for the staff to work through them.');
  context.state.cd.report = context.now + 20_000;
  await context.transaction.put('reports', context.transaction.newId(), {
    by: context.uid,
    byn: context.state.name,
    tid,
    tn: targetPlayer.name,
    mid,
    text,
    why,
    st: 'open',
    ts: context.now,
  });
  return ok('Report sent to the staff. Thanks.');
};
/** Hides (or shows again) a player's street talk for this player only. */
const ignore: Action = async (context, action) => {
  const tid = str(action.tid, 60),
    on = !!action.on,
    player = context.state,
    list = player.ign || [];
  if (!tid || tid === context.uid) return no('Pick someone else.');
  const targetPlayer = await context.transaction.get<{ name: string }>('pub', tid);
  if (!targetPlayer) return no('No such player.');
  if (on && !list.includes(tid)) {
    if (list.length >= 200) return no('Your ignore list is full.');
    player.ign = [...list, tid];
  }
  if (!on) player.ign = list.filter((id) => id !== tid);
  return ok(
    on
      ? 'You will no longer see street talk from ' + targetPlayer.name + '.'
      : 'You can see ' + targetPlayer.name + "'s street talk again.",
  );
};

/* ---------------- store (gold) ---------------- */
const NAME_RE = /^[A-Za-z0-9 _'\-]{3,16}$/;
/** Spends gold on one store item. Gold only buys looks and conveniences (see STORE_ITEMS). */
const shop: Action = async (context, action) => {
  const player = context.state,
    id = str(action.id, 40),
    item = Object.hasOwn(STORE_ITEMS, id) ? STORE_ITEMS[id] : undefined;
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
    const newName = str(action.name, 16).trim(),
      oldKey = slug(player.name),
      newKey = slug(newName);
    if (!NAME_RE.test(newName)) return no('New alias: 3 to 16 letters, numbers or spaces.');
    if (newName === player.name) return no('That is already your name.');
    if (blockedName(newName, await filterSettings(context.transaction)))
      return no('Pick a different alias.');
    const held = await context.transaction.get<{ o: string }>('names', newKey, { lock: true });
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
const title: Action = async (context, action) => {
  const player = context.state,
    k = str(action.id, 40);
  if (!k) {
    player.title = '';
    return ok('Title hidden.');
  }
  if (!Object.hasOwn(TITLES, k) || !(player.perks || []).includes('t_' + k))
    return no('You do not own that title.');
  player.title = k;
  return ok('You are known as ' + TITLES[k] + '.');
};

/* ---------------- gold market ---------------- */
// Players sell gold to each other for cash. Gold bought with money is held for GOLD_HOLD first, so a stolen card
// cannot be turned into cash before the dispute arrives. Every sale goes into the trade history (staff can reverse it).
const MAX_GOLD_LISTINGS = 10;
const gold = (n: number) => n.toLocaleString('en-US') + ' gold';

const glist: Action = async (context, action) => {
  const player = context.state,
    n = int(action.n),
    price = int(action.price);
  if (!(n > 0) || !(price > 0)) return no('Enter how much gold and a price per gold.');
  if (player.gfz) return no('Gold selling is paused on your account while staff review a payment.');
  if (price > 10000000) return no('That price is not serious.');
  const free = sellableGold(player, context.now);
  if (n > free) {
    const held = Math.min(player.gold || 0, heldGold(player, context.now));
    return no(
      (free
        ? 'You can sell up to ' + gold(free) + ' right now.'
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
  player.gold = (player.gold || 0) - n;
  const id = context.transaction.newId();
  await context.transaction.put('goldmkt', id, {
    sid: context.uid,
    sn: player.name,
    n,
    p: price,
    ts: context.now,
  } satisfies GoldListing);
  context.invalidate('goldmkt');
  await logGold(
    context.transaction,
    context.uid,
    -n,
    player.gold,
    'Listed on the gold market at ' + money(price) + ' each',
    context.now,
    id,
  );
  return ok('Listed ' + gold(n) + ' at ' + money(price) + ' each.');
};
const gbuy: Action = async (context, action) => {
  const player = context.state,
    n = int(action.n),
    id = str(action.id, 40);
  if (!(n > 0)) return no('Enter how much gold.');
  const listing = await context.transaction.get<GoldListing>('goldmkt', id, { lock: true });
  if (!listing || !(listing.n > 0)) return no('That gold is gone.');
  if (listing.sid === context.uid) return no('That is your own listing.');
  if (listing.n < n) return no('Only ' + gold(listing.n) + ' left.');
  const total = listing.p * n;
  if (player.cash < total) return no('You cannot afford that.');
  const seller = await context.loadPlayer(listing.sid),
    fee = Math.floor(total * GOLD_FEE),
    net = total - fee;
  if (seller) {
    seller.cash += net;
    seller.st.earned += net;
    context.note(
      seller,
      'Sold ' +
        gold(n) +
        ' to ' +
        player.name +
        ': +' +
        money(net) +
        ' (house cut ' +
        money(fee) +
        ').',
    );
    context.save(seller);
  }
  if (listing.n - n > 0)
    await context.transaction.put('goldmkt', id, { ...listing, n: listing.n - n });
  else await context.transaction.del('goldmkt', id);
  context.invalidate('goldmkt');
  player.cash -= total;
  player.gold = (player.gold || 0) + n;
  const tradeDescription =
    player.name + ' bought ' + gold(n) + ' from ' + listing.sn + ' for ' + money(total);
  const tid = await recordTrade(context, 'gold', tradeDescription, [
    {
      from: context.uid,
      fn: player.name,
      to: listing.sid,
      tn: listing.sn,
      paid: total,
      got: seller ? net : 0,
    },
    { from: listing.sid, fn: listing.sn, to: context.uid, tn: player.name, gold: n },
  ]);
  await logGold(
    context.transaction,
    context.uid,
    n,
    player.gold,
    'Bought from ' + listing.sn + ' for ' + money(total),
    context.now,
    tid,
  );
  return ok('Bought ' + gold(n) + ' for ' + money(total) + '.');
};
const gunlist: Action = async (context, action) => {
  const id = str(action.id, 40),
    listing = await context.transaction.get<GoldListing>('goldmkt', id, { lock: true });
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

export const ACTIONS = createActionRegistry({
  hustle,
  crime,
  craft,
  equip,
  unequip,
  use,
  pawn,
  list,
  buy,
  unlist,
  order,
  fill,
  uncancel,
  send,
  mug,
  bounty,
  uncbounty,
  fnew,
  fapply,
  fok,
  fkick,
  fhand,
  fdis,
  fmotto,
  artuse,
  artclear,
  dep,
  wd,
  clinic,
  bail,
  chat,
  report,
  ignore,
  shop,
  title,
  glist,
  gbuy,
  gunlist,
});
export const COSTS = { hospCost, bailCost };
export { DAY, TR };
