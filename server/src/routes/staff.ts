import { HttpError } from '../http/protocol.ts';
import type { Router } from '../http/router.ts';
import type { ServerServices } from '../http/services.ts';
import { inspectPlayer, modOverview, runModAction } from '../moderation.ts';
import { runNewsAction } from '../news.ts';

export function registerStaffRoutes(router: Router, services: ServerServices): void {
  const { store, sessions, events, limits } = services;
  router.add('GET', '/api/mod', async ({ request, url, json }) => {
    const uid = await sessions.requirePlayer(request, url);
    const overview = await modOverview(store, uid);
    if (!overview) throw new HttpError(403, 'staff_only');
    json(200, overview);
  });
  router.add('GET', '/api/mod/player', async ({ request, url, json }) => {
    const uid = await sessions.requirePlayer(request, url);
    const player = await inspectPlayer(
      store,
      uid,
      String(url.searchParams.get('uid') || '').slice(0, 60),
    );
    if (!player) throw new HttpError(403, 'staff_only');
    json('error' in player ? 404 : 200, player);
  });
  router.add('POST', '/api/mod', async ({ request, url, readJson, json }) => {
    const uid = await sessions.requirePlayer(request, url);
    if (!limits.actions.take(uid)) throw new HttpError(429, 'slow_down');
    const body = await readJson();
    const outcome = await runModAction(
      store,
      uid,
      String(body.a || ''),
      body.args && typeof body.args === 'object' ? body.args : {},
    );
    if (outcome.kick) events.kick(outcome.kick);
    events.broadcast(outcome.topics, outcome.users);
    json(outcome.denied ? 403 : 200, { result: { ok: outcome.ok, msg: outcome.msg } });
  });
  router.add('POST', '/api/news', async ({ request, url, readJson, json }) => {
    const uid = await sessions.requirePlayer(request, url);
    if (!limits.actions.take(uid)) throw new HttpError(429, 'slow_down');
    const body = await readJson();
    const outcome = await runNewsAction(
      store,
      uid,
      String(body.a || ''),
      body.args && typeof body.args === 'object' ? body.args : {},
    );
    if (outcome.changed) events.broadcast(['news'], []);
    json(outcome.denied ? 403 : 200, { result: { ok: outcome.ok, msg: outcome.msg } });
  });
}
