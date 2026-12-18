'use strict';
/* Platforma umumiy kutubxonasi (hech qanday tashqi paketsiz).
   Har bir xizmat (id, bank, boshqaruv, ...) shu faylni ishlatadi: HTTP, saqlash, parol, token, jurnal. */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

/* ---------- sozlamalar ---------- */
const PLATFORM_KEY = process.env.PLATFORM_KEY || 'dev-platform-key-change-me';   // xizmatlar bir-biriga shu kalit bilan ishonadi
const CONTROL_URL = process.env.CONTROL_URL || 'http://127.0.0.1:3100';
if (PLATFORM_KEY === 'dev-platform-key-change-me' && process.env.NODE_ENV === 'production') {
  console.error('XAVFSIZLIK: PLATFORM_KEY o\u2018rnatilmagan'); process.exit(1);
}

class HttpError extends Error { constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra; } }
const fail = (status, msg, extra) => { throw new HttpError(status, msg, extra); };

/* ---------- saqlash: JSON fayl, kechiktirilgan va atomik yozish ---------- */
function store(file, def) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let d = def; try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { }
  for (const k in def) if (d[k] === undefined) d[k] = def[k];
  let timer = null;
  const write = () => { const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(d)); fs.renameSync(tmp, file); };
  const s = {
    d,
    save() { if (timer) return; timer = setTimeout(() => { timer = null; try { write(); } catch (e) { console.error('saqlashda xato', e.message); } }, 250); },
    flush() { if (timer) { clearTimeout(timer); timer = null; } write(); }
  };
  process.on('SIGTERM', () => { try { s.flush(); } catch (e) { } process.exit(0); });
  process.on('SIGINT', () => { try { s.flush(); } catch (e) { } process.exit(0); });
  return s;
}

