'use strict';
/* Boshqaruv markazi: hamma xizmatlardan jurnal yig\u2018adi (kim kirdi, nima qildi, xato) va egasiga ko\u2018rsatadi. */
const path = require('path');
const C = require('../../shared/common');
const { fail } = C;

const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const s = C.store(path.join(DATA, 'control.json'), { events: [], users: {}, owner: '', ownerLogin: '' });
const D = s.d, MAX_EVENTS = +process.env.MAX_EVENTS || 40000;
C.firstRunSecret(s, 'owner', 'boshqaruv', 'OWNER_PASSWORD');
const OWNER_LOGIN = process.env.OWNER_LOGIN || D.ownerLogin || 'owner';

/* kuzatiladigan xizmatlar: nom -> ichki manzil */
const SERVICES = {};
const addSvc = (n, u) => { if (u) SERVICES[n] = u; };
addSvc('kundalik', process.env.MAIN_URL); addSvc('id', process.env.ID_URL); addSvc('bank', process.env.BANK_URL);
addSvc('psixologik', process.env.PSY_URL); addSvc('bsbchsb', process.env.BSB_URL);
const health = {};   // nom -> {up, t, ms}

const app = C.createApp('boshqaruv', { publicDir: path.join(__dirname, 'public') });
const A = o => ({ aud: 'owner', ...(o || {}) });

function record(e) {
  const ev = { t: +e.t || Date.now(), svc: C.str(e.svc, 30) || '?', type: C.str(e.type, 20) || 'action', user: C.str(e.user, 60), role: C.str(e.role, 30), ip: C.str(e.ip, 60), msg: C.str(e.msg, 300) };
  if (e.meta && typeof e.meta === 'object') { try { const m = JSON.stringify(e.meta); if (m.length < 800) ev.meta = e.meta; } catch (x) { } }
  D.events.push(ev); if (D.events.length > MAX_EVENTS) D.events.splice(0, D.events.length - MAX_EVENTS + 1000);
  if (ev.user && ev.type !== 'login_fail') {   // foydalanuvchi faolligi
    const k = ev.svc + '|' + ev.user, u = D.users[k] || (D.users[k] = { svc: ev.svc, user: ev.user, role: ev.role, first: ev.t, last: 0, n: 0, logins: 0, lastLogin: 0, ip: '' });
    u.last = ev.t; u.n++; if (ev.role) u.role = ev.role; if (ev.ip) u.ip = ev.ip;
    if (ev.type === 'login') { u.logins++; u.lastLogin = ev.t; }
  }
  s.save(); return ev;
}

app.post('/api/log', ctx => {   // xizmatlardan keladi (kalit bilan)
  const list = Array.isArray(ctx.body.events) ? ctx.body.events.slice(0, 100) : [];
  list.forEach(record); return { ok: true, n: list.length };
}, { internal: true, maxBody: 400000 });

app.post('/api/login', ctx => {
  const key = 'ol:' + ctx.ip;
  if (C.limitCount(key) >= 5) { record({ svc: 'boshqaruv', type: 'security', msg: 'Egasi kirishiga ko\u2018p urinish bloklandi', ip: ctx.ip }); fail(429, 'Juda ko\u2018p urinish. 10 daqiqadan keyin qayta urining'); }
  const { login, pass } = ctx.body;
  if (String(login) !== OWNER_LOGIN || !C.checkPw(String(pass || ''), D.owner)) {
    C.limit(key, 5, 600000); record({ svc: 'boshqaruv', type: 'login_fail', user: C.str(login, 40), role: 'owner', ip: ctx.ip, msg: 'Egasi paneliga noto\u2018g\u2018ri kirish' }); fail(401, 'Login yoki parol noto\u2018g\u2018ri');
  }
  record({ svc: 'boshqaruv', type: 'login', user: OWNER_LOGIN, role: 'owner', ip: ctx.ip, msg: 'Egasi kirdi' });
  return { token: C.sign({ aud: 'owner', sub: OWNER_LOGIN }, 12 * 3600), login: OWNER_LOGIN };
});

app.post('/api/password', ctx => {
  const { old, pass } = ctx.body;
  if (!C.checkPw(String(old || ''), D.owner)) fail(400, 'Eski parol noto\u2018g\u2018ri');
  if (String(pass || '').length < 10) fail(400, 'Yangi parol kamida 10 belgi bo\u2018lsin');
  D.owner = C.hashPw(String(pass)); s.save(); record({ svc: 'boshqaruv', type: 'security', user: ctx.who, role: 'owner', ip: ctx.ip, msg: 'Egasi parolini o\u2018zgartirdi' }); return { ok: true };
}, A());

