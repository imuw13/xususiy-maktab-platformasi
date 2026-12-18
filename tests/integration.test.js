'use strict';
/* Hamma narsa start-all.js bilan, asosiy Kundalik ham: kirish va harakatlar boshqaruv markazida ko'rinadimi */
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'int-')), GW = 4200;
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function req(p, body, tok) {
  const r = await fetch('http://127.0.0.1:' + GW + p, { method: body === undefined ? 'GET' : 'POST', headers: Object.assign({ 'content-type': 'application/json' }, tok ? { authorization: 'Bearer ' + tok } : {}), body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = { _text: t }; } j._s = r.status; return j;
}
(async () => {
  const c = spawn(process.execPath, [path.join(ROOT, 'start-all.js')], { env: Object.assign({}, process.env, { PORT: GW, PLATFORM_DATA: TMP + '/p', KUNDALIK_DATA: TMP + '/k', GATEWAY_HOST: '127.0.0.1', OWNER_PASSWORD: 'ownerpass12345', ID_ADMIN_PASSWORD: 'idadminpass123', BANK_ADMIN_PASSWORD: 'bankadminpass1', ADMIN_PASSWORD: 'dirpass123', SUPER_PASSWORD: 'suppass123', SUPER_LOGIN: 'sup' }) });
  let out = ''; c.stdout.on('data', d => out += d); c.stderr.on('data', d => out += d);
  try {
    for (let i = 0; i < 30; i++) { await sleep(500); const r = await req('/id/health').catch(() => ({})); const m = await req('/api/public').catch(() => ({})); if (r.ok && m._s === 200) break; }
    let r = await req('/');
    ok(r._s === 200 && /<title>/i.test(r._text || ''), 'asosiy Kundalik shlyuz orqali ochiladi');
    r = await req('/id/health'); ok(r.ok === true && r.svc === 'id', 'xmp.id shlyuz orqali');
    r = await req('/bank/health'); ok(r.ok === true && r.svc === 'bank', 'xmp.bank shlyuz orqali');
    r = await req('/boshqaruv/health'); ok(r.ok === true, 'boshqaruv markazi shlyuz orqali');
    r = await req('/psixologik/'); ok(r._s === 503 || r._s === 200, 'psixologik hali ishga tushirilmagan bo\u2018lsa 503 sahifa');

    r = await req('/api/login', { login: 'director', pass: 'xato-parol' });
    ok(r._s === 401, 'Kundalik: noto\u2018g\u2018ri parol 401');
    r = await req('/api/login', { login: 'director', pass: 'dirpass123' });
    ok(r._s === 200 && r.token, 'Kundalik: direktor kirdi'); const dir = r.token;
    r = await req('/api/save', { cols: { users: { up: [{ id: 'tx1', name: 'Sinov Ustoz', role: 'teacher', login: 'sinovustoz', pass: 'ustoz12345', active: true, subs: [] }] } } }, dir);
    ok(r._s === 200, 'Kundalik: saqlash ishladi (' + r._s + ')');
    r = await req('/api/login', { login: 'sup', pass: 'suppass123' });
    ok(r._s === 200, 'Kundalik: katta admin kirdi');
    await sleep(1500);
    r = await req('/boshqaruv/api/login', { login: 'owner', pass: 'ownerpass12345' }); const ot = r.token;
    ok(!!ot, 'egasi boshqaruv markaziga kirdi');
    r = await req('/boshqaruv/api/events?svc=kundalik&limit=200', undefined, ot); const ev = r.events || [];
    ok(ev.some(e => e.type === 'login' && /^director@/.test(e.user) && e.role === 'director'), 'jurnalda: direktor kirdi (' + (ev.find(e => e.type === 'login') || {}).user + ')');
    ok(ev.some(e => e.type === 'login_fail' && e.user === 'director'), 'jurnalda: noto\u2018g\u2018ri parol bilan urinish');
    ok(ev.some(e => e.type === 'action' && /save \[users\]/.test(e.msg) && /^director@/.test(e.user)), 'jurnalda: kim nimani saqlagani');
    ok(ev.some(e => e.type === 'login' && e.role === 'super'), 'jurnalda: katta admin kirishi');
    ok(!ev.some(e => /dirpass123|suppass123|ustoz12345/.test(JSON.stringify(e))), 'jurnalda parollar yo\u2018q');
    r = await req('/boshqaruv/api/summary', undefined, ot);
    ok(r.health.kundalik && r.health.kundalik.up, 'xizmatlar holatida Kundalik ham ko\u2018rinadi');
    r = await req('/api/data', undefined, dir); ok(r._s === 200 && Array.isArray(r.users), 'Kundalik ma\u2019lumotlari shlyuz orqali yuklanadi');
  } catch (e) { console.error('XATO', e); failed++; }
  c.kill('SIGTERM'); await sleep(1200);
  if (failed) console.log(out.split('\n').slice(-30).join('\n'));
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(failed ? 'FAIL: ' + failed : 'HAMMASI O\u2018TDI'); process.exit(failed ? 1 : 0);
})();
