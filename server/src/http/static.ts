import { readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { HttpError } from './protocol.ts';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

export async function serveStatic(
  request: IncomingMessage,
  response: ServerResponse,
  url: URL,
  root?: string,
): Promise<void> {
  if (!root || (request.method !== 'GET' && request.method !== 'HEAD'))
    throw new HttpError(404, 'not_found');
  const pathname = /^\/contact\/?$/.test(url.pathname) ? '/contact.html' : url.pathname;
  let path = normalize(decodeURIComponent(pathname));
  if (path.endsWith(sep) || path === '.') path = join(path, 'index.html');
  const file = join(root, path);
  if (file !== root && !file.startsWith(root + sep)) throw new HttpError(403, 'forbidden');
  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error('not a file');
    const data = await readFile(file);
    const immutable = /\.[a-f0-9]{12}\.png$/.test(file);
    response.writeHead(200, {
      'content-type': MIME[extname(file)] || 'application/octet-stream',
      'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
      'content-length': data.length,
    });
    response.end(request.method === 'HEAD' ? undefined : data);
  } catch {
    throw new HttpError(404, 'not_found');
  }
}
