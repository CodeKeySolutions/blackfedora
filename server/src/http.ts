import { createServer } from 'node:http';
import { EventHub } from './http/events.ts';
import { HttpError, sendError } from './http/protocol.ts';
import { Router } from './http/router.ts';
import type { AppOptions, ServerServices } from './http/services.ts';
import { Sessions } from './http/session.ts';
import { serveStatic } from './http/static.ts';
import { MemoryLimiter } from './limits.ts';
import { createPayments } from './payments.ts';
import { checkRequestHeaders } from './request-headers.ts';
import { registerAccountRoutes } from './routes/accounts.ts';
import { registerArtRoutes } from './routes/art.ts';
import { registerGameRoutes } from './routes/game.ts';
import { registerPublicRoutes } from './routes/public.ts';
import { registerStaffRoutes } from './routes/staff.ts';
import { registerStoreRoutes } from './routes/store.ts';

export type { AppOptions } from './http/services.ts';

/** Composition root: create per-app services, register features, apply HTTP policy. */
export function createApp(options: AppOptions) {
  const events = new EventHub();
  const router = new Router();
  const services: ServerServices = {
    options,
    store: options.store,
    sessions: new Sessions(options.store, options),
    events,
    payments:
      options.payments ??
      createPayments({
        secretKey: '',
        webhookSecret: '',
        publicUrl: '',
        currency: 'usd',
      }),
    limits: {
      actions: options.actionLimiter ?? new MemoryLimiter(20, 8),
      art: options.artLimiter ?? new MemoryLimiter(1, 1 / 15),
      registration: options.registerLimiter ?? new MemoryLimiter(5, 1 / 30),
      login: options.loginLimiter ?? new MemoryLimiter(10, 1 / 15),
    },
  };
  registerPublicRoutes(router, services);
  registerAccountRoutes(router, services);
  registerGameRoutes(router, services);
  registerArtRoutes(router, services);
  registerStaffRoutes(router, services);
  registerStoreRoutes(router, services);
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url || '/', 'http://x');
      const webhook = request.method === 'POST' && url.pathname === '/api/stripe/webhook';
      // Stripe uses signature verification. Every other request passes browser policy.
      if (!webhook) {
        const rejected = checkRequestHeaders(request, url.pathname);
        if (rejected) throw new HttpError(rejected.status, rejected.code);
        if (
          url.pathname.startsWith('/api/') &&
          request.method === 'POST' &&
          !(request.headers['content-type'] || '').toLowerCase().startsWith('application/json')
        ) {
          throw new HttpError(415, 'json_required');
        }
      }
      if (await router.handle(request, response, url)) return;
      if (url.pathname.startsWith('/api/')) throw new HttpError(404, 'not_found');
      await serveStatic(request, response, url, options.clientDir);
    } catch (error) {
      sendError(response, error);
    }
  });
  const heartbeat = setInterval(() => events.ping(), 25000);
  heartbeat.unref();
  let closing: Promise<void> | undefined;
  return {
    server,
    hub: events,
    close(): Promise<void> {
      if (closing) return closing;
      clearInterval(heartbeat);
      events.close();
      closing = new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error && (error as NodeJS.ErrnoException).code !== 'ERR_SERVER_NOT_RUNNING')
            reject(error);
          else resolve();
        });
      });
      return closing;
    },
  };
}
