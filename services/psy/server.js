'use strict';
/* xmp.psixalogik: majburiy psixologik test (skrining, tashxis emas) va imtihon markazi (sertifikat, oliygoh).
   Kirish xmp.id orqali. Test topshirilgani ID profiliga yoziladi (natijaning o'zi emas). */
const path = require('path'), crypto = require('crypto');
const C = require('../../shared/common');
const { fail } = C;
const PD = require('../../kundalik/psy-data.js'), EX = require('../../kundalik/exam-data.js');

const ID_URL = process.env.ID_URL || 'http://127.0.0.1:3101', BANK_URL = process.env.BANK_URL || 'http://127.0.0.1:3102';
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const s = C.store(path.join(DATA, 'psy.json'), { res: {}, alerts: {}, types: {}, sessions: {}, certs: {}, tries: {}, admin: '' });
const D = s.d, YEAR = 365 * 86400000;
C.firstRunSecret(s, 'admin', 'xmp.psixalogik boshqaruvi', 'PSY_ADMIN_PASSWORD');

/* ---------- test shakllari ---------- */
const ADU = [   // o'qituvchi va boshqa kattalar uchun: [matn, shkala, teskari, bayroq]
  ['Ish yoki o\u2018qish sababli o\u2018zimni kuchli zo\u2018riqqan his qilaman.', 'str', 1], ['Kichik narsalardan ham asabiylashib ketaman.', 'str', 1],
  ['Tinchlanishim va dam olishim qiyin.', 'str', 1], ['Kelajak haqidagi xavotirli fikrlar meni bezovta qiladi.', 'str', 1],
  ['Ba\u2019zan yashashni xohlamayman yoki o\u2018zimga zarar yetkazish haqida o\u2018ylayman.', 'str', 1, 'alert'],
  ['Uyqum to\u2018yimli va tinch.', 'slp', 0], ['Kun davomida o\u2018zimni quvvatli his qilaman.', 'slp', 0], ['Kechasi tashvishlar tufayli uxlay olmay qolaman.', 'slp', 1],
  ['Ish yuklamam me\u2019yorida.', 'wrk', 0], ['Ishimdan ma\u2019no va qoniqish topaman.', 'wrk', 0], ['Ishdan keyin kuchim qolmaydi.', 'wrk', 1],
  ['Muammo bo\u2018lganda gaplashadigan ishonchli odamim bor.', 'sup', 0], ['Atrofimdagilar meni qo\u2018llab-quvvatlaydi.', 'sup', 0]
];
const ADU_SC = [['str', 'Zo\u2018riqish va xavotir'], ['slp', 'Uyqu va quvvat'], ['wrk', 'Ish yuklamasi va qoniqish'], ['sup', 'Qo\u2018llab-quvvatlash']];
const FORMS = {
  oquvchi: { title: 'O\u2018quvchi uchun', kind: 'stu', opts: PD.OPT_STU, q: PD.STU.map(x => x[0]), self: PD.SELF, selfCh: PD.SELF_CH, sc: PD.SCALES.stu },
  ota: { title: 'Ota-ona uchun', kind: 'par', opts: PD.OPT_PAR, q: PD.PAR.map(x => x[0]), txt: PD.PAR_TXT, sc: PD.SCALES.par },
  xodim: { title: 'O\u2018qituvchi va boshqa kattalar uchun', kind: 'adu', opts: PD.OPT_STU, q: ADU.map(x => x[0]), sc: ADU_SC }
};
function scoreAny(kind, ans) {
  if (kind !== 'adu') return PD.scoreScales(kind, ans);
  const out = {}, alert = [];
  ADU.forEach((q, i) => { const v = ans[i], g = q[2] ? 6 - v : v; (out[q[1]] = out[q[1]] || { s: 0, n: 0 }); out[q[1]].s += (g - 1) / 4 * 100; out[q[1]].n++; if (q[3] === 'alert' && v >= 3) alert.push('self'); });
  const r = {}; for (const k in out) r[k] = Math.round(out[k].s / out[k].n); return { r, alert };
}
const level = v => v >= 70 ? { t: 'yaxshi', c: 'ok' } : v >= 45 ? { t: 'o\u2018rtacha', c: 'wn' } : { t: 'e\u2019tibor kerak', c: 'bad' };

