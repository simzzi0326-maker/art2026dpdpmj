// 응원 한마디: 학생은 로그인 없이 남기고, 관리자가 승인한 것만 화면에 흐른다.
import { store, isAdmin, tooMany, readBody, send, randomId } from './_lib.js';

const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const q = (req, n) => req.query?.[n] ?? new URL(req.url, 'http://x').searchParams.get(n) ?? '';

export default async function handler(req, res) {
  const admin = isAdmin(req);
  if (req.method === 'GET') {
    const all = await store.hgetall('cheer');
    const list = Object.entries(all).map(([id, c]) => ({ id, ...c })).sort((a, b) => b.at - a.at);
    if (admin) return send(res, 200, { list });
    return send(res, 200, { list: list.filter((c) => c.ok).slice(0, 60).map(({ text, by }) => ({ text, by })) });
  }
  if (req.method === 'POST') {
    const b = readBody(req);
    const text = clean(b.text, 40), by = clean(b.by, 12);
    if (!text) return send(res, 400, { error: '응원 한마디를 적어 주세요.' });
    if (await tooMany(req, 'cheer', 5, 3600)) return send(res, 429, { error: '응원은 한 시간에 5번까지 남길 수 있어요.' });
    const all = await store.hgetall('cheer');
    if (Object.values(all).filter((c) => !c.ok).length >= 300) return send(res, 429, { error: '승인을 기다리는 응원이 많아요. 조금 뒤에 다시 남겨 주세요.' });
    const id = Date.now().toString(36) + randomId(4);
    await store.hset('cheer', id, { text, by, at: Date.now(), ok: false });
    return send(res, 200, { ok: true });
  }
  if (!admin) return send(res, 401, { error: '관리자 로그인이 필요합니다.' });
  if (req.method === 'PATCH') {
    const { id, ok } = readBody(req);
    const c = await store.hget('cheer', String(id || ''));
    if (!c) return send(res, 404, { error: '없는 응원입니다.' });
    await store.hset('cheer', String(id), { ...c, ok: !!ok });
    return send(res, 200, { ok: true });
  }
  if (req.method === 'DELETE') {
    await store.hdel('cheer', String(q(req, 'id')));
    return send(res, 200, { ok: true });
  }
  return send(res, 405, { error: '허용되지 않은 요청입니다.' });
}
