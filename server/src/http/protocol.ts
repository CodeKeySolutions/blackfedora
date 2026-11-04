import type { IncomingMessage, ServerResponse } from 'node:http';

/** An expected HTTP failure. Unexpected errors are logged and returned as 500. */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly extra?: Record<string, unknown>;

  constructor(status: number, code: string, extra?: Record<string, unknown>) {
    super(code);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export async function readBody(request: IncomingMessage, maxBytes: number): Promise<Buffer> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > maxBytes) throw new HttpError(413, 'too_large');
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

// Values are untrusted. Each feature validates the fields it consumes.
export type JsonObject = Record<string, any>;

export async function readJson(request: IncomingMessage): Promise<JsonObject> {
  const body = await readBody(request, 64 * 1024);
  if (!body.length) return {};
  try {
    const value = JSON.parse(body.toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('JSON object required');
    }
    return value;
  } catch {
    throw new HttpError(400, 'bad_json');
  }
}

export function sendJson(response: ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(data),
    'x-server-time': String(Date.now()),
  });
  response.end(data);
}

export function sendError(response: ServerResponse, error: unknown): void {
  if (response.headersSent) {
    response.end();
    return;
  }
  if (error instanceof HttpError) {
    sendJson(response, error.status, { error: error.code, ...error.extra });
    return;
  }
  console.error(error);
  sendJson(response, 500, { error: 'server_error' });
}
