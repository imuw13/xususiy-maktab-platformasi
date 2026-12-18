'use strict';
/* xmp.bank: Kundalik platformasi ichki banki. HAQIQIY bank emas, haqiqiy pul emas.
   Karta olish uchun xmp.id kerak. O\u2018tkazmadan komissiya (komissiya kartasiga) va keshbek (keshbek kartasiga). */
const path = require('path'), crypto = require('crypto');
const C = require('../../shared/common');
const { fail } = C;

const ID_URL = process.env.ID_URL || 'http://127.0.0.1:3101';
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const s = C.store(path.join(DATA, 'bank.json'), { cards: {}, users: {}, tx: [], refs: {}, sys: {}, admin: '', cfg: { feePct: 1, cashbackPct: 0.2, minTransfer: 1000, maxTransfer: 50000000, contact: '' } });
const D = s.d, MAX_TX = 100000;
C.firstRunSecret(s, 'admin', 'xmp.bank boshqaruvi', 'BANK_ADMIN_PASSWORD');

const KINDS = { n1: { prefix: '201303', name: 'kundalikn1' }, s: { prefix: '201500', name: 'kundaliks' }, cb: { prefix: '201900', name: 'kundalikcb (keshbek)' }, sup: { prefix: '201001', name: 'Asosiy karta' }, fee: { prefix: '201002', name: 'Komissiya kartasi' } };
const MAIN_LIMIT = 2;

function luhn(d) { let sum = 0; for (let i = 0; i < d.length; i++) { let n = +d[d.length - 1 - i]; if (i % 2 === 0) { n *= 2; if (n > 9) n -= 9; } sum += n; } return (10 - sum % 10) % 10; }
function newNo(prefix) {
  for (let i = 0; i < 100; i++) { let b = prefix; while (b.length < 15) b += crypto.randomInt(10); const no = b + luhn(b); if (!D.cards[no]) return no; }
  fail(500, 'Karta raqami yaratib bo\u2018lmadi');
}
function expStr(from) { const d = new Date(from || Date.now()); const y = d.getUTCFullYear() + 4, m = d.getUTCMonth() + 1; return String(m).padStart(2, '0') + '/' + String(y % 100).padStart(2, '0'); }
function expired(c) { if (!c.exp) return false; const [m, y] = c.exp.split('/').map(Number); return Date.now() >= Date.UTC(2000 + y, m, 1); }   // oy oxirigacha amal qiladi
function mkCard(kind, owner, title, extra) {
  const no = newNo(KINDS[kind].prefix), c = D.cards[no] = Object.assign({ no, kind, owner, title: title || KINDS[kind].name, bal: 0, exp: expStr(), st: 'active', created: Date.now() }, extra || {});
  return c;
}
/* tizim kartalari */
(function seed() {
  if (!D.sys.sup) { const c = mkCard('sup', 'SYS'); c.exp = '12/99'; c.bal = +process.env.BANK_SEED || 10000000000; D.sys.sup = c.no; }
  if (!D.sys.fee) { const c = mkCard('fee', 'SYS'); c.exp = '12/99'; D.sys.fee = c.no; }
  s.save();
})();
const SUP = () => D.cards[D.sys.sup], FEE = () => D.cards[D.sys.fee];
const fmtNo = no => no.replace(/(\d{4})(?=\d)/g, '$1 ');
const mine = xid => Object.values(D.cards).filter(c => c.owner === xid && c.st !== 'closed');
const usable = c => c && c.st === 'active' && !expired(c);
const pubCard = c => ({ no: c.no, fno: fmtNo(c.no), kind: c.kind, kname: KINDS[c.kind].name, title: c.title, bal: c.bal, exp: c.exp, st: c.st, expired: expired(c), parent: c.parent || '' });
const maskName = n => { const p = String(n || '').trim().split(/\s+/); return p.length < 2 ? p[0] : p[0] + ' ' + p.slice(1).map(x => x[0] + '.').join(' '); };
const money = (v, what) => { const n = Number(v); if (!Number.isInteger(n) || n <= 0 || n > 1e12) fail(400, (what || 'Summa') + ' butun musbat son bo\u2018lsin'); return n; };

