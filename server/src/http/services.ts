import type { ArtDrawer } from '../art.ts';
import type { VerificationMailer } from '../email.ts';
import type { RateLimiter } from '../limits.ts';
import type { Payments } from '../payments.ts';
import type { Store } from '../store/types.ts';
import type { EventHub } from './events.ts';
import type { Sessions } from './session.ts';

export interface AppOptions {
  store: Store;
  clientDir?: string;
  artDrawer?: ArtDrawer | null;
  verificationMailer?: VerificationMailer | null;
  payments?: Payments;
  actionLimiter?: RateLimiter;
  artLimiter?: RateLimiter;
  registerLimiter?: RateLimiter;
  loginLimiter?: RateLimiter;
  secureCookies?: boolean;
  /** Only enable behind a trusted proxy that sets forwarding headers. */
  trustProxy?: boolean;
  ga4MeasurementId?: string;
  googleTagId?: string;
  gtmContainerId?: string;
  adsensePublisherId?: string;
  googleCmpScriptUrl?: string;
  loadredditPixel?: string;
}

/** Constructed once per application and passed to route modules explicitly. */
export interface ServerServices {
  options: AppOptions;
  store: Store;
  sessions: Sessions;
  events: EventHub;
  payments: Payments;
  limits: {
    actions: RateLimiter;
    art: RateLimiter;
    registration: RateLimiter;
    login: RateLimiter;
  };
}
