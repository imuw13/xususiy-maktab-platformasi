'use strict';
/* Shlyuz: bitta ochiq manzil, yo'l bo'yicha xizmatlarga yo'naltiradi.
   /id -> xmp.id, /bank -> xmp.bank, /psixologik, /bsbchsb, /boshqaruv, qolgani -> asosiy Kundalik. */
const http = require('http');
const C = require('./shared/common');

const PORT = +process.env.PORT || 3000;
const UP = {
  '/id': process.env.ID_URL || 'http://127.0.0.1:3101',
  '/bank': process.env.BANK_URL || 'http://127.0.0.1:3102',
  '/boshqaruv': process.env.CONTROL_URL || 'http://127.0.0.1:3100',
  '/psixologik': process.env.PSY_URL || '',
  '/bsbchsb': process.env.BSB_URL || ''
};
const MAIN = process.env.MAIN_URL || 'http://127.0.0.1:3001';
const TRUST = process.env.TRUST_PROXY === '1';   // Render kabi proxy orqasida 1 qiling
const lastErr = {};

const page = (res, code, t) => { res.writeHead(code, { 'content-type': 'text/html; charset=utf-8' }); res.end('<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><body style="font-family:system-ui;max-width:520px;margin:40px auto;padding:0 16px"><h2>' + t + '</h2><p><a href="/">Bosh sahifa</a></p>'); };

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  let prefix = '', target = MAIN;
  for (const p in UP) if (u.pathname === p || u.pathname.startsWith(p + '/')) { prefix = p; target = UP[p]; break; }
  if (/(^|\/)internal(\/|$)/.test(u.pathname)) return page(res, 404, 'Topilmadi');   // ichki API tashqaridan yopiq
  if (prefix && u.pathname === prefix) { res.writeHead(301, { location: prefix + '/' + u.search }); return res.end(); }
  if (!target) return page(res, 503, 'Bu xizmat hali ishga tushirilmagan');
  const t = new URL(target), path = (prefix ? u.pathname.slice(prefix.length) || '/' : u.pathname) + u.search;
  const ip = (TRUST && String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress.replace('::ffff:', '');
  const headers = Object.assign({}, req.headers, { 'x-forwarded-for': ip, 'x-forwarded-prefix': prefix, host: t.host });
  const up = http.request({ hostname: t.hostname, port: t.port || 80, path, method: req.method, headers, timeout: 60000 }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  up.on('timeout', () => up.destroy(new Error('timeout')));
  up.on('error', e => {
    const k = prefix || '/';
    if (!lastErr[k] || Date.now() - lastErr[k] > 60000) { lastErr[k] = Date.now(); C.audit('shlyuz', { type: 'error', msg: (prefix || 'kundalik') + ' xizmati javob bermadi: ' + e.message, ip }); }
    if (!res.headersSent) page(res, 502, 'Xizmat hozir ishlamayapti. Birozdan keyin urinib ko\u2018ring.'); else res.end();
  });
  req.pipe(up);
}).listen(PORT, process.env.GATEWAY_HOST || '0.0.0.0', () => console.log('[shlyuz] http://localhost:' + PORT + '  (kundalik /, xmp.id /id, xmp.bank /bank, boshqaruv /boshqaruv)'));
