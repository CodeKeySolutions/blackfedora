import type { Router } from '../http/router.ts';
import type { ServerServices } from '../http/services.ts';

export function registerPublicRoutes(router: Router, { options, payments }: ServerServices): void {
  router.add('GET', '/api/health', ({ json }) => json(200, { ok: true }));
  router.add('GET', '/api/config', ({ json }) =>
    json(200, {
      art: !!options.artDrawer,
      store: payments.enabled ? payments.mode : '',
      ga4MeasurementId: options.ga4MeasurementId || '',
      googleTagId: options.googleTagId || '',
      gtmContainerId: options.gtmContainerId || '',
      loadredditPixel: options.loadredditPixel || '',
      adsensePublisherId: options.adsensePublisherId || '',
      googleCmpScriptUrl: options.googleCmpScriptUrl || '',
    }),
  );
}