/* ---------- kirish (xmp.id orqali) ---------- */
const app = C.createApp('psixologik', { publicDir: path.join(__dirname, 'public') });
const U = { aud: 'psy' }, AD = { aud: 'psy-admin' };
app.post('/api/login', async ctx => {
  let r; try { r = await C.call(ID_URL, '/internal/login', { id: C.str(ctx.body.id, 40), pass: String(ctx.body.pass || ''), svc: 'psixologik', ip: ctx.ip }); }
  catch (e) { if (e.status >= 500 || !e.status) fail(503, 'xmp.id xizmati hozir javob bermayapti'); throw e; }
  C.audit('psixologik', { type: 'login', msg: 'Kirdi', user: r.user.xid, role: 'user', ip: ctx.ip });
  return { token: C.sign({ aud: 'psy', sub: r.user.xid, name: r.user.name, birth: r.user.birth }, 12 * 3600) };
});
const me = ctx => ({ xid: ctx.auth.sub, name: ctx.auth.name, birth: ctx.auth.birth });
const age = b => { const d = new Date(b + 'T00:00:00Z'), n = new Date(); let a = n.getUTCFullYear() - d.getUTCFullYear(); if (n.getUTCMonth() < d.getUTCMonth() || (n.getUTCMonth() === d.getUTCMonth() && n.getUTCDate() < d.getUTCDate())) a--; return a; };

/* ---------- psixologik test ---------- */
app.get('/api/me', ctx => {
  const u = me(ctx), r = D.res[u.xid], due = !r || r.at < Date.now() - YEAR;
  return { me: u, suggest: age(u.birth) < 18 ? 'oquvchi' : 'xodim', done: !!r, due, at: r ? r.at : 0, role: r ? r.role : '', summary: r ? summary(r) : null };
}, U);
function summary(r) { const F = FORMS[r.role]; return { role: r.role, at: r.at, scales: F.sc.map(([k, n]) => ({ name: n, v: r.r[k], lv: level(r.r[k]) })), alert: r.alert.length > 0 }; }
app.get('/api/form/:role', ctx => {
  const F = FORMS[ctx.params.role]; if (!F) fail(404, 'Bunday test yo\u2018q');
  return { title: F.title, opts: F.opts, q: F.q, self: F.self || [], selfCh: F.selfCh || [], txt: F.txt || [] };
}, U);
app.post('/api/submit', ctx => {
  const u = me(ctx), b = ctx.body, F = FORMS[b.role]; if (!F) fail(400, 'Testni tanlang');
  if (!Array.isArray(b.ans) || b.ans.length !== F.q.length || b.ans.some(v => !Number.isInteger(v) || v < 1 || v > 5)) fail(400, 'Hamma savolga javob bering');
  if (b.role === 'oquvchi' && age(u.birth) >= 19) fail(400, 'O\u2018quvchi testi 18 yoshgacha uchun. \u00abKattalar\u00bb testini tanlang');
  if (b.role === 'ota' && age(u.birth) < 18) fail(400, 'Ota-ona testini 18 yoshdan kattalar topshiradi');
  const sc = scoreAny(F.kind, b.ans), rec = { role: b.role, at: Date.now(), r: sc.r, alert: sc.alert, ans: b.ans };
  if (F.self) { rec.self = {}; F.self.forEach(([k]) => { if (b.self && b.self[k]) rec.self[k] = C.str(b.self[k], 300); }); rec.selfCh = {}; F.selfCh.forEach(([k, , o]) => { const v = b.selfCh && +b.selfCh[k]; if (Number.isInteger(v) && v >= 0 && v < o.length) rec.selfCh[k] = v; }); }
  if (F.txt) { rec.txt = {}; F.txt.forEach(([k]) => { if (b.txt && b.txt[k]) rec.txt[k] = C.str(b.txt[k], 500); }); }
  D.res[u.xid] = rec;
  if (sc.alert.length) D.alerts[u.xid] = { at: rec.at, role: b.role, flags: sc.alert, done: false };
  s.save();
  C.audit('psixologik', { type: 'action', msg: 'Psixologik testni topshirdi (' + b.role + ')' + (sc.alert.length ? ' \u2014 e\u2019tibor belgisi bor' : ''), user: u.xid, role: 'user', ip: ctx.ip });
  C.call(ID_URL, '/internal/cert', { xid: u.xid, cert: { kind: 'psy', svc: 'psixologik', title: 'Psixologik test topshirildi', ref: 'psy-' + u.xid + '-' + new Date().toISOString().slice(0, 10), date: C.today(), expires: new Date(Date.now() + YEAR).toISOString().slice(0, 10) } }).catch(() => { });
  return { summary: summary(rec) };
}, U);

