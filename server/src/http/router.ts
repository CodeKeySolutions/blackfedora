import type { IncomingMessage, ServerResponse } from 'node:http';
import type { JsonObject } from './protocol.ts';
import { readJson, sendJson } from './protocol.ts';

export interface RequestContext {
  request: IncomingMessage;
  response: ServerResponse;
  url: URL;
  readJson(): Promise<JsonObject>;
  json(status: number, body: unknown): void;
}

export type RouteHandler = (context: RequestContext) => void | Promise<void>;

/** Exact method/path routing. Features register explicitly; no scanning or global state. */
export class Router {
  private readonly routes = new Map<string, RouteHandler>();

  add(method: string, path: string, handler: RouteHandler): void {
    const key = `${method} ${path}`;
    if (this.routes.has(key)) throw new Error(`Duplicate route: ${key}`);
    this.routes.set(key, handler);
  }

  async handle(request: IncomingMessage, response: ServerResponse, url: URL): Promise<boolean> {
    const handler = this.routes.get(`${request.method} ${url.pathname}`);
    if (!handler) return false;
    await handler({
      request,
      response,
      url,
      readJson: () => readJson(request),
      json: (status, body) => sendJson(response, status, body),
    });
    return true;
  }
}
