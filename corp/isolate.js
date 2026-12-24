/* Flow Corporate keeps its own browser storage, apart from the WFC Claim Builder that may run on the same web address (zzllchen.github.io):
   every storage name the original claim, leave and name card tools use gets "fc:" in front, so the demo never shows or changes anybody's real
   receipts, name cards, Claude key or sign-in, and the real tool never sees the demo's. Names that already start with "flowcorp" are the
   edition's own. Loaded first, before any other script.
   Online (not on this PC) the demo also starts no offline copy: the claim tool's offline store would share its names with the real tool's. */
(function (root) {
  'use strict';
  const own = (k) => /^flowcorp|^fc:/.test(String(k)), name = (k) => (own(k) ? String(k) : 'fc:' + k);
  /* a browser that keeps nothing (all cookies blocked, storage switched off in an app's own browser): kept in memory until the page closes, so the demo runs
     and does not report a full disk at every step */
  ['localStorage', 'sessionStorage'].forEach((n) => {
    try { root[n].getItem('flowcorp-probe'); } catch (e) {
      const m = new Map(), mem = { getItem: (k) => (m.has(String(k)) ? m.get(String(k)) : null), setItem: (k, v) => { m.set(String(k), String(v)); }, removeItem: (k) => { m.delete(String(k)); }, clear: () => m.clear(), key: (i) => Array.from(m.keys())[i] || null, get length() { return m.size; } };
      try { Object.defineProperty(root, n, { configurable: true, value: mem }); } catch (e2) { /* left as it is */ }
    }
  });
  try {
    const S = root.Storage && root.Storage.prototype;
    if (S && !S.__fc) {
      const get = S.getItem, set = S.setItem, del = S.removeItem;
      S.getItem = function (k) { return get.call(this, name(k)); };
      S.setItem = function (k, v) { return set.call(this, name(k), v); };
      S.removeItem = function (k) { return del.call(this, name(k)); };
      S.__fc = true;
    }
    const I = root.IDBFactory && root.IDBFactory.prototype;
    if (I && !I.__fc) { const open = I.open, drop = I.deleteDatabase; I.open = function (n, ...a) { return open.call(this, name(n), ...a); }; I.deleteDatabase = function (n) { return drop.call(this, name(n)); }; I.__fc = true; }
    const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(root.location.hostname);
    if (!local && root.navigator && root.navigator.serviceWorker) root.navigator.serviceWorker.register = () => new Promise(() => {});      // never starts, never complains
  } catch (e) { /* a browser that refuses: the demo still runs */ }
})(window);
