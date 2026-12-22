// Loaded into the board by test/notices.test.js only. Sends phone notices to the test instead of Google, and moves the clock on.
import http from 'node:http';
import { tune } from '../../lib/push.js';
import { tick } from '../../modules/notices/service.js';
const { LL_PUSH, LL_HOOK } = process.env, real = Date.now; let ahead = 0; Date.now = () => real() + ahead;
tune.fetch = async (url, o) => { const r = await fetch(LL_PUSH, { method: 'POST', headers: { ...o.headers, 'x-to': url }, body: o.body }); return r; };
http.createServer(async (q, s) => { ahead += Number(q.url.slice(1)) * 1000; await tick(); s.end('ok'); }).on('error', () => {}).listen(Number(LL_HOOK), '127.0.0.1').unref();
