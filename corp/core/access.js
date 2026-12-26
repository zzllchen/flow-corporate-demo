/* Flow Corporate: who may see and do what, and the one approval engine every module uses.
   Levels per module: none < own (only their own records) < view < edit < full (edit, approve, settings). Admin > Roles changes them. */
(function (root) {
  'use strict';
  const FC = root.FC, { db } = FC;
  const LEVELS = ['none', 'own', 'view', 'edit', 'full'];
  const MODS = ['home', 'marketing', 'sales', 'operations', 'hr', 'finance', 'company', 'assistant', 'admin'];
  const row = (...l) => Object.fromEntries(MODS.map((m, i) => [m, l[i]]));
  const ROLES = {
    //                                       home    market  sales   ops     hr      fin     company assist  admin
    owner:      { name: 'Director',      can: row('full', 'full', 'full', 'full', 'full', 'full', 'full', 'full', 'full') },
    finance:    { name: 'Finance',       can: row('view', 'none', 'view', 'view', 'own', 'full', 'edit', 'view', 'none') },
    hr:         { name: 'HR',            can: row('view', 'none', 'none', 'view', 'full', 'none', 'full', 'view', 'none') },
    sales:      { name: 'Sales',         can: row('view', 'edit', 'edit', 'view', 'own', 'none', 'edit', 'view', 'none') },
    operations: { name: 'Operations',    can: row('view', 'none', 'view', 'full', 'own', 'none', 'edit', 'view', 'none') },
    staff:      { name: 'Staff',         can: row('view', 'none', 'none', 'own', 'own', 'none', 'own', 'view', 'none') },
  };
  const roles = () => (db.ready() && db.settings().roles) || ROLES;
  const me = () => (db.ready() ? db.get('employees', FC.pref('user')) || db.find('employees', (e) => e.role === 'owner') || db.all('employees')[0] || null : null);
  const level = (mod, who) => { const u = who || me(), r = u && roles()[u.role]; return (r && r.can[mod]) || 'none'; };
  const can = (mod, need, who) => LEVELS.indexOf(level(mod, who)) >= LEVELS.indexOf(need || 'own');
  const tabLocked = (key) => { const l = FC.edition.lockedTabs || []; return l.includes(key) || l.includes(key.split('/')[0]); }, tabOn = (key) => tabLocked(key) || ((db.ready() && db.settings().tabs) || {})[key] !== false;
  // switched on for this company: a module ('finance') or one of its tabs ('finance/bank', which also needs its module). Anything after the tab ('finance/invoices/late') does not matter
  const has = (key) => { const [mod, tab] = String(key).split('/'), m = (db.ready() && db.settings().modules) || {}; return FC.edition.modules.includes(mod) && (FC.edition.locked.includes(mod) || m[mod] !== false) && (!tab || tabOn(mod + '/' + tab)); };
  const sees = (key, need) => has(key) && can(String(key).split('/')[0], need);
  /* where each kind of record lives: with that tab off it is kept, but not shown, found or opened. Customers, people, suppliers, products and tasks are shared by many tabs, so they always open */
  const TAB = { leads: 'marketing/leads', campaigns: 'marketing/campaigns', posts: 'marketing/calendar', deals: 'sales/pipeline', quotes: 'sales/quotes', projects: 'operations/projects', orders: 'operations/orders', requests: 'operations/buy', assets: 'operations/assets', invoices: 'finance/invoices', bills: 'finance/bills', expenses: 'finance/expenses',
    leaves: 'hr/leave', claims: 'hr/claims', payruns: 'hr/payroll', candidates: 'hr/hiring', onboarding: 'hr/joining', announcements: 'company/news', documents: 'company/docs', meetings: 'company/meetings', tickets: 'company/support' };
  const seesCost = (who) => { const u = who || me(); return !!u && (u.role === 'owner' || can('finance', 'view', u) || can('operations', 'full', u)); };      // what things cost us and what a job earns: directors, finance, full operations

  /* ---------- approvals: one inbox for every kind ----------
     A rule: { kind, name, steps: [{ over, by }] }. Every step whose "over" the amount passes is needed, in order.
     by: 'manager' (the person's own manager) or a role. A person is never asked to approve their own request: it moves to the director, the director's own to another director or the
     finance lead. Only where nobody else could (a company of one) does the director say yes alone. No step needed (a rule that starts above the amount) = approved at once. */
  const RULES = [
    { kind: 'claim', name: 'Expense claims', steps: [{ over: 0, by: 'manager' }, { over: 1000, by: 'owner' }] },
    { kind: 'leave', name: 'Leave', steps: [{ over: 0, by: 'manager' }] },
    { kind: 'discount', name: 'Quotation discounts', steps: [{ over: 0, by: 'owner' }] },
    { kind: 'purchase', name: 'Purchase orders', steps: [{ over: 0, by: 'operations' }, { over: 5000, by: 'owner' }] },
    { kind: 'payment', name: 'Supplier payments', steps: [{ over: 0, by: 'finance' }, { over: 10000, by: 'owner' }] },
    { kind: 'expense', name: 'Large expenses', steps: [{ over: 10000, by: 'owner' }] },
    { kind: 'payroll', name: 'Payroll', steps: [{ over: 0, by: 'owner' }] },
    { kind: 'post', name: 'Marketing posts', steps: [{ over: 0, by: 'owner' }] },
  ];
  const rules = () => { const own = db.settings().approvalRules; return own ? own.concat(RULES.filter((r) => !own.some((x) => x.kind === r.kind))) : RULES; };      // a kind that came later than the company's own rules has its standard steps
  const handlers = {};
  const onDecision = (kind, fn) => { handlers[kind] = fn; };

  const onLeave = (id, day) => db.find('leaves', (l) => l.empId === id && l.status === 'Approved' && l.from <= day && l.to >= day);
  const staff = () => db.all('employees').filter((e) => e.status !== 'Left');
  const other = (id) => { const l = staff().filter((e) => e.id !== id), role = (r) => l.find((e) => e.role === r && e.lead) || l.find((e) => e.role === r); return role('owner') || role('finance') || null; };
  function approverFor(by, requesterId) {
    const list = staff(), who = db.get('employees', requesterId), fits = (e) => !!e && e.status !== 'Left' && e.id !== requesterId;
    // a head of department's own request is not decided by somebody who reports to them: it goes to the director
    const below = (e) => { if (!who || who.role !== by) return false; for (let m = e, n = 0; m && m.managerId && n < 20; n++) { if (m.managerId === requesterId) return true; m = db.get('employees', m.managerId); } return false; }, has = (e) => e.role === by && fits(e) && !below(e);
    const boss = by === 'manager' ? who && db.get('employees', who.managerId) : list.find((e) => has(e) && e.lead) || list.find(has);
    const a = fits(boss) ? boss : other(requesterId) || list.find((e) => e.role === 'owner');
    const away = a && onLeave(a.id, FC.today());
    const named = away && db.get('employees', (db.settings().standIns || {})[a.id]), b = !away ? null : fits(named) && !onLeave(named.id, FC.today()) ? named : named ? other(requesterId) : null;      // the person named to approve while they are away; if that is the one asking (or away too), the director
    return b && b.id !== a.id ? { id: b.id, forId: a.id } : { id: a ? a.id : '' };
  }
  // who is asked, in order, for this kind, amount and person (Admin > Approval rules shows the same steps)
  function route(kind, amount, by) {
    const rule = rules().find((r) => r.kind === kind) || { steps: [{ over: 0, by: 'owner' }] }, steps = rule.steps.filter((s) => s.over === 0 || (amount || 0) > s.over).map((s) => Object.assign({ by: s.by, status: 'waiting' }, approverFor(s.by, by)));
    return steps.filter((s, i) => steps.findIndex((x) => x.id === s.id) === i);        // the same person is asked once
  }
  function request(o) {                                 // { kind, refId, title, amount, by, detail, checks: [{ tone, text }] }
    const steps = route(o.kind, o.rule == null ? o.amount : o.rule, o.by);      // rule: the sum that counts for the steps, when this one belongs to others
    const a = db.add('approvals', Object.assign({ status: steps.length ? 'Waiting' : 'Approved', step: 0, at: FC.now().toISOString(), checks: [] }, o, { steps }));
    if (!steps.length && handlers[a.kind]) handlers[a.kind](a, true, '');
    return a;
  }
  // the title in the language of whoever reads it: the record keeps the English one
  /* the small grey text too, where Flow wrote it; what a person wrote stays as it is */
  const detail = (a) => { const t = String(a.detail || ''), T = FC.T; let m; if (FC.lang() === 'en') return t; if (a.kind === 'payroll' && (m = /^(\d+) people, (.+) to staff$/.exec(t))) return T('{n} people, {a} to staff', { n: m[1], a: m[2] }); if (a.kind === 'bank' && (m = /^On file: ([\s\S]*?)\nOn the bill: ([\s\S]*)\n(.*) phoned (.*) and spoke to (.*)\.$/.exec(t))) return `${T('On file: {a}', { a: m[1] })}\n${T('On the bill: {a}', { a: m[2] })}\n${T('{w} phoned {n} and spoke to {p}.', { w: m[3], n: m[4], p: m[5] })}`; return t; };
  const title = (a) => { const t = String(a.title || ''), T = FC.T; let m; if (FC.lang() === 'en') return t; if (a.kind === 'bank' && (m = /^New bank account for (.+)$/.exec(t))) return T('New bank account for {s}', { s: m[1] }); if (a.kind === 'discount' && (m = /^(\S+): (\S+%) discount for (.+)$/.exec(t))) return T('{q}: {p} discount for {c}', { q: m[1], p: m[2], c: m[3] }); if (a.kind === 'leave' && (m = /^(.+): ([^:]+)$/.exec(t))) { const k = Object.values(FC.x.LEAVE).find((v) => v.toLowerCase() === m[2]); return k ? `${m[1]}: ${T(k)}` : t; } if (a.kind === 'payment') { if ((m = /^Pay (\d+) supplier bills$/.exec(t))) return T('Pay {n} supplier bills', { n: m[1] }); return (m = /^Pay (.+)$/.exec(t)) ? T('Pay {s}', { s: m[1] }) : t; } if (a.kind === 'payroll') { const r = FC.db.get('payruns', a.refId); return r ? T('Payroll for {m}', { m: FC.fMonth(r.month + '-01') }) : t; } return t; };
  const current = (a) => a.steps[a.step];
  // the turn of this person: named in the step, or standing in for somebody on leave today. Never their own request while somebody else could decide it
  const mine = (a, who) => { const u = who || me(), c = current(a); if (a.status !== 'Waiting' || !u || !c || (a.by === u.id && other(u.id))) return false; return c.id === u.id || (a.by !== u.id && (db.settings().standIns || {})[c.id] === u.id && !!onLeave(c.id, FC.today())); };
  const FROM = { claim: TAB.claims, leave: TAB.leaves, payroll: TAB.payruns, discount: TAB.quotes, purchase: TAB.orders, payment: TAB.bills, expense: TAB.expenses, bank: TAB.bills, post: TAB.posts };      // a request of a module or tab that is switched off rests until it is on again
  const waiting = (who) => db.where('approvals', (a) => mine(a, who) && (!FROM[a.kind] || has(FROM[a.kind])));
  const visible = (a, who) => { const u = who || me(); return u && (u.role === 'owner' || a.by === u.id || a.steps.some((s) => s.id === u.id) || mine(a, u)); };
  function decide(id, ok, note) {
    const a = db.get('approvals', id), u = me();
    if (!a || a.status !== 'Waiting' || !mine(a)) return null;
    return db.batch(() => {
      const s = current(a); if (s.id !== u.id) { s.forId = s.id; s.id = u.id; } s.status = ok ? 'approved' : 'rejected'; s.at = FC.now().toISOString(); s.note = note || ''; s.doneBy = u.id;
      if (!ok) a.status = 'Rejected'; else if (a.step < a.steps.length - 1) a.step += 1; else a.status = 'Approved';
      db.log(ok ? (a.status === 'Approved' ? 'Approved {t}' : 'Approved {t} (first step)') : 'Rejected {t}', { vars: { t: a.title }, module: 'home', ref: a.refId, kind: 'approval' });
      if (a.status !== 'Waiting' && handlers[a.kind]) handlers[a.kind](a, ok, note);
      db.changed();
      return a;
    });
  }
  const cancel = (kind, refId) => db.where('approvals', (a) => a.kind === kind && a.refId === refId && a.status === 'Waiting').forEach((a) => { a.status = 'Cancelled'; });
  const forRef = (refId) => db.where('approvals', (a) => a.refId === refId).slice(-1)[0] || null;

  const name = (id) => { const e = db.get('employees', id); return e ? e.name : ''; };
  const first = (id) => { const e = db.get('employees', id); return e ? e.short || e.name.split(' ')[0] : ''; };

  Object.assign(FC, { LEVELS, ROLES, roles, me, level, can, has, tabOn, tabLocked, TAB, sees, seesCost, emp: name, empFirst: first, onLeave });
  FC.approvals = { title, detail, RULES, rules, route, request, decide, cancel, waiting, mine, visible, current, forRef, onDecision, approverFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = FC.approvals;
})(typeof window !== 'undefined' ? window : globalThis);
