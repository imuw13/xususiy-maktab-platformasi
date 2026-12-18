/* Mijoz yordamchilari (hamma xizmat sahifalarida) */
(function () {
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const som = n => String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' so\u2018m';
  const two = n => String(n).padStart(2, '0');
  const dt = ms => { const d = new Date(ms); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()); };
  let tt; const toast = (m, bad) => { let e = $('.toast'); if (!e) { e = document.createElement('div'); e.className = 'toast'; document.body.appendChild(e); } e.textContent = m; e.style.background = bad ? '#b91c1c' : '#111'; e.style.display = 'block'; clearTimeout(tt); tt = setTimeout(() => e.style.display = 'none', 3500); };
  const store = {
    get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
    set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) { } }
  };
  /* api(yo'l, tana, tokenKaliti): yo'l nisbiy (api/...), shuning uchun /id/, /bank/ ostida ham ishlaydi */
  async function api(p, body, tkey) {
    const h = { 'content-type': 'application/json' }, t = tkey ? store.get(tkey) : '';
    if (t) h.authorization = 'Bearer ' + t;
    let r, j = {};
    try { r = await fetch('api/' + p, { method: body === undefined ? 'GET' : 'POST', headers: h, body: body === undefined ? undefined : JSON.stringify(body) }); } catch (e) { throw new Error('Internet yoki server bilan aloqa yo\u2018q'); }
    try { j = await r.json(); } catch (e) { }
    if (r.status === 401 && tkey) { store.set(tkey, ''); if (window.onAuthLost) window.onAuthLost(); }
    if (!r.ok) throw new Error(j.error || ('Xato ' + r.status));
    return j;
  }
  function devId() { let d = store.get('xmp_dev'); if (!d) { d = Math.random().toString(36).slice(2) + Date.now().toString(36); store.set('xmp_dev', d); } return d; }
  Object.assign(window, { $, $$, esc, som, dt, toast, api, store, devId });
})();