function addTx(t) {
  const x = Object.assign({ id: 'T' + Date.now().toString(36) + C.rid(2), t: Date.now() }, t);
  D.tx.push(x); if (D.tx.length > MAX_TX) D.tx.splice(0, 5000); return x;
}
function move(from, to, amount) { from.bal -= amount; to.bal += amount; }

const app = C.createApp('bank', { publicDir: path.join(__dirname, 'public') });
const U = { aud: 'bank' }, AD = { aud: 'bank-admin' };
const bankUser = ctx => { const u = D.users[ctx.auth.sub]; if (!u) fail(401, 'Qaytadan kiring'); return u; };

app.get('/api/public', () => ({ contact: D.cfg.contact, feePct: D.cfg.feePct, cashbackPct: D.cfg.cashbackPct, minTransfer: D.cfg.minTransfer, maxTransfer: D.cfg.maxTransfer }));

/* ---------- foydalanuvchi ---------- */
app.post('/api/login', async ctx => {
  const { id, pass } = ctx.body;
  let r; try { r = await C.call(ID_URL, '/internal/login', { id: C.str(id, 40), pass: String(pass || ''), svc: 'bank', ip: ctx.ip }); }
  catch (e) { if (e.status >= 500 || !e.status) fail(503, 'xmp.id xizmati hozir javob bermayapti'); throw e; }
  const xid = r.user.xid; let u = D.users[xid];
  if (!u) { u = D.users[xid] = { xid, name: r.user.name, created: Date.now() }; }
  u.name = r.user.name; s.save();
  C.audit('bank', { type: 'login', msg: 'Bankka kirdi', user: xid, role: 'user', ip: ctx.ip });
  return { token: C.sign({ aud: 'bank', sub: xid }, 12 * 3600), me: { xid, name: u.name, complete: r.missing.length === 0, missing: r.missing } };
});

app.get('/api/me', async ctx => {
  const u = bankUser(ctx); let miss = [];
  try { const r = await C.call(ID_URL, '/internal/user/' + encodeURIComponent(u.xid)); miss = r.missing; u.name = r.user.name; } catch (e) { if (e.status === 404) fail(401, 'ID topilmadi'); }
  return { me: { xid: u.xid, name: u.name, complete: miss.length === 0, missing: miss }, cards: mine(u.xid).map(pubCard), cfg: { feePct: D.cfg.feePct, cashbackPct: D.cfg.cashbackPct, minTransfer: D.cfg.minTransfer, maxTransfer: D.cfg.maxTransfer, contact: D.cfg.contact } };
}, U);

app.post('/api/card/open', async ctx => {
  const u = bankUser(ctx), kind = ctx.body.kind;
  if (kind !== 'n1' && kind !== 's') fail(400, 'Karta turini tanlang: kundalikn1 yoki kundaliks');
  let r; try { r = await C.call(ID_URL, '/internal/user/' + encodeURIComponent(u.xid)); } catch (e) { fail(e.status === 404 ? 401 : 503, e.status === 404 ? 'ID topilmadi' : 'xmp.id xizmati javob bermayapti'); }
  if (r.user.status !== 'active') fail(403, 'ID bloklangan');
  if (r.missing.length) fail(400, 'Akkauntda ma\u2019lumotlarni to\u2018ldiring: ' + r.missing.join(', ') + '. xmp.id da to\u2018ldirib qaytib keling', { code: 'incomplete' });
  const mains = mine(u.xid).filter(c => c.kind === 'n1' || c.kind === 's');
  if (mains.length >= MAIN_LIMIT) fail(400, 'Bitta foydalanuvchiga ' + MAIN_LIMIT + ' ta asosiy karta (keshbek kartasi bilan jami ' + MAIN_LIMIT * 2 + ' ta) ochiladi');
  const c = mkCard(kind, u.xid, null, {}), cb = mkCard('cb', u.xid, null, { parent: c.no });
  s.save(); C.audit('bank', { type: 'action', msg: 'Karta ochdi: ' + KINDS[kind].name, user: u.xid, role: 'user', ip: ctx.ip });
  return { cards: mine(u.xid).map(pubCard) };
}, U);

