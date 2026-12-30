// Runs the unmodified server.ts inside a Web Worker: same middleware order, same routes, no network port.
type Handler = (req: any, res: any, next: () => void) => unknown;
interface Layer { prefix: string; exact: boolean; handler: Handler }

const layers: Layer[] = [];

class LocalResponse {
  statusCode = 200;
  headers: Record<string, string> = {};
  done: Promise<{ status: number; headers: Record<string, string>; body: any }>;
  private finish!: (v: any) => void;
  constructor() { this.done = new Promise((r) => (this.finish = r)); }
  setHeader(k: string, v: string) { this.headers[k.toLowerCase()] = String(v); return this; }
  status(code: number) { this.statusCode = code; return this; }
  json(data: unknown) {
    this.setHeader('content-type', 'application/json; charset=utf-8');
    this.send(JSON.stringify(data));
  }
  send(body: any) { this.finish({ status: this.statusCode, headers: this.headers, body }); }
  sendFile() { this.status(404).json({ error: 'not found' }); }
}

export async function handleLocalRequest(rawUrl: string) {
  const url = new URL(rawUrl, 'https://local.invalid');
  const res = new LocalResponse();
  const query = Object.fromEntries(url.searchParams);
  let i = 0;
  const next = (): void => {
    const layer = layers[i++];
    if (!layer) { res.status(404).json({ error: 'not found' }); return; }
    const p = url.pathname;
    const hit = layer.exact
      ? p === layer.prefix
      : layer.prefix === '' || p === layer.prefix || p.startsWith(layer.prefix + '/');
    if (!hit) { next(); return; }
    const req = { query, ip: 'local', socket: {}, headers: {}, path: layer.exact ? p : p.slice(layer.prefix.length) || '/' };
    Promise.resolve().then(() => layer.handler(req, res, next)).catch(() => res.status(500).json({ error: 'internal' }));
  };
  next();
  return res.done;
}

const pass: Handler = (_q, _s, n) => n();
function express() {
  return {
    set() {}, disable() {},
    use(a: string | Handler, b?: Handler) {
      layers.push(typeof a === 'string' ? { prefix: a, exact: false, handler: b! } : { prefix: '', exact: false, handler: a });
    },
    get(p: string, h: Handler) { layers.push({ prefix: p, exact: true, handler: h }); },
    listen() {},
  };
}
express.json = () => pass;
express.static = () => pass;
export default express;
