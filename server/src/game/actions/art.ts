import { cleanArt } from '../../../../shared/src/index.ts';
import type { Action } from '../action.ts';
import { no, ok } from '../context.ts';

/* ---------------- art ---------------- */
const saveArt: Action = async (context, args) => {
  const inner = cleanArt(args.inner);
  if (!inner) return no('That drawing could not be used.');
  if (args.kind === 'portrait') {
    context.state.art = inner;
    return ok('Portrait updated.');
  }
  const familyId = await context.familyOf(context.uid);
  const family = (await context.families())[familyId];
  if (!family || family.don !== context.uid) return no('Only the Don sets the crest.');
  await context.putFam(familyId, { ...family, crest: inner });
  return ok('Crest updated.');
};

const clearArt: Action = async (context, args) => {
  if (args.kind === 'portrait') {
    context.state.art = '';
    return ok('Portrait removed.');
  }
  const familyId = await context.familyOf(context.uid);
  const family = (await context.families())[familyId];
  if (!family || family.don !== context.uid) return no('Only the Don sets the crest.');
  await context.putFam(familyId, { ...family, crest: '' });
  return ok('Crest removed.');
};

export const artActions = { artuse: saveArt, artclear: clearArt };
