'use strict';
/* Brauzer sinovi: xmp.id, xmp.bank, boshqaruv markazi sahifalari va asosiy Kundalikdagi platforma kartasi */
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-')), GW = 4300, SHOT = process.env.SHOTS || '';
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++; };
const sleep = ms => new Promise(r => setTimeout(r, ms)), B = 'http://127.0.0.1:' + GW;
(async () => {
  const c = spawn(process.execPath, [path.join(ROOT, 'start-all.js')], { env: Object.assign({}, process.env, { PORT: GW, PLATFORM_DATA: TMP + '/p', KUNDALIK_DATA: TMP + '/k', GATEWAY_HOST: '127.0.0.1', OWNER_PASSWORD: 'ownerpass12345', ID_ADMIN_PASSWORD: 'idadminpass123', BANK_ADMIN_PASSWORD: 'bankadminpass1', ADMIN_PASSWORD: 'dirpass123', SUPER_PASSWORD: 'suppass123', SUPER_LOGIN: 'sup' }) });
  for (let i = 0; i < 30; i++) { await sleep(500); try { const r = await fetch(B + '/id/health'), m = await fetch(B + '/api/public'); if (r.ok && m.ok) break; } catch (e) { } }
  const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 420, height: 900 } }), pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept('')); pg.on('console', m => { if (m.type() === 'error' && !/fonts.g|favicon|403|404/.test(m.text())) errs.push(m.text()); });
  const shot = n => SHOT ? pg.screenshot({ path: SHOT + '/' + n + '.png', fullPage: true }) : null;
  try {
    /* xmp.id: ID olish */
    await pg.goto(B + '/id/'); await pg.waitForSelector('#warn');
    ok(/davlat hujjati/.test(await pg.textContent('#warn')), 'xmp.id: \u00abdavlat hujjati emas\u00bb ogohlantirishi ko\u2018rinadi');
    await pg.click('[data-m=reg]'); await pg.fill('#nm', 'Sinov Foydalanuvchi'); await pg.fill('#bd', '2009-03-04'); await pg.fill('#ph', '+998 90 111 22 33'); await pg.fill('#pw', 'sinov-parol-1'); await pg.click('#go');
    await pg.waitForSelector('.bigid'); const xid = await pg.textContent('.bigid');
    ok(/^XMP-[A-Z0-9]{8}$/.test(xid), 'xmp.id: ID olindi ' + xid); await shot('id');
    await pg.reload(); await pg.waitForSelector('.bigid');
    ok(true, 'xmp.id: sahifani yangilaganda ma\u2019lumotlar saqlanadi (qurilmada)');
    await pg.click('#out'); await pg.waitForSelector('#go');
    await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.waitForSelector('#id');
    await pg.fill('#id', xid); await pg.fill('#pw', 'sinov-parol-1'); await pg.click('#go'); await pg.waitForSelector('.bigid');
    ok(true, 'xmp.id: qurilmada hech narsa saqlanmasa ham ID va parol bilan qaytadan kiradi');

    /* xmp.bank */
    await pg.goto(B + '/bank/'); await pg.waitForSelector('.warn');
    ok(/haqiqiy bank kartasi emas/i.test(await pg.textContent('.warn')), 'xmp.bank: \u00abhaqiqiy bank kartasi emas\u00bb ogohlantirishi');
    await pg.fill('#id', xid); await pg.fill('#pw', 'sinov-parol-1'); await pg.click('#go'); await pg.waitForSelector('[data-open=n1]');
    await pg.click('[data-open=n1]'); await pg.waitForSelector('.pc.n1'); await pg.waitForSelector('.pc.cb');
    ok((await pg.$$('.pc')).length === 2, 'xmp.bank: karta ochildi, keshbek kartasi avtomatik');
    ok(/201303/.test((await pg.textContent('.pc.n1 .no')).replace(/\s/g, '')), 'xmp.bank: karta raqami 201303 bilan boshlanadi');
    ok(!(await pg.$('[data-freeze]')) && !/Muzlatish\b(?!ni)/.test((await pg.textContent('#body')).replace('Kartani muzlatishni','')), 'xmp.bank: egasida muzlatish tugmasi yo\u2018q'); await shot('bank');
    await pg.click('[data-t=send]'); await pg.waitForSelector('#fr'); ok(true, 'xmp.bank: o\u2018tkazma oynasi ochiladi'); await shot('bank-send');
    await pg.click('[data-t=hist]'); await pg.waitForSelector('table'); ok(true, 'xmp.bank: tarix oynasi ochiladi');

    /* admin sahifalari */
    await pg.goto(B + '/bank/admin.html'); await pg.fill('#p', 'bankadminpass1'); await pg.click('#go'); await pg.waitForSelector('.stat');
    ok(/10 000 000 000/.test(await pg.textContent('.grid')), 'bank boshqaruvi: asosiy kartada 10 mlrd ko\u2018rinadi'); await shot('bank-admin');
    await pg.goto(B + '/id/admin.html'); await pg.fill('#p', 'idadminpass123'); await pg.click('#go'); await pg.waitForSelector('table');
    ok((await pg.textContent('table')).includes(xid), 'ID beruvchi paneli: yangi ID ro\u2018yxatda');

    /* boshqaruv markazi */
    await pg.goto(B + '/boshqaruv/'); await pg.fill('#l', 'owner'); await pg.fill('#p', 'ownerpass12345'); await pg.click('#go'); await pg.waitForSelector('.grid');
    await sleep(1500); await pg.reload(); await pg.waitForSelector('.grid');
    ok((await pg.$$('.stat')).length >= 5, 'boshqaruv: umumiy ko\u2018rsatkichlar'); await shot('control');
    await pg.click('[data-t=log]'); await pg.waitForSelector('table tr:nth-child(2)'); const logTxt = await pg.textContent('table');
    ok(logTxt.includes(xid) && /Karta ochdi/.test(logTxt), 'boshqaruv jurnali: kim kirdi va karta ochgani ko\u2018rinadi'); await shot('control-log');
    await pg.click('[data-t=usr]'); await pg.waitForSelector('#dy'); ok((await pg.textContent('table')).includes(xid), 'boshqaruv: foydalanuvchilar faolligi');

    /* asosiy Kundalik: Profil oynasida platforma kartasi */
    const p2 = await ctx.newPage(); p2.on('pageerror', e => errs.push('main: ' + e.message)); p2.on('dialog', d => d.accept(''));
    await p2.goto(B + '/'); await p2.fill('#l', 'director'); await p2.fill('#p', 'dirpass123'); await p2.evaluate(() => login()); await p2.waitForSelector('nav', { timeout: 8000 });
    await p2.waitForFunction(() => S.plat === true, null, { timeout: 5000 });
    await p2.evaluate(() => { S.tab = 'Profil'; render(); }); await sleep(500);
    ok(await p2.evaluate(() => /xmp\.bank/.test(document.body.innerText)), 'Kundalik: Profil oynasida platforma havolalari (xmp.id, xmp.bank)');
  } catch (e) { console.error('XATO', e); failed++; }
  ok(!errs.length, 'sahifalarda xato yo\u2018q' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await br.close(); c.kill('SIGTERM'); await sleep(1000); fs.rmSync(TMP, { recursive: true, force: true });
  console.log(failed ? 'FAIL: ' + failed : 'HAMMASI O\u2018TDI'); process.exit(failed ? 1 : 0);
})();