app.post('/api/card/close', ctx => {   // egasi yopadi; qoldiq o'z boshqa kartasiga o'tadi. MUZLATISH egasida YO'Q: faqat bank muzlatadi
  const u = bankUser(ctx), c = D.cards[String(ctx.body.no || '')];
  if (!c || c.owner !== u.xid || c.st === 'closed') fail(404, 'Karta topilmadi');
  if (c.st === 'frozen') fail(403, 'Karta bank tomonidan muzlatilgan. Yopib bo\u2018lmaydi');
  if (c.kind === 'cb') fail(400, 'Keshbek kartasi asosiy karta bilan birga yopiladi');
  const group = [c].concat(Object.values(D.cards).filter(x => x.parent === c.no && x.st !== 'closed'));
  if (group.some(x => x.st === 'frozen')) fail(403, 'Bog\u2018liq karta muzlatilgan');
  const total = group.reduce((t, x) => t + x.bal, 0);
  if (total > 0) {
    const to = D.cards[String(ctx.body.to || '')];
    if (!to || to.owner !== u.xid || !usable(to) || group.includes(to)) fail(400, 'Qoldiq ' + total + ' so\u2018m bor. Uni o\u2018tkazish uchun o\u2018zingizning boshqa faol kartangizni tanlang');
    group.forEach(x => { if (x.bal > 0) { addTx({ type: 'close', from: x.no, to: to.no, amount: x.bal, note: 'Karta yopilganda qoldiq o\u2018tkazildi', by: u.xid }); to.bal += x.bal; x.bal = 0; } });
  }
  group.forEach(x => x.st = 'closed'); s.save();
  C.audit('bank', { type: 'action', msg: 'Karta yopdi: ' + fmtNo(c.no), user: u.xid, role: 'user', ip: ctx.ip });
  return { cards: mine(u.xid).map(pubCard) };
}, U);

function resolveTo(to) {
  const v = String(to || '').replace(/\s/g, '').toUpperCase();
  if (/^\d{16}$/.test(v)) return D.cards[v];
  if (/^XMP-[A-Z0-9]{8}$/.test(v)) return mine(v).find(c => (c.kind === 'n1' || c.kind === 's') && usable(c));
  return null;
}
const ownerName = c => c.owner === 'SYS' ? 'Kundalik platformasi' : maskName((D.users[c.owner] || {}).name);

app.post('/api/lookup', ctx => {
  bankUser(ctx); const c = resolveTo(ctx.body.to);
  if (!c || !usable(c)) fail(404, 'Karta yoki ID topilmadi (yoki karta faol emas)');
  return { name: ownerName(c), card: fmtNo(c.no).slice(0, 4) + ' **** **** ' + c.no.slice(-4), kind: KINDS[c.kind].name };
}, U);

