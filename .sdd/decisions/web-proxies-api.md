# The web app sends /api to the API through a route handler

- **Status:** Accepted
- **Date:** 2026-12-01
- **Spec:** 000-mvp

## Context

The browser must talk to one origin, so the web app needs no CORS and no second public address. The API streams events (decision [own-sse-events](own-sse-events.md)). A proxy that buffers or compresses an event stream breaks the live view. A proxy that does not close the API connection when the browser leaves keeps the model call running and costs money.

## Decision

`apps/web` has a route handler at `src/app/api/[...path]/route.ts`. It calls `proxyToApi` (`src/lib/proxy.ts`), which sends the request on with `fetch`, passes the body as a stream, and returns the answer body as a stream. `request.signal` goes to the upstream `fetch`, so a closed browser connection closes the API connection. `next.config.ts` sets `compress: false`. Event streams get `Cache-Control: no-cache, no-transform` and `X-Accel-Buffering: no`. The proxy refuses empty and dot path segments, so a caller cannot leave `/api`, and it drops `Forwarded`, `X-Forwarded-*` and `X-Real-IP` from the browser. The API address is `API_URL`, default `http://localhost:4000`.

## Alternatives considered

- **Next.js `rewrites`.** Less code. Rejected: we cannot test that it streams and aborts, and a change in the Next.js proxy would break it without a warning.
- **CORS between two origins.** Rejected: a second public address, preflight requests and cookie rules, with no gain.
- **Calling the API from server actions.** Rejected: a server action returns one result, not an event stream.

## Consequences

**Positive**

- Four tests prove the three behaviours that matter: events arrive one by one, an abort reaches the API, and an unreachable API gives a clear message.
- One origin for the browser.

**Negative**

- Every response passes through the web server. At a larger scale, the API should get its own public address behind a gateway.