/* ---------- imtihon markazi ---------- */
const SUBJECTS = Object.keys(EX.BANK);
const shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function pick(sn, n) { const L = EX.BANK[sn], idx = [...L.keys()]; return shuf(idx.filter(i => i >= EX.EASY_N)).concat(shuf(idx.filter(i => i < EX.EASY_N))).slice(0, n); }
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function certId(kind) { for (; ;) { let x = (kind === 'oliygoh' ? 'O-' : 'S-') + new Date().getFullYear() + '-'; for (let i = 0; i < 6; i++) x += ALPHA[crypto.randomInt(ALPHA.length)]; if (!D.certs[x]) return x; } }
const addMonths = (d, m) => { const x = new Date(d); x.setUTCMonth(x.getUTCMonth() + m); return x.toISOString().slice(0, 10); };
const pubType = t => ({ id: t.id, kind: t.kind, name: t.name, subjects: t.subjects, perSub: t.perSub, passScore: t.passScore, price: t.price, validMonths: t.validMonths, timeMin: t.timeMin, retryDays: t.retryDays, free1: t.free1, desc: t.desc });
const myCerts = xid => Object.values(D.certs).filter(c => c.xid === xid).sort((a, b) => b.at - a.at);
const certStatus = c => c.revoked ? 'bekor qilingan' : (c.expires && c.expires < C.today() ? 'muddati tugagan' : 'amal qiladi');

app.get('/api/ex/types', ctx => {
  const x = me(ctx).xid, now = Date.now();
  return {
    types: Object.values(D.types).filter(t => t.active).map(t => { const tr = D.tries[x + '|' + t.id]; return Object.assign(pubType(t), { tries: tr ? tr.n : 0, nextAt: tr && tr.nextAt > now ? tr.nextAt : 0, freeNow: !!(t.free1 && !(tr && tr.n)) }); }),
    certs: myCerts(x).map(c => Object.assign({}, c, { status: certStatus(c) }))
  };
}, U);

app.post('/api/ex/start', async ctx => {
  const x = me(ctx).xid, t = D.types[String(ctx.body.type || '')]; if (!t || !t.active) fail(404, 'Imtihon turi topilmadi');
  const trk = x + '|' + t.id, tr = D.tries[trk] || { n: 0, nextAt: 0 };
  if (tr.nextAt > Date.now()) fail(429, 'Qayta topshirish: ' + new Date(tr.nextAt).toISOString().slice(0, 10) + ' dan keyin mumkin');
  const open = Object.values(D.sessions).find(z => z.xid === x && z.type === t.id && !z.done && z.deadline > Date.now());
  if (open) return sessionView(open);
  const sid = C.rid(8), price = t.free1 && !tr.n ? 0 : t.price;
  if (price > 0) {
    try { await C.call(BANK_URL, '/internal/charge', { xid: x, amount: price, to: 'sup', ref: 'ex-' + sid, svc: 'psixologik', note: 'Imtihon: ' + t.name }); }
    catch (e) { if (e.extra && e.extra.code === 'nocard') fail(409, 'To\u2018lov uchun xmp.bank da karta oching'); if (e.extra && e.extra.code === 'funds') fail(402, 'Kartada mablag\u2018 yetarli emas. Imtihon narxi: ' + price + ' so\u2018m'); throw e; }
  }
  const qs = []; t.subjects.forEach(sn => pick(sn, t.perSub).forEach(i => qs.push({ s: sn, i, p: shuf([0, 1, 2, 3]) })));
  const z = D.sessions[sid] = { id: sid, xid: x, type: t.id, qs, start: Date.now(), deadline: Date.now() + t.timeMin * 60000, paid: price, done: false };
  tr.n++; D.tries[trk] = tr; s.save();
  C.audit('psixologik', { type: 'action', msg: 'Imtihon boshladi: ' + t.name + (price ? ' (to\u2018lov ' + price + ')' : ' (bepul)'), user: x, role: 'user', ip: ctx.ip });
  return sessionView(z);
}, Object.assign({}, U));
function sessionView(z) {
  return { session: z.id, deadline: z.deadline, questions: z.qs.map(q => { const r = EX.BANK[q.s][q.i]; return { s: q.s, t: r[0], o: q.p.map(j => r[1][j]) }; }) };
}

