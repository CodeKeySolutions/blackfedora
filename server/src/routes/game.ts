import type { Topic } from '../../../shared/src/index.ts';
import { hasAccount } from '../auth.ts';
import { getMe, getWorld, runAction } from '../game/index.ts';
import { HttpError } from '../http/protocol.ts';
import type { Router } from '../http/router.ts';
import type { ServerServices } from '../http/services.ts';
import { recordIp } from '../ips.ts';
import { rolesOf } from '../moderation.ts';
import { isNewsagent } from '../news.ts';
import { themeOf } from '../settings.ts';
import { getMessages, messageStatus } from '../messages.ts';

export function registerGameRoutes(router: Router, services: ServerServices): void {
  const { store, sessions, events, limits } = services;
  router.add('GET', '/api/me', async ({ request, url, json }) => {
    const uid = await sessions.requirePlayer(request, url);
    const state = await getMe(store, uid);
    if (!state) return json(404, { error: 'no_player' });
    await recordIp(store, uid, sessions.ip(request));
    const roles = await store.tx(async (transaction) => [
      ...(await rolesOf(transaction, uid)),
      ...((await isNewsagent(transaction, uid)) ? ['newsagent'] : []),
    ]);
    const theme = await store.tx((transaction) => themeOf(transaction, uid));
    const messaging = await store.tx((transaction) => messageStatus(transaction, uid));
    json(200, { uid, state, account: await hasAccount(store, uid), roles, theme, messaging });
  });
  router.add('GET', '/api/messages', async ({ request, url, json }) => {
    const uid = await sessions.requirePlayer(request, url);
    const folder = url.searchParams.get('folder') || 'inbox';
    const before = url.searchParams.get('before') || '';
    if ((folder !== 'inbox' && folder !== 'sent') || before.length > 60)
      return json(400, { error: 'invalid_request' });
    const inbox = await getMessages(store, uid, folder, before);
    json('error' in inbox ? 400 : 200, inbox);
  });
  router.add('GET', '/api/world', async ({ request, url, json }) => {
    await sessions.requirePlayer(request, url);
    const topics = (url.searchParams.get('topics') || '').split(',').filter(Boolean) as Topic[];
    json(200, await getWorld(store, topics));
  });
  router.add('POST', '/api/act', async ({ request, url, readJson, json }) => {
    const uid = await sessions.requirePlayer(request, url);
    if (!limits.actions.take(uid)) throw new HttpError(429, 'slow_down');
    const body = await readJson();
    const outcome = await runAction(
      store,
      uid,
      String(body.a || ''),
      body.args && typeof body.args === 'object' ? body.args : {},
      typeof body.rid === 'string' ? body.rid.slice(0, 60) : undefined,
    );
    if ('error' in outcome) return json(outcome.error === 'unknown_action' ? 400 : 404, outcome);
    // runAction has committed before other players are notified.
    events.broadcast(outcome.topics, outcome.users);
    json(200, { result: outcome.result, state: outcome.state });
  });
  router.add('GET', '/api/events', async ({ request, response, url }) => {
    const uid = await sessions.requirePlayer(request, url);
    events.add(response, uid);
  });
}
