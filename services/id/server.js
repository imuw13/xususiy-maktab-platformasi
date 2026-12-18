'use strict';
/* xmp.id: platforma uchun yagona shaxsiy ID (MyID kabi). Davlat hujjati emas. */
const path = require('path'), crypto = require('crypto');
const C = require('../../shared/common');
const { fail } = C;

const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const s = C.store(path.join(DATA, 'id.json'), { users: {}, admin: '' });
const D = s.d;
C.firstRunSecret(s, 'admin', 'xmp.id boshqaruvi', 'ID_ADMIN_PASSWORD');

const app = C.createApp('id', { publicDir: path.join(__dirname, 'public') });
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', DAY = 86400;

function newXid() {
  for (let i = 0; i < 50; i++) { let x = 'XMP-'; for (let k = 0; k < 8; k++) x += ALPHA[crypto.randomInt(ALPHA.length)]; if (!D.users[x]) return x; }
  fail(500, 'ID yaratib bo\u2018lmadi');
}
const complete = u => !!(u.name && u.birth && u.phone);
const pub = u => ({ xid: u.xid, name: u.name, birth: u.birth, phone: u.phone, addr: u.addr || '', created: u.created, status: u.status, complete: complete(u) });
const missing = u => [!u.name && 'ism', !u.birth && 'tug\u2018ilgan sana', !u.phone && 'telefon'].filter(Boolean);

function findLogin(id) {
  const v = String(id || '').trim().toUpperCase();
  if (D.users[v]) return D.users[v];
  const ph = C.normPhone(id); if (ph) { const m = Object.values(D.users).filter(u => u.phone === ph); if (m.length === 1) return m[0]; }
  return null;
}
function authenticate(ctx, id, pass, where) {
  const ipk = 'lf-ip:' + ctx.ip, idk = 'lf-id:' + String(id || '').toUpperCase().slice(0, 40);
  if (C.limitCount(ipk) >= 60 || C.limitCount(idk) >= 8) { C.audit('id', { type: 'security', msg: 'Kirishga ko\u2018p urinish bloklandi', user: String(id || '').slice(0, 40), ip: ctx.ip }); fail(429, 'Juda ko\u2018p urinish. 15 daqiqadan keyin qayta urining'); }
  const u = findLogin(id);
  if (!u || !C.checkPw(String(pass || ''), u.ph)) {
    C.limit(ipk, 60, 900000); C.limit(idk, 8, 900000);
    C.audit('id', { type: 'login_fail', msg: 'Noto\u2018g\u2018ri ID yoki parol' + (where ? ' (' + where + ')' : ''), user: String(id || '').slice(0, 40), ip: ctx.ip });
    fail(401, 'ID yoki parol noto\u2018g\u2018ri');
  }
  if (u.status === 'blocked') { C.audit('id', { type: 'security', msg: 'Bloklangan ID kirishga urindi', user: u.xid, ip: ctx.ip }); fail(403, 'Bu ID bloklangan. ID beruvchiga murojaat qiling'); }
  return u;
}
function touchDevice(u, dev, ctx) {
  dev = C.str(dev, 40) || C.rid(6); const ua = C.str(ctx.req.headers['user-agent'], 120), now = Date.now();
  let d = u.devices.find(x => x.id === dev);
  if (!d) { d = { id: dev, first: now }; u.devices.push(d); if (u.devices.length > 10) u.devices.shift(); }
  d.last = now; d.ua = ua; d.ip = ctx.ip; return dev;
}
const mk = (u, dev) => C.sign({ aud: 'id', sub: u.xid, dev }, 30 * DAY);

/* ---------- ommaviy ---------- */
app.post('/api/register', ctx => {
  const b = ctx.body, name = C.str(b.name, 80), phone = C.normPhone(b.phone), birth = C.str(b.birth, 10), pass = String(b.pass || '');
  if (!C.limit('reg:' + ctx.ip, 10, 3600000)) fail(429, 'Bir soatda ko\u2018p ID olish mumkin emas');
  if (name.length < 5 || !name.includes(' ')) fail(400, 'Ism va familiyani to\u2018liq yozing');
  if (!C.isDate(birth) || birth < '1900-01-01' || birth > C.today()) fail(400, 'Tug\u2018ilgan sana noto\u2018g\u2018ri');
  if (!phone) fail(400, 'Telefon raqami noto\u2018g\u2018ri (+998 XX XXX XX XX)');
  if (pass.length < 8) fail(400, 'Parol kamida 8 belgi bo\u2018lsin');
  const xid = newXid();
  const u = D.users[xid] = { xid, name, birth, phone, addr: C.str(b.addr, 160), ph: C.hashPw(pass), created: Date.now(), status: 'active', devices: [], certs: [] };
  const dev = touchDevice(u, b.dev, ctx); s.save();
  C.audit('id', { type: 'action', msg: 'Yangi ID olindi', user: xid, role: 'user', ip: ctx.ip });
  C.audit('id', { type: 'login', msg: 'Kirdi (ro\u2018yxatdan keyin)', user: xid, role: 'user', ip: ctx.ip });
  return { token: mk(u, dev), me: pub(u) };
});

