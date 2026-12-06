import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { EvalApi } from './api-client.ts';

const IDS = {
  projectId: '3f1c6a52-2b8e-4f6e-9a0e-0c5f2d9b7a11',
  screenId: '9b1c6a52-2b8e-4f6e-9a0e-0c5f2d9b7a22',
};
let server: Server | undefined;

async function serve(handler: Parameters<typeof createServer>[1]): Promise<EvalApi> {
  server = createServer(handler);
  await new Promise<void>((resolve) => server?.listen(0, resolve));
  return new EvalApi(`http://localhost:${String((server.address() as AddressInfo).port)}`);
}

afterEach(() => {
  server?.close();
  server = undefined;
});

describe('EvalApi.runStep', () => {
  it('reads events that arrive in pieces', async () => {
    const api = await serve((_request, response) => {
      response.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const first =
        'id: 0\nevent: step.started\ndata: {"id":0,"type":"step.started","step":"map"}\n\nid: 1\nevent: do';
      response.write(first);
      setTimeout(() => response.end('ne\ndata: {"id":1,"type":"done"}\n\n'), 20);
    });
    const events = await api.runStep(IDS, 'map', 5000);
    expect(events.map((event) => event.type)).toEqual(['step.started', 'done']);
  });

  it('throws when the API answers with an error status', async () => {
    const api = await serve((_request, response) => {
      response.writeHead(409).end('{}');
    });
    await expect(api.runStep(IDS, 'map', 5000)).rejects.toThrow('status 409');
  });

  it('throws when the API sends an event that is not valid', async () => {
    const api = await serve((_request, response) => {
      response.writeHead(200, { 'Content-Type': 'text/event-stream' });
      response.end('event: nonsense\ndata: {"id":0,"type":"nonsense"}\n\n');
    });
    await expect(api.runStep(IDS, 'analyze', 5000)).rejects.toThrow('not valid');
  });

  it('stops when the step takes longer than the time limit', async () => {
    const api = await serve((_request, response) => {
      response.writeHead(200, { 'Content-Type': 'text/event-stream' });
      response.write(': ping\n\n');
    });
    await expect(api.runStep(IDS, 'analyze', 100)).rejects.toThrow();
  });
});
