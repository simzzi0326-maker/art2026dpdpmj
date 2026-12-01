// 단톡방 QR·활동 사진 올리기·지우기 (관리자만). Vercel Blob 비공개 저장소에 넣고 /api/qr 로 보여 준다.
import { put, del } from '@vercel/blob';
import { isAdmin, readBody, send, randomId } from './_lib.js';

const MAX = 3 * 1024 * 1024;

export default async function handler(req, res) {
  if (!isAdmin(req)) return send(res, 401, { error: '관리자 로그인이 필요합니다.' });
  const b = readBody(req);
  const hasBlob = !!process.env.BLOB_READ_WRITE_TOKEN;

  if (req.method === 'POST') {
    const m = /^data:(image\/(png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(b.dataUrl || ''));
    if (!m) return send(res, 400, { error: 'PNG·JPG·WEBP 이미지만 올릴 수 있습니다.' });
    const buf = Buffer.from(m[3], 'base64');
    if (buf.length > MAX) return send(res, 413, { error: '이미지가 너무 큽니다. (3MB 이하)' });
    if (!hasBlob) return send(res, 200, { url: b.dataUrl, local: true }); // 내 컴퓨터에서 시험할 때
    const ext = m[2] === 'jpeg' ? 'jpg' : m[2];
    const dir = b.kind === 'photo' ? 'photo' : 'qr';
    const path = `${dir}/${Date.now()}-${randomId(6)}.${ext}`;
    await put(path, buf, { access: 'private', addRandomSuffix: false, contentType: m[1] });
    return send(res, 200, { url: '/api/qr?p=' + encodeURIComponent(path), path });
  }
  if (req.method === 'DELETE') {
    let p = String(b.url || '');
    const q = /[?&]p=([^&]+)/.exec(p); if (q) p = decodeURIComponent(q[1]);
    if (hasBlob && /^(qr|photo)\/[\w.-]+$/.test(p)) { try { await del(p); } catch { /* 이미 지워진 파일 */ } }
    return send(res, 200, { ok: true });
  }
  return send(res, 405, { error: '허용되지 않은 요청입니다.' });
}