app.post('/api/login', ctx => {
  const u = authenticate(ctx, ctx.body.id, ctx.body.pass), dev = touchDevice(u, ctx.body.dev, ctx); s.save();
  C.audit('id', { type: 'login', msg: 'Kirdi', user: u.xid, role: 'user', ip: ctx.ip });
  return { token: mk(u, dev), me: pub(u) };
});

function me(ctx) { const u = D.users[ctx.auth.sub]; if (!u || u.status === 'blocked') fail(401, 'Qaytadan kiring'); return u; }
const full = u => Object.assign(pub(u), { devices: u.devices.map(d => ({ id: d.id, ua: d.ua, ip: d.ip, last: d.last, first: d.first })), certs: u.certs });

app.get('/api/me', ctx => { const u = me(ctx); touchDevice(u, ctx.auth.dev, ctx); s.save(); return { me: full(u), dev: ctx.auth.dev }; }, { aud: 'id' });

app.post('/api/me/update', ctx => {
  const u = me(ctx), b = ctx.body;
  if (b.phone !== undefined) { const p = C.normPhone(b.phone); if (!p) fail(400, 'Telefon raqami noto\u2018g\u2018ri'); u.phone = p; }
  if (b.addr !== undefined) u.addr = C.str(b.addr, 160);
  s.save(); C.audit('id', { type: 'action', msg: 'Ma\u2019lumotlarini yangiladi', user: u.xid, role: 'user', ip: ctx.ip }); return { me: full(u) };
}, { aud: 'id' });

app.post('/api/me/password', ctx => {
  const u = me(ctx), { old, pass } = ctx.body;
  if (!C.checkPw(String(old || ''), u.ph)) fail(400, 'Eski parol noto\u2018g\u2018ri');
  if (String(pass || '').length < 8) fail(400, 'Yangi parol kamida 8 belgi bo\u2018lsin');
  u.ph = C.hashPw(String(pass)); u.devices = u.devices.filter(d => d.id === ctx.auth.dev); s.save();   // boshqa qurilmalardan chiqariladi
  C.audit('id', { type: 'security', msg: 'Parolni o\u2018zgartirdi', user: u.xid, role: 'user', ip: ctx.ip }); return { ok: true };
}, { aud: 'id' });

app.post('/api/me/device/remove', ctx => {
  const u = me(ctx); u.devices = u.devices.filter(d => d.id !== C.str(ctx.body.dev, 40)); s.save(); return { me: full(u) };
}, { aud: 'id' });

app.post('/api/logout', ctx => {
  const u = D.users[ctx.auth.sub]; if (u) { u.devices = u.devices.filter(d => d.id !== ctx.auth.dev); s.save(); C.audit('id', { type: 'action', msg: 'Chiqdi', user: u.xid, role: 'user', ip: ctx.ip }); }
  return { ok: true };
}, { aud: 'id' });

/* ---------- ichki (boshqa xizmatlar uchun) ---------- */
app.get('/internal/user/:xid', ctx => {
  const u = D.users[String(ctx.params.xid).toUpperCase()]; if (!u) fail(404, 'Bunday ID yo\u2018q');
  return { user: pub(u), missing: missing(u) };
}, { internal: true });

app.post('/internal/login', ctx => {   // bank/psixologik saytida foydalanuvchi ID parolini kiritganda tekshiradi
  const u = authenticate(ctx.body.ip ? Object.assign({}, ctx, { ip: C.str(ctx.body.ip, 60) }) : ctx, ctx.body.id, ctx.body.pass, ctx.body.svc);
  C.audit('id', { type: 'action', msg: (C.str(ctx.body.svc, 20) || 'xizmat') + ' orqali ID tekshirildi', user: u.xid, role: 'user', ip: ctx.body.ip });
  return { user: pub(u), missing: missing(u) };
}, { internal: true });

