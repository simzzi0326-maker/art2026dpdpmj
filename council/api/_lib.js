// 공용 도구: 저장소(Upstash Redis), 관리자 쿠키, 요청 제한
import crypto from 'node:crypto';
import { Redis } from '@upstash/redis';

export const SECTIONS = ['theme', 'leaders', 'recruit', 'officers', 'plans', 'council', 'soccer', 'qr'];

const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

// 저장소 환경변수가 없으면(내 컴퓨터에서 시험할 때) 메모리에 잠시 저장한다.
function memoryStore() {
  const g = globalThis.__councilMem || (globalThis.__councilMem = { kv: new Map(), h: new Map(), exp: new Map() });
  const hash = (k) => { if (!g.h.has(k)) g.h.set(k, new Map()); return g.h.get(k); };
  return {
    memory: true,
    async get(k) { return g.kv.has(k) ? structuredClone(g.kv.get(k)) : null; },
    async set(k, v) { g.kv.set(k, structuredClone(v)); },
    async mget(keys) { return keys.map((k) => (g.kv.has(k) ? structuredClone(g.kv.get(k)) : null)); },
    async hgetall(k) { return Object.fromEntries([...hash(k)].map(([f, v]) => [f, structuredClone(v)])); },
    async hget(k, f) { const v = hash(k).get(f); return v === undefined ? null : structuredClone(v); },
    async hset(k, f, v) { hash(k).set(f, structuredClone(v)); },
    async hdel(k, f) { hash(k).delete(f); },
    async incr(k, ttl) {
      const now = Date.now();
      if ((g.exp.get(k) || 0) < now) { g.kv.set(k, 0); g.exp.set(k, now + ttl * 1000); }
      const n = (g.kv.get(k) || 0) + 1; g.kv.set(k, n); return n;
    },
  };
}

function redisStore() {
  const r = new Redis({ url, token });
  return {
    memory: false,
    get: (k) => r.get(k),
    set: (k, v) => r.set(k, v),
    mget: (keys) => r.mget(...keys),
    hgetall: async (k) => (await r.hgetall(k)) || {},
    hget: (k, f) => r.hget(k, f),
    hset: (k, f, v) => r.hset(k, { [f]: v }),
    hdel: (k, f) => r.hdel(k, f),
    async incr(k, ttl) { const n = await r.incr(k); if (n === 1) await r.expire(k, ttl); return n; },
  };
}

export const store = url && token ? redisStore() : memoryStore();

const SECRET = process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || 'local-dev-secret';
const COOKIE = 'sc27adm';
const HOURS = 12;

function sign(exp) {
  return exp + '.' + crypto.createHmac('sha256', SECRET).update(String(exp)).digest('base64url');
}
function cookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
}
function secure(req) {
  const host = String(req.headers.host || '');
  return !(host.startsWith('localhost') || host.startsWith('127.0.0.1'));
}
export function isAdmin(req) {
  const c = cookies(req)[COOKIE];
  if (!c) return false;
  const exp = Number(c.split('.')[0]);
  if (!exp || exp < Date.now()) return false;
  const good = sign(exp);
  return c.length === good.length && crypto.timingSafeEqual(Buffer.from(c), Buffer.from(good));
}
export function setAdminCookie(req, res) {
  const exp = Date.now() + HOURS * 3600 * 1000;
  res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(sign(exp))}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${HOURS * 3600}${secure(req) ? '; Secure' : ''}`);
}
export function clearAdminCookie(req, res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure(req) ? '; Secure' : ''}`);
}
export function samePassword(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

function clientIp(req) {
  return String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';
}
// 같은 접속지에서 짧은 시간에 너무 많이 요청하면 막는다. (IP는 해시해서 잠깐만 보관)
export async function tooMany(req, name, max, seconds) {
  const who = crypto.createHash('sha256').update(clientIp(req) + SECRET).digest('base64url').slice(0, 16);
  return (await store.incr(`rl:${name}:${who}`, seconds)) > max;
}

export function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  return {};
}
export function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}
export const randomId = (n = 12) => crypto.randomBytes(n).toString('base64url');
