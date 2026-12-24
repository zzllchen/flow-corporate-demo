/* Flow Corporate: the frame around every module (side menu, top bar, search, notices, the phone's tab bar) and the addresses (#/sales/quotes).
   A module registers itself with FC.module(); nothing here knows what a module does. Switching a module off in Admin removes it everywhere. */
(function (root) {
  'use strict';
  const FC = root.FC, { h, icon, T, db, ui } = FC;
  const doc = root.document, $ = (s) => doc.querySelector(s);
  const modules = {}, actions = [], openers = {}, finders = [];
  let route = { mod: 'home', page: '', arg: '' }, openMod = '';

  /* ---------- what modules hand in ---------- */
  // { id, name, icon, need, pages: [{ id, name, icon, need, render(arg), badge(), hidden }] }
  // a module may hand in its pages from two files: they are put together in the order of "o"
  const module_ = (m) => { const had = modules[m.id]; modules[m.id] = Object.assign({}, had, m, { pages: (had ? had.pages : []).concat(m.pages || []).sort(FC.by((p) => p.o || 50)) }); };
  const action = (a) => actions.push(a);                    // { name, icon, module, need, run, hint }: the New menu and the search box
  const opener = (c, f) => { openers[c] = f; };             // how a record of this kind is shown
  const nameOfTab = (key) => { const [a, b] = String(key).split('/'), m = modules[a], p = m && m.pages.find((x) => x.id === b); return p && FC.has(a) ? p.name : m ? m.name : ''; }, offNow = (key) => ui.toast(T('“{x}” is switched off', { x: T(nameOfTab(key)) }), { icon: 'lock' });
  const open = (c, id) => { const k = c || db.COLLECTIONS.find((x) => db.get(x, id)), tab = FC.TAB[k]; if (tab && !FC.has(tab)) return offNow(tab); return openers[k] ? openers[k](id) : undefined; };      // no kind given: the record is looked up by its id
  const finder = (tab, f) => finders.push({ tab, f });      // (words) => [{ name, sub, icon, run }], left out while that tab is off

  const mayPage = (m, p) => FC.has(`${m.id}/${p.id}`) && FC.can(m.id, p.need || m.need || 'own') && (!p.show || p.show());
  const pagesOf = (m) => m.pages.filter((p) => !p.hidden && mayPage(m, p));
  const list = () => FC.edition.modules.map((id) => modules[id]).filter((m) => m && FC.sees(m.id, m.need || 'own') && pagesOf(m).length);
  const tabKeys = () => FC.edition.modules.flatMap((id) => (modules[id] ? modules[id].pages.filter((p) => !p.hidden).map((p) => `${id}/${p.id}`) : [])).filter((k) => !FC.tabLocked(k));      // every tab that can be switched off
  const allActions = () => actions.filter((a) => FC.sees(a.module, a.need || 'own') && (!a.tab || FC.has(a.tab)));

  /* ---------- addresses ---------- */
  const plain = (t) => { try { return decodeURIComponent(t); } catch (e) { return t; } };      // a broken address (#/%) opens the "not available" page instead of stopping the app
  const parse = (hash) => { const p = String(hash || '').replace(/^#\/?/, '').split('/').map(plain); return { mod: p[0] || 'home', page: p[1] || '', arg: p[2] || '' }; };
  function go(to) { if (!FC.has(to)) { offNow(to); return; } const hash = '#/' + to; if (root.location.hash === hash) render(true); else root.location.hash = hash; }
  function resolve(r) {
    const m = modules[r.mod];
    if (!m || !FC.sees(m.id, m.need || 'own')) return null;
    const pages = m.pages.filter((p) => mayPage(m, p));
    return { m, p: pages.find((p) => p.id === r.page) || (r.page ? null : pages[0]) };
  }

  let shown = '', last = ''; const tried = new Set();
  function render(top) {
    const r = resolve(route), box = $('#fcPage'), key = route.mod + '/' + route.page + '/' + route.arg;
    const y = root.scrollY, keep = shown === key || (!shown && last === key) ? ui.place(box) : null; last = key;
    if (shown !== key || top) doc.body.classList.remove('menu');      // turning the phone draws the page again: an open menu stays
    if (!r || !r.p) {
      tool('');
      const off = modules[route.mod] && !FC.has(route.mod + (route.page ? '/' + route.page : ''));
      box.textContent = ''; box.append(ui.page({ title: 'This page is not available' }, ui.card(null, {}, ui.empty({ icon: 'lock', title: off ? T('“{x}” is switched off', { x: T(nameOfTab(route.mod + '/' + route.page)) }) : T('{who} can\'t open this page', { who: (FC.me() || {}).name || '' }), action: ui.btn('Go to Home', { kind: 'primary', onclick: () => go('home') }) }))));
      paintNav(); return;
    }
    if (r.p.tool) { box.textContent = ''; tool(r.p.tool, r.p); } else {
      tool('');
      let node;
      const id = `${r.m.id}/${r.p.id || ''}`, draw = () => { try { return ui.drawing(() => r.p.render(route.arg)); } catch (e) { if (!ui.kept || tried.has(id)) throw e; tried.add(id); return ui.anew(() => r.p.render(route.arg)); } };      // after an update: a filter of the version before that this page does not know any more is dropped, once for each page
      try { node = draw(); } catch (e) { console.error(e); node = ui.page({ title: r.p.name }, ui.note('bad', 'Something went wrong on this page. Reload, or reset the demo data in Admin.')); }
      if (shown === key && node.classList) node.style.animation = 'none';
      box.textContent = ''; box.append(node);
    }
    const changed = shown !== key; shown = key;
    doc.title = `${T(r.p.name || r.m.name)} – ${FC.edition.name}`;
    paintNav();
    if (changed || top) { if (changed) root.scrollTo(0, 0); } else root.scrollTo(0, y);
    if (keep) keep();
  }

  /* the original claim, leave and name card tools live on the same page: shown when their address is open */
  let toolNow = '';
  function tool(name, p) {
    const main = $('#fcClassic'); if (!main) return;
    doc.body.classList.toggle('tool', !!name); main.hidden = !name; $('#fcPage').hidden = !!name;
    if (name && name !== toolNow) { const b = $({ claim: '#tabClaim', leave: '#tabLeave', cards: '#tabCards' }[name]); if (b) b.click(); }
    // the form starts with the name of whoever is looking (a name typed by hand is left alone)
    if (name) { const me = FC.me(), all = db.all('employees').map((e) => e.name); ['#claimant', '#lName'].forEach((id) => { const i = $(id); if (i && me && i.value !== me.name && (!i.value || all.includes(i.value))) { i.value = me.name; i.dispatchEvent(new Event('input', { bubbles: true })); } }); }
    if (name) { const t = $('#fcToolbar'); t.textContent = ''; t.append(h('h1', {}, p.name), ui.btn(p.backName || 'Back', { icon: 'back', small: true, onclick: () => go(p.backTo || 'home') })); }
    toolNow = name;
  }

  /* ---------- side menu ---------- */
  const hex = (c) => (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c) ? c : '');      // the colour may come from a file: only a colour code is used, never url(...)
  const brandStyle = () => { const b = db.settings().company || {}, c = hex(b.color); return { '--brand': c || '#1737ad', '--brand2': hex(b.color2) || c || '#3d8bff' }; };
  function logo(cls) { const c = db.settings().company || {}, b = FC.edition.brand || {}, pic = cls === undefined && b.mark && c.logo === b.logo ? b.mark : c.logo; return pic ? h('span', { class: (cls || 'colo') + ' img' }, h('img', { src: pic, alt: '' })) : h('span', { class: cls || 'colo', style: brandStyle() }, h('span', { raw: ui.initials(c.name || 'F') })); }
  /* the menus are drawn again after every step: whoever moves with the keyboard stays on the same button */
  const nameOf = (b) => b.getAttribute('aria-label') || (b.querySelector('span') || b).textContent;
  const navOpen = () => FC.pref('navOpen', {}) || {};
  const setOpen = (id, open, quiet) => { FC.setPref('navOpen', Object.assign({}, navOpen(), { [id]: open })); if (!quiet) paintNav(); };
  function paintNav() {
    const was = doc.activeElement, box = was && was.matches('button') ? ['#fcSide', '#fcTop', '#fcTabs'].map($).find((x) => x && x.contains(was)) : null, name = box ? nameOf(was).replace(/\d+/g, '') : '';
    drawNav();
    if (box) { const b = Array.from(box.querySelectorAll('button')).find((x) => nameOf(x).replace(/\d+/g, '') === name); if (b) b.focus({ preventScroll: true }); }
  }
  function drawNav() {
    const side = $('#fcSide'), c = db.settings().company || {}, me = FC.me();
    const mods = list(), G = FC.edition.groups || [], inG = G.flatMap((g) => g[1]), order = G.flatMap(([label, ids]) => { const l = ids.map((id) => mods.find((m) => m.id === id)).filter(Boolean); return l.length ? [{ head: label || '' }].concat(l) : []; }).concat(mods.filter((m) => !inG.includes(m.id)));
    const nav = h('nav', { class: 'fcnav', 'aria-label': 'Modules' }, order.map((m) => {
      if (m.head != null) return m.head ? h('div', { class: 'ngroup' }, m.head) : h('div', { class: 'ngroup line', 'aria-hidden': 'true' });
      const pages = pagesOf(m), solo = pages.length < 2, on = route.mod === m.id, mine = navOpen()[m.id], isOpen = !solo && (mine != null ? mine : on);      // as many open as you like; the page you are on opens by itself
      const badge = m.badge ? m.badge() : 0;
      return h('div', { class: 'nm' + (on ? ' on' : '') + (isOpen ? ' open' : '') + (solo ? ' solo' : '') },
        h('button', { type: 'button', title: m.name, 'aria-expanded': solo ? null : String(isOpen), onclick: () => { if (solo) { go(m.id + (pages[0] && pages[0].id ? '/' + pages[0].id : '')); return; } if (on || isOpen) { setOpen(m.id, !isOpen); return; } setOpen(m.id, true, true); go(m.id + '/' + pages[0].id); } }, icon(m.icon), h('span', {}, m.name), badge ? h('b', { class: 'nbadge hot' }, String(badge)) : null, solo ? null : icon('chev', 'chev' + (badge ? ' tight' : ''))),
        solo ? null : h('div', { class: 'nsub' }, pages.map((p) => { const n = p.badge ? p.badge() : 0, cur = on && (route.page ? route.page === p.id : p === pages[0]); return h('button', { type: 'button', class: cur ? 'on' : '', 'aria-current': cur ? 'page' : null, onclick: () => go(`${m.id}/${p.id}`) }, h('span', {}, p.name), n ? h('b', { class: 'nbadge' }, String(n)) : null); })));
    }));
    const old = side.querySelector('.fcnav'), y = old ? old.scrollTop : 0;
    side.replaceChildren(
      h('div', { class: 'fcco' }, logo(), h('div', {}, h('b', { raw: c.short || c.name || 'My company' }), h('small', { raw: FC.edition.name }))), nav);
    nav.scrollTop = y;
    // top bar
    const waiting = FC.approvals.waiting().length, fresh = notices().filter((n) => !n.seen && (n.weight == null || n.weight >= 70)).length;
    $('#fcTop').replaceChildren(
      h('button', { class: 'tbtn', type: 'button', 'aria-label': 'Menu', title: 'Menu', onclick: () => { if (root.matchMedia('(max-width: 900px)').matches) doc.body.classList.toggle('menu'); else { doc.body.classList.toggle('mini'); FC.setPref('mini', doc.body.classList.contains('mini')); } } }, icon('panel')),
      (() => { const r = resolve(route); if (!r || !r.p) return ''; /* a page this person can't open has no path to show; null would be written as a word */ const sub = r.p.name && r.p.name !== r.m.name && r.m.pages.length > 1; return h('nav', { class: 'crumb', 'aria-label': 'You are here' }, sub ? h('button', { type: 'button', onclick: () => go(r.m.id) }, r.m.name) : h('b', {}, r.m.name), sub ? h('span', { class: 'sep', 'aria-hidden': 'true' }, '/') : null, sub ? h('b', {}, r.p.name) : null); })(),
      h('button', { class: 'fcsearch', type: 'button', onclick: () => command() }, icon('search'), h('span', { class: 'wide' }, 'Search or jump to anything'), h('span', { class: 'narrow' }, 'Search'), h('kbd', { raw: 'Ctrl K' })),
      h('span', { class: 'topsp' }),
      FC.sees('assistant/ask') ? h('button', { class: 'tbtn ask', type: 'button', title: 'Ask Flow', 'aria-label': 'Ask Flow', onclick: () => go('assistant') }, icon('spark'), h('span', {}, 'Ask Flow')) : null,
      h('button', { class: 'tbtn new', type: 'button', title: 'New', 'aria-label': 'New', onclick: (e) => createMenu(e.currentTarget) }, icon('plus'), h('span', {}, 'New')),
      h('button', { class: 'tbtn tlang', type: 'button', title: 'Language', 'aria-label': 'Language', onclick: (e) => langMenu(e.currentTarget) }, h('span', { raw: { en: 'EN', ms: 'BM', zh: '中' }[FC.lang()] })),
      h('button', { class: 'tbtn', type: 'button', title: 'Notices', 'aria-label': T('Notices') + (fresh ? ` (${fresh})` : ''), onclick: bell }, icon('bell'), fresh ? h('b', { class: 'dot' }, String(Math.min(fresh, 99))) : null),
      h('button', { class: 'viewas', type: 'button', title: 'Viewing as', 'aria-label': T('Viewing as') + ' ' + (me ? me.name : ''), onclick: (e) => whoMenu(e.currentTarget) }, ui.avatar(me ? me.id : '?', 'sm'), h('span', {}, h('b', { raw: me ? me.short || me.name.split(' ')[0] : '' }), h('small', {}, me ? FC.roles()[me.role].name : '')), icon('down')));
    // the phone's tab bar
    const tab = (id, name, ic, on, n, cls) => h('button', { type: 'button', class: (on ? 'on ' : '') + (cls || ''), 'aria-label': name, onclick: id }, icon(ic), cls ? null : h('span', {}, name), n ? h('b', { class: 'dot' }, String(n)) : null);
    $('#fcTabs').replaceChildren(...[tab(() => go('home'), 'Home', 'home', route.mod === 'home' && route.page !== 'approvals'), tab(() => go('home/approvals'), 'Approvals', 'check', route.page === 'approvals', waiting), tab((e) => createMenu(e.currentTarget), 'New', 'plus', false, 0, 'plus'), FC.sees('assistant/ask') ? tab(() => go('assistant'), 'Ask Flow', 'spark', route.mod === 'assistant') : FC.has('home/tasks') ? tab(() => go('home/tasks'), 'Tasks', 'task', route.page === 'tasks') : null, tab(() => doc.body.classList.add('menu'), 'Menu', 'menu', false)].filter(Boolean));
  }

  /* the New list. With the bar at the bottom (phones, tablets held upright) it is a sheet from the bottom, like every other panel: a list that has to find its own
     place beside the button can end up out of sight behind the bars of the browser */
  const plus = { touched: 0, clicked: 0, opened: 0, error: '', last: '', sheet: '' };      // what the + button of this phone did (the grey line under "Version")
  function createMenu(a) {
    const low = root.matchMedia('(max-width: 900px)').matches; plus.clicked++;
    if (!low) { createList(a); return; }
    try { createSheet(); } catch (e) { plus.error = String((e && e.message) || e).slice(0, 80); console.error(e); doc.querySelectorAll('dialog.newsheet:not([open])').forEach((d) => d.remove()); createList(a.isConnected ? a : $('#fcTabs .plus')); }
    if (doc.querySelector('dialog.newsheet[open], .fmenu')) plus.opened++; setTimeout(() => { const d = doc.querySelector('dialog.newsheet[open] .pin, .fmenu'); plus.sheet = d ? 'sheet ' + Math.round(d.getBoundingClientRect().top) : ''; }, 400);
  }
  function createSheet() {
    if (doc.querySelector('dialog.newsheet[open]')) return;
    const by = FC.group(allActions(), (x) => x.module), order = FC.edition.modules.filter((m) => by[m] && modules[m]);
    ui.panel({ title: 'New', class: 'newsheet', live: false, body: (api) => order.map((m) => h('div', { class: 'sect' }, h('h4', {}, modules[m].name), h('div', { class: 'newg' }, by[m].map((x) => h('button', { type: 'button', onclick: () => { api.close(); x.run(); } }, h('span', { class: 'iic' }, icon(x.icon)), h('span', {}, x.name)))))) });
  }
  const createList = (a) => ui.menu(a, [{ head: 'New' }].concat(allActions().map((x) => ({ name: x.name, icon: x.icon, sub: x.hint, run: x.run }))), { two: true });
  const langMenu = (a) => ui.menu(a, [['en', 'English'], ['ms', 'Bahasa Malaysia'], ['zh', '中文']].map(([id, name]) => ({ raw: name, on: FC.lang() === id, run: () => FC.setLang(id) })));
  function whoMenu(a) {
    const st = db.settings(), me = FC.me();
    const item = (id, name, ic) => { const b = $(id); return b && !b.hidden ? { name, icon: ic, run: () => b.click() } : null; };
    const cast = (st.cast || []).map((id) => db.get('employees', id)).filter(Boolean);
    ui.menu(a, [
      st.demo ? { head: 'See Flow as…' } : null,
      ...(st.demo ? cast.map((e) => ({ raw: e.name, sub: T(e.position), node: ui.avatar(e.id, 'sm'), on: me && e.id === me.id, run: () => become(e.id) })) : []),
      st.demo ? '-' : null,
      st.demo ? { name: 'Use my logo', icon: 'upload', run: () => FC.demo.brand() } : null, st.demo ? { name: 'Reset the demo', icon: 'refresh', run: () => FC.demo.reset() } : null, st.demo ? '-' : null,
      item('#btnInstall', 'Put Flow on my phone', 'phone'),      // My receipts, Claim reminders and Claim tool settings only served the old claim form, which left the menu with it (modules/pay.js)
      FC.can('admin', 'view') ? { name: 'Company settings', icon: 'building', run: () => go('admin') } : null,
      { name: 'Leave this session', icon: 'out', run: () => $('#btnSignOut').click() },
      root.FlowUpdate && root.FlowUpdate.version ? { raw: T('Version {v}', { v: root.FlowUpdate.version }), icon: 'info', run: about } : null,
    ]);
  }
  /* which version this is, and a button to get the newest one by hand. The grey line is for a photo of the screen when something does not work on one phone only */
  function about() {
    const U = root.FlowUpdate, small = h('p', { class: 'verline' }); let st = 'look', since = 0;
    const say = () => ({ look: 'Looking for a newer version', newest: 'This is the newest version', new: T('Version {v} is ready', { v: U.online() }), wait: 'Getting the new version', offline: 'No internet right now', full: 'The update has to wait: the browser is out of space. Remove some pictures first.', fail: 'That did not work. Try again in a minute.' }[st]);
    const p = ui.panel({ title: T('Version {v}', { v: U.version }), center: true, live: false, class: 'ask', body: () => [h('p', { class: 'asktext', role: 'status' }, say()), st === 'new' && !U.safe ? ui.note('warn', 'This browser keeps nothing. The company on the screen now is lost when you update.') : null, small],
      foot: (api) => (st === 'new' || st === 'wait' ? ui.btn(T('Get version {v}', { v: U.online() }), { kind: 'primary', icon: 'refresh', disabled: st === 'wait', onclick: async () => { if (Date.now() - since < 500) return; st = 'wait'; api.paint(); if (!await U.open()) { st = db.isFull() ? 'full' : 'fail'; api.paint(); } } }) : st === 'offline' || st === 'fail' ? ui.btn('Try again', { icon: 'refresh', onclick: look }) : ui.btn('Close', { onclick: () => api.close() })) });
    function look() { st = 'look'; p.paint(); U.check().then((x) => { st = x; since = Date.now(); p.paint(); return phone(); }).then((x) => { small.textContent = x; }); }      // since: a tap meant for Close must not land on the button that has just taken its place
    look();
  }
  async function phone() {
    const n = root.navigator, ua = n.userAgent, vv = root.visualViewport, m = (r) => (r.exec(ua) || [])[1] || '', app = n.standalone || root.matchMedia('(display-mode: standalone)').matches;
    let os = m(/OS (\d[\d_]*) like Mac/) ? 'iOS ' + m(/OS (\d[\d_]*) like Mac/).replace(/_/g, '.').replace(/^18\.[67].*/, '$& or newer') : m(/(Android [\d.]+|Windows|Macintosh|Linux)/), model = ''; const D = n.userAgentData;
    if (D && D.getHighEntropyValues) try { const x = await D.getHighEntropyValues(['model', 'platformVersion']); model = x.model || ''; os = `${D.platform} ${parseInt(x.platformVersion, 10) || ''}`.trim(); } catch (e) { /* not told */ }
    const b = [['Samsung Internet', /SamsungBrowser\/(\d+)/], ['Edge', /Edg\w*\/(\d+)/], ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/], ['Chrome', /(?:CriOS|Chrome)\/(\d+)/], ['Safari', /Version\/([\d.]+)/]].find(([, r]) => r.test(ua));
    return [[app ? 'Home Screen' : 'Browser', model, os, b ? b[0] + ' ' + m(b[1]) : '', `${root.innerWidth} × ${root.innerHeight}`],      // an iPhone stopped telling its version after 18.6
      [vv ? `view ${Math.round(vv.height)}/${Math.round(vv.offsetTop)}` : '', `+ ${plus.touched}/${plus.clicked}/${plus.opened}`, plus.last, plus.sheet, plus.error, `online ${root.FlowUpdate.online() || '?'}`]].map((l) => l.filter(Boolean).join(' · ')).join('\n');
  }
  function become(id) {
    FC.setPref('user', id); ui.closeAll(); openMod = '';
    const e = db.get('employees', id);
    const r = resolve(route); if (!r || !r.p) { route = { mod: 'home', page: '', arg: '' }; root.history.replaceState(null, '', '#/home'); }
    shown = ''; render(); ui.toast(T('You now see what {who} sees', { who: e.name }), { icon: 'eye' });
  }

  /* ---------- notices: early warnings and approvals, one list ---------- */
  function notices() {
    const seen = new Set(FC.pref('seen', []));
    const a = FC.approvals.waiting().map((x) => ({ id: 'ap:' + x.id, tone: 'go', icon: 'check', title: x.title, text: T('Waiting for your approval'), big: x.amount ? FC.rm0(x.amount) : '', go: 'home/approvals' }));
    return a.concat(FC.allAlerts()).slice(0, 10).map((x) => Object.assign({ seen: seen.has(x.id) }, x));
  }
  function bell() {
    const l = notices(), mixed = l.some((n) => n.seen);      // all new: no need to say it on every line
    ui.panel({ title: 'Notices', live: false,
      body: (api) => (l.length ? h('div', { class: 'ilist' }, l.map((n) => h('button', { class: 'irow', type: 'button', onclick: () => { api.close(); run(n); } }, h('span', { class: 'iic ' + (n.tone || '') }, icon(n.icon || 'bell')), h('div', {}, h('b', { raw: n.title }), n.chip || n.text ? h('small', { raw: String(n.chip || n.text).replace(/^\p{Ll}/u, (c) => c.toUpperCase()) }) : null), n.big ? h('span', { class: 'iend tnum', raw: n.big }) : null, n.seen || !mixed ? null : h('span', { class: 'pill go' }, 'New')))) : ui.empty({ icon: 'check', title: 'Nothing needs you' })),
      onclose: () => { FC.setPref('seen', FC.uniq(l.map((n) => n.id))); paintNav(); } });
  }
  const run = (n) => { if (n.run) n.run(); else if (n.go) go(n.go); };

  /* ---------- search box: pages, actions, records, or a question ---------- */
  function command(start) {
    let sel = 0, items = [];
    const d = h('dialog', { class: 'cmd', 'aria-label': 'Search' }), inp = h('input', { type: 'text', placeholder: 'Type a name, a number or a question', 'aria-label': 'Search', value: start || '', autocomplete: 'off', spellcheck: 'false' }), out = h('div', { class: 'cmdlist', role: 'listbox' });
    const close = () => { d.close(); d.remove(); };
    const pick = (i) => { const x = items[i]; if (!x) return; close(); x.run(); };
    const ask = (q) => ({ name: T('Ask Flow: “{q}”', { q }), icon: 'spark', kind: T('Question'), run: () => { FC.ask.start(q); go('assistant'); } });
    function paint() {
      const q = FC.norm(inp.value), words = q.split(' ').filter(Boolean), hit = (t) => words.every((w) => FC.norm(t).includes(w));
      const pages = list().flatMap((m) => pagesOf(m).map((p) => ({ name: T(p.name || m.name), sub: pagesOf(m).length > 1 ? T(m.name) : '', icon: p.icon || m.icon, kind: T('Page'), find: `${m.name} ${p.name} ${T(m.name)} ${T(p.name)} ${p.also || ''}`, run: () => go(m.id + (p.id ? '/' + p.id : '')) })));
      const acts = allActions().map((a) => ({ name: T(a.name), icon: a.icon, kind: T('New'), find: `${a.name} ${T(a.name)} new create add`, run: a.run }));
      const isQ = /\?$/.test(q) || /^(how|what|who|which|when|why|show|berapa|siapa|apa|bila|mana|谁|多少|什么)/.test(q);
      if (!q) items = pages.slice(0, 7).concat(acts.slice(0, 5));
      else {
        const recs = finders.filter((x) => FC.has(x.tab)).flatMap(({ f }) => { try { return f(words, hit) || []; } catch (e) { return []; } }).slice(0, 14);
        items = [].concat(isQ && FC.sees('assistant/ask') ? [ask(inp.value.trim())] : [], pages.filter((p) => hit(p.find)).slice(0, 5), acts.filter((a) => hit(a.find)).slice(0, 4), recs, !isQ && FC.sees('assistant/ask') ? [ask(inp.value.trim())] : []);
      }
      sel = FC.clamp(sel, 0, Math.max(0, items.length - 1));
      out.replaceChildren(...items.map((x, i) => { const b = h('button', { type: 'button', role: 'option', 'aria-selected': String(i === sel), class: i === sel ? 'on' : '', onclick: () => pick(i), onpointermove: () => { if (sel !== i) { sel = i; mark(); } } }, icon(x.icon || 'doc'), h('span', {}, h('b', { raw: x.name }), x.sub ? h('small', { raw: x.sub }) : null), h('em', { raw: x.kind || '' })); return b; }));
    }
    const mark = () => Array.from(out.children).forEach((b, i) => { b.classList.toggle('on', i === sel); b.setAttribute('aria-selected', String(i === sel)); if (i === sel) b.scrollIntoView({ block: 'nearest' }); });
    inp.addEventListener('input', () => { sel = 0; paint(); });
    inp.addEventListener('keydown', (e) => { if (e.isComposing || e.keyCode === 229) return;      // Enter that picks a Chinese word must not open a result
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % items.length; mark(); } else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + items.length) % items.length; mark(); } else if (e.key === 'Enter') { e.preventDefault(); pick(sel); } });
    d.append(h('div', { class: 'cmdin' }, icon('search'), inp), out, h('div', { class: 'cmdfoot' }, h('span', {}, h('kbd', { raw: '↑ ↓' }), 'Move'), h('span', {}, h('kbd', { raw: 'Enter' }), 'Open'), h('span', {}, h('kbd', { raw: 'Esc' }), 'Close')));
    d.addEventListener('click', (e) => { if (e.target === d) close(); }); d.addEventListener('close', () => d.remove());
    doc.body.append(d); d.showModal(); paint(); inp.focus();
  }

  /* ---------- start ---------- */
  let started = false;
  function start() {
    if (started) return; started = true;
    const roomy = root.matchMedia('(min-width: 901px)'), slim = () => doc.body.classList.toggle('mini', roomy.matches && !!FC.pref('mini', false)); slim(); if (roomy.addEventListener) roomy.addEventListener('change', slim);      /* the slim menu is for wide screens only: a tablet turned upright gets its names back */
    route = parse(root.location.hash);
    if (!root.location.hash) root.history.replaceState(null, '', '#/home');
    root.addEventListener('hashchange', () => { const was = route.mod; route = parse(root.location.hash); if (route.mod !== was && navOpen()[route.mod] === false) setOpen(route.mod, true, true); ui.closeAll(true); const s = $('dialog.cmd'); if (s) { s.close(); s.remove(); } openMod = ''; render(); });      // the phone's back button leaves no search box or menu over the next page; arriving in a module opens it in the menu
    doc.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k') { e.preventDefault(); if (!doc.querySelector('dialog.cmd')) command(); } if (e.key === 'Escape') doc.body.classList.remove('menu'); });
    $('#fcScrim').addEventListener('click', () => doc.body.classList.remove('menu'));
    /* the bar at the bottom of a phone: a tap that brings no click within a third of a second is carried out anyway. An iPhone keeps some taps near the bottom edge for
       itself, and a bar that is drawn again under the finger loses the tap. The finger is matched with the place of the buttons, whatever it is said to have touched; the end of
       the touch is heard on the part that was touched, because that part may be gone from the page by then. A click that comes after all, too late, is not done a second time */
    const bar = $('#fcTabs'), clear = () => bar.offsetHeight > 0 && !doc.body.classList.contains('menu') && !doc.querySelector('dialog[open], .fmenu'); let late = 0, made = null, turn = 0;
    const spot = (x, y) => Array.from(bar.children).findIndex((b) => { const r = b.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= Math.min(r.top, b.firstChild.getBoundingClientRect().top) && y <= bar.getBoundingClientRect().bottom; });
    doc.addEventListener('click', (e) => { clearTimeout(late); if (made && e.isTrusted && Date.now() - made.at < 700 && Math.hypot(e.clientX - made.x, e.clientY - made.y) < 30) { e.preventDefault(); e.stopImmediatePropagation(); } if (e.isTrusted) made = null; }, true);
    doc.addEventListener('touchstart', (e) => {
      const t = e.touches[0], x = t.clientX, y = t.clientY, at = Date.now(), top = root.scrollY, i = e.touches.length === 1 && clear() ? spot(x, y) : -1, mine = ++turn; clearTimeout(late); if (y > root.innerHeight - 160) plus.last = `touch ${Math.round(y)}, bar ${Math.round(bar.getBoundingClientRect().top)}`; if (i < 0) return; if (bar.children[i].classList.contains('plus')) plus.touched++;
      e.target.addEventListener('touchend', (z) => {
        const u = z.changedTouches[0]; if (turn !== mine || z.touches.length || Date.now() - at > 700 || Math.hypot(u.clientX - x, u.clientY - y) > 14 || Math.abs(root.scrollY - top) > 3) return;      // a second finger, a long press, a drag: nobody asked for the button
        clearTimeout(late); late = setTimeout(() => { const n = clear() && bar.children[i]; if (n) { made = { x, y, at: Date.now() }; n.click(); } }, 330);
      }, { once: true, passive: true });
    }, { capture: true, passive: true });
    /* iPhone: when the keyboard has gone, or the app comes back, the page can stay pushed up a little: the bar is then not where it is drawn, and a tap on it lands beside it. One pixel
       there and, two pictures later, back puts it right. A page too short to move is made longer for that moment. Most typing is done in a panel, so it is looked at again when that closes */
    const vv = root.visualViewport; let nudge = 0, keys = false;
    const settle = () => { clearTimeout(nudge); nudge = setTimeout(() => {
      const a = doc.activeElement, y = root.scrollY, b = doc.body.style, page = doc.documentElement, was = b.minHeight; if (vv.scale > 1.02 || doc.hidden || doc.querySelector('dialog[open]') || (a && a.matches('input, textarea, select')) || (!keys && vv.offsetTop < 1 && root.innerHeight - vv.height < 1)) return;
      keys = false; if (page.scrollHeight < root.innerHeight + 2) b.minHeight = root.innerHeight + 2 + 'px';
      root.scrollTo(0, y ? y - 1 : 1); root.requestAnimationFrame(() => root.requestAnimationFrame(() => { root.scrollTo(0, y); b.minHeight = was; }));
    }, 350); };
    if (vv && root.navigator.standalone !== undefined) { vv.addEventListener('resize', () => { if (root.innerHeight - vv.height > 120 && vv.scale < 1.02) keys = true; else if (keys) settle(); }); doc.addEventListener('focusout', settle); FC.on('panel-gone', settle); root.addEventListener('pageshow', settle); doc.addEventListener('visibilitychange', settle); }
    let queued = 0, drawnAt = 0, hit = null;
    FC.on('change', () => { if (!queued) queued = root.requestAnimationFrame(() => { queued = 0; drawnAt = Date.now(); if (!toolNow) render(); else paintNav(); }); });
    /* a double tap on a button that saves at once: the list has moved up by then and the second tap would land on the next line. A second tap on the same spot, right after the page was drawn again, does nothing; the keyboard is not touched (detail 0) */
    $('#fcPage').addEventListener('click', (e) => { if (!e.detail) return; const n = Date.now(), p = hit; hit = { x: e.clientX, y: e.clientY, t: n }; if (p && n - p.t < 400 && drawnAt >= p.t && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 16) { e.preventDefault(); e.stopPropagation(); } }, true);
    root.matchMedia('(max-width: 760px)').addEventListener('change', () => { if (!toolNow) render(); });
    FC.on('storage-full', () => ui.toast('This was not saved: the browser is out of space. Remove some pictures.', { tone: 'bad', ms: 8000 }));
    render();
    /* the app has just replaced itself with a newer version: back at the place that was being read, without the page sliding in again */
    const k = ui.kept; if (k && k.hash === root.location.hash) {
      const n = $('#fcPage').firstElementChild, back = () => root.scrollTo(0, k.y), off = () => root.removeEventListener('load', back); if (n) n.style.animation = 'none';
      if (k.y) { back(); root.requestAnimationFrame(back); root.addEventListener('load', back, { once: true }); ['touchstart', 'wheel', 'keydown'].forEach((e) => root.addEventListener(e, off, { once: true, passive: true })); }
    }
    FC.emit('started');
  }

  Object.assign(FC, { modules, module: module_, action, opener, open, finder, tabKeys, go, start, command, notices, allActions, runNotice: run, become, logo, brandStyle, refresh: () => { shown = ''; if (started) render(); }, route: () => route, list, started: () => started });
})(window);
