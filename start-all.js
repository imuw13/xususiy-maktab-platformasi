'use strict';
/* Hamma xizmatni bitta buyruq bilan ishga tushiradi va to'xtab qolsa qayta yoqadi:  node start-all.js */
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = __dirname, DATA = process.env.PLATFORM_DATA || path.join(ROOT, 'data');
fs.mkdirSync(DATA, { recursive: true });
let KEY = process.env.PLATFORM_KEY;
const kf = path.join(DATA, 'platform.key');
if (!KEY) { try { KEY = fs.readFileSync(kf, 'utf8').trim(); } catch (e) { } }
if (!KEY) { KEY = crypto.randomBytes(32).toString('hex'); fs.writeFileSync(kf, KEY, { mode: 0o600 }); }

const PORT = process.env.PORT || '3000';
const P = { main: 3001, control: 3100, id: 3101, bank: 3102, psy: 3103, bsb: 3104 };
const U = n => 'http://127.0.0.1:' + P[n];
const base = { PLATFORM_KEY: KEY, HOST: '127.0.0.1', CONTROL_URL: U('control'), ID_URL: U('id'), BANK_URL: U('bank'), MAIN_URL: U('main') };
const has = d => fs.existsSync(path.join(ROOT, d, 'server.js'));
const svc = [
  { n: 'boshqaruv', f: 'services/control/server.js', env: { PORT: P.control, DATA_DIR: path.join(DATA, 'control') } },
  { n: 'xmp.id', f: 'services/id/server.js', env: { PORT: P.id, DATA_DIR: path.join(DATA, 'id') } },
  { n: 'xmp.bank', f: 'services/bank/server.js', env: { PORT: P.bank, DATA_DIR: path.join(DATA, 'bank') } },
  { n: 'psixologik', f: 'services/psy/server.js', env: { PORT: P.psy, DATA_DIR: path.join(DATA, 'psy') }, url: ['PSY_URL', U('psy')] },
  { n: 'bsbchsb', f: 'services/bsb/server.js', env: { PORT: P.bsb, DATA_DIR: path.join(DATA, 'bsb') }, url: ['BSB_URL', U('bsb')] },
  { n: 'kundalik', f: 'kundalik/server.js', cwd: 'kundalik', env: { PORT: P.main, DATA_DIR: process.env.KUNDALIK_DATA || path.join(ROOT, 'kundalik', 'data'), PLATFORM_ON: '1' } }
].filter(x => fs.existsSync(path.join(ROOT, x.f)));
svc.forEach(x => { if (x.url) base[x.url[0]] = x.url[1]; });
svc.push({ n: 'shlyuz', f: 'gateway.js', env: { PORT, GATEWAY_HOST: process.env.GATEWAY_HOST || '0.0.0.0' } });

function run(x, tries) {
  const env = Object.assign({}, process.env, base, x.env), t0 = Date.now();
  const c = spawn(process.execPath, [path.join(ROOT, x.f)], { cwd: path.join(ROOT, x.cwd || '.'), env });
  const pipe = s => { let b = ''; s.on('data', d => { b += d; let i; while ((i = b.indexOf('\n')) >= 0) { console.log(x.n.padEnd(11) + '| ' + b.slice(0, i)); b = b.slice(i + 1); } }); };
  pipe(c.stdout); pipe(c.stderr);
  c.on('exit', code => {
    const quick = Date.now() - t0 < 10000, n = quick ? (tries || 0) + 1 : 0, wait = Math.min(30000, 1000 * 2 ** n);
    console.log(x.n + ' to\u2018xtadi (kod ' + code + '), ' + wait / 1000 + ' soniyadan keyin qayta yoqiladi');
    setTimeout(() => run(x, n), wait);
  });
  x.proc = c;
}
svc.forEach(x => run(x));
const stop = () => { svc.forEach(x => { try { x.proc.removeAllListeners('exit'); x.proc.kill('SIGTERM'); } catch (e) { } }); setTimeout(() => process.exit(0), 800); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
