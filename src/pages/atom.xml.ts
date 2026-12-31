import type { APIRoute } from 'astro';
import { withGzip } from '../lib/compress';

function backendOrigin(): string {
  const origin = import.meta.env.PUBLIC_ANHEYU_ORIGIN;
  const apiBase = import.meta.env.PUBLIC_ANHEYU_API_BASE;
  if (origin) return String(origin).replace(/\/$/, '');
  if (apiBase) return String(apiBase).replace(/\/api\/?$/, '').replace(/\/$/, '');
  return '';
}

export const GET: APIRoute = async ({ request }) => {
  const origin = backendOrigin();
  if (!origin) {
    return new Response('<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"></feed>', {
      status: 200,
      headers: { 'content-type': 'application/atom+xml; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  try {
    const res = await fetch(`${origin}/atom.xml`, {
      headers: { accept: 'application/atom+xml, application/xml' },
    });
    const body = await res.text();
    return withGzip(request, new Response(body, {
      status: res.status,
      headers: { 'content-type': 'application/atom+xml; charset=utf-8', 'cache-control': 'public, max-age=1800' },
    }));
  } catch {
    return new Response('<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"></feed>', {
      status: 200,
      headers: { 'content-type': 'application/atom+xml; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
};
