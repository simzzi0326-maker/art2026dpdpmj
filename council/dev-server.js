// 내 컴퓨터에서 시험하는 서버: node dev-server.js → http://localhost:3000
// (저장소 환경변수가 없으면 내용이 메모리에만 있고 서버를 끄면 사라집니다.)
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 3000);
process.env.ADMIN_ID ||= 'teacher'; // 내 컴퓨터 시험용 (실제 값은 Vercel 환경변수)
process.env.ADMIN_PASSWORD ||= 'test1234';

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost');
  try {
    if (u.pathname.startsWith('/api/')) {
      const name = u.pathname.slice(5).replace(/[^a-z]/g, '');
      const mod = await import(path.join(dir, 'api', name + '.js'));
      let raw = '';
      for await (const c of req) raw += c;
      req.body = raw ? JSON.parse(raw) : {};
      req.query = Object.fromEntries(u.searchParams);
      return await mod.default(req, res);
    }
    const file = u.pathname === '/' ? 'index.html' : u.pathname.slice(1);
    if (file.includes('..') || !/\.(html|ico|png|svg)$/.test(file)) { res.statusCode = 404; return res.end('not found'); }
    const body = await fs.readFile(path.join(dir, file));
    res.setHeader('Content-Type', file.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream');
    res.end(body);
  } catch (e) {
    res.statusCode = 500; res.end(String(e && e.message));
  }
}).listen(port, () => console.log(`http://localhost:${port}`));
