import { defineMiddleware } from 'astro:middleware';
import { runWithConfigScope } from './lib/anheyu';

export const onRequest = defineMiddleware((_context, next) =>
  runWithConfigScope(async () => {
    const response = await next();
    const type = response.headers.get('content-type') || '';
    if (/^text\/html/i.test(type) && !/charset=/i.test(type)) {
      const headers = new Headers(response.headers);
      headers.set('content-type', 'text/html; charset=utf-8');
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers
      });
    }
    return response;
  })
);
