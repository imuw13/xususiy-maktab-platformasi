'use strict';
/* Platforma sinovi: boshqaruv, xmp.id, xmp.bank va shlyuz birga ishga tushiriladi.  node tests/platform.test.js */
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'plat-'));
const KEY = 'test-key-' + Math.random().toString(36).slice(2), GW = 4100, P = { control: 4110, id: 4111, bank: 4112, psy: 4113 };
const procs = []; let failed = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const env = x => Object.assign({}, process.env, { PLATFORM_KEY: KEY, HOST: '127.0.0.1', CONTROL_URL: 'http://127.0.0.1:' + P.control, ID_URL: 'http://127.0.0.1:' + P.id, BANK_URL: 'http://127.0.0.1:' + P.bank, PSY_URL: 'http://127.0.0.1:' + P.psy, PSY_ADMIN_PASSWORD: 'psyadminpass12', MAIN_URL: 'http://127.0.0.1:4199', OWNER_PASSWORD: 'ownerpass12345', ID_ADMIN_PASSWORD: 'idadminpass123', BANK_ADMIN_PASSWORD: 'bankadminpass1' }, x);
const start = (f, e) => { const c = spawn(process.execPath, [path.join(ROOT, f)], { env: env(e) }); c.stderr.on('data', d => process.stderr.write(d)); procs.push(c); return c; };
async function req(base, p, body, tok, extra) {
  const r = await fetch(base + p, { method: body === undefined ? 'GET' : 'POST', redirect: 'manual', headers: Object.assign({ 'content-type': 'application/json' }, tok ? { authorization: 'Bearer ' + tok } : {}, extra || {}), body: body === undefined ? undefined : JSON.stringify(body) });
  let j = {}; const tx = await r.text(); try { j = JSON.parse(tx); } catch (e) { j = { _text: tx }; } j._s = r.status; j._h = r.headers; return j;
}
const g = (p, b, t, x) => req('http://127.0.0.1:' + GW, p, b, t, x);
const direct = (port, p, b, t, x) => req('http://127.0.0.1:' + port, p, b, t, x);

