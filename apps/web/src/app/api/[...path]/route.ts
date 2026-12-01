import { apiBaseUrl, proxyToApi } from '../../../lib/proxy.ts';

interface Context {
  readonly params: Promise<{ path: string[] }>;
}

async function handle(request: Request, context: Context): Promise<Response> {
  const { path } = await context.params;
  return proxyToApi(request, path, apiBaseUrl(process.env));
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const DELETE = handle;
export const dynamic = 'force-dynamic';
