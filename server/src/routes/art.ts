import { cleanDesc } from '../../../shared/src/index.ts';
import { HttpError } from '../http/protocol.ts';
import type { RouteHandler, Router } from '../http/router.ts';
import type { ServerServices } from '../http/services.ts';
import { createFigureRenderer, figureSource } from '../raster-art.ts';

export function registerArtRoutes(router: Router, services: ServerServices): void {
  const { sessions, limits, options } = services;
  const figures = createFigureRenderer();
  router.add('POST', '/api/art/draw', async ({ request, url, readJson, json }) => {
    const uid = await sessions.requirePlayer(request, url);
    if (!options.artDrawer) throw new HttpError(501, 'art_disabled');
    if (!limits.art.take(uid)) throw new HttpError(429, 'slow_down');
    const body = await readJson();
    const kind = body.kind === 'crest' ? 'crest' : 'portrait';
    const description = cleanDesc(body.desc);
    if (description.length < 4) throw new HttpError(400, 'describe_it');
    let inner: string | null;
    try {
      inner = await options.artDrawer(kind, description);
    } catch (error) {
      console.warn('art failed', (error as Error).message);
      throw new HttpError(502, 'artist_failed');
    }
    json(inner ? 200 : 422, inner ? { inner } : { error: 'unusable' });
  });
  const renderFigure: RouteHandler = async ({ request, response, url }) => {
    let source: string;
    try {
      source = figureSource(url.searchParams);
    } catch {
      throw new HttpError(400, 'invalid_art');
    }
    const key = figures.key(source);
    const etag = '"' + key + '"';
    const headers = {
      'content-type': 'image/png',
      'cache-control': 'public, max-age=86400',
      etag,
      'x-content-type-options': 'nosniff',
    };
    if (request.headers['if-none-match'] === etag) {
      response.writeHead(304, headers);
      response.end();
      return;
    }
    let png: Buffer;
    try {
      png = await figures.render(key, source);
    } catch (error) {
      throw new HttpError((error as Error).message === 'busy' ? 503 : 422, 'image_unavailable');
    }
    response.writeHead(200, { ...headers, 'content-length': png.length });
    response.end(request.method === 'HEAD' ? undefined : png);
  };
  router.add('GET', '/art/figure.png', renderFigure);
  router.add('HEAD', '/art/figure.png', renderFigure);
}
