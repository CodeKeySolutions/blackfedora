import { login, logout, registerAccount } from '../auth.ts';
import { getSessionPlayerId } from '../auth.ts';
import { HttpError } from '../http/protocol.ts';
import type { Router } from '../http/router.ts';
import type { ServerServices } from '../http/services.ts';
import { ipBan, recordIp } from '../ips.ts';
import { requestRecovery, resetPassword } from '../recovery.ts';
import { getSettings, sendVerification, updateSettings, verifyEmail } from '../settings.ts';

export function registerAccountRoutes(router: Router, services: ServerServices): void {
  const { store, sessions, events, limits, options } = services;
  router.add('POST', '/api/register', async ({ request, response, readJson, json }) => {
    const ip = sessions.ip(request);
    if (!limits.registration.take(ip)) throw new HttpError(429, 'slow_down');
    await sessions.refuseBannedIp(request);
    const body = await readJson();
    const account = await registerAccount(store, body.username, body.password, body.name);
    if ('error' in account) return json(400, account);
    await recordIp(store, account.uid, ip);
    sessions.setCookie(request, response, account.token);
    json(200, { uid: account.uid });
  });
  router.add('POST', '/api/login', async ({ request, response, readJson, json }) => {
    const ip = sessions.ip(request);
    if (!limits.login.take(ip)) throw new HttpError(429, 'slow_down');
    const ban = await ipBan(store, ip);
    if (ban)
      return json(401, { error: 'Your network address has been banned. Reason: ' + ban.reason });
    const body = await readJson();
    const account = await login(store, body.username, body.password);
    if ('error' in account) return json(401, account);
    await recordIp(store, account.uid, ip);
    sessions.setCookie(request, response, account.token);
    json(200, { uid: account.uid });
  });
  router.add('POST', '/api/logout', async ({ request, response, url, json }) => {
    const token = sessions.token(request, url);
    const uid = await getSessionPlayerId(store, token);
    await logout(store, token);
    if (uid) events.kick(uid);
    sessions.setCookie(request, response, '', true);
    json(200, { ok: true });
  });
  router.add('POST', '/api/account/claim', async ({ request, response, url, readJson, json }) => {
    if (!limits.registration.take(request.socket.remoteAddress || 'x'))
      throw new HttpError(429, 'slow_down');
    const uid = await sessions.requirePlayer(request, url);
    const body = await readJson();
    const account = await registerAccount(store, body.username, body.password, undefined, uid);
    if ('error' in account) return json(400, account);
    sessions.setCookie(request, response, account.token);
    json(200, { uid: account.uid });
  });
  router.add('POST', '/api/account/recover', async ({ request, readJson, json }) => {
    if (!limits.login.take(sessions.ip(request))) throw new HttpError(429, 'slow_down');
    const body = await readJson();
    json(200, {
      result: await requestRecovery(store, body.identifier, options.verificationMailer),
    });
  });
  router.add('POST', '/api/account/reset-password', async ({ request, readJson, json }) => {
    if (!limits.login.take(sessions.ip(request))) throw new HttpError(429, 'slow_down');
    const body = await readJson();
    const result = await resetPassword(store, body.uid, body.token, body.password);
    if (result.ok && 'uid' in result && typeof result.uid === 'string') events.kick(result.uid);
    json(200, { result: { ok: result.ok, msg: result.msg } });
  });
  router.add('GET', '/api/settings', async ({ request, url, json }) => {
    const uid = await sessions.requirePlayer(request, url);
    const settings = await getSettings(store, uid);
    if (!settings) throw new HttpError(404, 'no_account');
    json(200, settings);
  });
  router.add('POST', '/api/email/verify', async ({ request, readJson, json }) => {
    if (!limits.login.take(sessions.ip(request))) throw new HttpError(429, 'slow_down');
    const body = await readJson();
    json(200, { result: await verifyEmail(store, body.uid, body.token) });
  });
  router.add('POST', '/api/settings', async ({ request, url, readJson, json }) => {
    const uid = await sessions.requirePlayer(request, url);
    const body = await readJson();
    const action = String(body.a || '');
    // Password-sensitive operations share the login bucket to limit password guesses.
    const allowed =
      action === 'theme'
        ? limits.actions.take(uid)
        : limits.login.take(request.socket.remoteAddress || 'x');
    if (!allowed) throw new HttpError(429, 'slow_down');
    const result =
      action === 'resendVerification'
        ? await sendVerification(store, uid, options.verificationMailer)
        : await updateSettings(
            store,
            uid,
            action,
            body.args && typeof body.args === 'object' ? body.args : {},
            sessions.token(request, url),
          );
    if (action === 'email' && result.ok && result.settings?.email) {
      const delivery = await sendVerification(store, uid, options.verificationMailer);
      result.msg += ' ' + delivery.msg;
    }
    json(200, { result: { ok: result.ok, msg: result.msg }, settings: result.settings });
  });
}
