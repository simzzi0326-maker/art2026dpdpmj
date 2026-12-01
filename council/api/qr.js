// 단톡방 QR·활동 사진 보여 주기 (누구나 볼 수 있음, 이미지 파일만)
import { get } from '@vercel/blob';

export default async function handler(req, res) {
  const p = String(req.query?.p ?? new URL(req.url, 'http://x').searchParams.get('p') ?? '');
  if (!/^(qr|photo)\/[\w.-]+\.(png|jpg|webp)$/.test(p) || !process.env.BLOB_READ_WRITE_TOKEN) { res.statusCode = 404; return res.end('not found'); }
  try {
    const r = await get(p, { access: 'private' });
    if (!r || !r.stream) { res.statusCode = 404; return res.end('not found'); }
    const buf = Buffer.from(await new Response(r.stream).arrayBuffer());
    res.statusCode = 200;
    res.setHeader('Content-Type', p.endsWith('.png') ? 'image/png' : p.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.end(buf);
  } catch {
    res.statusCode = 404; return res.end('not found');
  }
}
