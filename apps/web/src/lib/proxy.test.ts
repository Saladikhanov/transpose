import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiBaseUrl, proxyToApi } from './proxy.ts';

let server: Server | undefined;

async function startApi(
  handler: (request: IncomingMessage, response: ServerResponse) => void,
): Promise<string> {
  server = createServer(handler);
  await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
}

afterEach(async () => {
  const running = server;
  server = undefined;
  if (running === undefined) return;
  running.closeAllConnections();
  await new Promise<void>((resolve) => {
    running.close(() => {
      resolve();
    });
  });
});

describe('proxyToApi', () => {
  it('sends the path, the query and the body on, and returns the status and the body', async () => {
    const seen: string[] = [];
    const apiUrl = await startApi((request, response) => {
      let body = '';
      request.on('data', (chunk: Buffer) => (body += chunk.toString()));
      request.on('end', () => {
        seen.push(`${request.method ?? ''} ${request.url ?? ''} ${body}`);
        response.writeHead(201, { 'content-type': 'application/json' }).end('{"ok":true}');
      });
    });
    const request = new Request('http://web.test/api/projects/p1/plan?x=1', {
      method: 'PUT',
      body: '{"a":1}',
    });
    const response = await proxyToApi(request, ['projects', 'p1', 'plan'], apiUrl);
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ok: true });
    expect(seen).toEqual(['PUT /api/projects/p1/plan?x=1 {"a":1}']);
  });

  it('streams an event stream event by event, before the API is done', async () => {
    let finish: () => void = () => undefined;
    const apiUrl = await startApi((_request, response) => {
      response.writeHead(200, { 'content-type': 'text/event-stream' });
      response.write('data: first\n\n');
      finish = () => response.end('data: second\n\n');
    });
    const response = await proxyToApi(
      new Request('http://web.test/api/x', { method: 'POST' }),
      ['x'],
      apiUrl,
    );
    expect(response.headers.get('cache-control')).toBe('no-cache, no-transform');
    expect(response.headers.get('x-accel-buffering')).toBe('no');
    const reader = (response.body as ReadableStream<Uint8Array>).getReader();
    const first = await reader.read();
    expect(new TextDecoder().decode(first.value)).toBe('data: first\n\n');
    finish();
    const second = await reader.read();
    expect(new TextDecoder().decode(second.value)).toBe('data: second\n\n');
  });

  it('closes the connection to the API when the browser aborts', async () => {
    let closed: () => void = () => undefined;
    const apiClosed = new Promise<void>((resolve) => (closed = resolve));
    const apiUrl = await startApi((request, response) => {
      response.writeHead(200, { 'content-type': 'text/event-stream' });
      response.write('data: first\n\n');
      request.on('close', closed);
    });
    const abort = new AbortController();
    const request = new Request('http://web.test/api/x', { method: 'POST', signal: abort.signal });
    const response = await proxyToApi(request, ['x'], apiUrl);
    const reader = (response.body as ReadableStream<Uint8Array>).getReader();
    await reader.read();
    abort.abort();
    await expect(apiClosed).resolves.toBeUndefined();
  });

  it('answers 502 with a message when the API is not reachable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = await proxyToApi(new Request('http://web.test/api/x'), ['x'], 'http://127.0.0.1:1');
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ message: 'The server is not reachable. Try again in a minute.' });
  });
});

describe('proxyToApi safety', () => {
  it('refuses empty and dot segments, so a caller cannot leave /api', async () => {
    for (const path of [
      ['..', 'x'],
      ['.', 'x'],
      ['', 'x'],
    ]) {
      const response = await proxyToApi(new Request('http://web.test/api/x'), path, 'http://127.0.0.1:1');
      expect(response.status).toBe(400);
    }
  });

  it('does not pass on forwarding headers from the browser', async () => {
    let seen: IncomingMessage['headers'] = {};
    const apiUrl = await startApi((request, response) => {
      seen = request.headers;
      response.end('ok');
    });
    const request = new Request('http://web.test/api/x', {
      headers: {
        'x-forwarded-for': '1.2.3.4',
        'x-real-ip': '1.2.3.4',
        forwarded: 'for=1.2.3.4',
        'x-keep': 'yes',
      },
    });
    await (await proxyToApi(request, ['x'], apiUrl)).text();
    expect(seen['x-forwarded-for']).toBeUndefined();
    expect(seen['x-real-ip']).toBeUndefined();
    expect(seen['forwarded']).toBeUndefined();
    expect(seen['x-keep']).toBe('yes');
  });
});

describe('apiBaseUrl', () => {
  it('uses API_URL without a trailing slash, or the local API', () => {
    expect(apiBaseUrl({ API_URL: 'https://api.example.test/' })).toBe('https://api.example.test');
    expect(apiBaseUrl({})).toBe('http://localhost:4000');
  });
});
