import type { IncomingMessage } from 'node:http';

// A coarse filter, not authentication: non-browser clients can forge these headers.
const SCRIPT_AGENT =
  /(?:python|curl|wget|httpie|httpx|aiohttp|urllib|requests|scrapy|headless|phantomjs|selenium|playwright|puppeteer|axios|node-fetch|undici|go-http-client|libwww|okhttp|postmanruntime|insomnia|\bnode\b|\bjava\b)/i;

const SINGLE_HEADERS = new Set([
  'host',
  'user-agent',
  'accept',
  'origin',
  'sec-fetch-site',
  'sec-fetch-mode',
  'sec-fetch-dest',
  'sec-fetch-user',
]);

export function checkRequestHeaders(
  req: IncomingMessage,
  pathname: string,
): {
  status: number;
  code: string;
} | null {
  const seen = new Set<string>();
  for (let i = 0; i < req.rawHeaders.length; i += 2) {
    const name = req.rawHeaders[i].toLowerCase();
    if (SINGLE_HEADERS.has(name) && seen.has(name)) return { status: 400, code: 'invalid_headers' };
    seen.add(name);
  }
  // Public read-only resources for uptime monitors and ad seller verification.
  if (
    (pathname === '/api/health' || pathname === '/ads.txt') &&
    (req.method === 'GET' || req.method === 'HEAD')
  )
    return null;
  const agent = req.headers['user-agent'] || '';
  const accept = req.headers.accept || '';
  if (
    !agent.trim() ||
    agent.length > 1024 ||
    /[\x00-\x1f\x7f]/.test(agent) ||
    SCRIPT_AGENT.test(agent) ||
    !/^Mozilla\/5\.0\s/.test(agent) ||
    !/(?:AppleWebKit\/|Gecko\/)/.test(agent)
  ) {
    return { status: 403, code: 'browser_required' };
  }
  if (!accept.trim() || accept.length > 2048) return { status: 400, code: 'invalid_headers' };
  const site = req.headers['sec-fetch-site'];
  const mode = req.headers['sec-fetch-mode'];
  const dest = req.headers['sec-fetch-dest'];
  const user = req.headers['sec-fetch-user'];
  if (
    (site !== undefined &&
      !['same-origin', 'same-site', 'cross-site', 'none'].includes(String(site))) ||
    (mode !== undefined &&
      !['navigate', 'same-origin', 'no-cors', 'cors', 'websocket'].includes(String(mode))) ||
    (dest !== undefined && (typeof dest !== 'string' || !/^[a-z-]*$/.test(dest))) ||
    (user !== undefined && user !== '?1')
  )
    return { status: 400, code: 'invalid_headers' };
  // Metadata is optional for older browsers and non-secure local development.
  // When supplied, game API calls must come from this origin, not another site or tab navigation.
  if (pathname.startsWith('/api/')) {
    if (
      (site !== undefined && site !== 'same-origin') ||
      (mode !== undefined && mode !== 'cors' && mode !== 'same-origin') ||
      (dest !== undefined && dest !== 'empty')
    )
      return { status: 403, code: 'forbidden_origin' };
    const origin = req.headers.origin;
    if (origin !== undefined) {
      try {
        const parsed = new URL(origin);
        if (
          !['http:', 'https:'].includes(parsed.protocol) ||
          parsed.origin !== origin ||
          parsed.host !== req.headers.host
        ) {
          return { status: 403, code: 'forbidden_origin' };
        }
      } catch {
        return { status: 403, code: 'forbidden_origin' };
      }
    }
  }
  return null;
}
