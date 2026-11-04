import type { Result } from '../../../shared/src/index.ts';
import type { GameContext } from './context.ts';

/** An action runs inside the caller's transaction. Validate args before making changes. */
export type Action = (context: GameContext, args: Record<string, any>) => Promise<Result>;

/** Compose feature actions without silently overwriting an existing command. */
export function createActionRegistry(
  ...groups: Readonly<Record<string, Action>>[]
): Readonly<Record<string, Action>> {
  const actions: Record<string, Action> = Object.create(null);
  for (const group of groups) {
    for (const [name, handler] of Object.entries(group)) {
      if (Object.hasOwn(actions, name)) throw new Error(`Duplicate game action: ${name}`);
      actions[name] = handler;
    }
  }
  return Object.freeze(actions);
}
