/**
 * Tiny Redis client over the Upstash REST API (what Vercel's "Upstash for Redis" / KV integration gives you).
 * Reads KV_REST_API_URL + KV_REST_API_TOKEN, or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN.
 * Without them it falls back to process memory, which is fine for a quick test but is wiped whenever
 * Vercel starts a fresh function, so a real pilot needs the Redis integration.
 */
type Cmd = (string | number)[];

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';

export const kvPersistent = Boolean(URL_ && TOKEN);

const g = globalThis as unknown as { __paMem?: Map<string, { v: string; exp: number }> };
const mem = (g.__paMem ??= new Map());

function memGet(k: string) {
  const e = mem.get(k);
  if (!e) return null;
  if (e.exp && e.exp < Date.now()) { mem.delete(k); return null; }
  return e.v;
}

async function run(cmd: Cmd): Promise<unknown> {
  if (kvPersistent) {
    const res = await fetch(URL_, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(cmd.map(String)),
      cache: 'no-store',
    });
    const j = (await res.json()) as { result?: unknown; error?: string };
    if (!res.ok || j.error) throw new Error(`Redis ${cmd[0]} failed: ${j.error || res.status}`);
    return j.result ?? null;
  }
  const [op, k, ...rest] = cmd.map(String);
  switch (op.toUpperCase()) {
    case 'GET': return memGet(k);
    case 'SET': {
      const nx = rest.includes('NX');
      const pxI = rest.indexOf('PX'); const exI = rest.indexOf('EX');
      const ttl = pxI >= 0 ? Number(rest[pxI + 1]) : exI >= 0 ? Number(rest[exI + 1]) * 1000 : 0;
      if (nx && memGet(k) !== null) return null;
      mem.set(k, { v: rest[0], exp: ttl ? Date.now() + ttl : 0 });
      return 'OK';
    }
    case 'DEL': return mem.delete(k) ? 1 : 0;
    case 'INCR': { const n = Number(memGet(k) || 0) + 1; const e = mem.get(k); mem.set(k, { v: String(n), exp: e?.exp || 0 }); return n; }
    case 'EXPIRE': { const e = mem.get(k); if (e) e.exp = Date.now() + Number(rest[0]) * 1000; return e ? 1 : 0; }
    case 'MGET': return [k, ...rest].map((x) => memGet(x));
    case 'LPUSH': { const l = JSON.parse(memGet(k) || '[]') as string[]; l.unshift(...rest.reverse()); mem.set(k, { v: JSON.stringify(l), exp: 0 }); return l.length; }
    case 'LTRIM': { const l = JSON.parse(memGet(k) || '[]') as string[]; mem.set(k, { v: JSON.stringify(l.slice(Number(rest[0]), Number(rest[1]) + 1)), exp: 0 }); return 'OK'; }
    case 'LRANGE': { const l = JSON.parse(memGet(k) || '[]') as string[]; const end = Number(rest[1]); return l.slice(Number(rest[0]), end < 0 ? undefined : end + 1); }
    default: throw new Error(`memory kv: ${op} not supported`);
  }
}

export const kv = {
  async get<T>(key: string): Promise<T | null> {
    const v = (await run(['GET', key])) as string | null;
    return v === null ? null : (JSON.parse(v) as T);
  },
  async set(key: string, value: unknown, ttlSeconds?: number) {
    await run(ttlSeconds ? ['SET', key, JSON.stringify(value), 'EX', ttlSeconds] : ['SET', key, JSON.stringify(value)]);
  },
  async del(key: string) { await run(['DEL', key]); },
  /** Adds one; sets the expiry when the key is new. */
  async incr(key: string, ttlSeconds?: number): Promise<number> {
    const n = Number(await run(['INCR', key]));
    if (ttlSeconds && n === 1) await run(['EXPIRE', key, ttlSeconds]);
    return n;
  },
  /** Raw string values (counters), null when missing. */
  async mgetRaw(keys: string[]): Promise<(string | null)[]> {
    if (!keys.length) return [];
    const out: (string | null)[] = [];
    for (let i = 0; i < keys.length; i += 200) out.push(...(((await run(['MGET', ...keys.slice(i, i + 200)])) as (string | null)[]) || []));
    return out;
  },
  /** True if the key was free (and is now taken). */
  async claim(key: string, ttlMs: number): Promise<boolean> {
    return (await run(['SET', key, '1', 'NX', 'PX', ttlMs])) === 'OK';
  },
  /** Takes a lock with an owner token; false if someone else holds it. */
  async lock(key: string, token: string, ttlMs: number): Promise<boolean> {
    return (await run(['SET', key, token, 'NX', 'PX', ttlMs])) === 'OK';
  },
  /** Releases a lock only if this token still owns it. */
  async unlock(key: string, token: string) {
    const v = (await run(['GET', key])) as string | null;
    if (v === token) await run(['DEL', key]);
  },
  async push(key: string, value: unknown, keep: number) {
    await run(['LPUSH', key, JSON.stringify(value)]);
    await run(['LTRIM', key, 0, keep - 1]);
  },
  async list<T>(key: string, n: number): Promise<T[]> {
    const l = ((await run(['LRANGE', key, 0, n - 1])) as string[] | null) || [];
    return l.map((s) => JSON.parse(s) as T);
  },
};
