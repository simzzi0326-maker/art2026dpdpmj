// 임원 신청서: 학생 제출(로그인 없음), 관리자 목록·상태·삭제
import { store, isAdmin, tooMany, readBody, send, randomId } from './_lib.js';

const clean = (s, max) => String(s ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
const strip = ({ token, ...a }) => a;
const q = (req, name) => req.query?.[name] ?? new URL(req.url, 'http://x').searchParams.get(name) ?? '';

export default async function handler(req, res) {
  const admin = isAdmin(req);

  if (req.method === 'GET') {
    if (admin) {
      const [apps, rev] = await Promise.all([store.hgetall('apps'), store.hgetall('rev')]);
      const out = {};
      for (const [id, a] of Object.entries(apps)) out[id] = strip(a);
      return send(res, 200, { apps: out, rev });
    }
    // 학생: 자기 신청서만 (제출할 때 받은 확인 번호가 있어야 함)
    const sid = String(q(req, 'sid')), token = String(q(req, 'token'));
    if (!/^\d{5}$/.test(sid) || !token) return send(res, 401, { error: '관리자 로그인이 필요합니다.' });
    const a = await store.hget('apps', sid);
    if (!a || a.token !== token) return send(res, 404, { error: '신청서를 찾을 수 없습니다.' });
    return send(res, 200, { app: strip(a) });
  }

  if (req.method === 'POST') {
    const b = readBody(req);
    const a = {
      sid: clean(b.sid, 5), name: clean(b.name, 12), d1: clean(b.d1, 30), d2: clean(b.d2, 30),
      mot: clean(b.mot, 500), say: clean(b.say, 60),
    };
    if (a.d2 === a.d1) a.d2 = '';
    const bad = !/^\d{5}$/.test(a.sid) ? '학번을 5자리 숫자로 적어 주세요.' : !a.name ? '이름을 적어 주세요.' : !a.d1 ? '지원 부서(1지망)를 골라 주세요.' : !a.mot ? '지원 동기를 적어 주세요.' : '';
    if (bad) return send(res, 400, { error: bad });
    const now = Date.now();

    if (admin && b.paper) {
      const id = 'paper-' + randomId(6);
      await store.hset('apps', id, { ...a, paper: true, at: now, edited: now });
      return send(res, 200, { ok: true, id });
    }

    if (await tooMany(req, 'apply', 20, 3600)) return send(res, 429, { error: '잠시 뒤에 다시 제출해 주세요.' });
    const recruit = await store.get('site:recruit');
    if (!recruit || !recruit.open) return send(res, 403, { error: '지금은 신청 기간이 아닙니다.' });

    const old = await store.hget('apps', a.sid);
    if (old && old.token !== String(b.token || '')) {
      return send(res, 409, { error: '이미 이 학번으로 낸 신청서가 있습니다. 고치려면 처음 제출한 기기에서 하거나 담당 선생님께 말씀해 주세요.' });
    }
    const rec = { ...a, at: old?.at || now, edited: now, token: old?.token || randomId() };
    await store.hset('apps', a.sid, rec);
    return send(res, 200, { ok: true, token: rec.token, app: strip(rec) });
  }

  if (!admin) return send(res, 401, { error: '관리자 로그인이 필요합니다.' });

  if (req.method === 'PATCH') {
    const { id, st, memo } = readBody(req);
    if (!id) return send(res, 400, { error: '신청서를 고르세요.' });
    const r = { st: ['검토중', '면접', '합격', '불합격'].includes(st) ? st : '검토중', memo: clean(memo, 300) };
    await store.hset('rev', String(id), r);
    return send(res, 200, { ok: true, rev: r });
  }
  if (req.method === 'DELETE') {
    const id = String(q(req, 'id'));
    if (!id) return send(res, 400, { error: '신청서를 고르세요.' });
    await Promise.all([store.hdel('apps', id), store.hdel('rev', id)]);
    return send(res, 200, { ok: true });
  }
  return send(res, 405, { error: '허용되지 않은 요청입니다.' });
}