app.post('/api/transfer', ctx => {
  const u = bankUser(ctx), b = ctx.body, amount = money(b.amount), from = D.cards[String(b.from || '')], to = resolveTo(b.to);
  if (!from || from.owner !== u.xid) fail(404, 'Qaysi kartadan o\u2018tkazish kerakligini tanlang');
  if (!usable(from)) fail(403, from.st === 'frozen' ? 'Karta bank tomonidan muzlatilgan' : 'Kartaning muddati tugagan yoki yopilgan');
  if (!to || !usable(to)) fail(404, 'Qabul qiluvchi karta topilmadi yoki faol emas');
  if (to === from) fail(400, 'Bir xil kartaga o\u2018tkazib bo\u2018lmaydi');
  if (amount < D.cfg.minTransfer) fail(400, 'Eng kam o\u2018tkazma ' + D.cfg.minTransfer + ' so\u2018m');
  if (amount > D.cfg.maxTransfer) fail(400, 'Bir o\u2018tkazma ' + D.cfg.maxTransfer + ' so\u2018mdan oshmasin');
  const free = to.owner === u.xid || to.owner === 'SYS', fee = free ? 0 : Math.ceil(amount * D.cfg.feePct / 100);
  if (from.bal < amount + fee) fail(402, 'Mablag\u2018 yetarli emas. Kerak: ' + (amount + fee) + ' so\u2018m (komissiya ' + fee + ')');
  from.bal -= amount + fee; to.bal += amount; if (fee) FEE().bal += fee;
  let cashback = 0;
  if (fee) {   // keshbek: yuboruvchining keshbek kartasiga, komissiya kartasidan
    const cb = mine(u.xid).find(c => c.kind === 'cb' && usable(c)), want = Math.floor(amount * D.cfg.cashbackPct / 100);
    if (cb && want > 0 && FEE().bal >= want) { FEE().bal -= want; cb.bal += want; cashback = want; }
  }
  const tx = addTx({ type: 'transfer', from: from.no, to: to.no, amount, fee, cashback, note: C.str(b.note, 120), by: u.xid, toName: ownerName(to) });
  s.save();
  C.audit('bank', { type: 'action', msg: 'O\u2018tkazma ' + amount + ' so\u2018m \u2192 ' + fmtNo(to.no).slice(0, 4) + '\u2026' + to.no.slice(-4), user: u.xid, role: 'user', ip: ctx.ip, meta: { fee, cashback } });
  return { tx, cards: mine(u.xid).map(pubCard) };
}, U);

app.get('/api/tx', ctx => {
  const u = bankUser(ctx), nos = new Set(mine(u.xid).concat(Object.values(D.cards).filter(c => c.owner === u.xid && c.st === 'closed')).map(c => c.no));
  const out = []; for (let i = D.tx.length - 1; i >= 0 && out.length < 100; i--) { const t = D.tx[i]; if (nos.has(t.from) || nos.has(t.to)) out.push(Object.assign({}, t, { in: nos.has(t.to) && !nos.has(t.from) })); }
  return { tx: out };
}, U);

/* ---------- ichki API (boshqa xizmatlar: kontrakt, imtihon to'lovi, maosh, stipendiya) ---------- */
app.post('/internal/charge', ctx => {
  const b = ctx.body, amount = money(b.amount), ref = C.str(b.ref, 80), xid = String(b.xid || '').toUpperCase();
  if (ref && D.refs[ref]) return { ok: true, dup: true, tx: D.tx.find(t => t.id === D.refs[ref]) };
  const cards = mine(xid).filter(usable); if (!cards.length) fail(409, 'Foydalanuvchida faol karta yo\u2018q. xmp.bank da karta oching', { code: 'nocard' });
  const from = b.card ? cards.find(c => c.no === b.card) : cards.filter(c => c.kind !== 'cb').concat(cards.filter(c => c.kind === 'cb')).find(c => c.bal >= amount);
  if (!from || from.bal < amount) fail(402, 'Karta hisobida mablag\u2018 yetarli emas', { code: 'funds' });
  const to = b.to === 'fee' ? FEE() : (/^\d{16}$/.test(String(b.to || '')) ? D.cards[b.to] : SUP());
  if (!to || to.st === 'closed') fail(400, 'Qabul qiluvchi karta noto\u2018g\u2018ri');
  move(from, to, amount);
  const tx = addTx({ type: 'charge', from: from.no, to: to.no, amount, fee: 0, cashback: 0, note: C.str(b.note, 120), by: xid, svc: C.str(b.svc, 20) });
  if (ref) D.refs[ref] = tx.id; s.save();
  C.audit('bank', { type: 'action', msg: 'To\u2018lov (' + (C.str(b.svc, 20) || 'xizmat') + '): ' + amount + ' so\u2018m', user: xid, role: 'service', meta: { note: C.str(b.note, 80) } });
  return { ok: true, tx };
}, { internal: true });

