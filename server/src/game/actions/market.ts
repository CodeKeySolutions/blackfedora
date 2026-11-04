import type { Listing, Order } from '../../../../shared/src/index.ts';
import { clamp, FEE, label, ln, money, RAW, REC, skey } from '../../../../shared/src/index.ts';
import type { Action } from '../action.ts';
import { addItem, no, ok, takeAny, takeKey } from '../context.ts';
import { recordTrade } from '../ledger.ts';
import type { Move } from '../ledger.ts';
import { integer, stringArg } from './helpers.ts';

const MAX_LISTINGS = 25;

const MAX_ORDERS = 10;

const listItems: Action = async (context, args) => {
  const player = context.state;
  const quantity = integer(args.n);
  const price = integer(args.price);
  if (!(quantity > 0) || !(price > 0)) return no('Enter a quantity and a price.');
  if (price > 10000000) return no('That price is not serious.');
  const stack = player.inv.find((x) => skey(x) === args.key);
  if (!stack || stack.n < quantity) return no('You do not hold that many.');
  const ownListings = await context.transaction.list('market', { where: { sid: context.uid } });
  if (ownListings.length >= MAX_LISTINGS)
    return no('You can only keep ' + MAX_LISTINGS + ' listings open.');
  const item = takeKey(player, args.key, quantity)!;
  const listing: Listing = {
    sid: context.uid,
    sn: player.name,
    k: item.k,
    q: item.q,
    m: item.m,
    mn: item.mn,
    u: item.u,
    n: quantity,
    p: price,
    ts: context.now,
  };
  await context.transaction.put('market', context.transaction.newId(), listing);
  context.invalidate('market');
  return ok('Listed ' + quantity + '× ' + label(item) + ' at ' + money(price) + ' each.');
};

const buyItems: Action = async (context, args) => {
  const player = context.state;
  const quantity = integer(args.qty);
  if (!(quantity > 0)) return no('Enter a quantity.');
  const listing = await context.transaction.get<Listing>('market', stringArg(args.id, 40), {
    lock: true,
  });
  if (!listing || !(listing.n > 0)) return no('That listing is gone.');
  if (listing.sid === context.uid) return no('That is your own listing.');
  if (listing.n < quantity) return no('Only ' + listing.n + ' left.');
  const total = listing.p * quantity;
  if (player.cash < total) return no('You cannot afford that.');
  const seller = await context.loadPlayer(listing.sid);
  const fee = Math.floor(total * FEE);
  const sellerPayment = total - fee;
  if (seller) {
    seller.cash += sellerPayment;
    seller.st.sold += quantity;
    seller.st.earned += sellerPayment;
    context.note(
      seller,
      'Sold ' +
        quantity +
        '× ' +
        label(listing) +
        ' to ' +
        player.name +
        ': +' +
        money(sellerPayment) +
        ' (cut ' +
        money(fee) +
        ').',
    );
    context.save(seller);
  }
  if (listing.n - quantity > 0)
    await context.transaction.put('market', args.id, { ...listing, n: listing.n - quantity });
  else await context.transaction.del('market', args.id);
  context.invalidate('market');
  player.cash -= total;
  addItem(player, listing.k, listing.q, listing.m, listing.mn, quantity, listing.u);
  await recordTrade(
    context,
    'buy',
    player.name +
      ' bought ' +
      quantity +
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
        got: seller ? sellerPayment : 0,
      },
      {
        from: listing.sid,
        fn: listing.sn,
        to: context.uid,
        tn: player.name,
        item: {
          k: listing.k,
          q: listing.q,
          m: listing.m,
          mn: listing.mn,
          u: listing.u,
          n: quantity,
        },
      },
    ],
  );
  await context.feed(
    'sale',
    player.name +
      ' bought ' +
      quantity +
      '× ' +
      label(listing) +
      (listing.m ? ' (made by ' + listing.mn + ')' : '') +
      ' from ' +
      listing.sn +
      ' for ' +
      money(total) +
      '.',
  );
  return ok('Bought ' + quantity + '× ' + label(listing) + ' for ' + money(total) + '.');
};

const withdrawListing: Action = async (context, args) => {
  const listing = await context.transaction.get<Listing>('market', stringArg(args.id, 40), {
    lock: true,
  });
  if (!listing) return no('Already sold.');
  if (listing.sid !== context.uid) return no('Not your listing.');
  await context.transaction.del('market', args.id);
  context.invalidate('market');
  addItem(context.state, listing.k, listing.q, listing.m, listing.mn, listing.n, listing.u);
  return ok('Pulled the listing. Items are back in your stash.');
};