/* ---------- parol va token ---------- */
function hashPw(pw) { const salt = crypto.randomBytes(16).toString('hex'); return salt + '$' + crypto.scryptSync(String(pw), salt, 32).toString('hex'); }
function checkPw(pw, h) {
  if (!h || typeof pw !== 'string') return false;
  const [salt, hex] = String(h).split('$'); if (!salt || !hex) return false;
  const a = crypto.scryptSync(pw, salt, 32), b = Buffer.from(hex, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const b64 = b => Buffer.from(b).toString('base64url');
const mac = s => crypto.createHmac('sha256', PLATFORM_KEY).update(s).digest('base64url');
function sign(payload, ttlSec) {
  const p = b64(JSON.stringify(Object.assign({}, payload, { exp: Math.floor(Date.now() / 1000) + (ttlSec || 3600) })));
  return p + '.' + mac(p);
}
function verify(tok, aud) {
  if (typeof tok !== 'string' || tok.length > 2000) return null;
  const [p, m] = tok.split('.'); if (!p || !m) return null;
  const e = mac(p); if (e.length !== m.length || !crypto.timingSafeEqual(Buffer.from(e), Buffer.from(m))) return null;
  let o; try { o = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')); } catch (x) { return null; }
  if (!o || o.exp < Date.now() / 1000) return null;
  if (aud && o.aud !== aud) return null;
  return o;
}
function sameKey(a) { const x = Buffer.from(String(a || '')), y = Buffer.from(PLATFORM_KEY); return x.length === y.length && crypto.timingSafeEqual(x, y); }
const rid = (n = 8) => crypto.randomBytes(n).toString('hex');

/* ---------- tezlikni cheklash ---------- */
const buckets = new Map();
function limit(key, max, windowMs) {
  const now = Date.now(); let b = buckets.get(key);
  if (!b || b.t < now) { b = { n: 0, t: now + windowMs }; buckets.set(key, b); }
  b.n++; return b.n <= max;
}
function limitReset(key) { buckets.delete(key); }
function limitCount(key) { const b = buckets.get(key); return b && b.t > Date.now() ? b.n : 0; }
setInterval(() => { const n = Date.now(); for (const [k, b] of buckets) if (b.t < n) buckets.delete(k); }, 60000).unref();

/* ---------- jurnal: boshqaruv markaziga yuborish ---------- */
const queue = []; let sending = false;
function audit(svc, ev) {
  if (queue.length > 3000) queue.shift();
  queue.push(Object.assign({ svc, t: Date.now() }, ev)); pump();
}
async function pump() {
  if (sending || !queue.length) return; sending = true;
  while (queue.length) {
    const batch = queue.slice(0, 50);
    try {
      const r = await fetch(CONTROL_URL + '/api/log', { method: 'POST', headers: { 'content-type': 'application/json', 'x-platform-key': PLATFORM_KEY }, body: JSON.stringify({ events: batch }), signal: AbortSignal.timeout(4000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      queue.splice(0, batch.length);
    } catch (e) { break; }   // markaz o'chiq: keyinroq qayta uriniladi
  }
  sending = false; setTimeout(pump, 5000).unref();
}

/* ---------- xizmatlararo so'rov ---------- */
async function call(baseUrl, p, body, extra) {
  const r = await fetch(baseUrl + p, { method: body === undefined ? 'GET' : 'POST', headers: Object.assign({ 'content-type': 'application/json', 'x-platform-key': PLATFORM_KEY }, extra || {}), body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(8000) });
  let j = {}; try { j = await r.json(); } catch (e) { }
  if (!r.ok) throw new HttpError(r.status, j.error || 'Xizmat javob bermadi', j);
  return j;
}

/* ---------- HTTP ilova ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon' };
const SHARED_DIR = __dirname;

function createApp(name, opts) {
  opts = opts || {};
  const routes = [], pub = opts.publicDir, A = { name, routes };
  A.route = (method, pattern, fn, o) => {
    const keys = []; const re = new RegExp('^' + pattern.replace(/:([a-z]+)/gi, (m, k) => { keys.push(k); return '([^/]+)'; }) + '$');
    routes.push({ method, re, keys, fn, o: o || {} });
  };
  A.get = (p, fn, o) => A.route('GET', p, fn, o);
  A.post = (p, fn, o) => A.route('POST', p, fn, o);
  A.audit = (ctx, type, msg, meta) => audit(name, { type, msg, meta, user: ctx && ctx.who, role: ctx && ctx.role, ip: ctx && ctx.ip });

  const cache = {};
  function serveFile(res, file, req) {
    let st; try { st = fs.statSync(file); if (!st.isFile()) return false; } catch (e) { return false; }
    const c = cache[file]; let buf;
    if (c && c.m === st.mtimeMs) buf = c.b; else { buf = fs.readFileSync(file); cache[file] = { m: st.mtimeMs, b: buf }; }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : buf); return true;
  }

  A.server = http.createServer(async (req, res) => {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim().replace('::ffff:', '');
    const u = new URL(req.url, 'http://x'), pn = u.pathname;
    const send = (status, obj, hdr) => { res.writeHead(status, Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }, hdr || {})); res.end(JSON.stringify(obj)); };
    try {
      if (pn === '/health') return send(200, { ok: true, svc: name, up: Math.round(process.uptime()) });
      if (req.method === 'GET' || req.method === 'HEAD') {
        if (pn.startsWith('/_shared/')) { const f = path.join(SHARED_DIR, path.basename(pn)); if (serveFile(res, f, req)) return; }
        if (pub && !pn.startsWith('/api/') && !pn.startsWith('/internal/')) {
          let rel = pn === '/' ? '/index.html' : pn; if (rel.includes('..')) return send(400, { error: 'Noto\u2018g\u2018ri yo\u2018l' });
          if (serveFile(res, path.join(pub, rel), req)) return;
        }
      }
      for (const r of routes) {
        if (r.method !== req.method) continue; const m = r.re.exec(pn); if (!m) continue;
        const ctx = { req, res, ip, query: Object.fromEntries(u.searchParams), params: {}, body: {} };
        r.keys.forEach((k, i) => ctx.params[k] = decodeURIComponent(m[i + 1]));
        if (r.o.internal && !sameKey(req.headers['x-platform-key'])) return send(403, { error: 'Taqiqlangan' });
        if (req.method === 'POST') {
          const chunks = []; let n = 0;
          for await (const c of req) { n += c.length; if (n > (r.o.maxBody || 300000)) throw new HttpError(413, 'Ma\u2019lumot juda katta'); chunks.push(c); }
          if (n) { try { ctx.body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (e) { throw new HttpError(400, 'JSON noto\u2018g\u2018ri'); } }
          if (!ctx.body || typeof ctx.body !== 'object' || Array.isArray(ctx.body)) ctx.body = {};
        }
        const auth = String(req.headers.authorization || ''); ctx.token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
        if (r.o.aud) {
          const p = verify(ctx.token, r.o.aud); if (!p) throw new HttpError(401, 'Qaytadan kiring');
          ctx.auth = p; ctx.who = p.sub; ctx.role = r.o.aud;
        }
        const out = await r.fn(ctx);
        return send(200, out === undefined ? { ok: true } : out);
      }
      send(404, { error: 'Topilmadi' });
    } catch (e) {
      if (e instanceof HttpError) return send(e.status, Object.assign({ error: e.message }, e.extra && typeof e.extra === 'object' ? { code: e.extra.code } : {}));
      console.error(name, 'XATO', req.method, pn, e && e.stack || e);
      audit(name, { type: 'error', msg: String(e && e.message || e).slice(0, 300), meta: { path: pn, method: req.method }, ip });
      try { send(500, { error: 'Server xatosi' }); } catch (x) { }
    }
  });
  A.listen = (port, host) => A.server.listen(port, host || process.env.HOST || '0.0.0.0', () => console.log('[' + name + '] ishlayapti: port ' + port));
  return A;
}

/* ---------- yordamchilar ---------- */
const today = () => new Date().toISOString().slice(0, 10);
const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n || 200);
const normPhone = p => { const d = String(p || '').replace(/\D/g, ''); const t = d.length === 9 ? '998' + d : d; return /^998\d{9}$/.test(t) ? '+' + t : ''; };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + 'T00:00:00Z'));
function firstRunSecret(s, key, label, envName) {   // parol berilmasa bir marta yaratib logga chiqaradi
  const env = process.env[envName];
  if (env) { if (!s.d[key] || !checkPw(env, s.d[key])) { s.d[key] = hashPw(env); s.save(); } return; }
  if (!s.d[key]) { const pw = crypto.randomBytes(6).toString('hex'); s.d[key] = hashPw(pw); s.save(); console.log('[' + label + '] boshlang\u2018ich parol: ' + pw + '   (kirgach o\u2018zgartiring yoki ' + envName + ' bering)'); }
}

module.exports = { PLATFORM_KEY, CONTROL_URL, HttpError, fail, store, hashPw, checkPw, sign, verify, sameKey, rid, limit, limitCount, limitReset, audit, call, createApp, today, str, normPhone, isDate, firstRunSecret, SHARED_DIR };
