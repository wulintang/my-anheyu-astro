const COMPRESSIBLE = /^(?:text\/|application\/(?:json|javascript|xml|rss\+xml|atom\+xml|xhtml\+xml)|image\/svg\+xml)/i;
const MIN_BYTES = 1024;

interface ZlibLike {
  brotliCompressSync?: (input: Uint8Array, options?: Record<string, unknown>) => Uint8Array;
  gzipSync?: (input: Uint8Array, options?: Record<string, unknown>) => Uint8Array;
  constants?: Record<string, number>;
}

interface ZlibLoad {
  mod: ZlibLike | null;
  errors: string[];
}

let zlibLoad: Promise<ZlibLoad> | null = null;

function loadZlib(): Promise<ZlibLoad> {
  if (!zlibLoad) {
    zlibLoad = (async () => {
      const errors: string[] = [];
      const g = globalThis as unknown as { process?: { getBuiltinModule?: (id: string) => unknown } };
      try {
        const mod = g.process?.getBuiltinModule?.('zlib') as ZlibLike | undefined;
        if (mod?.brotliCompressSync) return { mod, errors };
      } catch (e) {
        errors.push('getBuiltinModule:' + String((e as Error)?.message || e));
      }
      try {
        const moduleNs = (await import('node:module')) as unknown as {
          createRequire?: (url: string) => (id: string) => unknown;
        };
        const req = moduleNs.createRequire?.(import.meta.url);
        const mod = req?.('node:zlib') as ZlibLike | undefined;
        if (mod?.brotliCompressSync) return { mod, errors };
      } catch (e) {
        errors.push('createRequire:' + String((e as Error)?.message || e));
      }
      try {
        const ns = (await import('node:zlib')) as unknown as ZlibLike & { default?: ZlibLike };
        const mod = ns?.brotliCompressSync ? ns : ns?.default;
        if (mod?.brotliCompressSync) return { mod: mod as ZlibLike, errors };
        errors.push('import:no-brotli');
      } catch (e) {
        errors.push('import:' + String((e as Error)?.message || e));
      }
      return { mod: null, errors };
    })();
  }
  return zlibLoad;
}

function appendVary(headers: Headers): void {
  const vary = headers.get('vary');
  if (!vary) {
    headers.set('vary', 'Accept-Encoding');
    return;
  }
  if (!/(?:^|,\s*)accept-encoding(?:$|\s*,)/i.test(vary)) {
    headers.set('vary', vary + ', Accept-Encoding');
  }
}

function accepts(header: string, encoding: string): boolean {
  if (!header) return false;
  for (const part of header.split(',')) {
    const pieces = part.trim().toLowerCase().split(';');
    if (pieces[0].trim() !== encoding) continue;
    const q = pieces.slice(1).map((p) => p.trim()).find((p) => p.startsWith('q='));
    if (q && Number(q.slice(2)) === 0) return false;
    return true;
  }
  return false;
}

async function gzipByStream(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined' || typeof Blob === 'undefined') return null;
  try {
    const stream = new Blob([input as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

export async function withGzip(request: Request, res: Response): Promise<Response> {
  const debug = /[?&]__compress_debug=1(?:&|#|$)/.test(request.url);
  const notes: string[] = [];
  const finish = (r: Response): Response => {
    if (!debug) return r;
    const h = new Headers(r.headers);
    h.set('x-compress-debug', (notes.join('; ') || 'ok').slice(0, 1500));
    return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
  };
  if (request.method === 'HEAD') return finish(res);
  if (res.status < 200 || res.status === 204 || res.status === 304) return finish(res);
  if (res.headers.has('content-encoding')) return finish(res);
  const ct = res.headers.get('content-type') || '';
  if (!COMPRESSIBLE.test(ct)) return finish(res);
  const rawAe = request.headers.get('accept-encoding') || '';
  const explicitAe = request.headers.get('x-accept-encoding') || '';
  const gatewayForcedIdentity = /^\s*identity\s*$/i.test(rawAe);
  const negotiated = explicitAe || (gatewayForcedIdentity ? '' : rawAe);
  let canBr = accepts(negotiated, 'br');
  let canGzip = accepts(negotiated, 'gzip');
  if (!canBr && !canGzip && !explicitAe && (!rawAe || gatewayForcedIdentity)) {
    const browserFetch = request.headers.has('sec-fetch-mode') || request.headers.has('sec-fetch-dest');
    if (browserFetch) {
      canBr = true;
      canGzip = true;
      notes.push('browser-fetch');
    }
  }
  if (!canBr && !canGzip) {
    notes.push('no-encoding ae=' + JSON.stringify(rawAe) + ' hdrs=' + Array.from(request.headers.keys()).join(','));
    return finish(res);
  }
  const declared = Number(res.headers.get('content-length') || '0');
  if (declared > 0 && declared < MIN_BYTES) return finish(res);
  if (!res.body) return finish(res);
  let buf: Uint8Array;
  try {
    buf = new Uint8Array(await res.arrayBuffer());
  } catch (e) {
    notes.push('read:' + String((e as Error)?.message || e));
    return finish(res);
  }
  const headers = new Headers(res.headers);
  appendVary(headers);
  let body: Uint8Array = buf;
  let encoding = '';
  if (buf.byteLength >= MIN_BYTES) {
    const { mod, errors } = await loadZlib();
    if (!mod && errors.length) notes.push('zlib:' + errors.join('|'));
    if (mod) {
      notes.push('zlib=ok');
      if (canBr && mod.brotliCompressSync) {
        try {
          const out = new Uint8Array(
            mod.brotliCompressSync(buf, {
              params: { [mod.constants?.BROTLI_PARAM_QUALITY ?? 1]: 5 },
            })
          );
          if (out.byteLength < body.byteLength) {
            body = out;
            encoding = 'br';
          }
        } catch (e) {
          notes.push('br:' + String((e as Error)?.message || e));
        }
      }
      if (!encoding && canGzip && mod.gzipSync) {
        try {
          const out = new Uint8Array(mod.gzipSync(buf));
          if (out.byteLength < body.byteLength) {
            body = out;
            encoding = 'gzip';
          }
        } catch (e) {
          notes.push('zlib-gzip:' + String((e as Error)?.message || e));
        }
      }
    }
    if (!encoding && canGzip) {
      const out = await gzipByStream(buf);
      if (out && out.byteLength < body.byteLength) {
        body = out;
        encoding = 'gzip';
      } else if (!out) {
        notes.push('cs-failed:' + typeof CompressionStream + '/' + typeof Blob);
      }
    }
  }
  headers.set('content-length', String(body.byteLength));
  if (encoding) {
    headers.set('content-encoding', encoding);
    notes.push('enc=' + encoding);
  } else {
    notes.push('enc=none canBr=' + canBr + ' canGzip=' + canGzip);
  }
  return finish(new Response(body, { status: res.status, statusText: res.statusText, headers }));
}