app.post('/internal/payout', ctx => {   // maosh, stipendiya: asosiy kartadan
  const b = ctx.body, amount = money(b.amount), ref = C.str(b.ref, 80);
  if (ref && D.refs[ref]) return { ok: true, dup: true, tx: D.tx.find(t => t.id === D.refs[ref]) };
  const to = b.toCard ? D.cards[b.toCard] : mine(String(b.toXid || '').toUpperCase()).find(c => (c.kind === 'n1' || c.kind === 's') && usable(c));
  if (!to || !usable(to)) fail(409, 'Qabul qiluvchida faol karta yo\u2018q', { code: 'nocard' });
  if (SUP().bal < amount) fail(402, 'Asosiy kartada mablag\u2018 yetarli emas', { code: 'funds' });
  move(SUP(), to, amount);
  const tx = addTx({ type: 'payout', from: SUP().no, to: to.no, amount, fee: 0, cashback: 0, note: C.str(b.note, 120), by: 'SYS', svc: C.str(b.svc, 20) });
  if (ref) D.refs[ref] = tx.id; s.save();
  C.audit('bank', { type: 'action', msg: 'To\u2018lov berildi (' + (C.str(b.svc, 20) || 'xizmat') + '): ' + amount + ' so\u2018m', user: to.owner, role: 'service' });
  return { ok: true, tx };
}, { internal: true });

app.get('/internal/balance/:xid', ctx => { const cs = mine(String(ctx.params.xid).toUpperCase()); return { total: cs.reduce((t, c) => t + c.bal, 0), cards: cs.map(pubCard) }; }, { internal: true });

