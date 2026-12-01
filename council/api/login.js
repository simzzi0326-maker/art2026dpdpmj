// 관리자 로그인
// - 선생님: Vercel 환경변수 ADMIN_PASSWORD (전체 권한)
// - 학생 관리자: 선생님이 사이트에서 정한 비밀번호 (신청서·임원 명단·회장단·QR 제외)
import { store, adminRole, setAdminCookie, clearAdminCookie, samePassword, hashPassword, checkHashed, tooMany, readBody, send } from './_lib.js';

export default async function handler(req, res) {
  const role = adminRole(req);
  if (req.method === 'GET') {
    const out = { admin: !!role, role };
    if (role === 'teacher') out.studentPw = !!(await store.get('auth'));
    return send(res, 200, out);
  }
  if (req.method === 'DELETE') { clearAdminCookie(req, res); return send(res, 200, { admin: false, role: null }); }

  if (req.method === 'PATCH') { // 학생 관리자 비밀번호 정하기·없애기 (선생님만)
    if (role !== 'teacher') return send(res, 401, { error: '선생님 관리자만 할 수 있습니다.' });
    const pw = String(readBody(req).password || '').trim();
    if (!pw) { await store.set('auth', null); return send(res, 200, { studentPw: false }); }
    if (pw.length < 4 || pw.length > 30) return send(res, 400, { error: '비밀번호는 4~30자로 정해 주세요.' });
    if (process.env.ADMIN_PASSWORD && samePassword(pw, process.env.ADMIN_PASSWORD)) return send(res, 400, { error: '선생님 비밀번호와 다르게 정해 주세요.' });
    await store.set('auth', hashPassword(pw));
    return send(res, 200, { studentPw: true });
  }

  if (req.method !== 'POST') return send(res, 405, { error: '허용되지 않은 요청입니다.' });
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw) return send(res, 500, { error: '관리자 비밀번호가 아직 설정되지 않았습니다. (Vercel 환경변수 ADMIN_PASSWORD)' });
  if (await tooMany(req, 'login', 8, 600)) return send(res, 429, { error: '비밀번호를 너무 많이 틀렸습니다. 10분 뒤에 다시 해 주세요.' });

  const given = String(readBody(req).password || '').trim();
  let who = null;
  if (samePassword(given, pw)) who = 'teacher';
  else if (checkHashed(given, await store.get('auth'))) who = 'student';
  if (!who) return send(res, 401, { error: '비밀번호가 맞지 않습니다.' });
  setAdminCookie(req, res, who);
  return send(res, 200, { admin: true, role: who });
}