const placeOrder: Action = async (context, args) => {
  const player = context.state;
  const kind = stringArg(args.k, 20);
  const quantity = integer(args.n);
  const price = integer(args.price);
  const minQ = clamp(integer(args.minQ), 0, 99);
  if (!(RAW[kind] || REC[kind])) return no('Pick an item.');
  if (!(quantity > 0) || !(price > 0)) return no('Enter a quantity and a price.');
  if (price > 10000000) return no('That price is not serious.');
  if (
    (await context.transaction.list('orders', { where: { rid: context.uid } })).length >= MAX_ORDERS
  )
    return no('You can keep ' + MAX_ORDERS + ' requests open.');
  const total = quantity * price;
  if (player.cash < total) return no('You need ' + money(total) + ' to escrow.');
  player.cash -= total;
  const order: Order = {
    rid: context.uid,
    rn: player.name,
    k: kind,
    mq: RAW[kind] ? 0 : minQ,
    n: quantity,
    p: price,
    ts: context.now,
  };
  await context.transaction.put('orders', context.transaction.newId(), order);
  context.invalidate('orders');
  await context.feed(
    'order',
    player.name +
      ' wants ' +
      quantity +
      '× ' +
      ln(kind) +
      (order.mq ? ' Q' + order.mq + '+' : '') +
      ' at ' +
      money(price) +
      ' each.',
  );
  return ok('Request posted. ' + money(total) + ' held in escrow.');
};

const fillOrder: Action = async (context, args) => {
  const player = context.state;
  let quantity = integer(args.n);
  const id = stringArg(args.id, 40);
  const order = await context.transaction.get<Order>('orders', id, { lock: true });
  if (!order || !(order.n > 0)) return no('That request is gone.');
  if (order.rid === context.uid) return no('That is your own request.');
  if (!(quantity > 0)) return no('Enter a quantity.');
  quantity = Math.min(quantity, order.n);
  const items = takeAny(player, order.k, quantity, order.mq || 0);
  if (!items)
    return no(
      'You need ' +
        quantity +
        '× ' +
        ln(order.k) +
        (order.mq ? ' of Q' + order.mq + ' or better' : '') +
        '.',
    );
  const buyer = await context.loadPlayer(order.rid);
  const recipient = buyer ?? player;
  for (const item of items) {
    addItem(recipient, item.k, item.q, item.m, item.mn, item.n, item.u);
  }
  if (buyer) {
    context.note(buyer, 'Delivered by ' + player.name + ': ' + quantity + '× ' + ln(order.k) + '.');
    context.save(buyer);
  }
  if (order.n - quantity > 0)
    await context.transaction.put('orders', id, { ...order, n: order.n - quantity });
  else await context.transaction.del('orders', id);
  context.invalidate('orders');
  const payment = order.p * quantity;
  const fee = Math.floor(payment * 0.03);
  player.cash += payment - fee;
  player.st.sold += quantity;
  player.st.earned += payment - fee;
  // Record the escrow payment and each delivered stack using the ledger's contract.
  const moves: Move[] = [
    {
      from: order.rid,
      fn: order.rn,
      to: context.uid,
      tn: player.name,
      paid: payment,
      got: payment - fee,
    },
  ];
  if (buyer) {
    for (const item of items) {
      moves.push({
        from: context.uid,
        fn: player.name,
        to: order.rid,
        tn: order.rn,
        item,
      });
    }
  }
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
      money(payment),
    moves,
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
      money(payment) +
      '.',
  );
  return ok(
    'Delivered ' + quantity + '× ' + ln(order.k) + ' for ' + money(payment - fee) + ' (3% cut).',
  );
};

const cancelOrder: Action = async (context, args) => {
  const id = stringArg(args.id, 40);
  const order = await context.transaction.get<Order>('orders', id, { lock: true });
  if (!order || !(order.n > 0)) return no('Already filled.');
  if (order.rid !== context.uid) return no('Not your request.');
  await context.transaction.del('orders', id);
  context.invalidate('orders');
  context.state.cash += order.n * order.p;
  return ok('Request cancelled. ' + money(order.n * order.p) + ' refunded.');
};

export const marketActions = {
  list: listItems,
  buy: buyItems,
  unlist: withdrawListing,
  order: placeOrder,
  fill: fillOrder,
  uncancel: cancelOrder,
};