app.get('/internal/users', ctx => {   // psixologik test kabi xizmatlar kim topshirmaganini bilishi uchun
  return { users: Object.values(D.users).filter(u => u.status === 'active').slice(0, 20000).map(u => ({ xid: u.xid, name: u.name, phone: u.phone, birth: u.birth, created: u.created })) };
}, { internal: true });

app.post('/internal/cert', ctx => {   // sertifikat/natija ID profiliga yoziladi
  const u = D.users[String(ctx.body.xid || '').toUpperCase()]; if (!u) fail(404, 'Bunday ID yo\u2018q');
  const c = ctx.body.cert || {}, ref = C.str(c.ref, 60);
  if (ref && u.certs.some(x => x.ref === ref)) return { ok: true, dup: true };
  u.certs.push({ id: C.rid(4), ref, svc: C.str(c.svc, 20), title: C.str(c.title, 120), kind: C.str(c.kind, 20), score: +c.score || 0, date: C.str(c.date, 10) || C.today(), expires: C.str(c.expires, 10), note: C.str(c.note, 200) });
  if (u.certs.length > 200) u.certs.shift(); s.save(); return { ok: true };
}, { internal: true });

/* ---------- ID beruvchi (boshqaruv) ---------- */
const AD = { aud: 'id-admin' };
app.post('/api/admin/login', ctx => {
  const k = 'al:' + ctx.ip; if (C.limitCount(k) >= 5) fail(429, 'Juda ko\u2018p urinish');
  if (!C.checkPw(String(ctx.body.pass || ''), D.admin)) { C.limit(k, 5, 600000); C.audit('id', { type: 'login_fail', msg: 'ID beruvchi paneliga noto\u2018g\u2018ri kirish', role: 'id-admin', ip: ctx.ip }); fail(401, 'Parol noto\u2018g\u2018ri'); }
  C.audit('id', { type: 'login', msg: 'ID beruvchi kirdi', user: 'id-admin', role: 'id-admin', ip: ctx.ip });
  return { token: C.sign({ aud: 'id-admin', sub: 'id-admin' }, 8 * 3600) };
});
app.get('/api/admin/users', ctx => {
  const q = String(ctx.query.q || '').toLowerCase().trim();
  const list = Object.values(D.users).filter(u => !q || (u.xid + ' ' + u.name + ' ' + u.phone).toLowerCase().includes(q)).sort((a, b) => b.created - a.created).slice(0, 200);
  return { total: Object.keys(D.users).length, users: list.map(u => Object.assign(pub(u), { devices: u.devices.length, certs: u.certs.length })) };
}, AD);
app.post('/api/admin/block', ctx => {
  const u = D.users[String(ctx.body.xid || '').toUpperCase()]; if (!u) fail(404, 'Topilmadi');
  u.status = ctx.body.on ? 'blocked' : 'active'; if (ctx.body.on) u.devices = []; s.save();
  C.audit('id', { type: 'security', msg: 'ID ' + (ctx.body.on ? 'bloklandi' : 'blokdan chiqarildi') + ': ' + u.xid, user: 'id-admin', role: 'id-admin', ip: ctx.ip }); return { ok: true };
}, AD);
app.post('/api/admin/reset', ctx => {
  const u = D.users[String(ctx.body.xid || '').toUpperCase()]; if (!u) fail(404, 'Topilmadi');
  const pw = crypto.randomBytes(5).toString('hex'); u.ph = C.hashPw(pw); u.devices = []; C.limitReset('lf-id:' + u.xid); s.save();
  C.audit('id', { type: 'security', msg: 'Parol tiklandi: ' + u.xid, user: 'id-admin', role: 'id-admin', ip: ctx.ip }); return { pass: pw };
}, AD);
app.post('/api/admin/fix', ctx => {   // ism yoki tug'ilgan sanadagi xatoni to'g'rilash
  const u = D.users[String(ctx.body.xid || '').toUpperCase()]; if (!u) fail(404, 'Topilmadi');
  const name = C.str(ctx.body.name, 80), birth = C.str(ctx.body.birth, 10);
  if (name) { if (name.length < 5) fail(400, 'Ism qisqa'); u.name = name; }
  if (birth) { if (!C.isDate(birth)) fail(400, 'Sana noto\u2018g\u2018ri'); u.birth = birth; }
  s.save(); C.audit('id', { type: 'action', msg: 'ID ma\u2019lumoti tuzatildi: ' + u.xid, user: 'id-admin', role: 'id-admin', ip: ctx.ip }); return { ok: true };
}, AD);

app.listen(+process.env.PORT || 3101);
