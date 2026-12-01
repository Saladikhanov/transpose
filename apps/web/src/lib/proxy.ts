const REQUEST_HEADERS_TO_DROP = [
  'host',
  'connection',
  'keep-alive',
  'transfer-encoding',
  'upgrade',
  'forwarded',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-real-ip',
];
const RESPONSE_HEADERS_TO_DROP = [
  'content-encoding',
  'content-length',
  'connection',
  'keep-alive',
  'transfer-encoding',
];

/** The address of the API. `API_URL` overrides the default of the local development API. */
export function apiBaseUrl(env: Readonly<Record<string, string | undefined>>): string {
  return (env['API_URL'] ?? 'http://localhost:4000').replace(/\/$/, '');
}

function without(headers: Headers, names: readonly string[]): Headers {
  const copy = new Headers(headers);
  for (const name of names) copy.delete(name);
  return copy;
}

/**
 * Sends a browser request on to the API and streams the answer back (decision `web-proxies-api`).
 * The body is not read into memory, so an event stream reaches the browser event by event.
 * `request.signal` ends when the browser closes the connection; it also closes the connection to the API,
 * so the API stops the model call.
 */
export async function proxyToApi(
  request: Request,
  path: readonly string[],
  apiUrl: string,
): Promise<Response> {
  if (path.some((segment) => segment === '' || segment === '.' || segment === '..')) {
    return Response.json({ message: 'The address is not valid.' }, { status: 400 });
  }
  const target = `${apiUrl}/api/${path.map(encodeURIComponent).join('/')}${new URL(request.url).search}`;
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers: without(request.headers, REQUEST_HEADERS_TO_DROP),
      body: hasBody ? request.body : null,
      signal: request.signal,
      redirect: 'manual',
      ...(hasBody ? { duplex: 'half' } : {}),
    });
  } catch (error) {
    if (request.signal.aborted) throw error;
    console.error('The API did not answer.', error);
    return Response.json({ message: 'The server is not reachable. Try again in a minute.' }, { status: 502 });
  }
  const headers = without(upstream.headers, RESPONSE_HEADERS_TO_DROP);
  if (headers.get('content-type')?.startsWith('text/event-stream') === true) {
    headers.set('cache-control', 'no-cache, no-transform');
    headers.set('x-accel-buffering', 'no');
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}
