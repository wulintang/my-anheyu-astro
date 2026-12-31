const COMPRESSIBLE = /^(?:text\/|application\/(?:json|javascript|xml|rss\+xml|atom\+xml|xhtml\+xml)|image\/svg\+xml)/i;
const MIN_BYTES = 1024;

interface ZlibLike {
  brotliCompressSync?: (input: Uint8Array, options?: Record<string, unknown>) => Uint8Array;
  gzipSync?: (input: Uint8Array, options?: Record<string, unknown>) => Uint8Array;
  constants?: Record<string, number>;
}

interface ZlibLoad {
  mod: ZlibLike | null;
}

let zlibLoad: Promise<ZlibLoad> | null = null;

function loadZlib(): Promise<ZlibLoad> {
  if (!zlibLoad) {
    zlibLoad = (async () => {
      const g = globalThis as unknown as { process?: { getBuiltinModule?: (id: string) => unknown } };
      try {
        const mod = g.process?.getBuiltinModule?.('zlib') as ZlibLike | undefined;
        if (mod?.brotliCompressSync) return { mod };
      } catch {}
      try {
        const moduleNs = (await import('node:module')) as unknown as {
          createRequire?: (url: string) => (id: string) => unknown;
        };
        const req = moduleNs.createRequire?.(import.meta.url);
        const mod = req?.('node:zlib') as ZlibLike | undefined;
        if (mod?.brotliCompressSync) return { mod };
      } catch {}
      try {
        const ns = (await import('node:zlib')) as unknown as ZlibLike & { default?: ZlibLike };
        const mod = ns?.brotliCompressSync ? ns : ns?.default;
        if (mod?.brotliCompressSync) return { mod: mod as ZlibLike };
      } catch {}
      return { mod: null };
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
  if (request.method === 'HEAD') return res;
  if (res.status < 200 || res.status === 204 || res.status === 304) return res;
  if (res.headers.has('content-encoding')) return res;
  const ct = res.headers.get('content-type') || '';
  if (!COMPRESSIBLE.test(ct)) return res;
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
    }
  }
  if (!canBr && !canGzip) return res;
  const declared = Number(res.headers.get('content-length') || '0');
  if (declared > 0 && declared < MIN_BYTES) return res;
  if (!res.body) return res;
  let buf: Uint8Array;
  try {
    buf = new Uint8Array(await res.arrayBuffer());
  } catch {
    return res;
  }
  const headers = new Headers(res.headers);
  appendVary(headers);
  let body: Uint8Array = buf;
  let encoding = '';
  if (buf.byteLength >= MIN_BYTES) {
    const { mod } = await loadZlib();
    if (mod) {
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
        } catch {}
      }
      if (!encoding && canGzip && mod.gzipSync) {
        try {
          const out = new Uint8Array(mod.gzipSync(buf));
          if (out.byteLength < body.byteLength) {
            body = out;
            encoding = 'gzip';
          }
        } catch {}
      }
    }
    if (!encoding && canGzip) {
      const out = await gzipByStream(buf);
      if (out && out.byteLength < body.byteLength) {
        body = out;
        encoding = 'gzip';
      }
    }
  }
  headers.set('content-length', String(body.byteLength));
  if (encoding) {
    headers.set('content-encoding', encoding);
  }
  return new Response(body, { status: res.status, statusText: res.statusText, headers });
}
