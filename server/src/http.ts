import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { cleanDesc } from '../../shared/src/index.ts';
import type { Topic } from '../../shared/src/index.ts';
import type { Store } from './store/types.ts';
import { authUid, getMe, getWorld, runAction } from './game/index.ts';
import { hasAccount, registerAccount, login, logout, SESSION_SECONDS } from './auth.ts';
import { MemoryLimiter } from './limits.ts';
import type { RateLimiter } from './limits.ts';
import type { ArtDrawer } from './art.ts';
import { createFigureRenderer, figureSource } from './raster-art.ts';
import { checkRequestHeaders } from './request-headers.ts';
import { activeBan, banMessage, inspectPlayer, modOverview, rolesOf, runModAction } from './moderation.ts';
import { clientIp, ipBan, recordIp } from './ips.ts';
import { isNewsagent, runNewsAction } from './news.ts';
import { getSettings, themeOf, updateSettings, sendVerification, verifyEmail } from './settings.ts';
import type { VerificationMailer } from './email.ts';
import { requestRecovery, resetPassword } from './recovery.ts';
import { createPayments } from './payments.ts';
import type { Payments } from './payments.ts';

export interface AppOptions {
  ga4MeasurementId?: string;
  gtmContainerId?: string;
  adsensePublisherId?: string;
  googleCmpScriptUrl?: string;
  store: Store;
  verificationMailer?: VerificationMailer | null;
  clientDir?: string;
  artDrawer?: ArtDrawer | null;
  actionLimiter?: RateLimiter;
  artLimiter?: RateLimiter;
  registerLimiter?: RateLimiter;
  loginLimiter?: RateLimiter;
  secureCookies?: boolean;
  /** Use the X-Forwarded-For address (set when running behind a reverse proxy). */
  trustProxy?: boolean;
  /** The gold store's Stripe connection. Leave out to show the store with buying turned off. */
  payments?: Payments;
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};

class HttpError extends Error {
  status: number;
  code: string;
  extra?: Record<string, unknown>;
  constructor(status: number, code: string, extra?: Record<string, unknown>) { super(code); this.status = status; this.code = code; this.extra = extra; }
}

async function readJson(req: IncomingMessage): Promise<any> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const ch of req) {
    size += (ch as Buffer).length;
    if (size > 64 * 1024) throw new HttpError(413, 'too_large');
    chunks.push(ch as Buffer);
  }
  if (!chunks.length) return {};
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('object required');
    return value;
  } catch { throw new HttpError(400, 'bad_json'); }
}

function send(res: ServerResponse, status: number, body: unknown) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': Buffer.byteLength(data), 'x-server-time': String(Date.now()) });
  res.end(data);
}

/** Server-sent events: one-way live updates. Clients get told which parts of the world changed and refetch them. */
class Hub {
  clients = new Set<{ res: ServerResponse; uid: string }>();
  add(res: ServerResponse, uid: string) {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' });
    res.write('retry: 3000\n\n');
    const c = { res, uid };
    this.clients.add(c);
    res.on('close', () => this.clients.delete(c));
  }
  broadcast(topics: Topic[], users: string[]) {
    if (!topics.length && !users.length) return;
    for (const c of this.clients) {
      c.res.write('event: change\ndata: ' + JSON.stringify({ t: topics, me: users.includes(c.uid) }) + '\n\n');
    }
  }
  ping() { for (const c of this.clients) c.res.write(': ping\n\n'); }
  kick(uid: string) { for (const c of this.clients) if (c.uid === uid) c.res.end(); }
}

