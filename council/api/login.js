// 관리자 로그인: 비밀번호는 Vercel 환경변수 ADMIN_PASSWORD 에만 있고, 서버에서 확인한다.
import { isAdmin, setAdminCookie, clearAdminCookie, samePassword, tooMany, readBody, send } from './_lib.js';

export default async function handler(req, res) {
  if (req.method === 'GET') return send(res, 200, { admin: isAdmin(req) });
  if (req.method === 'DELETE') { clearAdminCookie(req, res); return send(res, 200, { admin: false }); }
  if (req.method !== 'POST') return send(res, 405, { error: '허용되지 않은 요청입니다.' });

  const pw = process.env.ADMIN_PASSWORD;
  if (!pw) return send(res, 500, { error: '관리자 비밀번호가 아직 설정되지 않았습니다. (Vercel 환경변수 ADMIN_PASSWORD)' });
  if (await tooMany(req, 'login', 8, 600)) return send(res, 429, { error: '비밀번호를 너무 많이 틀렸습니다. 10분 뒤에 다시 해 주세요.' });

  const { password } = readBody(req);
  if (!samePassword(String(password || '').trim(), pw)) return send(res, 401, { error: '비밀번호가 맞지 않습니다.' });
  setAdminCookie(req, res);
  return send(res, 200, { admin: true });
}
