import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

export interface Config {
  port: number;
  host: string;
  store: 'sqlite' | 'memory';
  dbFile: string;
  clientDir: string;
  anthropicKey: string;
  anthropicModel: string;
  /** Behind a reverse proxy: take the visitor's address from X-Forwarded-For (TRUST_PROXY=1). */
  trustProxy: boolean;
  /** Stripe Checkout for the gold store. A test key (sk_test_...) never charges real money. */
  stripeSecretKey: string;
  stripeWebhookSecret: string;
  /** The game's public address, used for Checkout's return links (e.g. https://BlackFedora.example). */
  publicUrl: string;
  resendApiKey: string;
  emailFrom: string;
  storeCurrency: string;
  ga4MeasurementId: string;
  googleTagId: string;
  gtmContainerId: string;
  adsensePublisherId: string;
  googleCmpScriptUrl: string;
  loadredditPixel?: string;
 
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const adsensePublisherId = (env.ADSENSE_PUBLISHER_ID || '').trim();
  if (adsensePublisherId && !/^ca-pub-\d{16}$/.test(adsensePublisherId)) {
    throw new Error(
      'ADSENSE_PUBLISHER_ID must be an AdSense publisher ID (ca-pub- followed by 16 digits).',
    );
  }
  const googleCmpScriptUrl = (env.GOOGLE_CMP_SCRIPT_URL || '').trim();
  if (googleCmpScriptUrl) {
    let valid = false;
    try {
      const url = new URL(googleCmpScriptUrl);
      valid =
        !!adsensePublisherId &&
        url.origin === 'https://fundingchoicesmessages.google.com' &&
        !url.username &&
        !url.password &&
        !url.hash &&
        url.pathname === '/i/' + adsensePublisherId.slice(3);
    } catch {}
    if (!valid)
      throw new Error(
        'GOOGLE_CMP_SCRIPT_URL must be the Google-generated HTTPS Funding Choices script URL for your ADSENSE_PUBLISHER_ID.',
      );
  }
  const configuredGtmId = (env.GTM_CONTAINER_ID || '').trim();
  // Older deployments may put a direct Google tag ID in the container setting.
  // Route it to gtag.js; gtm.js only accepts actual GTM containers.
  const legacyGoogleTagId = /^(GT|G)-[A-Z0-9]+$/.test(configuredGtmId) ? configuredGtmId : '';
  const gtmContainerId = legacyGoogleTagId ? '' : configuredGtmId;
  const loadredditPixel = (env.REDDIT_PIXEL_ID || '').trim();
  // if (gtmContainerId && !/^GTM-[A-Z0-9]+$/.test(gtmContainerId)) {
  //   throw new Error(
  //     'GTM_CONTAINER_ID must be a Google Tag Manager container ID beginning with GTM-. For a direct Google tag beginning with GT- or G-, use GOOGLE_TAG_ID instead. Leave GTM_CONTAINER_ID blank to disable Tag Manager.',
  //   );
  // }
  const ga4MeasurementId = (env.GA4_MEASUREMENT_ID || '').trim();
  if (ga4MeasurementId && !/^G-[A-Z0-9]+$/.test(ga4MeasurementId)) {
    throw new Error('GA4_MEASUREMENT_ID must be a GA4 measurement ID beginning with G-.');
  }
  const googleTagId = (env.GOOGLE_TAG_ID || '').trim() || legacyGoogleTagId;
  if (googleTagId && !/^(GT|G)-[A-Z0-9]+$/.test(googleTagId)) {
    throw new Error('GOOGLE_TAG_ID must be a Google tag ID beginning with GT- or G-.');
  }
  const stripeSecretKey = (env.STRIPE_SECRET_KEY || '').trim();
  if (
    env.NODE_ENV === 'production' &&
    stripeSecretKey &&
    !/^(sk|rk)_live_\S+$/.test(stripeSecretKey)
  ) {
    throw new Error(
      'STRIPE_SECRET_KEY must be a live Stripe secret or restricted key (sk_live_... or rk_live_...) when NODE_ENV=production. Remove it to disable purchases.',
    );
  }
  return {
    port: Number(env.PORT) || 8788,
    host: env.HOST || '0.0.0.0',
    store: env.STORE === 'memory' ? 'memory' : 'sqlite',
    dbFile: env.DB_FILE || resolve(here, '../data/BlackFedora.sqlite'),
    clientDir: env.CLIENT_DIR || resolve(here, '../../client'),
    anthropicKey: env.ANTHROPIC_API_KEY || '',
    anthropicModel: env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
    trustProxy: env.TRUST_PROXY === '1',
    stripeSecretKey,
    stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET || '',
    publicUrl: env.PUBLIC_URL || '',
    resendApiKey: (env.RESEND_API_KEY || '').trim(),
    emailFrom: (env.EMAIL_FROM || '').trim(),
    storeCurrency: env.STORE_CURRENCY || 'usd',
    ga4MeasurementId,
    googleTagId,
    gtmContainerId,
    loadredditPixel,
    adsensePublisherId,
    googleCmpScriptUrl,
  };
}