app.get('/api/events', ctx => {
  const q = ctx.query, lim = Math.min(Math.max(+q.limit || 100, 1), 500), before = +q.before || Infinity, text = String(q.q || '').toLowerCase();
  const out = [];
  for (let i = D.events.length - 1; i >= 0 && out.length < lim; i--) {
    const e = D.events[i];
    if (e.t >= before) continue;
    if (q.svc && e.svc !== q.svc) continue; if (q.type && e.type !== q.type) continue; if (q.user && e.user !== q.user) continue;
    if (text && !(e.msg + ' ' + e.user + ' ' + e.ip + ' ' + e.svc).toLowerCase().includes(text)) continue;
    out.push(e);
  }
  return { events: out };
}, A());

function alerts(now) {
  const out = [], w = now - 15 * 60000, byIp = {}, byUser = {};
  for (let i = D.events.length - 1; i >= 0; i--) {
    const e = D.events[i]; if (e.t < w) break;
    if (e.type === 'login_fail') { if (e.ip) byIp[e.ip] = (byIp[e.ip] || 0) + 1; if (e.user) byUser[e.svc + '|' + e.user] = (byUser[e.svc + '|' + e.user] || 0) + 1; }
  }
  for (const k in byIp) if (byIp[k] >= 5) out.push({ level: 'bad', msg: k + ' manzilidan 15 daqiqada ' + byIp[k] + ' ta noto\u2018g\u2018ri kirish' });
  for (const k in byUser) if (byUser[k] >= 5) out.push({ level: 'bad', msg: k.replace('|', ' / ') + ' hisobiga 15 daqiqada ' + byUser[k] + ' ta noto\u2018g\u2018ri kirish urinishi' });
  let errs = 0; for (let i = D.events.length - 1; i >= 0; i--) { const e = D.events[i]; if (e.t < now - 3600000) break; if (e.type === 'error') errs++; }
  if (errs >= 10) out.push({ level: 'wn', msg: 'Oxirgi soatda ' + errs + ' ta xato' });
  for (const n in health) if (!health[n].up) out.push({ level: 'bad', msg: n + ' xizmati javob bermayapti' });
  return out;
}

app.get('/api/summary', ctx => {
  const now = Date.now(), day = now - 86400000, act = now - 15 * 60000;
  const c = { login: 0, login_fail: 0, error: 0, action: 0, security: 0 }, bySvc = {};
  for (let i = D.events.length - 1; i >= 0; i--) {
    const e = D.events[i]; if (e.t < day) break;
    c[e.type] = (c[e.type] || 0) + 1; const b = bySvc[e.svc] || (bySvc[e.svc] = { n: 0, err: 0 }); b.n++; if (e.type === 'error') b.err++;
  }
  const online = Object.values(D.users).filter(u => u.last >= act).length;
  return { day: c, bySvc, online, users: Object.keys(D.users).length, health, alerts: alerts(now), total: D.events.length };
}, A());

app.get('/api/users', ctx => {
  const days = Math.min(Math.max(+ctx.query.days || 7, 1), 365), lim = now => now - days * 86400000, now = Date.now(), L = lim(now);
  const list = Object.values(D.users).filter(u => !ctx.query.svc || u.svc === ctx.query.svc).map(u => Object.assign({}, u, { inactive: u.last < L })).sort((a, b) => b.last - a.last).slice(0, 1000);
  return { users: list, days, inactive: list.filter(u => u.inactive).length };
}, A());

/* xizmatlar holatini tekshirish */
async function ping() {
  for (const n in SERVICES) {
    const t0 = Date.now(); let up = false;
    try { const r = await fetch(SERVICES[n] + '/health', { signal: AbortSignal.timeout(3000) }); up = r.ok; } catch (e) { }
    const was = health[n] && health[n].up;
    health[n] = { up, t: Date.now(), ms: Date.now() - t0 };
    if (was === true && !up) record({ svc: 'boshqaruv', type: 'error', msg: n + ' xizmati to\u2018xtadi' });
    if (was === false && up) record({ svc: 'boshqaruv', type: 'action', msg: n + ' xizmati qayta ishga tushdi' });
  }
}
setInterval(ping, 30000).unref(); setTimeout(ping, 1500).unref();

app.listen(+process.env.PORT || 3100);
