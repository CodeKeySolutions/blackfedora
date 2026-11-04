import { createActionRegistry } from './action.ts';
import { artActions } from './actions/art.ts';
import { combatActions } from './actions/combat.ts';
import { familiesActions } from './actions/families.ts';
import { goldActions } from './actions/gold.ts';
import { inventoryActions } from './actions/inventory.ts';
import { marketActions } from './actions/market.ts';
import { servicesActions } from './actions/services.ts';
import { socialActions } from './actions/social.ts';
import { streetsActions } from './actions/streets.ts';

// Explicit composition: duplicate names fail at startup.
export const ACTIONS = createActionRegistry(
  streetsActions,
  inventoryActions,
  marketActions,
  combatActions,
  familiesActions,
  artActions,
  servicesActions,
  socialActions,
  goldActions,
);
