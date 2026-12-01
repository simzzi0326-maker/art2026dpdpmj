// 화면 내용 읽기·쓰기
import { SECTIONS, TEACHER_ONLY, store, adminRole, readBody, send } from './_lib.js';

const MAX_BYTES = 900_000;
const q = (req, n) => req.query?.[n] ?? new URL(req.url, 'http://x').searchParams.get(n) ?? '';

function hidePhones(v) { // 축구 주장 연락처는 선생님에게만
  if (!v || !v.roster) return v;
  const roster = {};
  for (const [id, t] of Object.entries(v.roster)) roster[id] = { ...t, phone: '' };
  return { ...v, roster };
}

export default async function handler(req, res) {
  const role = adminRole(req);
  if (req.method === 'GET') {
    const want = String(q(req, 'keys') || '').split(',').filter((k) => SECTIONS.includes(k));
    const keys = want.length ? want : SECTIONS;
    const vals = await store.mget(keys.map((k) => 'site:' + k));
    const data = {};
    keys.forEach((k, i) => { if (vals[i] != null) data[k] = k === 'soccer' && role !== 'teacher' ? hidePhones(vals[i]) : vals[i]; });
    return send(res, 200, { data, admin: !!role, role, memory: store.memory });
  }
  if (req.method === 'PUT') {
    if (!role) return send(res, 401, { error: '관리자 로그인이 필요합니다.' });
    const key = String(q(req, 'key'));
    if (!SECTIONS.includes(key)) return send(res, 400, { error: '알 수 없는 항목입니다.' });
    if (role !== 'teacher' && TEACHER_ONLY.includes(key)) return send(res, 403, { error: '이 항목은 선생님만 고칠 수 있습니다.' });
    let { v } = readBody(req);
    if (v === undefined || v === null || typeof v !== 'object') return send(res, 400, { error: '내용이 비어 있습니다.' });
    if (JSON.stringify(v).length > MAX_BYTES) return send(res, 413, { error: '내용이 너무 큽니다.' });
    if (key === 'soccer' && role !== 'teacher' && v.roster) { // 학생 관리자가 저장해도 연락처는 그대로 둔다
      const old = (await store.get('site:soccer')) || {};
      for (const [id, t] of Object.entries(v.roster)) if (t && old.roster?.[id]) t.phone = old.roster[id].phone || '';
    }
    await store.set('site:' + key, v);
    return send(res, 200, { ok: true });
  }
  return send(res, 405, { error: '허용되지 않은 요청입니다.' });
}
