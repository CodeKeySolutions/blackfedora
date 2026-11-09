import {
  DAY,
  OPERATION_ENERGY,
  OPERATION_MAX_ACTIONS,
  OPERATION_LIFETIME,
  OPERATION_DURATION,
  OPERATION_ROLES,
  operationWindow,
  operationScores,
  fmtDur,
} from '../../../../shared/src/index.ts';
import type { OperationRole, TurfDoc } from '../../../../shared/src/index.ts';
import type { Action } from '../action.ts';
import { no, ok } from '../context.ts';
import { checkAvailability } from './helpers.ts';

const push: Action = async (context, args) => {
  const blocked = checkAvailability(context, true);
  if (blocked) return blocked;
  const window = operationWindow(context.now);
  if (!window.active)
    return no('The next family operation starts in ' + fmtDur(window.next - context.now) + '.');
  if (args.start !== window.start)
    return no('That operation has ended. Open the current operation.');
  if (typeof args.role !== 'string' || !Object.hasOwn(OPERATION_ROLES, args.role))
    return no('Choose muscle, supplies or intelligence.');
  const fid = await context.familyOf(context.uid);
  if (!fid) return no('Join a family first.');
  const membership = Object.values(await context.roster()).find(
    (r) => r.fid === fid && r.uid === context.uid && r.st === 'm',
  );
  if (!membership || membership.ts > window.start - DAY)
    return no('You must belong to your family for 24 hours before the operation starts.');
  const turf = await context.turf();
  const id = 'op_' + window.start + '_' + context.uid;
  const old = turf[id];
  if (old && (old.fid !== fid || old.operation!.role !== args.role))
    return no('Your family and role are locked for this operation.');
  const actions = old?.operation?.actions || 0;
  if (actions >= OPERATION_MAX_ACTIONS)
    return no('You have made all four contributions. Help your crew coordinate its roles.');
  if (context.state.en < OPERATION_ENERGY) return no('You need ' + OPERATION_ENERGY + ' energy.');
  context.state.en -= OPERATION_ENERGY;
  const doc: TurfDoc = {
    d: window.d,
    uid: context.uid,
    fid,
    p: 0,
    t: context.now,
    operation: { start: window.start, role: args.role as OperationRole, actions: actions + 1 },
  };
  turf[id] = doc;
  await context.transaction.put('turf', id, doc);
  for (const [key, value] of Object.entries(turf)) {
    if (
      value.operation &&
      value.operation.start + OPERATION_DURATION + OPERATION_LIFETIME <= context.now
    ) {
      delete turf[key];
      await context.transaction.del('turf', key);
    }
  }
  context.invalidate('turf');
  if (!old)
    await context.feed(
      'turf',
      context.state.name +
        ' joined the family operation as ' +
        OPERATION_ROLES[args.role as OperationRole] +
        '.',
    );
  return ok(
    'Contribution ' +
      (actions + 1) +
      '/4. Your crew has ' +
      operationScores(turf, window.start, window.d)[fid] +
      ' operation points.',
  );
};

export const operationActions = { fpush: push };
