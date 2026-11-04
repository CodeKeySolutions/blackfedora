import {
  crimeBlock,
  crimeP,
  CRIMES,
  DIST,
  fmtDur,
  ln,
  lvl,
  maxHp,
  MIN,
  money,
  qm,
  REC,
  turfOwner,
} from '../../../../shared/src/index.ts';
import type { Action } from '../action.ts';
import { addItem, GameContext, no, ok, takeAny } from '../context.ts';
import { checkAvailability, stringArg, wearEquipment } from './helpers.ts';

/** Street tax: outsiders pay 8% to whichever family holds the district (paid straight to its Don); the holders get +10%. */
async function settleDistrictIncome(context: GameContext, gross: number, districtId: string) {
  const world = await context.world();
  const owner = turfOwner(world, districtId, context.now);
  const familyId = await context.familyOf(context.uid);
  let cash = gross;
  let tax = 0;
  if (owner) {
    if (familyId && familyId === owner.fid) cash = Math.round(gross * 1.1);
    else {
      const donId = world.fams[owner.fid].don;
      const don = donId !== context.uid ? await context.loadPlayer(donId) : undefined;
      if (don) {
        tax = Math.round(gross * 0.08);
        cash = gross - tax;
        don.cash += tax;
        don.st.earned += tax;
        context.save(don);
      }
    }
  }
  return { cash, tax };
}

/* ---------------- streets ---------------- */
const hustle: Action = async (context, args) => {
  const player = context.state;
  const blocked = checkAvailability(context, false);
  if (blocked) return blocked;
  const districtId = stringArg(args.d, 20);
  const district = DIST[districtId];
  if (!district) return no('Unknown district.');
  if (player.en < 5) return no('You need 5 energy.');
  player.en -= 5;
  player.dist = districtId;
  const totalWeight = district.drops.reduce((x, y) => x + y[1], 0);
  const drops: Record<string, number> = {};
  const dropCount = 2 + (context.random() < 0.5 ? 1 : 0) + Math.floor(lvl(player) / 10);
  for (let i = 0; i < dropCount; i++) {
    let roll = context.random() * totalWeight;
    let itemId = district.drops[0][0];
    for (const [k, w] of district.drops) {
      if (roll < w) {
        itemId = k;
        break;
      }
      roll -= w;
    }
    drops[itemId] = (drops[itemId] || 0) + 1;
  }
  for (const [k, q] of Object.entries(drops)) addItem(player, k, 0, '', '', q, 0);
  const income = await settleDistrictIncome(
    context,
    context.randomInt(8, 22) + lvl(player),
    districtId,
  );
  player.cash += income.cash;
  player.st.earned += income.cash;
  player.xp += 2;
  await context.addTurf(districtId, 2);
  const description = Object.entries(drops)
    .map(([k, q]) => q + '× ' + ln(k))
    .join(', ');
  return ok(
    'Worked ' +
      district.n +
      ': ' +
      description +
      ' and ' +
      money(income.cash) +
      (income.tax ? ' (street tax ' + money(income.tax) + ')' : '') +
      '.',
  );
};

const crime: Action = async (context, args) => {
  const player = context.state;
  const job = CRIMES.find((x) => x.id === args.id);
  if (!job) return no('Unknown job.');
  const blocked = checkAvailability(context, true);
  if (blocked) return blocked;
  const districtId = DIST[args.d] ? String(args.d) : player.dist;
  const requirement = crimeBlock(player, job);
  if (requirement) return no('Requires: ' + requirement + '.');
  if (player.ne < job.ne) return no('You need ' + job.ne + ' nerve.');
  const world = await context.world();
  const familyId = await context.familyOf(context.uid);
  const successChance = crimeP(player, world, familyId, job, districtId, context.now);
  player.ne -= job.ne;
  let goodsValue = 0;
  if (job.need)
    for (const [k, q] of Object.entries(job.need))
      (takeAny(player, k, q) || []).forEach((x) => {
        goodsValue += x.n * REC[k].v * qm(x.q) * (job.mult || 1);
      });
  player.heat = Math.min(100, player.heat + job.heat);
  player.st.crimes++;
  player.dist = districtId;
  wearEquipment(context, player, 'style');
  if (job.gear && job.gear.weapon) wearEquipment(context, player, 'weapon');
  if (job.tool) wearEquipment(context, player, 'tool');
  if (context.random() < successChance) {
    const gross = Math.round(
      (context.randomInt(job.cash[0], job.cash[1]) + goodsValue) * (1 + 0.01 * (lvl(player) - 1)),
    );
    const income = await settleDistrictIncome(context, gross, districtId);
    player.cash += income.cash;
    player.st.earned += income.cash;
    player.xp += job.xp;
    await context.addTurf(districtId, job.ne * 1.2);
    if (income.cash >= 1000)
      await context.feed(
        'heist',
        player.name +
          ' pulled off "' +
          job.n +
          '" in ' +
          DIST[districtId].n +
          ' for ' +
          money(income.cash) +
          '.',
      );
    return ok(
      'Success: ' +
        job.n +
        '. You clear ' +
        money(income.cash) +
        (income.tax ? ' after ' + money(income.tax) + ' street tax' : '') +
        '.',
    );
  }
  await context.addTurf(districtId, job.ne * 0.4);
  player.xp += Math.ceil(job.xp / 4);
  if (context.random() < 0.55 + player.heat / 250) {
    const m = Math.round(context.randomInt(job.jail[0], job.jail[1]) * (1 + player.heat / 100));
    player.jail = context.now + m * MIN;
    if (job.ne >= 6)
      await context.feed(
        'jail',
        player.name + ' was pinched on "' + job.n + '" and got ' + m + ' minutes.',
      );
    return no('Busted. ' + m + ' minutes in the cells.');
  }
  const damage = context.randomInt(10, 30);
  player.hp -= damage;
  let m = 'Botched it and took ' + damage + ' in damage.';
  if (player.hp <= 0) {
    player.hp = Math.round(maxHp(player) * 0.2);
    player.hosp = context.now + context.randomInt(8, 16) * MIN;
    m = 'Botched it and ended up in hospital for ' + fmtDur(player.hosp - context.now) + '.';
    await context.death(player, 'job', { x: job.n });
  }
  return no(m);
};

export const streetsActions = { hustle, crime };
