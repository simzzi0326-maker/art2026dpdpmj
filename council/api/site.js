// 화면 내용(정·부회장, 모집 설정, 임원 명단, 계획, 대위원회, 축구대회, QR, 분위기) 읽기·쓰기
import { SECTIONS, store, isAdmin, readBody, send } from './_lib.js';

const MAX_BYTES = 900_000;

function forStudents(key, v) {
  // 축구 선수 명단의 주장 연락처는 관리자에게만 보낸다.
  if (key === 'soccer' && v && v.roster) {
    const roster = {};
    for (const [id, t] of Object.entries(v.roster)) roster[id] = { ...t, phone: '' };
    return { ...v, roster };
  }
  return v;
}

export default async function handler(req, res) {
  const admin = isAdmin(req);
  if (req.method === 'GET') {
    const vals = await store.mget(SECTIONS.map((k) => 'site:' + k));
    const data = {};
    SECTIONS.forEach((k, i) => { if (vals[i] != null) data[k] = admin ? vals[i] : forStudents(k, vals[i]); });
    return send(res, 200, { data, admin, memory: store.memory });
  }
  if (req.method === 'PUT') {
    if (!admin) return send(res, 401, { error: '관리자 로그인이 필요합니다.' });
    const key = String(req.query?.key || new URL(req.url, 'http://x').searchParams.get('key') || '');
    if (!SECTIONS.includes(key)) return send(res, 400, { error: '알 수 없는 항목입니다.' });
    const { v } = readBody(req);
    if (v === undefined || v === null || typeof v !== 'object') return send(res, 400, { error: '내용이 비어 있습니다.' });
    if (JSON.stringify(v).length > MAX_BYTES) return send(res, 413, { error: '내용이 너무 큽니다.' });
    await store.set('site:' + key, v);
    return send(res, 200, { ok: true });
  }
  return send(res, 405, { error: '허용되지 않은 요청입니다.' });
}
