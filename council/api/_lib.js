// 공용 도구: 저장소(Vercel Blob 비공개), 관리자 쿠키, 요청 제한
import crypto from 'node:crypto';
import { put, get, del, list } from '@vercel/blob';

export const SECTIONS = ['theme', 'banner', 'leaders', 'recruit', 'officers', 'plans', 'council', 'soccer', 'score', 'album', 'qr'];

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

// Vercel Blob(비공개 저장소)에 JSON 파일로 저장한다. 글 하나가 파일 하나.
function blobStore() {
  const mem = memoryStore(); // 요청 제한 카운터는 서버 인스턴스 메모리에만 둔다(가벼운 보호용)
  const file = (k) => `db/${k.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`;
  const hfile = (k, f) => `db/h/${k}/${encodeURIComponent(String(f)).replace(/%/g, '~')}.json`;
  async function read(p) {
    try {
      const r = await get(p, { access: 'private', useCache: false });
      if (!r || !r.stream) return null;
      return JSON.parse(await new Response(r.stream).text());
    } catch (e) {
      if (e && (e.name === 'BlobNotFoundError' || /not.?found/i.test(String(e.message)))) return null;
      throw e;
    }
  }
  const write = (p, v) => put(p, JSON.stringify(v), { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json', cacheControlMaxAge: 60 });
  async function listAll(prefix) {
    const out = []; let cursor;
    do { const r = await list({ prefix, cursor, limit: 1000 }); out.push(...r.blobs); cursor = r.hasMore ? r.cursor : undefined; } while (cursor);
    return out;
  }
  return {
    memory: false,
    get: (k) => read(file(k)),
    set: (k, v) => write(file(k), v),
    mget: (keys) => Promise.all(keys.map((k) => read(file(k)))),
    async hgetall(k) {
      const blobs = await listAll(`db/h/${k}/`);
      const vals = await Promise.all(blobs.map((b) => read(b.pathname)));
      const out = {};
      blobs.forEach((b, i) => { if (vals[i] != null) out[decodeURIComponent(b.pathname.slice(`db/h/${k}/`.length, -5).replace(/~/g, '%'))] = vals[i]; });
      return out;
    },
    hget: (k, f) => read(hfile(k, f)),
    hset: (k, f, v) => write(hfile(k, f), v),
    async hdel(k, f) { try { await del(hfile(k, f)); } catch { /* 없음 */ } },
    incr: (k, ttl) => mem.incr(k, ttl),
  };
}

export const store = process.env.BLOB_READ_WRITE_TOKEN ? blobStore() : memoryStore();

const SECRET = process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || 'local-dev-secret';
const COOKIE = 'sc27adm';
const HOURS = 12;

// 쿠키 = 만료시각.역할.서명  (역할: teacher = 선생님 전체 권한, student = 학생 관리자)
function sign(exp, role) {
  return `${exp}.${role}.` + crypto.createHmac('sha256', SECRET).update(`${exp}.${role}`).digest('base64url');
}
function cookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
}
function secure(req) {
  const host = String(req.headers.host || '');
  return !(host.startsWith('localhost') || host.startsWith('127.0.0.1'));
}
export function adminRole(req) {
  const c = cookies(req)[COOKIE];
  if (!c) return null;
  const [exp, role] = c.split('.');
  if (!Number(exp) || Number(exp) < Date.now() || !['teacher', 'student'].includes(role)) return null;
  const good = sign(exp, role);
  return c.length === good.length && crypto.timingSafeEqual(Buffer.from(c), Buffer.from(good)) ? role : null;
}
export const isAdmin = (req) => !!adminRole(req);
export const isTeacher = (req) => adminRole(req) === 'teacher';
// 학생 관리자가 고칠 수 없는 항목 (선생님만)
export const TEACHER_ONLY = ['leaders', 'recruit', 'officers', 'qr'];
export function setAdminCookie(req, res, role) {
  const exp = Date.now() + HOURS * 3600 * 1000;
  res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(sign(exp, role))}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${HOURS * 3600}${secure(req) ? '; Secure' : ''}`);
}
export function clearAdminCookie(req, res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure(req) ? '; Secure' : ''}`);
}
export function hashPassword(pw, salt = crypto.randomBytes(16).toString('base64url')) {
  return { salt, hash: crypto.scryptSync(String(pw), salt, 32).toString('base64url') };
}
export function checkHashed(pw, rec) {
  if (!rec || !rec.salt || !rec.hash) return false;
  const h = crypto.scryptSync(String(pw), rec.salt, 32);
  const want = Buffer.from(rec.hash, 'base64url');
  return h.length === want.length && crypto.timingSafeEqual(h, want);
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
