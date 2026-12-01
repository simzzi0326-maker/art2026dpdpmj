// 관리자 로그인 (아이디 + 비밀번호)
// - 선생님: Vercel 환경변수 ADMIN_ID / ADMIN_PASSWORD (전체 권한)
// - 학생 관리자: 선생님이 사이트에서 정한 아이디·비밀번호 (신청서·임원 명단·회장단·QR 제외)
import { store, adminRole, setAdminCookie, clearAdminCookie, samePassword, hashPassword, checkHashed, tooMany, readBody, send } from './_lib.js';

export default async function handler(req, res) {
  const role = adminRole(req);
  if (req.method === 'GET') {
    const out = { admin: !!role, role };
    if (role === 'teacher') { const a = await store.get('auth'); out.studentPw = !!(a && a.id); out.studentId = a?.id || ''; }
    return send(res, 200, out);
  }
  if (req.method === 'DELETE') { clearAdminCookie(req, res); return send(res, 200, { admin: false, role: null }); }

  if (req.method === 'PATCH') { // 학생 관리자 아이디·비밀번호 정하기·없애기 (선생님만)
    if (role !== 'teacher') return send(res, 401, { error: '선생님 관리자만 할 수 있습니다.' });
    const b = readBody(req);
    const id = String(b.id || '').trim().toLowerCase(), pw = String(b.password || '').trim();
    if (!id && !pw) { await store.set('auth', null); return send(res, 200, { studentPw: false, studentId: '' }); }
    if (!/^[a-z0-9_.-]{4,20}$/.test(id)) return send(res, 400, { error: '아이디는 영어 소문자·숫자 4~20자로 정해 주세요.' });
    if (pw.length < 8 || pw.length > 40) return send(res, 400, { error: '비밀번호는 8자 이상으로 정해 주세요.' });
    if (id === String(process.env.ADMIN_ID || '').toLowerCase()) return send(res, 400, { error: '선생님 아이디와 다르게 정해 주세요.' });
    await store.set('auth', { id, ...hashPassword(pw) });
    return send(res, 200, { studentPw: true, studentId: id });
  }

  if (req.method !== 'POST') return send(res, 405, { error: '허용되지 않은 요청입니다.' });
  const pw = process.env.ADMIN_PASSWORD, tid = String(process.env.ADMIN_ID || '').trim().toLowerCase();
  if (!pw || !tid) return send(res, 500, { error: '관리자 아이디·비밀번호가 아직 설정되지 않았습니다. (Vercel 환경변수 ADMIN_ID, ADMIN_PASSWORD)' });
  if (await tooMany(req, 'login', 8, 600)) return send(res, 429, { error: '비밀번호를 너무 많이 틀렸습니다. 10분 뒤에 다시 해 주세요.' });

  const b = readBody(req);
  const id = String(b.id || '').trim().toLowerCase(), given = String(b.password || '').trim();
  let who = null;
  if (samePassword(id, tid) && samePassword(given, pw)) who = 'teacher';
  else { const a = await store.get('auth'); if (a && a.id && samePassword(id, a.id) && checkHashed(given, a)) who = 'student'; }
  if (!who) return send(res, 401, { error: '아이디 또는 비밀번호가 맞지 않습니다.' });
  setAdminCookie(req, res, who);
  return send(res, 200, { admin: true, role: who });
}