app.post('/api/ex/submit', ctx => {
  const x = me(ctx).xid, z = D.sessions[String(ctx.body.session || '')];
  if (!z || z.xid !== x) fail(404, 'Imtihon topilmadi'); if (z.done) fail(400, 'Bu imtihon allaqachon topshirilgan');
  if (Date.now() > z.deadline + 30000) { z.done = true; z.late = true; s.save(); fail(400, 'Vaqt tugagan, imtihon qabul qilinmadi'); }
  const t = D.types[z.type], ans = Array.isArray(ctx.body.answers) ? ctx.body.answers : [];
  const per = {}; z.qs.forEach((q, k) => { const r = EX.BANK[q.s][q.i], ok = Number.isInteger(ans[k]) && ans[k] >= 0 && ans[k] < 4 && q.p[ans[k]] === r[2]; const e = per[q.s] || (per[q.s] = { ok: 0, n: 0 }); e.n++; if (ok) e.ok++; });
  const subj = Object.entries(per).map(([name, e]) => ({ name, ok: e.ok, n: e.n, score: Math.round(e.ok / e.n * 100) }));
  const total = Math.round(subj.reduce((a, e) => a + e.score, 0) / subj.length), pass = total >= t.passScore;
  z.done = true; z.total = total; z.pass = pass; z.subj = subj; z.end = Date.now();
  const tr = D.tries[x + '|' + t.id] || (D.tries[x + '|' + t.id] = { n: 1, nextAt: 0 });
  let cert = null;
  if (pass) {
    const id = certId(t.kind), date = C.today();
    cert = D.certs[id] = { id, xid: x, type: t.id, name: t.name, kind: t.kind, score: total, subj, date, expires: t.validMonths ? addMonths(date, t.validMonths) : '', at: Date.now(), owner: me(ctx).name };
    C.call(ID_URL, '/internal/cert', { xid: x, cert: { kind: t.kind, svc: 'imtihon', title: t.name, ref: id, score: total, date, expires: cert.expires } }).catch(() => { });
  } else tr.nextAt = Date.now() + t.retryDays * 86400000;
  s.save();
  C.audit('psixologik', { type: 'action', msg: 'Imtihon natijasi: ' + t.name + ' ' + total + ' ball, ' + (pass ? 'o\u2018tdi, ' + cert.id : 'o\u2018tmadi'), user: x, role: 'user', ip: ctx.ip });
  return { total, pass, passScore: t.passScore, subj, cert: cert && Object.assign({}, cert, { status: certStatus(cert) }), nextAt: pass ? 0 : tr.nextAt };
}, U);

app.get('/api/verify/:id', ctx => {   // ommaviy: sertifikat/imtihon ID si bo'yicha tekshirish (ishga qabul qilishda)
  if (!C.limit('vf:' + ctx.ip, 60, 600000)) fail(429, 'Juda ko\u2018p so\u2018rov');
  const c = D.certs[String(ctx.params.id).toUpperCase()]; if (!c) fail(404, 'Bunday sertifikat topilmadi');
  const p = String(c.owner || '').trim().split(/\s+/);
  return { id: c.id, owner: p.length < 2 ? p[0] : p[0] + ' ' + p.slice(1).map(w => w[0] + '.').join(' '), name: c.name, kind: c.kind, score: c.score, date: c.date, expires: c.expires, status: certStatus(c) };
});