/* ---------- bank boshqaruvi (katta admin) ---------- */
app.post('/api/admin/login', ctx => {
  const k = 'bal:' + ctx.ip; if (C.limitCount(k) >= 5) fail(429, 'Juda ko\u2018p urinish');
  if (!C.checkPw(String(ctx.body.pass || ''), D.admin)) { C.limit(k, 5, 600000); C.audit('bank', { type: 'login_fail', msg: 'Bank boshqaruviga noto\u2018g\u2018ri kirish', role: 'bank-admin', ip: ctx.ip }); fail(401, 'Parol noto\u2018g\u2018ri'); }
  C.audit('bank', { type: 'login', msg: 'Bank boshqaruvchisi kirdi', user: 'bank-admin', role: 'bank-admin', ip: ctx.ip });
  return { token: C.sign({ aud: 'bank-admin', sub: 'bank-admin' }, 8 * 3600) };
});
const adm = (ctx, msg, meta) => C.audit('bank', { type: 'action', msg, user: 'bank-admin', role: 'bank-admin', ip: ctx.ip, meta });
app.get('/api/admin/overview', () => {
  let inCards = 0, n = 0; for (const c of Object.values(D.cards)) if (c.owner !== 'SYS' && c.st !== 'closed') { inCards += c.bal; n++; }
  return { sup: pubCard(SUP()), fee: pubCard(FEE()), inCards, cards: n, users: Object.keys(D.users).length, tx: D.tx.length, cfg: D.cfg };
}, AD);
app.get('/api/admin/cards', ctx => {
  const q = String(ctx.query.q || '').toLowerCase().replace(/\s/g, '');
  const list = Object.values(D.cards).filter(c => c.owner !== 'SYS' && (!q || (c.no + c.owner + ((D.users[c.owner] || {}).name || '')).toLowerCase().replace(/\s/g, '').includes(q))).sort((a, b) => b.created - a.created).slice(0, 200);
  return { cards: list.map(c => Object.assign(pubCard(c), { owner: c.owner, oname: (D.users[c.owner] || {}).name || '' })) };
}, AD);
const cardOf = no => { const c = D.cards[String(no || '').replace(/\s/g, '')]; if (!c || c.st === 'closed') fail(404, 'Karta topilmadi'); return c; };
app.post('/api/admin/topup', ctx => {   // haqiqiy pul serverdan tashqarida qabul qilinadi, shu yerda hisobga yoziladi
  const c = cardOf(ctx.body.card), a = money(ctx.body.amount); c.bal += a; addTx({ type: 'topup', from: 'CASH', to: c.no, amount: a, fee: 0, cashback: 0, note: C.str(ctx.body.note, 120), by: 'bank-admin' }); s.save();
  adm(ctx, 'Karta to\u2018ldirildi: ' + fmtNo(c.no) + ' +' + a, { owner: c.owner }); return { ok: true };
}, AD);
app.post('/api/admin/withdraw', ctx => {
  const c = cardOf(ctx.body.card), a = money(ctx.body.amount); if (c.bal < a) fail(402, 'Kartada mablag\u2018 yetarli emas'); c.bal -= a;
  addTx({ type: 'withdraw', from: c.no, to: 'CASH', amount: a, fee: 0, cashback: 0, note: C.str(ctx.body.note, 120), by: 'bank-admin' }); s.save();
  adm(ctx, 'Kartadan yechildi: ' + fmtNo(c.no) + ' -' + a, { owner: c.owner }); return { ok: true };
}, AD);
app.post('/api/admin/freeze', ctx => {
  const c = cardOf(ctx.body.card); if (c.owner === 'SYS') fail(400, 'Tizim kartasini muzlatib bo\u2018lmaydi');
  const on = !!ctx.body.on, ids = [c].concat(Object.values(D.cards).filter(x => x.parent === c.no && x.st !== 'closed'));   // asosiy karta bilan keshbek kartasi ham
  ids.forEach(x => x.st = on ? 'frozen' : 'active'); s.save(); adm(ctx, (on ? 'Karta muzlatildi: ' : 'Karta muzlatish bekor qilindi: ') + fmtNo(c.no), { owner: c.owner }); return { ok: true };
}, AD);
app.post('/api/admin/pay', ctx => {   // asosiy yoki komissiya kartasidan to'lov (stipendiya, qaytarish)
  const from = ctx.body.from === 'fee' ? FEE() : SUP(), to = cardOf(ctx.body.to), a = money(ctx.body.amount);
  if (from.bal < a) fail(402, 'Manba kartada mablag\u2018 yetarli emas'); move(from, to, a);
  addTx({ type: 'payout', from: from.no, to: to.no, amount: a, fee: 0, cashback: 0, note: C.str(ctx.body.note, 120), by: 'bank-admin' }); s.save();
  adm(ctx, 'To\u2018lov: ' + (from === FEE() ? 'komissiya' : 'asosiy') + ' kartadan ' + fmtNo(to.no) + ' ga ' + a); return { ok: true };
}, AD);
app.post('/api/admin/cfg', ctx => {
  const b = ctx.body, c = D.cfg;
  if (b.feePct !== undefined) { const v = +b.feePct; if (!(v >= 0 && v <= 10)) fail(400, 'Komissiya 0 dan 10% gacha'); c.feePct = v; }
  if (b.cashbackPct !== undefined) { const v = +b.cashbackPct; if (!(v >= 0 && v <= 5)) fail(400, 'Keshbek 0 dan 5% gacha'); c.cashbackPct = v; }
  if (b.minTransfer !== undefined) { const v = +b.minTransfer; if (!Number.isInteger(v) || v < 1) fail(400, 'Eng kam summa noto\u2018g\u2018ri'); c.minTransfer = v; }
  if (b.maxTransfer !== undefined) { const v = +b.maxTransfer; if (!Number.isInteger(v) || v < c.minTransfer) fail(400, 'Eng ko\u2018p summa noto\u2018g\u2018ri'); c.maxTransfer = v; }
  if (b.contact !== undefined) c.contact = C.str(b.contact, 200);
  s.save(); adm(ctx, 'Bank sozlamalari o\u2018zgartirildi', c); return { cfg: c };
}, AD);
app.get('/api/admin/tx', ctx => ({ tx: D.tx.slice(-Math.min(+ctx.query.limit || 100, 500)).reverse() }), AD);

app.listen(+process.env.PORT || 3102);
