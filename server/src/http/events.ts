import type { ServerResponse } from 'node:http';
import type { Topic } from '../../../shared/src/index.ts';

/** SSE sends invalidations after a transaction commits. Clients refetch their state. */
export class EventHub {
  private readonly clients = new Set<{
    res: ServerResponse;
    uid: string;
  }>();

  add(response: ServerResponse, uid: string): void {
    response.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-store',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    });
    response.write('retry: 3000\n\n');
    const client = { res: response, uid };
    this.clients.add(client);
    response.on('close', () => this.clients.delete(client));
  }

  broadcast(topics: Topic[], users: string[]): void {
    if (!topics.length && !users.length) return;
    for (const client of this.clients) {
      const data = JSON.stringify({ t: topics, me: users.includes(client.uid) });
      client.res.write(`event: change\ndata: ${data}\n\n`);
    }
  }

  ping(): void {
    for (const client of this.clients) client.res.write(': ping\n\n');
  }

  kick(uid: string): void {
    for (const client of this.clients) {
      if (client.uid === uid) client.res.end();
    }
  }

  close(): void {
    for (const client of this.clients) client.res.end();
    this.clients.clear();
  }
}
