import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { assertPortFree } from './start-api.ts';

let server: Server | undefined;

afterEach(() => {
  server?.close();
  server = undefined;
});

describe('assertPortFree', () => {
  it('throws when something answers on the port', async () => {
    server = createServer((_request, response) => {
      response.writeHead(200).end('{}');
    });
    await new Promise<void>((resolve) => server?.listen(0, resolve));
    const port = (server.address() as AddressInfo).port;
    await expect(assertPortFree(port)).rejects.toThrow(`Port ${String(port)} is in use`);
  });

  it('does nothing when nothing answers', async () => {
    const probe = createServer();
    await new Promise<void>((resolve) => probe.listen(0, resolve));
    const port = (probe.address() as AddressInfo).port;
    await new Promise<void>((resolve) => {
      probe.close(() => {
        resolve();
      });
    });
    await expect(assertPortFree(port)).resolves.toBeUndefined();
  });
});
