import type { IncomingMessage, ServerResponse } from 'node:http';
import { SESSION_SECONDS } from '../auth.ts';
import { getSessionPlayerId } from '../auth.ts';
import { clientIp, ipBan } from '../ips.ts';
import { activeBan, banMessage } from '../moderation.ts';
import type { Store } from '../store/types.ts';
import { HttpError } from './protocol.ts';

const COOKIE_NAME = 'BlackFedora.session';

/** HTTP session policy; credential creation and password checks stay in auth.ts. */
export class Sessions {
  private readonly store: Store;
  private readonly secureCookies?: boolean;
  private readonly trustProxy?: boolean;

  constructor(
    store: Store,
    options: {
      secureCookies?: boolean;
      trustProxy?: boolean;
    },
  ) {
    this.store = store;
    this.secureCookies = options.secureCookies;
    this.trustProxy = options.trustProxy;
  }

  ip(request: IncomingMessage): string {
    return clientIp(request, this.trustProxy);
  }

  token(request: IncomingMessage, url: URL): string | null | undefined {
    const authorization = request.headers.authorization;
    if (authorization?.startsWith('Bearer ')) return authorization.slice(7);
    const cookie = (request.headers.cookie || '')
      .split(';')
      .map((value) => value.trim())
      .find((value) => value.startsWith(COOKIE_NAME + '='));
    return cookie?.slice(COOKIE_NAME.length + 1) ?? url.searchParams.get('token');
  }

  setCookie(
    request: IncomingMessage,
    response: ServerResponse,
    token: string,
    clear = false,
  ): void {
    const secure =
      this.secureCookies ??
      (process.env.NODE_ENV === 'production' ||
        !!(
          request.socket as {
            encrypted?: boolean;
          }
        ).encrypted);
    response.setHeader(
      'set-cookie',
      `${COOKIE_NAME}=${token}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=${clear ? 0 : SESSION_SECONDS}` +
        (secure ? '; Secure' : ''),
    );
  }

  async refuseBannedIp(request: IncomingMessage): Promise<void> {
    const ban = await ipBan(this.store, this.ip(request));
    if (ban) {
      throw new HttpError(403, 'banned', {
        msg: 'Your network address has been banned. Reason: ' + ban.reason,
      });
    }
  }

  async requirePlayer(request: IncomingMessage, url: URL): Promise<string> {
    const uid = await getSessionPlayerId(this.store, this.token(request, url));
    if (!uid) throw new HttpError(401, 'unauthorized');
    const ban = await activeBan(this.store, uid);
    if (ban) throw new HttpError(403, 'banned', { msg: banMessage(ban) });
    await this.refuseBannedIp(request);
    return uid;
  }
}
