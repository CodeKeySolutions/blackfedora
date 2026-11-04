import { HttpError, readBody } from '../http/protocol.ts';
import type { Router } from '../http/router.ts';
import type { ServerServices } from '../http/services.ts';

export function registerStoreRoutes(router: Router, services: ServerServices): void {
  const { store, sessions, events, payments, limits, options } = services;
  router.add('GET', '/api/store', async ({ request, url, json }) => {
    const uid = await sessions.requirePlayer(request, url);
    json(200, await payments.overview(store, uid));
  });
  router.add('POST', '/api/store', async ({ request, url, readJson, json }) => {
    const uid = await sessions.requirePlayer(request, url);
    if (!limits.actions.take(uid)) throw new HttpError(429, 'slow_down');
    const body = await readJson();
    const args = body.args && typeof body.args === 'object' ? body.args : {};
    if (body.a === 'checkout') {
      const secureProxy = request.headers['x-forwarded-proto'] === 'https' && options.trustProxy;
      const secureSocket = (
        request.socket as {
          encrypted?: boolean;
        }
      ).encrypted;
      const origin =
        (secureProxy || secureSocket ? 'https' : 'http') + '://' + request.headers.host;
      const checkout = await payments.checkout(
        store,
        uid,
        String(args.pack || ''),
        origin,
        sessions.ip(request),
      );
      if ('error' in checkout) return json(200, { result: { ok: false, msg: checkout.error } });
      return json(200, { result: { ok: true, msg: '' }, url: checkout.url });
    }
    if (body.a === 'confirm') {
      const result = await payments.confirm(store, uid, String(args.id || '').slice(0, 60));
      if (result.credited) events.broadcast(['players'], [uid]);
      return json(200, {
        result: { ok: result.ok, msg: result.msg },
        store: await payments.overview(store, uid),
      });
    }
    throw new HttpError(400, 'unknown_action');
  });
  // http.ts exempts only this exact method/path from browser and JSON-header checks.
  router.add('POST', '/api/stripe/webhook', async ({ request, json }) => {
    const raw = await readBody(request, 512 * 1024);
    const signature = request.headers['stripe-signature'];
    if (!payments.verify(raw, typeof signature === 'string' ? signature : undefined)) {
      throw new HttpError(400, 'bad_signature');
    }
    let event: any;
    try {
      event = JSON.parse(raw.toString('utf8'));
    } catch {
      throw new HttpError(400, 'bad_json');
    }
    const outcome = await payments.handleEvent(store, event);
    if (outcome.uid) events.broadcast(['players'], [outcome.uid]);
    json(200, { received: true });
  });
}
