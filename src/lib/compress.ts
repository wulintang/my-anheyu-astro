const COMPRESSIBLE = /^(?:text\/|application\/(?:json|javascript|xml|rss\+xml|atom\+xml|xhtml\+xml)|image\/svg\+xml)/i;
const MIN_BYTES = 1024;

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

async function brBytes(input: Uint8Array): Promise<Uint8Array | null> {
  try {
    const zlib = await import('node:zlib');
    const out = zlib.brotliCompressSync(input, {
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: 5,
      },
    });
    return new Uint8Array(out);
  } catch {
    return null;
  }
}

async function gzipBytes(input: Uint8Array): Promise<Uint8Array | null> {
  try {
    const stream = new Blob([input]).stream().pipeThrough(new CompressionStream('gzip'));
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
  const ae = request.headers.get('accept-encoding') || '';
  const canBr = accepts(ae, 'br');
  const canGzip = accepts(ae, 'gzip');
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
    if (canBr) {
      const out = await brBytes(buf);
      if (out && out.byteLength < body.byteLength) {
        body = out;
        encoding = 'br';
      }
    }
    if (!encoding && canGzip) {
      const out = await gzipBytes(buf);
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
