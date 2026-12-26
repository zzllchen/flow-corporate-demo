/* Flow Corporate: the building blocks of every screen (buttons, tables, forms, side panels, boards...), so all modules look and behave the same. */
(function (root) {
  'use strict';
  const FC = root.FC, { h, icon, T, db } = FC;
  const doc = root.document;
  const narrow = () => root.matchMedia('(max-width: 760px)').matches;

  /* ---------- small pieces ---------- */
  /* go: 'finance/cash' instead of onclick: opens that page, and there is no button while it is switched off (also linkBtn, menus and the figures) */
  const shut = (to) => !!to && !FC.has(to);
  function btn(label, o) {
    const p = o || {}; if (shut(p.go)) return null;
    return h('button', { type: p.type || 'button', class: `fb ${p.kind || 'soft'}${p.small ? ' sm' : ''}${label ? '' : ' only'}${label === 'Close' ? ' bye' : ''}${p.class ? ' ' + p.class : ''}`, onclick: p.go ? () => FC.go(p.go) : p.onclick, disabled: p.disabled, title: p.title || (label ? null : p.label), 'aria-label': label ? null : p.label },
      p.icon ? icon(p.icon) : null, label ? h('span', {}, label) : null, p.count ? h('b', { class: 'cnt' }, String(p.count)) : null);
  }
  const linkBtn = (label, to, ic) => (typeof to === 'string' && shut(to) ? null : h('button', { type: 'button', class: 'flink', onclick: typeof to === 'string' ? () => FC.go(to) : to }, label, ic ? icon(ic) : null));

  /* one look per state, everywhere: green = finished well, blue = moving, amber = waiting for someone, red = needs attention, grey = not started */
  const TONE = { ok: ['Approved', 'Paid', 'Accepted', 'Won', 'Done', 'Active', 'Received', 'Matched', 'Posted', 'Resolved', 'Present', 'Completed', 'Hired', 'Valid', 'On track', 'In stock', 'Confirmed', 'Ready', 'Validated', 'Available', 'Signed', 'Closed', 'Billed'],
    go: ['Sent', 'Viewed', 'In progress', 'Open', 'Scheduled', 'Ordered', 'Submitted', 'Partly paid', 'Part received', 'New', 'In use', 'Interview', 'Offer', 'Qualified', 'Running', 'Started', 'Converted', 'Contacted', 'Screening'],
    wait: ['Waiting', 'Waiting approval', 'Pending', 'Draft ready', 'On hold', 'At risk', 'Low', 'Due soon', 'Probation', 'Waiting parts', 'Late', 'Checking', 'Review', 'Expiring', 'Waiting for you', 'To check'],
    bad: ['Overdue', 'Rejected', 'Lost', 'Declined', 'Expired', 'Out of stock', 'Absent', 'Off track', 'Mismatch', 'Urgent', 'Blocked', 'Breached'] };
  const toneOf = (s) => Object.keys(TONE).find((k) => TONE[k].includes(s)) || 'idle';
  const word = (t) => (t === 'Open' && FC.lang() !== 'en' ? T('Open (status)') : t);      // "Open" on a button is something to do, on a label or a filter it means not finished yet: two words in Malay and Chinese
  const pill = (text, tone) => h('span', { class: 'pill ' + (tone || toneOf(text)) }, word(text));
  const tag = (text, ic) => h('span', { class: 'ftag' }, ic ? icon(ic) : null, text);
  function demo(why) { const t = why || 'Shown for the demo. It needs setting up before real use.'; return h('button', { type: 'button', class: 'ftag demo', title: t, onclick: (e) => { e.stopPropagation(); toast(t, { icon: 'info' }); } }, 'Demo only'); }      // a button: a finger and the keyboard can ask why too
  const aiTag = (text) => h('span', { class: 'ftag ai' }, icon('spark'), text || 'Flow AI');

  const HUES = ['#0b5cbf', '#0f8f86', '#b45309', '#7c3aed', '#be3d6b', '#0369a1', '#4d7c0f', '#9a3412', '#4338ca', '#0f766e'];
  const hue = (s) => HUES[Array.from(String(s)).reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % HUES.length];
  const initials = (n) => String(n || '?').replace(/\b(bin|binti|a\/l|a\/p|sdn|bhd|encik|puan)\b\.?/gi, ' ').split(/[\s-]+/).map((w) => (w.match(/[\p{L}\p{N}]/u) || [''])[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || '?';      // the first letter or number of a word: never a bracket or half an emoji
  function avatar(who, size) {
    const e = typeof who === 'string' && db.ready() ? db.get('employees', who) : who && who.name ? who : null, n = e ? e.name : typeof who === 'object' ? '?' : String(who || '?');
    return h('span', { class: 'av' + (size ? ' ' + size : ''), style: { '--c': hue(n) }, 'data-name': n, 'aria-hidden': 'true' }, h('i', { raw: initials(n) }));
  }
  const person = (id, sub) => { const e = db.get('employees', id); return h('span', { class: 'who' }, e ? avatar(id, 'sm') : null, h('span', {}, h('b', { raw: e ? e.short || e.name : '—' }), sub ? h('small', {}, sub) : null)); };
  const people = (ids) => h('span', { class: 'avs' }, ids.slice(0, 4).map((i) => avatar(i, 'sm')), ids.length > 4 ? h('span', { class: 'av sm more' }, `+${ids.length - 4}`) : null);

  function card(title, o, ...body) {
    const p = o || {};
    return h('section', { class: 'fcard' + (p.class ? ' ' + p.class : '') },
      title || p.action ? h('header', {}, h('div', {}, title ? h('h3', {}, p.icon ? icon(p.icon) : null, title) : null, p.sub ? h('p', {}, p.sub) : null), p.action || null) : null, ...body);
  }
  const note = (tone, text, action) => h('div', { class: 'fnote ' + tone }, icon(tone === 'ok' ? 'check' : tone === 'ai' ? 'spark' : tone === 'info' ? 'info' : 'warn'), h('div', {}, text), action || null);
  const empty = (o) => h('div', { class: 'fempty' }, h('span', { class: 'eic' }, icon(o.icon || 'folder')), h('b', {}, o.title), o.text ? h('p', {}, o.text) : null, o.action || null);
  const kv = (rows, cls) => h('dl', { class: 'kv' + (cls ? ' ' + cls : '') }, rows.filter((r) => r && r[1] != null && r[1] !== '').map((r) => [h('dt', {}, r[0]), h('dd', {}, r[1])]));
  const bar = (v, tone) => h('span', { class: 'fbar ' + (tone || ''), role: 'img', 'aria-label': FC.pct(v) }, h('i', { style: { width: FC.clamp(v, 0, 1) * 100 + '%' } }));
  const raw = (s) => h('span', { raw: s == null ? '' : s });

  /* ---------- the top of a page ---------- */
  function page(o, ...body) {
    return h('div', { class: 'fpage ' + (o.class || '') },
      h('div', { class: 'phead' },
        h('div', { class: 'ptitle' }, o.back ? h('button', { type: 'button', class: 'pback', onclick: () => FC.go(o.back.to) }, icon('back'), o.back.label) : null, h('h1', {}, o.title), o.sub ? h('p', {}, o.sub) : null),
        o.actions ? h('div', { class: 'pacts' }, o.actions) : null),
      ...body);
  }

  /* figures in a row. { label, value, sub, tone, delta: { text, good, down }, spark: [..], go, onclick, icon } */
  function kpis(list) {
    const l = list.filter(Boolean).map((k) => (shut(k.go) ? Object.assign({}, k, { go: '' }) : k));
    return h('div', { class: 'kpis', style: { '--n': l.length } }, l.map((k) => h(k.go || k.onclick ? 'button' : 'div', { class: 'kpi' + (k.tone ? ' ' + k.tone : ''), type: k.go || k.onclick ? 'button' : null, onclick: k.onclick || (k.go ? () => FC.go(k.go) : null) },
      h('span', { class: 'kl' }, k.icon ? icon(k.icon) : null, h('span', {}, word(k.label))), h('span', { class: 'kv2' }, k.value),
      h('span', { class: 'ks' }, k.delta ? h('em', { class: k.delta.good ? 'up' : k.delta.good === false ? 'dn' : '' }, icon(k.delta.down ? 'downright' : 'upright'), k.delta.text) : null, k.sub ? h('span', {}, k.sub) : null),
      k.spark ? FC.chart.spark(k.spark) : null)));
  }

  /* choose one of a few */
  function segments(opts, value, onpick, label) {
    const el = h('div', { class: 'seg', role: 'group', 'aria-label': label || 'View' }, opts.map((o) => { const v = o.id !== undefined ? o.id : o; return h('button', { type: 'button', class: v === value ? 'on' : '', 'aria-pressed': String(v === value), title: o.title, onclick: () => onpick(v) }, o.icon ? icon(o.icon) : null, o.name !== undefined ? (o.name ? h('span', {}, word(o.name)) : null) : h('span', {}, String(o)), o.count != null ? h('b', {}, String(o.count)) : null); }));
    setTimeout(() => { const on = el.querySelector('.on'); if (!on || el.scrollWidth <= el.clientWidth + 1 || on.offsetLeft - el.offsetLeft + on.offsetWidth <= el.clientWidth - 24) return; const x = (b) => b.offsetLeft - el.offsetLeft, mid = x(on) - (el.clientWidth - on.offsetWidth) / 2, end = x(on) + on.offsetWidth - el.clientWidth, all = Array.from(el.children), first = all.filter((b) => x(b) <= mid && x(b) >= end).pop() || all.find((b) => x(b) >= mid); el.scrollLeft = first && first !== all[0] ? x(first) - 2 : 0; }, 0);      // on a phone the strip slides: the chosen one stays in sight
    return el;
  }

  /* what a page remembers while the app is open (chosen filter, search words) */
  const memory = {};
  /* when the app has just replaced itself with a newer version (update.js), the page finds its filters, tabs and unsent words again: once, and only right after. From then on they go along
     with every new page of this tab: Back then loads a page anew too, and the next version may come before a page with unsent words was opened again. Not when the person loads the
     page again on purpose: that gives a clean one, as always, with today's date */
  const kept = (() => { try { const s = root.sessionStorage, k = JSON.parse(s.getItem('flowcorp-keep')); s.removeItem('flowcorp-keep'); const n = root.performance.getEntriesByType('navigation')[0]; return k && Math.abs(Date.now() - k.at) < 600000 && !(k.left && n && n.type === 'reload') ? k : null; } catch (e) { return null; } })(), again = (kept && kept.state) || {};
  let used = null; const state = (k, d) => { if (used) used.add(k); return memory[k] || (memory[k] = Object.assign({}, d, again[k])); }, forget = (l) => [memory, again].forEach((o) => (l || Object.keys(o)).forEach((k) => { delete o[k]; }));      // forget: a fresh demo shows nothing of the last one
  /* for shell.js. drawing: notes what a page asks for while it is drawn. anew: draws it once more without those, and gives them back when that did not help either */
  const drawing = (f) => { used = new Set(); return f(); };
  const anew = (f) => { const l = Array.from(used || []), was = [memory, again].map((o) => l.filter((k) => o[k]).map((k) => [k, o[k]])); forget(l); try { return f(); } catch (e) { [memory, again].forEach((o, i) => was[i].forEach(([k, v]) => { o[k] = v; })); throw e; } };
  const simple = (v, deep) => v == null || typeof v === 'string' || typeof v === 'boolean' || Number.isFinite(v) || (deep < 6 && typeof v === 'object' && [Object.prototype, Array.prototype].includes(Object.getPrototypeOf(v)) && Object.values(v).every((x) => simple(x, deep + 1)));
  const pack = () => { const o = {}, both = Object.assign({}, again, memory); Object.keys(both).forEach((k) => { o[k] = Object.fromEntries(Object.entries(both[k]).filter(([n, v]) => n !== 'busy' && simple(v, 0))); }); return o; }, working = () => Object.values(memory).some((s) => s.busy === true);
  if (kept) root.addEventListener('pagehide', () => { try { root.sessionStorage.setItem('flowcorp-keep', JSON.stringify({ at: Date.now(), left: !!(FC.started && FC.started()), hash: root.location.hash, y: root.scrollY, state: pack() })); } catch (e) { /* no room: nothing is kept */ } });

  /* ---------- table: sorts, searches, filters; turns into cards on a phone ----------
     cols: { label, key | get (value for sorting and search), cell (what is drawn), right, width, main (title on a phone), meta (second line on a phone), amount (right side on a phone), badge, hide: 'm' (tablet) } */
  /* the search box is as wide as the words in it and the little cross that clears it (a touch screen shows them larger, theme.css). On a phone it takes the room that is there */
  const wide = (t) => { if (!t || narrow()) return null; const px = root.matchMedia('(pointer: coarse)').matches ? 16 : 13.8; return Math.round(FC.clamp(Array.from(T(t)).reduce((n, c) => n + px * (c > '\u2e80' ? 1.02 : 0.525), 24), 60, px * 18.2)) + 'px'; };
  const ROWS = 10;                                      // no list shows more than ten lines at once (owner, 21 December 2026); Show more opens the next ten
  function table(o) {
    const top10 = Math.min(ROWS, o.pageSize || ROWS), st = state('tbl:' + o.id, { q: '', f: o.filter || 'all', sort: o.sort == null ? -1 : o.sort, dir: o.dir || 1, n: top10 });
    const box = h('div', { class: 'ftable' }), body = h('div', { class: 'tbody' });
    const val = (c, r) => (c.get ? c.get(r) : r[c.key]);
    const cell = (c, r) => { const v = c.cell ? c.cell(r) : val(c, r); return v == null || v === '' ? h('span', { class: 'dim' }, '—') : typeof v === 'string' || typeof v === 'number' ? raw(v) : v; };
    function rows() {
      let list = o.rows;
      if (o.filters && st.f !== 'all') { const f = o.filters.find((x) => x.id === st.f); if (f) list = list.filter(f.test); }
      if (st.q) { const words = FC.norm(st.q).split(' '); list = list.filter((r) => { const t = FC.norm(o.cols.map((c) => val(c, r)).concat(o.find ? o.find(r) : []).join(' ')); return words.every((w) => t.includes(w)); }); }
      if (st.sort >= 0) { const c = o.cols[st.sort]; list = list.slice().sort((a, b) => { const x = c.sortBy ? c.sortBy(a) : val(c, a), y = c.sortBy ? c.sortBy(b) : val(c, b); return (typeof x === 'string' && typeof y === 'string' ? x.localeCompare(y) : x < y ? -1 : x > y ? 1 : 0) * st.dir; }); }
      return list;
    }
    const open = (r) => (e) => { const t = e.target.closest('button, a, input, select, label'); if (t && t !== e.currentTarget) return; o.onrow(r); };
    const key = (r) => (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) o.onrow(r); };
    const tap = (r, cls) => ({ class: cls + (o.onrow ? ' tap' : '') + (o.mark && o.mark(r) ? ' mark' : ''), tabindex: o.onrow ? '0' : null, onclick: o.onrow ? open(r) : null, onkeydown: o.onrow ? key(r) : null });
    function paint() {
      const list = rows(), part = list.slice(0, st.n);
      body.textContent = '';
      if (!list.length) {
        /* the page chose this filter itself (open tasks, my customers): nobody searched, so nothing "matches" would be the wrong words */
        if (o.rows.length && !st.q && st.f !== 'all' && st.f === o.filter) { body.append(empty({ icon: 'check', title: 'Nothing here', action: btn('Show all', { small: true, onclick: () => { st.f = 'all'; bars(); paint(); } }) })); return; }
        body.append(o.rows.length ? empty({ icon: 'search', title: 'Nothing matches', text: 'Try another word or filter.', action: btn('Clear', { small: true, onclick: () => { st.q = ''; st.f = 'all'; bars(); paint(); } }) }) : empty(o.empty || { title: 'Nothing here yet' }));
        return;
      }
      if (narrow() && !o.keepTable) {
        const main = o.cols.find((c) => c.main) || o.cols[0], amt = o.cols.find((c) => c.amount), meta = o.cols.filter((c) => c.meta), badge = o.cols.filter((c) => c.badge);
        body.append(h('div', { class: 'mlist' }, part.map((r) => h('div', tap(r, 'mrow'),
          h('div', { class: 'm1' }, h('div', { class: 'mmain' }, cell(main, r)), amt ? h('div', { class: 'mamt' }, cell(amt, r)) : null),
          meta.length || badge.length ? h('div', { class: 'm2' }, h('div', { class: 'mmeta' }, meta.map((c) => h('span', {}, cell(c, r)))), badge.length ? h('div', { class: 'mbadge' }, badge.map((c) => cell(c, r))) : null) : null))));
      } else {
        const cls = (c) => (c.right ? 'r ' : '') + (c.hide ? 'h' + c.hide : '');
        const head = h('tr', {}, o.cols.map((c, i) => h('th', { class: cls(c), style: c.width ? { width: c.width } : null, 'aria-sort': st.sort === i ? (st.dir > 0 ? 'ascending' : 'descending') : null },
          c.label && !c.nosort ? h('button', { type: 'button', onclick: () => { if (st.sort === i) st.dir = -st.dir; else { st.sort = i; st.dir = c.right ? -1 : 1; } paint(); } }, c.label, st.sort === i ? icon(st.dir > 0 ? 'up' : 'down') : null) : c.label || h('span', { class: 'offscreen' }, 'Action'))));
        body.append(h('div', { class: 'tscroll' }, h('table', {}, h('thead', {}, head), h('tbody', {}, part.map((r) => h('tr', tap(r, ''), o.cols.map((c) => h('td', { class: cls(c) }, cell(c, r)))))),
          o.foot ? h('tfoot', {}, h('tr', {}, o.foot(list).map((x, i) => h('td', { class: o.cols[i] ? cls(o.cols[i]) : '' }, x)))) : null)));
      }
      if (list.length > st.n) body.append(h('div', { class: 'tmore' }, btn(T('Show more ({n} left)', { n: list.length - st.n }), { small: true, onclick: () => { st.n += ROWS; paint(); } })));
    }
    const top = h('div', { class: 'ttop' });
    function bars() {
      top.textContent = '';
      if (o.filters) top.append(segments([{ id: 'all', name: o.allName || 'All', count: o.rows.length }].concat(o.filters.map((f) => ({ id: f.id, name: f.name, count: o.rows.filter(f.test).length }))), st.f, (v) => { st.f = v; st.n = top10; bars(); paint(); }, 'Filter'));
      const right = h('div', { class: 'tright' });
      if (o.search !== false && o.rows.length > 5) right.append(h('label', { class: 'tsearch' }, icon('search'), h('input', { type: 'search', value: st.q, style: { minWidth: wide(o.searchText) }, placeholder: o.searchText || 'Search', 'aria-label': 'Search this list', oninput: (e) => { st.q = e.target.value; st.n = top10; paint(); } })));
      if (o.tools) right.append(...[].concat(o.tools).filter(Boolean));
      if (right.childNodes.length) top.append(right);
    }
    bars(); paint();
    if (top.childNodes.length) box.append(top);
    box.append(body);
    return box;
  }
  const setFilter = (id, f, q) => Object.assign(state('tbl:' + id, { q: '', f: 'all', sort: -1, dir: 1, n: 25 }), { f: f || 'all', q: q || '' });

  /* ---------- side panel (a sheet from the bottom on a phone) ---------- */
  const stack = [];
  /* what is drawn again keeps the place of somebody who works with the keyboard: remembers what has the focus and gives it back when the drawing took it away */
  function place(box) {
    const a = doc.activeElement; if (!a || a === doc.body || !box.contains(a)) return null;
    const text = a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(checkbox|radio|range|button|file|color)$/.test(a.type)); if (text && root.matchMedia('(pointer: coarse)').matches) return null;
    try { if (!a.matches(':focus-visible')) return null; } catch (e) { return null; }
    const say = (e) => e.getAttribute('aria-label') || (/^(SELECT|INPUT|TEXTAREA)$/.test(e.tagName) ? e.name || e.id || e.getAttribute('placeholder') : (e.textContent || '').trim().slice(0, 60)) || '';
    const all = () => Array.from(box.querySelectorAll('button, a[href], select, input, textarea, summary, [tabindex]')).filter((e) => e.tagName === a.tagName), name = say(a), l = all(), n = l.indexOf(a), k = l.filter((e) => say(e) === name).indexOf(a);
    return () => { const now = doc.activeElement; if (now && now !== doc.body && now.tagName !== 'DIALOG') return; const m = all(), t = m.filter((e) => say(e) === name)[k] || m[n]; if (!t) return; t.focus({ preventScroll: true }); if (text) try { t.setSelectionRange(t.value.length, t.value.length); } catch (e) { /* a date or number box has no caret */ } };
  }

  /* a double tap: the second tap lands on whatever the first one has just opened, on "Run payroll" in the New list for example. A second tap on the same spot, right after something opened, does nothing.
     A mouse counts its clicks itself (detail): there only the second one of a double click is dropped, somebody quick may press the next button at once */
  let finger = null, opened = null;
  const opens = () => { opened = finger && { x: finger.x, y: finger.y, at: Date.now() }; }, echo = (e) => !!opened && Date.now() - opened.at < 600 && Math.hypot(e.clientX - opened.x, e.clientY - opened.y) < 24;
  doc.addEventListener('pointerdown', (e) => { finger = { x: e.clientX, y: e.clientY, mouse: e.pointerType === 'mouse' }; }, true);
  doc.addEventListener('click', (e) => { if (e.detail > (finger && finger.mouse ? 1 : 0) && echo(e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);

  /* a sheet follows the finger, as in other phone apps: pulled down (a drawer at the side of a tablet: pushed to the right). Let go past a third of it, or with a quick flick, and it is gone; otherwise
     it springs back. The top strip always takes the finger. The rest of the sheet does when it is at its beginning: not on a slider or a signature, not while somebody types, not after a long press */
  const where = (d, x) => { const m = /^matrix(3d)?\((.+)\)$/.exec(root.getComputedStyle(d).transform), v = m ? m[2].split(',') : []; return m ? +v[(m[1] ? 12 : 4) + (x ? 0 : 1)] : 0; }, shift = (x, n) => (n ? `translate${x ? 'X' : 'Y'}(${n}px)` : '');
  const TYPES = 'textarea, select, input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=range]):not([type=file]):not([type=color])';
  let gone = null;                                             // the sheet that is leaving just now
  function pull(d, o, sideways, shut) {
    let s = null, quiet = 0;
    const up = (t, f) => { for (let n = t; n && n !== d; n = n.parentElement) if (f(n, root.getComputedStyle(n))) return true; return false; };
    const near = (t, f) => { for (let n = t; n && n !== d; n = n.parentElement) if (f(n, root.getComputedStyle(n))) return n; return null; };
    /* it runs out softly, as a list does on a phone; the next finger stops it */
    let glide = 0; const run = (r) => { const a = r.last[0], z = r.last[r.last.length - 1]; let v = z && z.at > a.at && Date.now() - z.at < 60 ? (a.p - z.p) / (z.at - a.at) : 0, t = 0; const go = (now) => { if (t) { r.n[r.k] += v * (now - t); v *= Math.pow(0.998, now - t); } t = now; glide = Math.abs(v) > 0.03 ? root.requestAnimationFrame(go) : 0; }; if (Math.abs(v) > 0.15) glide = root.requestAnimationFrame(go); };
    const start = (t, x, y) => {
      const still = !!glide; if (glide) { root.cancelAnimationFrame(glide); glide = 0; }
      const top = stack[stack.length - 1], a = doc.activeElement; s = null; if (!top || top.el !== d || t === d || t.closest('.toasts, .fmenu') || (vv && vv.scale > 1.02)) return;      // a message or a little menu on the sheet is not the sheet; and somebody who has zoomed in moves around with this finger
      const head = !!t.closest('.phd'); s = { t, x, y, head, still, max: 0, at: Date.now(), on: false, way: sideways(), no: !head && (o.strip || (a && d.contains(a) && a.matches(TYPES) && !a.matches('select, [type=date], [type=time], [type=month]'))) };
    };
    const move = (x, y, e) => {
      if (!s) return; const dx = x - s.x, dy = y - s.y, go = s.way ? dx : dy, off = Math.abs(s.way ? dy : dx); s.max = Math.max(s.max, Math.hypot(dx, dy));
      if (!s.on) {
        if (!d.contains(s.t)) { s = null; return; }
        const own = (n, c) => n.matches('canvas, input[type=range]') || (c.touchAction === 'none' && !n.matches('.phd')), full = (n, c) => (s.way ? n.scrollWidth > n.clientWidth + 1 && /auto|scroll/.test(c.overflowX) : n.scrollTop > 0);
        /* claimed as a pull, and then the finger goes another way after all: the phone does not scroll any more for this finger, so it is done here */
        if (s.tap && !s.roll && !(go > 0 && go >= off * 1.2) && Math.max(Math.abs(dx), Math.abs(dy)) >= 8) {
          const v = Math.abs(dy) >= Math.abs(dx), n = near(s.t, (q, c) => (v ? q.scrollHeight > q.clientHeight + 1 && /auto|scroll/.test(c.overflowY) : q.scrollWidth > q.clientWidth + 1 && /auto|scroll/.test(c.overflowX))); if (n) s.roll = { n, k: v ? 'scrollTop' : 'scrollLeft', v, at: (v ? n.scrollTop + dy : n.scrollLeft + dx), last: [] };
        }
        if (s.roll) { const r = s.roll, p = r.v ? dy : dx, at = Date.now(); e.preventDefault(); r.n[r.k] = r.at - p; r.last = r.last.filter((q) => at - q.at < 100).concat({ at, p }); return; }
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
          /* an iPhone starts to scroll by itself after 10 px and then keeps the finger: a move that looks like a pull is claimed before that. Safari gives no click any more for this finger, see tap() */
          if (!s.head && !s.no && go > 2 && go > off * 1.2 && e.cancelable && Date.now() - s.at < 450 && !up(s.t, (n, c) => own(n, c) || full(n, c))) { e.preventDefault(); s.tap = true; }
          return;
        }
        if (s.no || go <= 0 || go < off * 1.2 || e.cancelable === false || (!s.head && (Date.now() - s.at > 450 || up(s.t, full))) || up(s.t, own)) {
          /* nothing to scroll under the finger: the page behind the sheet stays where it is */
          if (Math.abs(dy) > Math.abs(dx) && e.cancelable && !up(s.t, (n, c) => own(n, c) || n.matches(TYPES) || (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(c.overflowY)))) { e.preventDefault(); s.tap = true; return; }
          s = null; return;
        }
        Object.assign(s, { on: true, size: (s.way ? d.offsetWidth : d.offsetHeight) || 1, from: where(d, s.way), last: [] }); Object.assign(d.style, { animation: 'none', transition: 'none' }); d.classList.add('held');
      }
      e.preventDefault(); const n = Math.max(0, s.from + go - 8), at = Date.now(); s.n = n; s.last = s.last.filter((p) => at - p.at < 100).concat({ at, n });
      d.style.transform = shift(s.way, n); d.style.setProperty('--dim', Math.max(0, 1 - n / s.size).toFixed(3));
    };
    /* a tap that slipped a little after all: the browser's own click is called off for certain, and the press is given here, once */
    const tap = (q, e) => {
      const p = e.changedTouches && e.changedTouches[0]; if (!p || q.max > 18 || q.still || Date.now() - q.at > 700 || !d.contains(q.t)) return;
      e.preventDefault(); const f = q.t.closest('label, ' + TYPES), c = f && (f.control || f);
      if (q.t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: root, detail: 1, clientX: p.clientX, clientY: p.clientY })) && c && c.matches(TYPES) && !c.disabled) c.focus();
    };
    const end = (lost, e) => {
      const q = s; s = null; if (!q) return; if (q.still) quiet = Date.now(); if (!q.on) { if (q.roll) { if (!lost) run(q.roll); } else if (q.tap && !lost && e) tap(q, e); return; } d.classList.remove('held'); if (q.n > 9) quiet = Date.now();
      const a = q.last[0], z = q.last[q.last.length - 1], speed = z && z.at > a.at && Date.now() - z.at < 80 ? (z.n - a.n) / (z.at - a.at) : 0;
      if (!lost && ((q.n > Math.min(180, q.size / 3) && speed > -0.2) || (speed > 0.5 && q.n > 20))) { shut(Math.round(Math.max(130, Math.min(260, (q.size - q.n) / Math.max(speed, 1))))); return; }
      d.style.transition = 'transform .32s cubic-bezier(.2, .9, .3, 1)'; d.style.transform = ''; d.style.removeProperty('--dim');
      if (!lost && e && q.n <= 9) tap(q, e);      // it hardly moved: that was a press. Last, because the press may close the sheet
    };
    const follow = (e) => { if (e.touches.length === 1) move(e.touches[0].clientX, e.touches[0].clientY, e); }, let1 = (e) => end(e.type === 'touchcancel', e);
    d.addEventListener('touchstart', (e) => {
      if (e.touches.length > 1) { end(true); return; } const t = e.target; start(t, e.touches[0].clientX, e.touches[0].clientY); if (!s) return;
      /* what the finger touched can be drawn anew while it is held, "Reading 2 of 6" for example: the finger is then only heard on the old piece, which is not in the sheet any more */
      const c = new AbortController(), alone = (f) => (z) => { if (!d.contains(t)) f(z); if (z.type !== 'touchmove') c.abort(); };
      t.addEventListener('touchmove', alone(follow), { passive: false, signal: c.signal }); ['touchend', 'touchcancel'].forEach((n) => t.addEventListener(n, alone(let1), { passive: false, signal: c.signal }));
    }, { passive: true });
    d.addEventListener('touchmove', follow, { passive: false }); ['touchend', 'touchcancel'].forEach((n) => d.addEventListener(n, let1, { passive: false }));
    d.addEventListener('mousedown', (e) => {                    // a narrow window on a computer: the top strip only
      if (e.button || !narrow() || !e.target.closest('.phd') || e.target.closest('button, a, input, select')) return; start(e.target, e.clientX, e.clientY);
      const go = (z) => move(z.clientX, z.clientY, z), stop = () => { root.removeEventListener('mousemove', go); root.removeEventListener('mouseup', stop); end(); }; root.addEventListener('mousemove', go); root.addEventListener('mouseup', stop);
    });
    d.addEventListener('click', (e) => { if (Date.now() - quiet < 350) { e.preventDefault(); e.stopPropagation(); } }, true);      // the finger that let go of the sheet presses nothing in it
  }

  /* { title, sub, body: (api) => node | [], foot: (api) => node | [], wide, center, onclose, class, live, hold: a tap beside it does not shut it, strip: only its top strip can be pulled,
       keep: shut by a person with something typed in it, it says so and can be opened again as it was. true, false, or a function that knows better: (typed) => typed() && ... ; back(): what to do when it is open again }
     Somebody shuts it: the X, Escape, a pull, a tap beside it, the back key. api.close() is the program's own way: saved, or Cancel, so nothing is said */
  function panel(o) {
    const d = h('dialog', { class: 'fpanel' + (o.wide ? ' wide' : '') + (o.center ? ' center' : '') + (o.class ? ' ' + o.class : '') });
    const titleEl = h('div', { class: 'ph-t' }), bodyEl = h('div', { class: 'pbody' }), footEl = h('div', { class: 'pfoot' }), toolEl = h('div', { class: 'ph-x' }), tools = [].concat(o.tools || []).filter(Boolean);
    const api = { el: d, close, shut, paint, body: bodyEl, live: o.live !== false, saved: () => { first.clear(); used = false; next = Date.now(); } }; let back = null, seen = 0, next = 0;
    /* what somebody has typed or picked: every box as it was when it was touched for the first time */
    const keep = o.keep !== undefined ? o.keep : !!o.hold && !o.onclose, first = new Map(), val = (t) => (/^(checkbox|radio)$/.test(t.type) ? t.checked : t.value); let used = false;
    const touch = (e) => { const t = e.target; if (e.type === 'click') { if (t.closest('.fform button')) used = true; return; } if (!t.matches('input, textarea, select') || t.type === 'search') return; if (e.type !== 'focusin') used = true; if (!first.has(t)) first.set(t, e.type === 'focusin' ? val(t) : /^(checkbox|radio)$/.test(t.type) ? !t.checked : ''); };
    if (keep) ['focusin', 'input', 'change', 'click'].forEach((n) => bodyEl.addEventListener(n, touch, true));
    const typed = () => used && (Array.from(first).some(([t, v]) => val(t) !== v && (v || val(t))) || Array.from(bodyEl.querySelectorAll('.fform')).some((f) => f.changed && f.changed()));
    function paint() {
      const top = bodyEl.scrollTop, keep = place(d);
      const t = typeof o.title === 'function' ? o.title() : o.title, sub = typeof o.sub === 'function' ? o.sub() : o.sub;
      titleEl.textContent = ''; titleEl.append(...[t && t.nodeType ? t : h('h2', {}, t || ''), sub ? (sub.nodeType ? sub : h('p', {}, sub)) : null].filter(Boolean));
      if (typeof t === 'string') d.setAttribute('aria-label', T(t));
      const b = [].concat(o.body(api)).flat().filter(Boolean); bodyEl.textContent = ''; bodyEl.append(...b);
      const f = o.foot ? [].concat(o.foot(api)).flat().filter(Boolean) : []; let rest = f; toolEl.replaceChildren(...tools);
      /* a phone: "..." stands beside the X, Delete at the end of what there is to read, and a line with nothing but Close is left out: the X and the pull do that. What stays is what the sheet is for */
      if (narrow()) { const is = (x, c) => !!x.matches && x.matches(c), up = f.filter((x) => is(x, '.fb.only')), low = f.filter((x) => is(x, '.dangerlink')); toolEl.append(...up); bodyEl.append(...low); rest = f.filter((x) => !up.includes(x) && !low.includes(x)); if (!o.hold && rest.length === 1 && is(rest[0], '.bye')) rest = []; }
      footEl.textContent = ''; footEl.append(...rest); footEl.hidden = !rest.length; toolEl.hidden = !toolEl.childNodes.length;
      bodyEl.scrollTop = top; if (keep) keep();
    }
    let off = null, done = false;
    d.addEventListener('click', (e) => { if ((done || (e.detail && Date.now() - next < 400)) && !(e.target.closest && e.target.closest('.toasts'))) { e.preventDefault(); e.stopPropagation(); } }, true);      // while the panel slides away its buttons are dead: a second tap on Save must not save twice. The same when the next customer has just come in (saved()): the second tap was not meant for them
    const sideways = () => !narrow() && !o.center;
    function shut(ms) { if (done) return; const lost = !!keep && (typeof keep === 'function' ? !!keep(typed) : typed()); close(undefined, ms); if (lost) setTimeout(() => toast('Closed without saving', { icon: 'info', back: true, action: { label: 'Open it again', run: again } }), (ms || (narrow() ? 240 : 170)) + 20); }      // only when the sheet has gone: a screen reader hears nothing from the page behind an open one
    /* the same panel comes back, with every word, tick and place in it */
    function again() { if (!done) return; if (d.isConnected) { setTimeout(again, 40); return; } done = false; d.classList.remove('out', 'far', 'held', 'keys', 'past'); d.removeAttribute('style'); if (o.live !== false) paint(); show(); if (o.back) o.back(); }
    function close(v, ms) { if (done) return; done = true; seen = bodyEl.scrollTop; if (menuOff) menuOff(); if (off) off(); const i = stack.indexOf(api); if (i >= 0) stack.splice(i, 1); leave(ms); setTimeout(() => { if (toastBox && d.contains(toastBox)) { (stack.length ? stack[stack.length - 1].el : doc.body).append(toastBox); lift(); } if (d.close) d.close(); d.remove(); if (back) back(); FC.emit('panel-gone'); }, ms || (narrow() ? 240 : 170)); if (o.onclose) o.onclose(v); }
    /* it goes from where it is now, held by a finger or still on its way in; let go by a finger (ms) it goes all the way */
    function leave(ms) { const x = sideways(); Object.assign(d.style, { animation: 'none', transition: 'none', transform: shift(x, where(d, x)) }); d.getBoundingClientRect(); Object.assign(d.style, { transition: '', transitionDuration: ms ? ms + 'ms' : '', transform: '' }); d.classList.add('out'); if (ms) d.classList.add('far'); gone = { d, at: Date.now() }; }
    d.append(h('div', { class: 'pin' }, h('header', { class: 'phd' }, titleEl, toolEl, btn('', { icon: 'x', kind: 'plain', label: 'Close', onclick: () => shut() })), bodyEl, footEl));
    d.addEventListener('cancel', (e) => { e.preventDefault(); shut(); });
    d.addEventListener('close', () => { if (!d.open) shut(); });                 // the back gesture of an Android phone can shut a panel without asking: it still has to leave the list and tell its owner
    pull(d, o, sideways, shut);
    let downOn = null;
    d.addEventListener('pointerdown', (e) => { downOn = e.target; });
    d.addEventListener('click', (e) => { if (e.target === d && downOn === d && !o.hold) shut(); });
    titleEl.setAttribute('tabindex', '-1'); doc.body.append(d); paint();
    function show() {
      /* one sheet makes room for the next in the same moment: the dark behind them stays as it is */
      const hand = gone && Date.now() - gone.at < 60; d.classList.toggle('next', !!hand); if (hand) gone.d.classList.add('past');
      back = place(doc.body); if (!d.isConnected) doc.body.append(d); try { d.showModal(); } catch (e) { d.classList.add('flat'); d.setAttribute('open', ''); } stack.push(api); opens(); if (toastBox && toastBox.childNodes.length) { d.append(toastBox); lift(); }      // a message with Undo stays in reach when a panel opens right after it
      bodyEl.scrollTop = seen; const auto = bodyEl.querySelector('[autofocus]'); if (auto && !narrow()) auto.focus(); else titleEl.focus({ preventScroll: true });
      fitKeys();
      if (o.live !== false) off = FC.on('change', () => { if (!done) paint(); });
    }
    show();
    return api;
  }
  let menuOff = null;                                          // takes the open little menu away
  const closeAll = (person) => { if (menuOff) menuOff(); if (!person && toastBox) toastBox.querySelectorAll('.toast.back').forEach((t) => t.remove()); stack.slice().forEach((p) => (person ? p.shut() : p.close())); };      // person: somebody went to another page, with the back key for example

  /* a phone's keyboard covers the bottom of the page without making the page smaller: an open panel, the search list and the messages move into the part still seen */
  const vv = root.visualViewport;
  function fitKeys(bring) {
    if (!vv) return;
    const full = Math.max(root.innerHeight, doc.documentElement.clientHeight), on = vv.scale < 1.05 && full - vv.height > 120;      // not when somebody has only zoomed in
    const top = on ? vv.offsetTop + 'px' : '', under = on ? Math.max(0, full - vv.offsetTop - vv.height) + 'px' : '', high = on ? vv.height + 'px' : '';
    stack.forEach(({ el: d }) => {
      Object.assign(d.style, { top, bottom: under, maxHeight: high, height: on && !narrow() && !d.classList.contains('center') ? high : '' });
      if (d.firstChild) d.firstChild.style.maxHeight = high; d.classList.toggle('keys', on);
      const a = doc.activeElement; if (on && bring === true && a && a !== d && d.contains(a) && a.matches('input, textarea, select')) a.scrollIntoView({ block: 'nearest' });
    });
    const c = doc.querySelector('dialog.cmd');
    if (c) { c.style.top = top; c.style.marginTop = on ? '8px' : ''; const l = c.querySelector('.cmdlist'); if (l) l.style.maxHeight = on ? Math.max(96, vv.offsetTop + vv.height - l.getBoundingClientRect().top - 8) + 'px' : ''; }
    if (toastBox) toastBox.style.marginBottom = under;
  }
  if (vv) { vv.addEventListener('resize', () => fitKeys(true)); vv.addEventListener('scroll', () => fitKeys()); }
  /* a phone turned on its side: a list inside an open panel changes between a table and cards, as the pages do */
  root.matchMedia('(max-width: 760px)').addEventListener('change', () => { stack.forEach((p) => { if (p.live) p.paint(); }); fitKeys(); });

  function confirm(title, o) {
    const p = o || {};
    return new Promise((resolve) => {
      let ans = false;
      panel({ title, center: true, live: false, class: 'ask', onclose: () => resolve(ans), body: () => h('p', { class: 'asktext' }, p.text || ''), foot: (api) => [btn(p.no || 'Cancel', { onclick: () => api.close() }), btn(p.ok || 'OK', { kind: p.danger ? 'danger' : 'primary', onclick: () => { ans = true; api.close(); } })] });
    });
  }

  /* ---------- short message at the bottom, with Undo when something can be put back ---------- */
  let toastBox = null;
  const lift = () => setTimeout(() => { const f = toastBox.parentNode && toastBox.parentNode.querySelector(':scope > .pin > .pfoot'); toastBox.style.bottom = f && f.offsetHeight ? f.offsetHeight + 12 + 'px' : ''; }, 60);      // messages sit above a panel's buttons, also when those take two rows on a phone
  function toast(text, o) {
    const p = o || {};
    if (!toastBox) toastBox = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
    (stack.length ? stack[stack.length - 1].el : doc.body).append(toastBox);       // a panel covers the page: the message goes inside it
    const el = h('div', { class: 'toast ' + (p.tone || '') + (p.undo ? ' undo' : '') + (p.back ? ' back' : '') }, icon(p.icon || (p.tone === 'bad' ? 'warn' : 'check')), h('span', {}, text), p.action ? h('button', { type: 'button', onclick: () => { p.action.run(); gone(); } }, p.action.label) : null);
    const gone = () => { el.classList.add('out'); setTimeout(() => el.remove(), 200); };
    if (p.undo) toastBox.querySelectorAll('.toast.undo').forEach((x) => x.remove());      // only the last step can be put back: an older Undo would silently take the newer step back too
    toastBox.append(el); while (toastBox.childNodes.length > 3) toastBox.firstChild.remove();
    lift(); fitKeys();
    setTimeout(gone, p.ms || (p.action ? 7000 : 3800));
  }
  /* Undo takes back this step and leaves what was saved since (a reply, a new task). When that builds on this step it says so and leaves everything */
  function back(before) { let after = ''; setTimeout(() => { after = db.snapshot(); }, 0); return () => { const ok = db.undo(before, after); toast(ok ? 'Put back as it was' : 'Something saved since builds on this, so it can\'t be undone', ok ? { icon: 'refresh' } : { tone: 'bad' }); return ok; }; }
  function undoable(text, fn) { const before = db.snapshot(), r = db.batch(fn); toast(text, { undo: true, action: { label: 'Undo', run: back(before) } }); return r; }

  /* ---------- little menu under a button ---------- */
  function menu(anchor, items, o) {                     // o.two: a long list, in two columns without the small lines
    if (menuOff) menuOff();
    doc.querySelectorAll('.fmenu').forEach((m) => m.remove());
    const m = h('div', { class: 'fmenu' + (o && o.two ? ' two' : ''), role: 'menu' }, items.filter((i) => i && !shut(i.go)).map((i) => (i === '-' ? h('div', { class: 'msep' }) : i.head ? h('div', { class: 'mhead' }, i.head) : h('button', { type: 'button', role: 'menuitem', class: i.danger ? 'danger' : i.on ? 'on' : '', onclick: () => { gone(); if (i.go) FC.go(i.go); else i.run(); } }, i.icon ? icon(i.icon) : i.node || null, h('span', {}, i.raw ? raw(i.raw) : i.name, i.sub ? h('small', {}, i.sub) : null), i.on ? icon('check', 'tick') : null))));
    const host = anchor.closest('dialog') || doc.body; host.append(m);
    /* always inside what is really seen (zoom, keyboard, a button that is half scrolled away); placed again when the phone is turned */
    const place = () => {
      const x = vv ? vv.offsetLeft : 0, y = vv ? vv.offsetTop : 0, W = vv ? vv.width : root.innerWidth, H = vv ? vv.height : root.innerHeight;
      m.style.maxHeight = Math.max(120, H - 16) + 'px';
      const a = anchor.getBoundingClientRect(), w = m.offsetWidth, ht = m.offsetHeight;
      m.style.left = Math.max(x + 8, Math.min(a.left + w > x + W - 8 ? a.right - w : a.left, x + W - w - 8)) + 'px';
      m.style.top = Math.max(y + 8, Math.min(a.bottom + ht + 8 > y + H && a.top - ht - 6 >= y + 8 ? a.top - ht - 6 : a.bottom + 6, y + H - ht - 8)) + 'px';
    };
    const turned = () => { if (anchor.isConnected) place(); else gone(); };
    const gone = () => { m.remove(); menuOff = null; doc.removeEventListener('pointerdown', out, true); doc.removeEventListener('keydown', esc, true); root.removeEventListener('resize', turned); if (vv) vv.removeEventListener('resize', turned); };
    place(); opens(); menuOff = gone; root.addEventListener('resize', turned); if (vv) vv.addEventListener('resize', turned);
    const out = (e) => { if (!m.contains(e.target) && !echo(e)) gone(); };
    const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); gone(); anchor.focus(); } if (e.key === 'Tab') { e.preventDefault(); gone(); anchor.focus(); } if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const b = Array.from(m.querySelectorAll('button')), i = b.indexOf(doc.activeElement); b[(i + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length].focus(); } };
    setTimeout(() => { if (menuOff !== gone) return; doc.addEventListener('pointerdown', out, true); doc.addEventListener('keydown', esc, true); }, 0);
    const f = m.querySelector('button'); if (f) f.focus({ preventScroll: true });
  }

  /* ---------- forms ----------
     fields: { k, label, type: text|area|number|money|date|time|month|select|person|people|chips|check|email|tel|custom|head, options, need, test(value, values), wrong: what to say when the test fails, hint, span, show(values), ph } */
  const PICKED = ['select', 'person', 'people', 'chips'], WRONG = { date: 'Check the date', money: 'Check the amount', number: 'Check the number' };
  function form(fields, values, o) {
    const v = Object.assign({}, values), p = o || {}, refs = {};
    const el = h('div', { class: 'fform' + (p.one ? ' one' : '') }), was = JSON.stringify(v); el.changed = () => JSON.stringify(v) !== was;
    const opts = (f) => (typeof f.options === 'function' ? f.options(v) : f.options || []).map((x) => (x && x.id !== undefined ? x : { id: x, name: String(x) }));
    const shows = () => fields.forEach((x) => { const r = refs[x.k || x.label]; if (x.show && r) r.wrap.hidden = !x.show(v); });
    /* what is wrong with a box, in a few words ('' when it is fine), and the line under the box that says so */
    const wrong = (f) => { if (!f.k || !refs[f.k] || (f.show && !f.show(v))) return ''; const x = v[f.k]; if (f.need && (x == null || x === '' || (Array.isArray(x) && !x.length))) return PICKED.includes(f.type) ? 'Choose one' : 'Fill this in'; return f.test && x !== '' && x != null && !f.test(x, v) ? (typeof f.wrong === 'function' ? f.wrong(x, v) : f.wrong) || WRONG[f.type] || 'Check this' : ''; };
    function mark(f, say) {
      const w = refs[f.k].wrap, box = w.querySelector('input, select, textarea, [role=group]'), old = w.querySelector(':scope > .ferr'), native = box && !box.matches('[role=group]');
      w.classList.toggle('bad', !!say); if (old) old.remove();
      if (box) { if (native) { if (say) box.setAttribute('aria-invalid', 'true'); else box.removeAttribute('aria-invalid'); } box.removeAttribute('aria-describedby'); }
      if (!say) return;
      const id = 'e' + Math.random().toString(36).slice(2, 8); w.insertBefore(h('small', { class: 'ferr', id }, icon('warn'), h('span', {}, say)), w.querySelector(':scope > .hint')); if (box) box.setAttribute('aria-describedby', id);
    }
    const isBad = (r) => r && r.field.k && r.wrap.querySelector(':scope > .ferr');
    const changed = (f) => { if (f.onchange) f.onchange(v, api); shows(); if (p.onchange) p.onchange(v, api); fields.forEach((x) => { if (isBad(refs[x.k])) mark(x, wrong(x)); }); };      // a line goes away the moment its box is right
    const remake = (k) => { const r = refs[k]; if (!r) return; const was = isBad(r), old = r.wrap; old.replaceWith(make(r.field)); if (was) mark(r.field, wrong(r.field)); };
    const staff = () => db.where('employees', (e) => e.status !== 'Left');
    function make(f) {
      if (f.type === 'head') { const w = h('div', { class: 'fhead' }, h('h4', {}, f.label), f.hint ? h('p', {}, f.hint) : null); refs[f.label] = { wrap: w, field: f }; return w; }
      const id = 'f' + Math.random().toString(36).slice(2, 8);
      let inp, wrap = null;
      const upd = (x) => { v[f.k] = x; if (wrap) wrap.classList.remove('bad'); changed(f); };
      if (f.type === 'custom') inp = f.draw(v, upd, api);
      else if (f.type === 'area') { inp = h('textarea', { id, rows: f.rows || 3, placeholder: f.ph || '', oninput: (e) => upd(e.target.value) }); inp.value = v[f.k] || ''; if (f.auto) inp.setAttribute('autofocus', ''); } else if (f.type === 'select' || f.type === 'person') {
        const list = f.type === 'person' ? staff().map((e) => ({ id: e.id, name: e.name, raw: 1 })) : opts(f);
        inp = h('select', { id, onchange: (e) => upd(e.target.value) }, f.blank !== undefined || v[f.k] == null || v[f.k] === '' ? h('option', { value: '' }, f.blank || 'Choose…') : null, list.map((x) => (x.raw ? h('option', { value: x.id, raw: x.name }) : h('option', { value: x.id }, x.name))));
        inp.value = v[f.k] == null ? '' : v[f.k];
      } else if (f.type === 'people') {
        const set = new Set(v[f.k] || []);
        inp = h('div', { class: 'fpick', role: 'group' }, staff().map((e) => { const b = h('button', { type: 'button', class: set.has(e.id) ? 'on' : '', 'aria-pressed': String(set.has(e.id)), onclick: () => { if (set.has(e.id)) set.delete(e.id); else set.add(e.id); b.classList.toggle('on'); b.setAttribute('aria-pressed', String(set.has(e.id))); upd(Array.from(set)); } }, avatar(e.id, 'xs'), raw(e.short || e.name)); return b; }));
      } else if (f.type === 'check') {
        inp = h('label', { class: 'fcheck' }, h('input', { type: 'checkbox', id, checked: !!v[f.k], onchange: (e) => upd(e.target.checked) }), h('span', {}, f.label, f.hint ? h('small', {}, f.hint) : null));
      } else if (f.type === 'chips') {
        inp = h('div', { class: 'fpick', role: 'group' }, opts(f).map((x) => h('button', { type: 'button', class: v[f.k] === x.id ? 'on' : '', 'aria-pressed': String(v[f.k] === x.id), onclick: (e) => { inp.querySelectorAll('button').forEach((b) => { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); }); e.currentTarget.classList.add('on'); e.currentTarget.setAttribute('aria-pressed', 'true'); upd(x.id); } }, x.icon ? icon(x.icon) : null, x.name)));
      } else {
        const money = f.type === 'money', numeric = money || f.type === 'number';
        inp = h('input', { id, type: numeric ? 'number' : f.type || 'text', step: f.step || (money ? '0.01' : numeric ? 'any' : null), min: f.min, max: f.max, inputmode: numeric ? 'decimal' : f.keys || null, placeholder: f.ph || '', autocomplete: 'off', list: f.list ? id + 'l' : null, oninput: (e) => upd(numeric ? (e.target.value === '' ? null : +e.target.value) : e.target.value) });
        inp.value = v[f.k] == null ? '' : v[f.k];
        if (f.auto) inp.setAttribute('autofocus', '');
        if (f.type === 'date') { const el = inp, dry = () => el.classList.toggle('nodate', !el.value); el.dataset.ph = T('Pick a date'); dry(); el.addEventListener('input', dry); el.addEventListener('change', dry); }
        if (f.list) inp = h('span', { class: 'fwraps' }, inp, h('datalist', { id: id + 'l' }, f.list().map((x) => h('option', { value: x }))));
        if (money) inp = h('span', { class: 'frm' }, h('i', { raw: 'RM' }), inp);
      }
      wrap = h('div', { class: 'ff' + (f.span || ['area', 'people', 'custom', 'chips'].includes(f.type) ? ' span' : '') },
        f.type === 'check' || !f.label ? null : h('label', { for: id }, f.label, f.need ? h('i', { class: 'req' }, ' *') : null), inp, f.hint && f.type !== 'check' ? h('small', { class: 'hint' }, f.hint) : null);
      refs[f.k] = { wrap, field: f };
      if (f.show) wrap.hidden = !f.show(v);
      return wrap;
    }
    const api = {
      el, values: v,
      set(k, x) { v[k] = x; remake(k); },
      redraw(k) { remake(k); },
      check() {
        let ok = true;
        fields.forEach((f) => { if (!f.k || !refs[f.k]) return; const say = wrong(f); mark(f, say); if (say && ok) { const w = refs[f.k].wrap, i = w.querySelector('input, select, textarea') || w.querySelector('button'); if (i) i.focus({ preventScroll: true }); w.scrollIntoView({ block: 'center' }); ok = false; } });
        if (!ok) toast('Please check the marked boxes', { tone: 'bad' });
        return ok;
      },
    };
    fields.forEach((f) => el.append(make(f)));
    return api;
  }
  function formPanel(o) {                               // { title, sub, fields, values, save, onsave(values) -> false keeps it open, wide, intro, extra, danger }
    const f = form(o.fields, o.values || {}, { onchange: o.onchange, one: o.one });
    const p = panel({ title: o.title, sub: o.sub, wide: o.wide, live: false, hold: true, keep: (typed) => f.el.changed() || typed(), body: () => [o.intro || null, f.el, o.extra ? o.extra(f) : null], foot: (api) => [o.danger ? btn(o.danger.name, { kind: 'plain', class: 'dangerlink', onclick: () => { api.close(); o.danger.run(); } }) : null, btn('Cancel', { onclick: () => api.close() }), btn(o.save || 'Save', { kind: 'primary', icon: o.saveIcon, onclick: () => { if (f.check() && o.onsave(f.values, api) !== false) api.close(); } })] });
    p.form = f;
    return p;
  }

  /* ---------- board: drag a card to another column (mouse or finger); the menu on each card does the same for the keyboard ---------- */
  function board(o) {                                   // { cols: [{ id, name, sum }], items, col: (x) => id, card: (x) => node, onmove(x, to), onopen }
    const el = h('div', { class: 'board', style: { '--cols': o.cols.length } });
    o.cols.forEach((c) => {
      const items = o.items.filter((x) => o.col(x) === c.id);
      const list = h('div', { class: 'blist', data: { col: c.id } }, items.map((x) => {
        const k = h('div', { class: 'bcard', tabindex: '0', onclick: (e) => { if (k.dragged || e.target.closest('button')) return; o.onopen(x); }, onkeydown: (e) => { if (e.key === 'Enter' && e.target === k) o.onopen(x); } }, o.card(x),
          o.onmove ? h('button', { type: 'button', class: 'bmove', title: 'Move to…', 'aria-label': 'Move to…', onclick: (e) => menu(e.currentTarget, [{ head: 'Move to' }].concat(o.cols.filter((y) => y.id !== c.id).map((y) => ({ name: y.name, run: () => o.onmove(x, y.id) })))) }, icon('dots')) : null);
        if (o.onmove) drag(k, x);
        return k;
      }), items.length ? null : h('p', { class: 'bnone' }, 'Nothing here'));
      el.append(h('section', { class: 'bcol', 'aria-label': c.name }, h('header', {}, h('b', {}, c.name), h('span', { class: 'bn' }, String(items.length)), c.sum ? h('small', {}, c.sum(items)) : null), list));
    });
    function drag(k, x) {
      let sx = 0, sy = 0, ghost = null, over = null, timer = 0, pid = null;
      const start = (e) => {
        el.style.scrollSnapType = 'none';      // snapping would pull back every small step towards a column off the screen
        ghost = k.cloneNode(true); ghost.classList.add('ghost'); ghost.style.width = k.offsetWidth + 'px'; doc.body.append(ghost); k.classList.add('lift'); k.dragged = true;
        try { k.setPointerCapture(pid); } catch (err) { /* pointer already gone */ }
        move(e);
      };
      const move = (e) => {
        ghost.style.transform = `translate(${e.clientX - ghost.offsetWidth / 2}px, ${e.clientY - 24}px) rotate(1.5deg)`;
        const t = doc.elementsFromPoint(e.clientX, e.clientY).map((n) => n.closest && n.closest('.bcol')).find(Boolean);
        if (over && over !== t) over.classList.remove('over');
        over = t || null; if (over) over.classList.add('over');
        const r = el.getBoundingClientRect(); if (e.clientX > r.right - 50) el.scrollLeft += 14; else if (e.clientX < r.left + 50) el.scrollLeft -= 14;
      };
      const onmove = (e) => { const far = Math.hypot(e.clientX - sx, e.clientY - sy); if (ghost) { e.preventDefault(); move(e); } else if (e.pointerType === 'mouse' && far > 6) start(e); else if (e.pointerType !== 'mouse' && far > 8) clearTimeout(timer); };
      const end = (drop) => {
        clearTimeout(timer); k.removeEventListener('pointermove', onmove); if (!ghost) return;
        ghost.remove(); ghost = null; k.classList.remove('lift'); el.style.scrollSnapType = '';
        const to = over && over.querySelector('.blist').dataset.col; if (over) over.classList.remove('over'); over = null;
        setTimeout(() => { k.dragged = false; }, 50);
        if (drop && to && to !== o.col(x)) o.onmove(x, to);
      };
      k.addEventListener('pointerdown', (e) => { if (e.button || e.target.closest('button')) return; sx = e.clientX; sy = e.clientY; pid = e.pointerId; k.addEventListener('pointermove', onmove); if (e.pointerType !== 'mouse') timer = setTimeout(() => start(e), 320); });       // a finger holds first, so the page still scrolls
      k.addEventListener('pointerup', () => end(true)); k.addEventListener('pointercancel', () => end(false));
      k.addEventListener('touchmove', (e) => { if (ghost) e.preventDefault(); }, { passive: false });
      k.addEventListener('dragstart', (e) => e.preventDefault());
      k.addEventListener('contextmenu', (e) => { if (ghost) e.preventDefault(); });      // Android's long press must not open a menu over the card being carried
    }
    return el;
  }

  /* what happened, newest first */
  const timeline = (items) => h('ol', { class: 'tline' }, items.map((i) => h('li', { class: i.tone || '' }, h('span', { class: 'td' }, icon(i.icon || 'clock')), h('div', {}, h('b', {}, i.title), i.text ? h('p', { raw: i.text }) : null, i.when ? h('small', {}, i.when) : null), i.action || null)));
  const historyOf = (ref) => { const l = db.history(ref).slice(0, 12); return l.length ? timeline(l.map((x) => ({ icon: x.ai ? 'spark' : x.kind === 'approval' ? 'check' : 'clock', title: T(x.text, x.vars), when: `${FC.emp(x.by) || 'Flow'} · ${FC.ago(x.at)}` }))) : null; };

  /* files made on this device */
  function download(name, data, type) { if (root.FlowUpdate) root.FlowUpdate.hold(60000); const b = data instanceof Blob ? data : new Blob([data], { type: type || 'text/plain' }); const a = h('a', { href: URL.createObjectURL(b), download: name }); doc.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }      // an iPhone asks "Download?" first: the file must still be there when the answer comes
  const csv = (rows) => '﻿' + rows.map((r) => r.map((c) => { let t = String(c == null ? '' : c); if (/^[=+\-@\t\r\n＝＋－＠]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t)) t = "'" + t; return /[",;\t\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }).join(',')).join('\r\n');       // a cell that starts with = + - @ or a tab could run as a formula in Excel: made plain text
  const saveCsv = (name, rows) => { download(name + '.csv', csv(rows), 'text/csv;charset=utf-8'); toast('Saved to your Downloads'); };
  async function copy(text, done) { try { await root.navigator.clipboard.writeText(text); } catch (e) { const t = h('textarea', { class: 'offscreen', readonly: true }); t.value = text; (stack.length ? stack[stack.length - 1].el : doc.body).append(t); t.focus({ preventScroll: true }); t.select(); t.setSelectionRange(0, t.value.length); doc.execCommand('copy'); t.remove(); } toast(done || 'Copied'); }
  const wa = (phone, text) => { const n = (db.settings().demo ? '' : String(phone || '')).replace(/\D/g, '').replace(/^0/, '60'); root.open(`https://wa.me/${n}?text=${encodeURIComponent(text)}`, '_blank', 'noopener'); };
  const mail = (to, subject, body) => root.open(`mailto:${db.settings().demo ? '' : encodeURIComponent(String(to || '').trim()).replace(/%40/g, '@')}?subject=${encodeURIComponent(subject || '')}&body=${encodeURIComponent(body || '')}`);      // the address is encoded, so an imported one can't add a hidden receiver

  Object.assign(FC, { narrow, ui: { place, btn, linkBtn, word, pill, toneOf, tag, demo, aiTag, avatar, person, people, card, note, empty, kv, bar, raw, page, kpis, segments, state, forget, drawing, anew, pack, working, kept, table, setFilter, panel, closeAll, confirm, toast, undoable, back, menu, form, formPanel, board, timeline, historyOf, download, csv, saveCsv, copy, wa, mail, hue, initials, stack } });
})(window);
