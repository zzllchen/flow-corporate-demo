/* Flow Corporate: starts the app once the person is past the welcome page, and the demo's own buttons (sample company, reset, put the client's name and logo on it). */
(function (root) {
  'use strict';
  const FC = root.FC, { h, db, ui, T } = FC, doc = root.document, $ = (s) => doc.querySelector(s);

  /* ---------- the demo ---------- */
  const load = () => { const keep = db.ready() && db.settings().brandKept ? Object.assign({}, db.settings().company) : null; FC.samples[FC.edition.sample](); if (keep) { Object.assign(db.settings().company, keep); db.settings().brandKept = true; } db.flush(); };
  async function reset() {
    if (!await ui.confirm('Reset the demo?', { text: 'Everything goes back to how the sample company started. Your logo stays if you added one.', ok: 'Reset' })) return;
    const lang = FC.lang(); load(); FC.setPref('user', 'e1'); FC.setPref('quiet', {}); FC.setPref('seen', []); FC.setPref('lang', lang); ui.closeAll(); FC.ask.log.length = 0; ui.forget(); FC.refresh(); FC.go('home'); ui.toast('The demo is fresh again');
  }
  /* the picture without its empty border, made small (so it fits in this browser), and the strongest colour in it */
  function readLogo(file) {
    return new Promise((resolve, reject) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const W = img.width || 320, H = img.height || 320, sheet = (w, h0) => { const x = doc.createElement('canvas'); x.width = Math.max(1, Math.round(w)); x.height = Math.max(1, Math.round(h0)); return x; };
        const k0 = Math.min(1, 800 / Math.max(W, H)), full = sheet(W * k0, H * k0), g0 = full.getContext('2d'); g0.drawImage(img, 0, 0, full.width, full.height); URL.revokeObjectURL(url);
        const p = g0.getImageData(0, 0, full.width, full.height).data; let x0 = full.width, y0 = full.height, x1 = -1, y1 = -1; for (let y = 0, i = 0; y < full.height; y++) for (let x = 0; x < full.width; x++, i += 4) if (p[i + 3] > 24 && Math.min(p[i], p[i + 1], p[i + 2]) < 244) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (x1 < x0) { x0 = y0 = 0; x1 = full.width - 1; y1 = full.height - 1; }      // all white: kept as it is
        const cw = x1 - x0 + 1, ch = y1 - y0 + 1, k = Math.min(1, 320 / Math.max(cw, ch)), c = sheet(cw * k, ch * k), g = c.getContext('2d'); g.drawImage(full, x0, y0, cw, ch, 0, 0, c.width, c.height);
        const d = g.getImageData(0, 0, c.width, c.height).data, m = {}; for (let i = 0; i < d.length; i += 16) { if (d[i + 3] < 200) continue; const [r, gg, b] = [d[i], d[i + 1], d[i + 2]], hi = Math.max(r, gg, b), lo = Math.min(r, gg, b); if (hi - lo < 45 || hi < 40 || lo > 215) continue; const key = [r, gg, b].map((x) => Math.round(x / 24) * 24).join(); m[key] = (m[key] || 0) + 1; }
        const best = Object.keys(m).sort((a, b) => m[b] - m[a])[0], hex = best ? '#' + best.split(',').map((x) => Math.min(255, +x).toString(16).padStart(2, '0')).join('') : ''; resolve({ logo: c.toDataURL('image/png'), color: hex });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('not a picture')); }; img.src = url;
    });
  }
  const darker = (hex) => { const n = parseInt(hex.slice(1), 16), l = (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)); const k = l > 150 ? 150 / l : 1; return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((x) => Math.round(x * k).toString(16).padStart(2, '0')).join(''); };      // white words on it must stay readable
  function brand() {
    const c = db.settings().company, v = { name: c.name, logo: c.logo, color: c.color }, view = h('div', {});
    const show = () => { const t = Object.assign({}, c, { name: v.name || c.name, logo: v.logo, color: v.color }), keep = db.settings().company; db.settings().company = t; view.replaceChildren(h('div', { class: 'brandshow' }, FC.logo('plogo'), h('div', {}, h('b', { raw: t.name }), h('small', { class: 'mut' }, 'Menu, quotations, invoices and payslips will look like this')))); db.settings().company = keep; };
    const f = ui.form([{ k: 'name', label: 'Company name', need: true, auto: true, span: true }, { k: 'color', label: 'Main colour', type: 'custom', draw: (x, set) => h('span', { class: 'rowx' }, h('input', { type: 'color', value: v.color || '#1737ad', 'aria-label': 'Main colour', oninput: (e) => { v.color = darker(e.target.value); set(v.color); show(); } })) }, { k: 'logo', label: 'Logo', type: 'custom', draw: (x, set, api) => h('label', { class: 'fdrop' }, FC.icon('upload'), h('b', {}, v.logo ? 'Change the logo' : 'Choose a logo'), h('span', {}, 'It stays in this browser.'), h('input', { type: 'file', accept: 'image/*', onchange: async (e) => { if (!e.target.files[0]) return; try { const r = await readLogo(e.target.files[0]); v.logo = r.logo; if (r.color) v.color = darker(r.color); set(r.logo); api.redraw('color'); api.redraw('logo'); show(); } catch (err) { ui.toast('That file is not a picture', { tone: 'bad' }); } } })) }], v, { onchange: (x) => { v.name = x.name; show(); } });
    show();
    ui.panel({ title: 'Make this demo yours', sub: 'Put your company\'s name and logo on everything. Only this browser sees it.', live: false, keep: () => f.el.changed(), body: () => [view, f.el], foot: (api) => [db.settings().demo && db.settings().brandKept ? ui.btn('Back to the sample name', { kind: 'plain', onclick: () => { const was = db.snapshot(); FC.samples[FC.edition.sample](); const first = db.settings().company; db.restore(was); Object.assign(db.settings(), { company: first, brandKept: false }); db.changed(); api.close(); } }) : null, ui.btn('Cancel', { onclick: () => api.close() }), ui.btn('Use it', { kind: 'primary', onclick: () => { if (!f.check()) return; Object.assign(c, { name: v.name, short: v.name.replace(/\s+Sdn\.? Bhd\.?$/i, ''), logo: v.logo, color: v.color, color2: v.color }); db.settings().brandKept = true; db.changed(); api.close(); ui.toast(T('This is now {n}', { n: c.name })); } })] });
  }
  FC.demo = { reset, brand, load, own: (name) => own(name), readLogo, darker };

  /* ---------- a company that starts empty ---------- */
  /* one director and one bank account; the settings come from FC.startSettings (rules.js), never from the sample company. The director was there before today, so the first day is the first of this year: a pay typed now counts as a whole month */
  function own(name) {
    const d = db.blank(), u = (root.Auth && root.Auth.get()) || {}, me = u.name || 'Director'; d.settings = FC.startSettings(name);
    d.employees.push({ id: 'e1', name: me, short: me.split(' ')[0], position: 'Director', dept: 'Management', team: 'Management', role: 'owner', managerId: '', salary: 0, joined: FC.today().slice(0, 4) + '-01-01', status: 'Active', email: u.email || '', phone: '', citizen: 'MY', kids: 0, bank: '', lead: 1, createdAt: new Date().toISOString() });
    d.accounts.push({ id: 'a1', name: 'Main bank account', no: '', open: 0, date: FC.today() });
    db.replace(d); FC.setPref('user', 'e1'); FC.setPref('quiet', {}); FC.setPref('seen', []); ui.forget();
  }
  function welcome() {
    ui.panel({ title: 'How would you like to start?', center: true, wide: true, live: false, hold: true, body: (api) => h('div', { class: 'mgrid' },
      h('button', { type: 'button', class: 'mcard', onclick: () => { load(); api.close(); begin(); } }, h('span', { class: 'iic' }, FC.icon('building')), h('b', {}, 'Open the sample company'), h('span', { class: 'mut small' }, 'A small air-conditioning firm with ten staff. Everything in it is made up.')),
      h('button', { type: 'button', class: 'mcard', onclick: () => { api.close(); ui.formPanel({ title: 'Your company', one: true, fields: [{ k: 'name', label: 'Company name', need: true, auto: true }], save: 'Start', onsave: (v) => { own(v.name); begin(); } }); } }, h('span', { class: 'iic ok' }, FC.icon('plus')), h('b', {}, 'Start with an empty company'), h('span', { class: 'mut small' }, 'Your own name, no records. Kept in this browser only, for trying out.'))), onclose: () => { if (!db.ready()) { load(); begin(); } } });
  }

  /* ---------- start ---------- */
  const rebrand = () => { const s = db.ready() && db.settings(), b = FC.edition.brand; if (s && s.demo && b && !s.brandKept && s.company && s.company.name !== b.name && /^Angin Sejati/.test(s.company.name)) { Object.assign(s.company, b); db.flush(); } };
  /* a browser that still keeps an older sample company gets the present one; a name and logo put on the demo stay */
  const renew = () => { const s = db.ready() && db.settings(); if (!s || !s.demo || s.sample === FC.edition.sample || !FC.samples[FC.edition.sample]) return; load(); if (!db.get('employees', FC.pref('user', 'e1'))) FC.setPref('user', 'e1'); FC.setPref('quiet', {}); };
  function begin() { if (!db.ready() && !db.load()) { if (db.isAhead()) { ui.toast('Getting the new version', { icon: 'refresh', ms: 30000 }); return; } if (FC.wantDemo) { load(); FC.setPref('user', 'e1'); } else { welcome(); return; } } renew(); rebrand(); doc.documentElement.lang = { en: 'en', ms: 'ms', zh: 'zh-Hans' }[FC.lang()]; FC.start(); warm(); }
  /* the receipt reader (11 MB) is fetched a few seconds after the app opens, so the first photo in a demo does not wait for it; never on mobile data (an iPhone or iPad does not say which it is on, so there it waits for that first photo) */
  function warm() { const n = root.navigator.connection || {}; if ((root.Pwa && root.Pwa.isIos()) || n.saveData || n.type === 'cellular' || /2g|3g/.test(n.effectiveType || '') || !FC.sees('hr') || !root.OCR) return; setTimeout(() => { const c = doc.createElement('canvas'); c.width = 60; c.height = 30; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 60, 30); root.OCR.readCanvas(c).catch(() => {}); }, 6000); }
  FC.loadPrefs(); db.load();
  $('#btnDemo').addEventListener('click', () => { FC.wantDemo = true; $('#btnNoLogin').click(); });
  if (!doc.body.classList.contains('locked')) begin();
  else new MutationObserver((m, o) => { if (!doc.body.classList.contains('locked')) { o.disconnect(); begin(); } }).observe(doc.body, { attributes: true, attributeFilter: ['class'] });

  /* a claim or leave form saved in the original tools also lands in HR, so it can be approved and paid here */
  doc.addEventListener('flow:saved', (e) => {
    const d = e.detail; if (!db.ready()) return; const who = db.find('employees', (x) => FC.norm(x.name) === FC.norm(d.claimant || d.name)) || FC.me();
    if (d.kind === 'claim') { const cat = { Petrol: 'Fuel', Parking: 'Parking', Toll: 'Toll', Meals: 'Meals', Accommodation: 'Accommodation', Medical: 'Medical' }; FC.flow.saveClaim({ empId: who.id, month: d.month, from: 'form', lines: d.lines.map((l) => ({ id: db.newId('lines'), date: l.date, cat: cat[l.category] || 'Other', shop: l.name, amount: +l.amount || 0, receipt: l.receiptNo, projId: '', how: 'Claim form' })) }, true); ui.toast('Your claim is also waiting for approval in Flow'); }
    if (d.kind === 'leave') { const t = { annual: 'annual', sick: 'sick', unpaid: 'unpaid', personal: 'annual', other: 'annual' }[d.type] || 'annual'; FC.flow.submitLeave({ empId: who.id, type: t, from: d.from, to: d.to, reason: d.reason, mc: d.mc }); ui.toast('Your leave request is also waiting for approval in Flow'); }
  });
  if (root.flowReady) root.flowReady();      // everything is here: a tap made while it was loading is done now (index.html)
})(window);
