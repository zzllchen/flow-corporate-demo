/* Flow Corporate: the company's records. One set of data that every module reads and writes, so a quotation, its invoice, its project and its
   payment are the same record chain and never typed twice.
   In this demo edition the data sits in this browser (localStorage). FC.db is the only door to it: a real server replaces this file, not the modules. */
(function (root) {
  'use strict';
  const FC = root.FC, { ls, emit } = FC;
  const COLLECTIONS = ['employees', 'customers', 'leads', 'deals', 'activities', 'products', 'quotes', 'invoices', 'bills', 'expenses', 'payments', 'accounts', 'budgets',
    'projects', 'tasks', 'time', 'suppliers', 'requests', 'orders', 'compares', 'moves', 'counts', 'assets', 'leaves', 'attendance', 'claims', 'payruns', 'jobs', 'candidates', 'onboarding',
    'campaigns', 'posts', 'forms', 'broadcasts', 'announcements', 'documents', 'meetings', 'tickets', 'approvals', 'bookings', 'notes', 'bankLines', 'log'];
  const key = () => FC.edition.storage + '-db-v1', prefKey = () => FC.edition.storage + '-prefs';
  let D = null, timer = 0, full = false, text = '', ahead = false;      // text: the records as this page last read or wrote them. ahead: a newer Flow, in another tab, has already put them in a shape this page does not know

  const blank = () => { const o = { v: 1, seq: {}, settings: {} }; COLLECTIONS.forEach((c) => { o[c] = []; }); return o; };
  function fill(d) { const b = blank(); Object.keys(b).forEach((k) => { if (d[k] == null) d[k] = b[k]; }); return d; }

  function load() {
    const kept = ls.get(key(), null);
    D = kept && kept.v === 1 ? fill(kept) : null; ahead = !!kept && kept.v > 1; text = D ? JSON.stringify(D) : '';
    return !!D;
  }
  function flush() {
    clearTimeout(timer); timer = 0;
    if (!D || ahead) return;
    text = JSON.stringify(D); full = !ls.put(key(), text); if (full) text = '';
    if (full) emit('storage-full');
  }
  /* the page goes away: only what this page changed is written, so an old page in another tab can't put its old records over newer ones */
  function settle() { if (timer || (D && JSON.stringify(D) !== text)) flush(); }
  const save = () => { if (!timer) timer = setTimeout(flush, 250); };
  let quiet = 0, pending = false;
  function changed() { save(); if (quiet) { pending = true; return; } emit('change'); }
  /* several writes, one redraw */
  function batch(fn) { quiet++; try { return fn(); } finally { quiet--; if (!quiet && pending) { pending = false; emit('change'); } } }

  const all = (c) => D[c];
  const index = {};                                    // id -> record, rebuilt when a list's length changes
  function get(c, id) {
    if (!id) return null;
    let ix = index[c];
    if (!ix || ix.list !== D[c] || ix.n !== D[c].length) { ix = index[c] = { list: D[c], n: D[c].length, m: new Map(D[c].map((x) => [x.id, x])) }; }
    return ix.m.get(id) || null;
  }
  const where = (c, f) => D[c].filter(f);
  const find = (c, f) => D[c].find(f) || null;
  const PRE = { leads: 'led', projects: 'prj' };          // two lists that would otherwise share a prefix with leaves and products: a record's history is found by its id
  function newId(c) { let id; do { D.seq[c] = (D.seq[c] || 0) + 1; id = (PRE[c] || c.slice(0, 3)) + '-' + D.seq[c]; } while (D[c] && get(c, id)); return id; }        // never a number the sample company already uses
  function add(c, rec) {
    const r = Object.assign({}, rec); if (!r.id) r.id = newId(c);
    if (!r.createdAt) r.createdAt = FC.now().toISOString();
    D[c].push(r); changed(); return r;
  }
  function set(c, id, patch) {
    const r = get(c, id); if (!r) return null;
    Object.assign(r, typeof patch === 'function' ? patch(r) : patch); changed(); return r;
  }
  function del(c, id) { const i = D[c].findIndex((x) => x.id === id); if (i >= 0) { D[c].splice(i, 1); changed(); } }

  /* running numbers for documents: QT-2612-014 (year, month, number). The pattern is a company setting */
  const NUM = { quotes: 'QT', invoices: 'INV', orders: 'PO', requests: 'PR', claims: 'EC', tickets: 'HD', projects: 'PJ', bills: 'BL', receipts: 'OR', credits: 'CN', grn: 'GRN', counts: 'SC', compares: 'CQ' };
  function nextNo(kind) {
    const p = ((D.settings.numbering || {})[kind]) || NUM[kind] || 'NO';
    const ym = FC.today().slice(2, 4) + FC.today().slice(5, 7), k = `no-${kind}-${ym}`;
    D.seq[k] = (D.seq[k] || 0) + 1; save();
    return `${p}-${ym}-${String(D.seq[k]).padStart(3, '0')}`;
  }

  const settings = () => D.settings;
  function setSettings(patch) { Object.assign(D.settings, patch); changed(); }

  /* what happened, by whom: the activity log (Admin) and each record's history */
  function log(text, opt) {
    const o = opt || {}, me = FC.me && FC.me();
    D.log.push({ id: newId('log'), at: FC.now().toISOString(), by: o.by || (me ? me.id : ''), text, vars: o.vars || null, module: o.module || '', ref: o.ref || '', kind: o.kind || 'change', ai: !!o.ai });
    if (D.log.length > 1500) D.log.splice(0, D.log.length - 1500);
    changed();
  }
  const history = (ref) => D.log.filter((l) => l.ref === ref).reverse();

  function replace(d) { D = fill(d); Object.keys(index).forEach((k) => delete index[k]); flush(); emit('change'); }
  const snapshot = () => JSON.stringify(D);
  const restore = (text) => replace(JSON.parse(text));
  /* takes back one step and leaves what was saved since. before, after: the records around that step. false, and nothing moves: a record of that step was changed since, or something new leans on what it made */
  function undo(before, after) {
    const now = snapshot(); if (!after || now === after) { restore(before); return true; }
    const B = JSON.parse(before), A = JSON.parse(after), C = JSON.parse(now), s = JSON.stringify, by = (l) => new Map((l || []).map((x) => [x.id, x])), gone = [], since = []; let ok = true;
    COLLECTIONS.forEach((c) => {
      const a = by(A[c]), b = by(B[c]), x = by(C[c]), mine = new Set([...a.keys(), ...b.keys()].filter((id) => s(a.get(id)) !== s(b.get(id))));
      if (c !== 'log') x.forEach((r, id) => { if (s(r) !== s(a.get(id))) { if (mine.has(id)) ok = false; else since.push(s(r)); } });
      if (!mine.size) return;
      mine.forEach((id) => { if (c !== 'log') { if (a.has(id) && !x.has(id)) ok = false; if (!b.has(id)) gone.push(s(id)); } });
      C[c] = C[c].filter((r) => !mine.has(r.id) || b.has(r.id)).map((r) => (mine.has(r.id) ? b.get(r.id) : r)); B[c].forEach((r, i) => { if (mine.has(r.id) && !x.has(r.id)) C[c].splice(i, 0, r); });
    });
    [...new Set(Object.keys(A.settings).concat(Object.keys(B.settings)))].forEach((k) => { if (s(A.settings[k]) === s(B.settings[k])) return; if (s(C.settings[k]) !== s(A.settings[k])) ok = false; else if (k in B.settings) C.settings[k] = B.settings[k]; else delete C.settings[k]; });
    if (!ok || gone.some((id) => since.some((t) => t.includes(id)))) return false;
    replace(C); return true;
  }
  const size = () => snapshot().length;

  /* ---------- per person, per device: who is looking, language, menu ---------- */
  let P = {};
  const pref = (k, d) => (P[k] === undefined ? d : P[k]);
  const setPref = (k, v) => { P[k] = v; ls.set(prefKey(), P); };
  const loadPrefs = () => { P = ls.get(prefKey(), {}) || {}; };
  const wipe = () => { ls.del(key()); ls.del(prefKey()); D = null; P = {}; };

  if (root.addEventListener) {
    root.addEventListener('pagehide', settle);
    root.addEventListener('storage', (e) => { if (e.key === key() && e.newValue) { try { const d = JSON.parse(e.newValue); if (d.v > 1) { ahead = true; if (root.FlowUpdate) root.FlowUpdate.ask(); return; } D = fill(d); text = JSON.stringify(D); Object.keys(index).forEach((k) => delete index[k]); emit('change'); } catch (err) { /* half-written: the next one is read */ } } });      // the same company open in two tabs
  }

  FC.db = { COLLECTIONS, load, flush, settle, isAhead: () => ahead, all, get, where, find, add, set, del, newId, nextNo, settings, setSettings, log, history, replace, snapshot, restore, undo, size, batch, blank, changed, wipe, ready: () => !!D, isFull: () => full };
  FC.pref = pref; FC.setPref = setPref; FC.loadPrefs = loadPrefs;
  if (typeof module !== 'undefined' && module.exports) module.exports = FC.db;
})(typeof window !== 'undefined' ? window : globalThis);