export function createApp(opts: AppOptions): { server: Server; hub: Hub; close(): void } {
  const { store } = opts;
  const actionLimiter = opts.actionLimiter ?? new MemoryLimiter(20, 8);
  const artLimiter = opts.artLimiter ?? new MemoryLimiter(1, 1 / 15);
  const registerLimiter = opts.registerLimiter ?? new MemoryLimiter(5, 1 / 30);
  const loginLimiter = opts.loginLimiter ?? new MemoryLimiter(10, 1 / 15);
  const hub = new Hub();
  const payments = opts.payments ?? createPayments({ secretKey: '', webhookSecret: '', publicUrl: '', currency: 'usd' });
  const figures = createFigureRenderer();
  const cookieName = 'BlackFedora.session';
  const setCookie = (req: IncomingMessage, res: ServerResponse, token: string, clear = false) => {
    const secure = opts.secureCookies ?? (process.env.NODE_ENV === 'production' || !!(req.socket as { encrypted?: boolean }).encrypted);
    res.setHeader('set-cookie', cookieName + '=' + token + '; Path=/api; HttpOnly; SameSite=Lax; Max-Age=' + (clear ? 0 : SESSION_SECONDS) + (secure ? '; Secure' : ''));
  };
  const timer = setInterval(() => hub.ping(), 25000);
  timer.unref();

  const bearer = (req: IncomingMessage, url: URL) => {
    const h = req.headers.authorization;
    const cookie = (req.headers.cookie || '').split(';').map(v => v.trim()).find(v => v.startsWith(cookieName + '='));
    return h && h.startsWith('Bearer ') ? h.slice(7) : cookie?.slice(cookieName.length + 1) ?? url.searchParams.get('token');
  };
  const needUid = async (req: IncomingMessage, url: URL) => {
    const uid = await authUid(store, bearer(req, url));
    if (!uid) throw new HttpError(401, 'unauthorized');
    // Bans apply to sessions that already exist, including legacy tokens.
    const ban = await activeBan(store, uid);
    if (ban) throw new HttpError(403, 'banned', { msg: banMessage(ban) });
    await refuseBannedIp(req);
    return uid;
  };
  const ipOf = (req: IncomingMessage) => clientIp(req, opts.trustProxy);
  const refuseBannedIp = async (req: IncomingMessage) => {
    const ban = await ipBan(store, ipOf(req));
    if (ban) throw new HttpError(403, 'banned', { msg: 'Your network address has been banned. Reason: ' + ban.reason });
  };

  async function api(req: IncomingMessage, res: ServerResponse, url: URL) {
    const route = req.method + ' ' + url.pathname;
    if (req.method === 'POST') {
      // Cookie-authenticated mutations accept only same-origin JSON requests.
      if (!(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) throw new HttpError(415, 'json_required');
    }
    switch (route) {
      case 'GET /api/health': return send(res, 200, { ok: true });
      case 'GET /api/config': return send(res, 200, {
        art: !!opts.artDrawer, store: payments.enabled ? payments.mode : '',
        ga4MeasurementId: opts.ga4MeasurementId || '', gtmContainerId: opts.gtmContainerId || '',
        adsensePublisherId: opts.adsensePublisherId || '', googleCmpScriptUrl: opts.googleCmpScriptUrl || '',
      });
      case 'POST /api/register': {
        const ip = ipOf(req);
        if (!registerLimiter.take(ip)) throw new HttpError(429, 'slow_down');
        await refuseBannedIp(req);
        const b = await readJson(req);
        const r = await registerAccount(store, b.username, b.password, b.name);
        if ('error' in r) return send(res, 400, r);
        await recordIp(store, r.uid, ip);
        setCookie(req, res, r.token);
        return send(res, 200, { uid: r.uid });
      }
      case 'POST /api/login': {
        if (!loginLimiter.take(ipOf(req))) throw new HttpError(429, 'slow_down');
        const ipBanned = await ipBan(store, ipOf(req));
        if (ipBanned) return send(res, 401, { error: 'Your network address has been banned. Reason: ' + ipBanned.reason });
        const b = await readJson(req), r = await login(store, b.username, b.password);
        if ('error' in r) return send(res, 401, r);
        await recordIp(store, r.uid, ipOf(req));
        setCookie(req, res, r.token);
        return send(res, 200, { uid: r.uid });
      }
      case 'POST /api/account/recover': {
        if (!loginLimiter.take(ipOf(req))) throw new HttpError(429, 'slow_down');
        const b = await readJson(req);
        return send(res, 200, { result: await requestRecovery(store, b.identifier, opts.verificationMailer) });
      }
      case 'POST /api/account/reset-password': {
        if (!loginLimiter.take(ipOf(req))) throw new HttpError(429, 'slow_down');
        const b = await readJson(req), out = await resetPassword(store, b.uid, b.token, b.password);
        if (out.ok && 'uid' in out && typeof out.uid === 'string') hub.kick(out.uid);
        return send(res, 200, { result: { ok: out.ok, msg: out.msg } });
      }
      case 'POST /api/account/claim': {
        if (!registerLimiter.take(req.socket.remoteAddress || 'x')) throw new HttpError(429, 'slow_down');
        const uid = await needUid(req, url), b = await readJson(req);
        const r = await registerAccount(store, b.username, b.password, undefined, uid);
        if ('error' in r) return send(res, 400, r);
        setCookie(req, res, r.token);
        return send(res, 200, { uid: r.uid });
      }
      case 'POST /api/logout': {
        const token = bearer(req, url), uid = await authUid(store, token);
        await logout(store, token);
        if (uid) hub.kick(uid);
        setCookie(req, res, '', true);
        return send(res, 200, { ok: true });
      }
      case 'GET /api/me': {
        const uid = await needUid(req, url), me = await getMe(store, uid);
        if (!me) return send(res, 404, { error: 'no_player' });
        await recordIp(store, uid, ipOf(req));
        const roles: string[] = await store.tx(async tx => [...await rolesOf(tx, uid), ...(await isNewsagent(tx, uid) ? ['newsagent'] : [])]);
        const theme = await store.tx(tx => themeOf(tx, uid));
        return send(res, 200, { uid, state: me, account: await hasAccount(store, uid), roles, theme });
      }
      case 'GET /api/world': {
        await needUid(req, url);
        const topics = (url.searchParams.get('topics') || '').split(',').filter(Boolean) as Topic[];
        return send(res, 200, await getWorld(store, topics));
      }
      case 'POST /api/act': {
        const uid = await needUid(req, url);
        if (!actionLimiter.take(uid)) throw new HttpError(429, 'slow_down');
        const b = await readJson(req);
        const out = await runAction(store, uid, String(b.a || ''), b.args && typeof b.args === 'object' ? b.args : {}, typeof b.rid === 'string' ? b.rid.slice(0, 60) : undefined);
        if ('error' in out) return send(res, out.error === 'unknown_action' ? 400 : 404, out);
        hub.broadcast(out.topics, out.users);
        return send(res, 200, { result: out.result, state: out.state });
      }
      case 'POST /api/art/draw': {
        const uid = await needUid(req, url);
        if (!opts.artDrawer) throw new HttpError(501, 'art_disabled');
        if (!artLimiter.take(uid)) throw new HttpError(429, 'slow_down');
        const b = await readJson(req), kind = b.kind === 'crest' ? 'crest' : 'portrait', desc = cleanDesc(b.desc);
        if (desc.length < 4) throw new HttpError(400, 'describe_it');
        let inner: string | null = null;
        try { inner = await opts.artDrawer(kind, desc); } catch (e) { console.warn('art failed', (e as Error).message); throw new HttpError(502, 'artist_failed'); }
        return inner ? send(res, 200, { inner }) : send(res, 422, { error: 'unusable' });
      }
      case 'GET /api/mod': {
        const uid = await needUid(req, url), overview = await modOverview(store, uid);
        if (!overview) throw new HttpError(403, 'staff_only');
        return send(res, 200, overview);
      }
      case 'GET /api/mod/player': {
        const uid = await needUid(req, url), out = await inspectPlayer(store, uid, String(url.searchParams.get('uid') || '').slice(0, 60));
        if (!out) throw new HttpError(403, 'staff_only');
        if ('error' in out) return send(res, 404, out);
        return send(res, 200, out);
      }
      case 'POST /api/mod': {
        const uid = await needUid(req, url);
        if (!actionLimiter.take(uid)) throw new HttpError(429, 'slow_down');
        const b = await readJson(req);
        const out = await runModAction(store, uid, String(b.a || ''), b.args && typeof b.args === 'object' ? b.args : {});
        if (out.kick) hub.kick(out.kick);
        hub.broadcast(out.topics, out.users);
        return send(res, out.denied ? 403 : 200, { result: { ok: out.ok, msg: out.msg } });
      }
      case 'POST /api/news': {
        const uid = await needUid(req, url);
        if (!actionLimiter.take(uid)) throw new HttpError(429, 'slow_down');
        const b = await readJson(req);
        const out = await runNewsAction(store, uid, String(b.a || ''), b.args && typeof b.args === 'object' ? b.args : {});
        if (out.changed) hub.broadcast(['news'], []);
        return send(res, out.denied ? 403 : 200, { result: { ok: out.ok, msg: out.msg } });
      }
      case 'GET /api/settings': {
        const uid = await needUid(req, url), settings = await getSettings(store, uid);
        if (!settings) throw new HttpError(404, 'no_account');
        return send(res, 200, settings);
      }
      case 'POST /api/email/verify': {
        if (!loginLimiter.take(ipOf(req))) throw new HttpError(429, 'slow_down');
        const b = await readJson(req);
        const out = await verifyEmail(store, b.uid, b.token);
        return send(res, 200, { result: out });
      }
      case 'POST /api/settings': {
        const uid = await needUid(req, url), b = await readJson(req), a = String(b.a || '');
        // Anything that checks the password shares the login limiter, so it cannot be used to guess passwords.
        if (!(a === 'theme' ? actionLimiter.take(uid) : loginLimiter.take(req.socket.remoteAddress || 'x'))) throw new HttpError(429, 'slow_down');
        const out = a === 'resendVerification'
          ? await sendVerification(store, uid, opts.verificationMailer)
          : await updateSettings(store, uid, a, b.args && typeof b.args === 'object' ? b.args : {}, bearer(req, url));
        if (a === 'email' && out.ok && out.settings?.email) {
          const delivery = await sendVerification(store, uid, opts.verificationMailer);
          out.msg += ' ' + delivery.msg;
        }
        return send(res, 200, { result: { ok: out.ok, msg: out.msg }, settings: out.settings });
      }
      case 'GET /api/store': {
        const uid = await needUid(req, url);
        return send(res, 200, await payments.overview(store, uid));
      }
      case 'POST /api/store': {
        const uid = await needUid(req, url);
        if (!actionLimiter.take(uid)) throw new HttpError(429, 'slow_down');
        const b = await readJson(req), args = b.args && typeof b.args === 'object' ? b.args : {};
        if (b.a === 'checkout') {
          const scheme = req.headers['x-forwarded-proto'] === 'https' && opts.trustProxy ? 'https' : (req.socket as { encrypted?: boolean }).encrypted ? 'https' : 'http';
          const out = await payments.checkout(store, uid, String(args.pack || ''), scheme + '://' + req.headers.host, ipOf(req));
          return 'error' in out ? send(res, 200, { result: { ok: false, msg: out.error } }) : send(res, 200, { result: { ok: true, msg: '' }, url: out.url });
        }
        if (b.a === 'confirm') {
          const out = await payments.confirm(store, uid, String(args.id || '').slice(0, 60));
          if (out.credited) hub.broadcast(['players'], [uid]);
          return send(res, 200, { result: { ok: out.ok, msg: out.msg }, store: await payments.overview(store, uid) });
        }
        throw new HttpError(400, 'unknown_action');
      }
      case 'GET /api/events': {
        const uid = await needUid(req, url);
        return hub.add(res, uid);
      }
    }
    throw new HttpError(404, 'not_found');
  }

  async function serveStatic(req: IncomingMessage, res: ServerResponse, url: URL) {
    const root = opts.clientDir;
    if (!root || (req.method !== 'GET' && req.method !== 'HEAD')) throw new HttpError(404, 'not_found');
    let p = normalize(decodeURIComponent(url.pathname));
    if (p.endsWith(sep) || p === '.') p = join(p, 'index.html');
    const file = join(root, p);
    if (file !== root && !file.startsWith(root + sep)) throw new HttpError(403, 'forbidden');
    try {
      const st = await stat(file);
      if (!st.isFile()) throw new Error('nf');
      const data = await readFile(file);
      const immutable = /\.[a-f0-9]{12}\.png$/.test(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache', 'content-length': data.length });
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch {
      throw new HttpError(404, 'not_found');
    }
  }

  async function stripeWebhook(req: IncomingMessage, res: ServerResponse) {
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const ch of req) {
      size += (ch as Buffer).length;
      if (size > 512 * 1024) throw new HttpError(413, 'too_large');
      chunks.push(ch as Buffer);
    }
    const raw = Buffer.concat(chunks), sig = req.headers['stripe-signature'];
    if (!payments.verify(raw, typeof sig === 'string' ? sig : undefined)) throw new HttpError(400, 'bad_signature');
    let event: any;
    try { event = JSON.parse(raw.toString('utf8')); } catch { throw new HttpError(400, 'bad_json'); }
    const out = await payments.handleEvent(store, event);
    if (out.uid) hub.broadcast(['players'], [out.uid]);
    send(res, 200, { received: true });
  }

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://x');
      // Stripe calls this from its servers, so it skips the browser checks; the signature proves it is Stripe.
      if (url.pathname === '/api/stripe/webhook' && req.method === 'POST') return await stripeWebhook(req, res);
      const rejected = checkRequestHeaders(req, url.pathname);
      if (rejected) throw new HttpError(rejected.status, rejected.code);
      if (url.pathname === '/art/figure.png' && (req.method === 'GET' || req.method === 'HEAD')) {
        let source: string;
        try { source = figureSource(url.searchParams); }
        catch { throw new HttpError(400, 'invalid_art'); }
        const key = figures.key(source), etag = '"' + key + '"';
        const headers = { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400', etag, 'x-content-type-options': 'nosniff' };
        if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); res.end(); return; }
        let png: Buffer;
        try { png = await figures.render(key, source); }
        catch (error) { throw new HttpError((error as Error).message === 'busy' ? 503 : 422, 'image_unavailable'); }
        res.writeHead(200, { ...headers, 'content-length': png.length });
        res.end(req.method === 'HEAD' ? undefined : png);
      }
      else if (url.pathname.startsWith('/api/')) await api(req, res, url);
      else await serveStatic(req, res, url);
    } catch (e) {
      if (res.headersSent) return res.end();
      if (e instanceof HttpError) return send(res, e.status, { error: e.code, ...e.extra });
      console.error(e);
      send(res, 500, { error: 'server_error' });
    }
  });
  return { server, hub, close: () => { clearInterval(timer); for (const c of hub.clients) c.res.end(); server.close(); } };
}
