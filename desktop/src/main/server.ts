// The small web server the phone talks to on the home Wi-Fi. It knows three
// things: who it is, how to link, and how to pass on a sealed message.

import * as http from 'node:http';
import { networkInterfaces } from 'node:os';
import type { Host } from '../../../src/sync/host';
import { PATH, PORT } from '../../../src/sync/secure';

const LIMIT = 32 * 1024 * 1024;

function read(req: http.IncomingMessage): Promise<any> {
  return new Promise((done, fail) => {
    const parts: Buffer[] = [];
    let size = 0;
    req.on('data', (b: Buffer) => {
      size += b.length;
      if (size > LIMIT) { fail(new Error('too big')); req.destroy(); } else parts.push(b);
    });
    req.on('end', () => { try { done(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch (e) { fail(e); } });
    req.on('error', fail);
  });
}

export class SyncServer {
  private server: http.Server | null = null;
  /** Why the phone can't get through, when it can't. */
  trouble: string | null = null;

  constructor(private host: Host, private port = PORT) {}

  get listening() { return !!this.server?.listening; }

  start(): Promise<void> {
    if (this.server) return Promise.resolve();
    const server = http.createServer((req, res) => {
      const say = (status: number, body: unknown) => {
        const text = JSON.stringify(body);
        res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text), 'Cache-Control': 'no-store' });
        res.end(text);
      };
      (async () => {
        const url = req.url?.split('?')[0];
        if (req.method === 'GET' && url === `${PATH}/hello`) return say(200, this.host.hello());
        // A web page open in a browser on this Wi-Fi can't send this without being let in first, and nothing here lets it in.
        if (req.method !== 'POST' || !req.headers['content-type']?.startsWith('application/json')) return say(404, {});
        if (url !== `${PATH}/link` && url !== `${PATH}/talk`) return say(404, {});
        const body = await read(req);
        const r = url === `${PATH}/link` ? await this.host.link(body) : await this.host.talk(body);
        say(r.status, r.body);
      })().catch(() => { if (!res.headersSent && !res.destroyed) say(400, {}); });
    });
    server.requestTimeout = 30000;
    server.headersTimeout = 10000;
    this.server = server;
    return new Promise(done => {
      server.once('error', (e: NodeJS.ErrnoException) => {
        this.server = null;
        this.trouble = e.code === 'EADDRINUSE'
          ? 'Another program on this PC is using the connection Iron Forge needs. Close it, then open Iron Forge again.'
          : `Iron Forge couldn't open its connection for the phone (${e.code ?? e.message}).`;
        done();
      });
      server.listen(this.port, '0.0.0.0', () => { this.trouble = null; done(); });
    });
  }

  async stop(): Promise<void> {
    const s = this.server;
    this.server = null;
    if (s) await new Promise<void>(r => { s.close(() => r()); s.closeAllConnections(); });
  }
}

/** This PC's addresses at home, the likeliest first: real cards before the ones virtual machines add. */
export function homeAddresses(): string[] {
  const all = Object.entries(networkInterfaces()).flatMap(([name, list]) =>
    (list ?? []).filter(a => a.family === 'IPv4' && !a.internal).map(a => ({ name, address: a.address })));
  const rank = (x: { name: string; address: string }) =>
    (/virtual|vethernet|vmware|vbox|docker|wsl|hyper|tailscale|vpn|tap|tun/i.test(x.name) ? 10 : 0) + (x.address.startsWith('192.168.') ? 0 : x.address.startsWith('10.') ? 1 : 2);
  return all.sort((a, b) => rank(a) - rank(b)).map(x => x.address);
}