(async () => {
  try {
    start('services/control/server.js', { PORT: P.control, DATA_DIR: TMP + '/control' });
    start('services/id/server.js', { PORT: P.id, DATA_DIR: TMP + '/id' });
    start('gateway.js', { PORT: GW });
    await sleep(1500);

    /* ---- shlyuz va xmp.id ---- */
    let r = await g('/id');
    ok(r._s === 301 && r._h.get('location') === '/id/', 'shlyuz: /id -> /id/ yo\u2018naltiradi');
    r = await g('/id/');
    ok(r._s === 200 && /davlat hujjati/.test(r._text) && /xmp\.id/.test(r._text), 'xmp.id sahifasi ochiladi va \u00abdavlat hujjati emas\u00bb ogohlantirishi bor');
    r = await g('/id/internal/user/XMP-AAAAAAAA', undefined, null, { 'x-platform-key': KEY });
    ok(r._s === 404, 'ichki API shlyuz orqali tashqaridan yopiq');
    r = await direct(P.id, '/internal/user/XMP-AAAAAAAA');
    ok(r._s === 403, 'ichki API kalitsiz 403 beradi');
    r = await g('/id/_shared/base.css');
    ok(r._s === 200, 'umumiy CSS xizmat qiladi');

    const reg = (name, phone, pw) => g('/id/api/register', { name, birth: '2010-05-17', phone, pass: pw, dev: 'dev-' + name });
    r = await g('/id/api/register', { name: 'Ali', birth: '2010-05-17', phone: '+998901234567', pass: 'password1' });
    ok(r._s === 400, 'qisqa ism rad etiladi');
    r = await g('/id/api/register', { name: 'Ali Valiyev', birth: '2010-05-17', phone: '123', pass: 'password1' });
    ok(r._s === 400, 'noto\u2018g\u2018ri telefon rad etiladi');
    r = await g('/id/api/register', { name: 'Ali Valiyev', birth: '2010-05-17', phone: '+998901234567', pass: 'short' });
    ok(r._s === 400, 'qisqa parol rad etiladi');
    const u1 = await reg('Ali Valiyev', '+998901234567', 'password-ali');
    ok(u1._s === 200 && /^XMP-[A-Z0-9]{8}$/.test(u1.me.xid), 'ID olish: ' + (u1.me && u1.me.xid));
    const u2 = await reg('Vali Karimov', '90 765 43 21', 'password-vali');
    ok(u2._s === 200 && u2.me.phone === '+998907654321', 'telefon formati +998 ga keltiriladi');
    const X1 = u1.me.xid, X2 = u2.me.xid;

    r = await g('/id/api/login', { id: X1, pass: 'password-ali', dev: 'phone2' });
    ok(r._s === 200 && r.token, 'boshqa qurilmadan ID va parol bilan kirish');
    const t1 = r.token;
    r = await g('/id/api/me', undefined, t1);
    ok(r.me.devices.length === 2 && r.me.complete === true, 'qurilmalar ro\u2018yxatida 2 ta qurilma, profil to\u2018liq');
    r = await g('/id/api/login', { id: '+998901234567', pass: 'password-ali' });
    ok(r._s === 200 && r.me.xid === X1, 'telefon raqami bilan ham kirish mumkin');
    r = await g('/id/api/me', undefined, 'yolgon.token');
    ok(r._s === 401, 'soxta token rad etiladi');
    r = await g('/id/api/me/update', { phone: 'abc' }, t1);
    ok(r._s === 400, 'telefonni noto\u2018g\u2018ri yangilab bo\u2018lmaydi');
    r = await g('/id/api/me/password', { old: 'password-ali', pass: 'new-password-ali' }, t1);
    ok(r._s === 200, 'parol o\u2018zgartirildi');
    r = await g('/id/api/login', { id: X1, pass: 'password-ali' });
    ok(r._s === 401, 'eski parol endi ishlamaydi');
    r = await g('/id/api/login', { id: X1, pass: 'new-password-ali' });
    ok(r._s === 200, 'yangi parol ishlaydi');
    for (let i = 0; i < 9; i++) r = await g('/id/api/login', { id: X2, pass: 'xato-parol-' + i });
    ok(r._s === 429, 'ko\u2018p noto\u2018g\u2018ri urinishdan keyin 429');
    r = await g('/id/api/login', { id: X2, pass: 'password-vali' });
    ok(r._s === 429, 'bloklangan vaqtda to\u2018g\u2018ri parol ham vaqtincha qabul qilinmaydi');

    /* ---- bank: muddati o'tgan karta bilan oldindan to'ldirilgan baza ---- */
    fs.mkdirSync(TMP + '/bank', { recursive: true });
    fs.writeFileSync(TMP + '/bank/bank.json', JSON.stringify({ users: { [X1]: { xid: X1, name: 'Ali Valiyev', created: 1 } }, cards: { '2013030000000009': { no: '2013030000000009', kind: 'n1', owner: X1, title: 'eski', bal: 5000, exp: '01/20', st: 'active', created: 1 } } }));
    start('services/bank/server.js', { PORT: P.bank, DATA_DIR: TMP + '/bank' });
    await sleep(1500);

    const B = async (p, b, t) => g('/bank' + p, b, t);
    r = await g('/bank/');
    ok(r._s === 200 && /haqiqiy bank kartasi emas/i.test(r._text), 'bank sahifasida \u00abhaqiqiy bank kartasi emas\u00bb yozuvi bor');
    r = await B('/api/login', { id: X1, pass: 'yolgon' });
    ok(r._s === 401, 'bank: noto\u2018g\u2018ri ID paroli bilan kirib bo\u2018lmaydi');
    r = await B('/api/login', { id: 'XMP-ZZZZZZZZ', pass: 'x' });
    ok(r._s === 401, 'bank: ID yo\u2018q bo\u2018lsa kirib bo\u2018lmaydi');
    r = await B('/api/login', { id: X1, pass: 'new-password-ali' });
    ok(r._s === 200 && r.me.complete, 'bank: ID paroli bilan kirdi');
    const b1 = r.token;
    r = await B('/api/me', undefined, b1);
    ok(r.cards.length === 1 && r.cards[0].expired === true, 'muddati tugagan karta \u00abmuddati tugagan\u00bb deb ko\u2018rinadi');
    r = await B('/api/card/open', { kind: 'zzz' }, b1);
    ok(r._s === 400, 'noto\u2018g\u2018ri karta turi rad etiladi');
    r = await B('/api/card/open', { kind: 'n1' }, b1);   // eski muddati o'tgan ham hisobda (1 ta asosiy) -> 2-asosiy ochiladi
    ok(r._s === 200, 'asosiy karta ochildi (' + (r.cards && r.cards.length) + ' ta karta)');
    r = await B('/api/card/open', { kind: 's' }, b1);
    ok(r._s === 400, '2 ta asosiy kartadan ko\u2018p ochib bo\u2018lmaydi');
    r = await B('/api/me', undefined, b1);
    const c1 = r.cards.find(c => c.kind === 'n1' && !c.expired), cb1 = r.cards.find(c => c.kind === 'cb' && c.parent === c1.no), old = r.cards.find(c => c.expired);
    ok(c1 && cb1 && /^201303/.test(c1.no) && /^201900/.test(cb1.no), 'kundalikn1 (201303) va keshbek (201900) kartalari avtomatik');
    ok(!!c1.exp && /^\d\d\/\d\d$/.test(c1.exp), 'karta muddati MM/YY');

    r = await B('/api/login', { id: X2, pass: 'password-vali' });   // X2 hali bloklangan (429) bo'lishi mumkin
    let b2 = r.token;
    if (!b2) { await sleep(100); /* 429: ID tomonida vaqtincha bloklangan -> ID beruvchi orqali parolni tiklaymiz */
      const ad = await g('/id/api/admin/login', { pass: 'idadminpass123' }); ok(!!ad.token, 'ID beruvchi kirdi');
      const rs = await g('/id/api/admin/reset', { xid: X2 }, ad.token); ok(!!rs.pass, 'ID beruvchi parolni tikladi');
      global.ADTOK = ad.token; global.PW2 = rs.pass;
    }

    /* ---- bank boshqaruvi: to'ldirish ---- */
    const ba = await B('/api/admin/login', { pass: 'bankadminpass1' }); const at = ba.token;
    ok(!!at, 'bank boshqaruvchisi kirdi');
    r = await B('/api/admin/overview', undefined, at);
    ok(r.sup.bal === 10000000000, 'asosiy kartada 10 000 000 000 so\u2018m');
    r = await B('/api/admin/topup', { card: c1.no, amount: 1000000, note: 'sinov' }, at);
    ok(r._s === 200, 'karta to\u2018ldirildi');
    r = await B('/api/admin/topup', { card: c1.no, amount: -5 }, at);
    ok(r._s === 400, 'manfiy summa rad etiladi');
    r = await B('/api/admin/topup', { card: c1.no, amount: 1000 });
    ok(r._s === 401, 'boshqaruv tokenisiz to\u2018ldirib bo\u2018lmaydi');
    r = await B('/api/admin/overview', undefined, b1);
    ok(r._s === 401, 'oddiy foydalanuvchi tokeni bilan bank boshqaruviga kirib bo\u2018lmaydi');

    /* ikkinchi foydalanuvchi bank profili */
    const pw2 = global.PW2 || 'password-vali';
    if (!b2) { r = await B('/api/login', { id: X2, pass: pw2 }); b2 = r.token; }
    ok(!!b2, 'ikkinchi foydalanuvchi bankka kirdi');
    r = await B('/api/card/open', { kind: 's' }, b2);
    ok(r._s === 200 && r.cards.length === 2, 'ikkinchi foydalanuvchiga kundaliks + keshbek kartasi');
    const c2 = r.cards.find(c => c.kind === 's');
    ok(/^201500/.test(c2.no), 'kundaliks raqami 201500 bilan boshlanadi');

    /* ---- o'tkazma: komissiya va keshbek ---- */
    r = await B('/api/lookup', { to: X2 }, b1);
    ok(r._s === 200 && /Vali K\./.test(r.name), 'qabul qiluvchi ismi yashirin ko\u2018rsatiladi: ' + r.name);
    r = await B('/api/transfer', { from: c1.no, to: X2, amount: 100000, note: 'test' }, b1);
    ok(r._s === 200 && r.tx.fee === 1000 && r.tx.cashback === 200, 'o\u2018tkazma: komissiya 1000, keshbek 200');
    r = await B('/api/me', undefined, b1);
    ok(r.cards.find(c => c.no === c1.no).bal === 899000 && r.cards.find(c => c.no === cb1.no).bal === 200, 'yuboruvchi: 899 000 va keshbek kartasida 200');
    r = await B('/api/me', undefined, b2);
    ok(r.cards.find(c => c.no === c2.no).bal === 100000, 'qabul qiluvchi: 100 000');
    r = await B('/api/admin/overview', undefined, at);
    ok(r.fee.bal === 800, 'komissiya kartasida 800 (1000 \u2212 keshbek 200)');
    r = await B('/api/transfer', { from: c1.no, to: c2.no, amount: 500 }, b1);
    ok(r._s === 400, 'eng kam o\u2018tkazmadan kam summa rad etiladi');
    r = await B('/api/transfer', { from: c1.no, to: c2.no, amount: 2000000 }, b1);
    ok(r._s === 402, 'mablag\u2018 yetmasa 402');
    r = await B('/api/transfer', { from: c2.no, to: c1.no, amount: 1000 }, b1);
    ok(r._s === 404, 'birovning kartasidan o\u2018tkazib bo\u2018lmaydi');
    r = await B('/api/transfer', { from: old.no, to: c2.no, amount: 1000 }, b1);
    ok(r._s === 403, 'muddati tugagan kartadan o\u2018tkazib bo\u2018lmaydi');
    r = await B('/api/transfer', { from: c1.no, to: old.no, amount: 1000 }, b1);
    ok(r._s === 404, 'muddati tugagan kartaga o\u2018tkazib bo\u2018lmaydi');
    r = await B('/api/transfer', { from: c1.no, to: c1.no, amount: 1000 }, b1);
    ok(r._s === 400, 'o\u2018zining shu kartasiga o\u2018tkazib bo\u2018lmaydi');
    r = await B('/api/transfer', { from: c1.no, to: 'XMP-ZZZZZZZZ', amount: 1000 }, b1);
    ok(r._s === 404, 'ID yo\u2018q bo\u2018lsa o\u2018tkazma bo\u2018lmaydi');
    r = await B('/api/transfer', { from: c1.no, to: cb1.no, amount: 10000 }, b1);
    ok(r._s === 200 && r.tx.fee === 0 && r.tx.cashback === 0, 'o\u2018z kartalari orasida komissiya va keshbek yo\u2018q');

    /* ---- muzlatish: faqat bank ---- */
    r = await B('/api/card/freeze', { no: c1.no }, b1);
    ok(r._s === 404, 'egasida muzlatish yo\u2018q');
    r = await B('/api/admin/freeze', { card: c1.no, on: true }, at);
    ok(r._s === 200, 'bank kartani muzlatdi');
    r = await B('/api/transfer', { from: c1.no, to: c2.no, amount: 1000 }, b1);
    ok(r._s === 403, 'muzlatilgan kartadan o\u2018tkazib bo\u2018lmaydi');
    r = await B('/api/card/close', { no: c1.no }, b1);
    ok(r._s === 403, 'muzlatilgan kartani egasi yopolmaydi');
    r = await B('/api/transfer', { from: c2.no, to: c1.no, amount: 1000 }, b2);
    ok(r._s === 404, 'muzlatilgan kartaga ham o\u2018tkazib bo\u2018lmaydi');
    await B('/api/admin/freeze', { card: c1.no, on: false }, at);

    /* ---- yopish ---- */
    r = await B('/api/card/close', { no: c1.no }, b1);
    ok(r._s === 400, 'qoldiq bor kartani maqsad kartasiz yopib bo\u2018lmaydi');
    r = await B('/api/card/close', { no: c1.no, to: old.no }, b1);
    ok(r._s === 400, 'muddati tugagan kartaga qoldiq o\u2018tkazib bo\u2018lmaydi');
    r = await B('/api/me', undefined, b2);
    const before = r.cards.reduce((t, c) => t + c.bal, 0);
    r = await B('/api/card/open', { kind: 'n1' }, b2);   // 2-asosiy karta
    const c2b = r.cards.find(c => c.kind === 'n1');
    r = await B('/api/card/close', { no: c2.no, to: c2b.no }, b2);
    r = await B('/api/me', undefined, b2);
    ok(r._s === 200 && r.cards.reduce((t, c) => t + c.bal, 0) === before && r.cards.find(c => c.no === c2b.no).bal === before, 'karta yopilganda qoldiq (keshbek bilan) boshqa kartaga o\u2018tdi, pul yo\u2018qolmadi');

    /* ---- ichki to'lov API ---- */
    r = await direct(P.bank, '/internal/charge', { xid: X1, amount: 50000, note: 'imtihon', ref: 'r1', svc: 'psy' });
    ok(r._s === 403, 'ichki to\u2018lov kalitsiz 403');
    const K = { 'x-platform-key': KEY };
    r = await direct(P.bank, '/internal/charge', { xid: X1, amount: 50000, note: 'imtihon', ref: 'r1', svc: 'psy' }, null, K);
    ok(r._s === 200 && r.tx.amount === 50000, 'ichki to\u2018lov: kartadan yechildi');
    r = await direct(P.bank, '/internal/charge', { xid: X1, amount: 50000, note: 'imtihon', ref: 'r1', svc: 'psy' }, null, K);
    ok(r._s === 200 && r.dup === true, 'bir xil ref ikki marta yechmaydi (idempotent)');
    r = await direct(P.bank, '/internal/charge', { xid: X1, amount: 5e9, ref: 'r2' }, null, K);
    ok(r._s === 402, 'mablag\u2018 yetmasa ichki to\u2018lov 402');
    r = await direct(P.bank, '/internal/payout', { toXid: X1, amount: 7000, ref: 'p1', svc: 'stipendiya' }, null, K);
    ok(r._s === 200, 'ichki to\u2018lov: stipendiya berildi');
    r = await direct(P.bank, '/internal/payout', { toXid: X1, amount: 7000, ref: 'p1' }, null, K);
    ok(r.dup === true, 'stipendiya ikki marta berilmaydi (ref)');


    /* ---- xmp.psixalogik: majburiy test ---- */
    start('services/psy/server.js', { PORT: P.psy, DATA_DIR: TMP + '/psy' });
    await sleep(1500);
    const PD = require(path.join(ROOT, 'kundalik/psy-data.js')), EXD = require(path.join(ROOT, 'kundalik/exam-data.js'));
    const Pq = (p, b, t) => g('/psixologik' + p, b, t);
    r = await Pq('/');
    ok(r._s === 200 && /skrining/i.test(r._text), 'psixologik sahifasi ochiladi va \u00abskrining, tashxis emas\u00bb yozuvi bor');
    r = await Pq('/api/login', { id: X1, pass: 'yolgon' });
    ok(r._s === 401, 'psixologik: noto\u2018g\u2018ri ID paroli bilan kirib bo\u2018lmaydi');
    r = await Pq('/api/login', { id: X1, pass: 'new-password-ali' });
    const p1 = r.token; ok(!!p1, 'psixologik: ID paroli bilan kirdi');
    r = await Pq('/api/me', undefined, p1);
    ok(r.due === true && r.done === false && r.suggest === 'oquvchi', 'test hali topshirilmagan (majburiy), 2010-yilda tug\u2018ilgan uchun \u00abo\u2018quvchi\u00bb tavsiya');
    r = await g('/id/api/me', undefined, t1);   // ID profilida hali psixologik belgisi yo'q
    ok(!r.me.certs.some(c => c.kind === 'psy'), 'ID profilida test belgisi hali yo\u2018q (ID sahifasi eslatma chiqaradi)');
    r = await Pq('/api/form/oquvchi', undefined, p1);
    ok(r.q.length === PD.STU.length && r.opts.length === 5, 'o\u2018quvchi testi: ' + r.q.length + ' savol');
    r = await Pq('/api/form/ota', undefined, p1); ok(r.q.length === PD.PAR.length, 'ota-ona testi: ' + r.q.length + ' savol');
    r = await Pq('/api/form/xodim', undefined, p1); ok(r.q.length === 13, 'kattalar testi: 13 savol');
    r = await Pq('/api/form/yoq', undefined, p1); ok(r._s === 404, 'noma\u2019lum test 404');
    r = await Pq('/api/submit', { role: 'oquvchi', ans: [1, 2, 3] }, p1); ok(r._s === 400, 'to\u2018liq bo\u2018lmagan javoblar rad etiladi');
    r = await Pq('/api/submit', { role: 'ota', ans: new Array(PD.PAR.length).fill(3) }, p1); ok(r._s === 400, '16 yoshli ota-ona testini topshira olmaydi');
    const alertIdx = PD.STU.findIndex(q => q[3] === 'alert');
    const ans = PD.STU.map((q, i) => i === alertIdx ? 4 : 3);
    r = await Pq('/api/submit', { role: 'oquvchi', ans, self: { fav: 'Matematika' }, selfCh: { phone: 1 } }, p1);
    ok(r._s === 200 && r.summary.alert === true && r.summary.scales.length === 6, 'o\u2018quvchi testi topshirildi, e\u2019tibor belgisi chiqdi');
    r = await Pq('/api/submit', { role: 'oquvchi', ans: ans.map(() => 9) }, p1); ok(r._s === 400, 'noto\u2018g\u2018ri qiymat (9) rad etiladi');
    await sleep(500);
    r = await g('/id/api/me', undefined, t1);
    ok(r.me.certs.some(c => c.kind === 'psy') && !JSON.stringify(r.me.certs).includes('"r"'), 'ID profiliga faqat \u00abtopshirildi\u00bb belgisi yozildi, natija yozilmadi');
    r = await Pq('/api/me', undefined, p1); ok(r.done === true && r.due === false && r.summary.scales.length === 6, 'foydalanuvchi o\u2018z natijasini ko\u2018radi');
    r = await Pq('/api/admin/overview'); ok(r._s === 401, 'psixolog paneli tokensiz yopiq');
    r = await Pq('/api/admin/overview', undefined, p1); ok(r._s === 401, 'oddiy foydalanuvchi psixolog paneliga kira olmaydi');
    r = await Pq('/api/admin/login', { pass: 'yolgon' }); ok(r._s === 401, 'psixolog paroli noto\u2018g\u2018ri');
    r = await Pq('/api/admin/login', { pass: 'psyadminpass12' }); const pa = r.token; ok(!!pa, 'psixolog kirdi');
    r = await Pq('/api/admin/overview', undefined, pa);
    ok(r.total >= 2 && r.done === 1 && r.notDone.some(u => u.xid === X2) && !r.notDone.some(u => u.xid === X1), 'topshirmaganlar ro\u2018yxatida faqat topshirmagan (X2)');
    ok(r.alerts.some(a => a.xid === X1), 'e\u2019tibor belgisi psixologga ko\u2018rinadi');
    r = await Pq('/api/admin/result/' + X1, undefined, pa); ok(r.result.self.fav === 'Matematika', 'psixolog natijani ko\u2018radi');
    r = await Pq('/api/admin/resolve', { xid: X1 }, pa); r = await Pq('/api/admin/overview', undefined, pa); ok(r.alerts.length === 0, '\u00abhal qilindi\u00bb belgisi ishlaydi');

    /* ---- imtihon markazi ---- */
    const sub2 = Object.keys(EXD.BANK).slice(0, 2);
    r = await Pq('/api/admin/ex/type', { kind: 'sertifikat', name: 'Sinov sertifikati', subjects: sub2, perSub: 4, passScore: 60, price: 20000, validMonths: 12, timeMin: 30, retryDays: 2 }, pa);
    ok(r._s === 200 && r.type.price === 20000, 'imtihon turi yaratildi');
    const T1 = r.type.id;
    r = await Pq('/api/admin/ex/type', { kind: 'oliygoh', name: 'Sinov oliygohi', subjects: [sub2[0]], perSub: 3, passScore: 50, price: 0, free1: true, timeMin: 10, retryDays: 0 }, pa); const T2 = r.type.id;
    r = await Pq('/api/admin/ex/type', { name: 'Xato', subjects: ['yo\u2018q fan'] }, pa); ok(r._s === 400, 'noto\u2018g\u2018ri fan bilan imtihon turi rad etiladi');
    r = await Pq('/api/admin/ex/type', { name: 'Xato', subjects: sub2, passScore: 500 }, pa); ok(r._s === 400, 'o\u2018tish bali 100 dan oshmasin');
    r = await Pq('/api/ex/types', undefined, p1); ok(r.types.length === 2 && r.types.find(t => t.id === T2).freeNow === true, 'imtihon turlari ko\u2018rinadi, birinchi urinish bepul belgisi bor');
    const solve = (qs, right) => qs.map(q => { const bank = Object.values(EXD.BANK).flat().find(b => b[0] === q.t); const want = bank[1][bank[2]]; return right ? q.o.indexOf(want) : -1; });
    r = await B('/api/admin/overview', undefined, at); const supBefore = r.sup.bal;
    r = await Pq('/api/ex/start', { type: T1 }, p1);
    ok(r._s === 200 && r.questions.length === 8 && !JSON.stringify(r).includes('"k"'), 'imtihon boshlandi: 2 fan \u00d7 4 savol, to\u2018g\u2018ri javob yuborilmaydi');
    r = await B('/api/admin/overview', undefined, at); ok(r.sup.bal === supBefore + 20000, 'imtihon to\u2018lovi (20 000) xmp.bank asosiy kartasiga tushdi');
    let ses = await Pq('/api/ex/start', { type: T1 }, p1); ok(ses.questions && ses.questions.length === 8, 'ochiq imtihon qayta boshlanganda ikkinchi marta pul yechilmaydi');
    r = await B('/api/admin/overview', undefined, at); ok(r.sup.bal === supBefore + 20000, 'qayta boshlashda to\u2018lov takrorlanmadi');
    r = await Pq('/api/ex/submit', { session: ses.session, answers: solve(ses.questions, true) }, p1);
    ok(r._s === 200 && r.pass === true && r.total === 100 && /^S-\d{4}-[A-Z0-9]{6}$/.test(r.cert.id), 'hamma javob to\u2018g\u2018ri: o\u2018tdi, sertifikat ' + (r.cert && r.cert.id));
    const CID = r.cert.id;
    r = await Pq('/api/ex/submit', { session: ses.session, answers: [] }, p1); ok(r._s === 400, 'topshirilgan imtihonni ikkinchi marta topshirib bo\u2018lmaydi');
    r = await g('/psixologik/api/verify/' + CID); ok(r._s === 200 && r.status === 'amal qiladi' && /Ali V\./.test(r.owner) && r.score === 100, 'sertifikat ID bo\u2018yicha ommaviy tekshiruv (ism yashirin): ' + r.owner);
    r = await g('/psixologik/api/verify/S-2020-XXXXXX'); ok(r._s === 404, 'yo\u2018q sertifikat 404');
    await sleep(500); r = await g('/id/api/me', undefined, t1); ok(r.me.certs.some(c => c.ref === CID), 'sertifikat xmp.id profiliga tushdi');
    r = await Pq('/api/ex/types', undefined, p1); ok(r.certs.some(c => c.id === CID && c.status === 'amal qiladi'), 'sertifikat \u00abSertifikatlarim\u00bbda');
    r = await Pq('/api/admin/ex/revoke', { id: CID }, pa); r = await g('/psixologik/api/verify/' + CID); ok(r.status === 'bekor qilingan', 'bekor qilingan sertifikat shunday ko\u2018rinadi');
    r = await Pq('/api/ex/start', { type: T2 }, p1); ses = r;
    ok(r._s === 200 && r.questions.length === 3, 'birinchi urinish bepul: oliygoh imtihoni boshlandi');
    r = await B('/api/admin/overview', undefined, at); ok(r.sup.bal === supBefore + 20000, 'bepul urinishda pul yechilmadi');
    r = await Pq('/api/ex/submit', { session: ses.session, answers: solve(ses.questions, false) }, p1);
    ok(r._s === 200 && r.pass === false && r.total === 0 && r.cert === null, 'hamma javob noto\u2018g\u2018ri/bo\u2018sh: o\u2018tolmadi, sertifikat yo\u2018q');
    r = await Pq('/api/ex/start', { type: T1 }, p1); ok(r._s === 200, 'o\u2018tolmagan imtihonni boshqa tur bilan davom ettirish mumkin');
    r = await Pq('/api/ex/start', { type: T2 }, p1); ses = r; ok(r._s === 200, 'qayta topshirish kuni 0 bo\u2018lsa darhol qayta topshiriladi (narxi 0 emas, bepul faqat birinchisi: 0 so\u2018m turi)');
    r = await Pq('/api/ex/submit', { session: ses.session, answers: solve(ses.questions, true) }, p1); ok(r.pass === true && /^O-/.test(r.cert.id), 'oliygoh imtihonidan o\u2018tdi: O- bilan boshlanuvchi ID');
    const u3 = await reg('Karim Nodirov', '+998935551122', 'password-karim'); r = await Pq('/api/login', { id: u3.me.xid, pass: 'password-karim' }); const p2 = r.token;
    r = await Pq('/api/ex/start', { type: T1 }, p2); ok(r._s === 409 || r._s === 402, 'kartasiz/pulsiz foydalanuvchi pullik imtihonni boshlay olmaydi: ' + r._s);
    r = await Pq('/api/ex/submit', { session: 'yoq', answers: [] }, p2); ok(r._s === 404, 'begona yoki yo\u2018q sessiya 404');

    /* ---- boshqaruv markazi ---- */
    await sleep(1500);
    r = await g('/boshqaruv/api/events');
    ok(r._s === 401, 'boshqaruv jurnali tokensiz yopiq');
    r = await g('/boshqaruv/api/login', { login: 'owner', pass: 'xato' });
    ok(r._s === 401, 'egasi paroli noto\u2018g\u2018ri bo\u2018lsa kirmaydi');
    r = await g('/boshqaruv/api/login', { login: 'owner', pass: 'ownerpass12345' });
    ok(r._s === 200 && r.token, 'egasi boshqaruv markaziga kirdi');
    const ot = r.token;
    r = await g('/boshqaruv/api/log', { events: [{ svc: 'x', type: 'action', msg: 'soxta' }] });
    ok(r._s === 403, 'jurnalga tashqaridan yozib bo\u2018lmaydi (kalit kerak)');
    r = await g('/boshqaruv/api/events?limit=500', undefined, ot);
    const ev = r.events || [];
    ok(ev.some(e => e.svc === 'id' && e.type === 'login' && e.user === X1), 'jurnalda: kim kirdi (xmp.id)');
    ok(ev.some(e => e.svc === 'id' && e.type === 'login_fail'), 'jurnalda: noto\u2018g\u2018ri kirishlar');
    ok(ev.some(e => e.svc === 'bank' && /O\u2018tkazma/.test(e.msg) && e.user === X1), 'jurnalda: bank o\u2018tkazmasi kim tomonidan');
    ok(ev.some(e => e.svc === 'bank' && /muzlatildi/.test(e.msg) && e.role === 'bank-admin'), 'jurnalda: bank boshqaruvchisi muzlatgani');
    ok(ev.some(e => e.type === 'security'), 'jurnalda: xavfsizlik voqealari (bloklangan urinishlar)');
    ok(ev.every(e => !/password|pass=/i.test(JSON.stringify(e))) , 'jurnalda parollar yo\u2018q');
    r = await g('/boshqaruv/api/summary', undefined, ot);
    ok(r.day.login >= 3 && r.day.login_fail >= 5 && r.users >= 2, 'umumiy ko\u2018rsatkichlar: kirishlar ' + r.day.login + ', xato kirishlar ' + r.day.login_fail);
    ok(r.alerts.some(a => /noto\u2018g\u2018ri kirish/.test(a.msg)), 'shubhali harakat ogohlantirishi chiqdi');
    ok(r.health.id && r.health.id.up === true, 'xizmatlar holati: id ishlayapti');
    r = await g('/boshqaruv/api/users?days=7', undefined, ot);
    ok(r.users.some(u => u.user === X1 && u.svc === 'bank') && r.inactive === 0, 'foydalanuvchilar faolligi ro\u2018yxati');
    r = await g('/boshqaruv/api/events?q=' + encodeURIComponent(X2), undefined, ot);
    ok(r.events.length > 0 && r.events.every(e => (e.user + e.msg + e.ip + e.svc).includes(X2)), 'jurnalda qidirish ishlaydi');
    r = await g('/boshqaruv/');
    ok(r._s === 200 && /Boshqaruv markazi/.test(r._text), 'boshqaruv sahifasi ochiladi');

  } catch (e) { console.error('XATO', e); failed++; }
  procs.forEach(p => { try { p.kill('SIGTERM'); } catch (e) { } });
  await sleep(500); fs.rmSync(TMP, { recursive: true, force: true });
  console.log(failed ? 'FAIL: ' + failed + ' ta xato' : 'HAMMASI O\u2018TDI');
  process.exit(failed ? 1 : 0);
})();
