'use strict';
/* xmp.bsbchsb: maktab o'quvchilari uchun onlayn BSB/CHSB. Kirish xmp.id orqali.
   Savollar Kundalik serverdagi shu fan mavzularidan tayyorlangan (kalitli) imtihondan olinadi;
   topshirilgan natija avtomatik Kundalik bahosiga tushadi. */
const path = require('path');
const C = require('../../shared/common');
const { fail } = C;
const ID_URL = process.env.ID_URL || 'http://127.0.0.1:3101', MAIN_URL = process.env.MAIN_URL || 'http://127.0.0.1:3001';
const KEY = process.env.PLATFORM_KEY;
const H = { 'x-platform-key': KEY };
const app = C.createApp('bsbchsb', { publicDir: path.join(__dirname, 'public') });
const U = { aud: 'bsb' };

const main = async (p, body) => { try { return await C.call(MAIN_URL, p, body, H); } catch (e) { if (!e.status || e.status >= 502) fail(503, 'Kundalik hozir javob bermayapti'); throw e; } };

app.post('/api/login', async ctx => {
  let r; try { r = await C.call(ID_URL, '/internal/login', { id: C.str(ctx.body.id, 40), pass: String(ctx.body.pass || ''), svc: 'bsbchsb', ip: ctx.ip }); }
  catch (e) { if (e.status >= 500 || !e.status) fail(503, 'xmp.id xizmati hozir javob bermayapti'); throw e; }
  C.audit('bsbchsb', { type: 'login', msg: 'Kirdi', user: r.user.xid, role: 'user', ip: ctx.ip });
  return { token: C.sign({ aud: 'bsb', sub: r.user.xid, name: r.user.name }, 12 * 3600) };
});
app.post('/api/link', async ctx => {   // ID ni Kundalik o'quvchi hisobi bilan bir marta bog'lash
  if (C.limitCount('lk:' + ctx.auth.sub) >= 5) fail(429, 'Juda ko\u2018p urinish. Keyinroq urinib ko\u2018ring');
  let r;
  try { r = await main('/api/platform/link', { xid: ctx.auth.sub, login: C.str(ctx.body.login, 40), pass: String(ctx.body.pass || '') }); }
  catch (e) { if (e.status === 401) C.limit('lk:' + ctx.auth.sub, 5, 900000); throw e; }
  C.audit('bsbchsb', { type: 'action', msg: 'ID Kundalik o\u2018quvchi hisobiga bog\u2018landi', user: ctx.auth.sub, role: 'user', ip: ctx.ip });
  return r;
}, U);
app.get('/api/me', async ctx => {
  const r = await main('/api/platform/exams', { xid: ctx.auth.sub });
  return Object.assign({ xid: ctx.auth.sub, idName: ctx.auth.name }, r);
}, U);
app.post('/api/submit', async ctx => {
  const ans = Array.isArray(ctx.body.ans) ? ctx.body.ans.slice(0, 20).map(a => C.str(a, 3000)) : [];
  const r = await main('/api/platform/submit', { xid: ctx.auth.sub, eid: C.str(ctx.body.eid, 40), ans });
  C.audit('bsbchsb', { type: 'action', msg: 'BSB/CHSB topshirdi' + (r.graded ? ' (ball: ' + r.sc + '/' + r.max + ')' : ' (o\u2018qituvchi baholaydi)'), user: ctx.auth.sub, role: 'student', ip: ctx.ip });
  return r;
}, U);
app.listen(+process.env.PORT || 3104);