/* ---------- psixolog / imtihon beruvchi paneli ---------- */
app.post('/api/admin/login', ctx => {
  const k = 'pal:' + ctx.ip; if (C.limitCount(k) >= 5) fail(429, 'Juda ko\u2018p urinish');
  if (!C.checkPw(String(ctx.body.pass || ''), D.admin)) { C.limit(k, 5, 600000); C.audit('psixologik', { type: 'login_fail', msg: 'Psixolog paneliga noto\u2018g\u2018ri kirish', role: 'psy-admin', ip: ctx.ip }); fail(401, 'Parol noto\u2018g\u2018ri'); }
  C.audit('psixologik', { type: 'login', msg: 'Psixolog/imtihon beruvchi kirdi', user: 'psy-admin', role: 'psy-admin', ip: ctx.ip });
  return { token: C.sign({ aud: 'psy-admin', sub: 'psy-admin' }, 8 * 3600) };
});
app.get('/api/admin/overview', async () => {
  let users = []; try { users = (await C.call(ID_URL, '/internal/users')).users; } catch (e) { fail(503, 'xmp.id xizmati javob bermayapti'); }
  const due = users.filter(u => !D.res[u.xid] || D.res[u.xid].at < Date.now() - YEAR);
  const al = Object.entries(D.alerts).filter(([, a]) => !a.done).map(([xid, a]) => ({ xid, name: (users.find(u => u.xid === xid) || {}).name || '', at: a.at, role: a.role, flags: a.flags }));
  return { total: users.length, done: users.length - due.length, notDone: due.slice(0, 300).map(u => ({ xid: u.xid, name: u.name, phone: u.phone })), notDoneCount: due.length, alerts: al };
}, AD);
app.get('/api/admin/result/:xid', ctx => {
  const r = D.res[String(ctx.params.xid).toUpperCase()]; if (!r) fail(404, 'Natija yo\u2018q');
  C.audit('psixologik', { type: 'action', msg: 'Natija ko\u2018rildi: ' + ctx.params.xid, user: 'psy-admin', role: 'psy-admin', ip: ctx.ip });
  return { result: Object.assign({}, r, { summary: summary(r), form: { q: FORMS[r.role].q, opts: FORMS[r.role].opts, self: FORMS[r.role].self, txt: FORMS[r.role].txt } }) };
}, AD);
app.post('/api/admin/resolve', ctx => { const a = D.alerts[String(ctx.body.xid || '').toUpperCase()]; if (a) { a.done = true; s.save(); } return { ok: true }; }, AD);
app.get('/api/admin/ex', () => ({ types: Object.values(D.types), subjects: SUBJECTS, results: Object.values(D.sessions).filter(z => z.done && z.subj).sort((a, b) => b.end - a.end).slice(0, 200).map(z => ({ id: z.id, xid: z.xid, type: (D.types[z.type] || {}).name, total: z.total, pass: z.pass, end: z.end })), certs: Object.values(D.certs).sort((a, b) => b.at - a.at).slice(0, 200).map(c => Object.assign({}, c, { status: certStatus(c) })) }), AD);
app.post('/api/admin/ex/type', ctx => {
  const b = ctx.body, id = b.id && D.types[b.id] ? b.id : 'T' + C.rid(3), name = C.str(b.name, 100);
  if (name.length < 3) fail(400, 'Nomini yozing');
  const subjects = (Array.isArray(b.subjects) ? b.subjects : []).filter(x => SUBJECTS.includes(x)).slice(0, 6); if (!subjects.length) fail(400, 'Kamida bitta fan tanlang');
  const n = (v, lo, hi, d) => { v = v === undefined || v === '' ? d : +v; if (!Number.isFinite(v) || v < lo || v > hi) fail(400, 'Qiymat chegaradan tashqarida'); return Math.round(v); };
  D.types[id] = { id, kind: b.kind === 'oliygoh' ? 'oliygoh' : 'sertifikat', name, subjects, perSub: n(b.perSub, 1, 10, 10), passScore: n(b.passScore, 1, 100, 60), price: n(b.price, 0, 100000000, 0), validMonths: n(b.validMonths, 0, 240, 36), timeMin: n(b.timeMin, 5, 240, 60), retryDays: n(b.retryDays, 0, 365, 3), free1: !!b.free1, active: b.active !== false, desc: C.str(b.desc, 300) };
  s.save(); C.audit('psixologik', { type: 'action', msg: 'Imtihon turi saqlandi: ' + name, user: 'psy-admin', role: 'psy-admin', ip: ctx.ip }); return { type: D.types[id] };
}, AD);
app.post('/api/admin/ex/revoke', ctx => { const c = D.certs[String(ctx.body.id || '').toUpperCase()]; if (!c) fail(404, 'Topilmadi'); c.revoked = !ctx.body.undo; s.save(); C.audit('psixologik', { type: 'security', msg: 'Sertifikat ' + (c.revoked ? 'bekor qilindi' : 'tiklandi') + ': ' + c.id, user: 'psy-admin', role: 'psy-admin', ip: ctx.ip }); return { ok: true }; }, AD);

setInterval(() => { const n = Date.now(); for (const id in D.sessions) if (D.sessions[id].deadline + 86400000 < n) delete D.sessions[id]; s.save(); }, 3600000).unref();
app.listen(+process.env.PORT || 3103);
