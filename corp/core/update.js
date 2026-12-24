/* The app keeps itself up to date, in the browser and from the Home Screen.
   corp/version.json says which version is online, and what is in each of its files. A higher number than this page was loaded with is fetched in the background, checked file
   by file (just after publishing, the web server can still hand out a few old ones), and shown at a moment when nobody is in the middle of something. What was on the screen comes
   back: the page, the place on it, chosen filters and words not sent yet. Nothing of the app itself is needed here, so a release with a fault can still be replaced by the next one.
   A page that was opened by hand in those first minutes can be half old itself: its own files are checked too, once for each version, and it is opened again when one was old.
   The number goes up with: python tools/publish.py bump */
(function (root) {
  'use strict';
  const S = 1000, M = 60 * S, EVERY = M, QUIET = 20 * S, AGAIN = 2 * M, LATE = 15 * M;
  const numberIn = (html) => +((/corp\/core\/update\.js\?v=(\d+)/.exec(html) || [])[1] || 0);
  const newer = (online, mine) => Number.isInteger(online) && mine > 0 && online > mine;
  /* the same number is tried again after 2, 4, 8 … minutes, at most an hour: a page that will not change is never loaded in a circle */
  const mayTry = (last, v, now) => !last || last.v !== v || now - last.at >= Math.min(AGAIN * Math.pow(2, last.n - 1), 60 * M);
  /* the scripts, styles and word lists a page asks for */
  const filesIn = (html) => Array.from(new Set(Array.from(html.matchAll(/(?:src|href)="((?:corp|js|css|assets)\/[^"?]+\.(?:js|css)(?:\?v=\d+)?)"/g), (m) => m[1])));
  /* what a file says, in 16 letters, whichever way its lines end (tools/publish.py counts the same) */
  const lines = (data) => { const b = new Uint8Array(data), o = new Uint8Array(b.length); let n = 0; for (let i = 0; i < b.length; i++) if (b[i] !== 13 || b[i + 1] !== 10) o[n++] = b[i]; return o.subarray(0, n); };
  const sum = async (data) => Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256', lines(data))).subarray(0, 8), (x) => x.toString(16).padStart(2, '0')).join('');
  if (typeof module !== 'undefined' && module.exports) { module.exports = { numberIn, newer, mayTry, filesIn, sum }; return; }

  const doc = root.document, loc = root.location, mine = numberIn((doc.currentScript || {}).src || ''), KEY = 'flowcorp-update';      // corp/isolate.js leaves names that start with flowcorp as they are
  /* a new version is opened at an address of its own (?v=18-…), which no phone can have kept from before; the address is tidied right after */
  const came = +((/[?&]v=(\d+)/.exec(loc.search) || [])[1] || 0), plain = () => loc.pathname + loc.search.replace(/([?&])v=[\d-]+&?/, '$1').replace(/[?&]$/, ''), fresh = (v) => { const p = plain(); return `${p}${p.includes('?') ? '&' : '?'}v=${v}-${Date.now() % 1e8}`; };
  if (came) try { root.history.replaceState(root.history.state, '', plain() + loc.hash); } catch (e) { /* the address keeps its number */ }
  /* a browser that keeps nothing would lose the company with every refresh: there only the button in the account menu does it */
  let safe = true; try { root.localStorage.setItem(KEY + '-try', '1'); root.localStorage.removeItem(KEY + '-try'); } catch (e) { safe = false; }
  let memo = came > mine ? { v: came, at: Date.now(), n: 1 } : null;
  const read = () => { try { return JSON.parse(root.sessionStorage.getItem(KEY)) || memo; } catch (e) { return memo; } }, keep = (x) => { memo = x; try { root.sessionStorage.setItem(KEY, JSON.stringify(x)); } catch (e) { /* remembered until the page goes */ } };

  /* ---------- in the middle of something? says what, or nothing ---------- */
  let back = Date.now(), touched = 0, down = 0, held = 0, picking = 0, printing = false, spoken = false, form = false;
  const boxes = new Set(), talking = new Set(), ofApp = (f) => { try { return f(root.FC); } catch (e) { return false; } };      // the app may be the very thing that is broken
  const typed = () => {      // words count for as long as they stand there, a tick, a choice, a number or a day for half an hour
    for (const t of boxes) { if (!t.isConnected) boxes.delete(t); else if (t.getClientRects().length && (t.matches('select, [type=checkbox], [type=radio], [type=color], [type=range], [type=number], [type=date], [type=month], [type=time]') ? Date.now() - touched < 30 * M : String(t.value || t.textContent || '').trim())) return true; }
    return spoken && Array.from(doc.querySelectorAll('textarea, input[type=text]')).some((t) => t.getClientRects().length && t.value.trim());
  };
  function busy() {
    const now = Date.now(), a = doc.activeElement, q = (s) => !!doc.querySelector(s), lately = now - touched < 10 * M, said = ofApp((F) => F.ask.log[F.ask.log.length - 1]);
    return now < held ? 'saving' : picking && now - picking < 10 * M ? 'choosing a file' : printing || q('body[class*="-printing"]') ? 'printing' : down && now - touched < M ? 'a finger'
      : touched > back && now - touched < QUIET ? 'touched' : q('dialog[open]') ? 'panel' : q('.fmenu, body.menu') ? 'menu' : q('.toast button') ? 'undo' : q('body.tool #viewClaim:not([hidden]), body.tool #viewLeave:not([hidden])') || (now - touched < 30 * M && (form || q('#viewCards .cd-form, #viewCards .cd-spin, #cdAnyway'))) ? 'older tool'
      : typed() ? 'typed' : lately && a && a.matches && a.matches('input, textarea, select, [contenteditable="true"]') ? 'in a box' : talking.size ? 'listening' : lately && root.speechSynthesis && root.speechSynthesis.speaking ? 'reading aloud' : q('[data-unsaved]') ? 'not saved yet'
      : said && now - Date.parse(said.at) < 10 * M ? 'chat' : ofApp((F) => F.ui.working()) ? 'writing' : ofApp((F) => F.db.isFull()) ? 'full' : '';
  }
  const on = (names, f, opt) => names.split(' ').forEach((n) => root.addEventListener(n, f, opt || { capture: true, passive: true })), hand = () => { touched = Date.now(); };
  on('pointerdown touchmove keydown wheel mousemove', hand);
  on('touchstart touchend touchcancel', (e) => { hand(); down = e.touches.length; });
  on('input change', (e) => { const t = e.target; if (t && t.matches && !t.closest('.tsearch')) boxes.add(t); });      // the search box of a list comes back by itself
  on('drop', () => { held = Date.now() + 10 * S; });
  /* the camera or the list of files is open over the page: the picture has to land on the page that asked for it */
  on('click', (e) => { const t = e.target; if (t && t.matches && t.matches('input[type=file]')) picking = Date.now(); });
  on('change cancel', (e) => { if (picking && e.target && e.target.type === 'file') { picking = 0; held = Math.max(held, Date.now() + 5 * S); } });
  on('pointerdown', () => { if (Date.now() - picking > S) picking = 0; });
  on('beforeprint', () => { printing = true; }); on('afterprint', () => { printing = false; });
  const visit = () => { boxes.clear(); spoken = false; if (/^#\/hr\/(claimform|leaveform)/.test(loc.hash)) form = true; }; on('hashchange', visit); visit();      // photos in the older claim and leave forms are kept nowhere
  try {
    const R = (root.SpeechRecognition || root.webkitSpeechRecognition || {}).prototype, start = R && R.start;
    if (start) R.start = function () { const r = this; start.apply(r, arguments); spoken = true; talking.add(r); r.addEventListener('end', () => talking.delete(r), { once: true }); };
  } catch (e) { /* no voice here */ }

  /* ---------- fetch it ---------- */
  let online = 0, sums = null, awake = 0, tick = Date.now(), alive = 0, asking = false, getting = false, going = false, ready = null, next = 0, slow = 0, retry = 0, half = false, proved = false, age = 0;
  const due = () => newer(online, mine) || (half && online === mine);
  /* a request that was under way when the phone went to sleep may never end: after a while it is given up */
  const load = (u, cache, ms) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); return root.fetch(u, { cache, signal: c.signal }).then((r) => { age = Math.max(age, +r.headers.get('age') || 0); return r.ok ? r.arrayBuffer() : null; }).finally(() => clearTimeout(t)); };
  const words = (data) => (data ? new TextDecoder().decode(data) : '');
  async function ask() {
    if (asking || !mine || doc.hidden || root.navigator.onLine === false) return; asking = true; let d = null;
    try { d = JSON.parse(words(await load('corp/version.json?t=' + Date.now(), 'no-store', 15 * S)) || 'null'); } catch (e) { /* no signal: asked again later */ }
    asking = false;
    if (d) { alive = Date.now(); retry = 0; const v = +d.v || 0; if (v !== online) { ready = null; next = slow = awake = 0; } online = v; sums = d.files || null; } else if (retry > 0) { retry--; setTimeout(ask, 4 * S); }      // a phone that just woke up may need a moment to find its signal
    if (!safe) return; if (due()) get().then(() => go()); else if (d && online === mine) { if (doc.readyState === 'complete') prove(); else root.addEventListener('load', () => setTimeout(prove, S), { once: true }); }      // not while the page is still coming: a slow phone would fetch everything twice
  }
  /* one file: '' it is right, 'mended' the phone had an old one and has the right one now, 'other' it says something else, 'gone' the server has none, 'cut' no answer (no signal, or blocked) */
  async function whole(f) {
    const want = sums && root.crypto && root.crypto.subtle ? sums[f.split('?')[0]] : ''; let r = '';
    for (const c of ['default', 'reload']) try { const b = await load(f, c, M); if (b && (!want || await sum(b) === want)) return !r || r === 'cut' ? '' : 'mended'; r = b ? 'other' : 'gone'; } catch (e) { r = 'cut'; }
    return r;
  }
  const lanes = async (l, f) => { let on = true; const lane = async () => { while (l.length && on) on = await f(l.shift()) !== false && on; }; await Promise.all([1, 2, 3, 4].map(lane)); };
  /* is this page itself whole? Asked once for each version on this phone */
  async function prove() {
    if (proved || !sums || !root.crypto || !root.crypto.subtle) return; proved = true; try { if (+root.localStorage.getItem(KEY) === mine) return; } catch (e) { return; }
    const l = Array.from(doc.querySelectorAll('script[src], link[rel=stylesheet]'), (e) => e.getAttribute('src') || e.getAttribute('href')).filter((f) => sums[f.split('?')[0]]); let old = false, cut = false;
    await lanes(l, async (f) => { const r = await whole(f); if (r === 'cut') cut = true; else if (r) old = true; });
    if (old) { half = true; next = slow = awake = 0; get().then(() => go()); } else if (!cut) sure(); else proved = false;
  }
  const sure = () => { half = false; try { root.localStorage.setItem(KEY, String(mine)); } catch (e) { /* asked again next time */ } };
  /* everything of the new version, in the background. After that it opens from the phone itself, at once */
  async function get() {
    const now = Date.now(); if (getting || now < next || (ready && now < ready.until)) return; getting = true; ready = null; age = 0; const want = online; next = now + Math.min(15 * S * Math.pow(2, slow++), 5 * M);
    try {
      const a = fresh(online), html = words(await load(a, 'reload', 30 * S)), v = numberIn(html), late = awake > LATE;
      if (v === want || (late && newer(v, mine))) {
        /* after a quarter of an hour of being looked at (time in a pocket does not count) a file that says something else, or that this phone blocks, is no longer waited for; one the server does not have always is */
        const bad = new Set(), give = late && !half; await lanes(filesIn(html), async (f) => { const r = await whole(f); if (r && r !== 'mended') { bad.add(r); return give && r !== 'gone'; } });
        if (bad.size && late && half) sure();      // this page stays as it is: something on the way changes the files
        else if (!bad.size || (give && !bad.has('gone') && await load('corp/version.json?t=' + Date.now(), 'no-store', 15 * S))) {
          await load(plain(), 'reload', 30 * S); if (online === want) ready = { v, a, until: Date.now() + Math.max(M, Math.min(8 * M, (540 - age) * S)) }; slow = 0;      // the page kept for the next start is replaced too. The phone keeps all this ten minutes, less the time GitHub had it already
        }
      }
    } catch (e) { /* no signal */ }
    getting = false;
  }

  /* ---------- show it ---------- */
  function go(asked) {
    const now = Date.now(); if (going || !ready || !(newer(ready.v, mine) || (half && ready.v === mine)) || (!asked && (!safe || doc.hidden || now - alive > 90 * S || busy()))) return false;
    const last = read(); if (!asked && !mayTry(last, ready.v, now)) return false;
    ofApp((F) => (F.db.settle || F.db.flush)()); if (ofApp((F) => F.db.isFull())) return false;      // what was entered last is only on the screen: a new page would lose it, also when somebody asks for it
    try { root.sessionStorage.setItem('flowcorp-keep', JSON.stringify({ at: now, hash: loc.hash, y: root.scrollY, state: ofApp((F) => F.ui.pack()) || {} })); } catch (e) { if (!asked) return false; }      // words typed on another page have no other place
    going = true; keep({ v: ready.v, at: now, n: last && last.v === ready.v ? last.n + 1 : 1 });
    loc.replace(ready.a + loc.hash); setTimeout(() => { going = false; }, 20 * S); return true;
  }
  const woke = () => { if (doc.hidden) return; back = Date.now(); down = 0; retry = 3; ask(); };
  doc.addEventListener('visibilitychange', woke); root.addEventListener('pageshow', (e) => { if (e.persisted) woke(); }); ['focus', 'online'].forEach((n) => root.addEventListener(n, () => ask()));
  setInterval(ask, EVERY); setInterval(() => { const n = Date.now(); if (!doc.hidden) awake += Math.min(Math.max(n - tick, 0), 5 * S); tick = n; if (doc.hidden || !safe || !due() || (ready && busy())) return; get().then(() => go()); }, 1500); setTimeout(ask, 400);

  if (came && mine >= came) { const say = setInterval(() => { const F = root.FC; if (F && F.started && F.started() && F.ui) { clearInterval(say); F.ui.toast('Updated to the newest version'); } }, 300); setTimeout(() => clearInterval(say), 20 * S); }
  /* the account menu's last line (corp/core/shell.js): look now, and open it now. hold: something is being saved, not now */
  const check = async () => { const was = alive; for (let i = 0; i < 40 && asking; i++) await new Promise((r) => setTimeout(r, 250)); if (alive === was) await ask(); return alive === was ? (root.navigator.onLine === false ? 'offline' : 'fail') : due() ? 'new' : 'newest'; };
  const open = async () => { for (let i = 0; i < 160 && getting; i++) await new Promise((r) => setTimeout(r, 250)); next = 0; await get(); return go(true); };
  root.FlowUpdate = { version: mine, safe, online: () => online, ask, busy, check, open, hold: (ms) => { held = Math.max(held, Date.now() + ms); } };
})(typeof window !== 'undefined' ? window : globalThis);
