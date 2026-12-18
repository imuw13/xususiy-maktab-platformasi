'use strict';
const PD = require('./plan-data');
const EX = require('./exam-data');
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
/* .env fayli (qo'shimcha kutubxonasiz): KEY=value qatorlari; tizim o'zgaruvchilari ustun turadi */
try { fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/).forEach(l => { const m = l.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/); if (m && !/^\s*#/.test(l) && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2'); }); } catch (e) {}
const PORT = process.env.PORT || 3000;
const DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(DIR, 'db.json');
fs.mkdirSync(DIR, { recursive: true });
let SECRET = process.env.SECRET || process.env.JWT_SECRET;
const SF = path.join(DIR, 'secret.txt');
if (!SECRET) { try { SECRET = fs.readFileSync(SF, 'utf8'); } catch (e) { SECRET = crypto.randomBytes(32).toString('hex'); fs.writeFileSync(SF, SECRET, { mode: 0o600 }); } }

const COLS = ['users', 'classes', 'subjects', 'schedule', 'grades', 'exams', 'duty', 'subs', 'news', 'hol', 'topics', 'plan', 'tasks', 'pay', 'att', 'sattn', 'clean', 'books', 'tfiles', 'qgr', 'docs', 'rooms', 'mm', 'mday'];
const ROLES = ['director', 'zavuch', 'zamdir', 'teacher', 'student', 'parent', 'librarian', 'cleaner', 'guard', 'admin'];
/* Maktab admini: faqat o'quvchi/ota-ona hisoblarini qo'shadi, sinfini o'zgartiradi va boshqa maktabga ko'chirish ishlarini yuritadi */
const isAdm = u => u.role === 'admin';
const canTr = u => isStaff(u) || isAdm(u);
const KID_R = ['student', 'parent'];
const TOP = r => r === 'director' || r === 'zavuch' || r === 'zamdir';   // boshqaruv: direktor, zavuch, zamdirektor
const EMP = ['director', 'zavuch', 'zamdir', 'teacher', 'librarian', 'cleaner', 'guard'];   // barcha xodimlar
const hm = () => tash().toISOString().slice(11, 16);
const nowMin = () => { const t = tash(); return t.getUTCHours() * 60 + t.getUTCMinutes(); };
const wdOf = ds => (new Date(ds + 'T00:00:00Z').getUTCDay() + 6) % 7;
const isHol = ds => db.hol.some(h => h.from <= ds && ds <= h.to);
/* Jadval versiyalari: har yozuvda from (boshlanish sanasi) va to (tugash sanasi, bo'sh = muddatsiz). Sanaga mos faol jadval: */
const mOff = (t, ds) => !!t && (db.mday || []).some(m => m.t === t && (m.date === ds || (Number.isInteger(m.wd) && wdOf(ds) === m.wd)));
const schedOn = ds => { const best = {}; db.schedule.forEach(x => { if (!x.dr && (x.from || '') <= ds && (!x.to || ds <= x.to)) { const k = x.cid + '|' + x.d + '|' + x.s, b = best[k]; if (!b || (x.from || '') >= (b.from || '')) best[k] = x; } }); return Object.values(best).filter(x => !(x.t && mOff(x.t, ds) && (!x.t2 || mOff(x.t2, ds)))); };
/* o'qituvchilik: o'qituvchi roli yoki o'qituvchilik qiladigan kutubxonachi/farrosh/qarovul (direktor/zavuch/zamdir doim boshqaruvchi) */
/* "Kelajak soati": har sinfda dushanba 1-soat, o'qituvchi = sinf rahbari. Joriy haftaning dushanbasidan boshlab ko'rinadi */
const monOf = ds => { const d = new Date(ds + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const dayBef = ds => new Date(Date.parse(ds + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
function ensureFuture() {
  if (!db.classes.length) return;
  let sb = db.subjects.find(x => x.name === FUTURE);
  if (!sb) { sb = { id: 'sbkelajak', name: FUTURE }; db.subjects.push(sb); }
  const t0 = today(), mon = monOf(t0), pre = dayBef(mon);
  if (!db.cfg.fh2) {   // v12 da bugun sanasidan boshlangan yozuvlarni joriy hafta dushanbasiga olib kelamiz
    db.schedule.forEach(x => { if (x.sub === sb.id && x.d === 0 && x.s === 1 && x.from && x.from > mon && x.from <= t0 && !db.schedule.some(k => k !== x && k.cid === x.cid && k.d === 0 && k.s === 1 && k.from === mon)) x.from = mon; });
    db.cfg.fh2 = 1;
  }
  db.classes.forEach(c => {
    const head = c.head || '';
    if (!db.cfg.fh.includes(c.id)) {
      const act = schedOn(t0).find(x => x.cid === c.id && x.d === 0 && x.s === 1);
      if (act && act.sub !== sb.id) { if ((act.from || '') > pre) db.schedule = db.schedule.filter(x => x !== act); else act.to = pre; }
      if (!act || act.sub !== sb.id) db.schedule.push({ cid: c.id, d: 0, s: 1, sub: sb.id, t: head, from: mon });
      db.cfg.fh.push(c.id);
    }
    db.schedule.forEach(x => { if (x.cid === c.id && x.sub === sb.id && x.d === 0 && x.s === 1 && (!x.to || x.to >= t0)) x.t = head; });
  });
}
/* 1-sinf: "Alifbe" fani "O\u2018qish" ga, "Yozuv" fani "Ona tili" ga qo'shiladi (dars jadvali, mavzu, baho, imtihon, reja, o'qituvchi fanlari). Faqat 1-sinflar uchun */
function mergeFirstGrade() {
  const nz = t => String(t || '').toLowerCase().replace(/[\u2018\u2019'`\u02bb\u02bc]/g, '').trim();
  const g1 = new Set(db.classes.filter(c => parseInt(c.name) === 1).map(c => c.id));
  if (!g1.size) return;
  for (const [srcNames, tn, label] of [[['alifbe', 'alifbo'], 'oqish', 'O\u2018qish'], [['yozuv'], 'ona tili', 'Ona tili']]) {
    const srcs = db.subjects.filter(x => srcNames.includes(nz(x.name)));
    if (!srcs.length) continue;
    let T = db.subjects.find(x => nz(x.name) === tn);
    if (!T) { T = { id: 'sb' + crypto.randomBytes(4).toString('hex'), name: label }; db.subjects.push(T); }
    const ids = new Set(srcs.map(x => x.id)), sCls = {};
    db.users.forEach(x => { if (x.role === 'student') sCls[x.id] = x.cid; });
    db.schedule.forEach(x => { if (g1.has(x.cid) && ids.has(x.sub)) x.sub = T.id; });
    ['topics', 'exams', 'plan'].forEach(c => db[c].forEach(x => { if (g1.has(x.cid) && ids.has(x.sub)) x.sub = T.id; }));
    db.grades.forEach(x => { if (g1.has(sCls[x.sid]) && ids.has(x.sub)) x.sub = T.id; });
    db.users.forEach(u => {
      if ((u.subs || []).some(k => ids.has(k)) && !u.subs.includes(T.id)) u.subs.push(T.id);
      if (u.tc) u.tc = [...new Set(u.tc.map(k => { const a = k.split('|'); return g1.has(a[0]) && ids.has(a[1]) ? a[0] + '|' + T.id : k; }))];
    });
    const left = srcs.filter(x => ![db.schedule, db.topics, db.exams, db.plan].some(arr => arr.some(y => y.sub === x.id)) && !db.grades.some(y => y.sub === x.id) && !db.users.some(u => (u.tc || []).some(k => k.split('|')[1] === x.id)));
    if (left.length) {   // boshqa joyda ishlatilmayotgan eski fanlar olib tashlanadi
      const gone = new Set(left.map(x => x.id));
      db.subjects = db.subjects.filter(x => !gone.has(x.id));
      db.users.forEach(u => { if (u.subs) u.subs = u.subs.filter(k => !gone.has(k)); });
    }
  }
}
const isTch = u => u.role === 'teacher' || (!!u.teach && EMP.includes(u.role) && !TOP(u.role));
/* O'qituvchi sinf+fan juftligi FAQAT joriy dars jadvaliga qarab aniqlanadi: jadvalda kimga dars o'tish biriktirilgan bo'lsa, sinf shunga ko'rinadi.
   Avval o'tgan, hozir o'tmaydigan (jadvaldan olib tashlangan) juftliklar o'chiriladi. O'zi belgilagan juftlik faqat jadvalda o'qituvchi biriktirilmagan fanda amal qiladi */
const liveSch = x => !x.dr && (!x.to || x.to >= today());   // dr = qoralama (hali «yuklanmagan») dars: faqat xodimlar ko'radi
function qRangeFor(ds) { const Qs = db.cfg.quarters && db.cfg.quarters.length ? db.cfg.quarters : PD.QUARTERS; return Qs.find(k => k.from <= ds && ds <= k.to) || Qs.find(k => k.from > ds) || Qs[Qs.length - 1] || null; }
function schedSigs() {
  const C = {}, T = {};
  db.schedule.filter(liveSch).forEach(e => { const k = e.d + '.' + e.s + '.' + e.sub + '.' + (e.t || '') + '.' + (e.t2 || ''); (C[e.cid] = C[e.cid] || []).push(k); [e.t, e.t2].forEach(t => { if (t) (T[t] = T[t] || []).push(e.cid + '.' + k); }); });
  const j = o => { const r = {}; for (const k in o) r[k] = o[k].sort().join('|'); return r; }; return { C: j(C), T: j(T) };
}
/* jadval o'zgarganda: sinf uchun (o'quvchi/ota-ona ko'radi) va faqat darsi o'zgargan o'qituvchi uchun belgi qo'yiladi */
function trackSched() {
  const cur = schedSigs(), old = db.sigs; db.sigs = cur; if (!old) return;
  const g = db.schg = db.schg || { c: {}, t: {} }, at = new Date(now()).toISOString();
  for (const k of new Set([...Object.keys(cur.C), ...Object.keys(old.C)])) if (cur.C[k] !== old.C[k]) g.c[k] = at;
  for (const k of new Set([...Object.keys(cur.T), ...Object.keys(old.T)])) if (cur.T[k] !== old.T[k]) g.t[k] = at;
}
function schgFor(u) {
  const g = db.schg; if (!g || u.role === 'super') return null;
  if (u.role === 'student') return { c: g.c[u.cid] ? { [u.cid]: g.c[u.cid] } : {} };
  if (u.role === 'parent') { const c = {}; (u.children && u.children.length ? u.children : [u.child]).filter(Boolean).forEach(id => { const k = db.users.find(x => x.id === id); if (k && g.c[k.cid]) c[k.cid] = g.c[k.cid]; }); return { c }; }
  return { t: g.t[u.id] || '' };
}
function schedEmpty() { const fut = new Set(db.subjects.filter(s => s.name === FUTURE).map(s => s.id)); return !db.schedule.some(x => liveSch(x) && !fut.has(x.sub)); }
const teachPair = (u, cid, sub) => {
  const es = db.schedule.filter(x => x.cid === cid && x.sub === sub && liveSch(x));
  if (es.some(x => x.t === u.id || x.t2 === u.id)) return true;
  return (u.tc || []).includes(cid + '|' + sub) && es.length > 0 && !es.some(x => x.t || x.t2);
};
function cleanTeach() {
  db.users.forEach(u => { if (Array.isArray(u.tc) && u.tc.length) { const n = u.tc.filter(k => { const a = k.split('|'); return teachPair(u, a[0], a[1]); }); if (n.length !== u.tc.length) u.tc = n; } });
}
/* maosh: haftalik dars soati x katta admin belgilagan 1 soat narxi (standart 1 000 000 so'm) */
const RATE = () => { const sc = REG.list.find(x => x.id === CUR); return sc && sc.hourRate > 0 ? sc.hourRate : 1000000; };
const weekHours = (id, ds) => schedOn(ds).filter(x => x.t === id || x.t2 === id).length;
const payRef = m => { const t = today(), cm = t.slice(0, 7); return m === cm ? t : m < cm ? new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10) : m + '-01'; };
const qOf = ds => { const Q = db.cfg.quarters && db.cfg.quarters.length ? db.cfg.quarters : PD.QUARTERS; let z = Q.find(k => k.from <= ds && ds <= k.to); if (!z) { const a = Q.filter(k => k.from <= ds); z = a[a.length - 1] || Q[0]; } return z.n; };
const bellOf = s => String(db.cfg.bells[s - 1] || '').split('-');
const ID = /^[a-z0-9_-]{2,30}$/i;
const MAXES = [10];   // kundalik baho: 10 ballik
const BSB_CAP = 50, CHSB_CAP = 40;   // chorak: kundalik 10 + BSB 50 + CHSB 40 = 100 ball
const FUTURE = 'Kelajak soati';
const EXMAX = [10, 15, 20, 25, 30, 35, 40, 45, 50];   // BSB / CHSB uchun maksimal ballar
const BELLS = ['08:00-08:45', '08:55-09:40', '09:50-10:35', '10:45-11:30', '11:40-12:25', '12:35-13:20', '13:30-14:15'];
const now = () => process.env.FAKE_NOW ? +process.env.FAKE_NOW : Date.now();
const tash = () => new Date(now() + 5 * 36e5);            // Toshkent vaqti (UTC+5)
const today = () => tash().toISOString().slice(0, 10);
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= '1900-01-01' && s <= '2100-12-31' && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const mins = s => { const a = String(s).split(':'); return a[0] * 60 + +a[1]; };
function inLesson(u, cid, sub, stu) {
  if (db.hol.some(h => h.from <= today() && today() <= h.to)) return false;   // ta'til: dars yo'q
  const t = tash(), d = (t.getUTCDay() + 6) % 7, m = t.getUTCHours() * 60 + t.getUTCMinutes(), g = stu && stu.grp && stu.grp[sub] === 2 ? 2 : 1;
  return schedOn(today()).some(x => { const b = String(db.cfg.bells[x.s - 1] || '').split('-'); return x.cid === cid && x.d === d && (x.t2 ? (g === 2 ? x.t2 === u.id : x.t === u.id) : x.t === u.id) && x.sub === sub && b.length > 1 && m >= mins(b[0]) && m <= mins(b[1]) + 10; });
}
const DEFBELL = { start: '09:00', len: 40, brk: 5, n: 6 };
const validBell = b => b && /^\d\d:\d\d$/.test(b.start) && b.len >= 20 && b.len <= 90 && b.brk >= 0 && b.brk <= 30 && b.n >= 1 && b.n <= 10;
function mkBells(b) { const f = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); const o = []; let m = mins(b.start); for (let i = 0; i < b.n; i++) { o.push(f(m) + '-' + f(m + b.len)); m += b.len + b.brk; } return o; }
function seedHol() {   // standart chorak ta'tillari har bir maktabga bir marta avtomatik qo'shiladi (keyin tahrirlash mumkin)
  if (db.cfg.holSeeded) return;
  PD.HOLIDAYS.forEach(h => { if (!(REG.hdel || []).includes(h.id) && !db.hol.some(x => x.id === h.id)) db.hol.push(Object.assign({}, h)); });
  db.cfg.holSeeded = true;
}
function seedTalim() {   // v35: yuqori menyuga «Ta‘lim» bo'limi (Mening maktabim, Mening sinfim, Kundalik, Dars jadvali) bir marta avtomatik qo'shiladi, direktor keyin o'zgartira oladi
  if (db.cfg.talim) return;
  db.cfg.talim = 1;
  if (!Array.isArray(db.mm)) db.mm = [];
  if (db.mm.some(x => x.k === 'sec' && x.par === 'top' && /^ta.{0,2}lim$/i.test(String(x.title || '').trim()))) return;
  const used = new Set(db.mm.filter(x => x.k === 'sec').flatMap(x => x.links || []));
  db.mm.push({ id: 's' + crypto.randomBytes(5).toString('hex'), k: 'sec', par: 'top', vis: 'all', sec: '', title: 'Ta\u2018lim', ic: '', body: '', date: today(), imgs: [], files: [], by: '', links: ['Mening maktabim', 'Mening sinfim', 'Kundalik', 'Dars jadvali'].filter(n => !used.has(n)) });
}
function fixCfg() {
  db.cfg = db.cfg || {};
  if (!MAXES.includes(db.cfg.dmax)) db.cfg.dmax = 10;
  if (!Array.isArray(db.cfg.fh)) db.cfg.fh = [];
  db.cfg.school = db.cfg.school || '';
  if (!validBell(db.cfg.bell)) db.cfg.bell = Object.assign({}, DEFBELL);
  db.cfg.bells = mkBells(db.cfg.bell);
}
/* saylov: ovozlar kimga berilgani faqat sinf rahbari/ma'muriyatga ko'rinadi */
function cv(c, u) {
  if (!c.elec) return c;
  const v = c.elec.votes || {}, tally = {};
  Object.values(v).forEach(k => tally[k] = (tally[k] || 0) + 1);
  const e = { open: c.elec.open, n: Object.keys(v).length, mine: v[u.id] || '' };
  if (isStaff(u) || c.head === u.id || !c.elec.open) e.tally = tally;
  return Object.assign({}, c, { elec: e });
}

/* BSB/CHSB onlayn: berilgan kuni tun 00:00 gacha ochiq turadi, keyin avtomatik yopiladi */
const exOpen = x => !!x.open && x.od === today();
const kidsOf = u => [...new Set((Array.isArray(u.children) && u.children.length ? u.children : [u.child]).filter(Boolean))].filter(id => db.users.some(x => x.id === id && x.role === 'student')).slice(0, 4);
/* Yangi o'zbek alifbosi (ş=sh, ç=ch, ö=o‘, ğ=gʻ) ilovada ko'rsatiladi va yoziladi. Loginlar esa har doim oddiy lotin harflarida (ASCII) saqlanadi, shuning uchun loginga yozilgan ş ç ö ğ avtomatik sh ch o g ga almashadi. Parollarga tegilmaydi */
const UZM = { 'ş': 'sh', 'Ş': 'sh', 'ç': 'ch', 'Ç': 'ch', 'ö': 'o', 'Ö': 'o', 'ğ': 'g', 'Ğ': 'g', 'ı': 'i', 'İ': 'i' };
const uzc = v => String(v).replace(/[şŞçÇöÖğĞıİ]/g, c => UZM[c]);
const S = (v, n) => String(v == null ? '' : v).slice(0, n);
const SL = (v, n) => uzc(S(v, n));
const isStaff = u => TOP(u.role);
const hp = (p, salt) => { salt = salt || crypto.randomBytes(16).toString('hex'); return { salt, hash: crypto.scryptSync(p, salt, 64).toString('hex') }; };
const same = (a, b) => { a = Buffer.from(a); b = Buffer.from(b); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const checkPw = (u, p) => same(hp(String(p), u.salt).hash, u.hash);
/* Direktor va katta admin parolni ko'ra olishi uchun parol shifrlangan holda (AES-256-GCM) ham saqlanadi */
const PK = () => crypto.createHash('sha256').update('pw|' + SECRET).digest();
const encPw = p => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', PK(), iv), ct = Buffer.concat([c.update(String(p), 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64'); };
const decPw = s => { try { const b = Buffer.from(s, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', PK(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); } catch (e) { return ''; } };
const setPw = (u, p) => { Object.assign(u, hp(p)); u.pwe = encPw(p); };

/* Ko'p maktabli saqlash: har maktab alohida fayl; "main" = birinchi maktab (db.json) */
let db, CUR = 'main';
const DBS = {};
const REGF = path.join(DIR, 'schools.json');
let REG = { sup: null, list: [], tr: [] };
const fileOf = id => id === 'main' ? FILE : path.join(DIR, 's_' + id + '.json');
const useSchool = id => { db = DBS[id]; CUR = id; };
/* Saqlash: DB_ENGINE=json (standart, fayllar) yoki DB_ENGINE=sqlite (Node 22.5+ ichidagi SQLite, qo'shimcha o'rnatish kerak emas).
   SQLite rejimida har bir yozuv (o'quvchi, baho, davomat ...) alohida qatorda saqlanadi, faqat o'zgarganlari yoziladi va butun saqlash bitta tranzaksiyada bajariladi */
let SQL = null; const SQC = {};
if ((process.env.DB_ENGINE || 'json').toLowerCase() === 'sqlite') {
  try {
    const { DatabaseSync } = require('node:sqlite');
    SQL = new DatabaseSync(process.env.SQLITE_FILE || path.join(DIR, 'kundalik.sqlite'));
    SQL.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS rec(sch TEXT NOT NULL, col TEXT NOT NULL, id TEXT NOT NULL, seq INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(sch,col,id)); CREATE TABLE IF NOT EXISTS meta(sch TEXT NOT NULL, k TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(sch,k)); CREATE INDEX IF NOT EXISTS rec_ord ON rec(sch,col,seq);');
    console.log('Ma\u2019lumotlar bazasi: SQLite');
  } catch (e) { console.log('SQLite ishga tushmadi (' + e.message + ') \u2014 JSON fayllar ishlatiladi'); SQL = null; }
}
function sqlRead(sch) {
  const rows = SQL.prepare('SELECT col,id,seq,data FROM rec WHERE sch=? ORDER BY col,seq').all(sch), meta = SQL.prepare('SELECT k,data FROM meta WHERE sch=?').all(sch);
  if (!rows.length && !meta.length) return null;
  const d = {}, cache = new Map(); meta.forEach(m => { d[m.k] = JSON.parse(m.data); });
  rows.forEach(r => { (d[r.col] = d[r.col] || []).push(JSON.parse(r.data)); cache.set(r.col + '|' + r.id, r.seq + '|' + r.data); });
  SQC[sch] = cache; return d;
}
function sqlWrite(sch, obj) {
  const cache = SQC[sch] || (SQC[sch] = new Map()), seen = new Set();
  const up = SQL.prepare('INSERT INTO rec(sch,col,id,seq,data) VALUES(?,?,?,?,?) ON CONFLICT(sch,col,id) DO UPDATE SET seq=excluded.seq,data=excluded.data'), del = SQL.prepare('DELETE FROM rec WHERE sch=? AND col=? AND id=?'),
    mup = SQL.prepare('INSERT INTO meta(sch,k,data) VALUES(?,?,?) ON CONFLICT(sch,k) DO UPDATE SET data=excluded.data'), mdel = SQL.prepare('DELETE FROM meta WHERE sch=? AND k=?'), rall = SQL.prepare('DELETE FROM rec WHERE sch=? AND col=?');
  SQL.exec('BEGIN');
  try {
    for (const k of Object.keys(obj)) {
      const v = obj[k], rows = Array.isArray(v) && v.length && v.every(x => x && typeof x === 'object' && typeof x.id === 'string') && new Set(v.map(x => x.id)).size === v.length;
      if (rows) {
        mdel.run(sch, k);
        v.forEach((x, i) => { const j = JSON.stringify(x), key = k + '|' + x.id, val = i + '|' + j; seen.add(key); if (cache.get(key) !== val) { up.run(sch, k, x.id, i, j); cache.set(key, val); } });
      } else { rall.run(sch, k); for (const key of [...cache.keys()]) if (key.startsWith(k + '|')) cache.delete(key); mup.run(sch, k, JSON.stringify(v === undefined ? null : v)); }
    }
    for (const key of [...cache.keys()]) if (!seen.has(key)) { const i = key.indexOf('|'); if (obj[key.slice(0, i)] !== undefined && Array.isArray(obj[key.slice(0, i)]) && obj[key.slice(0, i)].length) { del.run(sch, key.slice(0, i), key.slice(i + 1)); cache.delete(key); } }
    SQL.exec('COMMIT');
  } catch (e) { try { SQL.exec('ROLLBACK'); } catch (e2) {} delete SQC[sch]; throw e; }
}
function readDoc(sch, file) {
  if (SQL) { const d = sqlRead(sch); if (d) return d; }   // SQLite bo'sh bo'lsa, eski JSON fayldan avtomatik ko'chiriladi
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
/* Yozuvlar 0,6 soniyagacha yig'ilib bir marta saqlanadi (server tez ishlaydi); o'chirishda/to'xtatishda darhol saqlanadi */
const DIRTY = new Set(); let FT = null;
function writeNow(k) {
  if (k === '_reg') { if (SQL) return sqlWrite('_reg', REG); const t = REGF + '.tmp'; fs.writeFileSync(t, JSON.stringify(REG)); fs.renameSync(t, REGF); return; }
  const d = DBS[k]; if (!d) return;
  if (SQL) return sqlWrite(k, d);
  const f = fileOf(k), t = f + '.tmp'; fs.writeFileSync(t, JSON.stringify(d)); fs.renameSync(t, f);
}
function flushAll() {
  clearTimeout(FT); FT = null;
  for (const k of [...DIRTY]) { try { writeNow(k); DIRTY.delete(k); } catch (e) { console.error('Saqlash xatosi:', e.message); } }
  if (DIRTY.size) FT = setTimeout(flushAll, 3000);
}
const mark = k => { DIRTY.add(k); if (!FT) FT = setTimeout(flushAll, 600); };
function save() { mark(CUR); }
function saveReg() { mark('_reg'); }
['SIGINT', 'SIGTERM', 'SIGHUP'].forEach(sg => process.on(sg, () => { flushAll(); process.exit(0); }));
process.on('exit', flushAll);
process.on('uncaughtException', e => console.error('Kutilmagan xato:', (e && e.stack) || e));
process.on('unhandledRejection', e => console.error('Va\u2019da xatosi:', (e && e.stack) || e));
function initDb(login, pw, dname, school) {
  const d = { cfg: { dmax: 5, school: school || '' } };
  COLS.forEach(c => d[c] = []);
  for (let i = 1; i <= 11; i++) d.classes.push({ id: 'c' + i, name: i + '-A' });
  d.users.push(Object.assign({ id: 'u1', name: dname || 'Direktor', login, role: 'director', active: true }, hp(pw), { pwe: encPw(pw) }));
  return d;
}
function load() {
  try { REG = readDoc('_reg', REGF); } catch (e) { REG = { sup: null, list: [], tr: [], letters: [], batches: [] }; }
  if (!Array.isArray(REG.tr)) REG.tr = [];
  if (!Array.isArray(REG.letters)) REG.letters = [];
  if (!Array.isArray(REG.batches)) REG.batches = [];
  if (!Array.isArray(REG.guests)) REG.guests = [];
  if (!Array.isArray(REG.smslog)) REG.smslog = [];
  if (!Array.isArray(REG.edus)) REG.edus = [];
  certInit(); bankInit(); myidInit();
  if (!Array.isArray(REG.reqs)) REG.reqs = [];
  if (!Array.isArray(REG.paylog)) REG.paylog = [];
  admInit();
  REG.pricing = Object.assign({ y1: 5000, m6: 3000, m3: 2000, phone: '+998 94 315 21 91', card: '', holder: '', freeDays: 30, on: true }, REG.pricing || {});
  if (!REG.list.some(x => x.id === 'main')) REG.list.unshift({ id: 'main', name: 'Asosiy maktab', active: true, fee: 0, paidUntil: '', payments: [], created: today() });
  for (const sc of REG.list) {
    let d = null;
    try { d = readDoc(sc.id, fileOf(sc.id)); } catch (e) { d = null; }
    if (!d && sc.id === 'main') {
      const pw = process.env.ADMIN_PASSWORD || crypto.randomBytes(5).toString('hex');
      d = initDb('director', pw);
      console.log('Birinchi kirish -> login: director  parol: ' + pw + '  (kirgach o\u2018zgartiring)');
    }
    if (!d) continue;
    DBS[sc.id] = d; useSchool(sc.id);
    COLS.forEach(c => { if (!db[c]) db[c] = []; }); db.users.forEach(x => limInit(x)); fixCfg(); seedHol(); seedTalim(); ensureFuture(); mergeFirstGrade(); autoTopics(!db.cfg.tdd); db.cfg.tdd = 1; linkOnlineGrades(); cleanTeach(); if (!db.sigs) db.sigs = schedSigs();   // tdd: bir martalik tozalash (takroriy avtomatik mavzular)
    if (sc.id === 'main' && sc.name === 'Asosiy maktab' && db.cfg.school) sc.name = db.cfg.school;
    save();
  }
  REG.list = REG.list.filter(x => DBS[x.id]);
  if (!REG.sup || process.env.SUPER_PASSWORD || REG.supv !== 2) {   // supv: bir martalik yangilash (login/parol imomaddin1234)
    const pw = process.env.SUPER_PASSWORD || crypto.randomBytes(6).toString('hex'), lg = (process.env.SUPER_LOGIN || 'imomaddin1234').toLowerCase();
    REG.sup = Object.assign({ login: lg }, hp(pw)); REG.supv = 2;
    console.log('KATTA ADMIN -> login: ' + lg + '  parol: ' + pw + '  (kirgach o\u2018zgartiring)');
  }
  saveReg(); useSchool('main');
}

/* sessiya tokeni */
const sign = s => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');
const mk = (id, sc, r) => { const p = Buffer.from(JSON.stringify({ id, s: sc || 'main', r: r || undefined, exp: Date.now() + 7 * 864e5 })).toString('base64url'); return p + '.' + sign(p); };
const asRole = (u, r) => new Proxy(u, { get: (t, k) => k === 'role' ? r : k === '__base' ? t : t[k], set: (t, k, v) => { if (k !== 'role') t[k] = v; return true; } });
const XRL = ['director', 'zavuch', 'zamdir', 'teacher', 'librarian', 'cleaner', 'guard', 'parent', 'admin'];
function rolesOf(u) {   // foydalanuvchi o'tishi mumkin bo'lgan rollar (asosiy + qo'shimcha)
  const b = u.__base || u, L = [b.role]; if (TOP(b.role) && b.teach) L.push('teacher');
  (Array.isArray(b.xr) ? b.xr : []).forEach(x => { if (XRL.includes(x) && x !== b.role) L.push(x); });
  if (REG.edus.some(e => e.linked && e.linked.sid === CUR && e.linked.uid === b.id && e.active !== false)) L.push('edu');
  if (REG.cert && REG.cert.issuers.some(e => e.linked && e.linked.sid === CUR && e.linked.uid === b.id && e.active !== false && !e.kind)) L.push('cert');
  if (REG.cert && REG.cert.issuers.some(e => e.linked && e.linked.sid === CUR && e.linked.uid === b.id && e.active !== false && e.kind === 'id')) L.push('idr');
  return [...new Set(L)];
}
function auth(req) {
  const t = (req.headers.authorization || '').replace('Bearer ', ''), [p, s] = t.split('.');
  if (!p || !s || !same(sign(p), s)) return null;
  try { const d = JSON.parse(Buffer.from(p, 'base64url')); if (d.exp < Date.now()) return null;
    if (d.s === '*') return d.id === 'super' && REG.sup ? { id: 'super', name: REG.sup.name || 'Katta admin', role: 'super', active: true } : null;
    if (d.s === '_g') return (REG.guests || []).find(x => x.id === d.id) || null;
    if (d.s === '_c') { const e = (REG.cert.issuers || []).find(x => x.id === d.id); return e && e.active !== false ? e : null; }
    if (d.s === '_e') { const e = (REG.edus || []).find(x => x.id === d.id); return e && e.active !== false ? e : null; }
    const sc = REG.list.find(x => x.id === (d.s || 'main')); if (!sc || sc.active === false || !DBS[sc.id]) return null;
    useSchool(sc.id); const u = db.users.find(x => x.id === d.id); if (!u || u.moved) return null;
    const mvOk = u.mv && (u.role === 'student' || u.role === 'teacher');
    if (!u.active && !mvOk) { req.pay = 'blocked'; return u; }   // bloklangan: faqat profil va to'lov ma'lumoti
    if (u.mw && REG.myid) { if (myidOk(myidOf(u))) { delete u.mw; save(); } else if (u.mw.st === 'off') { req.pay = 'myid'; return u; } }
    const ls = limState(u); if (!ls.ok) { req.pay = 'expired'; return u; }   // muddati tugagan: faqat profil va to'lov ma'lumoti
    return d.r && d.r !== u.role && rolesOf(u).includes(d.r) ? asRole(u, d.r) : u; } catch (e) { return null; }
}

/* rolga qarab ko'rinadigan ma'lumot (parol hech qachon yuborilmaydi) */
const strip = u => { const { hash, salt, pwe, spe, sph, spc, ll, lh, lc, sn, lim, plan, gx, ...r } = u; if (gx && gx.st === 'done') r.gx = { score: gx.score, pass: gx.pass }; return r; };
/* Super parol (tezkor kirish): 5 belgi, login kerak emas. Egasi, direktor va katta adminga ko'rinadi (parol kabi shifrlangan holda saqlanadi) */
const spHash = x => crypto.createHmac('sha256', 'sp|' + SECRET).update(String(x)).digest('hex');
const spInfo = u => { const o = { sp: u.spe ? decPw(u.spe) : '' }; const c = u.spc; if (c && c.exp > Date.now()) { o.spcode = decPw(c.e); o.spexp = c.exp; } return o; };
const selfU = u => Object.assign(strip(u), spInfo(u));
const withPw = u => Object.assign(strip(u), { pw: decPw(u.pwe), sp: u.spe ? decPw(u.spe) : '' });
const pickc = (set, n) => Array.from({ length: n }, () => set[crypto.randomInt(set.length)]);
const genPw10 = () => { const a = [...pickc('0123456789', 9), ...pickc('abcdefghjkmnpqrstuvwxyz', 1)]; for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a.join(''); };   // 9 ta raqam + 1 kichik harf (xodimlar uchun)
const genCode = () => { const a = [...pickc('abcdefghjkmnpqrstuvwxyz', 2), ...pickc('23456789', 2), ...pickc('ABCDEFGHJKLMNPQRSTUVWXYZ', 2)]; for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a.join(''); };   // 2 kichik harf + 2 raqam + 2 bosh harf
const normPhone = p => { let d = String(p || '').replace(/\D/g, ''); if (d.length === 9) d = '998' + d; return /^998\d{9}$/.test(d) ? '+' + d : ''; };
/* SMS: .env da SMS_PROVIDER=termux (telefonning o'z SIM kartasi; pkg install termux-api) | eskiz (Eskiz.uz) | log (sinov: data/sms.log) */
const SMSP = (process.env.SMS_PROVIDER || 'none').toLowerCase();
const https = require('https'), { execFile } = require('child_process');
let ESK = { tok: '', exp: 0 };
const httpsPost = (host, pth, body, hdr) => new Promise((ok, no) => {
  const data = new URLSearchParams(body).toString();
  const rq = https.request({ host, path: pth, method: 'POST', timeout: 15000, headers: Object.assign({ 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(data) }, hdr || {}) }, r => { let t = ''; r.on('data', c => { t += c; }); r.on('end', () => { let j = {}; try { j = JSON.parse(t); } catch (e) {} ok({ s: r.statusCode, j }); }); });
  rq.on('timeout', () => rq.destroy(new Error('Vaqt tugadi'))); rq.on('error', no); rq.end(data);
});
async function smsSend(phone, text) {
  const to = String(phone).replace(/\D/g, '');
  if (SMSP === 'log') { fs.appendFileSync(path.join(DIR, 'sms.log'), JSON.stringify({ at: new Date(now()).toISOString(), to, text }) + '\n'); return { ok: true }; }
  if (SMSP === 'termux') return new Promise(res => execFile('termux-sms-send', ['-n', '+' + to, text], { timeout: 25000 }, (e, so, se) => res(e ? { ok: false, err: 'termux-sms-send: ' + String(se || e.message).slice(0, 120) } : { ok: true })));
  if (SMSP === 'eskiz') {
    try {
      if (!ESK.tok || Date.now() > ESK.exp) { const a = await httpsPost('notify.eskiz.uz', '/api/auth/login', { email: process.env.ESKIZ_EMAIL || '', password: process.env.ESKIZ_PASSWORD || '' }); ESK.tok = (a.j && a.j.data && a.j.data.token) || ''; ESK.exp = Date.now() + 25 * 864e5; if (!ESK.tok) return { ok: false, err: 'Eskiz: kirish xatosi' }; }
      const r = await httpsPost('notify.eskiz.uz', '/api/message/sms/send', { mobile_phone: to, message: text, from: process.env.SMS_FROM || '4546' }, { Authorization: 'Bearer ' + ESK.tok });
      return r.s >= 200 && r.s < 300 ? { ok: true } : { ok: false, err: 'Eskiz: ' + r.s + ' ' + JSON.stringify(r.j).slice(0, 100) };
    } catch (e) { return { ok: false, err: 'Eskiz: ' + e.message }; }
  }
  return { ok: false, err: 'SMS sozlanmagan (.env da SMS_PROVIDER)' };
}
function queueSms(u, pw) {
  const sc = CUR, id = u.id, nm2 = u.name, to = u.phone, text = 'Kundalik (' + (db.cfg.school || 'maktab') + '): login: ' + u.login + ' parol: ' + pw + '.' + (process.env.PUBLIC_URL ? ' Sayt: ' + process.env.PUBLIC_URL : '');
  smsSend(to, text).then(r => { const d = DBS[sc], x = d && d.users.find(k => k.id === id), at = new Date(now()).toISOString(); if (x) { x.sms = { at, ok: !!r.ok, err: r.err || '' }; mark(sc); } REG.smslog.push({ at, to, name: nm2, ok: !!r.ok, err: r.err || '' }); REG.smslog = REG.smslog.slice(-200); saveReg(); }).catch(() => {});
}
const pub = x => ({ id: x.id, name: x.name, role: x.role, cid: x.cid, grp: x.grp, subs: x.subs, active: x.active, room: x.room });
/* sinf reytingi: o'quvchining barcha baholari o'rtacha foizi (faqat ism va foiz ko'rinadi) */
function rankOf(cid) {
  return db.users.filter(x => x.role === 'student' && x.active !== false && x.cid === cid).map(s => {
    const cq = qOf(today()), g = db.grades.filter(x => x.sid === s.id && x.max > 0 && qOf(x.date) === cq), avg = g.length ? g.reduce((t, x) => t + x.sc / x.max, 0) / g.length : null;
    return { id: s.id, name: s.name, avg: avg == null ? null : Math.round(avg * 1000) / 10, n: g.length };
  }).filter(x => x.n > 0).sort((a, b) => b.avg - a.avg || a.name.localeCompare(b.name));
}
const RL = { director: 'Direktor', zavuch: 'Zavuch', zamdir: 'Zamdirektor', teacher: 'O\u2018qituvchi', librarian: 'Kutubxonachi', cleaner: 'Farrosh', guard: 'Qorovul' };
function mmVisible(u) {   // oynani kim ko'rishi: hammaga / xodimlarga / o'quvchi va ota-onaga (ichki oynalar ota oynaga bog'liq)
  let mm = db.mm;
  if (!isStaff(u)) {   // oynani kim ko'rishi: hammaga / xodimlarga / o'quvchi va ota-onaga (ichki oynalar ham ota oynaga bog'liq)
    const kid = u.role === 'student' || u.role === 'parent', okV = v => !v || v === 'all' || (v === 'kid' ? kid : !kid);
    const secs = new Map(mm.filter(x => x.k === 'sec').map(x => [x.id, x])), memo = new Map();
    const vis = id => { if (memo.has(id)) return memo.get(id); const x = secs.get(id); const r = !!x && okV(x.vis) && (['', 'mm', 'top'].includes(x.par || '') || vis(x.par)); memo.set(id, r); return r; };
    mm = mm.filter(x => x.k === 'post' || (x.k === 'sec' ? vis(x.id) : vis(x.sec)));
  }
  return mm;
}
function mmExtra(u, out) {   // Mening maktabim: sinflar, odamlar (kimga nima ko'rinishi roliga qarab)
  const act = x => x.active !== false, nm = id => { const x = db.users.find(k => k.id === id); return x ? x.name : ''; };
  out.mm = mmVisible(u).map(x => (x.imgs && x.imgs.length) || (x.files && x.files.length) ? Object.assign({}, x, { imgs: undefined, files: undefined, ni: (x.imgs || []).length, fn: (x.files || []).map(f => f.n) }) : x);   // rasm/fayl mazmuni alohida so'raladi (so'rov yengil bo'lsin)
  out.mmc = db.classes.map(c => ({ id: c.id, name: c.name, head: c.head ? nm(c.head) : '', psy: c.psy || '', n: db.users.filter(x => x.role === 'student' && act(x) && x.cid === c.id).length }));
  let cset = null;
  if (u.role === 'student') cset = new Set([u.cid]);
  else if (u.role === 'parent') cset = new Set(kidsOf(u).map(id => (db.users.find(x => x.id === id) || {}).cid));
  else if (!(isStaff(u) || isTch(u) || isAdm(u))) cset = new Set();
  const cn = id => { const c = db.classes.find(k => k.id === id); return c ? c.name : ''; };
  out.mmp = db.users.filter(x => act(x) && (RL[x.role] || (x.role === 'student' && (!cset || cset.has(x.cid))))).map(x => x.role === 'student' ? { id: x.id, name: x.name, role: 'student', cls: cn(x.cid) } : { id: x.id, name: x.name, role: x.role });
  return out;
}
function view(u) {
  const o = view0(u); if (o && o.me && u.role === 'student' && u.gradPend && db.univ) o.gp = { since: u.gradPend, pass: gradPassOf() };
  if (o && o.me) { const rl = rolesOf(u); if (rl.length > 1) { o.xroles = rl; o.xrole = u.role; } }
  if (!(o && o.me && !o.mvOnly)) { if (o && o.mvOnly && u.dipl) o.dip = u.dipl; return o; }
  const r = mmExtra(u, o);
  if (db.univ) { r.univ = { track: db.univ.track, tracks: EX.TRACKS, dirs: EX.DIRS.filter(x => x.track === db.univ.track).map(x => ({ id: x.id, name: x.name, years: x.years })) }; }
  else if (u.role === 'student' && admApp(u, false)) r.adm = admPub(u, admApp(u, false));
  if (db.kg) r.kg = 1;
  r.mydocs = db.docs.filter(x => x.rid === u.id).slice(-50).reverse();
  if (isStaff(u)) { r.certStu = certStu(); r.staffKids = db.users.filter(x => (x.children || []).length && x.role !== 'parent').map(x => ({ id: x.id, kids: x.children })); }
  if (db.kg) r.kgGroups = db.classes.map(c => ({ id: c.id, name: c.name, age: c.age }));
  if (db.kg && isStaff(u)) r.kgapps = kgAppsFor(CUR);
  if (!db.kg && !db.univ && isStaff(u)) { const l = REG.sadm.filter(a => a.school === CUR).slice(-150).reverse(); if (l.length) r.sadm = l.map(a => ({ id: a.id, name: a.name, birth: a.birth, fromKg: a.fromKg, st: a.st, at: a.at, note: a.note || '', enrLogin: a.enr ? a.enr.login : '' })); }
  return r;
}
function view0(u) {
  if (!u.active && u.mv && (u.role === 'student' || u.role === 'teacher')) return mvView(u);
  const out = { cfg: Object.assign({}, db.cfg, { rate: RATE() }), me: u.id, lim: limPub(u), payinfo: pubInfo(), rooms: db.rooms, schg: schgFor(u), schedEmpty: isStaff(u) && schedEmpty(), eduOn: eduOn(), reqs: (isStaff(u) || isAdm(u)) ? REG.reqs.filter(r => r.sid === CUR).slice(-50).reverse() : undefined };
  if (isStaff(u)) out.trc = trCount();
  if (isAdm(u)) {   // maktab admini: o'quvchi va ota-onalar (login/parol bilan), sinflar, ko'chirish
    out.trc = trCount();
    out.classes = db.classes.map(c => ({ id: c.id, name: c.name }));
    out.users = db.users.filter(x => x.id === u.id || KID_R.includes(x.role)).map(x => x.id === u.id ? selfU(x) : withPw(x));
    out.subjects = db.subjects; out.news = db.news; out.hol = db.hol; out.mday = db.mday;
    return out;
  }
  if (isStaff(u) || isTch(u)) {
    COLS.forEach(c => out[c] = db[c]);
    if (!isStaff(u)) out.schedule = db.schedule.filter(x => !x.dr);
    out.pay = u.role === 'director' ? db.pay : db.pay.filter(x => x.uid === u.id);
    const sc0 = REG.list.find(x => x.id === CUR);
    out.bill = u.role === 'director' && sc0 && sc0.paidUntil ? { until: sc0.paidUntil, overdue: sc0.paidUntil < today() } : null;
    if (!isStaff(u)) {
      out.sattn = u.role === 'guard' ? db.sattn : []; out.clean = u.role === 'cleaner' ? db.clean : [];
      out.tasks = db.tasks.filter(x => x.to === u.id);
      out.tfiles = db.tfiles.filter(x => teachPair(u, x.cid, x.sub));
      out.exams = db.exams.filter(x => teachPair(u, x.cid, x.sub));
      out.topics = db.topics.filter(x => teachPair(u, x.cid, x.sub));
      const hc = new Set(db.classes.filter(c => c.head === u.id).map(c => c.id)), sc2 = {};
      db.users.forEach(x => { if (x.role === 'student') sc2[x.id] = x.cid; });
      out.grades = db.grades.filter(x => hc.has(sc2[x.sid]) || teachPair(u, sc2[x.sid], x.sub));
      out.qgr = db.qgr.filter(x => hc.has(x.cid) || teachPair(u, x.cid, x.sub)); out.docs = [];
      const ids = new Set(out.exams.map(x => x.id));
      out.subs = db.subs.filter(x => ids.has(x.eid));
    }
    out.exams = out.exams.map(x => Object.assign({}, x, { open: exOpen(x) }));
    if (!isStaff(u)) out.books = u.role === 'librarian' ? db.books : db.books.filter(b => db.classes.some(c => c.id === b.cid && c.head === u.id));
    out.classes = db.classes.map(c => cv(c, u));
    out.users = db.users.map(x => u.role === 'director' ? (x.id === u.id ? Object.assign(withPw(x), spInfo(x)) : withPw(x)) : x.id === u.id ? selfU(x) : isStaff(u) ? strip(x) : pub(x));
    return out;
  }
  if (['librarian', 'cleaner', 'guard'].includes(u.role)) {   // kutubxonachi / farrosh / qarovul: faqat o'z ishi
    out.users = db.users.filter(x => x.id === u.id || (u.role === 'guard' && EMP.includes(x.role))).map(x => x.id === u.id ? selfU(x) : pub(x));
    out.tasks = db.tasks.filter(x => x.to === u.id); out.pay = db.pay.filter(x => x.uid === u.id);
    out.classes = db.classes.map(c => ({ id: c.id, name: c.name })); out.news = db.news; out.hol = db.hol;
    if (u.role === 'librarian') { out.subjects = db.subjects; out.books = db.books; }
    if (u.role === 'cleaner') out.clean = db.clean; if (u.role === 'guard') out.sattn = db.sattn;
    return out;
  }
  const kids = u.role === 'parent' ? kidsOf(u) : [], sid = u.role === 'student' ? u.id : kids[0], st = db.users.find(x => x.id === sid), cid = st && st.cid;
  if (u.role === 'student') { const cl0 = db.classes.find(k => k.id === cid); out.att = db.att.filter(x => x.cid === cid && (x.sid === u.id || (cl0 && cl0.pres === u.id))); }
  out.rank = rankOf(cid);
  if (u.role === 'student') out.trq = trAsk(u);
  if (u.role === 'parent') {   // ota / ona / vasiy: faqat o'z farzandlari (4 tagacha) baholari, o'zlashtirishi va sinf reytingi
    const kc = new Set(kids.map(id => (db.users.find(x => x.id === id) || {}).cid));
    out.ranks = {}; kc.forEach(c => { out.ranks[c] = rankOf(c); });
    out.users = db.users.filter(x => x.id === u.id || kids.includes(x.id) || (x.role === 'student' && kc.has(x.cid))).map(x => x.id === u.id ? Object.assign(selfU(x), { children: kids }) : pub(x));
    out.classes = db.classes.map(c => ({ id: c.id, name: c.name })); out.subjects = db.subjects; out.grades = db.grades.filter(x => kids.includes(x.sid)); out.qgr = db.qgr.filter(x => kids.includes(x.sid));
    return out;
  }
  out.users = db.users.filter(x => x.id === u.id || x.id === sid || ['teacher', 'zavuch', 'director', 'zamdir'].includes(x.role) || (!!x.teach && EMP.includes(x.role)) || (x.role === 'student' && x.cid === cid)).map(x => x.id === u.id ? selfU(x) : pub(x));
  out.classes = db.classes.map(c => cv(c, u)); out.subjects = db.subjects; out.news = db.news; out.hol = db.hol; out.mday = db.mday; out.mday = db.mday;
  out.schedule = db.schedule.filter(x => x.cid === cid && !x.dr);
  out.duty = db.duty.filter(x => x.cid === cid);
  out.exams = db.exams.filter(x => x.cid === cid).map(({ key, ...r }) => Object.assign(r, { open: exOpen(r) }));
  out.grades = db.grades.filter(x => x.sid === sid); out.qgr = db.qgr.filter(x => x.sid === sid);
  out.subs = db.subs.filter(x => x.sid === sid);
  out.topics = db.topics.filter(x => x.cid === cid);
  out.plan = db.plan.filter(x => x.cid === cid);
  return out;
}

/* o'qituvchi o'z fanini o'tadimi */
function teachSub(u, sub) {
  return isStaff(u) || (u.subs || []).includes(sub) || (u.tc || []).some(k => k.split('|')[1] === sub) || db.schedule.some(x => x.sub === sub && (x.t === u.id || x.t2 === u.id));
}

/* o'chirish ruxsati */
function canDel(u, c, x) {
  const r = u.role, st = isStaff(u), tch = isTch(u);
  if (c === 'users') { if (eduOn() && !u.edu && (x.role === 'student' || x.role === 'teacher')) return false; return (st || (isAdm(u) && KID_R.includes(x.role))) && x.id !== u.id && !(r !== 'director' && TOP(x.role)); }
  if (c === 'hol' && eduOn() && !u.edu) return false;
  if (['classes', 'subjects', 'schedule', 'news', 'hol'].includes(c)) return st;
  if (c === 'grades') return st || (tch && teachPair(u, (db.users.find(k => k.id === x.sid) || {}).cid, x.sub));
  if (c === 'exams') return st || (tch && teachPair(u, x.cid, x.sub));
  if (c === 'subs') { const e = db.exams.find(k => k.id === x.eid); return st || (tch && !!e && teachPair(u, e.cid, e.sub)); }
  if (c === 'topics') return st || (tch && teachPair(u, x.cid, x.sub));
  if (c === 'tfiles') return st || (tch && teachPair(u, x.cid, x.sub));
  if (c === 'mday') return st || x.t === u.id;
  if (c === 'docs' || c === 'qgr' || c === 'rooms' || c === 'mm') return st;
  if (c === 'duty') return false;   // navbatchilik yozuvlari o'chirilmaydi
  if (c === 'tasks') return st;
  if (c === 'att') return st || x.by === u.id;
  if (c === 'sattn' || c === 'clean') return st || (x.by === u.id && x.date === today());
  if (c === 'books') return st || (r === 'librarian' && x.by === u.id);
  if (c === 'pay') return r === 'director';
  return false;
}

/* BSB/CHSB: kalit bo'lsa ball avtomatik hisoblanadi va baholar bazasiga tushadi */
const nz = v => String(v == null ? '' : v).trim().toLowerCase().replace(/,/g, '.').replace(/\s+/g, '');
function autoScore(x, ans) {
  const n = x.type === 'CHSB' ? 20 : 5, ky = x.key || [];
  if (ky.length < n || ky.slice(0, n).some(k => !k)) return null;
  let hit = 0; for (let i = 0; i < n; i++) if (nz(ans[i]) === nz(ky[i])) hit++;
  return Math.round(hit / n * x.max);
}
/* eski onlayn natijalarni BSB-1/BSB-2 ustuniga bog'lash */
function linkOnlineGrades() { db.grades.forEach(g => { if (g.eid || !g.id.startsWith('x') || !['BSB', 'CHSB'].includes(g.type)) return; const sb = db.subs.find(x => ('x' + x.id).slice(0, 20) === g.id); if (sb) g.eid = sb.eid; }); }
function syncGrade(sub, x) {
  const id = ('x' + sub.id).slice(0, 20), i = db.grades.findIndex(g => g.id === id);
  if (sub.sc == null) { if (i >= 0) db.grades.splice(i, 1); return; }
  const rec = { id, sid: sub.sid, sub: x.sub, type: x.type, eid: x.id, sc: sub.sc, max: x.max, date: i >= 0 ? db.grades[i].date : today(), t: x.by };
  if (i >= 0) db.grades[i] = rec; else db.grades.push(rec);
}

/* qo'shish / yangilash: har bir yozuv tekshiriladi */
function upsert(u, c, n) {
  if (!n || typeof n !== 'object') return;
  const r = u.role, st = isStaff(u), tch = isTch(u), arr = db[c];
  if (c === 'schedule') {
    if (!st || !(n.d >= 0 && n.d < 7 && n.s >= 1 && n.s <= db.cfg.bells.length)) return;
    const fr = isDate(n.from) ? n.from : '', to = isDate(n.to) ? n.to : '';
    if (fr && to && to < fr) return 'Jadval tugash sanasi boshlanish sanasidan oldin bo\u2018lishi mumkin emas';
    const rec = { cid: S(n.cid, 20), d: n.d | 0, s: n.s | 0, sub: S(n.sub, 20), t: S(n.t, 20) };
    if (n.t2) rec.t2 = S(n.t2, 20);
    if (fr) rec.from = fr;
    if (n.dr) rec.dr = 1;
    const qr = qRangeFor(fr || today()), to2 = to || (qr ? qr.to : ''); if (to2) rec.to = to2;   // jadval qaysi chorakda yaratilsa, faqat shu chorakda amal qiladi
    const wkOff = tid => tid && (db.mday || []).some(m => m.t === tid && m.wd === rec.d), bt = wkOff(rec.t) ? rec.t : wkOff(rec.t2) ? rec.t2 : '';   // haftalik metodik kun
    if (bt) return ((db.users.find(k => k.id === bt) || {}).name || 'O\u2018qituvchi') + ' uchun bu hafta kuni metodik kun. Boshqa kun yoki boshqa o\u2018qituvchi tanlang';
    const i = arr.findIndex(x => x.cid === rec.cid && x.d === rec.d && x.s === rec.s && (x.from || '') === fr);
    if (i < 0) arr.push(rec); else arr[i] = rec;
    return;
  }
  if (!ID.test(n.id || '')) return;
  const ex = arr.find(x => x.id === n.id);
  const put = rec => { if (ex) { for (const k in ex) delete ex[k]; Object.assign(ex, rec); } else arr.push(rec); };

  if (c === 'users') {
    if (!st && !isAdm(u)) return;
    if (isAdm(u) && (!KID_R.includes(ex ? ex.role : n.role))) return 'Maktab admini faqat o\u2018quvchi va ota-onalarni boshqara oladi';
    if (r !== 'director' && (TOP(n.role) || (ex && TOP(ex.role)))) return 'Direktor, zavuch va zamdirektorni faqat direktor o\u2018zgartira oladi';
    const role = ex ? ex.role : (ROLES.includes(n.role) ? n.role : 'student');
    if (!ex && eduOn() && !u.edu && (role === 'student' || role === 'teacher')) return 'Yangi o\u2018quvchi va o\u2018qituvchini faqat ta\u2019lim boshqaruvchisi qo\u2018shadi. «So\u2018rov yuborish» orqali murojaat qiling';
    const login = SL(n.login, 40).trim().toLowerCase();
    if (!login || !S(n.name, 80).trim()) return 'Ism va login kiritilishi shart';
    if (db.users.some(x => !x.moved && x.login.toLowerCase() === login && x.id !== n.id)) return '"' + login + '" logini band. Boshqa login tanlang';
    const rec = { id: n.id, name: S(n.name, 80), login, role, active: ex && ex.id === u.id ? true : n.active !== false };
    const bd = isDate(n.birth) ? n.birth : (n.birth === '' ? '' : (ex && ex.birth) || ''); if (bd) rec.birth = bd;
    if (role === 'student') { rec.cid = S(n.cid, 20); const gp = {}; if (n.grp && typeof n.grp === 'object') Object.keys(n.grp).slice(0, 20).forEach(k => { if ([1, 2, 3, 4].includes(+n.grp[k])) gp[S(k, 20)] = +n.grp[k]; }); rec.grp = gp; }
    if (role === 'parent') {
      const ch = [...new Set((Array.isArray(n.children) ? n.children : [n.child]).map(x => S(x, 20)).filter(x => db.users.some(k => k.id === x && k.role === 'student')))].slice(0, 4);
      rec.children = ch; rec.child = ch[0] || ''; rec.kin = ['ota', 'ona', 'vasiy'].includes(n.kin) ? n.kin : (ex && ex.kin) || 'ota';
      if (!ch.length) return 'Kamida bitta farzandni tanlang (4 tagacha)';
    }
    const canT = EMP.includes(role) && role !== 'teacher', staffT = canT && !!n.teach;   // direktor, zavuch, kutubxonachi, farrosh, qarovul ham dars bersa
    if (canT) rec.teach = staffT;
    if (role === 'teacher' || staffT) {
      rec.subs = (Array.isArray(n.subs) ? n.subs : []).slice(0, 40).map(x => S(x, 20));
      const tcs = Array.isArray(n.tc) ? n.tc : (ex && ex.tc) || [];   // o'qituvchi o'zi belgilagan sinf|fan juftliklari
      rec.tc = [...new Set(tcs.map(x => S(x, 41)).filter(k => { const a = k.split('|'); return db.classes.some(c => c.id === a[0]) && db.subjects.some(f => f.id === a[1]); }))].slice(0, 200);
    }
    if (role === 'student' && ex && ex.cid !== rec.cid) { const oc = db.classes.find(k => k.id === ex.cid); if (oc && oc.pres === ex.id) oc.pres = ''; }
    if (ex && ex.sup) rec.sup = true;   // katta adminning o'qituvchi hisobi belgisi saqlansin
    if (ex) { ['mv', 'moved', 'movedTo', 'movedAt', 'fromSchool'].forEach(k => { if (ex[k] !== undefined) rec[k] = ex[k]; }); if (ex.mv || ex.moved) rec.active = ex.active; }   // ko'chirish holati faqat ko'chirish bo'limi orqali o'zgaradi
    if (ex && !n.pass) { rec.hash = ex.hash; rec.salt = ex.salt; if (ex.pwe) rec.pwe = ex.pwe; }
    else { const pw = String(n.pass || '').trim(); if (pw.length < 4) return login + ': parol kamida 4 belgi bo\u2018lsin'; Object.assign(rec, hp(pw)); rec.pwe = encPw(pw); }
    if (ex) ['dir', 'course', 'fin', 'fee', 'stip', 'score', 'since', 'parent', 'grad', 'gradFrom', 'dipl', 'spec', 'phone', 'spe', 'sph', 'spc', 'lim', 'plan', 'll', 'lh', 'lc', 'sn', 'fn', 'gn', 'pn', 'doc', 'cert', 'dip', 'addr', 'room', 'idno', 'idAt', 'sms', 'xr', 'children', 'cpaid', 'cpaidAt'].forEach(k => { if (ex[k] !== undefined) rec[k] = ex[k]; });
    if (EMP.includes(role) || role === 'student') {   // shaxsiy ma'lumotlar: ism-familiya (hamma), hujjatlar (pasport/ID, sertifikat, diplom, manzil) faqat ta'lim boshqaruvchisi
      const tx = (k, mx) => { if (n[k] !== undefined) { const v = S(n[k], mx).trim(); if (v) rec[k] = v; else delete rec[k]; } };
      const priv = !!u.edu || !eduOn();
      tx('fn', 40); tx('gn', 40); tx('pn', 40); tx('room', 12); if (priv) { tx('cert', 80); tx('dip', 80); tx('addr', 120); }
      if (priv && n.doc !== undefined) { const v = S(n.doc, 12).trim().toUpperCase().replace(/\s/g, ''); if (v && !/^([A-Z]{2}\d{7}|\d{9})$/.test(v)) return 'Pasport yoki ID karta raqami noto\u2018g\u2018ri (masalan: AE1234567)'; if (v) rec.doc = v; else delete rec.doc; }
      if (n.phone !== undefined && (priv || EMP.includes(role))) { const ph = S(n.phone, 20).trim(); if (ph) { const np = normPhone(ph); if (!np) return 'Telefon raqami noto\u2018g\u2018ri (masalan: +998 90 123 45 67)'; rec.phone = np; } else delete rec.phone; }
      if (!rec.idno) { let k = db.users.filter(x => x.idno).length + 1, id2; do { id2 = String(new Date(now()).getUTCFullYear()).slice(2) + String(k++).padStart(4, '0'); } while (db.users.some(x => x.idno === id2)); rec.idno = id2; rec.idAt = today(); }
    }
    const isNew = !ex, npw = String(n.pass || '').trim();
    put(rec);
    if (isNew && EMP.includes(role) && rec.phone && npw) queueSms(rec, npw);   // yangi xodimga login/parol SMS
    return;
  }
  if (c === 'mday') {   // metodik kun: faqat qo'lda tanlangan sanaga qo'shiladi, o'sha kuni o'qituvchining darslari bo'lmaydi
    if (!(st || tch)) return; const wd = Number.isInteger(n.wd) && n.wd >= 0 && n.wd <= 6 ? n.wd : null, date = wd === null && isDate(n.date) ? n.date : ''; if (wd === null && !date) return 'Sanani yoki hafta kunini tanlang';
    if (!ex && date && date < today()) return 'O\u2018tgan sanaga metodik kun qo\u2018yib bo\u2018lmaydi'; if (date && isHol(date)) return date + ' ta\u2019til kuni';
    const tid = ex ? ex.t : (st && n.t && db.users.some(x => x.id === S(n.t, 20) && !x.moved && (x.role === 'teacher' || x.teach || (x.xr || []).includes('teacher'))) ? S(n.t, 20) : u.id);
    if (!ex && db.mday.some(x => x.t === tid && (wd === null ? x.date === date : x.wd === wd))) return 'Bu kunga metodik kun allaqachon qo\u2018yilgan';
    if (ex && !st && ex.t !== u.id) return; return put({ id: n.id, t: tid, date: ex ? ex.date : date, wd: ex ? ex.wd : wd, note: S(n.note, 120) });
  }
  if (c === 'rooms') { if (!st) return; return put({ id: n.id, floor: S(n.floor, 20), no: S(n.no, 10), title: S(n.title, 40) }); }
  if (['classes', 'subjects', 'news', 'hol'].includes(c)) {
    if (!st) return;
    if (c === 'hol' && eduOn() && !u.edu) return 'Ta\u2019tilni faqat ta\u2019lim boshqaruvchisi belgilaydi';
    if (c === 'classes') return put({ id: n.id, name: S(n.name, 60), dir: ex ? ex.dir : undefined, course: ex ? ex.course : undefined, age: ex ? ex.age : undefined, psy: n.psy !== undefined ? S(n.psy, 80) : (ex ? ex.psy : undefined), head: S(n.head, 20), pres: ex ? ex.pres || '' : '', elec: ex ? ex.elec : undefined, fixed: ex ? ex.fixed : undefined, days: [5, 6, 7].includes(+n.days) ? +n.days : (ex ? ex.days : undefined) });
    if (c === 'subjects') return put({ id: n.id, name: S(n.name, 60) });
    if (c === 'news') return put({ id: n.id, title: S(n.title, 200), body: S(n.body, 5000), date: S(n.date, 10), by: ex ? ex.by : u.id });
    return put({ id: n.id, name: S(n.name, 100), from: S(n.from, 10), to: S(n.to, 10) });
  }
  if (c === 'mm') {   // Mening maktabim: e'lonlar, qo'shimcha oynalar va ularning ichidagi bloklar (faqat boshqaruv)
    if (!st) return;
    const k = ['post', 'sec', 'item'].includes(n.k) ? n.k : 'post', sec = S(n.sec, 20);
    if (k === 'item' && !db.mm.some(x => x.k === 'sec' && x.id === sec)) return 'Oyna topilmadi';
    let par = '', vis = ['all', 'emp', 'kid'].includes(n.vis) ? n.vis : 'all';
    if (k === 'sec') {   // ko'p darajali oynalar: par = '' / 'mm' (Mening maktabim ichida) / 'top' (yuqori menyu) / boshqa oyna id si
      par = ex ? (ex.par || '') : S(n.par, 20);
      if (!['', 'mm', 'top'].includes(par)) {
        let d = 0, cur = par;
        while (cur && !['', 'mm', 'top'].includes(cur) && d < 12) { const pp = db.mm.find(x => x.k === 'sec' && x.id === cur && x.id !== n.id); if (!pp) return 'Ota oyna topilmadi'; cur = pp.par || ''; d++; }
        if (d >= 5) return 'Oynalar ichma-ich 5 darajadan oshmasin';
      }
    }
    const keepM = ex && n.imgs === undefined && n.files === undefined;
    const imgs = keepM ? (ex.imgs || []) : (Array.isArray(n.imgs) ? n.imgs : []).slice(0, 8).filter(x => typeof x === 'string' && x.length < 450000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(x));
    const files = keepM ? (ex.files || []) : (Array.isArray(n.files) ? n.files : []).slice(0, 5).map(f => ({ n: S(f && f.n, 100), d: f && typeof f.d === 'string' && f.d.length < 900000 && /^data:(application\/pdf|application\/msword|application\/vnd\.[\w.+-]+|text\/plain);base64,[A-Za-z0-9+\/=]+$/.test(f.d) ? f.d : '' })).filter(f => f.n && f.d);
    const title = S(n.title, 200).trim();
    if (!title) return 'Sarlavhani kiriting';
    return put({ id: n.id, k, sec: k === 'item' ? sec : '', par, vis: k === 'sec' ? vis : undefined, links: k === 'sec' ? [...new Set((Array.isArray(n.links) ? n.links : []).map(x => S(x, 40)).filter(Boolean))].slice(0, 40) : undefined, title, ic: S(n.ic, 4), body: S(n.body, 6000), date: isDate(n.date) ? n.date : (ex ? ex.date : today()), imgs, files, by: ex ? ex.by : u.id });
  }
  if (c === 'docs') {   // hujjatlar: ma'lumotnoma, sertifikat, diplom va h.k. (faqat boshqaruv)
    if (!st) return;
    const kind = ['info', 'cert', 'diploma', 'honor', 'thanks', 'idcard'].includes(n.kind) ? n.kind : 'info', rid = S(n.rid, 20);
    if (kind === 'cert' || kind === 'diploma') return 'Direktor (boshqaruv) sertifikat yoki diplom bera olmaydi: sertifikat imtihon orqali, diplom bitiruv testi orqali beriladi';
    if (!db.users.some(x => x.id === rid)) return 'Oluvchini tanlang';
    return put({ id: n.id, kind, rid, name: S(n.name, 80), cls: S(n.cls, 40), birth: isDate(n.birth) ? n.birth : '', title: S(n.title, 150), reason: S(n.reason, 400), degree: [1, 2, 3].includes(+n.degree) ? +n.degree : 0, date: isDate(n.date) ? n.date : today(), no: S(n.no, 20), signer: S(n.signer, 80), by: ex ? ex.by : u.id });
  }
  if (c === 'att') {   // o'quvchilar davomati: o'qituvchi (o'z darsi), sardor (bugun, kun bo'yicha), boshqaruv
    const stu = db.users.find(x => x.id === n.sid && x.role === 'student'), s0 = n.s | 0, stt = ['p', 'l', 'a'].includes(n.st) ? n.st : '';
    if (!stu || !stt || s0 < 0 || s0 > db.cfg.bells.length) return;
    const date = isDate(n.date) ? n.date : today();
    if (date > today()) return 'Kelajak sanasiga davomat belgilab bo\u2018lmaydi';
    if (isHol(date)) return date + ' ta\u2019til kuni: davomat belgilanmaydi';
    const cl = db.classes.find(k => k.id === stu.cid); let okk = false;
    if (st) okk = true;
    else if (tch) {
      okk = s0 >= 1 && schedOn(date).some(x => { const g = stu.grp && stu.grp[x.sub] === 2 ? 2 : 1, b = bellOf(x.s); return x.cid === stu.cid && x.d === wdOf(date) && x.s === s0 && (x.t2 ? (g === 2 ? x.t2 === u.id : x.t === u.id) : x.t === u.id) && (date < today() || (b.length > 1 && nowMin() >= mins(b[0]))); });
    } else if (r === 'student') okk = s0 === 0 && u.cid === stu.cid && !!cl && cl.pres === u.id && date === today();
    if (!okk) return 'Davomatni belgilashga ruxsat yo\u2018q: o\u2018qituvchi faqat boshlangan o\u2018z darsi va guruhini, sardor esa bugungi kunni belgilaydi';
    const ek = arr.find(x => x.sid === stu.id && x.date === date && x.s === s0);
    if (ek) { ek.st = stt; ek.by = u.id; return; }
    return put({ id: n.id, cid: stu.cid, sid: stu.id, date, s: s0, st: stt, by: u.id });
  }
  if (c === 'sattn') {   // xodimlar davomati: qarovul (bugun) yoki boshqaruv
    if (!st && r !== 'guard') return;
    const tu = db.users.find(x => x.id === n.uid && EMP.includes(x.role)), stt = ['p', 'l', 'a'].includes(n.st) ? n.st : '';
    if (!tu || !stt) return;
    const date = isDate(n.date) ? n.date : today();
    if (date > today()) return 'Kelajak sanasiga belgilab bo\u2018lmaydi';
    if (r === 'guard' && date !== today()) return 'Qarovul faqat bugungi kunni belgilaydi';
    const ek = arr.find(x => x.uid === tu.id && x.date === date);
    if (ek) { ek.st = stt; ek.by = u.id; return; }
    return put({ id: n.id, uid: tu.id, date, st: stt, time: date === today() ? hm() : '', by: u.id });
  }
  if (c === 'clean') {   // farrosh: sinf yuvildi / supirildi va boshqa joylar
    if (!st && r !== 'cleaner') return;
    const kind = n.kind === 'wash' ? 'wash' : 'sweep', place = S(n.place, 40).trim(), date = isDate(n.date) ? n.date : today();
    if (!place) return;
    if (date > today() || (r === 'cleaner' && date !== today())) return 'Farrosh faqat bugungi kunni belgilaydi';
    if (arr.some(x => x.date === date && x.place === place && x.kind === kind)) return;
    return put({ id: n.id, date, place, kind, by: u.id, time: date === today() ? hm() : '' });
  }
  if (c === 'books') {   // kutubxonachi: qaysi sinfga, qaysi fandan, qancha kitob kelgani
    const hd = !!ex && db.classes.some(k => k.id === ex.cid && k.head === u.id);
    if (ex && (hd || st)) {   // sinf rahbari (yoki boshqaruv): kitob olindi / olinmadi belgisi
      const rec = Object.assign({}, ex);
      if (n.got) { rec.got = isDate(n.got) && n.got <= today() ? n.got : today(); rec.gotBy = u.id; } else { delete rec.got; delete rec.gotBy; }
      return put(rec);
    }
    if (!st && r !== 'librarian') return;
    const cid = S(n.cid, 20), sub = S(n.sub, 20), cnt = Math.round(+n.n), date = isDate(n.date) ? n.date : today();
    if (!db.classes.some(k => k.id === cid)) return 'Sinfni tanlang';
    if (!db.subjects.some(k => k.id === sub)) return 'Fanni tanlang';
    if (!(cnt >= 1 && cnt <= 100000)) return 'Kitoblar soni 1 dan katta butun son bo\u2018lsin';
    if (ex && !st && ex.by !== u.id) return;
    return put({ id: n.id, cid, sub, n: cnt, date, note: S(n.note, 120), by: ex ? ex.by : u.id, got: ex ? ex.got : undefined, gotBy: ex ? ex.gotBy : undefined });
  }
  if (c === 'grades') {
    if (!st && !tch) return;
    const sc = +n.sc, max = +n.max;
    const stu = db.users.find(x => x.id === n.sid && x.role === 'student');
    if (!stu || !(sc >= 0 && sc <= max)) return;
    const gt = ['K', 'BSB', 'CHSB'].includes(n.type) ? n.type : 'K';
    if (gt === 'K') { if (max !== 10) return 'Kundalik baho 10 ballik: maksimal ball 10 bo\u2018lishi kerak'; }
    else if (!ex) {
      const e = db.exams.find(k => k.id === n.eid && k.type === gt && k.cid === stu.cid && k.sub === S(n.sub, 20));
      if (!e) return gt + ' bahosi uchun avval ' + gt + ' belgilang va uni tanlang';
      if (max !== e.max) return gt + ' maksimal bali ' + e.max + ' bo\u2018lishi kerak';
      if (db.grades.some(k => k.sid === n.sid && k.eid === e.id && k.id !== n.id)) return 'Bu o\u2018quvchiga ' + gt + '-' + (e.no || '') + ' uchun ball qo\u2018yilgan';
    }
    const gd = isDate(n.date) ? n.date : '';
    if (!ex) {   // yangi baho: faqat o'tib ketgan dars uchun, ta'til emas, guruh o'qituvchisi faqat o'z guruhiga
      const sb = S(n.sub, 20), gdt = gd || today(), gwd = wdOf(gdt), g = stu.grp && stu.grp[sb] === 2 ? 2 : 1;
      if (tch && !teachPair(u, stu.cid, sb)) return 'Siz bu sinfda bu fandan dars bermaysiz';
      if (gt === 'K') {   // faqat kundalik baho o'tib ketgan dars kuniga qo'yiladi; BSB/CHSB uchun istalgan kun mumkin
      if (gdt > today()) return 'Kelajak sanasiga baho qo\u2018yib bo\u2018lmaydi';
      if (isHol(gdt)) return gdt + ' ta\u2019til kuniga to\u2018g\u2018ri keladi: ta\u2019tilda baho (kundalik, BSB, CHSB) qo\u2018yilmaydi';
      const ents = schedOn(gdt).filter(x => x.cid === stu.cid && x.sub === sb && x.d === gwd);
      const mine = tch ? ents.filter(x => x.t2 ? (g === 2 ? x.t2 === u.id : x.t === u.id) : (x.t === u.id)) : ents;
      if (!mine.length) return tch && ents.some(x => x.t === u.id || x.t2 === u.id) ? 'Bu o\u2018quvchi ' + (g === 2 ? '2' : '1') + '-guruhda: siz faqat o\u2018z guruhingizga baho qo\u2018ya olasiz' : gdt + ' kuni jadvalda bu sinfda bu fandan dars yo\u2018q';
      if (!mine.some(x => { const b = bellOf(x.s); return gdt < today() || (b.length > 1 && nowMin() >= mins(b[1])); })) return 'Baho faqat o\u2018tib ketgan darsga qo\u2018yiladi. Bu dars hali tugamagan';
      }
    }
    if (ex && tch && !teachPair(u, stu.cid, ex.sub)) return;
    return put({ id: n.id, sid: n.sid, sub: ex ? ex.sub : S(n.sub, 20), type: gt, eid: ex ? ex.eid : (gt === 'K' ? undefined : S(n.eid, 40)), sc, max, date: gd && (st || gt !== 'K' || gd <= today()) ? gd : (ex && ex.date ? ex.date : today()), t: ex ? ex.t : u.id });
  }
  if (c === 'exams') {
    if (!st && !tch) return;
    if (!st && (!teachSub(u, S(n.sub, 20)) || (ex && !teachSub(u, ex.sub)))) return 'Siz faqat o\u2018z faningiz bo\u2018yicha BSB/CHSB belgilay olasiz';
    if (ex && !st && ex.by && ex.by !== u.id && !teachPair(u, ex.cid, ex.sub)) return 'Bu BSB/CHSB ni boshqa o\u2018qituvchi belgilaydi';
    if (!st && !teachPair(u, S(n.cid, 20), S(n.sub, 20))) return 'Siz bu sinfga bu fandan dars bermaysiz: faqat o\u2018z sinf va faningiz uchun BSB/CHSB belgilay olasiz';
    if (eduOn() && !u.edu && (!ex || (isDate(n.date) && n.date !== ex.date))) return 'BSB/CHSB kunini ta\u2019lim boshqaruvchisi belgilaydi (u yuborgan BSB/CHSB ni siz o\u2018quvchilarga ochasiz)';
    if (isDate(n.date) && isHol(n.date)) return n.date + ' ta\u2019til kuniga to\u2018g\u2018ri keladi: ta\u2019tilda BSB/CHSB belgilanmaydi';
    const type = n.type === 'CHSB' ? 'CHSB' : 'BSB';
    let open = !!n.open;
    const wasOpen = !!ex && exOpen(ex);
    if (type === 'CHSB' && !st && !(ex && ex.sup)) open = wasOpen;   // katta admin yuborgan CHSB ni sinf o'qituvchisi ochadi   // CHSB ni faqat direktor/zavuch ochadi
    if (wasOpen) open = true;                      // berilgan BSB/CHSB kun oxirigacha (00:00 gacha) yopilmaydi
    const od = open ? (wasOpen ? ex.od : today()) : '';
    const cidv = S(n.cid, 20), subv = S(n.sub, 20), dq = isDate(n.date) ? n.date : today(), qq = [1, 2, 3, 4].includes(+n.q) ? +n.q : qOf(dq), cap = type === 'CHSB' ? CHSB_CAP : BSB_CAP, mx = Math.round(+n.max), by0 = ex ? ex.by : u.id;
    if (!(mx >= 1 && mx <= cap)) return type + ' maksimal bali 1 dan ' + cap + ' gacha bo\u2018lishi kerak';
    const grp = db.exams.filter(k => k !== ex && k.type === type && k.cid === cidv && k.sub === subv && (k.q || qOf(k.date)) === qq && k.by === by0), used = grp.reduce((t, k) => t + (k.max || 0), 0);
    if (used + mx > cap) return used >= cap ? 'Bu fandan shu chorakda ' + type + ' uchun ' + cap + ' ball to\u2018liq ishlatilgan (' + grp.map(k => type + '-' + (k.no || '?') + ': ' + k.max).join(', ') + '). Boshqa ' + type + ' yuborib bo\u2018lmaydi' : type + ' uchun shu chorakda yana ' + (cap - used) + ' ball qoldi (jami ' + cap + ')';
    const no = ex && ex.no ? ex.no : grp.reduce((m, k) => Math.max(m, k.no || 0), 0) + 1;
    return put({ id: n.id, no, cid: S(n.cid, 20), sub: S(n.sub, 20), type, date: S(n.date, 10), q: [1, 2, 3, 4].includes(+n.q) ? +n.q : qOf(isDate(n.date) ? n.date : today()), time: S(n.time, 5), max: mx, qs: (Array.isArray(n.qs) ? n.qs : []).slice(0, 20).map(x => S(x, 500)), key: (Array.isArray(n.key) ? n.key : []).slice(0, 20).map(x => S(x, 100)), open, od, by: ex ? ex.by : u.id, sup: ex ? ex.sup : undefined, src: ex ? ex.src : undefined, srcName: ex ? ex.srcName : undefined, auto: (ex ? ex.auto : (n.auto ? 1 : 0)) || undefined, tops: Array.isArray(n.tops) ? n.tops.slice(0, 60).map(x => S(x, 200)) : (ex ? ex.tops : undefined) });
  }
  if (c === 'tfiles') {   // "Mavzular fayllari": chorak bo'yicha yuklangan mavzular ro'yxati (Mavzular bo'limiga alohida qo'shiladi)
    const cid = S(n.cid, 20), sub = S(n.sub, 20);
    if (!db.classes.some(k => k.id === cid) || !db.subjects.some(k => k.id === sub)) return 'Sinf va fanni tanlang';
    if (!st && !(tch && teachPair(u, cid, sub) && (!ex || teachPair(u, ex.cid, ex.sub)))) return;
    const rows = (Array.isArray(n.rows) ? n.rows : []).slice(0, 1500).map(r => ({ text: S(r && r.text, 300).trim(), hw: S(r && r.hw, 300).trim(), date: isDate(r && r.date) ? r.date : '', tid: S(r && r.tid, 40) })).filter(r => r.text);
    if (!rows.length) return 'Faylda mavzu yo\u2018q';
    const q = [1, 2, 3, 4].includes(+n.q) ? +n.q : qOf(today());
    return put({ id: n.id, cid, sub, q, name: S(n.name, 120), rows, at: ex ? ex.at : (isDate(n.at) ? n.at : today()), t: ex ? (ex.t || u.id) : (st && db.users.some(x => x.id === n.t && EMP.includes(x.role)) ? n.t : u.id) });
  }
  if (c === 'topics') {
    if (!st && !(tch && teachPair(u, n.cid, n.sub) && (!ex || teachPair(u, ex.cid, ex.sub)))) return;
    const text = S(n.text, 300).trim();
    if (!text) return 'Mavzu bo\u2018sh bo\u2018lmasin';
    return put({ id: n.id, cid: S(n.cid, 20), sub: S(n.sub, 20), date: S(n.date, 10), text, ed: ex && isGen(ex) ? (ex.ed || text !== ex.text ? true : undefined) : undefined, hw: S(n.hw, 300), t: ex ? (ex.t || (tch ? u.id : '')) : (st && db.users.some(x => x.id === n.t && EMP.includes(x.role)) ? n.t : u.id) });
  }
  if (c === 'duty') {
    const head = id => db.classes.some(k => k.id === id && k.head === u.id);
    if (!st && !(tch && head(n.cid) && (!ex || head(ex.cid)))) return;
    return put({ id: n.id, cid: S(n.cid, 20), sid: S(n.sid, 20), date: S(n.date, 10), task: S(n.task, 200), done: n.done === true ? true : n.done === false ? false : null });
  }
  if (c === 'pay') {
    if (r !== 'director') return;
    const pu = S(n.uid, 20), month = S(n.month, 7), amount = Math.round(+n.amount);
    if (!db.users.some(x => x.id === pu && EMP.includes(x.role))) return 'Xodimni tanlang';
    if (!/^\d{4}-\d{2}$/.test(month) || !(amount >= 0 && amount <= 1e10)) return 'Oy yoki summa noto\u2018g\u2018ri';
    const paid = !!n.paid, hrs = weekHours(pu, payRef(month)), keep = !!ex && !!ex.paid && paid;
    let amt = amount, hours = 0, rate = 0;
    if (hrs > 0 || (keep && ex.hours)) {   // darsi bor xodim: maosh = haftalik soat x katta admin belgilagan soat narxi (qo'lda o'zgartirib bo'lmaydi)
      if (keep) { amt = ex.amount; hours = ex.hours || 0; rate = ex.rate || 0; } else { hours = hrs; rate = RATE(); amt = hrs * rate; }
    }
    return put({ id: n.id, uid: pu, month, amount: amt, hours, rate, paid, date: paid ? (keep ? ex.date : S(n.date, 10) || today()) : '', note: S(n.note, 100) });
  }
  if (c === 'tasks') {
    if (st) {
      const to = S(n.to, 20), text = S(n.text, 300).trim();
      if (!db.users.some(x => x.id === to && EMP.includes(x.role))) return 'Xodimni tanlang';
      if (!text) return 'Vazifa matnini kiriting';
      return put({ id: n.id, to, by: ex ? ex.by : u.id, text, due: S(n.due, 10), done: !!n.done && !n.cancel, cancel: !!n.cancel, at: ex ? ex.at : today() });
    }
    if (ex && ex.to === u.id && !ex.cancel) ex.done = !!n.done;
    return;
  }
  if (c === 'subs') {
    const x = db.exams.find(e => e.id === n.eid);
    if (!x) return;
    if (r === 'student') {
      if (ex || n.sid !== u.id || !exOpen(x) || x.cid !== u.cid || db.subs.some(b => b.eid === x.id && b.sid === u.id)) return;
      const ans = (Array.isArray(n.ans) ? n.ans : []).slice(0, 20).map(a => S(a, 3000));
      const rec = { id: n.id, eid: x.id, sid: u.id, ans, sc: autoScore(x, ans), at: S(n.at, 10) };
      put(rec); syncGrade(rec, x); return;
    }
    if ((st || (tch && teachPair(u, x.cid, x.sub))) && ex) {
      const sc = n.sc === null ? null : +n.sc;
      if (sc === null || (sc >= 0 && sc <= x.max)) { ex.sc = sc; syncGrade(ex, x); }
    }
  }
}

function apply(u, d) {
  const r = u.role, st = isStaff(u), tch = isTch(u), errs = [];
  const allow = st ? COLS.filter(c => c !== 'plan') : [...new Set([...(tch ? ['grades', 'exams', 'duty', 'subs', 'topics', 'tfiles', 'tasks', 'att', 'books', 'mday'] : []), ...(r === 'student' ? ['subs', 'att'] : []), ...(isAdm(u) ? ['users'] : []), ...(r === 'cleaner' ? ['clean', 'tasks'] : []), ...(r === 'librarian' ? ['books', 'tasks'] : []), ...(r === 'guard' ? ['sattn', 'tasks'] : [])])];
  for (const c of COLS) {
    const e = d.cols && d.cols[c];
    if (!e || !allow.includes(c)) continue;
    const key = x => c === 'schedule' ? x.cid + '|' + x.d + '|' + x.s + '|' + (x.from || '') : x.id;
    for (const k of (e.del || []).slice(0, 5000)) { const i = db[c].findIndex(x => key(x) === k); if (i >= 0 && canDel(u, c, db[c][i])) db[c].splice(i, 1); }
    for (const n of (e.up || []).slice(0, 5000)) { const er = upsert(u, c, n); if (typeof er === 'string') errs.push(er); }
  }
  if (isAdm(u)) {   // o'chirilgan o'quvchining baho, javob, navbatchilik va davomat yozuvlari ham tozalanadi; ota-onadan farzand olib tashlanadi
    const ids = new Set(db.users.map(x => x.id));
    ['grades', 'subs', 'duty', 'att'].forEach(c => { if (db[c]) db[c] = db[c].filter(x => !x.sid || ids.has(x.sid)); });
    db.users.forEach(p => { if (p.role === 'parent') { const all = (p.children || [p.child]).filter(Boolean), ch = all.filter(k => ids.has(k)); if (ch.length !== all.length) { p.children = ch; p.child = ch[0] || ''; } } });
    db.users = db.users.filter(p => !(p.role === 'parent' && !(p.children || []).length && p.child === ''));
    db.classes.forEach(c => { if (c.pres && !ids.has(c.pres)) c.pres = ''; });
  }
  if (st && d.cfg) {
    if (MAXES.includes(+d.cfg.dmax)) db.cfg.dmax = +d.cfg.dmax;
    if (typeof d.cfg.school === 'string') db.cfg.school = d.cfg.school.slice(0, 80);
    if (st && d.cfg.prof && typeof d.cfg.prof === 'object') {   // maktab profili
      const p0 = d.cfg.prof, o = {};
      ['name', 'type', 'kind', 'own', 'place', 'region', 'mgmt', 'founded', 'phone', 'email', 'site', 'address'].forEach(k => { o[k] = S(p0[k], 160); });
      o.lead = (Array.isArray(p0.lead) ? p0.lead : []).slice(0, 12).map(x => ({ name: S(x && x.name, 100), role: S(x && x.role, 80) })).filter(x => x.name);
      db.cfg.prof = o;
    }
    const nb = d.cfg.bell && { start: String(d.cfg.bell.start), len: +d.cfg.bell.len, brk: +d.cfg.bell.brk, n: +d.cfg.bell.n };
    if (validBell(nb)) { db.cfg.bell = nb; db.cfg.bells = mkBells(nb); }
    if (u.role === 'director' && d.cfg.tabs && typeof d.cfg.tabs === 'object') {   // oynalarni yashirish va joyini almashtirish (xodim va o'quvchilar uchun)
      const okR = ['teacher', 'zavuch', 'zamdir', 'librarian', 'cleaner', 'guard', 'student', 'parent'], outT = {}, cl = a => (Array.isArray(a) ? a : []).slice(0, 60).map(x => S(x, 40)).filter(Boolean);
      for (const r2 of okR) { const c2 = d.cfg.tabs[r2]; if (c2 && typeof c2 === 'object') outT[r2] = { order: cl(c2.order), hide: cl(c2.hide).filter(x => x !== 'Profil') }; }
      db.cfg.tabs = outT;
    }
  }
  for (let ch = 1; ch;) { const ids = new Set(db.mm.filter(x => x.k === 'sec').map(x => x.id)), n0 = db.mm.length; db.mm = db.mm.filter(x => x.k !== 'sec' || ['', 'mm', 'top'].includes(x.par || '') || ids.has(x.par)); ch = db.mm.length !== n0; }
  db.mm = db.mm.filter(x => x.k !== 'item' || db.mm.some(y => y.k === 'sec' && y.id === x.sec));
  ensureFuture(); mergeFirstGrade(); autoTopics(); linkOnlineGrades(); cleanTeach();
  if (d.cols && d.cols.schedule) trackSched();
  { const ui = new Set(db.users.map(x => x.id)), si = new Set(db.subjects.map(x => x.id)); db.qgr = db.qgr.filter(x => ui.has(x.sid) && si.has(x.sub)); }
  return errs;
}

/* Taqvim rejadagi oylik mavzularni dars sanalariga bo'lib, "Mavzular" bo'limiga yaratish */
const norm = t => String(t || '').toLowerCase().replace(/[\u2018\u2019'`\u02bb\u02bc]/g, '').trim();
const lessonsFor = name => PD.LESSONS && (PD.LESSONS[name] || PD.LESSONS[(parseInt(name) || 0) + '-B']);   // sinf darajasi bo'yicha (1-A, 1-B ... 3-A, 3-B)
const isGen = x => typeof x.id === 'string' && x.cid != null && x.id.startsWith('pl' + x.cid) && /^\d{5,}$/.test(x.id.slice(2 + String(x.cid).length));   // avtomatik yaratilgan mavzu (id: 'pl' + sinf id + 5 raqam)
function genTopics() {
  let cnt = 0;
  const ON = {}, on = ds => ON[ds] || (ON[ds] = schedOn(ds));
  const MY = [[2026, 9], [2026, 10], [2026, 11], [2027, 0], [2027, 1], [2027, 2], [2027, 3], [2027, 4]];
  for (const c of db.classes) {
    const name = c.name; if (!lessonsFor(name) && !PD.CLASSES.includes(name) && !db.plan.some(p => p.cid === c.id)) continue;
    const oc = {}, old = new Map();
    db.topics.filter(x => x.cid === c.id && isGen(x)).forEach(x => { const b = x.sub + '|' + x.date, k = oc[b] = (oc[b] || 0) + 1, key = b + '|' + k, pv = old.get(key); if (!pv || (!(pv.ed || pv.hw) && (x.ed || x.hw))) old.set(key, x); });
    db.topics = db.topics.filter(x => !(x.cid === c.id && isGen(x)));
    let n = 0;
    const LS = lessonsFor(name) || {}, q2 = PD.QUARTERS[PD.LESSONS ? PD.LESSONS.q : 1], lsb = {};
    for (const k in LS) db.subjects.filter(x => norm(x.name) === norm(PD.SUBJECTS[k])).forEach(s0 => { lsb[s0.id] = LS[k]; });
    const subs = [...new Set(db.plan.filter(p => p.cid === c.id && p.m >= 0).map(p => p.sub).concat(Object.keys(lsb)))];
    for (const sb of subs) {
      const lesOn = (ds, wd) => on(ds).filter(x => x.cid === c.id && x.sub === sb && x.d === wd).sort((a, b) => a.s - b.s);
      for (let m = 0; m < 8; m++) {
        const p = db.plan.find(x => x.cid === c.id && x.sub === sb && x.m === m); if (!p) continue;
        const segs = p.text.split(/\.\s+(?=\p{Lu})/u).map(t => t.trim().replace(/([^.!?])$/, '$1.'));
        const [Y, M] = MY[m], slots = [], dim = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate();
        for (let d = 1; d <= dim; d++) {
          const dt = new Date(Date.UTC(Y, M, d)), ds = dt.toISOString().slice(0, 10), wd = (dt.getUTCDay() + 6) % 7;
          if (ds > '2027-05-25' || db.hol.some(h => h.from <= ds && ds <= h.to) || (lsb[sb] && ds >= q2.from && ds <= q2.to)) continue;
          lesOn(ds, wd).forEach(e => slots.push({ ds, e }));
        }
        const N = slots.length, K = segs.length;
        const idx = slots.map((_, i) => Math.min(K - 1, Math.floor(i * K / N))), tot = segs.map(() => 0), done = segs.map(() => 0), o2 = {};
        idx.forEach(i => tot[i]++);
        slots.forEach((sl, i) => {
          const si = idx[i]; done[si]++;
          const b = sb + '|' + sl.ds, k = o2[b] = (o2[b] || 0) + 1, o = old.get(b + '|' + k);
          db.topics.push({ id: 'pl' + c.id + String(++n).padStart(5, '0'), cid: c.id, sub: sb, date: sl.ds, text: o && o.ed ? o.text : S(segs[si] + (tot[si] > 1 ? ' (' + done[si] + '-dars)' : ''), 300), ed: o && o.ed ? true : undefined, hw: o ? o.hw || '' : '', t: sl.e.t || (o && o.t) || '' });
          cnt++;
        });
      }
      const L = lsb[sb];
      if (L) {   // 2-chorak: Excel dagi tartibli mavzu va uy vazifasi
        const slots = [];
        for (let t = Date.parse(q2.from); t <= Date.parse(q2.to); t += 864e5) {
          const dt = new Date(t), ds = dt.toISOString().slice(0, 10), wd = (dt.getUTCDay() + 6) % 7;
          if (db.hol.some(h => h.from <= ds && ds <= h.to)) continue;
          lesOn(ds, wd).forEach(e => slots.push({ ds, e }));
        }
        const N = slots.length, K = L.length, o2 = {}, place = new Map();
        if (N) (K <= N ? L.map((_, j) => Math.floor(j * N / K)) : L.slice(0, N).map((_, j) => j)).forEach((si, j) => place.set(si, j));
        slots.forEach((sl, i) => {
          if (!place.has(i)) return;
          const it = L[place.get(i)], b = sb + '|' + sl.ds, k = o2[b] = (o2[b] || 0) + 1, o = old.get(b + '|' + k);
          db.topics.push({ id: 'pl' + c.id + String(++n).padStart(5, '0'), cid: c.id, sub: sb, date: sl.ds, text: o && o.ed ? o.text : S(it[0], 300), ed: o && o.ed ? true : undefined, hw: (o && o.hw) || S(it[1], 300), t: sl.e.t || (o && o.t) || '' });
          cnt++;
        });
      }
    }
  }
  return cnt;
}

/* PDF dagi taqvim-mavzu rejasi va dars jadvalini yuklash (faqat direktor/zavuch) */
function importPlan() {
  const out = { classes: 0, subjects: 0, schedule: 0, plan: 0 }, sid = {};
  for (const k in PD.SUBJECTS) {
    let s = db.subjects.find(x => x.name === PD.SUBJECTS[k]);
    if (!s) { let id = 'sb' + k; if (db.subjects.some(x => x.id === id)) id += crypto.randomBytes(3).toString('hex'); s = { id, name: PD.SUBJECTS[k] }; db.subjects.push(s); out.subjects++; }
    sid[k] = s.id;
  }
  if (db.cfg.bell.n < 6) { db.cfg.bell.n = 6; db.cfg.bells = mkBells(db.cfg.bell); }
  for (const name of PD.CLASSES) {
    let c = db.classes.find(x => x.name === name);
    if (!c) { c = { id: 'c' + name.replace('-', '').toLowerCase(), name, head: '', pres: '' }; db.classes.push(c); out.classes++; }
    c.fixed = true; if (!c.days) c.days = 5;
    const oldT = new Map(db.schedule.filter(x => x.cid === c.id && x.t).map(x => [x.d + '|' + x.s + '|' + x.sub, x.t]));
    db.schedule = db.schedule.filter(x => x.cid !== c.id);
    PD.SCHEDULE[name].forEach((row, r) => row.forEach((k, d) => {
      if (!k) return;
      db.schedule.push({ cid: c.id, d, s: r + 1, sub: sid[k], t: oldT.get(d + '|' + (r + 1) + '|' + sid[k]) || '' });
      out.schedule++;
    }));
    db.plan = db.plan.filter(x => x.cid !== c.id);
    const add = (k, m, text) => { db.plan.push({ id: c.id + '-' + k + '-' + m, cid: c.id, sub: sid[k], m, text }); out.plan++; };
    for (const k in PD.PLAN[name]) PD.PLAN[name][k].forEach((t, m) => add(k, m, t));
    for (const k in (PD.YEAR[name] || {})) add(k, -1, PD.YEAR[name][k]);
    const LSn = (PD.LESSONS && PD.LESSONS[name]) || {};
    for (const k in LSn) if (!(PD.PLAN[name] && PD.PLAN[name][k])) { const L = LSn[k], cut = Math.ceil(L.length * 3 / 7), fmt = a => a.map(x => x[0]).join('; '); add(k, 1, fmt(L.slice(0, cut))); add(k, 2, fmt(L.slice(cut))); }
  }
  db.cfg.quarters = PD.QUARTERS;
  PD.HOLIDAYS.forEach(h => { if (!(REG.hdel || []).includes(h.id) && !db.hol.some(x => x.id === h.id)) db.hol.push(Object.assign({}, h)); });
  out.topics = genTopics();
  return out;
}

/* Mavzular avtomatik: dars jadvali va taqvim rejasi asosida yaratiladi. Dars jadvaliga, sinf va fanlarga TEGILMAYDI.
   Jadval, reja, sinf, fan yoki ta'tillar o'zgarsa (yoki majburan) qayta yaratiladi; o'qituvchi yozgan uy vazifasi va tahrirlangan matn saqlanadi */
function autoTopics(force) {
  const sigNow = () => crypto.createHash('md5').update(JSON.stringify([db.schedule, db.hol, db.plan.map(p => [p.id, p.text]), db.classes.map(c => [c.id, c.name]), db.subjects.map(x => [x.id, x.name]), db.cfg.quarters])).digest('hex');
  if (!force && db.cfg.tsig === sigNow()) return 0;
  const nrm = t => String(t || '').toLowerCase().replace(/[\u2018\u2019'`\u02bb\u02bc]/g, '').trim(), sid = {};
  for (const k in PD.SUBJECTS) { const x = db.subjects.find(y => nrm(y.name) === nrm(PD.SUBJECTS[k])); if (x) sid[k] = x.id; }
  for (const c of db.classes) {
    const key = PD.PLAN[c.name] ? c.name : (parseInt(c.name) || 0) + '-B', LSn = (PD.LESSONS && PD.LESSONS[key]) || {};
    if (!PD.PLAN[key] && !PD.LESSONS[key]) continue;
    const add = (k, m, text) => { if (sid[k] && !db.plan.some(x => x.cid === c.id && x.sub === sid[k] && x.m === m)) db.plan.push({ id: c.id + '-' + k + '-' + m, cid: c.id, sub: sid[k], m, text }); };
    for (const k in (PD.PLAN[key] || {})) PD.PLAN[key][k].forEach((t, m) => add(k, m, t));
    for (const k in ((PD.YEAR && PD.YEAR[key]) || {})) add(k, -1, PD.YEAR[key][k]);
    for (const k in LSn) if (!(PD.PLAN[key] && PD.PLAN[key][k])) { const L = LSn[k], cut = Math.ceil(L.length * 3 / 7), fmt = a => a.map(x => x[0]).join('; '); add(k, 1, fmt(L.slice(0, cut))); add(k, 2, fmt(L.slice(cut))); }
  }
  const n = genTopics();
  db.cfg.tsig = sigNow();
  return n;
}

/* HTTP */
const SECH = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' };
const zlib = require('zlib');
const send = (res, code, obj) => {
  const body = JSON.stringify(obj), h = Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, SECH), ae = (res.req && res.req.headers['accept-encoding']) || '';
  if (body.length > 1024 && /\bgzip\b/.test(ae)) {
    zlib.gzip(body, { level: 1 }, (e, z) => { if (e) { res.writeHead(code, h); return res.end(body); } h['Content-Encoding'] = 'gzip'; h.Vary = 'Accept-Encoding'; res.writeHead(code, h); res.end(z); });
  } else { res.writeHead(code, h); res.end(body); }
};
const STATIC = {};
function staticFile(name) {
  let f = path.join(__dirname, 'public', name), st; try { st = fs.statSync(f); } catch (e) {
    if (!/^[\w.-]+\.(html|js|css|png|webmanifest)$/.test(name) || /^(server|exam-data|psy-data|plan-data)\.js$/.test(name)) return null;
    f = path.join(__dirname, name); try { st = fs.statSync(f); } catch (e2) { return null; }   // 'public' papkasiz (hammasi bir joyda) joylashtirilgan bo'lsa
  }
  const c = STATIC[name]; if (c && c.m === st.mtimeMs) return c;
  const b = fs.readFileSync(f); return (STATIC[name] = { m: st.mtimeMs, b, z: zlib.gzipSync(b, { level: 9 }), etag: '"' + crypto.createHash('sha1').update(b).digest('hex').slice(0, 16) + '"' });
}
function serveStatic(req, res, name, type, extra) {
  const c = staticFile(name); if (!c) { res.writeHead(404, SECH); return res.end('Topilmadi'); }
  const h = Object.assign({ 'Content-Type': type, ETag: c.etag, 'Cache-Control': 'no-cache', Vary: 'Accept-Encoding' }, SECH, extra || {});
  if (req.headers['if-none-match'] === c.etag) { res.writeHead(304, h); return res.end(); }
  const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '') && c.z.length < c.b.length; if (gz) h['Content-Encoding'] = 'gzip';
  const body = gz ? c.z : c.b; h['Content-Length'] = body.length; res.writeHead(200, h); res.end(body);
}
const LAT = []; let REQN = 0, ERRN = 0; const T0 = Date.now();
const tries = new Map();
/* mijoz IP, davlat (Cloudflare sarlavhasi) va qurilma modeli */
const clientIp = req => String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim();
const clientCc = req => String(req.headers['cf-ipcountry'] || '').toUpperCase().slice(0, 2);
const hint = v => String(v || '').replace(/^"|"$/g, '').trim();
function devOf(req) {
  const ua = String(req.headers['user-agent'] || ''); let os = '', dev = '', br = '', m;
  const hm = hint(req.headers['sec-ch-ua-model']), hp2 = hint(req.headers['sec-ch-ua-platform']), hv = hint(req.headers['sec-ch-ua-platform-version']);
  if ((m = ua.match(/Android\s([\d.]+)/))) {
    os = 'Android ' + (hv || m[1]); dev = hm; const mm = ua.match(/Android[^;)]*;\s*([^;)]+?)(?:\sBuild|\)|;)/); if (!dev && mm && mm[1].trim().length > 1) dev = mm[1].trim();
    if (/^SM-/.test(dev)) dev = 'Samsung ' + dev; else if (/^(Redmi|POCO|Mi\s|M\d{4}|2\d{6,}[A-Z]*)/i.test(dev)) dev = 'Xiaomi ' + dev; else if (/^(CPH|PH[A-Z]\d)/.test(dev)) dev = 'OPPO ' + dev; else if (/^RMX/.test(dev)) dev = 'realme ' + dev; else if (/^(V\d{4}|vivo)/i.test(dev)) dev = 'vivo ' + dev;
    if (!dev) dev = 'Android telefon';
  } else if (/iPhone/.test(ua)) { dev = 'iPhone'; m = ua.match(/OS ([\d_]+)/); os = 'iOS ' + (m ? m[1].replace(/_/g, '.') : ''); }
  else if (/iPad/.test(ua)) { dev = 'iPad'; os = 'iPadOS'; }
  else if (/Windows NT/.test(ua)) { dev = 'Kompyuter'; os = 'Windows' + (hv ? ' ' + hv : ''); }
  else if (/Mac OS X/.test(ua)) { dev = 'Mac'; os = 'macOS'; }
  else if (/Linux|X11/.test(ua)) { dev = 'Kompyuter'; os = hp2 || 'Linux'; }
  if ((m = ua.match(/SamsungBrowser\/(\d+)/))) br = 'Samsung Internet ' + m[1]; else if ((m = ua.match(/EdgA?\/(\d+)/))) br = 'Edge ' + m[1]; else if ((m = ua.match(/OPR\/(\d+)/))) br = 'Opera ' + m[1]; else if ((m = ua.match(/(?:Firefox|FxiOS)\/(\d+)/))) br = 'Firefox ' + m[1]; else if ((m = ua.match(/(?:Chrome|CriOS)\/(\d+)/))) br = 'Chrome ' + m[1]; else if (/Safari/.test(ua)) br = 'Safari';
  return [dev, os, br].filter(Boolean).join(' \u00b7 ') || 'Noma\u2019lum';
}
/* Foydalanuvchi limiti: tekin muddat (1 oy) yoki to'langan muddat. Katta admin cheklanmaydi */
const addDaysS = (ds, n) => new Date(Date.parse(ds + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const daysLeft = ds => Math.round((Date.parse(ds + 'T00:00:00Z') - Date.parse(today() + 'T00:00:00Z')) / 864e5);
const freeLim = () => { const f = REG.pricing && REG.pricing.freeDays; const n = f === undefined || f === null || f === '' || !Number.isFinite(+f) ? 30 : Math.max(0, Math.round(+f)); return addDaysS(today(), n === 0 ? -1 : n); };   // 0 kun = tekin muddat yo'q: hisob darhol to'lov kutadi
function limInit(u) { if (u && !u.lim && u.role !== 'super') { u.lim = freeLim(); u.plan = 'free'; return true; } return false; }
const limExpired = x => x.role !== 'super' && x.role !== 'guest' && !!x.lim && x.plan !== 'unl' && daysLeft(x.lim) < 0;
const grpOk = (x, g) => g === 'staff' ? (x.role !== 'student' && x.role !== 'parent') : g === 'student' ? (x.role === 'student' || x.role === 'parent') : true;   // xodimlar / o'quvchilar(+ota-ona)
/* O'quv yili: har maktab o'zi yozadi (soniya ... yil). Tugagach sinflar bir pog'ona yuqoriga o'tadi: 1-A → 2-A (sinf rahbari o'zgarmaydi) */
const YU = { s: 1e3, m: 6e4, h: 36e5, d: 864e5, mo: 30 * 864e5, y: 365 * 864e5 };
const yearLen = y => (y && +y.len > 0 && YU[y.unit] ? +y.len * YU[y.unit] : 0);
const gradeOf = nm => { const m = /^\s*(\d{1,2})(.*)$/.exec(String(nm || '')); return m ? { n: +m[1], rest: m[2] } : null; };
function promoteSchool(manual) {   // db = shu maktab
  const y = db.cfg.year || (db.cfg.year = {}), last = Math.min(12, Math.max(4, +y.last || 11)), ds = today();
  const items = db.classes.map(c => ({ c, g: gradeOf(c.name) })).filter(x => x.g && x.g.n >= 1 && x.g.n <= last);
  let up = 0, grad = 0;
  items.forEach(({ c, g }) => {
    if (g.n >= last) {   // oxirgi sinf: o'quvchilar bitiradi, sinf yangi 1-sinfga aylanadi (rahbarsiz)
      db.users.forEach(u => { if (u.role === 'student' && u.cid === c.id && !u.moved) { u.grad = ds; u.gradFrom = c.name; u.cid = ''; u.active = false; grad++; } });
      db.schedule.forEach(x => { if (x.cid === c.id && (!x.to || x.to >= ds)) x.to = addDaysS(ds, -1); });
      c.name = '1' + g.rest; c.head = ''; c.pres = '';
    } else { c.name = (g.n + 1) + g.rest; up++; }
  });
  y.n = (y.n || 0) + 1; y.start = Date.now();
  y.log = (y.log || []).concat({ at: Date.now(), up, grad, manual: !!manual }).slice(-12);
  save(); return { up, grad };
}
const ACAD0 = Date.UTC(2026, 8, 2);   // barcha maktab, bog'cha va universitetlarda o'quv yili 2026-yil 2-sentabrda boshlanadi
function acadMigrate() {
  if (REG.acad === '2026-09-02') return; const prev = CUR;
  for (const sc of REG.list) {
    const d = DBS[sc.id]; if (!d || !d.cfg) continue; useSchool(sc.id);
    const y = db.cfg.year || (db.cfg.year = { len: 1, unit: 'y', auto: false, last: 12 }), L = yearLen(y);
    if (!y.auto || ACAD0 + L > Date.now()) y.start = ACAD0;   // avto-o'tkazish yoqilgan va muddati o'tib ketadigan maktabda start o'zgarmaydi (birdan sinf o'tkazib yubormaslik uchun)
    const q = db.cfg.quarters; if (Array.isArray(q) && q[0] && q[0].from !== '2026-09-02' && q[0].to > '2026-09-02') q[0].from = '2026-09-02';
    save();
  }
  useSchool(prev); REG.acad = '2026-09-02'; saveReg();
}
function yearTick() {
  let any = false;
  try {
    const now = Date.now();
    for (const sc of REG.list) {
      const d = DBS[sc.id], y = d && d.cfg && d.cfg.year, L = yearLen(y);
      if (!y || !y.auto || !y.start || !L || now < y.start + L) continue;
      useSchool(sc.id); any = true; sc.type === 'univ' ? promoteUniv(false) : sc.type === 'kg' ? promoteKg(false) : promoteSchool(false);
    }
  } catch (e) { console.error('yearTick:', e.message); }
  if (any) useSchool('main');
}
function limState(u) {
  if (!REG.pricing.on || u.role === 'super' || u.role === 'guest') return { ok: true };
  if (limInit(u)) save();
  const left = daysLeft(u.lim); return { ok: left >= 0, left, until: u.lim, plan: u.plan || 'free' };
}
const limPub = u => { const l = limState(u); return l.until ? { until: l.until, left: l.left, plan: l.plan, ok: l.ok } : null; };
const pubInfo = () => ({ phone: REG.pricing.phone, card: REG.pricing.card, holder: REG.pricing.holder, prices: { m3: REG.pricing.m3, m6: REG.pricing.m6, y1: REG.pricing.y1 }, freeDays: REG.pricing.freeDays, on: REG.pricing.on });
const expiredMsg = u => { const P = REG.pricing; return 'Foydalanish muddati ' + u.lim + ' da tugagan. To\u2018lov uchun: ' + P.phone + (P.card ? ', karta: ' + P.card + (P.holder ? ' (' + P.holder + ')' : '') : '') + '. Narx: 3 oy \u2014 ' + P.m3 + ', 6 oy \u2014 ' + P.m6 + ', 1 yil \u2014 ' + P.y1 + ' so\u2018m.'; };
function trackLogin(u, req, b, reg) {
  const e = { at: new Date(now()).toISOString(), ip: clientIp(req), cc: clientCc(req), dev: devOf(req), scr: S(b.scr, 16), tz: S(b.tz, 40) };
  u.ll = e; u.lh = [e].concat(u.lh || []).slice(0, 8); u.lc = (u.lc || 0) + 1; u.sn = { t: Date.now(), ip: e.ip, cc: e.cc, dev: e.dev }; if (reg) saveReg(); else save();
}
/* KATTA ADMIN: maktablar, direktorlar, to'lovlar */
const addMonths = (ds, n) => { const d = new Date(ds + 'T00:00:00Z'), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); const dim = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, dim)); return d.toISOString().slice(0, 10); };
function schoolInfo(sc) {
  const d = DBS[sc.id], dir = d.users.find(x => x.role === 'director' && x.active) || d.users.find(x => x.role === 'director');
  return { id: sc.id, type: sc.type || '', track: sc.track || '', name: sc.name, active: sc.active !== false, fee: sc.fee || 0, paidUntil: sc.paidUntil || '', overdue: !!(sc.paidUntil && sc.paidUntil < today()), created: sc.created || '',
    hourRate: sc.hourRate > 0 ? sc.hourRate : 1000000, payments: (sc.payments || []).slice(-30), director: dir ? { name: dir.name, login: dir.login } : null, directors: d.users.filter(x => x.role === 'director').map(x => x.name),
    n: { students: d.users.filter(x => x.role === 'student').length, teachers: d.users.filter(x => x.role === 'teacher').length, classes: d.classes.length } };
}
const CYR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 's', ч: 'ch', ш: 'sh', щ: 'sh', ы: 'i', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h' };
function genCreds(name, staff) {   // ismdan avtomatik login (masalan olimo482) va tasodifiy 8 belgili parol
  const w = uzc(String(name || '').toLowerCase()).replace(/[\u02bb\u02bc\u2019\u2018'`]/g, '').split(/\s+/).filter(Boolean).map(x => [...x].map(c => CYR[c] !== undefined ? CYR[c] : c).join('').replace(/[^a-z0-9]/g, '')).filter(Boolean);
  const base = ((w[0] || 'user') + (w[1] ? w[1][0] : '')).slice(0, 14); let lg;
  do { lg = base + (100 + crypto.randomInt(900)); } while (loginTaken(lg));
  const A = 'abcdefghjkmnpqrstuvwxyz23456789'; let pw = ''; for (let i = 0; i < 8; i++) pw += A[crypto.randomInt(A.length)];
  return { login: lg, pass: staff ? genPw10() : pw };
}
function loginTaken(lg) { return (REG.sup && REG.sup.login === lg) || (REG.guests || []).some(g => g.login === lg) || (REG.edus || []).some(g => g.login === lg) || ((REG.cert && REG.cert.issuers) || []).some(g => g.login === lg) || REG.list.some(sc => DBS[sc.id].users.some(x => !x.moved && x.login.toLowerCase() === lg)); }
const eduOn = () => (REG.edus || []).some(e => e.active !== false);
const reqView = r => Object.assign({}, r);

/* ta'lim boshqaruvchisi belgilagan ta'tillar barcha (yoki tanlangan) maktablar bazasiga yoziladi */
function syncEdHol() {
  if (!Array.isArray(REG.edHol)) REG.edHol = []; if (!Array.isArray(REG.hdel)) REG.hdel = [];
  const prev = CUR;
  for (const sc of REG.list) {
    const d = DBS[sc.id]; if (!d) continue; let ch = false;
    const want = REG.edHol.filter(h => h.school === '*' || h.school === sc.id);
    d.hol = d.hol.filter(x => { if (!/^eh/.test(x.id)) return !REG.hdel.includes(x.id) || (ch = true, false); if (want.some(h => 'eh' + h.id === x.id)) return true; ch = true; return false; });
    want.forEach(h => { const x = d.hol.find(k => k.id === 'eh' + h.id); if (!x) { d.hol.push({ id: 'eh' + h.id, name: h.name, from: h.from, to: h.to, by: 'edu' }); ch = true; } else if (x.name !== h.name || x.from !== h.from || x.to !== h.to) { x.name = h.name; x.from = h.from; x.to = h.to; ch = true; } });
    if (ch) { useSchool(sc.id); save(); }
  }
  useSchool(prev);
}

function eduHols() { return PD.HOLIDAYS.filter(h => !(REG.hdel || []).includes(h.id)).map(h => ({ id: h.id, name: h.name, from: h.from, to: h.to, school: '*', base: 1 })).concat((REG.edHol || []).map(h => ({ id: h.id, name: h.name, from: h.from, to: h.to, school: h.school, scope: h.school === '*' ? 'Barcha maktablar' : schName(h.school) }))); }
function eduSubNames() { const names = new Set(); REG.list.forEach(sc => DBS[sc.id] && DBS[sc.id].subjects.forEach(x => { if (x.name !== FUTURE) names.add(x.name); })); return [...names].sort((a, b) => a.localeCompare(b)); }
function eduRoute(req, res, url, b, e) {
  const bad = m => send(res, 400, { error: m }), data = () => ({ edu: true, back: !!e.linked, me: e.id, name: e.name, login: e.login, schools: REG.list.filter(x => x.active !== false).map(x => ({ id: x.id, name: x.name, type: x.type || '' })), clets: REG.cert.lets.slice(-200).reverse(), reqs: REG.reqs.slice(-300).reverse(), hols: eduHols(), subjectNames: eduSubNames(), batches: REG.batches.filter(x => x.src === 'edu').slice(-30).reverse() });
  const pseudo = { id: 'edu:' + e.id, role: 'director', edu: true, name: e.name, active: true };
  if (url === '/api/role/back' && req.method === 'POST') { if (!e.linked || !DBS[e.linked.sid]) return bad('Maktab hisobi yo\u2018q'); return send(res, 200, { token: mk(e.linked.uid, e.linked.sid) }); }
  const school = () => { const sc = REG.list.find(x => x.id === S(b.sid, 20)); if (!sc || sc.active === false || !DBS[sc.id]) return null; useSchool(sc.id); return sc; };
  if (url === '/api/data' && req.method === 'GET') return send(res, 200, data());
  if (req.method !== 'POST') return send(res, 404, { error: 'Topilmadi' });
  if (url.startsWith('/api/edu/cert-')) return eduCertRoute(url, b, res, e);
  if (url === '/api/edu/school') {
    const sc = school(); if (!sc) return bad('Maktab topilmadi');
    return send(res, 200, { sid: sc.id, sname: sc.name, cfg: { school: db.cfg.school }, classes: db.classes.map(c => ({ id: c.id, name: c.name })), subjects: db.subjects.filter(x => x.name !== FUTURE), rooms: db.rooms,
      users: db.users.filter(x => (x.role === 'student' || x.role === 'teacher' || x.role === 'parent') && !x.moved).map(x => withPw(x)), docs: db.docs.slice(-200).reverse() });
  }
  if (url === '/api/edu/user') {   // o'quvchi / o'qituvchi / ota-ona qo'shish yoki hujjatlarini tahrirlash
    const sc = school(); if (!sc) return bad('Maktab topilmadi');
    const n = b.user || {}; if (!['student', 'teacher', 'parent'].includes(n.role) && !db.users.some(x => x.id === n.id)) return bad('Faqat o\u2018quvchi, o\u2018qituvchi yoki ota-ona qo\u2018shiladi');
    if (n.role === 'student' && !db.classes.some(c => c.id === n.cid)) return bad('Sinfni tanlang');
    const er = upsert(pseudo, 'users', n); if (typeof er === 'string') return bad(er);
    const x = db.users.find(k => k.id === n.id); if (!x) return bad('Saqlanmadi');
    limInit(x); ensureFuture(); cleanTeach(); save();
    if (b.req) { const r = REG.reqs.find(k => k.id === S(b.req, 20)); if (r && r.sid === sc.id) { r.st = 'done'; r.resp = 'Qo\u2018shildi: ' + x.name; r.by = e.name; r.done = today(); saveReg(); } }
    return send(res, 200, { ok: 1, user: withPw(x) });
  }
  if (url === '/api/edu/active') {   // faolsizlantirish / faollashtirish
    const sc = school(); if (!sc) return bad('Maktab topilmadi'); const x = db.users.find(k => k.id === S(b.uid, 20)); if (!x) return bad('Foydalanuvchi topilmadi');
    x.active = !!b.active; save(); return send(res, 200, { ok: 1 });
  }
  if (url === '/api/edu/del') {
    const sc = school(); if (!sc) return bad('Maktab topilmadi'); const id = S(b.uid, 20), x = db.users.find(k => k.id === id); if (!x || !['student', 'teacher', 'parent'].includes(x.role)) return bad('Foydalanuvchi topilmadi');
    db.users = db.users.filter(k => k.id !== id);
    ['grades', 'subs', 'duty', 'att', 'qgr'].forEach(c => { if (db[c]) db[c] = db[c].filter(k => k.sid !== id); });
    db.users.forEach(p => { if (p.role === 'parent') { const all = (p.children || [p.child]).filter(Boolean), ch = all.filter(k => k !== id); if (ch.length !== all.length) { p.children = ch; p.child = ch[0] || ''; } } });
    db.users = db.users.filter(p => !(p.role === 'parent' && !(p.children || []).length && p.child === ''));
    db.schedule.forEach(k => { if (k.t === id) k.t = ''; if (k.t2 === id) k.t2 = ''; }); db.classes.forEach(c => { if (c.head === id) c.head = ''; if (c.pres === id) c.pres = ''; });
    save(); return send(res, 200, { ok: 1 });
  }
  if (url === '/api/edu/doc') {   // sertifikat, diplom, ma'lumotnoma, ID karta va h.k. berish (maktab hujjatlari ro'yxatiga yoziladi)
    const sc = school(); if (!sc) return bad('Maktab topilmadi');
    const d = b.doc || {}; d.id = d.id || ('d' + crypto.randomBytes(6).toString('hex'));
    const er = upsert(pseudo, 'docs', d); if (typeof er === 'string') return bad(er);
    const x = db.docs.find(k => k.id === d.id); if (x) x.by = 'edu:' + e.name; save(); return send(res, 200, { ok: 1 });
  }
  if (url === '/api/edu/req') {   // so'rovni bajarildi / rad etildi deb belgilash
    const r = REG.reqs.find(k => k.id === S(b.id, 20)); if (!r) return bad('So\u2018rov topilmadi');
    if (!['done', 'reject'].includes(b.act)) return bad('Noto\u2018g\u2018ri amal');
    r.st = b.act; r.resp = S(b.note, 300) || (b.act === 'done' ? 'Bajarildi' : 'Rad etildi'); r.by = e.name; r.done = today(); saveReg(); return send(res, 200, { ok: 1 });
  }
  if (url === '/api/edu/hol') {   // ta'til qo'shish / o'chirish (barcha maktablar yoki bittasi)
    if (!Array.isArray(REG.edHol)) REG.edHol = []; if (!Array.isArray(REG.hdel)) REG.hdel = [];
    if (b.act === 'del') {
      const id = S(b.id, 20), h = REG.edHol.find(x => x.id === id);
      if (h) REG.edHol = REG.edHol.filter(x => x !== h); else if (PD.HOLIDAYS.some(x => x.id === id) && !REG.hdel.includes(id)) REG.hdel.push(id); else return bad('Ta\u2019til topilmadi');
    } else {
      const name = S(b.name, 100).trim(), from = S(b.from, 10), to = S(b.to, 10), sid = S(b.school, 20) || '*';
      if (name.length < 2) return bad('Ta\u2019til nomini yozing'); if (!isDate(from) || !isDate(to)) return bad('Sanalarni tanlang'); if (to < from) return bad('Tugash sanasi boshlanishdan oldin bo\u2018lmasin');
      if (sid !== '*' && !REG.list.some(x => x.id === sid)) return bad('Maktab topilmadi');
      REG.edHol.push({ id: crypto.randomBytes(4).toString('hex'), name, from, to, school: sid, at: today(), by: e.name });
    }
    saveReg(); syncEdHol(); return send(res, 200, { ok: 1, hols: eduHols() });
  }
  if (url === '/api/edu/exam') {   // BSB/CHSB: kun, fan, sinflar — ta'lim boshqaruvchisi belgilaydi; fan o'qituvchisiga xabar boradi
    const r = doExam(b, 'edu', e.name); return r.err ? bad(r.err) : send(res, 200, Object.assign(r, { batches: REG.batches.filter(x => x.src === 'edu').slice(-30).reverse() }));
  }
  if (url === '/api/edu/exam-del') {
    const bt = REG.batches.find(x => x.id === S(b.id, 20) && x.src === 'edu'); if (!bt) return bad('Topilmadi');
    let del = 0, kept = 0;
    for (const sc2 of REG.list) { useSchool(sc2.id); const before = db.exams.length; db.exams = db.exams.filter(x => { if (x.sup !== bt.id) return true; if (x.open || db.subs.some(k => k.eid === x.id)) { kept++; return true; } return false; }); if (db.exams.length !== before) { del += before - db.exams.length; save(); } }
    useSchool('main'); if (!kept) REG.batches = REG.batches.filter(x => x !== bt); saveReg();
    return send(res, 200, { ok: 1, del, kept, batches: REG.batches.filter(x => x.src === 'edu').slice(-30).reverse() });
  }
  if (url === '/api/edu/pw') { const pw = String(b.pass || '').trim(); if (pw.length < 6) return bad('Parol kamida 6 belgi bo\u2018lsin'); setPw(e, pw); saveReg(); return send(res, 200, { ok: 1 }); }
  send(res, 404, { error: 'Topilmadi' });
}
function guestRoute(req, res, url, b, g) {
  const mine = () => REG.letters.filter(l => l.gid === g.id).slice(-100), bad = m => send(res, 400, { error: m });
  const data = () => { const o = { guest: true, me: g.id, name: g.name, login: g.login, letters: mine(), pub: pubInfo(), mid: !!g.myid }; if (g.abit) { const a = admApp(g, false); o.abit = true; o.adm = admPub(g, a); } if (g.kgapp) o.kgapp = kgGuestView(g) || {}; o.certg = true; o.pid = pidOf(g); return o; };
  if (url === '/api/data' && req.method === 'GET') return send(res, 200, data());
  if (url === '/api/guest/letter' && req.method === 'POST') {
    const key = 'gl|' + g.id, t = tries.get(key) || { n: 0, at: Date.now() + 36e5 };
    if (Date.now() > t.at) { t.n = 0; t.at = Date.now() + 36e5; }
    if (t.n >= 10) return send(res, 429, { error: 'Juda ko\u2018p xat. Bir soatdan so\u2018ng urinib ko\u2018ring' });
    const text = S(b.text, 2000).trim(); if (text.length < 2) return bad('Xat matnini yozing');
    t.n++; tries.set(key, t);
    REG.letters.push({ id: 'l' + crypto.randomBytes(5).toString('hex'), name: g.name, contact: g.contact, school: g.school, text, at: new Date(now()).toISOString(), read: false, gid: g.id, replies: [] });
    saveReg(); return send(res, 200, data());
  }
  if (url === '/api/guest/pw' && req.method === 'POST') {
    const pw = String(b.pass || '').trim(); if (pw.length < 6) return bad('Parol kamida 6 belgi bo\u2018lsin');
    setPw(g, pw); saveReg(); return send(res, 200, { ok: 1 });
  }
  send(res, 404, { error: 'Topilmadi' });
}
function doExam(b, src, who) {   // BSB/CHSB ni maktab sinflariga belgilash (katta admin yoki ta'lim boshqaruvchisi)
    const type = b.type === 'CHSB' ? 'CHSB' : 'BSB', cap = type === 'CHSB' ? CHSB_CAP : BSB_CAP, mx = Math.round(+b.max), date = S(b.date, 10), time = /^\d\d:\d\d$/.test(String(b.time)) ? String(b.time) : '09:00';
    if (!isDate(date) || date < today()) return { err: 'Sanani to\u2018g\u2018ri tanlang (bugun yoki keyingi kun)' };
    if (!(mx >= 1 && mx <= cap)) return { err: type + ' maksimal bali 1 dan ' + cap + ' gacha bo\u2018lishi kerak' };
    const grade = parseInt(b.grade) || 0, subName = norm(b.sub === '*' ? '' : b.sub);
    const targets = b.school && b.school !== '*' ? REG.list.filter(x => x.id === S(b.school, 20)) : REG.list.filter(x => x.active !== false);
    if (!targets.length) return { err: 'Maktab topilmadi' };
    const batch = 'b' + crypto.randomBytes(4).toString('hex'), skip = { dup: 0, cap: 0, hol: 0 }; let made = 0, schools = 0;
    for (const sc2 of targets) {
      useSchool(sc2.id);
      if (isHol(date)) { skip.hol++; continue; }
      const q = qOf(date); let any = false;
      for (const c of db.classes) {
        if (grade && parseInt(c.name) !== grade) continue;
        const subs = new Set(db.schedule.filter(x => x.cid === c.id && liveSch(x)).map(x => x.sub));
        for (const sid of subs) {
          const sb = db.subjects.find(k => k.id === sid); if (!sb || sb.name === FUTURE) continue;
          if (subName && norm(sb.name) !== subName) continue;
          if (db.exams.some(e => e.cid === c.id && e.sub === sid && e.type === type && e.date === date)) { skip.dup++; continue; }
          const grp = db.exams.filter(e => e.type === type && e.cid === c.id && e.sub === sid && (e.q || qOf(e.date)) === q), used = grp.reduce((t, e) => t + (e.max || 0), 0);
          if (used + mx > cap) { skip.cap++; continue; }
          db.exams.push({ id: 'e' + crypto.randomBytes(6).toString('hex'), no: grp.reduce((m, e) => Math.max(m, e.no || 0), 0) + 1, cid: c.id, sub: sid, type, date, q, time, max: mx, qs: [], key: [], open: false, od: '', by: '', sup: batch, src: src, srcName: who });
          made++; any = true;
        }
      }
      if (any) { schools++; save(); }
    }
    useSchool('main');
    if (made) { REG.batches.push({ id: batch, src, by: who, type, max: mx, date, time, made, schools, at: today(), scope: b.school && b.school !== '*' ? (targets[0] || {}).name : 'Barcha maktablar' }); REG.batches = REG.batches.slice(-100); saveReg(); }
    return { ok: 1, made, schools, skip };
}
function superRoute(req, res, url, b) {
  const bad = m => send(res, 400, { error: m }), sch = () => REG.list.find(x => x.id === S(b.id, 20));
  if (url === '/api/data' && req.method === 'GET') {
    const names = new Set(); REG.list.forEach(sc => { const d = DBS[sc.id]; d.schedule.filter(x => !x.to || x.to >= today()).forEach(x => { const f = d.subjects.find(k => k.id === x.sub); if (f && f.name !== FUTURE) names.add(f.name); }); });
    return send(res, 200, { super: true, me: 'super', superName: REG.sup.name || 'Katta admin', schools: REG.list.map(schoolInfo), subjectNames: [...names].sort((a, b) => a.localeCompare(b)), letters: REG.letters.slice(-200).reverse().map(l => { const g = l.gid && REG.guests.find(x => x.id === l.gid); return Object.assign({}, l, { glogin: g ? g.login : '', gpw: g ? decPw(g.pwe) : '' }); }), unread: REG.letters.filter(l => !l.read).length, batches: REG.batches.slice(-15).reverse(), pricing: REG.pricing, paylog: REG.paylog.slice(-30).reverse(), bank: bankSupV(), grants: grantList(), ctypes: REG.cert.types.map(t => ({ id: t.id, name: t.name, bonus: t.bonus || 0, by: (REG.cert.issuers.find(x => x.id === t.by) || {}).name || '' })), cissuers: REG.cert.issuers.filter(x => !x.linked).map(x => ({ kind: x.kind || '', id: x.id, name: x.name, login: x.login, pw: decPw(x.pwe), active: x.active !== false })), edus: REG.edus.filter(x => !x.linked).map(x => ({ id: x.id, name: x.name, login: x.login, pw: decPw(x.pwe), active: x.active !== false, ll: x.ll || null })), reqsNew: REG.reqs.filter(r => r.st === 'new').length, adm: admSuper() });
  }
  if (req.method !== 'POST') return send(res, 404, { error: 'Topilmadi' });
  if (url === '/api/super/school') {
    const name = S(b.name, 80).trim(), dname = S(b.dname, 80).trim(), lg = SL(b.login, 40).trim().toLowerCase(), pw = String(b.pass || '').trim(), fee = Math.max(0, Math.round(+b.fee || 0));
    if (name.length < 2) return bad('Maktab nomini kiriting');
    if (dname.length < 2) return bad('Direktor ismini kiriting');
    if (!/^[a-z0-9_.-]{3,40}$/.test(lg)) return bad('Login: kamida 3 ta lotin harf yoki raqam');
    if (pw.length < 6) return bad('Parol kamida 6 belgi bo\u2018lsin');
    if (loginTaken(lg)) return bad('Bu login band, boshqasini tanlang');
    let id; do { id = 's' + crypto.randomBytes(4).toString('hex'); } while (DBS[id]);
    DBS[id] = initDb(lg, pw, dname, name); useSchool(id); fixCfg(); seedHol(); seedTalim(); ensureFuture(); mergeFirstGrade(); autoTopics(); linkOnlineGrades(); save();
    REG.list.push({ id, name, active: true, fee, paidUntil: '', payments: [], created: today() }); saveReg();
    return send(res, 200, { ok: 1, id });
  }
  if (url === '/api/super/letter') {   // xatlarni o'qilgan deb belgilash / o'chirish
    const act = b.act, l = REG.letters.find(x => x.id === S(b.id, 20));
    if (act === 'readall') REG.letters.forEach(x => { x.read = true; });
    else if (!l) return bad('Xat topilmadi');
    else if (act === 'read') l.read = true;
    else if (act === 'unread') l.read = false;
    else if (act === 'del') REG.letters = REG.letters.filter(x => x !== l);
    else return bad('Noto\u2018g\u2018ri amal');
    saveReg(); return send(res, 200, { ok: 1 });
  }
  if (url === '/api/super/univ') {   // universitet ochish (yo'nalish turi bo'yicha: ped/med/law)
    const name = S(b.name, 80).trim(), dname = S(b.dname, 80).trim(), lg = SL(b.login, 40).trim().toLowerCase(), pw = String(b.pass || '').trim(), track = S(b.track, 5);
    if (!EX.TRACKS[track]) return bad('Yo\u2018nalish turini tanlang'); if (name.length < 2) return bad('Universitet nomini kiriting'); if (dname.length < 2) return bad('Rektor ismini kiriting');
    if (!/^[a-z0-9_.-]{3,40}$/.test(lg)) return bad('Login: kamida 3 ta lotin harf yoki raqam'); if (pw.length < 6) return bad('Parol kamida 6 belgi bo\u2018lsin'); if (loginTaken(lg)) return bad('Bu login band, boshqasini tanlang');
    const id = makeUniv(name, track, dname, lg, pw); return send(res, 200, { ok: 1, id });
  }
  if (url === '/api/super/kg') {
    const name = S(b.name, 80).trim(), dname = S(b.dname, 80).trim(), lg = SL(b.login, 40).trim().toLowerCase(), pw = String(b.pass || '').trim();
    if (name.length < 2) return bad('Bog‘cha nomini kiriting'); if (dname.length < 2) return bad('Mudira ismini kiriting');
    if (!/^[a-z0-9_.-]{3,40}$/.test(lg)) return bad('Login: kamida 3 ta lotin harf yoki raqam'); if (pw.length < 6) return bad('Parol kamida 6 belgi bo‘lsin'); if (loginTaken(lg)) return bad('Bu login band, boshqasini tanlang');
    const prev = CUR, id = makeKg(name, dname, lg, pw); useSchool(prev); return send(res, 200, { ok: 1, id });
  }
  if (url === '/api/adm/set') {   // qabulni ochish/yopish, imtihon vaqti, grant va kontrakt ballari, qaysi universitetga o'tkazish
    const A = REG.adm; let auto = 0;
    if (b.gradPass !== undefined) { const gp = Math.round(+b.gradPass); if (!(gp >= 1 && gp <= 100)) return bad('Bitiruv testi o‘tish bali 1 dan 100 gacha'); REG.adm.gradPass = gp; }
    if (b.thr) for (const k in EX.TRACKS) { const t = b.thr[k]; if (!t) continue; const g = Math.round(+t.grant), c = Math.round(+t.contract);
      if (!(g >= 1 && g <= 100 && c >= 0 && c <= 100)) return bad('Ball 0 dan 100 gacha bo\u2018lsin'); if (c > g) return bad('Kontrakt bali grant balidan baland bo\u2018lmasligi kerak'); A.thr[k] = { grant: g, contract: c }; }
    if (b.fees) for (const k in EX.TRACKS) { const f = b.fees[k]; if (!f) continue; const c = Math.round(+f.contract), g1 = Math.round(+f.stipG), c1 = Math.round(+f.stipC);
      if (![c, g1, c1].every(v => v >= 0 && v <= 1e10)) return bad('Summalar 0 dan 10 milliardgacha bo\u2018lsin'); A.fees[k] = { contract: c, stipG: g1, stipC: c1 }; }
    if (b.mins !== undefined) { const m = Math.round(+b.mins); if (!(m >= 5 && m <= 300)) return bad('Imtihon vaqti 5 dan 300 daqiqagacha'); A.mins = m; }
    if (b.target) for (const k in EX.TRACKS) if (b.target[k] !== undefined) { if (b.target[k] && !univList().some(x => x.id === b.target[k] && x.track === k)) return bad('Universitet topilmadi'); A.target[k] = S(b.target[k], 20); }
    if (b.examAt !== undefined) { const v = String(b.examAt || ''); if (v && !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(v)) return bad('Imtihon kuni noto‘g‘ri'); A.examAt = v; }
    if (b.season) { const y = Math.round(+b.season); if (y >= 2000 && y <= 2100) A.season = y; }
    if (b.open !== undefined) { const o = !!b.open; if (o && !A.open) auto = admAutoReg(); A.open = o; }
    saveReg(); return send(res, 200, { ok: 1, auto, adm: admSuper() });
  }
  if (url === '/api/adm/publish') {   // natijalarni e'lon qilish: grant/kontrakt talabalar universitetga o'tkaziladi
    const track = S(b.track, 5); if (track && !EX.TRACKS[track]) return bad('Yo\u2018nalish turi noto\u2018g\u2018ri');
    const prev = CUR, n = admPublish(track); useSchool(prev); return send(res, 200, { ok: 1, n, adm: admSuper() });
  }
  if (url === '/api/super/exam') { const r = doExam(b, 'super', 'Katta admin'); return r.err ? bad(r.err) : send(res, 200, r); }
  if (url === '/api/super/exam-del') {   // hali ochilmagan (o'quvchi topshirmagan) yuborilgan BSB/CHSB ni qaytarib olish
    const bt = REG.batches.find(x => x.id === S(b.id, 20)); if (!bt) return bad('Topilmadi');
    let del = 0, kept = 0;
    for (const sc2 of REG.list) { useSchool(sc2.id); const before = db.exams.length; db.exams = db.exams.filter(e => { if (e.sup !== bt.id) return true; if (e.open || db.subs.some(k => k.eid === e.id)) { kept++; return true; } return false; }); if (db.exams.length !== before) { del += before - db.exams.length; save(); } }
    useSchool('main'); if (!kept) REG.batches = REG.batches.filter(x => x !== bt); saveReg();
    return send(res, 200, { ok: 1, del, kept });
  }
  if (url === '/api/super/reply') {   // xatga javob (vaqtinchalik profilda ko'rinadi)
    const l = REG.letters.find(x => x.id === S(b.id, 20)), text = S(b.text, 2000).trim();
    if (!l) return bad('Xat topilmadi'); if (text.length < 2) return bad('Javob matnini yozing');
    (l.replies = l.replies || []).push({ at: new Date(now()).toISOString(), text }); l.read = true; saveReg(); return send(res, 200, { ok: 1 });
  }
  if (url === '/api/super/promote') {   // vaqtinchalik profilga lavozim: faqat DIREKTOR (maktab ochib beriladi)
    const l = REG.letters.find(x => x.id === S(b.id, 20)), g = l && REG.guests.find(x => x.id === l.gid);
    if (!l || !g) return bad('Vaqtinchalik profil topilmadi (u allaqachon direktor qilingan bo\u2018lishi mumkin)');
    const name = S(b.school || l.school, 80).trim(); if (name.length < 2) return bad('Maktab nomini kiriting');
    const pw = decPw(g.pwe) || ''; if (pw.length < 4) return bad('Profil paroli topilmadi');
    let id; do { id = 's' + crypto.randomBytes(4).toString('hex'); } while (DBS[id]);
    REG.guests = REG.guests.filter(x => x !== g);
    DBS[id] = initDb(g.login, pw, g.name, name); useSchool(id); fixCfg(); seedHol(); seedTalim(); ensureFuture(); mergeFirstGrade(); autoTopics(); linkOnlineGrades(); db.users.forEach(x => limInit(x)); save();
    REG.list.push({ id, name, active: true, fee: 0, paidUntil: '', payments: [], created: today() });
    REG.letters.forEach(x => { if (x.gid === g.id) { x.read = true; x.promoted = id; } });
    (l.replies = l.replies || []).push({ at: new Date(now()).toISOString(), text: 'Maktabingiz ochildi: \u00ab' + name + '\u00bb. Siz endi shu login va parol bilan DIREKTOR sifatida kirasiz.' });
    useSchool('main'); saveReg(); return send(res, 200, { ok: 1, id, login: g.login, pass: pw });
  }
  if (url === '/api/super/edu') {   // ta'lim boshqaruvchilari (1-2 ta) faqat katta admin tomonidan qo'shiladi
    const act = b.act;
    if (act === 'add') {
      if (REG.edus.length >= 2) return bad('Ta\u2019lim boshqaruvchisi 2 tadan oshmasligi kerak');
      const name = S(b.name, 80).trim(); if (name.length < 3) return bad('F.I.Sh ni kiriting');
      const cr = genCreds(name, true), ed = Object.assign({ id: 'e' + crypto.randomBytes(5).toString('hex'), role: 'edu', active: true, name, login: cr.login, pwe: encPw(cr.pass), created: today() }, hp(cr.pass));
      REG.edus.push(ed); saveReg(); return send(res, 200, { ok: 1, created: { login: cr.login, pass: cr.pass } });
    }
    const ed = REG.edus.find(x => x.id === S(b.id, 20)); if (!ed) return bad('Topilmadi');
    if (act === 'toggle') ed.active = ed.active === false; else if (act === 'del') REG.edus = REG.edus.filter(x => x !== ed);
    else if (act === 'pw') { const pw = String(b.pass || '').trim(); if (pw.length < 6) return bad('Parol kamida 6 belgi bo\u2018lsin'); setPw(ed, pw); }
    else return bad('Noto\u2018g\u2018ri amal');
    saveReg(); return send(res, 200, { ok: 1 });
  }
  if (url === '/api/super/certbonus') {   // sertifikat uchun universitetga kirishda qo'shimcha ball
    const T = REG.cert.types.find(x => x.id === S(b.tid, 30)); if (!T) return bad('Tur topilmadi'); const n = Math.round(+b.pts); if (!(n >= 0 && n <= 30)) return bad('Ball 0 dan 30 gacha bo‘lsin');
    T.bonus = n; saveReg(); return send(res, 200, { ok: 1, adm: admSuper() });
  }
  if (url === '/api/super/bank') return bankSuper(b, res);
  if (url === '/api/super/mypol') {   // MyID muddatlari
    const P = REG.mypol; if (b.on !== undefined) P.on = b.on !== false; const nn = (v, lo, hi) => Math.max(lo, Math.min(hi, parseInt(v, 10) || 0));
    if (b.warnDays !== undefined) P.warnDays = nn(b.warnDays, 0, 365); if (b.delDays !== undefined) P.delDays = nn(b.delDays, 0, 365);
    const r = b.sweep ? myidSweep() : null; saveReg(); return send(res, 200, { ok: 1, pol: P, r });
  }
  if (url === '/api/super/archive') {   // o'chirilgan hisoblar arxivi
    const L = REG.arch, e = L.find(x => x.id === S(b.id, 20));
    if (b.act === 'del') { if (!e) return bad('Topilmadi'); REG.arch = L.filter(x => x !== e); saveReg(); }
    else if (b.act === 'restore') {   // asl maktabda asl hisob qayta tiklanadi (yangi 30 kunlik ogohlantirish bilan)
      if (!e) return bad('Topilmadi'); if (!DBS[e.sid]) return bad('Maktab topilmadi'); const prev = CUR; useSchool(e.sid);
      try { if (db.users.some(k => k.login === e.login || k.id === e.uid)) return bad('Bu login yoki hisob maktabda mavjud'); const u = Object.assign({}, e.user, { active: true }); db.users.push(u);
        ROWCOLS.forEach(c => { if (e.rows[c] && Array.isArray(db[c])) e.rows[c].forEach(r => db[c].push(r)); }); save();
        const old = e.sid + ':' + e.uid; REG.bank.cards.forEach(c => { if (c.arch === old) { c.frozen = false; delete c.arch; } }); } finally { useSchool(prev); }
      REG.arch = L.filter(x => x !== e); saveReg();
    }
    return send(res, 200, { ok: 1, pol: REG.mypol, arch: REG.arch.map(x => ({ id: x.id, school: x.school, at: x.at, name: x.name, role: x.role, login: x.login, rows: Object.values(x.rows).reduce((a, v) => a + v.length, 0), cards: x.cards })) });
  }
  if (url === '/api/super/grant') {   // o'qituvchi/xodimga qo'shimcha rol: maktab admini yoki sertifikat beruvchi
    const lg = S(b.login, 40).trim(), role = ['cert', 'idr', 'edu', ...XRL].includes(b.role) ? b.role : ''; if (!role) return bad('Rolni tanlang');
    const prev = CUR; let found = null;
    try { for (const sc of REG.list) { if (!DBS[sc.id]) continue; useSchool(sc.id); const x = db.users.find(k => k.login === lg && !k.moved); if (x) { if (x.role === 'student' && !['parent'].includes(role) && role !== 'cert' && role !== 'idr' && role !== 'edu') { useSchool(prev); return bad('O\u2018quvchiga bu rolni berib bo\u2018lmaydi'); } if (XRL.includes(role)) { if (role === x.role) { useSchool(prev); return bad('Bu uning asosiy roli'); } x.xr = (x.xr || []).filter(k => k !== role); if (b.on !== false) x.xr.push(role); save(); } found = { sid: sc.id, uid: x.id, name: x.name }; break; } } } finally { useSchool(prev); }
    if (!found) return bad('Bunday login topilmadi');
    if (role === 'cert' || role === 'idr') { const L = REG.cert.issuers, kd = role === 'idr' ? 'id' : '', same1 = e => e.linked && e.linked.sid === found.sid && e.linked.uid === found.uid && (e.kind || '') === kd; if (b.on === false) REG.cert.issuers = L.filter(e => !same1(e)); else if (!L.some(same1)) { if (L.length >= 60) return bad('Juda ko\u2018p'); const ed = Object.assign({ id: 'c' + crypto.randomBytes(5).toString('hex'), role: 'cert', kind: kd, active: true, name: found.name, login: '~' + crypto.randomBytes(4).toString('hex'), linked: { sid: found.sid, uid: found.uid }, created: today() }, hp(crypto.randomBytes(9).toString('hex'))); L.push(ed); } }
    if (role === 'edu') { const L = REG.edus; if (b.on === false) REG.edus = L.filter(e => !(e.linked && e.linked.sid === found.sid && e.linked.uid === found.uid)); else if (!L.some(e => e.linked && e.linked.sid === found.sid && e.linked.uid === found.uid)) { const ed = Object.assign({ id: 'e' + crypto.randomBytes(5).toString('hex'), role: 'edu', active: true, name: found.name, login: '~' + crypto.randomBytes(4).toString('hex'), linked: { sid: found.sid, uid: found.uid }, created: today() }, hp(crypto.randomBytes(9).toString('hex'))); L.push(ed); } }
    saveReg(); return send(res, 200, { ok: 1, grants: grantList() });
  }
  if (url === '/api/super/cissuer') {   // sertifikat beruvchilar
    const act = b.act, L = REG.cert.issuers;
    if (act === 'add') {
      if (L.length >= 10) return bad('Sertifikat beruvchilar 10 tadan oshmasin');
      const name = S(b.name, 80).trim(); if (name.length < 3) return bad('Nomini kiriting');
      const cr = genCreds(name, true), ed = Object.assign({ id: 'c' + crypto.randomBytes(5).toString('hex'), role: 'cert', kind: b.kind === 'id' ? 'id' : '', active: true, name, login: cr.login, pwe: encPw(cr.pass), created: today() }, hp(cr.pass));
      L.push(ed); saveReg(); return send(res, 200, { ok: 1, created: { login: cr.login, pass: cr.pass } });
    }
    const ed = L.find(x => x.id === S(b.id, 20)); if (!ed) return bad('Topilmadi');
    if (act === 'toggle') ed.active = ed.active === false; else if (act === 'del') REG.cert.issuers = L.filter(x => x !== ed);
    else if (act === 'pw') { const pw = String(b.pass || '').trim(); if (pw.length < 6) return bad('Parol kamida 6 belgi bo\u2018lsin'); setPw(ed, pw); }
    else return bad('Noto\u2018g\u2018ri amal');
    saveReg(); return send(res, 200, { ok: 1 });
  }
  if (url === '/api/super/pricing') {
    const P = REG.pricing, num = (v, d) => { const n = Math.round(+v); return n >= 0 && n <= 1e9 ? n : d; };
    P.y1 = num(b.y1, P.y1); P.m6 = num(b.m6, P.m6); P.m3 = num(b.m3, P.m3); P.freeDays = Math.min(365, Math.max(0, num(b.freeDays, P.freeDays)));
    if (b.phone != null) P.phone = S(b.phone, 30).trim(); if (b.card != null) P.card = S(b.card, 30).trim(); if (b.holder != null) P.holder = S(b.holder, 60).trim();
    if (b.on != null) P.on = !!b.on; saveReg(); return send(res, 200, { ok: 1, pricing: P });
  }
  if (url === '/api/super/limit') {   // foydalanuvchi(lar) muddatini uzaytirish: 3 oy / 6 oy / 1 yil / bepul / cheksiz / sana
    const plan = b.plan, MON = { m3: 3, m6: 6, y1: 12 }, scope = b.scope || 'user';
    if (!MON[plan] && !['free', 'unl', 'date'].includes(plan)) return bad('Rejani tanlang');
    if (plan === 'date' && !isDate(b.date)) return bad('Sanani to\u2018g\u2018ri kiriting');
    const targets = [];
    for (const sc2 of REG.list) {
      if (scope !== 'all' && !(scope === 'exp' && !b.sid) && sc2.id !== S(b.sid, 20)) continue;
      for (const x of DBS[sc2.id].users) {
        if (scope === 'exp' && (limExpired(x) !== true || !grpOk(x, S(b.grp, 8)))) continue;
        if (scope === 'user' ? x.id !== S(b.uid, 20) : (x.moved || x.active === false || (scope === 'role' && x.role !== S(b.role, 20)))) continue;
        targets.push([sc2, x]);
      }
    }
    if (!targets.length) return bad('Foydalanuvchi topilmadi');
    const touched = new Set();
    for (const [sc2, x] of targets) {
      if (MON[plan]) { const base = x.lim && x.lim > today() ? x.lim : today(); x.lim = addMonths(base, MON[plan]); }
      else if (plan === 'free') x.lim = freeLim(); else if (plan === 'unl') x.lim = '2099-12-31'; else x.lim = b.date;
      x.plan = plan; touched.add(sc2.id);
    }
    for (const id2 of touched) { useSchool(id2); save(); } useSchool('main');
    const amount = MON[plan] ? targets.length * REG.pricing[plan] : 0;
    REG.paylog.push({ at: today(), scope, school: scope === 'all' ? '' : (REG.list.find(x => x.id === S(b.sid, 20)) || {}).name || '', who: scope === 'user' ? targets[0][1].name : '', role: scope === 'role' ? S(b.role, 20) : '', plan, n: targets.length, amount });
    REG.paylog = REG.paylog.slice(-500); saveReg();
    return send(res, 200, { ok: 1, n: targets.length, amount });
  }
  if (url === '/api/super/userpw') {
    const sc2 = REG.list.find(x => x.id === S(b.sid, 20)), pw = String(b.pass || '').trim(); if (!sc2) return bad('Maktab topilmadi'); if (pw.length < 4) return bad('Parol kamida 4 belgi bo\u2018lsin');
    const x = DBS[sc2.id].users.find(k => k.id === S(b.uid, 20)); if (!x) return bad('Foydalanuvchi topilmadi');
    setPw(x, pw); useSchool(sc2.id); save(); useSchool('main'); return send(res, 200, { ok: 1 });
  }
  if (url === '/api/super/useract') {
    const sc2 = REG.list.find(x => x.id === S(b.sid, 20)); if (!sc2) return bad('Maktab topilmadi');
    const x = DBS[sc2.id].users.find(k => k.id === S(b.uid, 20)); if (!x) return bad('Foydalanuvchi topilmadi');
    x.active = !!b.active; useSchool(sc2.id); save(); useSchool('main'); return send(res, 200, { ok: 1 });
  }
  if (url === '/api/super/expired') {   // «Limit oynasi»: faqat muddati tugaganlar, maktab bo'yicha (xodim / o'quvchi)
    const out = [];
    for (const sc2 of REG.list) {
      const staff = [], stu = [];
      for (const x of DBS[sc2.id].users) {
        if (x.moved || x.active === false || !REG.pricing.on || limExpired(x) !== true) continue;
        const r = { id: x.id, name: x.name, role: x.role, login: x.login, lim: x.lim, left: daysLeft(x.lim), plan: x.plan || '' };
        (grpOk(x, 'student') ? stu : staff).push(r);
      }
      if (staff.length || stu.length) out.push({ sid: sc2.id, school: sc2.name, staff, nStu: stu.length, stu: stu.slice(0, 15) });
    }
    out.sort((a, c) => (c.staff.length + c.nStu) - (a.staff.length + a.nStu));
    return send(res, 200, { schools: out, total: out.reduce((n, s) => n + s.staff.length + s.nStu, 0) });
  }
  if (url === '/api/super/panel') {   // boshqaruv paneli: server holati + barcha foydalanuvchilar (limit, parol, qurilma, IP)
    const q = S(b.q, 40).trim().toLowerCase(), role = S(b.role, 20), st = S(b.status, 12), sid = S(b.school, 20), page = Math.max(1, parseInt(b.page) || 1), PS = 40, nowT = Date.now();
    const rows = []; let total = 0, expired = 0, online = 0, day = 0, blocked = 0;
    for (const sc2 of REG.list) {
      for (const x of DBS[sc2.id].users) {
        if (x.moved) continue; total++;
        const left = x.lim ? daysLeft(x.lim) : null, isExp = left != null && left < 0 && x.plan !== 'unl', on = x.sn && nowT - x.sn.t < 3.6e5, d24 = x.ll && nowT - Date.parse(x.ll.at) < 864e5;
        if (isExp) expired++; if (on) online++; if (d24) day++; if (x.active === false) blocked++;
        if (sid && sid !== '*' && sc2.id !== sid) continue; if (role && x.role !== role) continue;
        if (st === 'expired' && !isExp) continue; if (st === 'online' && !on) continue; if (st === 'free' && x.plan !== 'free') continue; if (st === 'paid' && !['m3', 'm6', 'y1', 'date'].includes(x.plan)) continue; if (st === 'blocked' && x.active !== false) continue; if (st === 'never' && x.ll) continue;
        if (q && !(x.name.toLowerCase().includes(q) || x.login.toLowerCase().includes(q) || String(x.phone || '').includes(q))) continue;
        rows.push({ sid: sc2.id, school: sc2.name, id: x.id, name: x.name, role: x.role, login: x.login, pw: x.pwe ? decPw(x.pwe) : '', phone: x.phone || '', active: x.active !== false, lim: x.lim || '', left, plan: x.plan || '', ll: x.ll || null, sn: x.sn || null, lc: x.lc || 0 });
      }
    }
    rows.sort((a, c) => ((c.sn && c.sn.t) || (c.ll ? Date.parse(c.ll.at) : 0)) - ((a.sn && a.sn.t) || (a.ll ? Date.parse(a.ll.at) : 0)) || a.name.localeCompare(c.name));
    const lat = LAT.slice().sort((a, c) => a - c), mu = process.memoryUsage(); let dsz = 0; try { fs.readdirSync(DIR).forEach(f => { try { dsz += fs.statSync(path.join(DIR, f)).size; } catch (e) {} }); } catch (e) {}
    return send(res, 200, { total: rows.length, page, pages: Math.max(1, Math.ceil(rows.length / PS)), rows: rows.slice((page - 1) * PS, page * PS), stats: { users: total, expired, online, day, blocked, guests: REG.guests.length },
      server: { up: Math.round(process.uptime()), rssMB: Math.round(mu.rss / 1048576), heapMB: Math.round(mu.heapUsed / 1048576), node: process.version, engine: SQL ? 'sqlite' : 'json', schools: REG.list.length, req: REQN, err: ERRN, avgMs: lat.length ? Math.round(lat.reduce((t, v) => t + v, 0) / lat.length * 10) / 10 : 0, p95Ms: lat.length ? Math.round(lat[Math.floor(lat.length * 0.95)] * 10) / 10 : 0, dataMB: Math.round(dsz / 104857.6) / 10, dirty: DIRTY.size, sms: SMSP }, smslog: REG.smslog.slice(-15).reverse() });
  }
  if (url === '/api/super/userlog') {
    const sc2 = REG.list.find(x => x.id === S(b.sid, 20)); if (!sc2) return bad('Maktab topilmadi');
    const x = DBS[sc2.id].users.find(k => k.id === S(b.uid, 20)); if (!x) return bad('Foydalanuvchi topilmadi');
    return send(res, 200, { name: x.name, lh: x.lh || [], sn: x.sn || null, lc: x.lc || 0 });
  }
  const sc = sch();
  if (url === '/api/super/name') {
    const nm = S(b.name, 80).trim(); if (nm.length < 2) return bad('Ism juda qisqa');
    REG.sup.name = nm; saveReg(); return send(res, 200, { ok: 1 });
  }
  if (url === '/api/super/pw') {
    const pw = String(b.pass || '').trim(); if (pw.length < 6) return bad('Parol kamida 6 belgi bo\u2018lsin');
    Object.assign(REG.sup, hp(pw)); saveReg(); return send(res, 200, { ok: 1 });
  }
  if (!sc) return bad('Maktab topilmadi');
  if (url === '/api/super/school-update') {
    if (b.name != null) { const nm = S(b.name, 80).trim(); if (nm.length < 2) return bad('Nom juda qisqa'); sc.name = nm; useSchool(sc.id); db.cfg.school = nm; save(); }
    if (b.fee != null) sc.fee = Math.max(0, Math.round(+b.fee || 0));
    if (b.rate != null) { const hr = Math.round(+b.rate); if (!(hr > 0 && hr <= 1e9)) return bad('Soat narxi noto\u2018g\u2018ri'); sc.hourRate = hr; }
    if (b.active != null) { if (sc.id === 'main' && !b.active) return bad('Asosiy maktabni to\u2018xtatib bo\u2018lmaydi'); sc.active = !!b.active; }
    saveReg(); return send(res, 200, { ok: 1 });
  }
  if (url === '/api/super/pay') {
    const amount = Math.round(+b.amount), months = Math.round(+b.months);
    if (!(amount > 0) || !(months >= 1 && months <= 24)) return bad('Summa va oy sonini to\u2018g\u2018ri kiriting');
    const base = sc.paidUntil && sc.paidUntil > today() ? sc.paidUntil : today();
    sc.paidUntil = addMonths(base, months);
    (sc.payments = sc.payments || []).push({ id: crypto.randomBytes(4).toString('hex'), date: today(), amount, months, note: S(b.note, 100) });
    saveReg(); return send(res, 200, { ok: 1 });
  }
  if (url === '/api/super/school-delete') {
    if (sc.id === 'main') return bad('Asosiy maktabni o\u2018chirib bo\u2018lmaydi');
    if (S(b.confirm, 80).trim() !== sc.name) return bad('Tasdiqlash uchun maktab nomini aynan yozing');
    const old = DBS[sc.id]; REG.list = REG.list.filter(x => x.id !== sc.id); delete DBS[sc.id];
    flushAll();
    if (SQL) { try { fs.writeFileSync(path.join(DIR, 'deleted_' + sc.id + '_' + Date.now() + '.json'), JSON.stringify(old)); SQL.prepare('DELETE FROM rec WHERE sch=?').run(sc.id); SQL.prepare('DELETE FROM meta WHERE sch=?').run(sc.id); delete SQC[sc.id]; } catch (e) {} }
    else try { fs.renameSync(fileOf(sc.id), path.join(DIR, 'deleted_' + sc.id + '_' + Date.now() + '.json')); } catch (e) {}   // zaxira sifatida saqlanadi
    useSchool('main'); saveReg(); return send(res, 200, { ok: 1 });
  }
  if (url === '/api/super/dismiss') {   // katta admin maktab direktorlarini bo'shatib, o'zi direktor bo'ladi
    useSchool(sc.id); let sd = db.users.find(x => x.sup && x.role === 'director');
    if (!sd) { const nm = REG.sup.name || 'Katta admin', c = genCreds(nm); sd = Object.assign({ id: 'u' + crypto.randomBytes(5).toString('hex'), name: nm, login: c.login, role: 'director', active: true, subs: [], sup: true }, hp(c.pass), { pwe: encPw(c.pass) }); db.users.push(sd); }
    sd.active = true; let n = 0; db.users.forEach(x => { if (x.role === 'director' && !x.sup && x.active) { x.active = false; x.dismissed = today(); n++; } }); save();
    return send(res, 200, { token: mk(sd.id, sc.id), school: sc.name, n });
  }
  if (url === '/api/super/enter') {   // katta admin maktabga direktor sifatida kiradi
    useSchool(sc.id);
    if (b.as === 'teacher') {   // katta admin shu maktabga o'qituvchi sifatida ishga kiradi
      let t = db.users.find(x => x.sup && x.role === 'teacher');
      if (!t) {
        const nm = REG.sup.name || 'Katta admin', c = genCreds(nm);
        t = Object.assign({ id: 'u' + crypto.randomBytes(5).toString('hex'), name: nm, login: c.login, role: 'teacher', active: true, subs: [], sup: true }, hp(c.pass), { pwe: encPw(c.pass) });
        db.users.push(t);
      }
      t.active = true; save();
      return send(res, 200, { token: mk(t.id, sc.id), school: sc.name });
    }
    const dir = db.users.find(x => x.id === S(b.uid, 20) && x.role === 'director' && x.active) || db.users.find(x => x.role === 'director' && x.active);
    if (!dir) return bad('Faol direktor topilmadi. Avval direktor ishga oling');
    return send(res, 200, { token: mk(dir.id, sc.id), school: sc.name });
  }
  if (url === '/api/super/users') {   // tanlangan maktab xodimlari: ishga olish, parolni ko'rish/o'zgartirish, bo'shatish
    useSchool(sc.id);
    const act = b.act, PS = { id: 'super', role: 'director' }, uu = () => db.users.find(x => x.id === S(b.uid, 20));
    if (act === 'add') {
      let lg = SL(b.login, 40).trim().toLowerCase(), pw = String(b.pass || '').trim(), created = null;
      const role = (EMP.includes(b.role) || b.role === 'admin') ? b.role : 'teacher';
      if (S(b.name, 80).trim().length < 2) return bad('Ism va familiyani kiriting');
      if (!lg || !pw) { const c = genCreds(b.name, true); if (!lg) lg = c.login; if (!pw) pw = c.pass; created = { name: S(b.name, 80).trim(), login: lg, pass: pw }; }
      if (!/^[a-z0-9_.-]{3,40}$/.test(lg)) return bad('Login: kamida 3 ta lotin harf yoki raqam');
      if (loginTaken(lg)) return bad('Bu login band, boshqasini tanlang');
      const er = upsert(PS, 'users', { id: 'u' + crypto.randomBytes(5).toString('hex'), name: b.name, login: lg, pass: pw, role, birth: b.birth, active: true });
      if (typeof er === 'string') return bad(er);
      if (created) { save(); return send(res, 200, { users: db.users.map(withPw), classes: db.classes.map(c => ({ id: c.id, name: c.name })), created }); }
    } else if (act === 'pw') {
      const x = uu(), pw = String(b.pass || '').trim(); if (!x) return bad('Foydalanuvchi topilmadi');
      if (pw.length < 4) return bad('Parol kamida 4 belgi bo\u2018lsin'); setPw(x, pw);
    } else if (act === 'login') {
      const x = uu(), lg = SL(b.login, 40).trim().toLowerCase(); if (!x) return bad('Foydalanuvchi topilmadi');
      if (!/^[a-z0-9_.-]{3,40}$/.test(lg)) return bad('Login: kamida 3 ta lotin harf yoki raqam');
      if (lg !== String(x.login).toLowerCase() && loginTaken(lg)) return bad('Bu login band, boshqasini tanlang');
      x.login = lg;
    } else if (act === 'name') {
      const x = uu(), nm = S(b.name, 80).trim(); if (!x) return bad('Foydalanuvchi topilmadi');
      if (nm.length < 2) return bad('Ism juda qisqa'); x.name = nm;
    } else if (act === 'tog') {
      const x = uu(); if (!x) return bad('Foydalanuvchi topilmadi');
      if (x.role === 'director' && x.active && db.users.filter(k => k.role === 'director' && k.active).length < 2) return bad('Oxirgi faol direktorni bo\u2018shatib bo\u2018lmaydi');
      x.active = !x.active;
    } else if (act === 'del') {
      const x = uu(); if (!x) return bad('Foydalanuvchi topilmadi');
      if (x.role === 'director' && db.users.filter(k => k.role === 'director').length < 2) return bad('Oxirgi direktorni o\u2018chirib bo\u2018lmaydi');
      db.users = db.users.filter(k => k.id !== x.id);
      db.schedule.forEach(k => { if (k.t === x.id) k.t = ''; if (k.t2 === x.id) delete k.t2; });
      db.classes.forEach(k => { if (k.head === x.id) k.head = ''; if (k.pres === x.id) k.pres = ''; });
      db.subs = db.subs.filter(k => k.sid !== x.id); db.grades = db.grades.filter(k => k.sid !== x.id); db.duty = db.duty.filter(k => k.sid !== x.id);
    } else if (act !== 'list') return bad('Noto\u2018g\u2018ri amal');
    if (act !== 'list') save();
    return send(res, 200, { users: db.users.map(withPw), classes: db.classes.map(c => ({ id: c.id, name: c.name })) });
  }
  if (url === '/api/super/reset') {
    const pw = String(b.pass || '').trim(); if (pw.length < 6) return bad('Parol kamida 6 belgi bo\u2018lsin');
    useSchool(sc.id); const dir = db.users.find(x => x.role === 'director'); if (!dir) return bad('Direktor topilmadi');
    setPw(dir, pw); dir.active = true; save(); return send(res, 200, { ok: 1 });
  }
  send(res, 404, { error: 'Topilmadi' });
}
/* ===== MAKTABLAR ORASIDA O'QUVCHI KO'CHIRISH =====
   1) yangi maktab admini o'quvchining login va parolini yozib so'rov yuboradi (req)
   2) hozirgi maktab admini so'rovni o'quvchiga yuboradi (fwd)
   3) o'quvchi tasdiqlaydi (ok)
   4) hozirgi maktab admini o'quvchini faolsizlantiradi (free): u boshqa maktab adminlariga "Ko'chib o'tuvchilar" ro'yxatida ko'rinadi
   5) yangi maktab admini sinfni tanlab qabul taklifi yuboradi (offer)
   6) o'quvchi rozi bo'lsa, o'sha maktab va sinfga avtomatik qo'shiladi (yes). Login va parol o'zgarmaydi */
const trNew = () => 't' + crypto.randomBytes(5).toString('hex');
const schName = id => (REG.list.find(x => x.id === id) || {}).name || '';
const teaIn = (scid, sid) => { const d = DBS[scid]; return d ? d.users.find(x => x.id === sid && x.role === 'teacher') : null; };
const poolUser = r => r.kind === 'tmv' ? teaIn(r.from, r.sid) : stuIn(r.from, r.sid);
const stuIn = (scid, sid) => { const d = DBS[scid]; return d ? d.users.find(x => x.id === sid && x.role === 'student') : null; };
const clsName = (scid, cid) => { const d = DBS[scid], c = d && d.classes.find(x => x.id === cid); return c ? c.name : ''; };
const TR_OPEN = ['req', 'fwd', 'ok'];
const loginBusy = (lg, exSc, exId) => (REG.sup && REG.sup.login === lg) || REG.list.some(sc => DBS[sc.id].users.some(x => !x.moved && x.login.toLowerCase() === lg && !(sc.id === exSc && x.id === exId)));
const trCount = () => REG.tr.filter(r => r.kind === 'mv' && r.from === CUR && (r.st === 'req' || r.st === 'ok')).length;
const trAsk = u => REG.tr.filter(r => r.kind === 'mv' && r.from === CUR && r.sid === u.id && r.st === 'fwd').map(r => ({ id: r.id, toName: schName(r.to), at: r.at }));
function payView(u, why) {   // muddati tugagan / bloklangan: faqat profil va to'lov ma'lumotlari
  const l = limState(u);
  return { cfg: { school: db.cfg.school }, me: u.id, payOnly: true, why, grad: u.grad ? (u.gradFrom || '1') : '', users: [strip(u)], classes: [], pay: pubInfo(), lim: l.until ? { until: l.until, left: l.left, plan: l.plan } : null, schoolName: db.cfg.school, adm: u.role === 'student' && ((REG.adm.open && isGradStu(db, u)) || admApp(u, false)) ? admPub(u, admApp(u, true)) : undefined, dip: u.dipl || undefined, sadm: db.kg && u.role === 'student' && u.grad ? sadmPub(u) : undefined };
}
function mvView(u) {   // maktabdan faolsizlantirilgan, yangi maktab kutayotgan o'quvchi: faqat takliflarni ko'radi
  const offers = REG.tr.filter(r => (r.kind === 'offer' || r.kind === 'toffer') && r.from === CUR && r.sid === u.id && r.st === 'offer').map(r => ({ id: r.id, toName: schName(r.to), cname: clsName(r.to, r.cid), at: r.at }));
  return { cfg: { school: db.cfg.school }, me: u.id, mvOnly: true, users: [strip(u)], classes: [], offers, fromName: schName(CUR) };
}
function trRow(r) {
  const o = { id: r.id, kind: r.kind, st: r.st, sid: r.sid, sname: r.sname, fromName: schName(r.from), toName: schName(r.to), at: r.at, by: r.by || '', note: r.note || '' };
  const tch = r.kind === 'tmv' || r.kind === 'toffer', stu = tch ? null : stuIn(r.from, r.sid);
  o.role = tch ? 'teacher' : 'student';
  o.fromClass = stu ? clsName(r.from, stu.cid) : ''; o.birth = (stu && stu.birth) || '';
  if (r.kind === 'offer') o.cname = clsName(r.to, r.cid);
  return o;
}
function trList() {
  const byAt = (a, b) => String(b.at).localeCompare(String(a.at));
  const incoming = REG.tr.filter(r => (r.kind === 'mv' || r.kind === 'tmv') && r.from === CUR).sort(byAt).slice(0, 60).map(trRow);
  const outgoing = REG.tr.filter(r => r.to === CUR).sort(byAt).slice(0, 60).map(trRow);
  const pool = REG.tr.filter(r => (r.kind === 'mv' || r.kind === 'tmv') && r.st === 'free' && r.from !== CUR && (poolUser(r) || {}).mv).map(trRow);
  return { incoming, outgoing, pool, classes: db.classes.map(c => ({ id: c.id, name: c.name })), me: schName(CUR) };
}
function doMove(r, old, res) {   // o'quvchi taklifga rozi bo'ldi: yangi maktabda hisob ochiladi (eski maktabda tarix qoladi)
  const nd = DBS[r.to], sc = REG.list.find(x => x.id === r.to);
  if (!nd || !sc || sc.active === false) return send(res, 400, { error: 'Bu maktab hozir o‘quvchi qabul qila olmaydi' });
  if (!nd.classes.some(k => k.id === r.cid)) return send(res, 400, { error: 'Sinf topilmadi. Maktab admini yangi taklif yuborsin' });
  const cr = genCreds(old.name, false);   // yangi maktab o'zi yangi login va parol beradi
  const nu = { id: 'u' + crypto.randomBytes(5).toString('hex'), name: old.name, login: cr.login, role: 'student', active: true, cid: r.cid, grp: {}, fromSchool: schName(r.from) };
  setPw(nu, cr.pass);
  if (old.birth) nu.birth = old.birth;
  ['spe', 'sph'].forEach(k => { if (old[k]) { nu[k] = old[k]; delete old[k]; } }); delete old.spc;
  nd.users.push(nu);
  old.active = false; delete old.mv; old.moved = r.to; old.movedTo = sc.name; old.movedAt = today();
  const oc = db.classes.find(k => k.id === old.cid); if (oc && oc.pres === old.id) oc.pres = '';
  save();                                   // eski maktab (db = hozirgi maktab)
  useSchool(r.to); save(); useSchool(r.from);   // yangi maktab
  r.st = 'yes'; r.sid2 = nu.id;
  REG.tr.forEach(o => { if (o !== r && o.from === r.from && o.sid === r.sid) { if (o.kind === 'offer' && o.st === 'offer') o.st = 'cancel'; if (o.kind === 'mv' && o.st === 'free') o.st = 'done'; } });
  saveReg();
  return send(res, 200, { ok: 1, token: mk(nu.id, r.to), school: sc.name, login: cr.login, pass: cr.pass });
}
function doMoveT(r, old, res) {   // o'qituvchi taklifga rozi bo'ldi: yangi maktabda hisob ochiladi (eski maktabda tarix qoladi)
  const nd = DBS[r.to], sc = REG.list.find(x => x.id === r.to);
  if (!nd || !sc || sc.active === false) return send(res, 400, { error: 'Bu maktab hozir o‘qituvchi qabul qila olmaydi' });
  if (loginBusy(String(old.login).toLowerCase(), r.from, old.id)) return send(res, 400, { error: 'Bu login boshqa foydalanuvchida band. Katta admin bilan bog‘laning' });
  const nu = { id: 'u' + crypto.randomBytes(5).toString('hex'), name: old.name, login: old.login, role: 'teacher', active: true, salt: old.salt, hash: old.hash, fromSchool: schName(r.from) };
  ['pwe', 'birth', 'phone', 'lim', 'plan'].forEach(k => { if (old[k] !== undefined) nu[k] = old[k]; });
  ['spe', 'sph'].forEach(k => { if (old[k]) { nu[k] = old[k]; delete old[k]; } }); delete old.spc;
  nd.users.push(nu);
  old.active = false; delete old.mv; old.moved = r.to; old.movedTo = sc.name; old.movedAt = today();
  db.classes.forEach(c => { if (c.head === old.id) c.head = ''; });
  save(); useSchool(r.to); save(); useSchool(r.from);
  r.st = 'yes'; r.sid2 = nu.id;
  REG.tr.forEach(o => { if (o !== r && o.from === r.from && o.sid === r.sid) { if (o.kind === 'toffer' && o.st === 'offer') o.st = 'cancel'; if (o.kind === 'tmv' && o.st === 'free') o.st = 'done'; } });
  saveReg();
  return send(res, 200, { ok: 1, token: mk(nu.id, r.to), school: sc.name });
}
function trRoute(u, url, b, res) {
  const bad = (m, c) => send(res, c || 400, { error: m }), ok = () => send(res, 200, canTr(u) ? trList() : { ok: 1 });
  const rec = () => REG.tr.find(r => r.id === S(b.id, 20));
  if (url === '/api/tr/answer') {   // o'quvchi: boshqa maktabga o'tishga rozilik / rad
    if (u.role !== 'student' && u.role !== 'teacher') return bad('Ruxsat yo‘q', 403);
    const r = rec(); if (!r || r.from !== CUR || r.sid !== u.id) return bad('So‘rov topilmadi', 404);
    const yes = b.yes === true;
    if (r.kind === 'toffer' && u.role === 'teacher' && r.st === 'offer' && !u.active && u.mv) {   // o'qituvchi: yangi maktab taklifi
      if (!yes) { r.st = 'no'; r.note = 'O‘qituvchi rad etdi'; saveReg(); return send(res, 200, { ok: 1 }); }
      return doMoveT(r, u, res);
    }
    if (u.role !== 'student') return bad('Bu so‘rovga javob berib bo‘lmaydi');
    if (r.kind === 'mv' && r.st === 'fwd' && u.active) { r.st = yes ? 'ok' : 'no'; if (!yes) r.note = 'O‘quvchi rad etdi'; saveReg(); return send(res, 200, { ok: 1 }); }
    if (r.kind === 'offer' && r.st === 'offer' && !u.active && u.mv) {
      if (!yes) { r.st = 'no'; r.note = 'O‘quvchi rad etdi'; saveReg(); return send(res, 200, { ok: 1 }); }
      return doMove(r, u, res);
    }
    return bad('Bu so‘rovga javob berib bo‘lmaydi');
  }
  if (!canTr(u)) return bad('Ruxsat yo‘q', 403);
  if (url === '/api/tr/release') {   // o'qituvchini ishdan bo'shatish: ochiq bazaga chiqariladi, boshqa maktablar taklif yuborishi mumkin
    const t = db.users.find(x => x.id === S(b.id, 20) && x.role === 'teacher');
    if (!t || !t.active) return bad('O‘qituvchi topilmadi');
    if (REG.tr.some(r => r.kind === 'tmv' && r.from === CUR && r.sid === t.id && r.st === 'free')) return bad('Bu o‘qituvchi allaqachon ochiq bazada');
    t.active = false; t.mv = true;
    db.classes.forEach(c => { if (c.head === t.id) c.head = ''; });
    REG.tr.push({ id: trNew(), kind: 'tmv', from: CUR, to: '', sid: t.id, sname: t.name, st: 'free', freeAt: today(), at: today(), by: u.name });
    save(); saveReg(); return ok();
  }
  if (url === '/api/tr/tback') {   // ochiq bazadan o'z maktabiga qaytarish
    const r = REG.tr.find(k => k.kind === 'tmv' && k.from === CUR && k.sid === S(b.id, 20) && k.st === 'free'), t = r && teaIn(CUR, r.sid);
    if (!r || !t) return bad('O‘qituvchi ochiq bazada topilmadi');
    t.active = true; delete t.mv; r.st = 'cancel'; r.note = 'Eski maktabga qaytarildi';
    REG.tr.forEach(o => { if (o.kind === 'toffer' && o.from === CUR && o.sid === r.sid && o.st === 'offer') o.st = 'cancel'; });
    save(); saveReg(); return ok();
  }
  if (url === '/api/tr/request') {   // yangi maktab admini: o'quvchi login va paroli bilan so'rov
    const key = 'tr|' + CUR + '|' + u.id, t = tries.get(key) || { n: 0, at: Date.now() + 6e5 };
    if (Date.now() > t.at) { t.n = 0; t.at = Date.now() + 6e5; }
    if (t.n >= 8) return bad('Juda ko‘p urinish. 10 daqiqadan so‘ng qayta urinib ko‘ring', 429);
    const lg = SL(b.login, 40).trim().toLowerCase(), pw = String(b.pass || '').trim();
    let hit = null;
    if (lg && pw) for (const sc of REG.list) {
      if (sc.id === CUR || sc.active === false) continue;
      const x = DBS[sc.id].users.find(k => !k.moved && k.role === 'student' && k.login.toLowerCase() === lg && checkPw(k, pw));
      if (x) { hit = { x, sc }; break; }
    }
    if (!hit) { t.n++; tries.set(key, t); return bad('Bunday login va parolli o‘quvchi boshqa maktablardan topilmadi'); }
    tries.delete(key);
    if (REG.tr.some(r => r.kind === 'mv' && r.from === hit.sc.id && r.sid === hit.x.id && [...TR_OPEN, 'free'].includes(r.st))) return bad('Bu o‘quvchi uchun ko‘chirish so‘rovi allaqachon mavjud. «Ko‘chib o‘tuvchilar» ro‘yxatini tekshiring');
    if (!hit.x.active) return bad('Bu o‘quvchi hozir faol emas');
    REG.tr.push({ id: trNew(), kind: 'mv', from: hit.sc.id, to: CUR, sid: hit.x.id, sname: hit.x.name, st: 'req', at: today(), by: u.name });
    saveReg(); return ok();
  }
  if (url === '/api/tr/act') {
    const r = rec(), act = b.act; if (!r) return bad('So‘rov topilmadi', 404);
    if (r.kind === 'tmv' && r.from === CUR) {
      const t = teaIn(CUR, r.sid);
      if (act === 'back' && r.st === 'free' && t) { t.active = true; delete t.mv; r.st = 'cancel'; r.note = 'Eski maktabga qaytarildi'; REG.tr.forEach(o => { if (o.kind === 'toffer' && o.from === CUR && o.sid === r.sid && o.st === 'offer') o.st = 'cancel'; }); save(); }
      else return bad('Bu amalni hozir bajarib bo‘lmaydi');
    } else if (r.kind === 'mv' && r.from === CUR) {
      if (act === 'fwd' && r.st === 'req') r.st = 'fwd';
      else if (act === 'rej' && TR_OPEN.includes(r.st)) { r.st = 'no'; r.note = 'Maktab admini rad etdi'; }
      else if (act === 'deact' && r.st === 'ok') {
        const stu = stuIn(CUR, r.sid); if (!stu) return bad('O‘quvchi topilmadi');
        stu.active = false; stu.mv = true;
        const oc = db.classes.find(k => k.id === stu.cid); if (oc && oc.pres === stu.id) oc.pres = '';
        r.st = 'free'; r.freeAt = today(); save();
      } else if (act === 'back' && r.st === 'free') {
        const stu = stuIn(CUR, r.sid); if (stu) { stu.active = true; delete stu.mv; }
        r.st = 'cancel'; r.note = 'Eski maktabga qaytarildi';
        REG.tr.forEach(o => { if (o.kind === 'offer' && o.from === CUR && o.sid === r.sid && o.st === 'offer') o.st = 'cancel'; });
        save();
      } else return bad('Bu amalni hozir bajarib bo‘lmaydi');
    } else if (r.to === CUR && act === 'cancel' && ((r.kind === 'mv' && TR_OPEN.includes(r.st)) || ((r.kind === 'offer' || r.kind === 'toffer') && r.st === 'offer'))) r.st = 'cancel';
    else return bad('Bu amalni bajarib bo‘lmaydi', 403);
    saveReg(); return ok();
  }
  if (url === '/api/tr/offer') {   // "Ko'chib o'tuvchilar" ro'yxatidan o'quvchini tanlab, sinfini belgilab qabul taklifi
    const src = REG.tr.find(r => r.id === S(b.id, 20) && (r.kind === 'mv' || r.kind === 'tmv') && r.st === 'free');
    const stu = src && src.from !== CUR ? poolUser(src) : null, tch = !!src && src.kind === 'tmv';
    if (!stu || !stu.mv) return bad(tch ? 'O‘qituvchi ro‘yxatda topilmadi' : 'O‘quvchi ro‘yxatda topilmadi');
    const cid = tch ? '' : S(b.cid, 20); if (!tch && !db.classes.some(k => k.id === cid)) return bad('Sinfni tanlang');
    if (REG.tr.some(r => (r.kind === 'offer' || r.kind === 'toffer') && r.to === CUR && r.from === src.from && r.sid === src.sid && r.st === 'offer')) return bad('Bunga taklif allaqachon yuborilgan');
    if (loginBusy(String(stu.login).toLowerCase(), src.from, stu.id)) return bad('Bu foydalanuvchi logini boshqasida band');
    REG.tr.push({ id: trNew(), kind: tch ? 'toffer' : 'offer', from: src.from, to: CUR, sid: src.sid, sname: stu.name, cid, st: 'offer', at: today(), by: u.name });
    saveReg(); return ok();
  }
  return bad('Topilmadi', 404);
}

/* ===== UNIVERSITET: qabul (imtihon), natijalar, talabalikka o'tkazish, kurslar ===== */
const SUBJ_PTS = 10, ADM_SEED = { open: false, season: new Date().getFullYear(), mins: 60, thr: { ped: { grant: 86, contract: 56 }, med: { grant: 90, contract: 60 }, law: { grant: 88, contract: 58 } }, target: {}, apps: [], fees: { ped: { contract: 12000000, stipG: 1000000, stipC: 300000 }, med: { contract: 24000000, stipG: 1200000, stipC: 400000 }, law: { contract: 18000000, stipG: 1100000, stipC: 350000 } } };
function admInit() {
  const a = REG.adm = Object.assign({}, ADM_SEED, REG.adm || {});
  a.thr = a.thr || {}; for (const k in ADM_SEED.thr) a.thr[k] = Object.assign({}, ADM_SEED.thr[k], a.thr[k] || {});
  if (!Array.isArray(a.apps)) a.apps = []; if (!a.target) a.target = {};
  a.fees = a.fees || {}; for (const k in ADM_SEED.fees) a.fees[k] = Object.assign({}, ADM_SEED.fees[k], a.fees[k] || {});
  if (!Array.isArray(REG.sadm)) REG.sadm = []; if (!REG.kg || !Array.isArray(REG.kg.apps)) REG.kg = { apps: [] };
}
const univList = () => REG.list.filter(x => x.type === 'univ' && x.active !== false && DBS[x.id]);
const dirOf = id => EX.DIRS.find(x => x.id === id);
const admWho = u => u.role === 'guest' ? 'g:' + u.id : CUR + ':' + u.id;
const isGradStu = (d, u) => u.role === 'student' && !u.moved && !u.active && !!u.grad && !d.univ && !d.kg && !u.dipl && +String(u.grad).slice(0, 4) >= REG.adm.season - 1 && !(u.gradFrom || '').startsWith('Bog');
const normBd = s => { s = String(s || '').trim(); let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (!m) { const k = /^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/.exec(s); if (!k) return ''; m = [0, k[3], k[2].padStart(2, '0'), k[1].padStart(2, '0')]; } const iso = m[1] + '-' + m[2] + '-' + m[3], d = new Date(iso + 'T00:00:00Z'); return isNaN(d) || d.toISOString().slice(0, 10) !== iso ? '' : iso; };
const ageOf = iso => { const t = today(); let a = +t.slice(0, 4) - +iso.slice(0, 4); if (t.slice(5) < iso.slice(5)) a--; return a; };
function admApp(u, create) {
  const A = REG.adm, who = admWho(u); let a = A.apps.find(x => x.who === who && x.season === A.season);
  if (!a && create && A.open && isGradStu(db, u)) { a = { id: 'a' + crypto.randomBytes(5).toString('hex'), who, kind: 'sch', season: A.season, name: u.name, school: db.cfg.school || schName(CUR), birth: u.birth || '', dir: '', univ: '', st: 'new', at: today() }; A.apps.push(a); saveReg(); }
  return a || null;
}
function admAutoReg() {   // qabul ochilganda barcha maktablardagi oxirgi (11-) sinf o'quvchilari avtomatik topshirgan hisoblanadi
  const A = REG.adm; let n = 0, prev = CUR;
  for (const sc of REG.list) {
    if (sc.type || sc.active === false || !DBS[sc.id]) continue; const d = DBS[sc.id];
    for (const u of d.users) {
      if (!isGradStu(d, u)) continue; const who = sc.id + ':' + u.id;
      if (A.apps.some(x => x.who === who && x.season === A.season)) continue;
      A.apps.push({ id: 'a' + crypto.randomBytes(5).toString('hex'), who, kind: 'sch', season: A.season, name: u.name, school: d.cfg.school || sc.name, birth: u.birth || '', dir: '', univ: '', st: 'new', at: today() }); n++;
    }
  }
  useSchool(prev); saveReg(); return n;
}
function admGrade(a, ans) {
  const ex = a.ex; if (!ex) return; a.bonus = 0;
  const res = {}; ex.qs.forEach((q, k) => { const pick = ans && ans[k] >= 0 && ans[k] < 4 ? q.p[ans[k]] : -1; const ok = pick === EX.BANK[q.s][q.i][2]; res[q.s] = (res[q.s] || 0) + (ok ? SUBJ_PTS : 0); });
  const subs = Object.keys(res); a.res = res; a.score = Math.round(subs.reduce((t, k) => t + res[k], 0) / (subs.length || 1)); a.base = a.score; a.bonus = certBonus(a.certId); a.score = Math.min(100, a.score + a.bonus); a.st = 'done'; a.doneAt = Date.now(); delete a.ex;
}
const admExpired = a => a.st === 'run' && a.ex && Date.now() > a.ex.t0 + REG.adm.mins * 6e4 + 9e4;
function admPub(u, a) {
  const A = REG.adm; if (a && admExpired(a)) { admGrade(a, []); saveReg(); }
  const o = { open: !!A.open, fees: A.fees, examAt: A.examAt || '', season: A.season, mins: A.mins, univs: univList().map(x => ({ id: x.id, name: x.name, track: x.track })), dirs: EX.DIRS.map(x => ({ id: x.id, track: x.track, name: x.name, years: x.years, sub: x.sub })), tracks: EX.TRACKS, thr: A.thr };
  if (a) {
    const D = dirOf(a.dir), t = D && A.thr[D.track];
    o.app = { id: a.id, name: a.name, school: a.school, dir: a.dir, univ: a.univ || '', st: a.st, cert: a.certId || '', cb: certBonus(a.certId), base: a.base, bonus: a.bonus || 0 };
    if (a.pubd) { o.app.status = a.status; o.app.score = a.score; o.app.res = a.res; o.app.thr = t || null; if (a.enr) o.app.enr = { fee: a.enr.fee || 0, stip: a.enr.stip || 0, uname: a.enr.uname, fin: a.enr.fin, login: a.enr.login, pass: decPw(a.enr.pwe), dirName: D ? D.name : '', years: D ? D.years : 0 }; }
    else if (a.st === 'done') o.app.wait = true;
    if (a.st === 'run' && a.ex) o.exam = { left: Math.max(0, a.ex.t0 + A.mins * 6e4 - Date.now()), qs: a.ex.qs.map(q => ({ s: q.s, q: EX.BANK[q.s][q.i][0], o: q.p.map(k => EX.BANK[q.s][q.i][1][k]) })) };
  }
  return o;
}
const examPick = (sn, n) => { const L = EX.BANK[sn], idx = [...Array(L.length).keys()], hard = shuf(idx.filter(i => i >= EX.EASY_N)), easy = shuf(idx.filter(i => i < EX.EASY_N)); return [...hard, ...easy].slice(0, n); };   // imtihon: avval qiyin savollar
const shuf = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function admStart(a, dir) {
  const D = dirOf(dir || a.dir); if (!D) return 'Yo‘nalishni tanlang';
  a.dir = D.id; a.ex = { t0: Date.now(), qs: [] };
  D.sub.forEach(sn => examPick(sn, 10).forEach(i => a.ex.qs.push({ s: sn, i, p: shuf([0, 1, 2, 3]) })));
  a.st = 'run'; a.startAt = Date.now(); return '';
}
function admUser(u, url, b, res) {   // maktab o'quvchisi yoki tashqi abituriyent: yo'nalish, imtihon boshlash va topshirish
  const bad = m => send(res, 400, { error: m }), A = REG.adm, a = admApp(u, true);
  const out = () => send(res, 200, { ok: 1, adm: admPub(u, a) });
  if (!a) return bad(A.open ? 'Siz bu qabulda ro‘yxatda emassiz' : 'Qabul yopiq');
  const pickUD = () => { const un = S(b.univ, 20) || a.univ, dn = S(b.dir, 20) || a.dir, D = dirOf(dn), U = univList().find(x => x.id === un);
    if (!U) return univList().length ? 'Universitetni tanlang' : 'Hozircha universitet ochilmagan'; if (!D || D.track !== U.track) return 'Yo‘nalishni tanlang (universitetga mos)'; a.univ = U.id; a.dir = D.id; return ''; };
  if (url === '/api/adm/cert') {
    if (a.st === 'done' || a.pubd) return bad('Imtihon topshirilgan'); const cid = S(b.cid, 30).trim().toUpperCase();
    if (!cid) { delete a.certId; saveReg(); return out(); }
    const c = REG.cert.certs.find(x => x.id === cid); if (!c) return bad('Bunday ID li sertifikat topilmadi'); if (certSt(c) !== 'valid') return bad('Sertifikat amal qilmaydi');
    a.certId = c.id; saveReg(); return out();
  }
  if (url === '/api/adm/dir') { if (a.st !== 'new') return bad('Imtihon boshlangan'); const er = pickUD(); if (er) return bad(er); saveReg(); return out(); }
  if (url === '/api/adm/start') {
    if (!A.open) return bad('Qabul yopiq'); if (a.st === 'run') return out(); if (a.st !== 'new') return bad('Siz imtihon topshirib bo‘lgansiz (bir marta)');
    const e1 = pickUD(); if (e1) return bad(e1); const er = admStart(a, a.dir); if (er) return bad(er); saveReg(); return out();
  }
  if (url === '/api/adm/submit') {
    if (a.st !== 'run' || !a.ex) return bad('Imtihon boshlanmagan yoki tugagan');
    const late = Date.now() > a.ex.t0 + A.mins * 6e4 + 9e4, ans = Array.isArray(b.ans) ? b.ans.slice(0, 40).map(x => Math.round(+x)) : [];
    admGrade(a, late ? [] : ans); saveReg(); return out();
  }
  return bad('Topilmadi');
}
function admApply(req, res, b) {   // login oynasidan: tashqi abituriyent ariza topshiradi, vaqtincha profil (login/parol) oladi
  const ip = clientIp(req), key = 'ad|' + ip, bad = m => send(res, 400, { error: m }), A = REG.adm;
  const t = tries.get(key) || { n: 0, at: Date.now() + 36e5 }; if (Date.now() > t.at) { t.n = 0; t.at = Date.now() + 36e5; }
  if (t.n >= 6) return send(res, 429, { error: 'Juda ko‘p ariza. Bir soatdan so‘ng urinib ko‘ring' });
  if (b.website) return send(res, 200, { ok: 1 });
  if (!A.open) return bad('Universitetga qabul hozir yopiq');
  const name = S(b.name, 80).trim(), contact = S(b.contact, 80).trim(), school = S(b.school, 80).trim(), dir = S(b.dir, 20), birth = normBd(b.birth), univ = S(b.univ, 20), U = univList().find(x => x.id === univ), D = dirOf(dir);
  if (name.length < 3) return bad('Ism-familiyangizni yozing'); if (contact.length < 5) return bad('Telefon raqamingizni yozing');
  if (!birth) return bad('Tug‘ilgan kuningizni kiriting'); const ag = ageOf(birth); if (ag < 16 || ag > 70) return bad('Tug‘ilgan kun noto‘g‘ri yoki yosh universitetga topshirish uchun mos emas');
  if (!b.grad) return bad('Universitetga faqat maktabni bitirganlar topshiradi. Maktabni bitirgach qayta urinib ko‘ring');
  if (!U) return bad(univList().length ? 'Universitetni tanlang' : 'Hozircha universitet ochilmagan'); if (!D || D.track !== U.track) return bad('Yo‘nalishni tanlang');
  t.n++; tries.set(key, t);
  const cr = genCreds(name), gid = 'g' + crypto.randomBytes(5).toString('hex');
  REG.guests.push(Object.assign({ id: gid, role: 'guest', abit: true, active: true, name, contact, school, birth, login: cr.login, pwe: encPw(cr.pass), created: today() }, hp(cr.pass)));
  A.apps.push({ id: 'a' + crypto.randomBytes(5).toString('hex'), who: 'g:' + gid, kind: 'ext', season: A.season, name, school, contact, birth, dir, univ: U.id, st: 'new', at: today() });
  saveReg(); return send(res, 200, { ok: 1, login: cr.login, pass: cr.pass });
}
function admEnrol(a, univ) {   // grant/kontrakt: universitet bazasida talaba hisobi ochiladi (yangi login/parol)
  const prev = CUR, D = dirOf(a.dir); useSchool(univ.id);
  const cl = db.classes.find(c => c.dir === D.id && c.course === 1), cr = genCreds(a.name, false);
  const nu = { id: 'u' + crypto.randomBytes(5).toString('hex'), name: a.name, login: cr.login, role: 'student', active: true, cid: cl ? cl.id : '', grp: {}, dir: D.id, course: 1, fin: a.status, score: a.score, fee: a.status === 'contract' ? (REG.adm.fees[D.track] || {}).contract || 0 : 0, stip: (REG.adm.fees[D.track] || {})[a.status === 'grant' ? 'stipG' : 'stipC'] || 0, fromSchool: a.school || '', since: today(), plan: 'unl', lim: addDaysS(today(), 3650) };
  setPw(nu, cr.pass); db.users.push(nu); save();
  a.enr = { uid: nu.id, univ: univ.id, uname: univ.name, fin: a.status, fee: nu.fee, stip: nu.stip, login: cr.login, pwe: encPw(cr.pass) };
  useSchool(prev);
}
function admPublish(track) {
  const A = REG.adm, n = { grant: 0, contract: 0, fail: 0, wait: 0, noUniv: 0 };
  for (const a of A.apps) {
    if (a.pubd || a.season !== A.season) continue; if (admExpired(a)) admGrade(a, []);
    const D = dirOf(a.dir); if (track && D && D.track !== track) continue;
    if (a.st === 'run') { n.wait++; continue; }
    if (a.st === 'new' && A.open) { n.wait++; continue; }
    if (a.st === 'new') { a.status = 'fail'; a.score = 0; a.absent = true; a.pubd = today(); n.fail++; continue; }
    const t = A.thr[D.track], st = a.score >= t.grant ? 'grant' : a.score >= t.contract ? 'contract' : 'fail';
    if (st !== 'fail') {
      const ok1 = x => x && x.type === 'univ' && x.active !== false && x.track === D.track && DBS[x.id], univ = [REG.list.find(x => x.id === a.univ), REG.list.find(x => x.id === A.target[D.track])].find(ok1) || univList().find(x => x.track === D.track);
      if (!univ) { n.noUniv++; continue; }
      a.status = st; admEnrol(a, univ);
    } else a.status = 'fail';
    a.pubd = today(); n[st]++;
  }
  saveReg(); return n;
}
function admSuper() {
  const A = REG.adm, cur = A.apps.filter(x => x.season === A.season), by = f => cur.filter(f).length;
  return { open: !!A.open, fees: A.fees, examAt: A.examAt || '', season: A.season, mins: A.mins, thr: A.thr, target: A.target, tracks: EX.TRACKS, dirs: EX.DIRS.map(x => ({ id: x.id, track: x.track, name: x.name, years: x.years, sub: x.sub })),
    univs: univList().map(x => ({ id: x.id, name: x.name, track: x.track })),
    kgs: REG.list.filter(x => x.type === 'kg').map(x => ({ id: x.id, name: x.name, apps: REG.kg.apps.filter(a => a.kg === x.id && a.st === 'new').length })), sadm: REG.sadm.length,
    stats: { total: cur.length, school: by(x => x.kind === 'sch'), ext: by(x => x.kind === 'ext'), taken: by(x => x.st === 'done'), running: by(x => x.st === 'run'), pub: by(x => x.pubd), grant: by(x => x.status === 'grant'), contract: by(x => x.status === 'contract'), fail: by(x => x.status === 'fail') },
    apps: cur.slice(-400).reverse().map(x => ({ id: x.id, name: x.name, school: x.school || '', kind: x.kind, dir: x.dir, st: x.st, score: x.st === 'done' || x.pubd ? x.score : null, status: x.status || '' })) };
}
function gradFinish(u) {   // bitiruv testidan o'tdi: diplom beriladi, talaba bitiruvchiga aylanadi
  const D = dirOf(u.dir), ds = today(); u.grad = ds; u.gradFrom = D ? D.name : '';
  u.dipl = { dir: D ? D.name : '', univ: db.cfg.school || schName(CUR), date: ds, no: 'D-' + ds.slice(0, 4) + '-' + crypto.randomBytes(3).toString('hex').toUpperCase(), fin: u.fin || '' }; delete u.gradPend; delete u.gx;
  if (!db.docs.some(d => d.no === u.dipl.no)) db.docs.push({ id: 'dc' + crypto.randomBytes(5).toString('hex'), kind: 'diploma', rid: u.id, name: u.name, cls: '', birth: u.birth || '', title: u.dipl.dir, reason: 'Bitiruv testidan muvaffaqiyatli o‘tdi', degree: 0, date: ds, no: u.dipl.no, signer: '', by: 'test' });
  const oc = db.classes.find(k => k.id === u.cid); if (oc && oc.pres === u.id) oc.pres = ''; u.cid = ''; u.active = false;
  if (D && D.track === 'ped') { u.role = 'teacher'; u.mv = true; u.subs = u.subs || []; u.spec = D.name; delete u.grp; REG.tr.push({ id: trNew(), kind: 'tmv', from: CUR, to: '', sid: u.id, sname: u.name, st: 'free', freeAt: ds, at: ds, by: 'Universitet' }); }
}
const gradPassOf = () => { const p = Math.round(+REG.adm.gradPass); return p >= 1 && p <= 100 ? p : 60; };
function gradGrade(u, ans) {
  const x = u.gx; if (!x || !x.qs) return; const res = {}, cnt = {};
  x.qs.forEach(q => cnt[q.s] = (cnt[q.s] || 0) + 1);
  x.qs.forEach((q, k) => { const pick = ans && ans[k] >= 0 && ans[k] < 4 ? q.p[ans[k]] : -1; res[q.s] = (res[q.s] || 0) + (pick === EX.BANK[q.s][q.i][2] ? 100 / cnt[q.s] : 0); });
  const ks = Object.keys(res); for (const k in res) res[k] = Math.round(res[k]);
  const score = Math.round(ks.reduce((t, k) => t + res[k], 0) / (ks.length || 1)), pass = score >= gradPassOf();
  u.gx = { st: 'done', score, pass, at: today(), doneAt: Date.now(), res }; if (pass) { gradFinish(u); u.gx = { st: 'done', score, pass: true, at: today(), res }; }
  save();
}
function gradUser(u, url, b, res) {   // universitet talabasi: bitiruv testi (o'tsa diplom avtomatik beriladi)
  const bad = m => send(res, 400, { error: m }), D = dirOf(u.dir), mins = REG.adm.mins || 60, RT = +process.env.GRAD_RETAKE_DAYS > 0 ? +process.env.GRAD_RETAKE_DAYS : 3;
  if (u.gx && u.gx.st === 'run' && Date.now() > u.gx.t0 + mins * 6e4 + 9e4) gradGrade(u, []);
  const info = () => { const x = u.gx || {}; const o = { pass: gradPassOf(), mins, dir: D ? D.name : '', subs: D ? D.sub : [], last: x.st === 'done' ? { score: x.score, pass: x.pass, at: x.at } : null, retakeAt: x.st === 'done' && !x.pass ? new Date(x.doneAt + RT * 864e5).toISOString().slice(0, 10) : '', done: !!u.dipl, dno: u.dipl ? u.dipl.no : '' };
    if (x.st === 'run') o.run = { id: String(x.t0), left: Math.max(0, x.t0 + mins * 6e4 - Date.now()), qs: x.qs.map(q => ({ s: q.s, q: EX.BANK[q.s][q.i][0], o: q.p.map(k => EX.BANK[q.s][q.i][1][k]) })) }; return o; };
  if (url === '/api/grad/info') return send(res, 200, info());
  if (!u.gradPend) return bad('Sizga bitiruv testi ochilmagan');
  if (url === '/api/grad/start') {
    if (u.gx && u.gx.st === 'run') return send(res, 200, info()); if (!D) return bad('Yo‘nalish topilmadi');
    if (u.gx && u.gx.st === 'done' && !u.gx.pass && Date.now() < u.gx.doneAt + RT * 864e5) return bad('Qayta topshirish ' + new Date(u.gx.doneAt + RT * 864e5).toISOString().slice(0, 10) + ' dan keyin mumkin');
    const qs = []; D.sub.forEach(sn => examPick(sn, 10).forEach(i => qs.push({ s: sn, i, p: shuf([0, 1, 2, 3]) })));
    u.gx = { st: 'run', t0: Date.now(), qs }; save(); return send(res, 200, info());
  }
  if (url === '/api/grad/submit') {
    if (!u.gx || u.gx.st !== 'run') return bad('Test boshlanmagan yoki tugagan');
    const late = Date.now() > u.gx.t0 + mins * 6e4 + 9e4, ans = Array.isArray(b.ans) ? b.ans.slice(0, 200).map(v => Math.round(+v)) : [];
    gradGrade(u, late ? [] : ans); return send(res, 200, Object.assign(info(), { result: { score: u.gx.score, pass: !!u.gx.pass } }));
  }
  return bad('Topilmadi');
}
function promoteUniv(manual) {   // db = universitet: kursdan kursga; oxirgi kursdan so'ng diplom. O'qituvchilik bitiruvchilari ochiq bazaga chiqadi
  const y = db.cfg.year || (db.cfg.year = {}), ds = today(); let up = 0, grad = 0, rel = 0;
  db.users.forEach(u => {
    if (u.role !== 'student' || !u.dir || u.moved || !u.active) return;
    const D = dirOf(u.dir), yrs = D ? D.years : 4;
    if ((u.course || 1) >= yrs) {
      if (!u.gradPend) { u.gradPend = ds; grad++; }   // oxirgi kurs: diplom bitiruv testidan o'tgach beriladi
    } else { u.course = (u.course || 1) + 1; const c = db.classes.find(k => k.dir === u.dir && k.course === u.course); if (c) u.cid = c.id; up++; }
  });
  y.n = (y.n || 0) + 1; y.start = Date.now(); y.log = (y.log || []).concat({ at: Date.now(), up, grad, rel, manual: !!manual }).slice(-12);
  save(); saveReg(); return { up, grad, rel };
}
function makeUniv(name, track, dname, lg, pw) {
  let id; do { id = 's' + crypto.randomBytes(4).toString('hex'); } while (DBS[id]);
  DBS[id] = initDb(lg, pw, dname, name); useSchool(id); fixCfg(); seedHol(); seedTalim();
  db.classes = []; db.univ = { track };
  EX.DIRS.filter(x => x.track === track).forEach(D => { for (let c = 1; c <= D.years; c++) db.classes.push({ id: 'c' + D.id + c, name: c + '-kurs ' + D.name, dir: D.id, course: c }); });
  db.cfg.year = { len: 1, unit: 'y', auto: false, start: ACAD0, last: 12 };
  ensureFuture(); autoTopics(); save();
  REG.list.push({ id, name, type: 'univ', track, active: true, fee: 0, paidUntil: '', payments: [], created: today() }); saveReg();
  return id;
}

/* ===== BOG'CHA (maktabgacha ta'lim): ariza hujjatlar bilan, yosh guruhlari, bitiruvchi maktabga topshiradi ===== */
const KG_GROUPS = { 2: 'Chaqaloqlar (2 yosh)', 3: 'Kichik guruh (3 yosh)', 4: 'O‘rta guruh (4 yosh)', 5: 'Katta guruh (5 yosh)', 6: 'Tayyorlov guruhi (6 yosh)' };
const kgName = id => (REG.list.find(x => x.id === id) || {}).name || '';
function kgAppsFor(id) { return REG.kg.apps.filter(a => a.kg === id).slice(-200).reverse().map(a => ({ id: a.id, child: a.child, birth: a.birth, age: a.age, parent: a.parent, phone: a.phone, cert: a.cert, docs: a.docs, st: a.st, at: a.at, note: a.note || '' })); }
function kgApply(req, res, b) {
  const ip = clientIp(req), key = 'kg|' + ip, bad = m => send(res, 400, { error: m });
  const t = tries.get(key) || { n: 0, at: Date.now() + 36e5 }; if (Date.now() > t.at) { t.n = 0; t.at = Date.now() + 36e5; }
  if (t.n >= 6) return send(res, 429, { error: 'Juda ko‘p ariza. Bir soatdan so‘ng urinib ko‘ring' });
  if (b.website) return send(res, 200, { ok: 1 });
  const kg = REG.list.find(x => x.id === S(b.kg, 20) && x.type === 'kg' && x.active !== false), child = S(b.child, 80).trim(), parent = S(b.parent, 80).trim(), phone = S(b.phone, 40).trim(), cert = S(b.cert, 30).trim(), birth = normBd(b.birth), d = b.docs || {};
  if (!kg) return bad('Bog‘chani tanlang'); if (child.length < 3) return bad('Bola ism-familiyasini yozing'); if (parent.length < 3) return bad('Ota-ona ism-familiyasini yozing'); if (phone.length < 7) return bad('Telefon raqamni yozing');
  if (!birth) return bad('Bolaning tug‘ilgan kunini kiriting'); const ag = ageOf(birth); if (ag < 2) return bad('Bog‘chaga 2 yoshdan qabul qilinadi'); if (ag > 6) return bad('Bola bog‘cha yoshidan katta (maktabga topshiriladi)');
  if (cert.length < 5) return bad('Tug‘ilganlik haqidagi guvohnoma raqamini yozing'); if (!d.med || !d.vac || !d.pass) return bad('Barcha hujjatlar (tibbiy ma’lumotnoma, emlash kartasi, ota-ona pasporti) tayyor bo‘lishi kerak');
  t.n++; tries.set(key, t);
  const cr = genCreds(parent), gid = 'g' + crypto.randomBytes(5).toString('hex');
  REG.guests.push(Object.assign({ id: gid, role: 'guest', kgapp: true, active: true, name: parent, contact: phone, school: kg.name, login: cr.login, pwe: encPw(cr.pass), created: today() }, hp(cr.pass)));
  REG.kg.apps.push({ id: 'k' + crypto.randomBytes(5).toString('hex'), who: 'g:' + gid, kg: kg.id, child, birth, age: ag, parent, phone, cert, docs: { med: 1, vac: 1, pass: 1 }, st: 'new', at: today() });
  saveReg(); return send(res, 200, { ok: 1, login: cr.login, pass: cr.pass });
}
function kgGuestView(g) {
  const a = REG.kg.apps.find(x => x.who === 'g:' + g.id); if (!a) return null;
  const o = { id: a.id, kgName: kgName(a.kg), child: a.child, birth: a.birth, st: a.st, note: a.note || '' };
  if (a.enr) o.enr = { login: a.enr.login, pass: decPw(a.enr.pwe), group: a.enr.group, kgName: kgName(a.kg) };
  return o;
}
function kgDecide(u, b, res) {   // bog'cha direktori hujjatlarni ko'rib chiqadi: qabul yoki rad
  const a = REG.kg.apps.find(x => x.id === S(b.id, 20) && x.kg === CUR), bad = m => send(res, 400, { error: m });
  if (!a) return bad('Ariza topilmadi'); if (a.st !== 'new') return bad('Ariza ko‘rib chiqilgan');
  if (!b.ok) { a.st = 'no'; a.note = S(b.note, 200).trim() || 'Hujjatlar to‘liq emas'; saveReg(); return send(res, 200, { ok: 1, kgapps: kgAppsFor(CUR) }); }
  const age = Math.min(6, Math.max(2, ageOf(a.birth))), cl = db.classes.find(c => c.age === age) || db.classes[0];
  const cr = genCreds(a.child, false), nu = { id: 'u' + crypto.randomBytes(5).toString('hex'), name: a.child, login: cr.login, role: 'student', active: true, cid: cl ? cl.id : '', grp: {}, birth: a.birth, parent: a.parent, phone: a.phone, since: today(), plan: 'unl', lim: addDaysS(today(), 3650) };
  setPw(nu, cr.pass); db.users.push(nu); a.st = 'ok'; a.note = ''; a.enr = { uid: nu.id, login: cr.login, pwe: encPw(cr.pass), group: cl ? cl.name : '' }; save(); saveReg();
  return send(res, 200, { ok: 1, kgapps: kgAppsFor(CUR) });
}
function promoteKg(manual) {   // db = bog'cha: guruhdan guruhga, oxirgi guruhdan so'ng bitiradi va maktabga topshirish huquqi ochiladi
  const y = db.cfg.year || (db.cfg.year = {}), ds = today(); let up = 0, grad = 0;
  db.users.forEach(u => {
    if (u.role !== 'student' || u.moved || !u.active) return;
    const c = db.classes.find(k => k.id === u.cid), age = c ? c.age : 2;
    if (age >= 6) { u.grad = ds; u.gradFrom = 'Bog‘cha'; u.cid = ''; u.active = false; grad++; }
    else { const n = db.classes.find(k => k.age === age + 1); if (n) { u.cid = n.id; up++; } }
  });
  y.n = (y.n || 0) + 1; y.start = Date.now(); y.log = (y.log || []).concat({ at: Date.now(), up, grad, manual: !!manual }).slice(-12);
  save(); return { up, grad };
}
function makeKg(name, dname, lg, pw) {
  let id; do { id = 's' + crypto.randomBytes(4).toString('hex'); } while (DBS[id]);
  DBS[id] = initDb(lg, pw, dname, name); useSchool(id); fixCfg(); seedHol(); seedTalim();
  db.classes = []; db.kg = { v: 1 };
  Object.keys(KG_GROUPS).forEach(a => db.classes.push({ id: 'ckg' + a, name: KG_GROUPS[a], age: +a }));
  db.cfg.year = { len: 1, unit: 'y', auto: false, start: ACAD0, last: 12 };
  ensureFuture(); autoTopics(); save();
  REG.list.push({ id, name, type: 'kg', active: true, fee: 0, paidUntil: '', payments: [], created: today() }); saveReg();
  return id;
}
function sadmPub(u) {   // bog'cha bitiruvchisi: qaysi maktabga topshirish
  const a = REG.sadm.filter(x => x.who === CUR + ':' + u.id).pop(), o = { schools: REG.list.filter(x => !x.type && x.active !== false && DBS[x.id]).map(x => ({ id: x.id, name: x.name })) };
  if (a) o.app = { id: a.id, school: schName(a.school), st: a.st, note: a.note || '', enr: a.enr ? { login: a.enr.login, pass: decPw(a.enr.pwe), cname: a.enr.cname, school: schName(a.school) } : null };
  return o;
}
function sadmUser(u, url, b, res) {   // bitiruvchi maktab tanlaydi va topshiradi
  const bad = m => send(res, 400, { error: m });
  if (!db.kg || u.role !== 'student' || !u.grad) return bad('Bu amal faqat bog‘cha bitiruvchilari uchun');
  if (url !== '/api/sadm/apply') return bad('Topilmadi');
  const last = REG.sadm.filter(x => x.who === CUR + ':' + u.id).pop(); if (last && last.st !== 'no') return bad('Arizangiz allaqachon yuborilgan');
  const sc = REG.list.find(x => x.id === S(b.school, 20) && !x.type && x.active !== false && DBS[x.id]); if (!sc) return bad('Maktabni tanlang');
  REG.sadm.push({ id: 's' + crypto.randomBytes(5).toString('hex'), who: CUR + ':' + u.id, name: u.name, birth: u.birth || '', fromKg: db.cfg.school || schName(CUR), school: sc.id, st: 'new', at: today() });
  saveReg(); return send(res, 200, { ok: 1, sadm: sadmPub(u) });
}
function enterAcc(u, res, b) {   // "Men akkauntimga kirdim": vaqtinchalik profildan yangi hisobga avtomatik o'tish
  let tgt = null;
  const a = admApp(u, false); if (a && a.enr && DBS[a.enr.univ]) tgt = { uid: a.enr.uid, sid: a.enr.univ };
  if (!tgt && u.role === 'guest') { const k = REG.kg.apps.find(x => x.who === 'g:' + u.id && x.enr); if (k && DBS[k.kg]) tgt = { uid: k.enr.uid, sid: k.kg }; }
  if (!tgt && u.role === 'student') { const q = REG.sadm.filter(x => x.who === CUR + ':' + u.id && x.enr).pop(); if (q && DBS[q.school]) tgt = { uid: q.enr.uid, sid: q.school }; }
  if (!tgt) { const who = certWho(u); for (const c of REG.cert.certs) { if (c.who !== who) continue; const x = (c.acc || []).filter(k => DBS[k.sid] && (!b || !b.sid || k.sid === b.sid)).pop(); if (x) { tgt = { uid: x.uid, sid: x.sid }; break; } } }
  if (!tgt) return send(res, 400, { error: 'Yangi hisob hali ochilmagan. Natija e\u2018lon qilinishini kuting' });
  const d = DBS[tgt.sid], x = d.users.find(k => k.id === tgt.uid); if (!x) return send(res, 400, { error: 'Hisob topilmadi' });
  return send(res, 200, { ok: 1, token: mk(x.id, tgt.sid), school: schName(tgt.sid) });
}
function sadmDecide(u, b, res) {   // maktab direktori 1-sinfga arizani ko'radi: qabul (yangi login/parol) yoki rad
  const bad = m => send(res, 400, { error: m }), a = REG.sadm.find(x => x.id === S(b.id, 20) && x.school === CUR);
  if (!a) return bad('Ariza topilmadi'); if (a.st !== 'new') return bad('Ariza ko‘rib chiqilgan');
  const save1 = () => { saveReg(); return send(res, 200, { ok: 1 }); };
  if (!b.ok) { a.st = 'no'; a.note = S(b.note, 200).trim() || 'Qabul qilinmadi'; return save1(); }
  const cl = db.classes.find(c => c.id === S(b.cid, 30)) || db.classes.find(c => { const g = gradeOf(c.name); return g && g.n === 1; }); if (!cl) return bad('1-sinf topilmadi. Avval sinf yarating');
  const cr = genCreds(a.name, false), nu = { id: 'u' + crypto.randomBytes(5).toString('hex'), name: a.name, login: cr.login, role: 'student', active: true, cid: cl.id, grp: {}, fromSchool: a.fromKg };
  if (a.birth) nu.birth = a.birth; setPw(nu, cr.pass); db.users.push(nu); save();
  a.st = 'ok'; a.enr = { uid: nu.id, login: cr.login, pwe: encPw(cr.pass), cname: cl.name }; return save1();
}
/* ===== SERTIFIKATLAR (o'qituvchilik sertifikati: imtihon -> sertifikat -> ta'lim boshqaruvchisi orqali qabul) ===== */
function pidOf(g) { if (!g.pid) { let p; do { p = 'K-'; for (let i = 0; i < 8; i++) p += crypto.randomInt(10); } while ((REG.guests || []).some(x => x.pid === p)); g.pid = p; saveReg(); } return g.pid; }
function certBonus(cid) { const c = cid && REG.cert.certs.find(x => x.id === cid); if (!c || certSt(c) !== 'valid') return 0; const T = REG.cert.types.find(x => x.id === c.tid); return (T && T.bonus) || 0; }
/* ===== BANK KARTALARI (server ichidagi ichki hisob: foydalanuvchi kartalari, o'tkazma, komissiya, kontrakt to'lovi) ===== */
const bankFmt = n => String(n).replace(/(\d{4})(?=\d)/g, '$1 ');
const BK = { n1: ['kundalikn1', '201303'], s: ['kundaliks', '201500'], cb: ['kundalikcb', '201900'], m: ['kundalikm', '201001'], f: ['kundalikf', '201002'], sc: ['kundaliksch', '201100'] };
function bankNum(pre) { let n; do { n = pre || '99'; while (n.length < 16) n += crypto.randomInt(10); } while (REG.bank.cards.some(c => c.num === n)); return n; }
function bankExpNew() { const d = new Date(Date.now()); d.setUTCFullYear(d.getUTCFullYear() + 4); return d.toISOString().slice(0, 7); }
const bankExpOf = c => c.exp || (String(+String(c.at || today()).slice(0, 4) + 4) + String(c.at || today()).slice(4, 7));
const bankExpSys = c => c.owner === 'sup' || c.owner === 'supfee' || String(c.owner || '').startsWith('sch:');
const bankExpired = c => !bankExpSys(c) && bankExpOf(c) < today().slice(0, 7);
const bankExpFmt = c => { const e = bankExpOf(c); return e.slice(5, 7) + '/' + e.slice(2, 4); };
const bankBad = c => c.ufz ? 'Karta egasi tomonidan muzlatilgan' : c.frozen ? 'Karta bank tomonidan muzlatilgan' : bankExpired(c) ? 'Karta muddati tugagan (' + bankExpFmt(c) + '). MyID beruvchiga murojaat qiling' : '';
function bankMk(owner, name, idl, label, kind, parent) { kind = BK[kind] ? kind : 'n1'; return { id: 'bk' + crypto.randomBytes(5).toString('hex'), num: bankNum(BK[kind][1]), owner, name, idl, label, kind, parent: parent || '', bal: 0, at: today(), frozen: false, closed: false, exp: bankExpNew() }; }
function bankInit() {
  if (!REG.bank || typeof REG.bank !== 'object') REG.bank = {}; const B = REG.bank;
  if (!Array.isArray(B.cards)) B.cards = []; if (!Array.isArray(B.tx)) B.tx = [];
  if (!B.cfg || typeof B.cfg !== 'object') B.cfg = { feeBp: 100, contact: '', min: 1000 }; if (B.cfg.cbBp === undefined) B.cfg.cbBp = 20;
  if (!B.cards.some(c => c.owner === 'sup')) B.cards.push(bankMk('sup', 'Katta admin', '', 'Asosiy karta', 'm'));
  if (!B.cards.some(c => c.owner === 'supfee')) B.cards.push(bankMk('supfee', 'Katta admin', '', 'Komissiya kartasi', 'f'));
  if (!B.seeded) { const sc = B.cards.find(c => c.owner === 'sup'); sc.bal += 1e10; B.seeded = 1; bankTx({ t: 'topup', from: 'bank', to: sc.id, amt: 1e10, fee: 0, note: 'Boshlang‘ich zahira' }); }
}
const bankSupC = () => REG.bank.cards.find(c => c.owner === 'sup');
const bankFeeC = () => REG.bank.cards.find(c => c.owner === 'supfee');
const bankSys = c => c.owner === 'sup' || c.owner === 'supfee';
function bankTx(o) { const B = REG.bank; B.tx.push(Object.assign({ id: 'tx' + crypto.randomBytes(5).toString('hex'), at: new Date(now()).toISOString() }, o)); if (B.tx.length > 20000) B.tx.splice(0, B.tx.length - 20000); }

function schCard(sid) {   // maktab / bog'cha / universitet kartasi: to'lovlar shu kartaga tushadi, maoshlar shu kartadan to'lanadi
  const B = REG.bank, o = 'sch:' + sid; let c = B.cards.find(x => x.owner === o && !x.closed);
  if (!c) { const sc = REG.list.find(x => x.id === sid); c = bankMk(o, (sc && sc.name) || sid, '', 'Kontrakt kartasi', 'sc'); B.cards.push(c); }
  return c;
}
function bankPay(from, to, amt, type, note, who, cut) {   // to'lov: komissiya to'lov summasidan ushlab qolinadi, to'lovchiga keshbek qaytadi
  const B = REG.bank, fee = cut ? Math.ceil(amt * B.cfg.feeBp / 10000) : 0, fc = bankFeeC();
  from.bal -= amt + fee; to.bal += amt; if (fee) fc.bal += fee;
  bankTx({ t: type, from: from.id, to: to.id, amt, fee, note, who });
  if (fee) bankTx({ t: 'fee', from: from.id, to: fc.id, amt: fee, fee: 0, note: 'Komissiya' });
  if ((from.kind || 'n1') !== 'cb') {
    const cb = Math.floor(amt * (B.cfg.cbBp || 0) / 10000), cc = B.cards.find(c => c.owner === from.owner && !c.closed && c.kind === 'cb' && c.parent === from.id) || B.cards.find(c => c.owner === from.owner && !c.closed && c.kind === 'cb'), src = fc.bal >= cb ? fc : bankSupC();
    if (cb > 0 && cc && src.bal >= cb) { src.bal -= cb; cc.bal += cb; bankTx({ t: 'cashback', from: src.id, to: cc.id, amt: cb, fee: 0, note: 'Keshbek' }); }
  }
  return fee;
}
function bankEnsureTeachers(sid) {   // barcha o'qituvchilarga avtomatik karta (asosiy + keshbek) ochiladi
  if (!DBS[sid]) return 0; const prev = CUR; useSchool(sid); let n = 0;
  try { db.users.forEach(x => { if (x.role !== 'teacher' || x.active === false || x.moved || x.sup) return; const who = CUR + ':' + x.id; const mr = myidOf(x); if (!myidOk(mr)) return; if (REG.bank.cards.some(c => c.owner === who && !c.closed && (c.kind || 'n1') !== 'cb')) return;
    const m = bankMk(who, x.name, mr.no, 'Maosh kartasi', 'n1'); REG.bank.cards.push(m); REG.bank.cards.push(bankMk(who, x.name, mr.no, 'Keshbek', 'cb', m.id)); n++; }); } finally { useSchool(prev); }
  if (n) saveReg(); return n;
}
function payrollRun(sid, month) {   // o'qituvchilar maoshi: haftalik soat x soat narxi, maktab kartasidan xodim kartasiga
  const prev = CUR, r = { paid: 0, sum: 0, noCard: 0, short: 0 }; if (!DBS[sid]) return r; bankEnsureTeachers(sid); useSchool(sid);
  try {
    const sch = schCard(sid), ref = payRef(month), rate = RATE();
    db.users.filter(x => EMP.includes(x.role) && x.active !== false && !x.moved && !x.sup).forEach(x => {
      const hrs = weekHours(x.id, ref); if (!(hrs > 0)) return;
      let p = db.pay.find(k => k.uid === x.id && k.month === month); if (p && p.paid) return;
      const amt = hrs * rate, tc = REG.bank.cards.find(c => c.owner === CUR + ':' + x.id && !c.closed && !c.frozen && !bankExpired(c) && (c.kind || 'n1') !== 'cb');
      if (!tc) { r.noCard++; return; } if (sch.bal < amt) { r.short++; return; }
      sch.bal -= amt; tc.bal += amt; bankTx({ t: 'salary', from: sch.id, to: tc.id, amt, fee: 0, note: 'Maosh ' + month + ' (' + hrs + ' soat)' });
      if (!p) { p = { id: 'py' + crypto.randomBytes(5).toString('hex'), uid: x.id, month, note: '' }; db.pay.push(p); }
      Object.assign(p, { amount: amt, hours: hrs, rate, paid: true, date: today(), note: 'Kartaga avtomatik to‘landi' }); r.paid++; r.sum += amt;
    });
    if (r.paid) { save(); saveReg(); }
  } finally { useSchool(prev); }
  return r;
}
function stipRun(sid, month) {   // stipendiyalar: kontrakt (maktab/universitet) kartasidan talabalarning asosiy kartasiga, oyiga bir marta
  const prev = CUR, r = { paid: 0, sum: 0, noCard: 0, short: 0, done: 0 }; if (!DBS[sid]) return r; useSchool(sid);
  try {
    const sch = schCard(sid), B = REG.bank;
    db.users.filter(x => x.role === 'student' && x.active !== false && !x.moved && !x.sup && +x.stip > 0).forEach(x => {
      const amt = Math.round(+x.stip), note = 'Stipendiya ' + month, tc = B.cards.find(c => c.owner === CUR + ':' + x.id && !c.closed && !c.frozen && !c.ufz && !bankExpired(c) && (c.kind || 'n1') !== 'cb');
      if (tc && B.tx.some(t => t.t === 'stipend' && t.to === tc.id && t.note === note)) { r.done++; return; }
      if (!tc) { r.noCard++; return; } if (sch.bal < amt) { r.short++; return; }
      sch.bal -= amt; tc.bal += amt; bankTx({ t: 'stipend', from: sch.id, to: tc.id, amt, fee: 0, note }); r.paid++; r.sum += amt;
    });
    if (r.paid) saveReg();
  } finally { useSchool(prev); }
  return r;
}
function payrollTick() { REG.list.forEach(sc => { try { bankEnsureTeachers(sc.id); } catch (e) {} }); const d = new Date(now()), pm = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 7); REG.list.forEach(sc => { if (sc.active !== false) try { payrollRun(sc.id, pm); } catch (e) {} }); }
function certSubsAuto(sid, onlyUid) {   // sertifikat fanlari bo'yicha maktab fanlari avtomatik biriktiriladi
  const prev = CUR; if (!DBS[sid]) return 0; useSchool(sid); let n = 0;
  const nzs = t => String(t || '').toLowerCase().replace(/[‘’'`ʻʼ]/g, '').replace(/\s+/g, '');
  try {
    db.users.forEach(x => {
      if ((onlyUid && x.id !== onlyUid) || x.moved || !['teacher', 'student'].includes(x.role)) return;
      const cs = REG.cert.certs.filter(c => (c.who === CUR + ':' + x.id || (c.acc || []).some(k => k.sid === CUR && k.uid === x.id)) && certSt(c) === 'valid'); if (!cs.length) return;
      const names = new Set(); cs.forEach(c => { const T = REG.cert.types.find(t => t.id === c.tid); ((T && T.subs) || []).forEach(k => names.add(nzs(k))); });
      x.subs = x.subs || []; let add = 0;
      db.subjects.forEach(sb => { const k = nzs(sb.name); if (k && [...names].some(m => m === k || k.includes(m) || m.includes(k)) && !x.subs.includes(sb.id)) { x.subs.push(sb.id); add++; } });
      if (add) { n += add; if (x.role === 'student') { x.xr = x.xr || []; if (!x.xr.includes('teacher')) x.xr.push('teacher'); } }
    });
    if (n) save();
  } finally { useSchool(prev); }
  return n;
}
function bankMissing(u) {
  const m = [], r = myidOf(u), ok = myidOk(r); if (!u.name || u.name.length < 3) m.push('ism-familiya');
  if (!ok) m.push('MyID raqam (MyID oynasidan oling)');
  if (!phoneOf(u)) m.push('telefon raqam'); if (!normBd(u.birth) && !(ok && normBd(r.birth))) m.push('tug‘ilgan sana');
  return m;
}
const bankCardV = c => ({ exp: bankExpSys(c) ? '' : bankExpFmt(c), expired: bankExpired(c), id: c.id, kind: c.kind || 'n1', kname: BK[c.kind || 'n1'][0], parent: c.parent || '', num: bankFmt(c.num), label: c.label, bal: c.bal, at: c.at, frozen: !!c.frozen, ufz: !!c.ufz, name: c.name, idl: c.idl });
const bankTxV = (t, mine) => { const out = mine.has(t.from), fn = t.from === 'bank' ? 'Bank (to‘ldirish)' : (REG.bank.cards.find(c => c.id === t.from) || {}).name, tn = t.to === 'bank' ? 'Bank (yechish)' : (REG.bank.cards.find(c => c.id === t.to) || {}).name; return { id: t.id, at: t.at, t: t.t, dir: out ? 'out' : 'in', amt: t.amt, fee: out ? t.fee || 0 : 0, who: out ? tn || '' : fn || '', note: t.note || '' }; };
function bankResolve(q) {
  const B = REG.bank, s = S(q, 40).replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{16}$/.test(s)) return B.cards.find(c => c.num === s && !c.closed) || null;
  if (/^K\d{8}$/.test(s)) { const g = REG.guests.find(x => x.pid === 'K-' + s.slice(1)); return g ? B.cards.find(c => c.owner === 'g:' + g.id && !c.closed && !c.frozen) || null : null; }
  return null;
}
function bankUser(u, url, b, res) {
  const bad = m => send(res, 400, { error: m }), B = REG.bank, who = certWho(u), mine = () => B.cards.filter(c => c.owner === who && !c.closed), mains = () => mine().filter(c => (c.kind || 'n1') !== 'cb');
  if (u.role === 'teacher') bankEnsureTeachers(CUR);
  const idl = (myidOf(u) || {}).no || (u.role === 'guest' ? pidOf(u) : u.idno);
  if (!bankMissing(u).length) mains().forEach(m => { if (!B.cards.some(c => c.owner === who && !c.closed && c.kind === 'cb' && c.parent === m.id)) { B.cards.push(bankMk(who, u.name, idl, 'Keshbek', 'cb', m.id)); saveReg(); } });
  const plans = () => u.role !== 'guest' && REG.pricing.on ? { m3: REG.pricing.m3, m6: REG.pricing.m6, y1: REG.pricing.y1, until: u.lim || '' } : null;
  const out = () => { const ids = new Set(mine().map(c => c.id)), miss = bankMissing(u); let ct = null;
    if (u.role !== 'guest' && u.fin === 'contract' && u.fee > 0) { const paid = B.tx.filter(t => t.t === 'contract' && t.who === who).reduce((a, t) => a + t.amt, 0); ct = { fee: u.fee, paid, left: Math.max(0, u.fee - paid) }; }
    return send(res, 200, { complete: !miss.length, missing: miss, cards: mine().map(bankCardV), max: 2, maxAll: 4, cbPct: (B.cfg.cbBp || 0) / 100, plans: plans(), tx: B.tx.filter(t => t.t !== 'fee' && (ids.has(t.from) || ids.has(t.to))).slice(-40).reverse().map(t => bankTxV(t, ids)), feePct: B.cfg.feeBp / 100, min: B.cfg.min, contact: B.cfg.contact || '', contract: ct }); };
  if (url === '/api/bank/school') {   // direktor: maktab kartasi va maoshlarni to'lash
    if (u.role !== 'director') return bad('Faqat direktor'); const sc = schCard(CUR), month = /^\d{4}-\d{2}$/.test(S(b.month, 7)) ? S(b.month, 7) : today().slice(0, 7);
    if (b.act === 'stip') { const r = stipRun(CUR, month); saveReg(); return send(res, 200, { card: bankCardV(sc), r, tx: B.tx.filter(t => t.from === sc.id || t.to === sc.id).slice(-30).reverse().map(t => bankTxV(t, new Set([sc.id]))) }); }
    if (b.act === 'pay') { const r = payrollRun(CUR, month); saveReg(); return send(res, 200, { card: bankCardV(sc), r, tx: B.tx.filter(t => t.from === sc.id || t.to === sc.id).slice(-30).reverse().map(t => bankTxV(t, new Set([sc.id]))) }); }
    return send(res, 200, { card: bankCardV(sc), tx: B.tx.filter(t => t.t !== 'fee' && (t.from === sc.id || t.to === sc.id)).slice(-30).reverse().map(t => bankTxV(t, new Set([sc.id]))) });
  }
  if (url === '/api/bank/pub') return out();
  if (url === '/api/bank/open') {
    const miss = bankMissing(u); if (miss.length) return bad('Akkauntda ma’lumotlarni to‘ldiring: ' + miss.join(', '));
    if (mains().length >= 2) return bad('Bitta foydalanuvchi 2 ta asosiy karta ochadi (har biriga keshbek kartasi avtomatik beriladi, jami 4 ta)');
    const kind = b.kind === 's' ? 's' : 'n1', m = bankMk(who, u.name, idl, S(b.label, 30).trim() || BK[kind][0], kind); B.cards.push(m); B.cards.push(bankMk(who, u.name, idl, 'Keshbek', 'cb', m.id)); saveReg(); return out();
  }
  if (url === '/api/bank/freeze') return bad('Kartani egasi muzlata olmaydi. Muzlatishni faqat bank (katta admin yoki ID beruvchi) qiladi');
  if (url === '/api/bank/close') { const c = mine().find(x => x.id === S(b.id, 20)); if (!c) return bad('Karta topilmadi'); if (c.kind === 'cb') return bad('Keshbek kartasi asosiy karta bilan birga yopiladi'); if (c.ufz || c.frozen) return bad('Muzlatilgan kartani avval ochib oling');
    const cb = mine().find(x => x.kind === 'cb' && x.parent === c.id), tot = c.bal + (cb ? cb.bal : 0);
    if (tot > 0) { const to = mains().find(x => x.id !== c.id && !bankBad(x)); if (!to) return bad('Kartada mablag‘ bor, o‘tkazadigan boshqa faol karta yo‘q. Avval boshqa karta oching yoki pulni o‘tkazing'); const cbTo = mine().find(x => x.kind === 'cb' && x.parent === to.id);
      if (c.bal > 0) { bankTx({ t: 'transfer', from: c.id, to: to.id, amt: c.bal, fee: 0, note: 'Karta yopildi: qoldiq ko‘chirildi', who }); to.bal += c.bal; c.bal = 0; }
      if (cb && cb.bal > 0) { const tt = cbTo || to; bankTx({ t: 'transfer', from: cb.id, to: tt.id, amt: cb.bal, fee: 0, note: 'Keshbek kartasi yopildi', who }); tt.bal += cb.bal; cb.bal = 0; } }
    c.closed = true; if (cb) cb.closed = true; saveReg(); return out(); }
  const lim = (n, ms) => { const key = 'bk|' + who + '|' + n, t = tries.get(key) || { n: 0, at: Date.now() + ms }; if (Date.now() > t.at) { t.n = 0; t.at = Date.now() + ms; } t.n++; tries.set(key, t); return t.n; };
  if (url === '/api/bank/find') {
    if (lim('f', 36e5) > 40) return bad('Juda ko‘p qidiruv. Keyinroq urinib ko‘ring');
    const c = bankResolve(b.q); if (!c) return bad('Karta topilmadi'); const nm = c.owner === 'sup' ? 'Katta admin' : c.name.split(' ').map((w, i) => i ? w[0] + '.' : w).join(' ');
    return send(res, 200, { name: nm, num: bankFmt(c.num) });
  }
  if (url === '/api/bank/send' || url === '/api/bank/contract') {
    if (lim('s', 6e4) > 12) return bad('Juda tez-tez o‘tkazma. Bir daqiqa kuting');
    let from = mine().find(x => x.id === S(b.from, 20)); if (!from && url !== '/api/bank/contract') return bad('Karta tanlang'); if (from && bankBad(from)) return bad(bankBad(from));
    const amt = Math.round(+b.amt); let to, fee = 0, type = 'xfer', ctWho;
    if (url === '/api/bank/contract') {
      type = 'contract'; ctWho = who; to = schCard(CUR); fee = Math.ceil(Math.round(+b.amt) * B.cfg.feeBp / 10000) || 0; const paid = B.tx.filter(t => t.t === 'contract' && t.who === who).reduce((a, t) => a + t.amt, 0);
      if (!(u.role !== 'guest' && u.fin === 'contract' && u.fee > 0)) return bad('Sizda kontrakt to‘lovi yo‘q'); if (!(amt >= 1) || amt > u.fee - paid) return bad('To‘lov summasi noto‘g‘ri (qolgan: ' + (u.fee - paid) + ')');
    } else {
      to = bankResolve(b.to); if (!to) return bad('Qabul qiluvchi kartasi topilmadi'); if (to.id === from.id) return bad('Bir kartaning o‘ziga o‘tkazib bo‘lmaydi'); if (bankBad(to)) return bad('Qabul qiluvchi kartasi: ' + bankBad(to));
      if (!(amt >= B.cfg.min) || amt > 1e9) return bad('Summa ' + B.cfg.min + ' so‘mdan 1 000 000 000 gacha bo‘lsin'); fee = to.owner === 'sup' ? 0 : Math.ceil(amt * B.cfg.feeBp / 10000);
    }
    if (!from) { from = mains().find(c => !bankBad(c) && c.bal >= amt + fee) || mine().find(c => !bankBad(c) && c.bal >= amt + fee); if (!from) return bad('Kartada mablag‘ yetarli emas (' + (amt + fee) + ' so‘m kerak, komissiya: ' + fee + ')'); }
    if (from.bal < amt + fee) return bad('Mablag‘ yetarli emas' + (fee ? ' (komissiya: ' + fee + ' so‘m)' : ''));
    if (type === 'contract') bankPay(from, to, amt, 'contract', 'Kontrakt', ctWho, true);   // komissiya to'lovchi kartasidan ustiga yechiladi
    else { from.bal -= amt + fee; to.bal += amt; if (fee) bankFeeC().bal += fee;
    bankTx({ t: type, from: from.id, to: to.id, amt, fee, note: S(b.note, 80).trim(), who: ctWho }); if (fee) bankTx({ t: 'fee', from: from.id, to: bankFeeC().id, amt: fee, fee: 0, note: 'Komissiya' }); }
    if (type === 'xfer' && fee > 0 && (from.kind || 'n1') !== 'cb') {   // keshbek: o'tkazma summasidan foiz, yuboruvchining keshbek kartasiga
      const cb = Math.floor(amt * (B.cfg.cbBp || 0) / 10000), cc = mine().find(c => c.kind === 'cb' && c.parent === from.id) || mine().find(c => c.kind === 'cb'), src = bankFeeC().bal >= cb ? bankFeeC() : bankSupC();
      if (cb > 0 && cc && src.bal >= cb) { src.bal -= cb; cc.bal += cb; bankTx({ t: 'cashback', from: src.id, to: cc.id, amt: cb, fee: 0, note: 'Keshbek' }); }
    }
    if (type === 'contract') { const paid2 = B.tx.filter(t => t.t === 'contract' && t.who === who).reduce((a, t) => a + t.amt, 0); if (paid2 >= u.fee) { u.cpaid = true; u.cpaidAt = today(); save(); } }
    saveReg(); return out();
  }
  if (url === '/api/bank/plan') {   // foydalanish limitini (obuna) karta orqali to'lash: to'langach hisob avtomatik ochiladi
    const plan = S(b.plan, 4), P = REG.pricing, MONS = { m3: 3, m6: 6, y1: 12 }; if (!MONS[plan] || u.role === 'guest' || !P.on) return bad('Obuna to‘lovi mavjud emas');
    const from = mine().find(x => x.id === S(b.from, 20)); if (!from) return bad('Karta tanlang'); if (bankBad(from)) return bad(bankBad(from)); const price = P[plan];
    if (!(price > 0)) return bad('Narx belgilanmagan'); if (from.bal < price) return bad('Mablag‘ yetarli emas (' + price + ' so‘m kerak)');
    bankPay(from, bankSupC(), price, 'limit', ({ m3: '3 oy', m6: '6 oy', y1: '1 yil' })[plan], who, false);
    const base = u.lim && u.lim > today() ? u.lim : today(); u.lim = addMonths(base, MONS[plan]); u.plan = plan; save();
    REG.paylog.push({ at: today(), scope: 'card', school: '', who: u.name, role: '', plan, n: 1, amount: price }); REG.paylog = REG.paylog.slice(-500); saveReg(); return out();
  }
  return bad('Topilmadi');
}
function bankSupV() {
  const B = REG.bank, sc = bankSupC(), nm = id => id === 'bank' ? 'Bank' : (B.cards.find(c => c.id === id) || {}).name || '?';
  return { card: bankCardV(sc), feeCard: bankCardV(bankFeeC()), cbPct: (B.cfg.cbBp || 0) / 100, feePct: B.cfg.feeBp / 100, min: B.cfg.min, contact: B.cfg.contact || '', total: B.cards.reduce((a, c) => a + c.bal, 0), count: B.cards.filter(c => !c.closed).length,
    cards: B.cards.filter(c => !bankSys(c)).slice(-300).reverse().map(c => Object.assign(bankCardV(c), { closed: !!c.closed })),
    tx: B.tx.slice(-120).reverse().map(t => ({ id: t.id, at: t.at, t: t.t, amt: t.amt, fee: t.fee || 0, from: nm(t.from), to: nm(t.to), note: t.note || '' })) };
}
function bankSuper(b, res) {   // katta admin: to'ldirish, yechish, to'lov qilish, komissiya, bloklash
  const bad = m => send(res, 400, { error: m }), B = REG.bank, sc = bankSupC(), act = b.act;
  const card = () => B.cards.find(c => !c.closed && (c.id === S(b.id, 20) || c.num === S(b.num, 40).replace(/\D/g, '')));
  if (act === 'cfg') { const p = +b.feePct; if (!(p >= 0 && p <= 10)) return bad('Komissiya 0 dan 10% gacha'); const mn = Math.round(+b.min); if (!(mn >= 1 && mn <= 1e7)) return bad('Eng kam summa noto‘g‘ri'); const cp = +(b.cbPct === undefined ? (B.cfg.cbBp || 0) / 100 : b.cbPct); if (!(cp >= 0 && cp <= 5)) return bad('Keshbek 0 dan 5% gacha'); B.cfg.cbBp = Math.round(cp * 100); B.cfg.feeBp = Math.round(p * 100); B.cfg.min = mn; B.cfg.contact = S(b.contact, 200).trim(); saveReg(); return send(res, 200, { ok: 1, bank: bankSupV() }); }
  if (act === 'stip') { const month = /^\d{4}-\d{2}$/.test(S(b.month, 7)) ? S(b.month, 7) : today().slice(0, 7), tot = { paid: 0, sum: 0, noCard: 0, short: 0, done: 0 }; REG.list.forEach(sc => { if (sc.active === false) return; const r = stipRun(sc.id, month); for (const k in tot) tot[k] += r[k]; }); saveReg(); return send(res, 200, { ok: 1, r: tot, bank: bankSupV() }); }
  if (act === 'payroll') { const month = /^\d{4}-\d{2}$/.test(S(b.month, 7)) ? S(b.month, 7) : today().slice(0, 7), tot = { paid: 0, sum: 0, noCard: 0, short: 0 }; REG.list.forEach(sc => { if (sc.active === false) return; const r = payrollRun(sc.id, month); for (const k in tot) tot[k] += r[k]; }); saveReg(); return send(res, 200, { ok: 1, r: tot, bank: bankSupV() }); }
  const c = card(); if (!c) return bad('Karta topilmadi'); const amt = Math.round(+b.amt), note = S(b.note, 80).trim();
  if (act === 'freeze') { if (bankSys(c)) return bad('Asosiy kartalarni bloklab bo‘lmaydi'); c.frozen = b.on !== false; saveReg(); return send(res, 200, { ok: 1, bank: bankSupV() }); }
  if (!(amt >= 1 && amt <= 1e10)) return bad('Summa noto‘g‘ri');
  if (act === 'topup') { c.bal += amt; bankTx({ t: 'topup', from: 'bank', to: c.id, amt, fee: 0, note: note || 'Hisob to‘ldirildi' }); }
  else if (act === 'withdraw') { if (c.bal < amt) return bad('Kartada mablag‘ yetarli emas'); c.bal -= amt; bankTx({ t: 'withdraw', from: c.id, to: 'bank', amt, fee: 0, note: note || 'Naqd yechildi' }); }
  else if (act === 'pay' || act === 'payfee') { if (bankSys(c)) return bad('Boshqa kartani tanlang'); const src = act === 'payfee' ? bankFeeC() : sc; if (src.bal < amt) return bad((act === 'payfee' ? 'Komissiya' : 'Asosiy') + ' kartasida mablag‘ yetarli emas'); src.bal -= amt; c.bal += amt; bankTx({ t: 'pay', from: src.id, to: c.id, amt, fee: 0, note: note || 'To‘lov' }); }
  else return bad('Noto‘g‘ri amal');
  saveReg(); return send(res, 200, { ok: 1, bank: bankSupV() });
}
function certStu() {   // sertifikati bor o'quvchilar (direktor ularga fan taqsimlay oladi)
  const out = []; db.users.forEach(x => { if (x.role !== 'student' || x.moved) return; const cs = REG.cert.certs.filter(c => c.who === CUR + ':' + x.id && certSt(c) === 'valid'); if (cs.length) out.push({ id: x.id, name: x.name, cid: x.cid, subs: x.subs || [], on: (x.xr || []).includes('teacher'), certs: cs.map(c => c.tname + ' (' + c.id + ')') }); }); return out;
}
function certDocTo(sid, uid, c) {   // sertifikat avtomatik hujjatlarga qo'shiladi
  if (!DBS[sid]) return; const prev = CUR; useSchool(sid);
  try { const x = db.users.find(k => k.id === uid); if (x && !db.docs.some(d => d.no === c.id && d.rid === uid)) { db.docs.push({ id: 'dc' + crypto.randomBytes(5).toString('hex'), kind: 'cert', rid: uid, name: x.name, cls: '', birth: '', title: c.tname, reason: 'Sertifikat ID: ' + c.id + (c.until ? ' · muddati: ' + c.until : ''), degree: 0, date: c.issued, no: c.id, signer: c.byName || '', by: 'cert' }); save(); } } finally { useSchool(prev); }
}
function roleRoute(u, url, b, res) {   // rol almashtirish, xodimga farzand biriktirish, sertifikatli o'quvchiga fan taqsimlash
  const bad = m => send(res, 400, { error: m }), base = u.__base || u;
  if (url === '/api/role/switch') {
    const r = S(b.role, 20);
    if (r === 'edu') { const e = REG.edus.find(x => x.linked && x.linked.sid === CUR && x.linked.uid === base.id && x.active !== false); if (!e) return bad('Bu rol berilmagan'); return send(res, 200, { token: mk(e.id, '_e') }); }
    if (r === 'cert' || r === 'idr') { const e = REG.cert.issuers.find(x => x.linked && x.linked.sid === CUR && x.linked.uid === base.id && x.active !== false && (r === 'idr' ? x.kind === 'id' : !x.kind)); if (!e) return bad('Bu rol berilmagan'); return send(res, 200, { token: mk(e.id, '_c') }); }
    if (!rolesOf(base).includes(r)) return bad('Bu rol berilmagan'); return send(res, 200, { token: mk(base.id, CUR, r === base.role ? undefined : r) });
  }
  if (url === '/api/role/kid') {
    if (u.role !== 'director') return bad('Faqat direktor'); const x = db.users.find(k => k.id === S(b.uid || base.id, 20) && !k.moved && k.role !== 'student' && k.role !== 'parent'), st = db.users.find(k => k.id === S(b.sid, 20) && k.role === 'student');
    if (!x || !st) return bad('Xodim yoki o\u2018quvchi topilmadi'); let ch = (x.children || []).filter(k => k !== st.id);
    if (b.on) { if (ch.length >= 4) return bad('4 tadan ortiq farzand biriktirib bo\u2018lmaydi'); ch.push(st.id); }
    x.children = ch; x.xr = (x.xr || []).filter(k => k !== 'parent'); if (ch.length) x.xr.push('parent'); save(); return send(res, 200, { ok: 1 });
  }
  if (url === '/api/role/cert-subs') { if (!isStaff(u)) return bad('Ruxsat yo\u2018q'); return send(res, 200, { ok: 1, n: certSubsAuto(CUR) }); }
  if (url === '/api/role/stu-teach') {
    if (!isStaff(u)) return bad('Ruxsat yo\u2018q'); const x = db.users.find(k => k.id === S(b.uid, 20) && k.role === 'student' && !k.moved); if (!x) return bad('O\u2018quvchi topilmadi');
    if (!REG.cert.certs.some(c => c.who === CUR + ':' + x.id && certSt(c) === 'valid')) return bad('O\u2018quvchida amal qiladigan sertifikat yo\u2018q');
    const subs = (Array.isArray(b.subs) ? b.subs : []).map(k => S(k, 20)).filter(k => db.subjects.some(z => z.id === k)).slice(0, 20);
    x.subs = subs; x.xr = (x.xr || []).filter(k => k !== 'teacher'); if (subs.length) x.xr.push('teacher'); save(); return send(res, 200, { ok: 1 });
  }
  return bad('Topilmadi');
}
function grantList() {
  const prev = CUR, out = []; try { for (const sc of REG.list) { if (!DBS[sc.id]) continue; useSchool(sc.id); db.users.forEach(x => { const r = [...(x.xr || []).filter(k => XRL.includes(k))]; if (REG.cert.issuers.some(e => e.linked && e.linked.sid === sc.id && e.linked.uid === x.id && !e.kind)) r.push('cert'); if (REG.cert.issuers.some(e => e.linked && e.linked.sid === sc.id && e.linked.uid === x.id && e.kind === 'id')) r.push('idr'); if (REG.edus.some(e => e.linked && e.linked.sid === sc.id && e.linked.uid === x.id)) r.push('edu'); if (r.length) out.push({ school: sc.name, name: x.name, login: x.login, role: x.role, roles: r }); }); } } finally { useSchool(prev); }
  return out;
}
function certInit() { if (!REG.cert || typeof REG.cert !== 'object') REG.cert = {}; for (const k of ['types', 'apps', 'certs', 'lets', 'issuers']) if (!Array.isArray(REG.cert[k])) REG.cert[k] = []; }
const certWho = u => u.role === 'guest' ? 'g:' + u.id : CUR + ':' + u.id;
const certSt = c => c.revoked ? 'revoked' : (c.until && c.until < today() ? 'expired' : 'valid');
const certAddM = (d, m) => { const x = new Date(Date.parse(d + 'T00:00:00Z')); x.setUTCMonth(x.getUTCMonth() + m); return x.toISOString().slice(0, 10); };
const certView = c => ({ id: c.id, tid: c.tid, type: c.tname, holder: c.holder, score: c.score, issued: c.issued, until: c.until || '', info: c.info || '', by: c.byName || '', st: certSt(c), note: c.note || '' });
function certNewId() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let id; do { id = 'S-' + new Date().getFullYear() + '-'; for (let i = 0; i < 6; i++) id += A[crypto.randomInt(A.length)]; } while (REG.cert.certs.some(c => c.id === id)); return id; }
function certIssue(a, T) {
  const iss = REG.cert.issuers.find(x => x.id === T.by);
  const c = { id: certNewId(), tid: T.id, tname: T.name, by: T.by, byName: iss ? iss.name : '', who: a.who, holder: a.name, score: a.score, issued: today(), until: T.months > 0 ? certAddM(today(), T.months) : '', info: T.info || '', revoked: false, acc: [] };
  REG.cert.certs.push(c); a.certId = c.id; a.pass = true;
  if (!a.who.startsWith('g:')) { const i = a.who.indexOf(':'); certDocTo(a.who.slice(0, i), a.who.slice(i + 1), c); certSubsAuto(a.who.slice(0, i), a.who.slice(i + 1)); }
  return c;
}
function certGrade(a, T, ans) {
  const ex = a.ex; if (!ex) return; const res = {}, cnt = {}; ex.qs.forEach(q => cnt[q.s] = (cnt[q.s] || 0) + 1);
  ex.qs.forEach((q, k) => { const pick = ans && ans[k] >= 0 && ans[k] < 4 ? q.p[ans[k]] : -1; res[q.s] = (res[q.s] || 0) + (pick === EX.BANK[q.s][q.i][2] ? 100 / cnt[q.s] : 0); });
  for (const k in res) res[k] = Math.round(res[k]);
  const subs = Object.keys(res); a.res = res; a.score = Math.round(subs.reduce((t, k) => t + res[k], 0) / (subs.length || 1)); a.st = 'done'; a.doneAt = Date.now(); delete a.ex;
  if (T && a.score >= T.pass) certIssue(a, T); else a.pass = false;
}
function certExpire(a) { const T = REG.cert.types.find(x => x.id === a.tid); if (a.st === 'run' && a.ex && Date.now() > a.ex.t0 + ((T && T.mins) || 30) * 6e4 + 9e4) { certGrade(a, T, []); saveReg(); } }
function certPub(u) {
  const C = REG.cert, who = certWho(u); C.apps.filter(a => a.who === who).forEach(certExpire);
  const o = { types: C.types.filter(t => t.active !== false).map(t => ({ id: t.id, name: t.name, subs: t.subs, qn: t.qn || 10, price: t.price || 0, free1: !!t.free1, freeNow: !!t.free1 && !C.apps.some(a => a.who === who && a.tid === t.id), pass: t.pass, months: t.months, mins: t.mins, retake: t.retake, info: t.info || '', bonus: t.bonus || 0, by: (C.issuers.find(x => x.id === t.by) || {}).name || '' })),
    apps: C.apps.filter(a => a.who === who && a.st === 'done').slice(-30).reverse().map(a => ({ id: a.id, tname: a.tname, score: a.score, res: a.res, pass: !!a.pass, certId: a.certId || '', at: new Date(a.doneAt || 0).toISOString().slice(0, 10) })),
    certs: C.certs.filter(c => c.who === who).map(c => Object.assign(certView(c), { acc: (c.acc || []).map(x => ({ sid: x.sid, sname: x.sname, login: x.login, pass: decPw(x.pwe), at: x.at })) })),
    lets: C.lets.filter(l => l.who === who).slice(-30).reverse(), schools: REG.list.filter(x => x.active !== false).map(x => ({ id: x.id, name: x.name, type: x.type || '' })) };
  const run = C.apps.find(a => a.who === who && a.st === 'run' && a.ex);
  if (run) { const T = C.types.find(x => x.id === run.tid) || {}; o.run = { id: run.id, tname: run.tname, left: Math.max(0, run.ex.t0 + (T.mins || 30) * 6e4 - Date.now()), qs: run.ex.qs.map(q => ({ s: q.s, q: EX.BANK[q.s][q.i][0], o: q.p.map(k => EX.BANK[q.s][q.i][1][k]) })) }; }
  return o;
}
function certUser(u, url, b, res) {   // abituriyent (mehmon profil) yoki o'qituvchi: imtihon, sertifikat, xat
  const bad = m => send(res, 400, { error: m }), C = REG.cert, B = REG.bank, who = certWho(u), out = () => send(res, 200, certPub(u));
  if (url === '/api/cert/pub') return out();
  if (url === '/api/cert/start') {
    const T = C.types.find(x => x.id === S(b.tid, 30) && x.active !== false); if (!T) return bad('Sertifikat turi topilmadi');
    certPub(u); if (C.apps.some(a => a.who === who && a.st === 'run')) return out();
    const mine = C.certs.find(c => c.who === who && c.tid === T.id && certSt(c) === 'valid'); if (mine) return bad('Sizda bu sertifikat bor va u amal qiladi: ' + mine.id);
    const last = C.apps.filter(a => a.who === who && a.tid === T.id && a.st === 'done').pop();
    if (last && !last.pass && Date.now() < (last.doneAt || 0) + (T.retake || 0) * 864e5) return bad('Qayta topshirish ' + new Date((last.doneAt || 0) + (T.retake || 0) * 864e5).toISOString().slice(0, 10) + ' dan keyin mumkin');
    const price = T.free1 && !C.apps.some(a => a.who === who && a.tid === T.id) ? 0 : (T.price || 0);   // birinchi urinish bepul
    if (price > 0) {   // imtihon narxi karta orqali to'lanadi; to'langach imtihon avtomatik boshlanadi
      const cards = B.cards.filter(c => c.owner === who && !c.closed && !c.frozen && !bankExpired(c)), from = cards.find(c => c.id === S(b.card, 20)) || cards.find(c => c.bal >= price && (c.kind || 'n1') !== 'cb') || cards.find(c => c.bal >= price);
      if (!from) return bad('Imtihon pullik: ' + price + ' so‘m. «Karta» bo‘limidan karta oching va to‘ldiring'); if (from.bal < price) return bad('Kartada mablag‘ yetarli emas (' + price + ' so‘m kerak)');
      bankPay(from, bankSupC(), price, 'cert', T.name, who, false);
    }
    const a = { id: 'x' + crypto.randomBytes(5).toString('hex'), who, name: u.name, tid: T.id, tname: T.name, st: 'run', startAt: Date.now(), ex: { t0: Date.now(), qs: [] } };
    T.subs.forEach(sn => examPick(sn, T.qn || 10).forEach(i => a.ex.qs.push({ s: sn, i, p: shuf([0, 1, 2, 3]) })));
    C.apps.push(a); saveReg(); return out();
  }
  if (url === '/api/cert/submit') {
    const a = C.apps.find(x => x.who === who && x.st === 'run' && x.ex); if (!a) return bad('Imtihon boshlanmagan yoki tugagan');
    const T = C.types.find(x => x.id === a.tid) || { mins: 30 }, late = Date.now() > a.ex.t0 + (T.mins || 30) * 6e4 + 9e4, ans = Array.isArray(b.ans) ? b.ans.slice(0, 80).map(x => Math.round(+x)) : [];
    certGrade(a, T, late ? [] : ans); saveReg(); return out();
  }
  if (url === '/api/cert/letter') {   // ta'lim boshqaruvchisiga xat: qaysi maktab/bog'cha/universitetga, sertifikat ID si
    const cid = S(b.cid, 30).trim().toUpperCase(), c = C.certs.find(x => x.id === cid && x.who === who); if (!c) return bad('Sertifikat ID noto‘g‘ri');
    const sc = REG.list.find(x => x.id === S(b.sid, 20) && x.active !== false); if (!sc) return bad('Maktab / bog‘cha / universitetni tanlang');
    const key = 'cl|' + who, t = tries.get(key) || { n: 0, at: Date.now() + 864e5 }; if (Date.now() > t.at) { t.n = 0; t.at = Date.now() + 864e5; } if (t.n >= 10) return bad('Bugun juda ko‘p xat yuborildi');
    t.n++; tries.set(key, t);
    C.lets.push({ id: 'cl' + crypto.randomBytes(5).toString('hex'), who, name: u.name, cid, tname: c.tname, sid: sc.id, sname: sc.name, stype: sc.type || '', text: S(b.text, 1000).trim(), st: 'new', at: new Date(now()).toISOString() });
    saveReg(); return out();
  }
  return bad('Topilmadi');
}
function certApply(req, res, b) {   // login oynasidan: sertifikat imtihoniga tashqi ariza (vaqtincha profil)
  const ip = clientIp(req), key = 'ca|' + ip, bad = m => send(res, 400, { error: m });
  const t = tries.get(key) || { n: 0, at: Date.now() + 36e5 }; if (Date.now() > t.at) { t.n = 0; t.at = Date.now() + 36e5; }
  if (t.n >= 6) return send(res, 429, { error: 'Juda ko‘p ariza. Bir soatdan so‘ng urinib ko‘ring' });
  if (b.website) return send(res, 200, { ok: 1 });
  if (!REG.cert.types.some(x => x.active !== false)) return bad('Hozircha sertifikat imtihoni ochilmagan');
  const name = S(b.name, 80).trim(), contact = S(b.contact, 80).trim(), birth = normBd(b.birth);
  if (name.length < 3) return bad('Ism-familiyangizni yozing'); if (contact.length < 5) return bad('Telefon raqamingizni yozing');
  if (!birth) return bad('Tug‘ilgan kuningizni kiriting'); const ag = ageOf(birth); if (ag < 17 || ag > 80) return bad('Tug‘ilgan kun noto‘g‘ri');
  t.n++; tries.set(key, t);
  const cr = genCreds(name), gid = 'g' + crypto.randomBytes(5).toString('hex');
  REG.guests.push(Object.assign({ id: gid, role: 'guest', cert: true, active: true, name, contact, school: '', birth, login: cr.login, pwe: encPw(cr.pass), created: today() }, hp(cr.pass)));
  saveReg(); return send(res, 200, { ok: 1, login: cr.login, pass: cr.pass });
}

/* ===== MyID: maktabdan tashqari shaxsiy ma'lumotlar (telefon, manzil, sertifikatlar). Faqat ID beruvchi beradi ===== */
function myidInit() { if (!Array.isArray(REG.arch)) REG.arch = []; if (!REG.mypol || typeof REG.mypol !== 'object') REG.mypol = { on: true, warnDays: 30, delDays: 30 }; if (!REG.myid || typeof REG.myid !== 'object') REG.myid = {}; const M = REG.myid; if (!Array.isArray(M.recs)) M.recs = []; if (!Array.isArray(M.apps)) M.apps = []; }
function myidNoNew() { const L = 'ABCDEFGHJKLMNPRSTUVWXYZ'; let n; do { n = 'MY-' + L[crypto.randomInt(L.length)] + L[crypto.randomInt(L.length)] + String(crypto.randomInt(1e7)).padStart(7, '0'); } while (REG.myid.recs.some(r => r.no === n)); return n; }
const myidOf = u => { const w = certWho(u); return REG.myid.recs.find(r => r.status !== 'revoked' && r.keys.includes(w)) || null; };
const myidOk = r => !!r && r.status !== 'revoked' && r.until >= today();
const ROWCOLS = ['grades', 'att', 'qgr', 'docs', 'mday', 'pay', 'sattn'];
const rowOf = (r, uid) => r && (r.sid === uid || r.rid === uid || r.uid === uid);
function arArchive(x) {   // MyID bo'lmagani uchun o'chirilgan foydalanuvchi: ma'lumotlar katta adminda saqlanadi, kartalari muzlatiladi
  const sid = CUR, uid = x.id, e = { id: 'ar' + crypto.randomBytes(5).toString('hex'), sid, school: db.cfg.school || '', at: today(), uid, role: x.role, name: x.name, login: x.login, user: JSON.parse(JSON.stringify(x)), rows: {}, cards: 0 };
  ROWCOLS.forEach(c => { if (!Array.isArray(db[c])) return; const mine = db[c].filter(r => rowOf(r, uid)); if (mine.length) { e.rows[c] = mine; db[c] = db[c].filter(r => !rowOf(r, uid)); } });
  delete e.user.mw; db.users = db.users.filter(k => k.id !== uid);
  const who = sid + ':' + uid; REG.bank.cards.forEach(c => { if (c.owner === who && !c.closed) { c.frozen = true; c.arch = who; e.cards++; } });
  REG.arch.push(e); if (REG.arch.length > 2000) REG.arch.splice(0, REG.arch.length - 2000); return e;
}
function arRestoreInto(e, u) {   // arxivdagi ma'lumotlar yangi hisobga qaytariladi
  const who = certWho(u), old = e.sid + ':' + e.uid; let rows = 0, cards = 0;
  if (u.role !== 'guest') ROWCOLS.forEach(c => { const L = e.rows[c]; if (!L || !Array.isArray(db[c])) return; L.forEach(r => { const n = Object.assign({}, r); if (n.sid === e.uid) n.sid = u.id; if (n.rid === e.uid) n.rid = u.id; if (n.uid === e.uid) n.uid = u.id; db[c].push(n); rows++; }); });
  REG.bank.cards.forEach(c => { if (c.owner === old && c.arch === old) { c.owner = who; c.frozen = false; delete c.arch; cards++; } });
  const nm = e.user || {}; if (u.role !== 'guest') { if (!u.phone && nm.phone) u.phone = nm.phone; if (!u.birth && nm.birth) u.birth = nm.birth; save(); }
  REG.arch = REG.arch.filter(k => k !== e); saveReg(); return { rows, cards, from: e.school };
}
function myidSweep() {   // MyID yo'q foydalanuvchilar: ogohlantirish -> faolsizlantirish -> o'chirish (arxivga)
  const P = REG.mypol; if (!P || !P.on) return { warn: 0, off: 0, del: 0 }; const prev = CUR, r = { warn: 0, off: 0, del: 0 }, td = today();
  try { for (const sc of REG.list) { if (!DBS[sc.id] || sc.active === false) continue; useSchool(sc.id);
    for (const x of db.users.slice()) {
      if (x.moved || x.sup || x.role === 'director' || (db.kg && x.role === 'student')) continue;
      if (myidOk(myidOf(x))) { if (x.mw) { delete x.mw; save(); } continue; }
      if (!x.mw) { if (x.active === false) continue; x.mw = { st: 'warn', w0: td, wEnd: addDaysS(td, P.warnDays) }; r.warn++; save(); }
      else if (x.mw.st === 'warn' && td >= x.mw.wEnd) { x.mw.st = 'off'; x.mw.offAt = td; x.mw.dEnd = addDaysS(td, P.delDays); r.off++; save(); }
      else if (x.mw.st === 'off' && td >= x.mw.dEnd) { arArchive(x); r.del++; save(); }
    } } } finally { useSchool(prev); }
  if (r.warn || r.off || r.del) saveReg(); return r;
}
const phoneOf = u => { const own = u.role === 'guest' ? u.contact : u.phone; if (own && String(own).trim()) return String(own).trim(); const r = myidOf(u); return myidOk(r) ? r.phone : ''; };
const myidV = r => r && ({ no: r.no, name: r.name, birth: r.birth, sex: r.sex, phone: r.phone, addr: r.addr, photo: r.photo || '', issued: r.issued, until: r.until, by: r.byName || '', valid: myidOk(r), revoked: r.status === 'revoked' });
const myidCerts = r => REG.cert.certs.filter(c => r.keys.includes(c.who)).map(certView);
const myidPhotoOk = p => typeof p === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(p) && p.length <= 90000;
function myidFields(b) {
  const name = S(b.name, 80).trim(), birth = normBd(b.birth), sex = b.sex === 'f' ? 'f' : b.sex === 'm' ? 'm' : '', phone = normPhone(S(b.phone, 20)), addr = S(b.addr, 160).trim(), photo = b.photo ? String(b.photo).slice(0, 95000) : '';
  if (name.length < 3) return { err: 'Ism-familiyani yozing' }; if (!birth) return { err: 'Tug‘ilgan sanani kiriting' }; if (!sex) return { err: 'Jinsni tanlang' };
  if (!phone) return { err: 'Telefon raqami noto‘g‘ri (masalan: +998 90 123 45 67)' }; if (addr.length < 5) return { err: 'Manzilni yozing (viloyat, tuman, ko‘cha)' };
  if (photo && !myidPhotoOk(photo)) return { err: 'Rasm noto‘g‘ri yoki juda katta' };
  return { name, birth, sex, phone, addr, photo };
}
function myidUser(u, url, b, res) {
  const bad = m => send(res, 400, { error: m }), M = REG.myid, who = certWho(u);
  const lim = (n, ms) => { const key = 'my|' + who + '|' + n, t = tries.get(key) || { n: 0, at: Date.now() + ms }; if (Date.now() > t.at) { t.n = 0; t.at = Date.now() + ms; } t.n++; tries.set(key, t); return t.n; };
  const mine = () => M.apps.filter(a => a.who === who).slice(-1)[0] || null;
  const appV = a => a && { id: a.id, st: a.st, note: a.note || '', at: a.at, name: a.name, birth: a.birth, sex: a.sex, phone: a.phone, addr: a.addr, photo: a.photo || '', rno: a.rno || '' };
  const out = () => { const r = myidOf(u), o = { rec: myidV(r), app: appV(mine()), certs: r ? myidCerts(r) : [] };
    if (u.role !== 'guest' && isStaff(u)) o.school = M.recs.filter(x => x.status !== 'revoked').flatMap(x => x.keys.filter(k => k.startsWith(CUR + ':')).map(k => { const z = db.users.find(q => q.id === k.slice(CUR.length + 1)); return z ? { uid: z.id, name: z.name, role: z.role, no: x.no, phone: x.phone, addr: x.addr, valid: myidOk(x), certs: myidCerts(x).length } : null; })).filter(Boolean);
    return send(res, 200, o); };
  if (url === '/api/myid/pub') return out();
  if (url === '/api/myid/apply') {
    if (lim('a', 36e5) > 10) return bad('Juda ko‘p urinish. Keyinroq urinib ko‘ring');
    const r = myidOf(u); if (myidOk(r)) return bad('Sizda amal qiladigan MyID bor. Ma’lumotni faqat ID beruvchi o‘zgartiradi');
    const f = myidFields(b); if (f.err) return bad(f.err);
    let a = M.apps.find(x => x.who === who && x.st === 'new'); if (!a) { a = { id: 'ma' + crypto.randomBytes(5).toString('hex'), who, at: today() }; M.apps.push(a); if (M.apps.length > 3000) M.apps.splice(0, M.apps.length - 3000); }
    Object.assign(a, f, { st: 'new', note: '', school: u.role === 'guest' ? '' : (db.cfg.school || '') }); saveReg(); return out();
  }
  if (url === '/api/myid/link') {   // maktabdagi hisobga mavjud MyID ni ulash (raqam + tug'ilgan sana bilan)
    if (lim('l', 36e5) > 8) return bad('Juda ko‘p urinish. Bir soatdan so‘ng urinib ko‘ring');
    if (myidOf(u)) return bad('Sizda MyID allaqachon ulangan');
    const no = S(b.no, 20).trim().toUpperCase(), bd = normBd(b.birth), r = M.recs.find(x => x.no === no && x.status !== 'revoked');
    if (!r || !bd || r.birth !== bd) return bad('MyID raqami yoki tug‘ilgan sana noto‘g‘ri');
    r.keys.push(who); saveReg(); return out();
  }
  if (url === '/api/myid/restore') {   // o'chirilgan eski hisob ma'lumotlarini qaytarish (eski login/parol + amal qiladigan MyID)
    if (lim('r', 36e5) > 8) return bad('Juda ko‘p urinish. Bir soatdan so‘ng urinib ko‘ring');
    if (!myidOk(myidOf(u))) return bad('Avval amal qiladigan MyID oling');
    const lg = S(b.login, 40).trim().toLowerCase(), pw = String(b.pass || '').trim(), e = (REG.arch || []).find(x => x.login.toLowerCase() === lg && checkPw(x.user, pw));
    if (!e) return bad('Arxivda bunday login yoki parol topilmadi');
    return send(res, 200, Object.assign({ restored: arRestoreInto(e, u) }, {}));
  }
  return bad('Topilmadi');
}
/* ===== PSIXOLOGIK SO'ROV ===== */
const PSY = require('./psy-data');
const PSYM = ['director', 'zavuch', 'zamdir', 'admin'];
const psyDb = () => { if (!db.psy || typeof db.psy !== 'object') db.psy = {}; if (!Array.isArray(db.psy.camps)) db.psy.camps = []; if (!Array.isArray(db.psy.resp)) db.psy.resp = []; return db.psy; };
const psyCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; for (let t = 0; t < 50; t++) { let c = 'P'; for (let i = 0; i < 7; i++) c += A[crypto.randomInt(A.length)]; if (!psyFind(c)) return c; } return 'P' + crypto.randomBytes(5).toString('hex').toUpperCase().slice(0, 7); };
function psyFind(code) { for (const sc of REG.list) { const d = DBS[sc.id]; if (!d || !d.psy || !Array.isArray(d.psy.resp)) continue; const r = d.psy.resp.find(x => x.code === code); if (r) return { sid: sc.id, school: sc.name, r, camp: d.psy.camps.find(c => c.id === r.pid) || null, cls: (d.classes.find(c => c.id === r.cid) || {}).name || '' }; } return null; }
const psyForm = who => who === 'par' ? { items: PSY.PAR.map(q => q[0]), opts: PSY.OPT_PAR, txt: PSY.PAR_TXT } : { items: PSY.STU.map(q => q[0]), opts: PSY.OPT_STU, self: PSY.SELF, selfCh: PSY.SELF_CH };
function psyPublic(req, res, b, act) {
  const bad = m => send(res, 400, { error: m }), ip = clientIp(req), key = 'psy|' + ip, t = tries.get(key) || { n: 0, at: Date.now() + 6e5 };
  if (Date.now() > t.at) { t.n = 0; t.at = Date.now() + 6e5; } if (t.n >= 40) return send(res, 429, { error: 'Juda ko‘p noto‘g‘ri urinish. 10 daqiqadan so‘ng urinib ko‘ring' });
  const wrong = () => { t.n++; tries.set(key, t); return bad('Parol noto‘g‘ri'); };   // maktab bitta tarmoqda bo‘lishi mumkin: faqat xato parollar sanaladi
  const code = S(b.code, 12).trim().toUpperCase().replace(/[\s-]/g, ''); if (!/^P[A-Z2-9]{7}$/.test(code)) return wrong();
  const f = psyFind(code); if (!f || !f.camp) return wrong();
  const prev = CUR; useSchool(f.sid);
  try {
    const r = f.r, camp = f.camp;
    if (act === 'open') return send(res, 200, { title: camp.title, school: f.school, cls: f.cls, open: camp.open !== false, done: { stu: !!r.stu, par: !!r.par }, forms: { stu: psyForm('stu'), par: psyForm('par') } });
    if (camp.open === false) return bad('Bu so‘rov yopilgan');
    const who = b.who === 'par' ? 'par' : 'stu'; if (r[who]) return bad('Bu forma allaqachon topshirilgan. Rahmat!');
    const Q = who === 'par' ? PSY.PAR : PSY.STU, ans = Array.isArray(b.ans) ? b.ans.slice(0, Q.length).map(x => Math.round(+x)) : [];
    if (ans.length !== Q.length || ans.some(x => !(x >= 1 && x <= 5))) return bad('Barcha savollarga javob bering');
    const sc = PSY.scoreScales(who, ans), o = { at: today(), ans, r: sc.r, alert: sc.alert };
    if (who === 'stu') { o.self = {}; PSY.SELF.forEach(([k]) => { o.self[k] = S(b.self && b.self[k], 240).trim(); }); PSY.SELF_CH.forEach(([k, , L]) => { const v = Math.round(+(b.self && b.self[k])); o.self[k] = v >= 0 && v < L.length ? v : -1; }); }
    else { o.txt = {}; PSY.PAR_TXT.forEach(([k]) => { o.txt[k] = S(b.txt && b.txt[k], 400).trim(); }); }
    r[who] = o; save(); return send(res, 200, { ok: 1, who });
  } finally { useSchool(prev); }
}
function psyStaff(u, url, b, res) {
  const bad = m => send(res, 400, { error: m }), P = psyDb(), mgr = PSYM.includes(u.role), base = u.__base || u, mine = db.classes.filter(c => c.head === base.id).map(c => c.id);
  if (!mgr && !mine.length) return bad('Ruxsat yo‘q');
  const okc = cid => mgr || mine.includes(cid), cn = id => (db.classes.find(c => c.id === id) || {}).name || '';
  const stuOf = cid => db.users.filter(x => x.role === 'student' && x.cid === cid && x.active !== false && !x.moved);
  const sync = camp => { let n = 0; camp.cids.forEach(cid => stuOf(cid).forEach(x => { if (!P.resp.some(r => r.pid === camp.id && r.uid === x.id)) { P.resp.push({ id: 'pr' + crypto.randomBytes(5).toString('hex'), pid: camp.id, cid, uid: x.id, name: x.name, code: psyCode(), stu: null, par: null }); n++; } })); return n; };
  const pub = () => ({ mgr, mine, classes: db.classes.map(c => ({ id: c.id, name: c.name, head: c.head ? ((db.users.find(x => x.id === c.head) || {}).name || '') : '', mine: mine.includes(c.id) })).filter(c => mgr || c.mine),
    camps: P.camps.filter(c => mgr || c.cids.some(k => mine.includes(k))).map(c => ({ id: c.id, title: c.title, at: c.at, open: c.open !== false, cids: mgr ? c.cids : c.cids.filter(k => mine.includes(k)),
      cls: (mgr ? c.cids : c.cids.filter(k => mine.includes(k))).map(cid => { const L = P.resp.filter(r => r.pid === c.id && r.cid === cid); return { cid, name: cn(cid), n: L.length, stu: L.filter(r => r.stu).length, par: L.filter(r => r.par).length }; }) })).reverse() });
  if (url === '/api/psy/pub') return send(res, 200, pub());
  if (url === '/api/psy/camp') {
    if (!mgr) return bad('Faqat direktor, zavuch yoki zamdirektor');
    const act = b.act, camp = P.camps.find(c => c.id === S(b.id, 20));
    if (act === 'create') {
      const title = S(b.title, 80).trim(); if (title.length < 3) return bad('So‘rov nomini yozing');
      const cids = [...new Set((Array.isArray(b.cids) ? b.cids : []).map(x => S(x, 20)).filter(x => db.classes.some(c => c.id === x)))].slice(0, 60); if (!cids.length) return bad('Kamida bitta sinfni tanlang');
      if (P.camps.length >= 40) return bad('So‘rovlar juda ko‘p. Eskilarini o‘chiring');
      const c = { id: 'pc' + crypto.randomBytes(5).toString('hex'), title, at: today(), by: u.name, cids, open: true }; P.camps.push(c); const n = sync(c); save(); return send(res, 200, Object.assign(pub(), { created: n }));
    }
    if (!camp) return bad('So‘rov topilmadi');
    if (act === 'close') camp.open = false; else if (act === 'open') camp.open = true;
    else if (act === 'sync') { const n = sync(camp); save(); return send(res, 200, Object.assign(pub(), { created: n })); }
    else if (act === 'del') { P.camps = P.camps.filter(c => c !== camp); P.resp = P.resp.filter(r => r.pid !== camp.id); } else return bad('Noto‘g‘ri amal');
    save(); return send(res, 200, pub());
  }
  if (url === '/api/psy/codes') {   // sinf rahbariga o'quvchilar parollari
    const camp = P.camps.find(c => c.id === S(b.id, 20)), cid = S(b.cid, 20); if (!camp || !camp.cids.includes(cid)) return bad('Topilmadi'); if (!okc(cid)) return bad('Bu sinf sizniki emas');
    return send(res, 200, { title: camp.title, cls: cn(cid), codes: P.resp.filter(r => r.pid === camp.id && r.cid === cid).map(r => ({ name: r.name, code: r.code, stu: !!r.stu, par: !!r.par })).sort((a, c) => a.name.localeCompare(c.name)) });
  }
  if (url === '/api/psy/res') {   // natijalar: shkalalar va o'quvchining o'zi haqidagi javoblari
    const camp = P.camps.find(c => c.id === S(b.id, 20)), cid = S(b.cid, 20); if (!camp || !camp.cids.includes(cid)) return bad('Topilmadi'); if (!okc(cid)) return bad('Bu sinf sizniki emas');
    const L = P.resp.filter(r => r.pid === camp.id && r.cid === cid), avg = who => { const o = {}; PSY.SCALES[who].forEach(([k]) => { const v = L.filter(r => r[who] && r[who].r[k] != null).map(r => r[who].r[k]); o[k] = v.length ? Math.round(v.reduce((a, c) => a + c, 0) / v.length) : null; }); return o; };
    return send(res, 200, { title: camp.title, cls: cn(cid), scales: PSY.SCALES, avg: { stu: avg('stu'), par: avg('par') }, self: PSY.SELF, selfCh: PSY.SELF_CH, parTxt: PSY.PAR_TXT,
      rows: L.map(r => ({ name: r.name, stu: r.stu ? { r: r.stu.r, alert: r.stu.alert, self: r.stu.self } : null, par: r.par ? { r: r.par.r, alert: r.par.alert, txt: r.par.txt } : null })).sort((a, c) => a.name.localeCompare(c.name)) });
  }
  return bad('Topilmadi');
}

/* ===== FAN IMTIHONI (o'qituvchi va o'quvchilarga, har fan alohida test) ===== */
const SXM = ['director', 'zavuch', 'zamdir', 'admin'];
const sxDb = () => { if (!db.sx || typeof db.sx !== 'object') db.sx = {}; if (!Array.isArray(db.sx.ex)) db.sx.ex = []; if (!Array.isArray(db.sx.run)) db.sx.run = []; return db.sx; };
function sxGrade(run, ex, ans) {
  let ok = 0; run.qs.forEach((q, k) => { const pick = ans && ans[k] >= 0 && ans[k] < 4 ? q.p[ans[k]] : -1; if (pick === EX.BANK[run.sub][q.i][2]) ok++; });
  run.correct = ok; run.total = run.qs.length; run.pct = Math.round(ok * 100 / (run.total || 1)); run.pass = !!ex && run.pct >= ex.pass; run.st = 'done'; run.doneAt = Date.now(); delete run.qs;
}
const sxElig = (ex, u) => (u.role === 'teacher' && ex.aud.includes('t')) || (u.role === 'student' && ex.aud.includes('s') && (!ex.cids.length || ex.cids.includes(u.cid))) || (u.role === 'parent' && ex.aud.includes('p') && (!ex.cids.length || kidsOf(u).some(id => { const k = db.users.find(x => x.id === id); return k && ex.cids.includes(k.cid); })));
const sxToday = ex => { const t = today(); return (!ex.from || ex.from <= t) && (!ex.to || ex.to >= t); };
function sxRoute(u, url, b, res) {
  const bad = m => send(res, 400, { error: m }), X = sxDb(), mgr = SXM.includes(u.role), exp = r => { if (r.st === 'run') { const ex = X.ex.find(e => e.id === r.eid); if (!ex || Date.now() > r.t0 + ex.mins * 6e4 + 9e4) { sxGrade(r, ex, []); save(); } } };
  X.run.forEach(exp);
  const nm = x => x.name;
  const mineV = () => X.ex.filter(e => e.open !== false && sxElig(e, u)).map(e => ({ id: e.id, title: e.title, qn: e.qn, mins: e.mins, pass: e.pass, from: e.from, to: e.to, on: sxToday(e),
    subs: e.subs.map(sn => { const r = X.run.filter(k => k.eid === e.id && k.uid === u.id && k.sub === sn).pop(); return { sub: sn, st: r ? r.st : 'new', pct: r && r.st === 'done' ? r.pct : null, pass: r && r.st === 'done' ? r.pass : null, correct: r && r.st === 'done' ? r.correct : null, total: r && r.st === 'done' ? r.total : null }; }) })).reverse();
  const mgrV = () => ({ subjectNames: Object.keys(EX.BANK), classes: db.classes.map(c => ({ id: c.id, name: c.name })), exams: X.ex.map(e => ({ id: e.id, title: e.title, subs: e.subs, aud: e.aud, cids: e.cids, qn: e.qn, mins: e.mins, pass: e.pass, from: e.from, to: e.to, open: e.open !== false, at: e.at, done: X.run.filter(r => r.eid === e.id && r.st === 'done').length })).reverse() });
  const view = () => ({ mgr, mgrData: mgr ? mgrV() : null, mine: ['teacher', 'student', 'parent'].includes(u.role) ? mineV() : [] });
  if (url === '/api/sx/pub') return send(res, 200, view());
  if (url === '/api/sx/save') {
    if (!mgr) return bad('Faqat direktor, zavuch yoki zamdirektor');
    const ex = X.ex.find(e => e.id === S(b.id, 20));
    if (b.act === 'del') { if (!ex) return bad('Topilmadi'); X.ex = X.ex.filter(e => e !== ex); X.run = X.run.filter(r => r.eid !== ex.id); save(); return send(res, 200, view()); }
    if (b.act === 'close' || b.act === 'open') { if (!ex) return bad('Topilmadi'); ex.open = b.act === 'open'; save(); return send(res, 200, view()); }
    const title = S(b.title, 80).trim(); if (title.length < 3) return bad('Imtihon nomini yozing');
    const subs = [...new Set((Array.isArray(b.subs) ? b.subs : []).map(x => S(x, 40)).filter(x => EX.BANK[x]))].slice(0, 9); if (!subs.length) return bad('Kamida bitta fanni tanlang');
    const aud = ['t', 's', 'p'].filter(k => String(b.aud || '').includes(k)).join('') || 's', cids = (aud.includes('s') || aud.includes('p')) ? [...new Set((Array.isArray(b.cids) ? b.cids : []).map(x => S(x, 20)).filter(x => db.classes.some(c => c.id === x)))] : [];
    const rn = (v, lo, hi, d) => { const n = Math.round(+v); return n >= lo && n <= hi ? n : d; }, dt = v => /^\d{4}-\d{2}-\d{2}$/.test(S(v, 10)) ? S(v, 10) : '';
    if (X.ex.length >= 60) return bad('Imtihonlar juda ko‘p. Eskilarini o‘chiring');
    X.ex.push({ id: 'sx' + crypto.randomBytes(5).toString('hex'), title, subs, aud, cids, qn: rn(b.qn, 1, 10, 10), mins: rn(b.mins, 5, 120, 15), pass: rn(b.pass, 1, 100, 60), from: dt(b.from), to: dt(b.to), open: true, at: today(), by: u.name });
    save(); return send(res, 200, view());
  }
  if (url === '/api/sx/res') {
    if (!mgr) return bad('Faqat direktor, zavuch yoki zamdirektor');
    const ex = X.ex.find(e => e.id === S(b.id, 20)); if (!ex) return bad('Topilmadi');
    const who = db.users.filter(x => x.active !== false && !x.moved && sxElig(ex, x)).sort((a, c) => (a.cid || '').localeCompare(c.cid || '') || a.name.localeCompare(c.name));
    return send(res, 200, { title: ex.title, subs: ex.subs, pass: ex.pass, rows: who.map(x => ({ name: nm(x), role: x.role, cls: x.role === 'student' ? (db.classes.find(c => c.id === x.cid) || {}).name || '' : x.role === 'parent' ? [...new Set(kidsOf(x).map(id => (db.classes.find(c => c.id === (db.users.find(k => k.id === id) || {}).cid) || {}).name).filter(Boolean))].join(', ') : '', res: ex.subs.map(sn => { const r = X.run.filter(k => k.eid === ex.id && k.uid === x.id && k.sub === sn).pop(); return r && r.st === 'done' ? { pct: r.pct, pass: r.pass } : r ? { run: 1 } : null; }) })) });
  }
  if (!['teacher', 'student', 'parent'].includes(u.role)) return bad('Ruxsat yo‘q');
  if (url === '/api/sx/start') {
    const ex = X.ex.find(e => e.id === S(b.eid, 20) && e.open !== false), sn = S(b.sub, 40); if (!ex || !ex.subs.includes(sn)) return bad('Imtihon topilmadi'); if (!sxElig(ex, u)) return bad('Bu imtihon sizga berilmagan'); if (!sxToday(ex)) return bad('Imtihon vaqti emas (' + (ex.from || '…') + ' — ' + (ex.to || '…') + ')');
    let r = X.run.filter(k => k.eid === ex.id && k.uid === u.id && k.sub === sn).pop();
    if (r && r.st === 'done') return bad('Bu fan topshirilgan');
    if (X.run.some(k => k.uid === u.id && k.st === 'run' && k !== r)) return bad('Avval boshlangan imtihonni yakunlang');
    if (!r) { r = { id: 'xr' + crypto.randomBytes(5).toString('hex'), eid: ex.id, uid: u.id, sub: sn, st: 'run', t0: Date.now(), qs: examPick(sn, ex.qn).map(i => ({ i, p: shuf([0, 1, 2, 3]) })) }; X.run.push(r); save(); }
    return send(res, 200, { run: { id: r.id, eid: ex.id, sub: sn, title: ex.title, left: Math.max(0, r.t0 + ex.mins * 6e4 - Date.now()), qs: r.qs.map(q => ({ q: EX.BANK[sn][q.i][0], o: q.p.map(k => EX.BANK[sn][q.i][1][k]) })) } });
  }
  if (url === '/api/sx/submit') {
    const r = X.run.find(k => k.id === S(b.rid, 20) && k.uid === u.id && k.st === 'run'); if (!r) return bad('Imtihon boshlanmagan yoki tugagan');
    const ex = X.ex.find(e => e.id === r.eid), ans = Array.isArray(b.ans) ? b.ans.slice(0, 80).map(x => Math.round(+x)) : [], late = ex && Date.now() > r.t0 + ex.mins * 6e4 + 9e4;
    sxGrade(r, ex, late ? [] : ans); save(); return send(res, 200, { ok: 1, pct: r.pct, pass: r.pass, correct: r.correct, total: r.total, late: !!late });
  }
  return bad('Topilmadi');
}
function myidNew(req, res, b) {   // login oynasidan: MyID ariza + vaqtinchalik profil
  const ip = clientIp(req), key = 'mn|' + ip, bad = m => send(res, 400, { error: m });
  const t = tries.get(key) || { n: 0, at: Date.now() + 36e5 }; if (Date.now() > t.at) { t.n = 0; t.at = Date.now() + 36e5; }
  if (t.n >= 6) return send(res, 429, { error: 'Juda ko‘p ariza. Bir soatdan so‘ng urinib ko‘ring' }); if (b.website) return send(res, 200, { ok: 1 });
  const f = myidFields(b); if (f.err) return bad(f.err); if (ageOf(f.birth) < 0 || ageOf(f.birth) > 110) return bad('Tug‘ilgan sana noto‘g‘ri');
  t.n++; tries.set(key, t);
  const cr = genCreds(f.name), gid = 'g' + crypto.randomBytes(5).toString('hex'), g = Object.assign({ id: gid, role: 'guest', prof: true, myid: true, active: true, name: f.name, contact: f.phone, school: '', birth: f.birth, login: cr.login, pwe: encPw(cr.pass), created: today() }, hp(cr.pass));
  REG.guests.push(g); REG.myid.apps.push(Object.assign({ id: 'ma' + crypto.randomBytes(5).toString('hex'), who: 'g:' + gid, at: today(), st: 'new', note: '', school: '' }, f));
  saveReg(); return send(res, 200, { ok: 1, login: cr.login, pass: cr.pass, pid: pidOf(g) });
}
function bankScan() {   // ID beruvchi: bank kartalarining muddati va xatolarini tekshiradi
  const B = REG.bank, now0 = today().slice(0, 7), nx = (() => { const d = new Date(Date.now()); d.setUTCMonth(d.getUTCMonth() + 2); return d.toISOString().slice(0, 7); })(), cnt = {}, out = [];
  B.cards.forEach(c => { cnt[c.num] = (cnt[c.num] || 0) + 1; });
  B.cards.forEach(c => {
    if (c.closed || bankExpSys(c)) return; const iss = [];
    if (bankExpired(c)) iss.push('Muddati tugagan (' + bankExpFmt(c) + ')'); else if (bankExpOf(c) <= nx) iss.push('Muddati yaqin (' + bankExpFmt(c) + ')');
    if (!/^\d{16}$/.test(c.num) || !c.num.startsWith(BK[c.kind || 'n1'][1])) iss.push('Karta raqami xato');
    if (cnt[c.num] > 1) iss.push('Raqam takrorlangan');
    if (!c.name || c.name.trim().length < 3) iss.push('Egasining ismi xato');
    if (!c.idl) iss.push('Egasining ID raqami yo‘q');
    if (c.bal < 0) iss.push('Qoldiq manfiy');
    if ((c.kind || 'n1') === 'cb' && !B.cards.some(x => x.id === c.parent && !x.closed)) iss.push('Asosiy kartasi yo‘q (keshbek)');
    if (iss.length) out.push({ id: c.id, num: bankFmt(c.num), name: c.name || '', idl: c.idl || '', kind: BK[c.kind || 'n1'][0], exp: bankExpFmt(c), bal: c.bal, frozen: !!c.frozen, expired: bankExpired(c), issues: iss });
  });
  return { total: B.cards.filter(c => !c.closed && !bankExpSys(c)).length, bad: out.length, expired: out.filter(x => x.expired).length, list: out.slice(0, 300) };
}
function idIssuerRoute(req, res, url, b, e) {   // ID beruvchi: MyID arizalarini ko'radi va beradi, bank kartalarini tekshiradi
  const bad = m => send(res, 400, { error: m }), M = REG.myid, rec = no => M.recs.find(r => r.no === S(no, 20).toUpperCase());
  const recAdm = r => Object.assign(myidV(r), { id: r.id, status: r.status || 'active', certs: myidCerts(r).length, keys: r.keys.length });
  const data = () => ({ cert: true, issuer: true, idr: true, me: e.id, name: e.name, login: e.login, back: !!e.linked,
    apps: M.apps.filter(a => a.st === 'new').slice(-200).reverse().map(a => ({ id: a.id, name: a.name, birth: a.birth, sex: a.sex, phone: a.phone, addr: a.addr, photo: a.photo || '', at: a.at, school: a.school || '', certs: REG.cert.certs.filter(c => c.who === a.who).length })),
    recs: M.recs.slice(-400).reverse().map(recAdm) });
  if (url === '/api/data' && req.method === 'GET') return send(res, 200, data());
  if (req.method !== 'POST') return send(res, 404, { error: 'Topilmadi' });
  if (url === '/api/id/decide') {
    const a = M.apps.find(x => x.id === S(b.id, 20) && x.st === 'new'); if (!a) return bad('Ariza topilmadi');
    if (!b.ok) { a.st = 'no'; a.note = S(b.note, 200).trim() || 'Ma’lumotlar to‘g‘ri emas'; a.by = e.name; saveReg(); return send(res, 200, data()); }
    const ph = b.phone ? normPhone(S(b.phone, 20)) : a.phone, ad = b.addr !== undefined ? S(b.addr, 160).trim() : a.addr;
    if (!ph) return bad('Telefon raqami noto‘g‘ri'); if (ad.length < 5) return bad('Manzilni to‘ldiring');
    let r = M.recs.find(x => x.keys.includes(a.who));
    if (r && r.status !== 'revoked' && r.until >= today()) return bad('Bu egasida amal qiladigan MyID bor');
    if (!r) { r = { id: 'mr' + crypto.randomBytes(5).toString('hex'), no: myidNoNew(), keys: [a.who] }; M.recs.push(r); }
    Object.assign(r, { name: a.name, birth: a.birth, sex: a.sex, phone: ph, addr: ad, photo: a.photo || r.photo || '', issued: today(), until: certAddM(today(), 120), by: e.id, byName: e.name, status: 'active' });
    a.st = 'ok'; a.rno = r.no; a.by = e.name; saveReg(); return send(res, 200, data());
  }
  if (url === '/api/id/edit') { const r = rec(b.no); if (!r) return bad('MyID topilmadi'); const ph = normPhone(S(b.phone, 20)), ad = S(b.addr, 160).trim(); if (!ph) return bad('Telefon raqami noto‘g‘ri'); if (ad.length < 5) return bad('Manzilni to‘ldiring'); r.phone = ph; r.addr = ad; saveReg(); return send(res, 200, data()); }
  if (url === '/api/id/revoke') { const r = rec(b.no); if (!r) return bad('MyID topilmadi'); r.status = b.on === false ? 'active' : 'revoked'; saveReg(); return send(res, 200, data()); }
  if (url === '/api/id/renew') { const r = rec(b.no); if (!r) return bad('MyID topilmadi'); r.until = certAddM(today(), 120); r.issued = today(); r.status = 'active'; r.byName = e.name; saveReg(); return send(res, 200, data()); }
  if (url === '/api/id/bank') {
    const act = S(b.act, 10), B = REG.bank;
    if (act === 'scan') return send(res, 200, { scan: bankScan() });
    const c = B.cards.find(x => x.id === S(b.id, 20) && !x.closed); if (!c || bankExpSys(c)) return bad('Karta topilmadi');
    if (act === 'renew') { c.exp = bankExpNew(); bankTx({ t: 'renew', from: c.id, to: c.id, amt: 0, fee: 0, note: 'Muddati uzaytirildi: ' + e.name }); }
    else if (act === 'freeze') c.frozen = b.on !== false; else return bad('Noto‘g‘ri amal');
    saveReg(); return send(res, 200, { scan: bankScan() });
  }
  return bad('Topilmadi');
}
function certIssuerRoute(req, res, url, b, e) {   // sertifikat beruvchi
  if (e.kind === 'id') return idIssuerRoute(req, res, url, b, e);
  const bad = m => send(res, 400, { error: m }), C = REG.cert;
  const data = () => { C.apps.forEach(certExpire); const myT = C.types.filter(t => t.by === e.id);
    return { cert: true, issuer: true, back: !!e.linked, me: e.id, name: e.name, login: e.login, subjectNames: Object.keys(EX.BANK), types: myT, certs: C.certs.filter(c => c.by === e.id).slice(-500).reverse().map(c => Object.assign(certView(c), { who: c.who, acc: (c.acc || []).map(x => ({ sname: x.sname, at: x.at })) })),
      apps: C.apps.filter(a => a.st === 'done' && myT.some(t => t.id === a.tid)).slice(-200).reverse().map(a => ({ id: a.id, name: a.name, tname: a.tname, score: a.score, pass: !!a.pass, certId: a.certId || '', at: new Date(a.doneAt || 0).toISOString().slice(0, 10) })) }; };
  if (url === '/api/data' && req.method === 'GET') return send(res, 200, data());
  if (req.method !== 'POST') return send(res, 404, { error: 'Topilmadi' });
  if (url === '/api/role/back') { if (!e.linked || !DBS[e.linked.sid]) return bad('Maktab hisobi yo\u2018q'); return send(res, 200, { token: mk(e.linked.uid, e.linked.sid) }); }
  if (url === '/api/cert/type') {
    const name = S(b.name, 80).trim(); if (name.length < 3) return bad('Sertifikat nomini yozing');
    const subs = (Array.isArray(b.subs) ? b.subs : []).map(x => S(x, 40)).filter(x => EX.BANK[x]).slice(0, 4); if (!subs.length) return bad('Kamida 1 ta fan tanlang');
    const rn = (v, lo, hi, d) => { const n = Math.round(+v); return n >= lo && n <= hi ? n : d; };
    const f = { name, subs: [...new Set(subs)], qn: rn(b.qn, 1, 10, 10), price: rn(b.price, 0, 5e7, 0), pass: rn(b.pass, 1, 100, 60), months: rn(b.months, 0, 240, 36), mins: rn(b.mins, 5, 240, 30), retake: rn(b.retake, 0, 365, 7), free1: !!b.free1, info: S(b.info, 600).trim(), active: b.active !== false };
    let T = b.id ? C.types.find(x => x.id === S(b.id, 30) && x.by === e.id) : null;
    if (b.id && !T) return bad('Topilmadi'); if (!T) { if (C.types.filter(x => x.by === e.id).length >= 30) return bad('Turlar juda ko‘p'); T = { id: 't' + crypto.randomBytes(4).toString('hex'), by: e.id }; C.types.push(T); }
    Object.assign(T, f); saveReg(); return send(res, 200, data());
  }
  if (url === '/api/cert/type-del') {
    const T = C.types.find(x => x.id === S(b.id, 30) && x.by === e.id); if (!T) return bad('Topilmadi');
    if (C.certs.some(c => c.tid === T.id)) { T.active = false; } else { C.types = C.types.filter(x => x !== T); C.apps = C.apps.filter(a => a.tid !== T.id); }
    saveReg(); return send(res, 200, data());
  }
  if (url === '/api/cert/edit') {   // berilgan sertifikat muddati/ma'lumoti/bekor qilish
    const c = C.certs.find(x => x.id === S(b.id, 30) && x.by === e.id); if (!c) return bad('Sertifikat topilmadi');
    if (b.until !== undefined) { const u = S(b.until, 10); if (u && !isDate(u)) return bad('Muddat sanasi noto‘g‘ri'); c.until = u; }
    if (b.info !== undefined) c.info = S(b.info, 600).trim(); if (b.note !== undefined) c.note = S(b.note, 200).trim();
    if (b.revoked !== undefined) c.revoked = !!b.revoked; saveReg(); return send(res, 200, data());
  }
  if (url === '/api/cert/pw') { const pw = String(b.pass || '').trim(); if (pw.length < 6) return bad('Parol kamida 6 belgi bo‘lsin'); setPw(e, pw); saveReg(); return send(res, 200, { ok: 1 }); }
  return bad('Topilmadi');
}
function eduCertRoute(url, b, res, e) {   // ta'lim boshqaruvchisi: ID bo'yicha sertifikat ko'rish va u bilan qabul qilish
  const bad = m => send(res, 400, { error: m }), C = REG.cert;
  const find = () => C.certs.find(x => x.id === S(b.id, 30).trim().toUpperCase());
  const full = c => Object.assign(certView(c), { acc: (c.acc || []).map(x => ({ sname: x.sname, at: x.at })) });
  if (url === '/api/edu/cert-find') {
    let c = find(); const pid = S(b.id, 30).trim().toUpperCase();
    if (!c && /^K-\d{8}$/.test(pid)) { const g = REG.guests.find(x => x.pid === pid); if (g) { const L = C.certs.filter(k => k.who === 'g:' + g.id); c = L.filter(k => certSt(k) === 'valid').pop() || L.pop(); if (!c) return bad('Bu ID egasida sertifikat yo‘q'); } }
    if (!c) return bad('Bunday ID li sertifikat topilmadi'); return send(res, 200, { cert: full(c) }); }
  if (url === '/api/edu/cert-let') {   // xatni rad etish / belgilash
    const l = C.lets.find(x => x.id === S(b.id, 30)); if (!l) return bad('Xat topilmadi'); l.st = b.ok ? 'ok' : 'no'; l.by = e.name; saveReg(); return send(res, 200, { ok: 1 });
  }
  if (url === '/api/edu/cert-accept') {
    const c = find(); if (!c) return bad('Sertifikat topilmadi'); const st = certSt(c); if (st !== 'valid') return bad(st === 'revoked' ? 'Sertifikat bekor qilingan' : 'Sertifikat muddati tugagan');
    const sc = REG.list.find(x => x.id === S(b.sid, 20) && x.active !== false); if (!sc || !DBS[sc.id]) return bad('Maktab / bog‘cha / universitetni tanlang');
    if ((c.acc || []).some(x => x.sid === sc.id)) return bad('Bu sertifikat egasi shu yerga allaqachon qabul qilingan');
    const prev = CUR; useSchool(sc.id); const cr = genCreds(c.holder, true);
    const nu = { id: 'u' + crypto.randomBytes(5).toString('hex'), name: c.holder, login: cr.login, role: 'teacher', active: true, subs: [], cert: c.id }; setPw(nu, cr.pass); limInit(nu); db.users.push(nu); save(); useSchool(prev); certDocTo(sc.id, nu.id, c);
    (c.acc = c.acc || []).push({ sid: sc.id, sname: sc.name, uid: nu.id, login: cr.login, pwe: encPw(cr.pass), at: today(), by: e.name });
    certSubsAuto(sc.id, nu.id);
    C.lets.filter(l => l.cid === c.id && l.sid === sc.id && l.st === 'new').forEach(l => { l.st = 'ok'; l.by = e.name; });
    saveReg(); return send(res, 200, { ok: 1, cert: full(c), created: { school: sc.name, login: cr.login, pass: cr.pass } });
  }
  return bad('Topilmadi');
}
/* ===== xmp platformasi bilan ichki aloqa (faqat x-platform-key bilan): o'quvchini xmp.id ga bog'lash, onlayn BSB/CHSB ===== */
function PL_findStudent(xid) { for (const sc of REG.list) { const u = DBS[sc.id].users.find(x => !x.moved && x.role === 'student' && x.xid === xid); if (u) return { u, sc }; } return null; }
function platformRoute(req, res, url, b) {
  if (!PL_ON || !req.headers['x-platform-key'] || !same(String(req.headers['x-platform-key']), String(PL_KEY))) return send(res, 403, { error: 'Ruxsat yo\u2018q' });
  const xid = S(b.xid, 20);
  if (!/^XMP-[A-Z0-9]{8}$/.test(xid)) return send(res, 400, { error: 'ID noto\u2018g\u2018ri' });
  if (url === '/api/platform/link') {   // o'quvchi Kundalik login/paroli bilan bir marta bog'laydi
    const lg = S(b.login, 40).trim().toLowerCase(), pw = String(b.pass || '').trim();
    if (PL_findStudent(xid)) return send(res, 409, { error: 'Bu ID allaqachon o\u2018quvchi bilan bog\u2018langan' });
    for (const sc of REG.list) {
      if (sc.active === false) continue;
      const u = DBS[sc.id].users.find(x => !x.moved && x.role === 'student' && x.login.toLowerCase() === lg && checkPw(x, pw));
      if (!u) continue;
      if (u.xid) return send(res, 409, { error: 'Bu o\u2018quvchi boshqa ID ga bog\u2018langan' });
      useSchool(sc.id); u.xid = xid; save(); useSchool('main');
      return send(res, 200, { ok: true, name: u.name });
    }
    return send(res, 401, { error: 'Kundalik login yoki paroli noto\u2018g\u2018ri (faqat o\u2018quvchi hisobi)' });
  }
  const f = PL_findStudent(xid);
  if (url === '/api/platform/exams') {
    if (!f) return send(res, 200, { linked: false });
    const d = DBS[f.sc.id], u = f.u;
    const rows = d.exams.filter(x => x.cid === u.cid && x.open && x.od === today()).map(x => {
      const sub = d.subs.find(k => k.eid === x.id && k.sid === u.id), sb = d.subjects.find(k => k.id === x.sub), n = x.type === 'CHSB' ? 20 : 5;
      return { id: x.id, type: x.type, no: x.no, sub: sb ? sb.name : '', max: x.max, n, time: x.time, qs: sub ? [] : Array.from({ length: n }, (_, i) => (x.qs || [])[i] || 'Savol qog\u2018ozda berilgan, javobingizni yozing.'), done: !!sub, sc: sub ? sub.sc : null };
    });
    const cl = d.classes.find(k => k.id === u.cid);
    return send(res, 200, { linked: true, name: u.name, cls: cl ? cl.name : '', school: f.sc.name || '', exams: rows });
  }
  if (url === '/api/platform/submit') {
    if (!f) return send(res, 404, { error: 'O\u2018quvchi bog\u2018lanmagan' });
    useSchool(f.sc.id);
    try {
      const x = db.exams.find(e => e.id === S(b.eid, 40));
      if (!x || x.cid !== f.u.cid || !exOpen(x)) return send(res, 409, { error: 'Bu imtihon hozir ochiq emas' });
      if (db.subs.some(k => k.eid === x.id && k.sid === f.u.id)) return send(res, 409, { error: 'Siz bu imtihonni topshirgansiz' });
      const ans = (Array.isArray(b.ans) ? b.ans : []).slice(0, 20).map(a => S(a, 3000));
      const rec = { id: 'p' + crypto.randomBytes(6).toString('hex'), eid: x.id, sid: f.u.id, ans, sc: autoScore(x, ans), at: today(), via: 'xmp.bsbchsb' };
      db.subs.push(rec); syncGrade(rec, x); save();
      return send(res, 200, { ok: true, sc: rec.sc, max: x.max, graded: rec.sc != null });
    } finally { useSchool('main'); }
  }
  return send(res, 404, { error: 'Topilmadi' });
}
function route(req, res, url, b) {
  if (url.startsWith('/api/platform/')) return platformRoute(req, res, url, b);
  if (url === '/api/login' && req.method === 'POST') {
    const ip = clientIp(req);
    const t = tries.get(ip) || { n: 0, at: Date.now() + 6e5 };
    if (Date.now() > t.at) { t.n = 0; t.at = Date.now() + 6e5; }
    if (t.n >= 10) return send(res, 429, { error: 'Juda ko\u2018p urinish. 10 daqiqadan so\u2018ng qayta urinib ko\u2018ring' });
    const lg = SL(b.login, 40).trim().toLowerCase(), lk = 'lg|' + lg, tl = tries.get(lk);
    if (lg && tl && tl.n >= 8 && Date.now() < tl.at) return send(res, 429, { error: 'Bu login vaqtincha bloklandi (ko\u2018p noto\u2018g\u2018ri urinish). 15 daqiqadan so\u2018ng urinib ko\u2018ring' });
    const lgFail = () => { if (!lg) return; const x = tl && Date.now() < tl.at ? tl : { n: 0, at: Date.now() + 9e5 }; x.n++; tries.set(lk, x); };
    const pw = String(b.pass || '').trim();
    const spv = String(b.sp || (!lg && /^[A-Za-z0-9]{5}$/.test(pw) ? pw : '')).trim();
    if (spv) {   // super parol: login yozilmaydi
      if (!/^[A-Za-z0-9]{5}$/.test(spv)) { t.n++; tries.set(ip, t); return send(res, 401, { error: 'Super parol 5 belgidan iborat' }); }
      const hh = spHash(spv); let sh = null;
      for (const sc of REG.list) { const u2 = DBS[sc.id].users.find(x => x.sph && !x.moved && same(x.sph, hh)); if (u2) { sh = { u: u2, sc }; break; } }
      if (!sh) { t.n++; tries.set(ip, t); return send(res, 401, { error: 'Super parol noto\u2018g\u2018ri' }); }
      if (sh.sc.active === false) return send(res, 403, { error: 'Maktab hisobi to\u2018xtatilgan. Katta admin bilan bog\u2018laning' });
      useSchool(sh.sc.id);
      tries.delete(ip); trackLogin(sh.u, req, b);
      return send(res, 200, { token: mk(sh.u.id, sh.sc.id) });
    }
    if (REG.sup && lg === REG.sup.login && same(hp(pw, REG.sup.salt).hash, REG.sup.hash)) { tries.delete(ip); tries.delete(lk); return send(res, 200, { token: mk('super', '*') }); }
    let hit = null;
    for (const sc of REG.list) {
      const u = DBS[sc.id].users.find(x => !x.moved && x.login.toLowerCase() === lg && checkPw(x, pw));
      if (u) { hit = { u, sc }; break; }
    }
    if (!hit) {
      const ee = (REG.edus || []).find(x => x.login === lg && checkPw(x, pw));
      if (ee) { if (ee.active === false) return send(res, 403, { error: 'Hisob faol emas' }); tries.delete(ip); tries.delete(lk); trackLogin(ee, req, b, true); return send(res, 200, { token: mk(ee.id, '_e') }); }
      const ci = REG.cert.issuers.find(x => x.login === lg && checkPw(x, pw));
      if (ci) { if (ci.active === false) return send(res, 403, { error: 'Hisob faol emas' }); tries.delete(ip); tries.delete(lk); trackLogin(ci, req, b, true); return send(res, 200, { token: mk(ci.id, '_c') }); }
      const gg = (REG.guests || []).find(x => x.login === lg && checkPw(x, pw));
      if (gg) { tries.delete(ip); tries.delete(lk); trackLogin(gg, req, b, true); return send(res, 200, { token: mk(gg.id, '_g') }); }
      t.n++; tries.set(ip, t); lgFail(); return send(res, 401, { error: 'Login yoki parol noto\u2018g\u2018ri' });
    }
    if (hit.sc.active === false) return send(res, 403, { error: 'Maktab hisobi to\u2018xtatilgan. Katta admin bilan bog\u2018laning' });
    useSchool(hit.sc.id);   // bloklangan yoki muddati tugagan bo'lsa ham kiradi: faqat profil va to'lov ko'rinadi
    tries.delete(ip); tries.delete(lk); trackLogin(hit.u, req, b);
    return send(res, 200, { token: mk(hit.u.id, hit.sc.id) });
  }
  if (url === '/api/public' && req.method === 'GET') return send(res, 200, pubInfo());
  if (url === '/api/prof/new' && req.method === 'POST') {   // faqat vaqtinchalik profil: shaxsiy ID beriladi
    const ip = clientIp(req), key = 'pn|' + ip, t = tries.get(key) || { n: 0, at: Date.now() + 36e5 }; if (Date.now() > t.at) { t.n = 0; t.at = Date.now() + 36e5; }
    if (t.n >= 6) return send(res, 429, { error: 'Juda ko‘p urinish. Bir soatdan so‘ng urinib ko‘ring' }); if (b.website) return send(res, 200, { ok: 1 });
    const name = S(b.name, 80).trim(), contact = S(b.contact, 80).trim(), birth = normBd(b.birth);
    if (name.length < 3) return send(res, 400, { error: 'Ism-familiyangizni yozing' }); if (contact.length < 5) return send(res, 400, { error: 'Telefon raqamingizni yozing' });
    if (!birth) return send(res, 400, { error: 'Tug‘ilgan kuningizni kiriting' }); t.n++; tries.set(key, t);
    const cr = genCreds(name), gid = 'g' + crypto.randomBytes(5).toString('hex'), g = Object.assign({ id: gid, role: 'guest', prof: true, active: true, name, contact, school: '', birth, login: cr.login, pwe: encPw(cr.pass), created: today() }, hp(cr.pass));
    REG.guests.push(g); saveReg(); return send(res, 200, { ok: 1, login: cr.login, pass: cr.pass, pid: pidOf(g) });
  }
  if (url === '/api/cert/apply' && req.method === 'POST') return certApply(req, res, b);
  if (url === '/api/myid/new' && req.method === 'POST') return myidNew(req, res, b);
  if ((url === '/api/psy/open' || url === '/api/psy/submit') && req.method === 'POST') return psyPublic(req, res, b, url.slice(9));
  if (url === '/api/cert/info' && req.method === 'GET') return send(res, 200, { types: REG.cert.types.filter(t => t.active !== false).map(t => ({ id: t.id, name: t.name, subs: t.subs, pass: t.pass, mins: t.mins, months: t.months })) });
  if (url === '/api/adm/info' && req.method === 'GET') return send(res, 200, { open: !!REG.adm.open, examAt: REG.adm.examAt || '', univs: univList().map(x => ({ id: x.id, name: x.name, track: x.track })), kgs: REG.list.filter(x => x.type === 'kg' && x.active !== false).map(x => ({ id: x.id, name: x.name })), season: REG.adm.season, mins: REG.adm.mins, dirs: EX.DIRS.map(x => ({ id: x.id, track: x.track, name: x.name, years: x.years, sub: x.sub })), tracks: EX.TRACKS });
  if (url === '/api/adm/apply' && req.method === 'POST') return admApply(req, res, b);
  if (url === '/api/kg/apply' && req.method === 'POST') return kgApply(req, res, b);
  if (url === '/api/letter' && req.method === 'POST') {   // login qilmasdan katta (bosh) adminga xat yuborish; yuboruvchiga vaqtinchalik profil beriladi
    const ip = clientIp(req), key = 'lt|' + ip;
    const t = tries.get(key) || { n: 0, at: Date.now() + 36e5 };
    if (Date.now() > t.at) { t.n = 0; t.at = Date.now() + 36e5; }
    if (t.n >= 5) return send(res, 429, { error: 'Juda ko\u2018p xat yubordingiz. Bir soatdan so\u2018ng qayta urinib ko\u2018ring' });
    if (b.website) return send(res, 200, { ok: 1 });   // bot tuzog'i
    const name = S(b.name, 80).trim(), contact = S(b.contact, 80).trim(), school = S(b.school, 80).trim(), text = S(b.text, 2000).trim();
    if (name.length < 2) return send(res, 400, { error: 'Ismingizni yozing' });
    if (text.length < 5) return send(res, 400, { error: 'Xat matnini yozing' });
    t.n++; tries.set(key, t);
    const cr = genCreds(name), gid = 'g' + crypto.randomBytes(5).toString('hex');
    REG.guests.push(Object.assign({ id: gid, role: 'guest', active: true, name, contact, school, login: cr.login, pwe: encPw(cr.pass), created: today() }, hp(cr.pass)));
    if (REG.guests.length > 2000) REG.guests = REG.guests.slice(-2000);
    REG.letters.push({ id: 'l' + crypto.randomBytes(5).toString('hex'), name, contact, school, text, at: new Date(now()).toISOString(), read: false, gid, replies: [] });
    if (REG.letters.length > 1500) REG.letters = REG.letters.slice(-1500);
    saveReg(); return send(res, 200, { ok: 1, login: cr.login, pass: cr.pass });
  }
  const u = auth(req);
  if (!u) return send(res, 401, { error: 'Qayta kiring' });
  if (u.role === 'super') return superRoute(req, res, url, b);
  if (url.startsWith('/api/adm/') && req.method === 'POST' && (u.role === 'guest' || u.role === 'student')) return admUser(u, url, b, res);
  if (url.startsWith('/api/sadm/') && req.method === 'POST' && u.role === 'student') return sadmUser(u, url, b, res);
  if (url === '/api/enter' && req.method === 'POST' && !['edu', 'cert', 'super'].includes(u.role)) return enterAcc(u, res, b);
  if (url === '/api/me/phone' && req.method === 'POST' && !['edu', 'cert', 'super'].includes(u.role)) {   // har kim o'z telefon raqamini qo'sha oladi
    const ph = S(b.phone, 20).trim(), cur = u.role === 'guest' ? u.contact : u.phone;
    if (b.birth !== undefined || b.addr !== undefined) { if (b.birth) { const bd = normBd(b.birth); if (!bd) return send(res, 400, { error: 'Tug‘ilgan sana noto‘g‘ri (KK.OO.YYYY)' }); u.birth = bd; } if (b.addr !== undefined) u.addr = S(b.addr, 120).trim(); if (!ph) { if (u.role === 'guest') saveReg(); else save(); return send(res, 200, { ok: 1, phone: cur || '', birth: u.birth || '', addr: u.addr || '' }); } }
    if (!ph) return send(res, 200, { ok: 1, phone: cur || '' });
    const np = normPhone(ph); if (!np) return send(res, 400, { error: 'Telefon raqami noto‘g‘ri (masalan: +998 90 123 45 67)' });
    if (u.role === 'guest') { u.contact = np; saveReg(); } else { u.phone = np; save(); }
    return send(res, 200, { ok: 1, phone: np });
  }
  if (url.startsWith('/api/bank/') && req.method === 'POST' && (u.role === 'guest' || (!['edu', 'cert', 'super'].includes(u.role) && (!req.pay || req.pay === 'expired')))) return bankUser(u, url, b, res);
  if (url.startsWith('/api/role/') && req.method === 'POST' && !['guest', 'edu', 'cert', 'super'].includes(u.role)) return roleRoute(u, url, b, res);
  if (url.startsWith('/api/psy/') && req.method === 'POST' && !['guest', 'edu', 'cert', 'super'].includes(u.role) && !req.pay) return psyStaff(u, url, b, res);
  if (url.startsWith('/api/sx/') && req.method === 'POST' && !['guest', 'edu', 'cert', 'super'].includes(u.role) && !req.pay) return sxRoute(u, url, b, res);
  if (url.startsWith('/api/myid/') && req.method === 'POST' && (u.role === 'guest' || (!['edu', 'cert', 'super'].includes(u.role) && (!req.pay || req.pay === 'myid')))) return myidUser(u, url, b, res);
  if (url.startsWith('/api/grad/') && req.method === 'POST' && db.univ && u.role === 'student' && !req.pay) return gradUser(u, url, b, res);
  if (url.startsWith('/api/cert/') && req.method === 'POST' && (u.role === 'guest' || (!['edu', 'cert', 'super'].includes(u.role) && !req.pay))) return certUser(u, url, b, res);
  if (u.role === 'guest') return guestRoute(req, res, url, b, u);
  if (u.role === 'cert') return certIssuerRoute(req, res, url, b, u);
  if (u.role === 'edu') return eduRoute(req, res, url, b, u);
  if (req.pay) {   // cheklangan hisob: faqat o'z profili va to'lov ma'lumoti
    if (url === '/api/data' && req.method === 'GET') return send(res, 200, payView(u, req.pay));
    return send(res, 403, { error: 'Hisob cheklangan. To\u2018lov qiling yoki maktab adminiga murojaat qiling' });
  }
  if (!u.sn || Date.now() - u.sn.t > 3e5) { u.sn = { t: Date.now(), ip: clientIp(req), cc: clientCc(req), dev: devOf(req) }; save(); }
  if (!u.active && url !== '/api/data' && url !== '/api/tr/answer') return send(res, 403, { error: 'Hisobingiz faol emas: yangi maktab taklifini kuting' });
  if (url === '/api/data' && req.method === 'GET') return send(res, 200, view(u));
  if (url === '/api/kg/decide' && req.method === 'POST') return db.kg && isStaff(u) ? kgDecide(u, b, res) : send(res, 403, { error: 'Ruxsat yo‘q' });
  if (url === '/api/sadm/decide' && req.method === 'POST') return !db.kg && !db.univ && isStaff(u) ? sadmDecide(u, b, res) : send(res, 403, { error: 'Ruxsat yo‘q' });
  if (url === '/api/tr/list' && req.method === 'GET') return canTr(u) ? send(res, 200, trList()) : send(res, 403, { error: 'Ruxsat yo\u2018q' });
  if (url.startsWith('/api/tr/') && req.method === 'POST') return trRoute(u, url, b, res);
  if (url === '/api/mm/img' && req.method === 'POST') {   // bitta rasm yoki fayl mazmuni (ko'rish huquqi tekshiriladi)
    const r = mmVisible(u).find(x => x.id === String(b.id || '').slice(0, 30)), i = +b.i;
    const a = r && (b.k === 'file' ? r.files : r.imgs), it = a && a[i];
    if (!it) return send(res, 404, { error: 'Topilmadi' });
    return send(res, 200, { d: b.k === 'file' ? it.d : it });
  }
  if (url === '/api/save' && req.method === 'POST') { const errs = apply(u, b); save(); const v = view(u); v.errs = errs; return send(res, 200, v); }
  /* Super parol: faqat direktor qo'sha oladi. Bir martalik kod xodimning o'z kundaligida (Profil) ko'rinadi, xodim uni direktorga aytadi */
  const spTarget = () => { const l2 = SL(b.login, 40).trim().toLowerCase(); return l2 ? db.users.find(x => x.login.toLowerCase() === l2) : null; };
  if (url === '/api/sp/send' && req.method === 'POST') {
    if (u.role !== 'director') return send(res, 403, { error: 'Super parolni faqat direktor qo\u2018sha oladi' });
    const t2 = spTarget();
    if (!t2) return send(res, 404, { error: 'Bunday login topilmadi' });
    const now = Date.now();
    if (t2.spc && now - t2.spc.at < 6e4) return send(res, 429, { error: 'Yangi kodni 1 daqiqadan so\u2018ng yuborasiz' });
    const code = genCode();
    t2.spc = { e: encPw(code), h: spHash(code), exp: now + 6e5, tries: 0, at: now };
    save(); return send(res, 200, { ok: true, name: t2.name });
  }
  if (url === '/api/sp/confirm' && req.method === 'POST') {
    if (u.role !== 'director') return send(res, 403, { error: 'Super parolni faqat direktor qo\u2018sha oladi' });
    const t2 = spTarget();
    if (!t2) return send(res, 404, { error: 'Bunday login topilmadi' });
    const c = t2.spc;
    if (!c || c.exp < Date.now()) return send(res, 400, { error: 'Kod yo\u2018q yoki muddati tugagan. Avval \u00abKod yuborish\u00bb ni bosing' });
    const code = S(b.code, 12).trim(), sp = String(b.sp || '').trim();
    const fail = m => { c.tries++; if (c.tries >= 5) delete t2.spc; save(); return send(res, 400, { error: m }); };
    if (!same(spHash(code), c.h)) return fail('Kod noto\u2018g\u2018ri');
    if (!/^[A-Za-z0-9]{5}$/.test(sp)) return fail('Super parol roppa-rosa 5 ta harf yoki raqamdan iborat bo\u2018lsin');
    const hh = spHash(sp);
    for (const sc of REG.list) if (DBS[sc.id].users.some(x => x !== t2 && x.sph && same(x.sph, hh))) return fail('Bu super parol band. Boshqasini yozing');
    t2.spe = encPw(sp); t2.sph = hh; delete t2.spc;
    save(); return send(res, 200, view(u));
  }
  if (url === '/api/sp/admin' && req.method === 'POST') {   // faqat o'chirish ('-'): qo'shish kod orqali
    if (u.role !== 'director') return send(res, 403, { error: 'Faqat direktor' });
    const t2 = db.users.find(x => x.id === S(b.uid, 40));
    if (!t2) return send(res, 404, { error: 'Foydalanuvchi topilmadi' });
    if (String(b.sp || '').trim() !== '-') return send(res, 400, { error: 'Super parol faqat kod orqali qo\u2018shiladi' });
    delete t2.spe; delete t2.sph; delete t2.spc; save(); return send(res, 200, view(u));
  }
  if (url === '/api/my-teach' && req.method === 'POST') {   // o'qituvchi o'zi qaysi sinfda qaysi fandan dars berishini belgilaydi
    if (!(isTch(u) || (isStaff(u) && u.teach))) return send(res, 403, { error: 'Siz o\u2018qituvchilik qilmaysiz' });
    const cid = S(b.cid, 20), sub = S(b.sub, 20), k = cid + '|' + sub;
    if (!db.classes.some(x => x.id === cid) || !db.subjects.some(x => x.id === sub)) return send(res, 400, { error: 'Sinf va fanni tanlang' });
    u.tc = u.tc || [];
    if (b.act === 'del') u.tc = u.tc.filter(x => x !== k);
    else {
      const cur = db.schedule.filter(x => x.cid === cid && (!x.to || x.to >= today()));
      if (db.schedule.some(x => x.cid === cid && x.sub === sub && (x.t === u.id || x.t2 === u.id) && (!x.to || x.to >= today())) || u.tc.includes(k)) return send(res, 400, { error: 'Bu sinf va fan sizda allaqachon bor' });
      if (cur.length && !cur.some(x => x.sub === sub)) return send(res, 400, { error: 'Bu sinfda bu fan o\u2018tilmaydi (dars jadvalida yo\u2018q)' });
      if (cur.some(x => x.cid === cid && x.sub === sub && (x.t || x.t2))) return send(res, 400, { error: 'Bu sinfda bu fan jadvalda boshqa o\u2018qituvchiga biriktirilgan' });
      if (!u.tc.includes(k)) u.tc.push(k); u.subs = u.subs || []; if (!u.subs.includes(sub)) u.subs.push(sub); }
    save(); return send(res, 200, view(u));
  }
  if (url === '/api/std-holidays' && req.method === 'POST') {
    if (!isStaff(u)) return send(res, 403, { error: 'Ruxsat yo\u2018q' });
    PD.HOLIDAYS.forEach(h => { if (!(REG.hdel || []).includes(h.id) && !db.hol.some(x => x.id === h.id)) db.hol.push(Object.assign({}, h)); });
    db.cfg.quarters = PD.QUARTERS; save();
    return send(res, 200, view(u));
  }
  if (url === '/api/gen-topics' && req.method === 'POST') {   // faqat mavzular; dars jadvali o'zgarmaydi
    if (!isStaff(u)) return send(res, 403, { error: 'Ruxsat yo\u2018q' });
    const n = autoTopics(true); save(); const v = view(u); v.imp = { topics: n }; return send(res, 200, v);
  }
  if (url === '/api/import-plan' && req.method === 'POST') {
    if (!isStaff(u)) return send(res, 403, { error: 'Ruxsat yo\u2018q' });
    const imp = importPlan(); save(); const v = view(u); v.imp = imp; return send(res, 200, v);
  }
  if (url === '/api/election' || url === '/api/vote' || url === '/api/president') {
    if (req.method !== 'POST') return send(res, 405, { error: 'Noto\u2018g\u2018ri so\u2018rov' });
    const cl = db.classes.find(x => x.id === (url === '/api/vote' ? u.cid : b.cid));
    if (!cl) return send(res, 404, { error: 'Sinf topilmadi' });
    const mgr = isStaff(u) || cl.head === u.id;
    const stu = id => db.users.find(x => x.id === id && x.role === 'student' && x.cid === cl.id);
    if (url === '/api/election') {
      if (!mgr) return send(res, 403, { error: 'Ruxsat yo\u2018q' });
      if (b.act === 'open') cl.elec = { open: true, votes: {} }; else if (cl.elec) cl.elec.open = false;
    } else if (url === '/api/vote') {
      if (u.role !== 'student' || !cl.elec || !cl.elec.open || !stu(b.cand)) return send(res, 400, { error: 'Saylov ochiq emas' });
      cl.elec.votes[u.id] = b.cand;
    } else {
      if (!mgr) return send(res, 403, { error: 'Sardorni faqat sinf rahbari tayinlaydi' });
      cl.pres = stu(b.sid) ? b.sid : '';
    }
    save(); return send(res, 200, view(u));
  }
  if (url === '/api/request' && req.method === 'POST') {   // maktab admini / direktor: o'quvchi yoki o'qituvchi qo'shish so'rovi (ta'lim boshqaruvchisiga)
    if (!(isStaff(u) || isAdm(u))) return send(res, 403, { error: 'Ruxsat yo\u2018q' });
    const kind = b.kind === 'teacher' ? 'teacher' : 'student', name = S(b.name, 80).trim(); if (name.length < 3) return send(res, 400, { error: 'F.I.Sh ni kiriting' });
    const key = 'rq|' + CUR + '|' + u.id, t = tries.get(key) || { n: 0, at: Date.now() + 36e5 }; if (Date.now() > t.at) { t.n = 0; t.at = Date.now() + 36e5; } if (t.n >= 40) return send(res, 429, { error: 'Juda ko\u2018p so\u2018rov' }); t.n++; tries.set(key, t);
    const sc0 = REG.list.find(x => x.id === CUR);
    REG.reqs.push({ id: 'r' + crypto.randomBytes(5).toString('hex'), sid: CUR, sname: sc0 ? sc0.name : '', from: u.id, fromName: u.name, fromRole: u.role, kind, name, birth: isDate(b.birth) ? b.birth : '', cls: S(b.cls, 40), phone: S(b.phone, 20), note: S(b.note, 300), at: new Date(now()).toISOString(), st: 'new', resp: '' });
    REG.reqs = REG.reqs.slice(-1000); saveReg(); return send(res, 200, { ok: 1 });
  }
  if (url === '/api/sms/resend' && req.method === 'POST') {   // xodimga login/parolni SMS bilan qayta yuborish
    if (!isStaff(u)) return send(res, 403, { error: 'Ruxsat yo\u2018q' });
    const x = db.users.find(k => k.id === S(b.uid, 20)); if (!x || !x.phone) return send(res, 400, { error: 'Bu xodimda telefon raqami yo\u2018q' });
    const pw = x.pwe ? decPw(x.pwe) : ''; if (!pw) return send(res, 400, { error: 'Parol topilmadi: avval «Parol» tugmasi bilan yangisini qo\u2018ying' });
    queueSms(x, pw); return send(res, 200, { ok: 1 });
  }
  if (url === '/api/year' && req.method === 'POST') {   // o'quv yili davomiyligi (direktor/admin) va qo'lda keyingi sinfga o'tkazish
    if (!(u.role === 'director' || isAdm(u))) return send(res, 403, { error: 'Ruxsat yo\u2018q' });
    const y = db.cfg.year || (db.cfg.year = {});
    if (b.act === 'promote') { const r = (db.univ ? promoteUniv(true) : db.kg ? promoteKg(true) : promoteSchool(true)); const v = view(u); v.promoted = r; return send(res, 200, v); }
    const len = +b.len, unit = S(b.unit, 3);
    if (!(len > 0) || !YU[unit]) return send(res, 400, { error: 'Davomiylikni to\u2018g\u2018ri kiriting' });
    if (len * YU[unit] < 5000) return send(res, 400, { error: 'O\u2018quv yili kamida 5 soniya bo\u2018lishi kerak' });
    y.len = len; y.unit = unit; y.auto = !!b.auto; y.last = Math.min(12, Math.max(4, Math.round(+b.last || 11)));
    if (b.restart) y.start = Date.now(); else if (!y.start) y.start = (!y.auto || ACAD0 + yearLen(y) > Date.now()) ? ACAD0 : Date.now();
    save(); return send(res, 200, view(u));
  }
  if (url === '/api/sched-publish' && req.method === 'POST') {   // tanlangan chorak jadvalini (qoralamani) hamma sinf yozilgach yuklash
    if (!isStaff(u)) return send(res, 403, { error: 'Ruxsat yo\u2018q' });
    const Qs = db.cfg.quarters && db.cfg.quarters.length ? db.cfg.quarters : PD.QUARTERS, T = Qs.find(k => k.n === +b.q);
    if (!T) return send(res, 400, { error: 'Chorak noto\u2018g\u2018ri' });
    const inQ = x => (x.from || '') <= T.to && (!x.to || x.to >= T.from), drafts = db.schedule.filter(x => x.dr && inQ(x));
    if (b.act === 'discard') { db.schedule = db.schedule.filter(x => !(x.dr && inQ(x))); save(); const v = view(u); v.discarded = drafts.length; return send(res, 200, v); }
    if (!drafts.length) return send(res, 400, { error: T.n + '-chorak uchun yuklanadigan qoralama jadval yo\u2018q' });
    const fut = new Set(db.subjects.filter(s => s.name === FUTURE).map(s => s.id)), have = new Set(db.schedule.filter(x => inQ(x) && !fut.has(x.sub)).map(x => x.cid));
    const missing = db.classes.filter(c => !have.has(c.id)).map(c => c.name);
    if (missing.length) return send(res, 400, { error: 'Hamma sinf jadvali yozilmagan. Jadvali yo\u2018q sinflar: ' + missing.join(', '), missing });
    drafts.forEach(x => { delete x.dr; }); trackSched(); save(); const v = view(u); v.published = drafts.length; return send(res, 200, v);
  }
  if (url === '/api/sched-copy' && req.method === 'POST') {   // oldingi chorak jadvalini tanlangan chorakka ko'chirish
    if (!isStaff(u)) return send(res, 403, { error: 'Ruxsat yo\u2018q' });
    const Qs = db.cfg.quarters && db.cfg.quarters.length ? db.cfg.quarters : PD.QUARTERS, T = Qs.find(k => k.n === +b.q), P = T && Qs.find(k => k.n === T.n - 1);
    if (!T || !P) return send(res, 400, { error: 'Oldingi chorak jadvali yo\u2018q' });
    const seen = new Set(), src = db.schedule.filter(x => !x.dr && (!x.from || x.from <= P.to) && (!x.to || x.to >= P.to)).sort((a, c) => (c.from || '').localeCompare(a.from || '')).filter(x => { const k = x.cid + '|' + x.d + '|' + x.s; if (seen.has(k)) return false; seen.add(k); return true; });
    let n2 = 0;
    for (const e of src) { if (db.schedule.some(x => x.cid === e.cid && x.d === e.d && x.s === e.s && (x.from || '') === T.from)) continue; db.schedule.push(Object.assign({}, e, { from: T.from, to: T.to, dr: 1 })); n2++; }
    if (!n2) return send(res, 400, { error: 'Ko\u2018chiriladigan dars topilmadi (yoki allaqachon ko\u2018chirilgan)' });
    trackSched(); save(); const v = view(u); v.copied = n2; return send(res, 200, v);
  }
  if (url === '/api/qgrade' && req.method === 'POST') {   // chorak bahosi: barcha baholar o'rtachasi -> 5/4/3/2, bitta tugma bilan "Baho qo'yish"
    const st = isStaff(u), tch = isTch(u);
    if (!st && !tch) return send(res, 403, { error: 'Ruxsat yo\u2018q' });
    const Qs = db.cfg.quarters && db.cfg.quarters.length ? db.cfg.quarters : PD.QUARTERS, rg = Qs.find(k => k.n === +b.q);
    if (!rg) return send(res, 400, { error: 'Chorakni tanlang' });
    const open = new Date(Date.parse(rg.to + 'T00:00:00Z') - 6 * 864e5).toISOString().slice(0, 10);
    if (today() < open) return send(res, 400, { error: rg.n + '-chorak bahosini ' + open + ' dan (chorak oxirgi haftasidan) boshlab qo\u2018yish mumkin' });
    const hasSub = (cid, sid) => db.schedule.some(x => x.cid === cid && x.sub === sid && liveSch(x));
    let pairs = [];
    if (b.all) { for (const c of db.classes) for (const f of db.subjects) { if (f.name === FUTURE) continue; if (st ? hasSub(c.id, f.id) : teachPair(u, c.id, f.id)) pairs.push([c.id, f.id]); } }
    else {
      const cid = S(b.cid, 20), sub = S(b.sub, 20);
      if (!db.classes.some(c => c.id === cid)) return send(res, 400, { error: 'Sinfni tanlang' });
      if (sub === '*') { if (!st) return send(res, 403, { error: 'Ruxsat yo\u2018q' }); for (const f of db.subjects) if (f.name !== FUTURE && hasSub(cid, f.id)) pairs.push([cid, f.id]); }
      else { if (!db.subjects.some(f => f.id === sub)) return send(res, 400, { error: 'Fanni tanlang' }); if (!st && !teachPair(u, cid, sub)) return send(res, 403, { error: 'Siz bu sinfda bu fandan dars bermaysiz' }); pairs.push([cid, sub]); }
    }
    const mark = p => p >= 86 ? 5 : p >= 71 ? 4 : p >= 55 ? 3 : 2; let n = 0, none = 0;
    for (const [cid, sub] of pairs) {
      for (const stu of db.users.filter(x => x.role === 'student' && x.active !== false && !x.moved && x.cid === cid)) {
        const id = stu.id + '|' + sub + '|' + rg.n, gs = db.grades.filter(x => x.sid === stu.id && x.sub === sub && x.max > 0 && x.date >= rg.from && x.date <= rg.to), i = db.qgr.findIndex(k => k.id === id);
        if (!gs.length) { if (i >= 0) db.qgr.splice(i, 1); none++; continue; }
        const pct = Math.round(gs.reduce((t, x) => t + x.sc / x.max, 0) / gs.length * 100), rec = { id, sid: stu.id, cid, sub, q: rg.n, pct, mark: mark(pct), n: gs.length, date: today(), t: u.id };
        if (i >= 0) db.qgr[i] = rec; else db.qgr.push(rec);
        n++;
      }
    }
    save(); const v = view(u); v.qres = { n, none, pairs: pairs.length }; return send(res, 200, v);
  }
  if (url === '/api/password' && req.method === 'POST') {
    if (!checkPw(u, String(b.old || '').trim())) return send(res, 400, { error: 'Hozirgi parol noto\u2018g\u2018ri' });
    if (String(b.pass || '').trim().length < 4) return send(res, 400, { error: 'Parol kamida 4 belgi bo\u2018lsin' });
    setPw(u, String(b.pass).trim()); save();
    return send(res, 200, { ok: 1 });
  }
  send(res, 404, { error: 'Topilmadi' });
}

load();
/* ---- Platforma: boshqaruv markaziga jurnal (CONTROL_URL va PLATFORM_KEY berilsa yoqiladi) ---- */
const PL_URL = process.env.CONTROL_URL, PL_KEY = process.env.PLATFORM_KEY, PL_ON = !!(PL_URL && PL_KEY), PL_Q = []; let PL_BUSY = false;
function PL_log(ev) {
  if (!PL_ON) return;
  if (PL_Q.length > 3000) PL_Q.shift();
  PL_Q.push(Object.assign({ svc: 'kundalik', t: Date.now() }, ev)); PL_pump();
}
async function PL_pump() {
  if (PL_BUSY || !PL_Q.length) return; PL_BUSY = true;
  while (PL_Q.length) {
    const batch = PL_Q.slice(0, 50);
    try { const r = await fetch(PL_URL + '/api/log', { method: 'POST', headers: { 'content-type': 'application/json', 'x-platform-key': PL_KEY }, body: JSON.stringify({ events: batch }), signal: AbortSignal.timeout(4000) }); if (!r.ok) throw 0; PL_Q.splice(0, batch.length); } catch (e) { break; }
  }
  PL_BUSY = false; setTimeout(PL_pump, 5000).unref();
}
function PL_dec(tok) { try { const d = JSON.parse(Buffer.from(String(tok || '').replace('Bearer ', '').split('.')[0], 'base64url')); return d && d.exp >= Date.now() ? d : null; } catch (e) { return null; } }
function PL_who(req) {   // tokendan kim ekanini o'qiydi (faqat o'qish; maktab bazasini almashtirmaydi)
  const d = PL_dec(req.headers.authorization); if (!d) return null;
  if (d.s === '*') return { user: 'super', role: 'super' };
  if (d.s === '_g') { const g = (REG.guests || []).find(x => x.id === d.id); return { user: g ? (g.name || g.id) : d.id, role: 'guest' }; }
  if (d.s === '_c') return { user: d.id, role: 'cert' };
  if (d.s === '_e') return { user: d.id, role: 'edu' };
  const x = DBS[d.s || 'main'], u = x && x.users && x.users.find(y => y.id === d.id);
  return u ? { user: (u.login || u.id) + '@' + (d.s || 'main'), role: u.role, name: u.name } : { user: d.id + '@' + (d.s || 'main'), role: '?' };
}
function PL_hook(req, res, url, b) {
  if (!PL_ON) return;
  const ip = clientIp(req); let cap = ''; const oe = res.end;
  res.end = function (c) { if (typeof c === 'string' && c.length < 4000) cap = c; return oe.apply(this, arguments); };
  res.on('finish', () => {
    try {
      const code = res.statusCode; let j = {}; try { j = JSON.parse(cap); } catch (e) { }
      if (url === '/api/login') {
        const lg = String(b.login || '').toLowerCase().slice(0, 40);
        if (code === 200 && j.token) { const d = PL_dec(j.token), w = PL_who({ headers: { authorization: j.token } }); PL_log({ type: 'login', user: w ? w.user : lg, role: w ? w.role : '?', ip, msg: 'Kirdi', meta: w && w.name ? { name: w.name } : undefined }); }
        else PL_log({ type: code === 429 ? 'security' : 'login_fail', user: lg, ip, msg: j.error || ('HTTP ' + code) });
        return;
      }
      if (code >= 500) return PL_log({ type: 'error', ...(PL_who(req) || {}), ip, msg: 'HTTP ' + code + ' ' + url, meta: { path: url } });
      if (req.method === 'POST' && code < 400 && !/^\/api\/(heartbeat|ping|track|psy\/open|sx\/start)/.test(url)) {
        const w = PL_who(req); if (!w) return;
        const cols = url === '/api/save' && b && b.cols ? ' [' + Object.keys(b.cols).slice(0, 8).join(', ') + ']' : '';
        PL_log({ type: 'action', user: w.user, role: w.role, ip, msg: url.replace(/^\/api\//, '') + cols, meta: w.name ? { name: w.name } : undefined });
      }
    } catch (e) { }
  });
}
http.createServer((req, res) => {
  const url = req.url.split('?')[0], t0 = process.hrtime.bigint();
  res.on('finish', () => { const ms = Number(process.hrtime.bigint() - t0) / 1e6; LAT.push(ms); if (LAT.length > 300) LAT.shift(); REQN++; if (res.statusCode >= 500) ERRN++; });
  if (req.method === 'GET' && (url === '/' || url === '/index.html')) return serveStatic(req, res, 'index.html', 'text/html; charset=utf-8', { 'Accept-CH': 'Sec-CH-UA-Model, Sec-CH-UA-Platform, Sec-CH-UA-Platform-Version', 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'" });
  const PWA = { '/manifest.webmanifest': ['application/manifest+json', 'manifest.webmanifest'], '/sw.js': ['application/javascript', 'sw.js'], '/app.js': ['application/javascript; charset=utf-8', 'app.js'], '/style.css': ['text/css; charset=utf-8', 'style.css'], '/icon-192.png': ['image/png', 'icon-192.png'], '/icon-512.png': ['image/png', 'icon-512.png'] };
  if (req.method === 'GET' && PWA[url]) return serveStatic(req, res, PWA[url][1], PWA[url][0], /icon/.test(url) ? { 'Cache-Control': 'public, max-age=86400' } : null);
  if (req.method === 'GET' && url === '/health') return send(res, 200, { ok: true, svc: 'kundalik' });
  if (!url.startsWith('/api/')) return send(res, 404, { error: 'Topilmadi' });
  let body = '';
  req.on('data', c => { body += c; if (body.length > 2e6) req.destroy(); });
  req.on('end', () => { let pb = {}; try { pb = body ? JSON.parse(body) : {}; PL_hook(req, res, url, pb); route(req, res, url, pb); } catch (e) { if (!(e instanceof SyntaxError)) PL_log({ type: 'error', ip: clientIp(req), msg: String(e && e.message || e).slice(0, 200) + ' (' + url + ')', meta: { path: url } }); send(res, 400, { error: 'Noto\u2018g\u2018ri so\u2018rov' }); } });
}).listen(...[PORT].concat(process.env.HOST ? [process.env.HOST] : []), () => console.log('Kundalik ishlayapti: http://localhost:' + PORT));
setInterval(yearTick, 1000).unref(); setTimeout(() => { try { acadMigrate(); } catch (e) {} }, 2500).unref(); setInterval(() => { try { payrollTick(); } catch (e) {} }, 36e5).unref(); setTimeout(() => { try { payrollTick(); } catch (e) {} }, 8000).unref(); setInterval(syncEdHol, 36e5).unref(); setTimeout(() => { try { myidSweep(); } catch (e) {} }, 9000).unref(); setInterval(() => { try { myidSweep(); } catch (e) {} }, 36e5).unref(); setTimeout(syncEdHol, 3000).unref();
setInterval(() => { const n = Date.now(); for (const [k, v] of tries) if (v.at < n) tries.delete(k); }, 6e5).unref();
