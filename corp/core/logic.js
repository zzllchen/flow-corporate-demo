/* Flow Corporate: every calculation, in one place, with no drawing in it (so it can be tested: corp/tests/logic.test.js).
   Home, the modules, the early warnings and Ask Flow all call these same functions, so two screens can never show two different answers. */
(function (root) {
  'use strict';
  const FC = root.FC, { db } = FC;
  const { sum, r2, diff, addDays, addMonths, monthOf, monthStart, monthEnd, today, T } = FC;
  const X = {};

  /* ---------- documents with lines (quotation, invoice, order, bill) ---------- */
  // line: { pid, desc, qty, unit, price, cost, disc (%), tax (%) }
  X.lineNet = (l) => r2((+l.qty || 0) * (+l.price || 0) * (1 - (+l.disc || 0) / 100));
  X.totals = (d) => {
    const items = d.items || [], sub = r2(sum(items, (l) => (+l.qty || 0) * (+l.price || 0))), net0 = r2(sum(items, X.lineNet)), off = r2(net0 * (+d.disc || 0) / 100), k = net0 ? (net0 - off) / net0 : 1;
    const net = r2(net0 - off), tax0 = r2(sum(items, (l) => X.lineNet(l) * k * (+l.tax || 0) / 100)), cost = r2(sum(items, (l) => (+l.qty || 0) * (+l.cost || 0)));
    const sen = d.credit && tax0 && d.total != null ? r2(d.total - net - tax0) : 0, tax = Math.abs(sen) <= 0.05 ? r2(tax0 + sen) : tax0;      // a credit note is made for an amount with its tax: the tax is what is left of it
    return { sub, off: r2(sub - net), net, tax, total: r2(net + tax), cost, profit: r2(net - cost), margin: net ? (net - cost) / net : 0, discPct: sub ? (sub - net) / sub : 0 };
  };

  /* how much is really given away on a quotation: a price typed below the product's own price is a discount too, not only the "Disc. %" box. A quotation that has gone out keeps what is
     written on it (the price list may have moved since), and optional lines are not in it, as they are not in the total */
  X.quoteDisc = (q) => { const t = X.totals(q); if (!['Draft', 'Ready', 'Waiting approval'].includes(q.status || 'Draft')) return t.discPct; const list = r2(sum(q.items || [], (l) => { const p = l.pid && db.get('products', l.pid); return (+l.qty || 0) * Math.max(+l.price || 0, (p && +p.price) || 0); })); return list > 0 ? (list - t.net) / list : 0; };

  /* Months from before the company used Flow, one total each, typed in once: settings.past = [{ m: '2026-07', sales, direct, spend: { Rent: ... }, in, out, cash }].
     They stand beside the records, so charts and comparisons have a past from the first day. A month asked for only in part counts by its days (salaries: whole, like a payroll) */
  X.past = (from, to) => (db.settings().past || []).map((p) => { const a = p.m + '-01', z = monthEnd(a), x = from > a ? from : a, y = to < z ? to : z, k = y < x ? 0 : (diff(x, y) + 1) / (diff(a, z) + 1), pay = a >= monthStart(from) && a <= to, spend = {}; Object.keys(p.spend || {}).forEach((c) => { const v = r2(p.spend[c] * (c === 'Salaries' ? +pay : k)); if (v) spend[c] = v; }); return k || pay ? { m: p.m, a, z, k, sales: r2((p.sales || 0) * k), direct: r2((p.direct || 0) * k), in: r2((p.in || 0) * k), out: r2((p.out || 0) * k), spend } : null; }).filter(Boolean);

  /* ---------- money owed to the company ---------- */
  X.paid = (inv) => r2(sum(inv.paid || [], (p) => p.amount));
  X.got = (inv) => r2(sum(X.real(inv), (p) => p.amount));
  /* a credit of this amount shared over the tax rates of its invoice: [{ tax, net }]. An average rate belongs to no tax code, and its net is not the invoice's net */
  X.creditParts = (inv, amt) => {
    const g = {}, k = 1 - (+inv.disc || 0) / 100; (inv.items || []).forEach((l) => { const t = +l.tax || 0; g[t] = (g[t] || 0) + X.lineNet(l) * k; }); const l = Object.keys(g).map(Number).filter((t) => Math.abs(g[t]) > 0.004).sort((a, b) => a - b), all = sum(l, (t) => g[t] * (1 + t / 100)); if (!l.length || !(all > 0)) return [{ tax: 0, net: amt }];
    let left = amt; return l.map((t, n) => { const x = n === l.length - 1 ? left : r2((amt * g[t] * (1 + t / 100)) / all); left = r2(left - x); return { tax: t, net: r2(x / (1 + t / 100)) }; }).filter((p) => p.net);
  };
  X.real = (inv) => (inv.paid || []).filter((p) => !p.credit && !p.off);      // money that really came in: a credit note or a write-off also closes an invoice, but nobody paid
  X.invTotal = (inv) => (inv.total != null ? inv.total : X.totals(inv).total);
  X.balance = (inv) => (inv.status === 'Draft' || inv.status === 'Cancelled' ? 0 : r2(X.invTotal(inv) - X.paid(inv)));
  X.dueAt = (i) => (i.status !== 'Draft' || i.dueSet ? i.due : addDays(today(), Math.max(0, diff(i.date, i.due))));      // a draft: the due date it gets when it is sent today
  X.terms = (r, d) => (r && r.terms != null && r.terms !== '' ? +r.terms : d);      // days to pay; 0 is an answer: at once
  /* money of a customer that is kept in advance: received, on no invoice yet. A payment from before 25 December 2026 has only the name */
  X.advances = (cid) => { const c = db.get('customers', cid) || {}; return !c.name || c.type === 'Counter' ? [] : db.where('payments', (p) => p.kind === 'receipt' && p.dir === 'in' && !p.ref && (p.cusId ? p.cusId === cid : p.party === c.name)).sort(FC.by((p) => p.date)); };
  X.advance = (cid) => r2(sum(X.advances(cid), (p) => p.amount));
  X.toPay = (i) => (i.status === 'Draft' ? X.invTotal(i) : X.balance(i));
  X.fromAdvance = (i) => r2(Math.min(X.advance(i.cusId), X.toPay(i)));      // what of it will pay this invoice when it is sent
  X.payAsked = (id) => db.find('approvals', (a) => a.kind === 'payment' && a.status === 'Waiting' && (a.ids || [a.refId]).includes(id));      // the request this bill waits in
  X.daysLate = (inv) => (inv.due && X.balance(inv) > 0.005 ? Math.max(0, diff(inv.due, today())) : 0);
  X.invState = (inv) => {
    if (inv.status === 'Draft' || inv.status === 'Cancelled') return inv.status;
    if (inv.credit) return 'Credit note';
    const b = X.balance(inv); if (b <= 0.005) return inv.off ? 'Written off' : (inv.paid || []).length && inv.paid.every((p) => p.credit) ? 'Credited' : 'Paid';
    if (X.daysLate(inv) > 0) return 'Overdue';
    return X.paid(inv) > 0 ? 'Partly paid' : 'Sent';
  };
  X.openInvoices = () => db.where('invoices', (i) => X.balance(i) > 0.005);
  X.BUCKETS = [{ id: 'due', name: 'Not due yet', test: (d) => d <= 0 }, { id: 'b30', name: '1–30 days late', test: (d) => d >= 1 && d <= 30 }, { id: 'b60', name: '31–60 days', test: (d) => d >= 31 && d <= 60 }, { id: 'b90', name: '61–90 days', test: (d) => d >= 61 && d <= 90 }, { id: 'b99', name: 'Over 90 days', test: (d) => d > 90 }];
  X.aging = (list) => { const l = list || X.openInvoices(); return X.BUCKETS.map((b) => { const m = l.filter((i) => b.test(diff(i.due, today()))); return { id: b.id, name: b.name, n: m.length, value: r2(sum(m, X.balance)), list: m }; }); };
  X.owed = () => r2(sum(X.openInvoices(), X.balance));
  X.overdue = () => X.openInvoices().filter((i) => X.daysLate(i) > 0);

  /* How a customer really pays, from their own history. habit = the usual number of days after the due date (middle value of the last 6 paid invoices). */
  X.lastPaid = (i) => X.real(i).map((p) => p.date).sort().pop() || '';      // the latest day, not the last one typed in
  X.habit = (cid) => {
    const inv = db.where('invoices', (i) => i.cusId === cid && i.status !== 'Draft' && i.status !== 'Cancelled' && !i.credit && !(i.off && X.balance(i) <= 0.005));      // credit notes and written-off invoices say nothing about how they pay
    const done = inv.filter((i) => X.balance(i) <= 0.005 && X.real(i).length).map((i) => { const date = X.lastPaid(i); return { late: diff(i.due, date), date }; }).sort((a, b) => (a.date < b.date ? 1 : -1));
    (db.get('customers', cid) || { lates: [] }).lates?.forEach((late) => done.push({ late, date: '' }));      // how they paid before the company used Flow: days late, newest first, typed in once
    const last6 = done.slice(0, 6).map((x) => x.late).sort((a, b) => a - b), usual = last6.length ? Math.round((last6[Math.floor((last6.length - 1) / 2)] + last6[Math.ceil((last6.length - 1) / 2)]) / 2) : 0;
    const open = inv.filter((i) => X.balance(i) > 0.005), worst = Math.max(0, ...open.map(X.daysLate)), lastPaid = done.length ? done[0].date || null : null;
    const anyPay = inv.flatMap((i) => X.real(i).map((p) => p.date)).sort().pop() || null;
    const since = anyPay ? diff(anyPay, today()) : inv.length ? diff(inv.map((i) => i.date).sort()[0], today()) : 0;
    const overdueOpen = open.filter((i) => X.daysLate(i) > 30);
    const stopped = overdueOpen.length >= 2 && since > 90;
    const slower = !stopped && worst > Math.max(7, usual + 7) && done.length >= 2;
    const lates = done.slice(0, 12).map((x) => x.late), sorted = lates.slice().sort((a, b) => a - b), q = (p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : 0), last3 = lates.length >= 3 ? FC.sum(lates.slice(0, 3)) / 3 : usual, spread = q(0.75) - q(0.25);
    // plain rules, first match wins; no score out of 100
    const label = stopped || worst > 90 ? 'At risk' : done.length < 3 ? 'New customer' : slower || last3 >= usual + 10 ? 'Getting slower' : spread > 20 ? 'Hard to predict' : usual > 5 ? 'Late but steady' : 'Reliable';
    const tone = { 'At risk': 'bad', 'New customer': 'idle', 'Getting slower': 'wait', 'Hard to predict': 'wait', 'Late but steady': 'go', Reliable: 'ok' }[label];
    return { usual, count: done.length, worst, lastPaid, anyPay, since, stopped, slower, label, tone, lates, last5: lates.slice(0, 5).reverse(), open, owed: r2(sum(open, X.balance)) };
  };
  X.habitText = (h) => {
    if (h.stopped) return T('No payment for {n} days, with {k} invoices waiting', { n: h.since, k: h.open.length });
    if (!h.count) return T('No paid invoice yet');
    const when = h.usual > 0 ? T('Usually pays {n} days after the due date', { n: h.usual }) : T('Usually pays on time');
    return when + (h.slower ? '. ' + T('Now {n} days late: slower than usual', { n: h.worst }) : '');
  };
  /* reminders: what to do next, by days from the due date. The research behind the steps is in the Flow Corporate research file (Finance). */
  X.LADDER = [{ from: -5, id: 'soon', name: 'Friendly heads-up', how: 'WhatsApp' }, { from: 1, id: 'forgot', name: 'They may have forgotten', how: 'WhatsApp' }, { from: 7, id: 'ask', name: 'Ask for a date', how: 'WhatsApp' }, { from: 14, id: 'call', name: 'Phone them', how: 'Call' }, { from: 30, id: 'formal', name: 'Formal email with statement', how: 'Email' }, { from: 45, id: 'owner', name: 'Call from the director', how: 'Call' }, { from: 60, id: 'final', name: 'Final notice', how: 'Email' }, { from: 75, id: 'decide', name: 'Decide: plan, lawyer or write off', how: 'Decide' }];
  X.step = (inv) => { const d = diff(inv.due, today()); let k = null; X.LADDER.forEach((s) => { if (d >= s.from) k = s; }); return k; };
  X.lastReminder = (inv) => (inv.reminders || []).slice().reverse().sort(FC.by((r) => r.date, -1))[0] || null;      // two on one day: the later one
  // days sales outstanding: owed ÷ invoiced in the last 90 days × 90
  X.dso = () => { const from = addDays(today(), -90), s = sum(db.where('invoices', (i) => i.date > from && i.status !== 'Draft' && i.status !== 'Cancelled'), X.invTotal) + sum(X.past(addDays(from, 1), today()), (p) => p.sales); return s ? Math.round((X.owed() / s) * 90) : 0; };

  /* ---------- sales ---------- */
  X.billed = (from, to, f) => r2(sum(db.where('invoices', (i) => i.date >= from && i.date <= to && i.status !== 'Draft' && i.status !== 'Cancelled' && (!f || f(i))), (i) => X.totals(i).net) + (f ? 0 : sum(X.past(from, to), (p) => p.sales)));
  X.STAGES = [
    { id: 'Enquiry', chance: 0.1, limit: 2, tip: 'Reply and ask what they need' }, { id: 'Site visit', chance: 0.3, limit: 7, tip: 'Visit, measure, agree the scope' }, { id: 'Quoted', chance: 0.5, limit: 7, tip: 'Ask if the quotation is clear' },
    { id: 'Negotiating', chance: 0.7, limit: 5, tip: 'Settle price, date and terms' }, { id: 'Won', chance: 1, limit: 0 }, { id: 'Lost', chance: 0, limit: 0 }];
  X.stage = (id) => X.STAGES.find((s) => s.id === id) || X.STAGES[0];
  X.openDeals = () => db.where('deals', (d) => d.stage !== 'Won' && d.stage !== 'Lost');
  X.lastTouch = (d) => db.where('activities', (a) => a.dealId === d.id && a.type !== 'note').map((a) => a.date).concat(d.date).sort().pop();      // a note (moved, handed over, reminder to self) is not contact with the customer
  // a deal is cold when nobody has been in touch for longer than its stage allows
  X.cold = (d) => { const s = X.stage(d.stage), n = diff(X.lastTouch(d), today()); return { days: n, limit: s.limit, cold: s.limit > 0 && n > s.limit, very: s.limit > 0 && n > s.limit * 2 }; };
  X.weighted = () => r2(sum(X.openDeals(), (d) => d.value * X.stage(d.stage).chance));
  X.winRate = (days) => { const from = addDays(today(), -(days || 180)), l = db.where('deals', (d) => (d.stage === 'Won' || d.stage === 'Lost') && (d.closed || d.date) >= from); return l.length ? l.filter((d) => d.stage === 'Won').length / l.length : 0; };
  /* how warm a lead is, with the reasons written out */
  X.leadScore = (l) => {
    const why = [], add = (n, t) => { why.push({ n, t }); };
    if (l.budget >= 50000) add(25, 'Budget above RM 50,000'); else if (l.budget >= 10000) add(15, 'Budget above RM 10,000');
    if (l.when === 'This month') add(25, 'Wants it this month'); else if (l.when === 'Next 3 months') add(12, 'Wants it within 3 months');
    if (l.company) add(10, 'Business customer');
    if (l.phone) add(10, 'Left a phone number');
    if (['Referral', 'Walk-in'].includes(l.source)) add(20, 'Came by referral or walk-in'); else if (l.source === 'Website' || l.source === 'WhatsApp') add(12, 'Asked us directly');
    const age = diff(l.date, today()); if (age <= 2) add(15, 'New in the last 2 days'); else if (age > 14) add(-15, 'No progress for 2 weeks');
    const n = FC.clamp(sum(why, (x) => x.n), 0, 100);
    return { n, why, word: n >= 65 ? 'Hot' : n >= 40 ? 'Warm' : 'Cool' };
  };
  /* what a campaign really brought: money spent (the typed figure plus bills, expenses and claims tagged with it), leads, and the deals those leads became */
  X.campaign = (c) => { const tagged = r2(sum(db.where('expenses', (e) => e.campId === c.id), (e) => e.amount) + sum(db.where('bills', (b) => b.campId === c.id && b.status !== 'Cancelled'), (b) => X.totals(b).net) + sum(db.all('claims').filter((k) => ['Approved', 'Paid'].includes(k.status)), (k) => sum(k.lines.filter((l) => l.campId === c.id), (l) => l.amount))), spent = r2((c.spent || 0) + tagged), leads = db.where('leads', (l) => l.campId === c.id), deals = db.where('deals', (d) => d.campId === c.id), won = deals.filter((d) => d.stage === 'Won'), open = deals.filter((d) => !['Won', 'Lost'].includes(d.stage)), wv = r2(sum(won, (d) => d.value)); return { spent, tagged, leads: leads.length, good: leads.filter((l) => ['Qualified', 'Converted'].includes(l.status)).length, deals: deals.length, wonN: won.length, won: wv, open: r2(sum(open, (d) => d.value)), perLead: leads.length ? r2(spent / leads.length) : null, back: spent ? wv / spent : 0 }; };

  /* ---------- marketing: what a campaign cost, what came back, and what to do about it ---------- */
  X.MARKET = { back: 5, days: 30, leads: 10, waRate: 0.3467 };     // a campaign is worth more money from RM 5 won per RM 1; judged after 30 days; WhatsApp marketing message in Malaysia from 1 Oct 2026 (Meta changes it)
  X.marketRule = () => Object.assign({}, X.MARKET, db.settings().marketing);
  X.campState = (c) => (['Idea', 'Paused', 'Closed'].includes(c.status) ? c.status : c.start > today() ? 'Planned' : c.end && c.end < today() ? 'Ended' : 'Running');
  // every record of money that carries the campaign's name
  X.campItems = (id) => db.where('expenses', (e) => e.campId === id).map((e) => ({ list: 'expenses', id: e.id, kind: 'Expense', date: e.date, name: e.name, amount: e.amount })).concat(db.where('bills', (b) => b.campId === id && b.status !== 'Cancelled').map((b) => ({ list: 'bills', id: b.id, kind: 'Supplier bill', date: b.date, name: `${(db.get('suppliers', b.supId) || {}).name || ''} ${b.ref || ''}`.trim(), amount: X.totals(b).net })), db.where('claims', (k) => ['Approved', 'Paid'].includes(k.status)).flatMap((k) => k.lines.filter((l) => l.campId === id).map((l) => ({ list: 'claims', id: k.id, line: l.id, kind: 'Staff claim', date: l.date, name: l.shop, amount: l.amount })))).sort(FC.by((x) => x.date, -1));
  // money that looks like marketing but belongs to no campaign yet (last 45 days), and the campaign it probably belongs to, with the reasons
  const ADS = /\b(ads?|advert\w*|marketing|facebook|instagram|tiktok|google|boost\w*|booth|banners?|buntings?|flyers?|brochures?|posters?|expo|exhibition|printing|iklan|cetak\w*)\b/i;
  X.untagged = () => { const from = addDays(today(), -45); return db.where('expenses', (e) => !e.campId && !e.campNo && e.date >= from && (e.cat === 'Marketing' || ADS.test(e.name))).map((e) => ({ list: 'expenses', id: e.id, kind: 'Expense', date: e.date, name: e.name, amount: e.amount })).concat(db.where('bills', (b) => !b.campId && !b.campNo && !b.projId && b.status !== 'Cancelled' && b.date >= from && (b.items || []).some((l) => ADS.test(l.desc))).map((b) => ({ list: 'bills', id: b.id, kind: 'Supplier bill', date: b.date, name: b.items[0].desc, amount: X.totals(b).net })), db.where('claims', (k) => ['Approved', 'Paid'].includes(k.status)).flatMap((k) => k.lines.filter((l) => !l.campId && !l.campNo && l.date >= from && (l.cat === 'Marketing' || ADS.test(`${l.shop} ${l.note || ''}`))).map((l) => ({ list: 'claims', id: k.id, line: l.id, kind: 'Staff claim', date: l.date, name: l.shop, amount: l.amount })))).sort(FC.by((x) => x.date, -1)); };
  X.campGuess = (it) => db.all('campaigns').map((c) => { const t = FC.norm(it.name), w = (s) => FC.norm(s || '').split(/[^\p{L}\d]+/u).filter((x) => x.length > 3 && !['campaign', 'with', 'from', 'package', 'marketing'].includes(x)), why = []; let n = 0; const ch = w(c.channel).find((x) => t.includes(x)), nm = w(c.name).filter((x) => t.includes(x)); if (ch) { n += 3; why.push(T('it names {c}', { c: ch[0].toUpperCase() + ch.slice(1) })); } if (nm.length) { n += 2 + nm.length; why.push(T('it mentions "{w}"', { w: nm.join(' ') })); } if (n && it.date >= addDays(c.start, -21) && it.date <= addDays(c.end || today(), 21)) { n += 2; why.push(T('the campaign was running')); } return { c, n, why: why.join(', ') }; }).filter((x) => x.n >= 4).sort(FC.by((x) => x.n, -1))[0] || null;
  // the job and the invoices behind a won deal: won is a promise, paid is money
  X.dealJob = (d) => db.get('projects', d.projId) || db.find('projects', (j) => j.dealId === d.id || (d.quoteId && j.quoteId === d.quoteId)) || null;
  X.dealMoney = (d) => { const j = X.dealJob(d), l = db.where('invoices', (i) => ((j && i.projId === j.id) || (d.quoteId && i.quoteId === d.quoteId)) && i.status !== 'Draft' && i.status !== 'Cancelled'); return { job: j, list: l, billed: r2(sum(l, (i) => X.totals(i).net)), paid: r2(sum(l, (i) => { const t = X.totals(i); return t.total ? (sum((i.paid || []).filter((y) => !y.off), (y) => y.amount) * t.net) / t.total : 0; })) }; };
  X.campMoney = (id) => { const l = db.where('deals', (d) => d.campId === id && d.stage === 'Won').map(X.dealMoney); return { billed: r2(sum(l, (x) => x.billed)), paid: r2(sum(l, (x) => x.paid)) }; };
  /* what to do: fixed rules, first match wins. Less than RM 1 back per RM 1 after the waiting time, with no deal still open, means stop */
  X.campVerdict = (c) => {
    const r = X.campaign(c), k = X.marketRule(), st = X.campState(c), age = Math.max(0, diff(c.start, today())), over = st === 'Ended' || st === 'Closed', v = (id, word, tone, say) => ({ id, word, tone, say, r, state: st });
    if (st === 'Planned' || st === 'Idea') return v('plan', 'Not started', 'idle', T('Starts on {d}.', { d: FC.fShort(c.start) }));
    if (!r.spent) return v('none', 'No spend yet', 'idle', T('No spend recorded yet. Add a bill or an expense to see what it really cost.'));
    if (r.won && r.back >= k.back) return over ? v('again', 'Do it again', 'ok', T('{a} won for {b} spent. Plan the next one.', { a: FC.rm0(r.won), b: FC.rm0(r.spent) })) : v('more', 'Spend more', 'ok', T('{a} won for {b} spent.', { a: FC.rm0(r.won), b: FC.rm0(r.spent) }));
    if (r.won && r.back >= 1) return v('keep', 'Keep and watch', 'go', T('RM {x} won for each RM 1 spent, below your line of RM {k}.', { x: r.back.toFixed(1), k: k.back }));
    if (r.open > 0) return v('open', 'Chase the deals', 'go', T('{a} in open deals. Close those before spending more.', { a: FC.rm0(r.open) }));
    if (age < k.days && !over) return v('early', 'Too early to say', 'idle', T('Day {n}. Flow waits {d} days before judging.', { n: age, d: k.days }));
    return v('stop', over ? 'Don\'t repeat' : 'Stop or change it', 'bad', T('{a} spent, {n} leads, nothing won and no deal open after {d} days.', { a: FC.rm0(r.spent), n: r.leads, d: age }));
  };
  /* the same, for the Campaigns page: "spend more", "do it again" and "stop" are said only when there is enough to go on: 10 leads, the waiting days, and for "stop" no lead still being worked */
  X.campJudge = (c) => {
    const v = X.campVerdict(c), r = v.r, d = X.marketRule().days, n = Math.max(0, diff(c.start, today())), over = ['Ended', 'Closed'].includes(v.state), busy = v.id === 'stop' ? db.where('leads', (l) => l.campId === c.id && ['New', 'Contacted', 'Qualified'].includes(l.status)).length : 0; if (v.id === 'early') return Object.assign(v, { why: T('Day {n} of {d}', { n, d }) });
    const why = !['more', 'again', 'stop'].includes(v.id) ? '' : r.leads < X.MARKET.leads ? T('{n} of {d} leads', { n: r.leads, d: X.MARKET.leads }) : !over && n < d ? T('Day {n} of {d}', { n, d }) : busy ? T('Leads still open: {n}', { n: busy }) : '';
    return why ? Object.assign(v, { id: 'early', word: over && r.leads < X.MARKET.leads ? 'Too few leads to tell' : 'Too early to say', tone: 'idle', why }) : v;
  };
  // a typed total has no dates, so for one month it is shared evenly over the days the campaign ran; tagged records use their own date
  X.campSpendIn = (c, from, to) => { const b = [c.end, c.status === 'Paused' ? c.pausedOn : '', today()].filter(Boolean).sort()[0], days = Math.max(1, diff(c.start, b) + 1), x0 = c.start > from ? c.start : from, x1 = b < to ? b : to, n = x1 < x0 ? 0 : diff(x0, x1) + 1; return r2(((c.spent || 0) * n) / days + sum(X.campItems(c.id).filter((i) => i.date >= from && i.date <= to), (i) => i.amount)); };
  X.market = (from, to) => {
    const inn = (d) => d >= from && d <= to, leads = db.where('leads', (l) => inn(l.date)), won = db.where('deals', (d) => d.stage === 'Won' && d.campId && inn(d.closed || d.date)), camps = db.all('campaigns').map((c) => ({ c, spent: X.campSpendIn(c, from, to), leads: leads.filter((l) => l.campId === c.id).length, won: r2(sum(won.filter((d) => d.campId === c.id), (d) => d.value)) })).filter((x) => x.spent || x.leads || x.won).sort(FC.by((x) => x.won - x.spent / 1e6, -1)), spent = r2(sum(camps, (x) => x.spent)), paidLeads = leads.filter((l) => l.campId).length;
    return { leads: leads.length, spent, camps, wonN: won.length, won: r2(sum(won, (d) => d.value)), perLead: paidLeads ? r2(spent / paidLeads) : null, sources: X.leadSources(leads), reply: X.replyTime(leads) };
  };
  X.leadSources = (list) => { const g = FC.group(list, (l) => l.source || 'Unknown'); return Object.keys(g).map((k) => ({ name: k, n: g[k].length, good: g[k].filter((l) => ['Qualified', 'Converted'].includes(l.status)).length, deals: g[k].filter((l) => l.status === 'Converted').length })).sort(FC.by((x) => x.n, -1)); };
  // middle value of the minutes between a lead arriving and our first reply
  X.replyTime = (list) => { const m = list.filter((l) => l.replied).map((l) => (new Date(l.replied) - new Date(l.createdAt)) / 6e4).filter((x) => x >= 0).sort((a, b) => a - b); return m.length ? Math.round(m[Math.floor((m.length - 1) / 2)]) : null; };
  X.seasons = () => (FC.seasons || []).filter((s) => s.date >= today()).map((s) => ({ name: s.name, date: s.date, ahead: s.ahead, left: diff(today(), s.date), startBy: addDays(s.date, -7 * s.ahead), key: `${s.name} ${s.date.slice(0, 4)}`, camp: db.find('campaigns', (c) => c.season === `${s.name} ${s.date.slice(0, 4)}`) }));
  /* who may get a promotion: yes on record and not asked to stop. A name card or an enquiry is not a yes */
  X.consent = (p) => { const l = (p.consentLog || []).slice(-1)[0] || null; return { ok: !!p.consent && !p.stop, stop: p.stop || '', log: l, word: p.stop ? 'Asked us to stop' : p.consent ? 'May receive offers' : 'Reply only, no offers' }; };
  X.audience = (group, o) => {
    const p = o || {}, from = addDays(today(), -7), cus = db.where('customers', (c) => c.type !== 'Counter').map((c) => ({ list: 'customers', rec: c, id: c.id, name: c.contact || c.name, co: c.contact ? c.name : '', type: c.type })), lead = db.where('leads', (l) => l.status !== 'Converted').map((l) => ({ list: 'leads', rec: l, id: l.id, name: l.name, co: l.company, type: 'Lead' })), last = (id) => db.where('invoices', (i) => i.cusId === id && i.status !== 'Draft').map((i) => i.date).sort().pop() || '', num = (r) => String(r.phone || '').replace(/\D/g, '').replace(/^0/, '60'), both = db.all('customers').concat(db.all('leads')), stops = new Set(both.filter((r) => r.stop).map(num)), had = new Set(both.filter((r) => (r.offers || []).some((d) => d > from)).map(num)), buys = new Set(db.all('customers').filter((c) => last(c.id) > from).map(num));
    const all = group === 'all' ? cus.concat(lead) : group === 'leads' ? lead : group === 'quiet' ? cus.filter((c) => last(c.id) < addDays(today(), -90)) : group.slice(0, 5) === 'camp:' ? lead.filter((l) => l.rec.campId === group.slice(5)) : cus.filter((c) => c.type === group), seen = new Set();
    all.forEach((x) => { const c = X.consent(x.rec), n = String(x.rec.phone || '').replace(/\D/g, '').replace(/^0/, '60'); x.lang = x.rec.lang || 'en'; x.why = !n ? 'No phone number' : c.stop || stops.has(n) ? 'Asked us to stop' : !c.ok ? 'No permission on record' : seen.has(n) ? 'Same number twice' : p.quiet !== false && had.has(n) ? 'Had an offer in the last 7 days' : p.bought && buys.has(n) ? 'Bought in the last 7 days' : ''; if (n && !x.why) seen.add(n); });
    const ok = all.filter((x) => !x.why), g = FC.group(all.filter((x) => x.why), (x) => x.why); return { all, ok, out: Object.keys(g).map((k) => ({ why: k, list: g[k] })).sort(FC.by((x) => x.list.length, -1)), cost: r2(ok.length * (p.rate != null ? p.rate : X.marketRule().waRate)) };
  };
  X.quoteState = (q) => ((q.status === 'Sent' || q.status === 'Viewed') && q.valid < today() ? 'Expired' : q.status);
  X.quotesOut = () => db.where('quotes', (q) => ['Sent', 'Viewed'].includes(X.quoteState(q)));
  // the last price this customer was given for an item, after every discount: from their quotations and invoices
  X.lastGiven = (cid, pid, skip) => { const real = (l, d) => r2((+l.price || 0) * (1 - (+l.disc || 0) / 100) * (1 - (+d.disc || 0) / 100)), l = []; if (!cid || !pid) return null; db.where('quotes', (q) => q.cusId === cid && q.id !== skip && !['Draft', 'Replaced', 'Waiting approval'].includes(q.status)).concat(db.where('invoices', (i) => i.cusId === cid && !['Draft', 'Cancelled'].includes(i.status))).forEach((d) => (d.items || []).filter((x) => x.pid === pid).forEach((x) => l.push({ price: real(x, d), date: d.date, no: d.no }))); return l.sort(FC.by((x) => x.date, -1))[0] || null; };
  /* what a careful person checks before a quotation goes out. money = this person may see cost. Prices and discounts over the limit are in FC.flow.quoteRule */
  X.quoteChecks = (q, money) => {
    const out = [], add = (tone, k, text) => out.push({ tone, k, text }), t = X.totals(q), s = db.settings(), need = {}, c = db.get('customers', q.cusId);
    (q.items || []).forEach((l) => { if (l.pid) need[l.pid] = (need[l.pid] || 0) + (+l.qty || 0); });
    const floor = s.marginFloor == null ? 0.15 : s.marginFloor; if (money && t.net > 0 && t.margin < floor) add('bad', 'margin', T('Margin {a} is below the company minimum of {b}', { a: FC.pct(t.margin, 1), b: FC.pct(floor) }));
    (q.items || []).filter((l) => money && l.cost > 0 && l.price * (1 - (l.disc || 0) / 100) < l.cost).forEach((l) => add('bad', 'loss', T('{p} is sold below cost', { p: l.desc })));
    (q.items || []).filter((l) => money && !l.pid && !l.cost && l.price > 0).forEach((l) => add('wait', 'nocost', T('{p} has no cost, so the margin looks better than it is', { p: l.desc })));
    Object.keys(need).forEach((id) => { const p = db.get('products', id); if (!p || p.kind !== 'goods') return; const k = X.stock(p), free = Math.max(0, k.free); if (need[id] > free) add('wait', 'stock', T('{p}: {n} needed, {f} free now', { p: p.name, n: need[id], f: free }) + (k.coming ? ', ' + T('{c} on the way', { c: k.coming }) : '')); const last = X.priceTrail(id)[0], l = q.items.find((x) => x.pid === id); if (money && last && l.cost && last.price > l.cost * 1.02) add('wait', 'cost', T('{p}: cost here is {a}, last bought at {b}', { p: p.name, a: FC.rm(l.cost), b: FC.rm(last.price) })); });
    if (c) {
      const cr = X.credit(c.id), hb = X.habit(c.id), late = r2(sum(hb.open.filter((i) => X.daysLate(i) > 0), X.balance));
      if (cr.limit && cr.owed + t.total > cr.limit) add(cr.owed > cr.limit ? 'bad' : 'wait', 'credit', cr.owed > 0 ? T('Owes {a}. With this quotation it passes the {b} credit limit', { a: FC.rm0(cr.owed), b: FC.rm0(cr.limit) }) : T('This quotation is above their {b} credit limit: take a deposit', { b: FC.rm0(cr.limit) }));
      if (late > 0) add(hb.worst > 60 ? 'bad' : 'wait', 'late', T('{a} is overdue, the oldest by {n} days', { a: FC.rm0(late), n: hb.worst }));
      if (!c.tin && t.total > 10000) add('info', 'tin', T('No TIN on file. A sale above RM 10,000 needs its own e-invoice: ask for it now'));
    }
    return out;
  };
  /* cost went up, the selling price did not: the price that keeps the margin we had when the price was set (or at the oldest purchase of the last year) */
  X.nicePrice = (n) => { const step = n >= 1000 ? 10 : n >= 100 ? 5 : n >= 20 ? 1 : 0.5; return r2(Math.ceil((n - 0.001) / step) * step); };
  X.priceGaps = () => X.goods().map((p) => {
    const t = X.priceTrail(p.id).filter((x) => x.date > addDays(today(), -365)); if (!t.length || !p.price) return null;
    const now = t[0], old = p.priceOn ? t.find((x) => x.date <= p.priceOn) : t[t.length - 1], base = p.priceOn && p.priceCost ? p.priceCost : old ? old.price : 0; if (!base || now.price < base * 1.04) return null;
    const was = (p.price - base) / p.price, is = (p.price - now.price) / p.price, suggest = X.nicePrice(now.price / (1 - was));
    return suggest > p.price ? { p, base, now, rise: now.price / base - 1, was, is, suggest, yearly: r2((now.price - base) * X.dailyUse(p.id) * 365) } : null;
  }).filter(Boolean).sort(FC.by((x) => x.yearly, -1));
  // the quotation that counts for a deal: the one the deal names, else its newest one
  X.dealQuote = (d) => db.get('quotes', d.quoteId) || db.where('quotes', (q) => q.dealId === d.id && q.status !== 'Replaced').slice(-1)[0] || null;
  X.sentOn = (q) => (q.sentAt ? FC.iso(new Date(q.sentAt)) : q.date);
  X.addWork = (d, n) => { let x = d, k = n; while (k > 0) { x = addDays(x, 1); if (!FC.isWeekend(x) && !X.holiday(x)) k--; } return x; };      // n working days later
  // times we tried to reach them since the quotation went out
  X.tries = (d) => { const q = X.dealQuote(d), from = q ? X.sentOn(q) : d.date; return db.where('activities', (a) => a.dealId === d.id && ['call', 'whatsapp', 'email'].includes(a.type) && a.date > from).length; };
  /* Why a deal needs somebody today, or null. Order of the day: they just opened the quotation > we promised a date > going cold > no next step.
     "Going cold" is the same rule (X.cold) as the early warning, so both show the same deals. */
  X.followWhy = (d) => {
    const t = today(); if (d.later && d.later > t) return null;
    const c = X.cold(d), q = X.dealQuote(d), out = q && ['Sent', 'Viewed'].includes(q.status), views = out ? (q.views || []).slice().sort() : [], last = views[views.length - 1], when = last ? FC.iso(new Date(last)) : '', touch = X.lastTouch(d);
    const due = d.nextOn && d.nextOn <= t ? (d.nextOn === t ? T('Planned for today: {x}', { x: d.next || T('follow up') }) : T('“{x}” was planned for {d}', { x: d.next || T('Follow up'), d: FC.fShort(d.nextOn) })) : '';
    const sent = out ? T('Quotation sent {d}', { d: FC.rel(X.sentOn(q)) }) + ', ' + (!views.length ? T('never opened') : views.length === 1 ? T('opened once') : T('opened {n} times', { n: views.length })) : '';
    if (last && when > touch && diff(when, t) <= 4) return { d, q, kind: 'opened', rank: 0, why: (views.length === 1 ? T('Opened the quotation once') : T('Opened the quotation {n} times', { n: views.length })) + ', ' + T('last {d} at {h}', { d: FC.rel(when), h: FC.time(last) }), more: T('Quotation sent {d}', { d: FC.rel(X.sentOn(q)) }) };
    if (c.cold) return { d, q, kind: 'cold', rank: 2, why: T('No contact for {n} days', { n: c.days }) + (sent ? '. ' + sent : ''), more: due };
    if (due) return { d, q, kind: 'promised', rank: 1, why: due, more: sent };
    if (!d.next || !d.nextOn) return { d, q, kind: 'nostep', rank: 3, why: T('No next step planned'), more: sent };
    return null;
  };
  X.followUps = (owner) => X.openDeals().filter((d) => !owner || d.owner === owner).map(X.followWhy).filter(Boolean).sort((a, b) => a.rank - b.rank || b.d.value - a.d.value);
  /* which message fits: new (first reply), visit, arrived (just sent), opened, week, weeks, last (3 weeks quiet, 4 tries or expired), expire (3 days left), deal (talking terms) */
  X.situation = (d) => {
    const q = X.dealQuote(d), t = today(); if (!q || !['Sent', 'Viewed'].includes(q.status)) return d.stage === 'Negotiating' ? 'deal' : d.stage === 'Site visit' ? 'visit' : 'new';
    const n = X.cold(d).days, left = diff(t, q.valid), w = X.followWhy(d);
    if (w && w.kind === 'opened') return 'opened'; if (left < 0 || n >= 21 || X.tries(d) >= 4) return 'last'; if (d.stage === 'Negotiating') return 'deal'; if (left <= 3) return 'expire';
    return n >= 14 ? 'weeks' : n >= 5 ? 'week' : (q.views || []).length ? 'opened' : 'arrived';
  };
  // what is owed against the credit limit
  X.credit = (cid) => { const c = db.get('customers', cid) || {}, owed = r2(sum(db.where('invoices', (i) => i.cusId === cid), X.balance)), limit = +c.limit || 0; return { limit, owed, used: limit ? owed / limit : 0, over: limit && owed > limit ? r2(owed - limit) : 0 }; };
  // what a customer buys, with the last price they paid (after discount) and the last price we quoted
  X.bought = (cid) => {
    const m = {}, real = (l, doc) => r2((+l.price || 0) * (1 - (+l.disc || 0) / 100) * (1 - (+doc.disc || 0) / 100));
    db.where('invoices', (i) => i.cusId === cid && i.status !== 'Draft' && i.status !== 'Cancelled').sort(FC.by((i) => i.date)).forEach((i) => i.items.filter((l) => l.pid).forEach((l) => { const x = m[l.pid] = m[l.pid] || { pid: l.pid, desc: l.desc, unit: l.unit, qty: 0, spent: 0, n: 0, last: null, quoted: null }; x.qty = r2(x.qty + l.qty); x.spent = r2(x.spent + X.lineNet(l)); x.n++; x.last = { price: real(l, i), date: i.date, no: i.no, id: i.id }; }));
    db.where('quotes', (q) => q.cusId === cid && !['Draft', 'Replaced', 'Waiting approval'].includes(q.status)).sort(FC.by((q) => q.date)).forEach((q) => q.items.filter((l) => l.pid).forEach((l) => { const x = m[l.pid] = m[l.pid] || { pid: l.pid, desc: l.desc, unit: l.unit, qty: 0, spent: 0, n: 0, last: null, quoted: null }; x.quoted = { price: real(l, q), date: q.date, no: q.no, id: q.id }; }));
    return Object.values(m).sort((a, b) => b.spent - a.spent || (b.quoted ? b.quoted.price : 0) - (a.quoted ? a.quoted.price : 0));
  };
  // customers already on file that look like the one being typed: same name without Sdn Bhd, nearly the same spelling, same phone, SSM number or TIN
  X.sameCustomer = (v, skip) => {
    const core = (x) => FC.norm(x).replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\b(sdn|bhd|berhad|enterprise|trading|group|holdings?|m)\b/g, ' ').replace(/\s+/g, ' ').trim(), num = (x) => String(x || '').replace(/\D/g, '').replace(/^60/, '0'), id = (x) => FC.norm(x).replace(/\(sample\)|\W/g, '');
    const pairs = (x) => { const p = x.replace(/ /g, ''), o = new Set(); for (let i = 0; i < p.length - 1; i++) o.add(p.slice(i, i + 2)); return o; }, like = (a, b) => { const x = pairs(a), y = pairs(b); let n = 0; x.forEach((k) => { if (y.has(k)) n++; }); return x.size + y.size ? (2 * n) / (x.size + y.size) : 0; };
    const name = core(v.name || ''); return db.where('customers', (c) => c.id !== skip && c.type !== 'Counter').map((c) => { const k = core(c.name), why = name.length > 2 && k === name ? T('same name') : name.length > 5 && (like(k, name) > 0.78 || (name.split(' ').length > 1 && (k.startsWith(name + ' ') || name.startsWith(k + ' ')))) ? T('almost the same name') : num(v.phone).length > 8 && num(v.phone) === num(c.phone) ? T('same phone number') : id(v.reg).length > 5 && id(v.reg) === id(c.reg) ? T('same SSM number') : id(v.tin).length > 5 && id(v.tin) === id(c.tin) ? T('same TIN') : ''; return why ? { c, why } : null; }).filter(Boolean);
  };
  // shares a leaver's customers: the heaviest first (open deals and money owed), each to whoever carries the least so far
  X.spread = (from, people) => { const load = {}, map = {}, w = (c) => 1 + sum(X.openDeals().filter((d) => d.cusId === c.id), (d) => d.value) / 20000; people.forEach((p) => { load[p] = 0; }); db.where('customers', (c) => c.owner === from).sort((a, b) => w(b) - w(a)).forEach((c) => { const p = people.slice().sort((a, b) => load[a] - load[b])[0]; if (!p) return; map[c.id] = p; load[p] += w(c); }); return map; };
  /* orders: deals won in the period, and open deals expected to close in it times their chance. A closing date already gone counts as now */
  X.likely = (from, to, owner) => { const t = today(), mine = (d) => !owner || d.owner === owner, won = db.where('deals', (d) => d.stage === 'Won' && mine(d) && (d.closed || d.date) >= from && (d.closed || d.date) <= to), open = X.openDeals().filter((d) => { const c = d.close && d.close > t ? d.close : t; return mine(d) && c >= from && c <= to; }); const w = r2(sum(won, (d) => d.value)), l = r2(sum(open, (d) => d.value * X.stage(d.stage).chance)); return { won: w, likely: l, total: r2(w + l), wonN: won.length, openN: open.length, open: r2(sum(open, (d) => d.value)) }; };
  // month to date against a target: what is left, per working day, and how fast it has gone so far (working days after today are the ones left)
  X.pace = (target, sold) => { const t = today(), left = Math.max(0, r2((target || 0) - sold)), days = X.workdays(addDays(t, 1), monthEnd(t)), gone = Math.max(1, X.workdays(monthStart(t), t)); return { target: target || 0, sold, left, days, gone, perDay: days ? r2(left / days) : left, soFar: r2(sold / gone), done: target ? sold / target : 0, time: gone / Math.max(1, gone + days) }; };
  X.commissionRate = () => (db.settings().commission != null ? +db.settings().commission : 1);
  /* commission counts money that arrived, before tax, on invoices in that person's name. Every receipt is listed, so nobody has to argue about it */
  X.commission = (empId, from, to) => { const rate = X.commissionRate(), rows = db.where('payments', (p) => p.dir === 'in' && p.kind === 'receipt' && p.date >= from && p.date <= to).map((p) => ({ p, i: db.get('invoices', p.ref) })).filter((x) => x.i && x.i.by === empId).map(({ p, i }) => { const t = X.totals(i), net = r2(t.total ? (p.amount * t.net) / t.total : p.amount); return { date: p.date, inv: i, amount: p.amount, net, comm: r2((net * rate) / 100) }; }).sort(FC.by((x) => x.date)); return { rate, rows, amount: r2(sum(rows, (x) => x.amount)), net: r2(sum(rows, (x) => x.net)), total: r2(sum(rows, (x) => x.comm)) }; };
  X.whyLost = (days, owner) => { const from = addDays(today(), -(days || 180)), g = FC.group(db.where('deals', (d) => d.stage === 'Lost' && (!owner || d.owner === owner) && (d.closed || d.date) >= from), (d) => d.lost || 'No reason given'); return Object.keys(g).map((k) => ({ why: k, n: g[k].length, value: r2(sum(g[k], (d) => d.value)), list: g[k] })).sort((a, b) => b.n - a.n || b.value - a.value); };

  /* ---------- stock ---------- */
  X.onHand = (p) => r2(sum(Object.values(p.stock || {})));
  X.reserved = (pid) => r2(sum(db.where('projects', (j) => ['Planned', 'In progress'].includes(j.status)), (j) => sum((j.materials || []).filter((m) => m.pid === pid), (m) => Math.max(0, m.qty - (m.used || 0)))));
  X.incoming = (pid) => r2(sum(db.where('orders', (o) => ['Ordered', 'Part received'].includes(o.status)), (o) => sum(o.items.filter((l, k) => l.pid === pid && !(o.short || []).some((s) => s.settled && s.how !== 'Arrived' && (s.line != null ? s.line === k : s.pid === pid)) /* settled: the rest is not coming */), (l) => Math.max(0, l.qty - (l.got || 0)))));
  // average use per day over the last 60 days, from stock going out
  X.dailyUse = (pid) => { const from = addDays(today(), -60); return sum(db.where('moves', (m) => m.pid === pid && m.qty < 0 && m.date > from && !['Count', 'Moved', 'Adjusted'].includes(m.kind)), (m) => -m.qty) / 60; };
  // in orders that are still a draft or waiting for a yes: not on the way yet, but never suggested twice
  X.asked = (pid) => r2(sum(db.where('orders', (o) => ['Draft', 'Waiting approval'].includes(o.status)), (o) => sum(o.items.filter((l) => l.pid === pid), (l) => l.qty)));
  /* reorder when: what is free + what is coming <= use during the delivery time + safety stock (7 days of use). The quantity lasts for settings.cover days (30 if not set) */
  X.stock = (p) => {
    const have = X.onHand(p), held = X.reserved(p.id), coming = X.incoming(p.id), use = X.dailyUse(p.id), sup = db.get('suppliers', p.supId), lead = p.lead || (sup && sup.lead) || 7;
    const safety = Math.ceil(use * 7), point = p.min != null && !use ? p.min : Math.max(p.min || 0, Math.ceil(use * lead + safety)), free = r2(have - held), days = use > 0 ? Math.floor(Math.max(0, free) / use) : null;
    const low = free + coming <= point, pack = p.pack || 1, asked = X.asked(p.id), soon = r2(free + coming + asked), need = soon <= point || soon < 0, want = Math.max(0, Math.ceil(use * (lead + (db.settings().cover || 30)) + safety - soon), need ? (p.min || 1) * 2 - soon : 0);
    return { have, held, coming, asked, free, use, lead, safety, point, days, low, short: free < 0, suggest: need ? Math.ceil(Math.max(want, 1) / pack) * pack : 0, value: r2(have * (p.cost || 0)), state: have <= 0 ? 'Out of stock' : low || free <= 0 ? 'Low' : 'In stock' };
  };
  X.goods = () => db.where('products', (p) => p.kind === 'goods');
  // what the last purchases cost: newest first
  X.priceTrail = (pid) => db.where('orders', (o) => !['Draft', 'Waiting approval', 'Cancelled'].includes(o.status)).flatMap((o) => o.items.filter((l) => l.pid === pid).map((l) => ({ date: o.date, price: l.price, supId: o.supId, no: o.no }))).sort((a, b) => (a.date < b.date ? 1 : -1));

  // the last price paid to one supplier, and the one before it
  X.lastPrice = (pid, supId, skipNo) => { const t = X.priceTrail(pid).filter((x) => x.no !== skipNo && (!supId || x.supId === supId)); return t[0] ? Object.assign({ was: t[1] ? t[1].price : null }, t[0]) : null; };
  // price for one unit in a quotation, when the supplier quotes for a pack
  X.quoteEach = (q, i) => { const c = (q.lines || [])[i] || {}; return c.price > 0 ? r2(c.price / (c.per > 0 ? c.per : 1)) : 0; };
  X.offers = (pid) => db.all('compares').flatMap((c) => c.items.flatMap((l, i) => (l.pid === pid ? c.quotes.filter((q) => X.quoteEach(q, i) > 0).map((q) => ({ date: q.date || c.date, price: X.quoteEach(q, i), supId: q.supId, no: c.no, quote: true })) : [])));
  // the cheapest other supplier we know of: each one's newest price (bought or quoted) in the last 180 days
  X.otherPrice = (pid, supId) => { const m = {}; X.priceTrail(pid).concat(X.offers(pid)).filter((x) => x.supId !== supId && x.date > addDays(today(), -180)).forEach((x) => { if (!m[x.supId] || x.date > m[x.supId].date) m[x.supId] = x; }); return Object.values(m).sort(FC.by((x) => x.price))[0] || null; };
  /* what to buy: everything that runs out before a delivery can arrive, soonest first; and what is low but already on the way */
  X.buyList = () => { const l = X.goods().map((p) => ({ p, s: X.stock(p) })), by = (a, b) => (a.s.days == null ? 999 : a.s.days) - (b.s.days == null ? 999 : b.s.days) || a.s.free - b.s.free; return { buy: l.filter((x) => x.s.suggest > 0).sort(by), covered: l.filter((x) => !x.s.suggest && (x.s.low || x.s.free < 0 || (x.s.days != null && x.s.days <= x.s.lead)) && x.s.coming + x.s.asked > 0).sort(by) }; };
  // one order: what came, what was billed and paid, is it late
  X.order = (o) => { const t = X.totals(o), qty = sum(o.items, (l) => l.qty), got = sum(o.items, (l) => Math.min(l.got || 0, l.qty)), bills = db.where('bills', (b) => b.poId === o.id && b.status !== 'Cancelled'), open = ['Ordered', 'Part received'].includes(o.status), late = open && o.eta < today(); return { total: t.total, qty, got, share: qty ? got / qty : 0, bills, open, late, days: late ? diff(o.eta, today()) : 0, left: r2(sum(o.items, (l) => Math.max(0, l.qty - (l.got || 0)) * l.price)), billed: bills.length > 0, paid: bills.length > 0 && bills.every((b) => X.billBalance(b) <= 0.005) }; };
  // deliveries that came short and are not settled yet
  X.shorts = () => db.all('orders').flatMap((o) => (o.short || []).map((s, i) => ({ o, s, i })).filter((x) => !x.s.settled).map((x) => { const l = o.items[x.s.line != null ? x.s.line : o.items.findIndex((y) => y.pid === x.s.pid)] || {}; return Object.assign(x, { l, rm: r2(x.s.qty * (l.price || 0)), days: diff(x.s.date, today()) }); })).sort(FC.by((x) => x.rm, -1));
  // quotations side by side: price per unit, delivery included, cheapest total, and the cheapest mix
  X.compare = (c) => { const cols = c.quotes.map((q) => { const each = c.items.map((l, i) => X.quoteEach(q, i)), goods = r2(c.items.reduce((a, l, i) => a + (+l.qty || 0) * each[i], 0)); return { q, each, goods, full: each.length > 0 && each.every((x) => x > 0), total: r2(goods + (+q.delivery || 0)) }; }), low = c.items.map((l, i) => Math.min(...cols.map((x) => x.each[i] || Infinity))), full = cols.filter((x) => x.full), best = full.slice().sort(FC.by((x) => x.total))[0] || null, pick = c.items.map((l, i) => cols.findIndex((x) => x.each[i] === low[i])), used = FC.uniq(pick.filter((x) => x >= 0)), mix = pick.every((x) => x >= 0) && used.length > 1 ? r2(c.items.reduce((a, l, i) => a + l.qty * low[i], 0) + sum(used, (k) => +cols[k].q.delivery || 0)) : null; return { cols, low, best, pick, mix, dearest: full.length ? Math.max(...full.map((x) => x.total)) : 0 }; };
  // a stock count: what was counted against what Flow had at that moment
  X.count = (c) => { const done = c.lines.filter((l) => l.n != null), diffs = done.filter((l) => l.n !== l.was).map((l) => { const p = db.get('products', l.pid) || {}; return { l, p, diff: r2(l.n - l.was), rm: r2((l.n - l.was) * (p.cost || 0)) }; }).sort(FC.by((x) => Math.abs(x.rm), -1)); return { done: done.length, all: c.lines.length, diffs, right: done.length ? (done.length - diffs.length) / done.length : 1, down: r2(sum(diffs.filter((x) => x.rm < 0), (x) => x.rm)), up: r2(sum(diffs.filter((x) => x.rm > 0), (x) => x.rm)), net: r2(sum(diffs, (x) => x.rm)) }; };
  X.spentWith = (supId, days) => r2(sum(db.where('bills', (b) => b.supId === supId && b.status !== 'Cancelled' && b.date > addDays(today(), -(days || 185))), (b) => X.totals(b).net));

  /* ---------- supplier bills: compared with what was ordered, what arrived and what was billed before ---------- */
  X.billTotal = (b) => (b.total != null ? b.total : X.totals(b).total);
  X.billPaid = (b) => r2(sum(b.paid || [], (p) => p.amount));
  X.billBalance = (b) => (b.status === 'Cancelled' ? 0 : Math.max(0, r2(X.billTotal(b) - X.billPaid(b) - (b.cut ? b.cut.amount : 0))));      // cut = the part we don't pay, because the supplier owes us a credit note for it
  /* Line by line: what should be paid = the smaller of billed and accepted, at the agreed price. Small differences pass: 2% on price and not more than RM 50 a line. */
  X.billCheck = (b) => {
    const out = [], po = db.get('orders', b.poId), sup = db.get('suppliers', b.supId), tol = db.settings().billTolerance || { pct: 2, rm: 50 };
    const num = (x) => FC.norm(x).replace(/\W/g, '').replace(/^inv/, '').replace(/o/g, '0').replace(/[il]/g, '1').replace(/^0+/, ''), acc = (x) => String(x || '').replace(/\D/g, '');      // INV-0012, inv 12 and INV-OO12 are one number
    const before = (o) => o.id !== b.id && o.supId === b.supId && o.status !== 'Cancelled' && ((o.createdAt || o.date) < (b.createdAt || b.date) || ((o.createdAt || o.date) === (b.createdAt || b.date) && db.all('bills').indexOf(o) < db.all('bills').indexOf(b)));      // only the later of two is the double one
    const twin = (!b.notDup && num(b.ref) && db.find('bills', (o) => before(o) && num(o.ref) === num(b.ref))) || null, like = twin || b.notDup ? null : db.find('bills', (o) => before(o) && X.billTotal(b) > 0 && Math.abs(X.billTotal(o) - X.billTotal(b)) < 0.005 && Math.abs(diff(o.date, b.date)) <= 7), first = po && !twin && !b.notDup ? db.where('bills', (o) => o.poId === b.poId && before(o)) : [];
    if (twin) out.push({ tone: 'bad', kind: 'dup', text: T('Same invoice number as {n} ({d}): possible double billing', { n: twin.no, d: FC.fShort(twin.date) }) });
    if (like) out.push({ tone: 'wait', kind: 'like', text: T('Same amount as {n} ({d}) with another number: look at both before paying', { n: like.ref || like.no, d: FC.fShort(like.date) }) });
    if (sup && acc(b.bank) && acc(sup.bank) && acc(b.bank) !== acc(sup.bank)) out.push({ tone: 'bad', kind: 'bank', text: T('The bank account on this bill is not the one on file. Call the supplier before paying') });
    let over = 0, small = 0, waiting = 0; const lines = [];      // waiting: goods that have not come yet, so not to be paid yet
    const seen = new Set(), took = {};      // the same goods on two lines of this bill, or of the order: together they are never more than was ordered
    (b.items || []).forEach((l) => {
      const all = po ? po.items.filter((x) => (l.pid ? x.pid === l.pid : !x.pid && FC.norm(x.desc) === FC.norm(l.desc))) : [], near = (x, y) => Math.abs(x.price - l.price) - Math.abs(y.price - l.price), p = all.filter((x) => !seen.has(x)).sort(near)[0] || all.slice().sort(near)[0], bill = X.lineNet(l), key = l.pid || FC.norm(l.desc), here = took[key] || 0, ordered = sum(all, (x) => x.qty), came0 = sum(all, (x) => x.got || 0); seen.add(p); took[key] = r2(here + (+l.qty || 0));
      if (!po) { lines.push({ l, should: bill, tone: '' }); return; }
      if (!p) { over += bill; lines.push({ l, should: 0, tone: 'bad' }); out.push({ tone: 'bad', kind: 'extra', text: T('{item}: not on the order', { item: l.desc }), over: bill }); return; }
      const billed = here + sum(first, (o) => sum((o.items || []).filter((x) => (l.pid ? x.pid === l.pid : !x.pid && FC.norm(x.desc) === FC.norm(l.desc))), (x) => x.qty - (x.cut || 0))), came = Math.max(0, r2(came0 - billed)), got = Math.min(came, Math.max(0, r2(ordered - billed))) /* goods that came without being ordered are not ours to pay */, should = r2(Math.min(l.qty, got) * p.price), qd = r2(Math.max(0, l.qty - got) * l.price), pd = r2(Math.min(l.qty, got) * (l.price - p.price)), okPrice = pd <= 0 || (pd <= tol.rm && l.price <= p.price * (1 + tol.pct / 100));
      if (!got && billed && r2(billed + l.qty) > ordered) { over += bill; lines.push({ l, p, should: 0, tone: 'bad' }); out.push({ tone: 'bad', kind: 'again', text: T('{item}: already billed on {n}', { item: l.desc, n: (first.length ? first : [b]).map((o) => o.ref || o.no).join(', ') }), over: bill }); return; }
      if (!got) { waiting += bill; lines.push({ l, p, should: 0, tone: 'wait' }); out.push({ tone: 'wait', kind: 'wait', text: billed ? T('{item}: what came is already billed on {n}', { item: l.desc, n: first.map((o) => o.ref || o.no).join(', ') }) : T('{item}: nothing received yet', { item: l.desc }) }); return; }
      if (qd > 0) out.push({ tone: 'bad', kind: 'qty', text: T(came > got ? '{item}: billed {a}, ordered {b}' : '{item}: billed {a}, received {b}', { item: l.desc, a: l.qty, b: got }), over: qd });
      if (!okPrice) out.push({ tone: 'bad', kind: 'price', text: T('{item}: billed {a}, ordered at {b}', { item: l.desc, a: FC.rm(l.price), b: FC.rm(p.price) }), over: pd }); else if (pd > 0) small += pd;
      over += qd + (okPrice ? 0 : pd); lines.push({ l, p, got, okPrice, should: okPrice && !qd ? bill : should, tone: qd || !okPrice ? 'bad' : 'ok' });
    });
    if (!po && FC.has('operations/orders')) out.push({ tone: 'wait', kind: 'nopo', text: T('No purchase order to compare with') }); else if (!out.length) out.push({ tone: 'ok', kind: 'ok', text: po ? T('Matches the order and what was received') : T('Nothing looks wrong.') });
    const stop = !!twin, tot = X.totals(b), k = tot.net ? tot.total / tot.net : 1, wrong = out.some((x) => x.tone === 'bad'), cut = r2(stop ? X.billTotal(b) : over * k);
    if (b.cut || b.accepted) out.forEach((x) => { if (['price', 'qty', 'extra', 'again'].includes(x.kind)) x.tone = 'ok'; });      // somebody decided: pay only the right part, or accept the difference
    return { ok: out.every((x) => x.tone === 'ok'), bad: out.some((x) => x.tone === 'bad'), wrong, lock: out.some((x) => x.kind === 'bank'), twin, lines: out, items: lines, over: b.accepted ? 0 : cut, should: b.accepted ? X.billTotal(b) : r2(X.billTotal(b) - cut - (stop ? 0 : waiting * k)), waiting: stop ? 0 : r2(waiting * k), small: r2(small) };
  };
  /* prices that moved: a jump (5% or more since the last order) or a slow creep (8% or more over the year although no single step looked big), in ringgit a year */
  X.priceWatch = () => X.goods().map((p) => {
    const all = X.priceTrail(p.id).filter((x) => x.date > addDays(today(), -365)), t = all.filter((x) => x.supId === all[0].supId); if (t.length < 2) return null;      // one supplier's own price over time
    const now = t[0], last = t[1], base = t[t.length - 1], jump = now.price / last.price - 1, creep = now.price / base.price - 1, yearly = r2((now.price - base.price) * X.dailyUse(p.id) * 365);
    if (jump < 0.05 && creep < 0.08) return null;
    const o = X.otherPrice(p.id, now.supId), other = o && o.price < now.price * 0.97 ? o : null;
    return { p, now, base, jump, creep, kind: jump >= 0.05 ? 'jump' : 'creep', steps: t.length, yearly, other, trail: t.slice().reverse() };
  }).filter((x) => x && x.yearly >= 200).sort(FC.by((x) => x.yearly, -1));
  // how a supplier has done over 6 months: on time 35%, full quantity 25%, price held 25%, bill right first time 15%
  X.supScore = (id) => {
    const from = addDays(today(), -185), o = db.where('orders', (x) => x.supId === id && x.date > from && x.status === 'Received'), b = db.where('bills', (x) => x.supId === id && x.date > from && x.poId);
    // supplier.before = { orders, on, full, held, right }: how they did before the company used Flow, counts of deliveries, typed in once
    const w = (db.get('suppliers', id) || {}).before || { orders: 0, on: 0, full: 0, held: 0, right: 0 }, N = o.length + w.orders, B = b.length + w.orders; if (N < 3) return { n: null, orders: N };
    const D = N + db.where('orders', (x) => x.supId === id && x.date > from && X.order(x).late).length;      // a delivery that is late today counts against being on time, before it arrives
    const on = (o.filter((x) => x.gotOn && x.gotOn <= (x.eta || x.gotOn)).length + w.on) / D, full = (o.filter((x) => x.items.every((l) => (l.got || 0) >= l.qty)).length + w.full) / N, held = B ? (b.filter((x) => !X.billCheck(x).lines.some((l) => l.kind === 'price')).length + w.held) / B : 1, right = B ? (b.filter((x) => !X.billCheck(x).wrong).length + w.right) / B : 1;
    return { n: Math.round(100 * (on * 0.35 + full * 0.25 + held * 0.25 + right * 0.15)), on, full, held, right, orders: N, due: D, bills: B };
  };
  X.billState = (b) => { if (b.status === 'Cancelled') return 'Cancelled'; if (X.billBalance(b) <= 0.005) return 'Paid'; if (b.status === 'Checking' || b.status === 'On hold') return b.status; return b.due < today() ? 'Overdue' : b.status === 'Waiting approval' ? b.status : 'Approved'; };

  /* ---------- projects: quoted against real cost, as it happens ---------- */
  X.hourCost = (empId) => { const e = db.get('employees', empId); return e ? r2(((e.salary || 0) * 1.16) / 26 / 8) : 25; };      // pay + about 16% employer contributions, 26 days of 8 hours
  // what a supplier bill adds to its job. Goods that came into our store on an order are left out: they count when the store gives them to the job. The part we don't pay is left out too
  X.billJob = (b) => { const all = X.totals(b).net, own = b.poId ? r2(sum((b.items || []).filter((l) => (db.get('products', l.pid) || {}).kind === 'goods'), X.lineNet)) : 0; return own ? r2(all - own) : r2(all * (1 - (b.cut ? b.cut.amount / (X.billTotal(b) || 1) : 0))); };
  X.job = (j) => {
    const cut = (i) => !!i.credit && i.projId === j.id && !/billed twice/i.test(i.why || '') && !(/wrong price/i.test(i.why || '') && X.invTotal(db.get('invoices', i.credit) || i) + X.invTotal(i) < 0.005), price = r2(j.value + sum(db.where('invoices', cut), (i) => X.totals(i).net)), mat = r2(sum(j.materials || [], (m) => (m.used || 0) * m.cost) + sum(db.where('bills', (b) => b.projId === j.id && b.status !== 'Cancelled'), X.billJob)), hours = sum(db.where('time', (t) => t.projId === j.id), (t) => t.hours);
    const labour = r2(sum(db.where('time', (t) => t.projId === j.id), (t) => t.hours * X.hourCost(t.empId))), claims = r2(sum(db.all('claims').filter((c) => c.status !== 'Rejected' && c.status !== 'Draft'), (c) => sum(c.lines.filter((l) => l.projId === j.id), (l) => l.amount))), other = r2(sum(db.where('expenses', (e) => e.projId === j.id), (e) => e.amount));
    const spent = r2(mat + labour + claims + other), b = j.budget || { mat: 0, labour: 0, other: 0 }, budget = r2(b.mat + b.labour + b.other), done = X.progress(j);
    // what it will cost at the end: spent so far, materials still to come, and the budgeted hours for the work still to do
    const listed = (j.materials || []).length, leftMat = sum(j.materials || [], (m) => Math.max(0, m.qty - (m.used || 0)) * m.cost);
    const eac = r2((listed ? mat + leftMat : Math.max(mat, b.mat)) + labour + b.labour * (1 - done) + claims + other + b.other * (1 - done)), end = j.status === 'Done' ? spent : eac;
    const planned = price ? (price - budget) / price : 0, now = price ? (price - end) / price : 0;
    const t = today(), total = Math.max(1, diff(j.start, j.end)), gone = FC.clamp(diff(j.start, t) / total, 0, 1), lateTasks = db.where('tasks', (k) => k.projId === j.id && k.status !== 'Done' && k.due && k.due < t).length, late = j.status !== 'Done' && j.end < t, known = price > 0 && budget > 0;      // known = there is a price and a budget to compare with
    const why = [];
    if (late) why.push(T('Past its finish date by {n} days', { n: diff(j.end, t) })); else if (j.status === 'In progress' && gone - done > 0.15) why.push(T('{a} of the time gone, {b} of the work done', { a: FC.pct(gone), b: FC.pct(done) }));
    if (known && planned - now > 0.03 && spent > 0) why.push(FC.seesCost() ? T('Margin down from {a} to {b}', { a: FC.pct(planned), b: FC.pct(now) }) : T('Costs are above the plan'));      // the figures only for who may see cost
    if (lateTasks) why.push(lateTasks === 1 ? T('1 task is late') : T('{n} tasks are late', { n: lateTasks }));
    const health = j.status === 'Done' ? 'Done' : late || (known && now < 0.05) || gone - done > 0.35 ? 'Off track' : why.length ? 'At risk' : 'On track';
    return { price, mat, labour, hours, claims, other, spent, budget, done, end, planned, now, gone, late, lateTasks, why, health, profit: r2(price - end) };
  };
  X.progress = (j) => { if (j.status === 'Done') return 1; const t = db.where('tasks', (k) => k.projId === j.id); return t.length ? t.filter((k) => k.status === 'Done').length / t.length : j.progress || 0; };
  /* the job's health as two lights. Same limits as X.job above, so the worse light is always the job's own health */
  X.lights = (j) => {
    const x = X.job(j), t = today(), d = diff(t, j.end), open = db.where('tasks', (k) => k.projId === j.id && k.status !== 'Done').length, known = x.price > 0 && x.budget > 0, slip = x.planned - x.now, ps = { a: FC.pct(x.gone), b: FC.pct(x.done) };
    const time = j.status === 'Done' ? { tone: 'ok', word: 'Done', text: T('Finished. Every task is closed.') } : x.late ? { tone: 'bad', word: 'Late', text: T('The finish date was {d}, {n} days ago. {k} tasks are open.', { d: FC.fShort(j.end), n: -d, k: open }) } : j.status === 'Planned' && j.start > t ? { tone: 'ok', word: 'On track', text: T('Starts {d}, {r}.', { d: FC.fDay(j.start), r: FC.rel(j.start) }) }
      : x.gone - x.done > 0.35 ? { tone: 'bad', word: 'Far behind', text: T('{a} of the time is gone, only {b} of the work is done.', ps) } : x.gone - x.done > 0.15 ? { tone: 'wait', word: 'Behind', text: T('{a} of the time is gone, {b} of the work is done.', ps) } : x.lateTasks ? { tone: 'wait', word: 'At risk', text: T('{n} tasks are past their date.', { n: x.lateTasks }) } : { tone: 'ok', word: 'On track', text: T('{b} of the work is done, {a} of the time is gone.', ps) };
    const money = !known ? { tone: 'idle', word: 'Not set', text: T('Add the price and the budget to see this light.') } : !x.spent ? { tone: 'ok', word: 'On track', text: T('Nothing spent yet. Planned margin {a}.', { a: FC.pct(x.planned) }) } : x.now < 0 ? { tone: 'bad', word: 'Losing money', text: T('Expected cost is above the price by {a}.', { a: FC.rm0(-x.profit) }) } : x.now < 0.05 ? { tone: 'bad', word: 'Almost nothing left', text: T('Expected margin {b}, planned {a}.', { a: FC.pct(x.planned), b: FC.pct(x.now) }) }
      : slip > 0.03 ? { tone: 'wait', word: 'At risk', text: T('Planned {a}, now heading for {b}: {c} less profit.', { a: FC.pct(x.planned), b: FC.pct(x.now), c: FC.rm0(slip * x.price) }) } : { tone: 'ok', word: 'On track', text: T('Heading for {b}, planned {a}.', { a: FC.pct(x.planned), b: FC.pct(x.now) }) };
    return { x, time, money };
  };
  /* where the margin went. Quoted, spent, still to come and expected for each kind of cost (they add up to X.job), then the reasons in ringgit, biggest first.
     A material keeps what was quoted in pq (quantity) and pc (cost each); without them the list itself is the plan. */
  X.margin = (j) => {
    const x = X.job(j), b = Object.assign({ mat: 0, labour: 0, other: 0 }, j.budget), k = 1 - x.done, fin = j.status === 'Done', bills = db.where('bills', (z) => z.projId === j.id && z.status !== 'Cancelled'), goods = bills.filter((z) => (z.items || []).some((l) => l.pid)), site = bills.filter((z) => !goods.includes(z)), net = X.billJob;
    const items = (j.materials || []).map((m) => { const pq = m.pq != null ? m.pq : m.qty, pc = m.pc != null ? m.pc : m.cost, q = fin ? m.used || 0 : Math.max(m.qty, m.used || 0); return { m, name: m.desc, unit: (db.get('products', m.pid) || {}).unit || T('pcs'), pq, pc, q, cost: m.cost, plan: r2(pq * pc), end: r2(q * m.cost), over: r2(q * m.cost - pq * pc), moreQty: r2(q - pq), moreCost: r2(m.cost - pc) }; });
    const matSpent = r2(sum(j.materials || [], (m) => (m.used || 0) * m.cost) + sum(goods, net)), siteBills = r2(sum(site, net)), siteSpent = r2(siteBills + x.claims + x.other), matEnd = fin ? matSpent : items.length ? r2(matSpent + sum(j.materials, (m) => Math.max(0, m.qty - (m.used || 0)) * m.cost)) : r2(Math.max(x.mat, b.mat) - siteBills);
    const row = (id, name, icon, quoted, spent, end) => ({ id, name, icon, quoted: r2(quoted), spent, left: r2(end - spent), end: r2(end), over: r2(end - quoted) });
    const rows = [row('mat', 'Materials', 'box', b.mat, matSpent, matEnd), row('labour', 'Labour', 'people', b.labour, x.labour, r2(x.labour + (fin ? 0 : b.labour * k))), row('site', 'Rental, claims and site costs', 'receipt', b.other, siteSpent, r2(siteSpent + (fin ? 0 : b.other * k)))];
    const big = items.filter((i) => Math.abs(i.over) >= Math.max(100, x.price * 0.004)).sort(FC.by((i) => Math.abs(i.over), -1)).slice(0, 2), rest = r2(rows[0].over - sum(big, (i) => i.over));
    const say = (i) => [i.moreQty ? T(i.moreQty > 0 ? '{n} more {u} than quoted' : '{n} fewer {u} than quoted', { n: FC.num(Math.abs(i.moreQty)), u: (!FC.lang || FC.lang() === 'en') && Math.abs(i.moreQty) !== 1 ? i.unit + 's' : T(i.unit) }) : '', Math.abs(i.moreCost) >= 0.005 ? T('{a} each, quoted at {b}', { a: FC.rm(i.cost), b: FC.rm(i.pc) }) : ''].filter(Boolean).join('. ');
    const why = big.map((i) => ({ id: 'mat', item: i, name: i.name, over: i.over, text: say(i) })).concat([{ id: 'mat', name: big.length ? T('Other materials') : T('Materials'), over: rest, text: '' }, { id: 'labour', name: T('Labour'), over: rows[1].over, text: T('{n} hours so far', { n: FC.num(x.hours) }) }, { id: 'site', name: T('Rental, claims and site costs'), over: rows[2].over, text: '' }]).filter((w) => Math.abs(w.over) >= 1);
    return { x, rows, items, bills, goods, site, why, biggest: why.slice().sort(FC.by((w) => w.over, -1)).find((w) => w.over > 0) || null, plannedProfit: r2(x.price - x.budget) };
  };
  // materials for one job against the store: jobs that start earlier are served first
  /* the place to take n from: one that holds enough, or the fullest. places: one place after the other when none holds enough */
  X.bestPlace = (p, n) => { const s = p.stock || {}, k = Object.keys(s); return k.find((x) => s[x] >= n) || k.sort((a, b) => s[b] - s[a])[0] || 'Store'; };
  X.places = (p, n) => { const s = p.stock || {}, a = X.bestPlace(p, n), out = []; [a].concat(Object.keys(s).filter((k) => k !== a).sort((x, y) => s[y] - s[x])).forEach((k) => { const q = r2(Math.min(n, Math.max(0, s[k] || 0))); if (q > 0) { out.push([k, q]); n = r2(n - q); } }); if (n > 0) { if (out.length) out[0][1] = r2(out[0][1] + n); else out.push([a, n]); } return out; };
  /* what still has to be ordered for a job: goods on their way or in an order that waits for a yes count as if they were here, the jobs that start earlier first */
  X.toOrder = (j) => X.jobStock(j).filter((r) => r.short > 0).map((r) => Object.assign({}, r, { short: r2(Math.max(0, r.left - Math.max(0, r.have + r.coming + (r.m.pid ? X.asked(r.m.pid) : 0) - r.held))) })).filter((r) => r.short > 0);
  X.jobStock = (j) => (j.materials || []).map((m) => { const p = db.get('products', m.pid), left = r2(Math.max(0, m.qty - (m.used || 0))), ahead = p ? sum(db.where('projects', (o) => o.id !== j.id && ['Planned', 'In progress'].includes(o.status) && (o.start < j.start || (o.start === j.start && o.id < j.id))), (o) => sum((o.materials || []).filter((z) => z.pid === m.pid), (z) => Math.max(0, z.qty - (z.used || 0)))) : 0, have = p ? X.onHand(p) : 0, free = r2(Math.max(0, have - ahead)); return { m, p, left, have, held: ahead, free, coming: p ? X.incoming(p.id) : 0, short: j.status === 'Done' ? 0 : r2(Math.max(0, left - free)) }; });
  // stages not invoiced yet, soonest first. now = the date has come, or the job is finished and waiting to be billed
  // the service tax that comes on top of a stage, as a factor (F.stageInvoice adds the same)
  X.stageTax = (j, b) => { const q = /^Extra work/.test(b.name) ? null : db.get('quotes', j.quoteId), t = q ? X.totals(q) : null; return t && t.net ? t.total / t.net : 1; };
  X.toBill = () => db.all('projects').flatMap((j) => (j.bills || []).map((b, i) => ({ j, b, i })).filter((r) => !r.b.invId)).map((r) => Object.assign(r, { now: r.b.when <= today() })).sort(FC.by((r) => r.b.when));

  /* ---------- who is where: leave and jobs for the same days ---------- */
  X.busy = (ids, from, to, skip) => ids.flatMap((id) => db.where('leaves', (l) => l.empId === id && ['Approved', 'Waiting'].includes(l.status) && l.from <= to && l.to >= from).map((l) => ({ id, kind: 'leave', rec: l, from: l.from, to: l.to, text: l.status === 'Approved' ? T('{w} is on leave {d}', { w: FC.empFirst(id), d: FC.fRange(l.from, l.to) }) : T('{w} has asked for leave {d}', { w: FC.empFirst(id), d: FC.fRange(l.from, l.to) }) }))
    .concat(db.where('projects', (o) => o.id !== skip && ['Planned', 'In progress'].includes(o.status) && (o.team || []).includes(id) && o.start <= to && o.end >= from).map((o) => ({ id, kind: 'job', rec: o, from: o.start, to: o.end, text: T('{w} is also on {j} until {d}', { w: FC.empFirst(id), j: o.name, d: FC.fShort(o.end) }) }))));
  X.freeFor = (from, to, team, skip) => X.staff().filter((e) => e.team === team && !X.busy([e.id], from, to, skip).length);
  /* the next working days of one person: on leave, on a job, tasks due. state is worked out from that, never typed */
  X.load = (id, n) => {
    const t = today(), open = X.tasksOf(id), late = open.filter((k) => k.due && k.due < t), jobs = db.where('projects', (j) => ['Planned', 'In progress'].includes(j.status) && (j.team || []).includes(id)), days = [];
    for (let d = t; days.length < (n || 10); d = addDays(d, 1)) { if (FC.isWeekend(d) || X.holiday(d)) continue; const lv = db.find('leaves', (l) => l.empId === id && ['Approved', 'Waiting'].includes(l.status) && l.from <= d && l.to >= d), on = jobs.filter((j) => j.start <= d && j.end >= d); days.push({ d, leave: lv, jobs: on, due: open.filter((k) => k.due === d) }); }
    const away = days.filter((d) => d.leave).length, booked = days.filter((d) => !d.leave && d.jobs.length).length, free = days.filter((d) => !d.leave && !d.jobs.length).length, due = open.filter((k) => k.due && k.due <= days[days.length - 1].d).length;
    const state = days[0].leave && days[0].leave.status === 'Approved' ? 'Away today' : late.length >= 3 || due >= 8 ? 'Too much' : !free || due >= 5 ? 'Busy' : free >= days.length * 0.5 && due <= 3 ? 'Free' : 'Busy';
    return { open, late, days, away, booked, free, due, state, next: (days.find((d) => !d.leave && !d.jobs.length) || {}).d || '' };
  };

  /* ---------- assets: value today in a straight line, and when to start a renewal ---------- */
  X.assetValue = (a) => { const months = Math.max(1, (a.life || 5) * 12), rest = a.residual || 0, on = a.date || today(), age = Math.max(0, (+today().slice(0, 4) - +on.slice(0, 4)) * 12 + +today().slice(5, 7) - +on.slice(5, 7) - (today().slice(8) < on.slice(8) ? 1 : 0)), monthly = r2(((a.cost || 0) - rest) / months), now = ['Sold', 'Disposed', 'Missing'].includes(a.status) ? 0 : Math.max(rest, r2((a.cost || 0) - monthly * age)); return { now, monthly: age >= months ? 0 : monthly, age, months, used: a.cost ? 1 - now / a.cost : 0 }; };
  // days needed to renew, by the name of the thing; the company can keep its own number on the record (r.lead)
  // the days themselves are in X.LEAD, under "renewals and deadlines" below
  X.startBy = (r) => { const lead = r.lead || X.leadOf(X.LEAD[r.name] != null ? r.name : X.renewType(r.name)), date = addDays(r.date, -lead); return { lead, date, state: r.date < today() ? 'Overdue' : date <= today() ? 'Start now' : 'Valid' }; };

  /* ---------- people ---------- */
  X.staff = () => db.where('employees', (e) => e.status !== 'Left');
  X.holiday = (d) => (db.settings().holidays || []).find((x) => x.date === d) || null;
  X.workdays = (a, b) => { let n = 0; for (let d = a; d <= b; d = addDays(d, 1)) if (!FC.isWeekend(d) && !X.holiday(d)) n++; return n; };
  /* Employment Act minimums by years of service: annual 8 / 12 / 16, sick 14 / 18 / 22 (the company may give more) */
  X.service = (e, on) => { const t = on || today(); if (!e.joined || e.joined > t) return 0; let y = 0; while (addMonths(e.joined, (y + 1) * 12) <= t) y++; return y + diff(addMonths(e.joined, y * 12), t) / 366; };      // whole years turn on the anniversary itself
  X.LEAVE = { annual: 'Annual leave', sick: 'Sick leave', emergency: 'Emergency leave', hospital: 'Hospitalisation', maternity: 'Maternity leave', paternity: 'Paternity leave', unpaid: 'Unpaid leave', replacement: 'Replacement leave' };
  X.entitled = (e, type, on) => { const y = X.service(e, on), s = db.settings().leave || {}; if (type === 'annual') { const legal = y >= 5 ? 16 : y >= 2 ? 12 : 8; return Math.max(legal, e.annual || s.annual || 0); } if (type === 'sick') return y >= 5 ? 22 : y >= 2 ? 18 : 14; if (type === 'hospital') return 60; if (type === 'maternity') return 98; if (type === 'paternity') return 7; return 0; };
  // the days of one leave that fall in one year: leave over New Year counts partly in each
  X.leaveIn = (l, yr) => (l.from.slice(0, 4) === l.to.slice(0, 4) ? (l.from.slice(0, 4) === yr ? l.days : 0) : X.leaveDays(l.type, l.from < `${yr}-01-01` ? `${yr}-01-01` : l.from, l.to > `${yr}-12-31` ? `${yr}-12-31` : l.to));
  X.leaveUsed = (id, type, year) => sum(db.where('leaves', (l) => l.empId === id && l.type === type && l.status === 'Approved'), (l) => X.leaveIn(l, year || today().slice(0, 4)));
  X.leavePending = (id, type, year) => sum(db.where('leaves', (l) => l.empId === id && l.type === type && l.status === 'Waiting'), (l) => X.leaveIn(l, year || today().slice(0, 4)));
  /* emergency leave comes off annual leave. Days brought from last year are used first and only until the company's date (31 March): after it, what is left of them is gone (lost) */
  // year: left out = this year. For next year: what may be carried over, and the entitlement on 1 January
  // the days brought into a year: typed for one year (carryYr), worked out from the days left for every year after it
  X.carryIn = (e, yr) => { const from = String(e.carryYr || today().slice(0, 4)), max = (db.settings().leave || {}).carry; return yr === from ? e.carry || 0 : yr < from ? 0 : Math.min(Math.max(0, X.leaveLeft(e, 'annual', String(yr - 1)).left), max == null ? 5 : max); };
  X.leaveLeft = (e, type, year) => {
    const now = today().slice(0, 4), yr = year || now, s = db.settings().leave || {}, t = type === 'emergency' ? 'annual' : type, kinds = t === 'annual' ? ['annual', 'emergency'] : [t], until = `${yr}-${s.carryUntil || '03-31'}`, jy = e.joined.slice(0, 4);
    const had = t !== 'annual' ? 0 : X.carryIn(e, yr), early = had ? sum(db.where('leaves', (l) => l.empId === e.id && kinds.includes(l.type) && l.status === 'Approved' && l.from <= until), (l) => X.leaveIn(l, yr)) : 0, carry = today() > until ? Math.min(had, early) : had;
    const ent = X.entitled(e, t, yr > now ? `${yr}-01-01` : yr < now ? `${yr}-12-31` : ''), base = t !== 'annual' || jy < yr ? ent : jy > yr ? 0 : Math.round((ent * (12 - +e.joined.slice(5, 7) + 1)) / 12), full = r2(base + carry), used = sum(kinds, (k) => X.leaveUsed(e.id, k, yr)), wait = sum(kinds, (k) => X.leavePending(e.id, k, yr));
    return { full, base, carry, had, lost: r2(had - carry), until, used, wait, left: r2(full - used - wait) };
  };
  X.away = (d) => db.where('leaves', (l) => l.status === 'Approved' && l.from <= d && l.to >= d);
  // who in the same team is already away, and which jobs need this person on those days
  X.clash = (empId, from, to, skip) => {
    const me = db.get('employees', empId); if (!me) return { team: [], jobs: [] };
    const team = db.where('leaves', (l) => l.id !== skip && l.empId !== empId && l.status !== 'Rejected' && l.status !== 'Cancelled' && l.from <= to && l.to >= from && (db.get('employees', l.empId) || {}).team === me.team);
    const jobs = db.where('projects', (j) => j.status !== 'Done' && (j.team || []).includes(empId) && j.start <= to && j.end >= from);
    return { team, jobs };
  };
  // everybody below a person, at any depth
  X.reports = (id) => { const out = []; const walk = (m) => X.staff().forEach((e) => { if (e.managerId === m && e.id !== id && !out.includes(e.id)) { out.push(e.id); walk(e.id); } }); walk(id); return out; };
  // maternity and paternity leave run through weekends and holidays; the others count working days only
  X.leaveDays = (type, from, to, half) => (!from || !to || to < from ? 0 : half ? (X.workdays(from, from) ? 0.5 : 0) : ['maternity', 'paternity'].includes(type) ? diff(from, to) + 1 : X.workdays(from, to));
  /* everything worth knowing before a leave request is sent or approved. l: { id, type, from, to, half, worked } */
  X.leaveCheck = (empId, l) => {
    const e = db.get('employees', empId), s = db.settings().leave || {}, days = X.leaveDays(l.type, l.from, l.to, l.half), off = []; let rest = 0;
    for (let d = l.from; d && d <= l.to && off.length < 40; d = addDays(d, 1)) { const hol = X.holiday(d); if (hol && !FC.isWeekend(d)) off.push(hol); else if (FC.isWeekend(d)) rest++; }
    const kept = db.get('leaves', l.id), mine = db.where('leaves', (x) => x.empId === empId && x.id !== l.id && ['Waiting', 'Approved'].includes(x.status) && x.from <= l.to && x.to >= l.from), c = X.clash(empId, l.from, l.to, l.id), y1 = (l.from || today()).slice(0, 4), y2 = (l.to || l.from || today()).slice(0, 4), counts = ['annual', 'emergency', 'sick', 'hospital', 'paternity', 'maternity'].includes(l.type) && y1 >= today().slice(0, 4);
    // the balance of the year the days fall in, without this request itself (it may already be in it); over New Year each year pays for its own days
    const room = (y) => r2(X.leaveLeft(e, l.type, y).left + (kept && ['Waiting', 'Approved'].includes(kept.status) ? X.leaveIn(kept, y) : 0)), part = (y) => (y1 === y2 ? days : X.leaveIn(l, y)), now = counts ? room(y1) : null, then = counts && y2 > y1 ? r2(room(y2) - part(y2)) : 0, after = counts ? Math.min(r2(now - part(y1)), then < 0 ? then : Infinity) : null;
    const max = (s.maxAway || {})[e.team] || 0; let most = 0; if (max) for (let d = l.from; d <= l.to; d = addDays(d, 1)) if (!FC.isWeekend(d)) most = Math.max(most, c.team.filter((x) => x.from <= d && x.to >= d).length);
    const need = s.notice == null ? 3 : s.notice, short = l.type === 'annual' && l.from && X.workdays(today(), addDays(l.from, -1)) < need;
    return { e, days, off, rest, mine, clash: c, left: now, after, max, over: max > 0 && most + 1 > max, most, short, need, free: c.jobs.length ? X.freeInstead(e, l.from, l.to) : [], again: l.type === 'replacement' && l.worked ? db.find('leaves', (x) => x.empId === empId && x.id !== l.id && x.type === 'replacement' && x.worked === l.worked && ['Waiting', 'Approved'].includes(x.status)) : null, worked: l.type === 'replacement' && l.worked ? db.find('attendance', (a) => a.empId === empId && a.date === l.worked) : null };
  };
  // same team, not away and not booked on a job in those days
  X.freeInstead = (e, from, to) => X.staff().filter((z) => z.team === e.team && z.id !== e.id && z.joined <= from && !X.clash(z.id, from, to).jobs.length && !db.where('leaves', (y) => y.empId === z.id && ['Waiting', 'Approved'].includes(y.status) && y.from <= to && y.to >= from).length);
  // the first stretch of n working days when no job needs this person and nobody in the team is away
  X.clearDates = (empId, n, from, skip) => { for (let a = from || addDays(today(), 1), k = 0; k < 120; k++, a = addDays(a, 1)) { if (!X.workdays(a, a)) continue; let b = a, left = Math.ceil(n || 1) - 1; while (left > 0) { b = addDays(b, 1); if (X.workdays(b, b)) left--; } const c = X.clash(empId, a, b, skip); if (!c.jobs.length && !c.team.length && !db.where('leaves', (y) => y.empId === empId && y.id !== skip && ['Waiting', 'Approved'].includes(y.status) && y.from <= b && y.to >= a).length) return { from: a, to: b }; } return null; };
  // at the end of the year only some days may be carried over: the rest is lost
  X.leaveLoss = (e) => { const s = db.settings().leave || {}, a = X.leaveLeft(e, 'annual'), keep = Math.min(Math.max(0, a.left), s.carry == null ? 5 : s.carry); return { left: a.left, keep, lose: r2(Math.max(0, a.left - keep)) }; };
  // when the legal minimum goes above what the person gets now: { date, days }
  X.nextLeave = (e) => [[2, 12], [5, 16]].map(([y, days]) => ({ date: addMonths(e.joined, y * 12), days })).find((x) => x.date > today() && x.days > X.entitled(e, 'annual')) || null;

  /* ---------- attendance: the time is always kept; the checks only add a colour ---------- */
  X.hours = () => Object.assign({ start: '09:00', end: '18:00', grace: 15, otFrom: 60 }, db.settings().hours);
  const mins = (t) => (t ? +t.slice(0, 2) * 60 + +t.slice(3, 5) : null);
  X.clocks = (e) => e.role !== 'owner';                // directors don't clock in
  X.punches = (from, to) => { const m = new Map(); db.all('attendance').forEach((a) => { if (a.date >= from && a.date <= to) m.set(a.empId + a.date, a); }); return m; };
  X.day = (e, d, ix) => {                             // one person, one day
    const r = ix ? ix.get(e.id + d) : db.find('attendance', (a) => a.empId === e.id && a.date === d), w = X.hours(), leave = db.find('leaves', (l) => l.empId === e.id && l.status === 'Approved' && l.from <= d && l.to >= d), hol = X.holiday(d), rest = FC.isWeekend(d), off = rest || !!hol, o = { d, rec: r || null, leave, hol, rest, late: 0, worked: 0, ot: 0, check: '' };
    if (r && r.in) {
      if (!off && !(leave && leave.half === 'am')) o.late = Math.max(0, mins(r.in) - mins(w.start)); if (o.late <= w.grace) o.late = 0;
      if (r.out) { const t = Math.max(0, mins(r.out) - mins(r.in)); o.worked = r2((t > 300 ? t - 60 : t) / 60); const x = off ? o.worked * 60 : mins(r.out) - Math.max(mins(w.end), mins(r.in)); if (!e.lead && X.clocks(e) && x >= w.otFrom) o.ot = Math.floor(x / 30) / 2; }
      o.check = r.okBy ? '' : r.fix && r.fix.status === 'Waiting' ? 'fix' : r.weak ? 'weak' : r.far ? 'far' : '';
      o.noOut = !r.out && d < today();
      o.state = o.late ? 'Late' : 'Present';
    } else if (r && r.fix && r.fix.status === 'Waiting') { o.check = 'fix'; o.state = 'No record'; } else o.state = e.joined > d ? 'Not joined' : leave ? 'On leave' : hol ? 'Public holiday' : rest ? 'Rest day' : d === today() ? 'Not in yet' : d > today() ? '' : 'No record';
    o.otOk = r && r.ot ? r.ot.h : null; o.otWait = o.ot > 0 && !(r && r.ot) ? o.ot : 0;
    return o;
  };
  X.today = () => { const t = today(), ix = X.punches(t, t), l = X.staff().filter((e) => e.joined <= t).map((e) => ({ e, x: X.day(e, t, ix) })), c = l.filter((z) => X.clocks(z.e)); return { work: X.workdays(t, t) > 0, all: l, clock: c, in: c.filter((z) => z.x.rec && z.x.rec.in), late: c.filter((z) => z.x.late), away: l.filter((z) => z.x.leave && !(z.x.rec && z.x.rec.in)), notyet: c.filter((z) => z.x.state === 'Not in yet'), check: c.filter((z) => z.x.check) }; };
  // one person's month: days, hours and overtime; used by the month view, the export and payroll
  X.month = (e, month, ix) => { const a = month + '-01', b = [monthEnd(a), today()].sort()[0], m = ix || X.punches(a, b), days = []; for (let d = a; d <= b; d = addDays(d, 1)) days.push(X.day(e, d, m)); const n = (f) => days.filter(f).length; return { days, present: n((x) => x.rec && x.rec.in), late: n((x) => x.late), away: n((x) => x.state === 'On leave'), none: n((x) => x.state === 'No record'), noOut: n((x) => x.noOut), worked: r2(sum(days, (x) => x.worked)), ot: r2(sum(days, (x) => x.otOk || 0)), otWait: r2(sum(days, (x) => x.otWait)) }; };
  // confirmed hours only: what payroll may pay. ot = normal days, and the first of two days off; rest = the legal rest day (Sunday, s.59) and holiday = public holidays, one number for each day worked: they are paid by the day
  X.payHours = (month) => { const ix = X.punches(month + '-01', monthEnd(month + '-01')), o = { ot: {}, rest: {}, holiday: {} }; db.where('employees', (e) => e.status !== 'Left' || (e.left || '') >= month + '-01').forEach((e) => X.month(e, month, ix).days.forEach((x) => { if (!x.otOk) return; const k = FC.dow(x.d) === 0 ? 'rest' : x.hol ? 'holiday' : 'ot'; if (k === 'ot') o.ot[e.id] = r2((o.ot[e.id] || 0) + x.otOk); else (o[k][e.id] = o[k][e.id] || []).push(x.otOk); })); return o; };
  X.otHours = (month) => X.payHours(month).ot;
  X.metres = (a, b) => { const R = 6371000, k = Math.PI / 180, x = (b.lng - a.lng) * k * Math.cos(((a.lat + b.lat) / 2) * k), y = (b.lat - a.lat) * k; return Math.round(Math.sqrt(x * x + y * y) * R); };
  X.placeOf = (p) => { const l = (db.settings().places || []).filter((x) => x.lat != null && x.lng != null).map((x) => ({ x, m: X.metres(p, x) })).sort(FC.by((y) => y.m)); if (!l.length) return null; return { name: l[0].x.name, m: l[0].m, ok: l[0].m <= (l[0].x.radius || 200) + Math.min(p.acc || 0, 150) }; };

  /* ---------- an employee's record: what is missing, and what that stops ---------- */
  X.missing = (e) => { const f = e.citizen !== 'MY', o = [], add = (k, name, stops, tone) => { if (!e[k]) o.push({ k, name, stops, tone: tone || 'wait' }); }; add('bank', 'Bank account', 'Salary can\'t be paid', 'bad'); if (f) { add('passport', 'Passport number', 'SOCSO and the bank need it', 'bad'); add('permit', 'Work permit', 'May not work without one', 'bad'); } else add('ic', 'IC number', 'SOCSO and EIS can\'t be sent', 'bad'); add('epf', 'EPF number', 'The EPF file is not complete'); add('tax', 'Tax number', 'PCB can\'t be reported'); add('dob', 'Date of birth', 'EPF and SOCSO depend on age'); add('phone', 'Mobile number', 'No payslip or leave message on the phone'); return o; };
  // notice in weeks when the contract says nothing (Employment Act s.12)
  X.noticeWeeks = (e, on) => { const y = X.service(e, on); return y >= 5 ? 8 : y >= 2 ? 6 : 4; };
  /* last pay before EPF, SOCSO, EIS and PCB: part-month pay by calendar days (s.18A), unused annual leave by months worked this year at monthly pay / 26, approved claims */
  X.finalPay = (e, last) => { const ms = monthStart(last), n = +monthEnd(last).slice(8), part = e.joined > ms ? diff(e.joined, last) + 1 : +last.slice(8), k = part / n, yr = last.slice(0, 4), from = e.joined > `${yr}-01-01` ? e.joined : `${yr}-01-01`; let m = 0; while (addMonths(from, m + 1) <= addDays(last, 1)) m++; const a = X.leaveLeft(e, 'annual', yr), earned = Math.round((X.entitled(e, 'annual', last) * m) / 12), used = sum(db.where('leaves', (l) => l.empId === e.id && ['annual', 'emergency'].includes(l.type) && l.status === 'Approved' && l.from <= last), (l) => X.leaveIn(l.to > last ? Object.assign({}, l, { to: last, days: X.leaveDays(l.type, l.from, last) }) : l, yr)), unused = r2(Math.max(0, earned + a.carry - used)), claims = r2(sum(db.where('claims', (c) => c.empId === e.id && c.status === 'Approved'), X.claimTotal)); const pay = FC.pay.wages(Object.assign({}, e, { lastDay: last, left: last }), last.slice(0, 7)).basic, allow = r2((e.allow || 0) * k), leave = r2((unused * (e.salary || 0)) / 26); return { part, n, pay, allow, months: m, earned, used, unused, leave, claims, total: r2(pay + allow + leave + claims) }; };

  /* ---------- claims: the checks a careful accountant does by hand ---------- */
  X.claimTotal = (c) => r2(sum(c.lines, (l) => l.amount));
  /* the same receipt in an earlier claim, or earlier in this one: same number and amount; without a number, same shop, day and amount. A pair somebody compared and found different stays quiet (notDup) */
  X.claimTwin = (c, l) => {
    if (l.notDup) return null; const key = (x) => FC.norm(x.receipt || '').replace(/\W/g, ''), rank = (x) => (x.date || '9999') + (x.no || '~');
    const same = (m) => Math.abs(m.amount - l.amount) < 0.005 && (key(l) ? key(l) === key(m) : m.date === l.date && FC.norm(m.shop) === FC.norm(l.shop)), own = c.lines.slice(0, Math.max(0, c.lines.indexOf(l))).find(same); if (own) return { o: c, m: own };
    for (const o of db.all('claims')) { if (o.id === c.id || o.status === 'Rejected' || o.status === 'Draft' || (c.id && db.get('claims', c.id) && c.status !== 'Draft' && rank(o) > rank(c))) continue; const m = o.lines.find(same); if (m) return { o, m }; } return null;
  };
  // the approved or waiting payroll that already carries this claim: it must not be paid a second time
  X.claimRun = (c) => db.find('payruns', (r) => ['Waiting approval', 'Approved'].includes(r.status) && ((r.inputs || {}).claimIds || []).includes(c.id));
  /* when the money comes: with the salary of the month it is approved in, if approved by the cut-off day (Admin: settings.claims.cutoff, 20 if not set), else a month later */
  X.claimPay = (c) => { if (c.status === 'Paid') return c.paidOn || c.date; const run = X.claimRun(c); if (run) return run.date; const on = c.approvedOn && c.status === 'Approved' ? c.approvedOn : today(), cut = (db.settings().claims || {}).cutoff || 20; let m = monthStart(on); if (+on.slice(8) > cut) m = addMonths(m, 1); for (let i = 0; i < 12 && (X.payDay(m) < today() || db.find('payruns', (r) => r.month === monthOf(m) && r.status !== 'Draft')); i++) m = addMonths(m, 1); return X.payDay(m); };
  X.claimSplit = (claims, f) => { const g = FC.group(claims.flatMap((c) => c.lines.map((l) => ({ c, l }))), f); return Object.keys(g).map((k) => ({ k, n: g[k].length, value: r2(sum(g[k], (x) => x.l.amount)) })).sort(FC.by((x) => x.value, -1)); };
  X.claimChecks = (c) => {
    const s = db.settings().claims || {}, out = [], months = s.months || 2;
    c.lines.forEach((l) => {
      const hit = X.claimTwin(c, l);
      if (hit) out.push({ tone: 'bad', lineId: l.id, kind: 'dup', text: hit.o === c ? T('{shop} {amt}: the same receipt is in this claim twice', { shop: l.shop, amt: FC.rm(l.amount) }) : T('{shop} {amt}: already claimed in {no} by {who}', { shop: l.shop, amt: FC.rm(l.amount), no: hit.o.no, who: FC.emp(hit.o.empId) }) });
      const lim = (s.limits || {})[l.cat]; if (lim && l.amount > lim) out.push({ tone: 'wait', lineId: l.id, kind: 'limit', text: T('{cat} {amt} is above the {lim} limit', { cat: T(l.cat), amt: FC.rm(l.amount), lim: FC.rm0(lim) }) });
      if (l.date < monthStart(addMonths(c.date || today(), -months))) out.push({ tone: 'wait', lineId: l.id, kind: 'old', text: T('{shop}: receipt from {d} is older than the {n}-month rule', { shop: l.shop, d: FC.fDate(l.date), n: months }) });
      if (l.date > today()) out.push({ tone: 'bad', lineId: l.id, kind: 'future', text: T('{shop}: the date is in the future', { shop: l.shop }) });
      const lv = c.empId && l.date && db.find('leaves', (v) => v.empId === c.empId && v.status === 'Approved' && !v.half && v.from <= l.date && v.to >= l.date); if (lv) out.push({ tone: 'wait', lineId: l.id, kind: 'leave', text: T('{shop}: {who} was on leave on {d}', { shop: l.shop, who: FC.empFirst(c.empId), d: FC.fShort(l.date) }) });
      if (!l.receipt && !l.img && l.cat !== 'Mileage' && l.amount >= (s.noReceipt == null ? 20 : s.noReceipt)) out.push({ tone: 'wait', lineId: l.id, kind: 'none', text: T('{shop} {amt}: no receipt attached', { shop: l.shop, amt: FC.rm(l.amount) }) });
    });
    return out;
  };

  /* ---------- payroll: what goes into a run, taken from the records (the arithmetic itself is FC.pay) ---------- */
  X.payPrev = (month) => db.where('payruns', (r) => r.status === 'Paid' && r.month < month).sort(FC.by((r) => r.month, -1))[0] || null;
  X.nextPayDay = () => (X.payDay(today()) >= today() && !db.find('payruns', (r) => r.month === monthOf(today()) && r.status === 'Paid') ? X.payDay(today()) : X.payDay(addMonths(monthStart(today()), 1)));      // a month that is already paid is not the next one
  X.payUnpaid = (month) => { const a = month + '-01', b = monthEnd(a), o = {}; db.where('leaves', (l) => l.type === 'unpaid' && l.status === 'Approved' && l.from <= b && l.to >= a).forEach((l) => { const n = X.leaveDays('unpaid', l.from < a ? a : l.from, l.to > b ? b : l.to, l.half); if (n) o[l.empId] = r2((o[l.empId] || 0) + n); }); return o; };
  // unpaid leave of the month before that its payroll never took off (approved late, or forgotten)
  X.payMissed = (month) => { const pm = monthOf(addMonths(month + '-01', -1)), run = db.find('payruns', (r) => r.month === pm && r.status === 'Paid'), o = {}; if (run) { const d = X.payUnpaid(pm); const late = (run.inputs || {}).late || {}; Object.keys(d).forEach((id) => { const row = run.rows.find((r) => r.id === id), own = row ? r2(row.unpaidD - (late[id] || 0)) : 0; /* its own days, not those it took for the month before it */ if (row && d[id] > own) o[id] = r2(d[id] - own); }); } return o; };
  // unpaid leave that the payroll of the month before took off, and that was taken back since
  X.payBack = (month) => { const pm = monthOf(addMonths(month + '-01', -1)), run = db.find('payruns', (r) => r.month === pm && r.status === 'Paid'), o = {}; if (!run) return o; const d = X.payUnpaid(pm), late = (run.inputs || {}).late || {}; run.rows.forEach((r) => { const own = r2((r.unpaidD || 0) - (late[r.id] || 0)), n = r2(own - (d[r.id] || 0)); if (own > 0 && n > 0) o[r.id] = { days: n, sum: r2(((r.unpaid - (r.lateSum || 0)) * n) / own) }; }); return o; };
  /* o = what people typed: { otSet: { id: hours }, restSet and holidaySet: { id: [hours of each day] } (they replace what Attendance says for that person), bonus, comm, deduct, late: { id: days }, why: { id: { bonus, comm, deduct, leave } }, skip: [claim ids paid another way] }. Overtime, unpaid leave and claims come from the records */
  X.payDraft = (month, o) => {
    const p = Object.assign({ bonus: {}, comm: {}, deduct: {}, late: {}, why: {}, skip: [] }, o), e1 = monthEnd(month + '-01'), claims = db.where('claims', (c) => c.status === 'Approved' && !p.skip.includes(c.id) && !db.find('payruns', (r) => r.month !== month && ['Waiting approval', 'Approved'].includes(r.status) && ((r.inputs || {}).claimIds || []).includes(c.id)));
    { const now = X.payMissed(month), l = {}; Object.keys(p.late).forEach((id) => { if (p.late[id] && now[id]) l[id] = now[id]; }); p.late = l; }      // "take it off now" follows the records: one more late day, or a leave taken back
    const hrs = X.payHours(month), dayList = (k) => { const l = Object.assign({}, hrs[k], p[k + 'Set']); Object.keys(l).forEach((id) => { if (!l[id].length) delete l[id]; }); return l; }, rest = p.rest || dayList('rest'), holiday = p.holiday || dayList('holiday'), ot = p.ot || Object.assign({}, hrs.ot, p.otSet), unpaid = X.payUnpaid(month), refund = p.refund || {}; if (!p.refund) claims.forEach((c) => { refund[c.empId] = r2((refund[c.empId] || 0) + X.claimTotal(c)); }); Object.keys(p.late).forEach((id) => { unpaid[id] = r2((unpaid[id] || 0) + p.late[id]); });
    const run = FC.pay.build(month, db.where('employees', (e) => e.joined <= e1 && (e.salary || 0) > 0 && !(e.lastDay && e.lastDay < month + '-01')), Object.assign({}, p, { ot, rest, holiday, unpaid, refund })); run.rows.forEach((r) => { const w = Object.assign({}, p.why[r.id], p.late[r.id] ? { late: p.late[r.id] } : null); if (Object.keys(w).length) r.why = w; });
    return { rows: run.rows, sum: run.sum, inputs: Object.assign({}, p, { ot, rest, holiday, unpaid, refund, claimIds: p.refund ? [] : claims.filter((c) => run.rows.some((r) => r.id === c.empId)).map((c) => c.id) }) };
  };
  // EPF, SOCSO, EIS and PCB go out by the 15th of the next month; a 15th that is a weekend or holiday means paying earlier
  X.statutory = (run) => { let d = addMonths(run.month + '-01', 1).slice(0, 8) + '15'; while (FC.isWeekend(d) || X.holiday(d)) d = addDays(d, -1); const p = db.find('payments', (y) => y.kind === 'statutory' && y.ref === run.id); return { due: d, paid: p ? p.date : '', amount: run.sum.statutory }; };
  // the same pay taxed by this year's and next year's table, month one of both (the 2027 table is already published by LHDN)
  X.taxNext = (e0) => { const e = Object.assign({}, e0, { joined: '', lastDay: '', pays: null, raise: null }), now = FC.pay.person(e, '2026-01', {}).pcb, next = FC.pay.person(e, '2027-01', {}).pcb; return { now, next, less: r2(now - next) }; };
  X.bankParts = (e) => { const m = /^(\D*?)\s*([\d\s-]{5,})$/.exec((e.bank || '').trim()); return { bank: m ? m[1].trim() : e.bank || '', acc: m ? m[2].replace(/\D/g, '') : '' }; };

  /* ---------- cash ---------- */
  X.cash = () => r2(sum(db.all('accounts'), (a) => X.accBalance(a)));
  X.accBalance = (a, on) => r2((a.open || 0) + sum(db.where('payments', (p) => p.accId === a.id && (!on || p.date <= on)), (p) => (p.dir === 'in' ? p.amount : -p.amount)));
  X.cashOn = (d) => { const p = (db.settings().past || []).find((x) => x.cash != null && monthEnd(x.m + '-01') === d); return p ? p.cash : r2(sum(db.all('accounts'), (a) => X.accBalance(a, d))); };
  X.flow = (from, to) => { const l = db.where('payments', (p) => p.date >= from && p.date <= to && p.kind !== 'transfer'), old = X.past(from, to); return { in: r2(sum(l.filter((p) => p.dir === 'in'), (p) => p.amount) + sum(old, (p) => p.in)), out: r2(sum(l.filter((p) => p.dir === 'out'), (p) => p.amount) + sum(old, (p) => p.out)) }; };
  /* goods an invoice takes out of the store when it is sent: [{ p, qty, have, short }]. Only a sale of goods by itself: a job takes its own goods, a service has none, and what was taken once is not taken again */
  X.invoiceGoods = (inv) => { if (inv.projId || inv.stage || inv.credit || inv.out || (inv.quoteId && ((db.get('quotes', inv.quoteId) || {}).projId || db.find('projects', (j) => j.quoteId === inv.quoteId)))) return []; const g = FC.group((inv.items || []).filter((l) => +l.qty > 0 && (db.get('products', l.pid) || {}).kind === 'goods'), (l) => l.pid); return Object.keys(g).map((pid) => { const p = db.get('products', pid), qty = r2(sum(g[pid], (l) => +l.qty)), have = X.onHand(p); return { p, qty, have, short: r2(Math.max(0, qty - Math.max(0, have))) }; }); };
  /* the day an invoice will probably be paid: a promise if there is one, else the due date plus the customer's own habit. If that day has already gone, "today" would make tomorrow
     look rich: the customer's past delays that were longer than this one are used instead; with none, it is left out of the safe figure (null). */
  const nextWork = (d) => { let x = d; while (FC.isWeekend(x) || X.holiday(x)) x = addDays(x, 1); return x; };
  const byHabit = (inv, extra) => {
    const h = X.habit(inv.cusId), late = X.daysLate(inv), t = today(); if (h.stopped) return null;
    const d = addDays(inv.due, Math.max(0, h.usual)); if (d > t) return nextWork(addDays(d, extra || 0));
    const longer = h.lates.filter((x) => x > late).sort((a, b) => a - b); if (longer.length) return nextWork(addDays(inv.due, longer[Math.floor((longer.length - 1) / 2)] + (extra || 0)));
    return late > 60 ? null : nextWork(addDays(t, 14 + (extra || 0)));
  };
  /* what a customer promised on one invoice, and how it stands today. invoice.promise = { date, at, by, who, amount (not there: all of it), base: the money that had come when they promised, set: the same on every invoice of one promise (judged together: the money may land on any of them),
     also: { id: the money that had come } of the invoices it was made for but is too small to reach: money that lands there counts as well, plan: months, parts: [{ date, amount }] of a plan, old: the promises before it that were not kept }.
     state: kept (the money since then covers it) | broken (a day went by without the money for it) | today | open. left: what is still to come, soonest first. date and amount: the next one; broken: the first missed day and all that was missed */
  X.together = (inv) => { const s = inv.promise && inv.promise.set; return s ? db.where('invoices', (i) => !!i.promise && i.promise.set === s).sort(FC.by((i) => i.due)) : [inv]; };
  X.promised = (inv) => {
    const p = inv.promise, t = today(); if (!p) return null; const bal = X.balance(inv), before = (p.old || []).length, plan = p.parts ? (p.plan == null ? p.parts.length : p.plan) : 0, all = X.together(inv), came = (i) => (i.promise.base == null ? 0 : Math.max(0, r2(X.got(i) - i.promise.base))); const also = Object.assign({}, ...all.map((i) => i.promise.also)); let got = r2(sum(all, came) + sum(Object.keys(also).map((id) => db.get('invoices', id)).filter(Boolean), (j) => Math.max(0, r2(X.got(j) - also[j.id]))));
    /* the money pays the soonest dates first; what is still to come goes over the open invoices, the oldest first. More promised on an invoice than is still owed on it (a credit note since): the last dates get smaller */
    const want = (i) => i.promise.parts || [{ date: i.promise.date, amount: i.promise.amount == null ? r2(X.balance(i) + came(i)) : i.promise.amount }], dates = all.flatMap(want).map((x) => Object.assign({}, x)).sort(FC.by((x) => x.date)); let over = r2(sum(all, (i) => Math.max(0, r2(sum(want(i), (x) => x.amount) - X.balance(i) - came(i)))));
    for (let k = dates.length - 1; k >= 0 && over > 0.005; k--) { const c = Math.min(over, dates[k].amount); dates[k].amount = r2(dates[k].amount - c); over = r2(over - c); }
    const due = dates.map((x) => { const use = Math.min(got, x.amount); got = r2(got - use); return { date: x.date, amount: r2(x.amount - use) }; }), left = [];
    for (const i of all) { let b = X.balance(i); for (const x of due) { const a = r2(Math.min(b, x.amount)); if (!(a > 0.005)) continue; b = r2(b - a); x.amount = r2(x.amount - a); if (i !== inv) continue; const z = left[left.length - 1]; if (z && z.date === x.date) z.amount = r2(z.amount + a); else left.push({ date: x.date, amount: a }); } if (i === inv) break; }
    const gone = left.filter((x) => x.date < t);
    if (bal <= 0.005 || !left.length) return { state: 'kept', date: p.date, amount: 0, plan, left: [], before };
    return { state: gone.length ? 'broken' : left[0].date === t ? 'today' : 'open', date: left[0].date, amount: gone.length ? r2(sum(gone, (x) => x.amount)) : left[0].amount, plan, left, before };
  };
  const running = (p) => !!p && (p.state === 'open' || p.state === 'today');
  // a payment plan: the same amount each month, the oldest invoice first: [{ i, parts: [{ date, amount }] }]
  X.planParts = (list, start, months) => { const l = list.slice().sort(FC.by((i) => i.due)), n = Math.max(1, months), tot = r2(sum(l, X.balance)), each = r2(tot / n), room = Array.from({ length: n }, (_, k) => (k < n - 1 ? each : r2(tot - each * (n - 1)))); let k = 0; return l.map((i) => { const parts = []; let b = X.balance(i); while (b > 0.005 && k < n) { const a = r2(Math.min(b, room[k])); if (a > 0.005) parts.push({ date: addMonths(start, k), amount: a }); b = r2(b - a); room[k] = r2(room[k] - a); if (room[k] <= 0.005) k++; } return { i, parts }; }); };
  // a plan they agreed counts even for a customer who had stopped paying, as long as it is kept
  X.expected = (inv, extra) => { const p = X.promised(inv); if (inv.dispute || (X.habit(inv.cusId).stopped && !(running(p) && p.plan))) return null; return running(p) ? nextWork(addDays(p.date, extra || 0)) : byHabit(inv, extra); };
  // the same as money: [{ d, amount }]. A plan comes month by month; what a promise does not cover comes at the customer's usual pace, not before it. d null: not counted
  X.comes = (inv, extra) => {
    const p = X.promised(inv), d = X.expected(inv, extra), bal = X.balance(inv); if (!d || !running(p)) return [{ d, amount: bal }];
    const l = p.left.map((x) => ({ d: nextWork(addDays(x.date, extra || 0)), amount: x.amount })), rest = r2(bal - sum(l, (x) => x.amount)), z = l[l.length - 1].d, r = rest > 0.005 ? byHabit(inv, extra) : null; if (rest > 0.005) l.push({ d: r && r < z ? z : r, amount: rest }); return l;
  };
  /* 13 weeks ahead. Only what is known: invoices sent (at each customer's habit), stage billing on won projects, usual counter sales, bills, orders on the way, pay, statutory, rent.
     what: { late: extra days customers take, skip: [customer ids who don't pay], hire: RM a month, buy: RM one time, stretch: days later we pay suppliers } */
  X.forecast = (weeks, what) => {
    const w = what || {}, n = weeks || 13, start = FC.weekStart(today()), rows = Array.from({ length: n }, (_, i) => ({ from: addDays(start, i * 7), to: addDays(start, i * 7 + 6), in: 0, out: 0, items: [] }));
    const on = w.on || {}, split = w.split || {}, put = (d, dir, amount, name, go, ref) => { const i = Math.floor(diff(start, d < today() ? today() : d) / 7); if (i < 0 || i >= n || amount <= 0) return; rows[i][dir] += amount; rows[i].items.push({ d, dir, amount: r2(amount), name, go, ref }); };      // ref: [collection, id], so a screen can open what is behind the line
    const left = [], skip = new Set(w.skip || []), pot = {}, less = (cid, a) => { if (pot[cid] == null) pot[cid] = X.advance(cid); const u = Math.min(pot[cid], a); pot[cid] = r2(pot[cid] - u); return r2(a - u); };      // less: what is kept in advance came in already
    X.openInvoices().forEach((i) => { const c = db.get('customers', i.cusId), day = skip.has(i.cusId) ? '' : w.due ? (i.due < today() ? addDays(today(), 1) : i.due) : on[i.id]; (day || skip.has(i.cusId) ? [{ d: day, amount: X.balance(i) }] : X.comes(i, w.late)).forEach((x) => { if (!x.d) { left.push({ i, amount: x.amount }); return; } put(x.d, 'in', x.amount, `${c ? c.name : ''} ${i.no}`, i.id, ['invoices', i.id]); }); });
    db.where('invoices', (i) => i.status === 'Draft' && !skip.has(i.cusId)).forEach((i) => { const c = db.get('customers', i.cusId); put(addDays(i.due < today() || !i.stage ? addDays(today(), c ? c.terms : 30) : i.due, w.due ? 0 : Math.max(0, X.habit(i.cusId).usual) + (w.late || 0)), 'in', less(i.cusId, X.invTotal(i)), `${c ? c.name : ''} ${i.no} (${T('draft')})`, i.id, ['invoices', i.id]); });      // drafted, not sent yet
    X.toBill().filter((r) => r.j.status !== 'Cancelled' && !skip.has(r.j.cusId)).forEach(({ j, b, i }) => { const key = j.id + '#' + i, p = split[key], paid = (d) => addDays(d < today() ? today() : d, X.terms(b, 14) + (w.due ? 0 : Math.max(0, X.habit(j.cusId).usual)) + (w.late || 0)), nm = `${j.name}: ${T(b.name)}`, k = X.stageTax(j, b); if (p) put(paid(p.on), 'in', p.amount * k, nm, '', ['projects', j.id]); put(paid(b.when), 'in', less(j.cusId, (b.amount - (p ? p.amount : 0)) * k), nm, '', ['projects', j.id]); });
    { const p = X.sstPeriod(today()); [X.sstPeriod(addDays(p.from, -1)), p].filter((x) => x.due >= today()).forEach((x) => { const v = X.sst(x.from, x.to); put(x.due, 'out', r2(v.got + v.old), T('Service tax')); }); }      // what customers paid on top belongs to Customs
    const s = db.settings(), usual = s.usualSales || 0; for (let i = 1; i < n; i++) put(addDays(rows[i].from, 3), 'in', usual * (1 - Math.min(0.5, (w.late || 0) / 120)), T('Usual counter and service sales'));
    db.where('bills', (b) => X.billBalance(b) > 0.005).forEach((b) => { const p = db.get('suppliers', b.supId); const due = b.payOn || b.due; put(on[b.id] || addDays(due < today() ? today() : due, w.stretch || 0), 'out', X.billBalance(b), `${p ? p.name : ''} ${b.ref}`, '', ['bills', b.id]); });      // payOn: the day somebody chose to pay it
    db.where('orders', (o) => ['Ordered', 'Part received', 'Received'].includes(o.status)).forEach((o) => { const p = db.get('suppliers', o.supId); put(addDays(o.eta || o.date, X.terms(p, 30) + (w.stretch || 0)), 'out', sum(o.items, (l) => Math.max(0, (o.status === 'Received' ? Math.min(l.qty, l.got || 0) : l.qty) - (l.billed || 0)) * l.price), `${p ? p.name : ''} ${o.no}`, '', ['orders', o.id]); });
    // orders about to be made: paid on that supplier's terms. o.items, if given: [{ pid, amount }], what the order is for
    const fresh = (w.orders || []).map((o) => { const p = db.get('suppliers', o.supId) || {}; return { supId: o.supId, items: o.items, left: o.amount, d: addDays(today(), (p.terms ? (p.lead || 7) + p.terms : 1) + (w.stretch || 0)), name: T('New order, {s}', { s: p.name || '' }) }; });
    X.goods().forEach((p) => {      // a job that was just won costs money before it brings any: what it needs and nobody has ordered yet. The part a new order covers belongs to that order, never later than it was planned
      const held = X.reserved(p.id), miss = held ? held - X.onHand(p) - X.incoming(p.id) - X.asked(p.id) : 0; if (!(miss > 0)) return;
      const u = db.get('suppliers', p.supId) || {}, d = addDays(today(), (u.terms ? (p.lead || u.lead || 7) + u.terms : 1) + (w.stretch || 0)); let all = r2(miss * (p.cost || 0));
      fresh.forEach((o) => { const its = o.items ? (o.items.find((l) => l.pid === p.id) || {}).amount || 0 : o.supId === p.supId ? o.left : 0, part = r2(Math.min(all, its, o.left)); if (!(part > 0)) return; all = r2(all - part); o.left = r2(o.left - part); put(o.d < d ? o.d : d, 'out', part, o.name); });
      put(d, 'out', all, T('Goods to order for jobs: {p}', { p: p.name }), '', ['products', p.id]);
    });
    const inRun = new Set(db.where('payruns', (r) => r.status !== 'Paid' && r.sum).flatMap((r) => (r.inputs || {}).claimIds || []));      // these are in that payroll's own figure
    db.where('claims', (c) => (c.status === 'Approved' || c.status === 'Waiting') && !inRun.has(c.id)).forEach((c) => put(X.payDay(today()), 'out', X.claimTotal(c), `${FC.emp(c.empId)} ${c.no}`, '', ['claims', c.id]));
    const pay = X.payrollCost(), usualBuy = s.usualBuy || 0, taxOf = (r) => (r && r.sum ? r.sum.statutory : pay.statutory), inNow = X.recurring(monthOf(today())).filter((x) => x.done).map((x) => x.r);
    db.where('payruns', (r) => r.month < monthOf(today()) && ['Waiting approval', 'Approved'].includes(r.status) && r.sum).forEach((r) => put(today(), 'out', r.sum.net, T('Salaries')));      // an earlier month that was never paid
    db.where('payruns', (r) => r.month < monthOf(addMonths(monthStart(today()), -1)) && r.status === 'Paid' && r.sum && !X.statutory(r).paid).forEach((r) => put(today(), 'out', r.sum.statutory, T('EPF, SOCSO, EIS, PCB')));      // of an earlier month, still not paid
    for (let m = monthStart(today()), k = 0; k < 5; k++, m = addMonths(m, 1)) {
      const pd = X.payDay(m), run = db.find('payruns', (r) => r.month === monthOf(m)); if (run ? run.status !== 'Paid' : pd >= today() || db.all('payruns').length) put(pd, 'out', (run && run.sum ? run.sum.net : pay.net) + (k || pd > today() ? (w.hire || 0) * 0.89 : 0), T('Salaries'));
      const st = m.slice(0, 8) + '15', was = db.find('payruns', (r) => r.month === monthOf(addMonths(m, -1))); if ((st >= today() || (was && was.status === 'Paid')) && !(was && X.statutory(was).paid)) put(st < today() ? today() : st, 'out', taxOf(was) + (k > 0 ? (w.hire || 0) * 0.27 : 0), T('EPF, SOCSO, EIS, PCB'));
      (s.recurring || []).forEach((r) => { const d = m.slice(0, 8) + FC.pad(Math.min(r.day, +monthEnd(m).slice(8))); if (d >= today() && !(k === 0 && inNow.includes(r))) put(d, 'out', r.amount, r.name); });
    }
    let ahead = 0; for (let i = 0; i < n; i++) { ahead += sum(fresh.filter((o) => o.d >= rows[i].from && o.d <= rows[i].to), (o) => o.left); if (i < 3) continue; const used = Math.min(ahead, usualBuy); ahead -= used; put(addDays(rows[i].from, 4), 'out', usualBuy - used, T('Usual stock purchases')); }      // the weekly allowance pays for new orders first, so they are not counted twice: from the week an order is really paid, so no earlier week looks better for it
    if (w.buy) put(addDays(today(), 10), 'out', w.buy, T('One-time purchase'));
    fresh.forEach((o) => put(o.d, 'out', o.left, o.name));
    let bal = X.cash(); rows.forEach((r) => { r.in = r2(r.in); r.out = r2(r.out); r.open = bal; bal = r2(bal + r.in - r.out); r.close = bal; });
    const low = rows.reduce((a, r) => (r.close < a.close ? r : a), rows[0]);
    return { rows, low, left, leftTotal: r2(sum(left, (x) => x.amount)), start: X.cash(), end: bal };
  };
  // the least that should stay in the bank. A company that never chose one has none, so nothing warns about it (the demo starts with 50,000)
  X.floor = () => { const s = db.settings(); return s.cashFloor != null ? s.cashFloor : s.demo ? 50000 : null; };
  X.payDay = (d) => { const s = db.settings(), day = s.payDay || 28, e = monthEnd(d); let x = monthStart(d).slice(0, 8) + FC.pad(Math.min(day, +e.slice(8))); while (FC.isWeekend(x) || X.holiday(x)) x = addDays(x, -1); return x; };
  X.payrollCost = () => { const last = db.all('payruns').slice().sort(FC.by((p) => p.month, -1)).find((p) => p.status === 'Paid') || db.all('payruns')[0]; if (last && last.sum) { const net = r2(last.sum.net - (last.sum.refund || 0)); /* claims paid back with that salary are not pay */ return { net, statutory: last.sum.statutory, total: r2(net + last.sum.statutory) }; } const g = sum(X.staff(), (e) => e.salary || 0); return { net: r2(g * 0.87), statutory: r2(g * 0.28), total: r2(g * 1.15) }; };

  /* ---------- spending ---------- */
  X.spend = (from, to) => {                           // by budget group, from the records themselves
    const m = {}; const put = (k, v) => { m[k] = r2((m[k] || 0) + v); };
    db.where('expenses', (e) => e.date >= from && e.date <= to).forEach((e) => put(e.cat, e.amount));
    db.where('bills', (b) => b.cat && b.status !== 'Cancelled' && b.date >= from && b.date <= to).forEach((b) => put(b.cat, X.totals(b).net));      // a bill marked as a running cost (repairs, electricity), not stock or a job
    db.where('claims', (c) => ['Approved', 'Paid'].includes(c.status) && c.date >= from && c.date <= to).forEach((c) => put('Staff claims', X.claimTotal(c)));
    db.where('payruns', (p) => p.status === 'Paid' && p.month + '-01' >= monthStart(from) && p.month + '-01' <= to).forEach((p) => put('Salaries', p.sum ? p.sum.cost : 0));
    X.past(from, to).forEach((p) => Object.keys(p.spend).forEach((k) => put(k, p.spend[k])));
    return m;
  };
  X.profit = (from, to) => {                           // simple profit and loss before tax: billed work less its cost less running costs. Tax on the profit itself (the CP204 instalments) is not a running cost: it stands apart, as tax
    const inv = db.where('invoices', (i) => i.date >= from && i.date <= to && i.status !== 'Draft' && i.status !== 'Cancelled'), old = X.past(from, to), sales = r2(sum(inv, (i) => X.totals(i).net) + sum(old, (p) => p.sales)), direct = r2(sum(inv, (i) => X.totals(i).cost) + sum(old, (p) => p.direct)), sp = X.spend(from, to), tax = sp['Company tax'] || 0; delete sp['Company tax']; const run = r2(sum(Object.values(sp)));
    return { sales, direct, gross: r2(sales - direct), spend: sp, run, net: r2(sales - direct - run), tax };
  };

  /* ---------- renewals and deadlines: permits, road tax, warranty, documents, official dates ---------- */
  /* when to start: the expiry date less the days the renewal needs. The days are our suggestion (contractor registration: CIDB asks for 120); the company changes them per type or per item.
     Kept on the record itself: renew = { who, lead, state ('In progress' | 'Not renewing'), cost, hist } (a vehicle or tool keeps it on its own renewal line) */
  X.LEAD = { Insurance: 45, 'Road tax': 30, Inspection: 30, 'Goods vehicle permit': 90, Service: 7, Calibration: 30, Warranty: 30, 'Fire certificate': 90, 'Machinery certificate': 90, 'Work permit': 90, 'Business licence': 90, 'Contractor registration': 120, 'Contract or tenancy': 90, 'Domain or software': 60, Other: 60 };
  X.EVERY = { Inspection: 6, Service: 6, 'Contract or tenancy': 24, 'Contractor registration': 24 };              // usual months until the next one; 12 for the rest
  X.leadOf = (type) => { const l = (db.settings().renewLead || {})[type]; return l != null ? l : X.LEAD[type] != null ? X.LEAD[type] : X.LEAD.Other; };
  X.renewType = (text) => { const t = FC.norm(text), m = [[/road ?tax|cukai jalan|\blkm\b/, 'Road tax'], [/insuran|takaful|liability/, 'Insurance'], [/contractor|cidb|kontraktor/, 'Contractor registration'], [/work permit|permit kerja|plks/, 'Work permit'], [/goods vehicle|\bapad\b|\bldp\b/, 'Goods vehicle permit'], [/puspakom|inspection|pemeriksaan/, 'Inspection'], [/bomba|fire/, 'Fire certificate'], [/machinery|dosh|jkkp|lifting/, 'Machinery certificate'], [/premis|signboard|business licen|trade licen|lesen perniagaan|papan iklan|council|majlis/, 'Business licence'], [/tenancy|lease|sewa|contract|agreement|perjanjian/, 'Contract or tenancy'], [/domain|software|hosting|subscription/, 'Domain or software'], [/calibrat/, 'Calibration'], [/warrant|waranti/, 'Warranty']].find(([re]) => re.test(t)); return m ? m[1] : 'Other'; };
  X.renewals = (all) => {
    const out = [], t = today(), lead1 = (re, role) => { const l = X.staff(); return (l.find((e) => re.test(e.position)) || l.find((e) => e.role === role && e.lead) || l.find((e) => e.role === role) || l.find((e) => e.role === 'owner') || {}).id || ''; };
    const add = (o, keep) => { const k = keep || {}, lead = k.lead != null ? k.lead : X.leadOf(o.type), start = addDays(o.date, -lead), chosen = k.state || '', late = o.date < t, here = (id) => id && (db.get('employees', id) || {}).status !== 'Left' && id; out.push(Object.assign(o, { lead, start, who: here(k.who) || here(o.who) || lead1(/hr/i, 'hr'), cost: k.cost || 0, chosen, left: diff(t, o.date), hist: k.hist || [], state: chosen === 'Not renewing' ? chosen : late ? (['Service', 'Calibration', 'Inspection'].includes(o.type) ? 'Overdue' : 'Expired') : chosen || (start <= t ? 'Start now' : 'Valid') })); };
    db.where('assets', (a) => !['Sold', 'Disposed'].includes(a.status)).forEach((a) => (a.renew || []).forEach((r) => add({ id: a.id + r.name, date: r.date, name: `${T(r.name)}: ${a.name}`, sub: a.tag, kind: 'asset', type: r.name, rec: a.id, r, who: lead1(/service coordinator|fleet/i, 'operations') }, r)));
    X.staff().forEach((e) => { if (e.permit) add({ id: e.id + 'p', date: e.permit, name: T('Work permit: {who}', { who: e.name }), sub: T(e.position), kind: 'employee', type: 'Work permit', rec: e.id, who: lead1(/hr/i, 'hr') }, e.renew); });
    db.all('documents').filter((d) => d.expiry).forEach((d) => add({ id: d.id + 'x', date: d.expiry, name: T(d.name), sub: T('Document'), kind: 'document', type: d.type || X.renewType(d.name + ' ' + d.cat), rec: d.id, who: d.by }, d.renew));
    // what has to be done first: cover that runs past the road tax date, else road tax can't be renewed
    out.forEach((x) => { x.first = x.type === 'Road tax' ? out.filter((y) => y.rec === x.rec && ['Insurance', 'Inspection'].includes(y.type) && y.date <= x.date && y.chosen !== 'Not renewing') : []; x.then = x.type === 'Insurance' || x.type === 'Inspection' ? out.filter((y) => y.rec === x.rec && y.type === 'Road tax' && x.date <= y.date) : []; });
    return out.filter((x) => all || x.chosen !== 'Not renewing').sort(FC.by((x) => x.date));
  };
  // a person sees what their role may see, and always what they hold or look after themselves
  X.renewSeen = (who, all) => { const u = who || FC.me(); return !u ? [] : X.renewals(all).filter((x) => x.who === u.id || x.rec === u.id || (x.kind === 'asset' && (db.get('assets', x.rec) || {}).holder === u.id) || (FC.can('company', 'view', u) && (x.kind === 'employee' ? FC.can('hr', 'view', u) : x.kind === 'document' ? X.docSeen(db.get('documents', x.rec), u) : true))); };
  X.deadlines = (from, to) => (db.settings().deadlines || []).filter((d) => !d.go || FC.has(d.go)).flatMap((d) => { const out = []; for (let m = monthStart(from); m <= to; m = addMonths(m, 1)) { if (d.months && !d.months.includes(+m.slice(5, 7))) continue; const x = m.slice(0, 8) + FC.pad(Math.min(d.day, +monthEnd(m).slice(8))); if (x >= from && x <= to) out.push({ id: d.id + m, date: x, name: T(d.name), sub: T(d.who || ''), kind: 'deadline', go: d.go, done: ((db.settings().deadlineDone || {})[d.id + m]) || '' }); } return out; }).sort(FC.by((x) => x.date));

  /* ---------- work waiting ---------- */
  const shown = (t) => !t.projId || FC.has('operations/projects');      // the steps of a job stay with the job while Projects is switched off
  X.tasksOf = (id) => db.where('tasks', (t) => t.who === id && t.status !== 'Done' && shown(t));
  X.lateTasks = () => db.where('tasks', (t) => t.status !== 'Done' && shown(t) && t.due && t.due < today());
  /* ---------- company news, documents, requests, bookings: who sees what, and where each stands ---------- */
  X.newsLevel = (a) => a.level || (a.ack ? 'Must confirm' : 'Normal');
  X.newsFor = (a, e) => !!e && (!(a.teams || []).length || a.teams.includes(e.team) || a.by === e.id);
  X.newsPeople = (a) => {                              // Normal and Must read: opening it is enough. Must confirm: the button counts
    const must = X.newsLevel(a) === 'Must confirm', read = new Set(a.read || []), seen = new Set(a.opened || []), all = X.staff().filter((e) => e.id !== a.by && X.newsFor(a, e));
    const done = all.filter((e) => read.has(e.id) || (!must && seen.has(e.id))), opened = all.filter((e) => must && !read.has(e.id) && seen.has(e.id)), none = all.filter((e) => !read.has(e.id) && !seen.has(e.id));
    return { must, all, done, opened, none, left: opened.concat(none), pct: all.length ? done.length / all.length : 1 };
  };
  X.newsWait = (who) => { const u = who || FC.me(); return db.where('announcements', (a) => X.newsLevel(a) !== 'Normal' && u && a.by !== u.id && X.newsFor(a, u) && !(a.read || []).includes(u.id)); };
  X.docState = (d) => { const s = d.status || 'Approved'; return s === 'Approved' && d.review && d.review < today() ? 'Review due' : s; };
  /* the text in use: while a new version waits for its yes, the last approved one. null: never approved. docFor: what this person reads; who may change it reads the newest */
  X.docInUse = (d) => ((d.status || 'Approved') === 'Approved' ? d : (d.old || []).slice(-1)[0] || null);
  X.docFor = (d, who) => { const u = who || FC.me(); return !u || u.role === 'owner' || d.by === u.id || (d.renew || {}).who === u.id || FC.can('company', 'edit', u) ? d : X.docInUse(d) || d; };
  X.docSeen = (d, who) => { const u = who || FC.me(); if (!d || !u) return false; if (u.role === 'owner' || d.by === u.id || (d.renew || {}).who === u.id) return true; const a = d.who || 'Everyone', mine = a === 'Everyone' || a === u.dept || (a === 'Management' && !!u.lead); return mine && (!!X.docInUse(d) || FC.can('company', 'edit', u)); };
  // a request to HR is between the person and HR: nobody else finds it in a list, a search or a figure, not even the director
  X.ticketSeen = (t, who) => { const u = who || FC.me(); return !!u && (t.by === u.id || (t.cat === 'HR' ? u.role === 'hr' || t.who === u.id : t.who === u.id || FC.can('company', 'edit', u))); };
  X.ticketOpen = (t) => !['Resolved', 'Closed'].includes(t.status);
  X.ticketLate = (t) => ['Open', 'In progress'].includes(t.status) && X.ticketDue(t) < FC.now();
  X.ticketWho = (cat) => { const s = (db.settings().helpers || {})[cat], l = X.staff(); if (s && l.some((e) => e.id === s)) return s; const role = { HR: 'hr', Finance: 'finance', Vehicles: 'operations' }[cat] || 'hr'; return (l.find((e) => e.role === role && e.lead) || l.find((e) => e.role === role) || l.find((e) => e.role === 'owner') || {}).id || ''; };
  X.meetSeen = (m, who) => { const u = who || FC.me(); return !!u && ((m.who || []).includes(u.id) || m.by === u.id || (!m.priv && FC.can('company', 'edit', u))); };
  X.meetTasks = (id) => db.where('tasks', (t) => t.meetId === id);
  // what can be booked: the rooms and things in the settings, plus every company vehicle in the asset list
  X.bookables = () => (db.settings().rooms || [{ name: 'Meeting room', icon: 'meeting' }, { name: 'Projector', icon: 'play' }]).concat(db.where('assets', (a) => a.cat === 'Vehicles' && !['Broken', 'Disposed', 'Sold'].includes(a.status)).map((a) => ({ name: a.name.replace(/\s*\(.*\)/, ''), icon: 'car', sub: (/\((.*)\)/.exec(a.name) || [])[1] || '', assetId: a.id })));
  X.bookClash = (room, date, from, to, skip) => db.find('bookings', (b) => b.id !== skip && b.room === room && b.date === date && b.from < to && b.to > from);
  // a vehicle whose road tax or insurance has run out by that day may not go out
  X.bookStop = (room, date) => { const r = X.bookables().find((x) => x.name === room), a = r && r.assetId && db.get('assets', r.assetId); return a ? (a.renew || []).find((x) => ['Road tax', 'Insurance'].includes(x.name) && x.date < date) || null : null; };
  X.ticketDue = (t) => { const h = { Urgent: 4, High: 8, Normal: 24, Low: 72 }[t.priority] || 24; return new Date(new Date(t.createdAt).getTime() + h * 36e5 + (t.paused || 0)); };

  /* ---------- time Flow saved: counted from the records, times minutes the company agrees to (Admin > Company) ---------- */
  X.SAVED = [
    { id: 'receipt', name: 'Receipts read instead of typed', min: 4, count: (a, b) => sum(db.where('claims', (c) => c.date >= a && c.date <= b), (c) => c.lines.length) },
    { id: 'quote', name: 'Quotations drafted from an enquiry or price list', min: 25, count: (a, b) => db.where('quotes', (q) => q.date >= a && q.date <= b).length },
    { id: 'invoice', name: 'Invoices made from a quotation or job', min: 12, count: (a, b) => db.where('invoices', (i) => i.date >= a && i.date <= b && (i.quoteId || i.projId || i.auto)).length },
    { id: 'bill', name: 'Supplier bills checked against the order', min: 15, count: (a, b) => db.where('bills', (x) => x.date >= a && x.date <= b && x.poId).length },
    { id: 'leave', name: 'Leave requests handled without a form', min: 12, count: (a, b) => db.where('leaves', (l) => FC.onDay(l.createdAt) >= a && FC.onDay(l.createdAt) <= b).length },
    { id: 'payslip', name: 'Payslips worked out and sent', min: 9, count: (a, b) => sum(db.where('payruns', (p) => p.month >= a.slice(0, 7) && p.month <= b.slice(0, 7) && p.status === 'Paid'), (p) => (p.rows || []).length) },
    { id: 'meeting', name: 'Meeting notes turned into tasks', min: 20, count: (a, b) => db.where('meetings', (m) => m.date >= a && m.date <= b).length },
    { id: 'remind', name: 'Payment reminders written', min: 6, count: (a, b) => sum(db.all('invoices'), (i) => (i.reminders || []).filter((r) => r.date >= a && r.date <= b).length) }];
  X.saved = (a, b) => { const m = db.settings().minutes || {}, rate = db.settings().hourRate || 25, rows = X.SAVED.map((s) => { const n = s.count(a, b), min = m[s.id] != null ? m[s.id] : s.min; return { id: s.id, name: s.name, n, min, hours: (n * min) / 60 }; }), hours = sum(rows, (r) => r.hours); return { rows, hours, rm: r2(hours * rate), rate }; };

  /* ---------- collecting and the cash page (Finance) ---------- */
  // how many days customers really take to pay, against the days they were given: invoices paid in the last 6 months, counter sales left out
  X.payDays = () => { const from = addDays(today(), -180), l = db.where('invoices', (i) => !i.credit && !i.off && i.status !== 'Draft' && i.status !== 'Cancelled' && X.balance(i) <= 0.005 && X.lastPaid(i) >= from && (db.get('customers', i.cusId) || {}).type !== 'Counter').map((i) => ({ take: diff(i.date, X.lastPaid(i)), terms: diff(i.date, i.due) })).concat(db.all('customers').flatMap((c) => (c.lates || []).map((n) => ({ take: c.terms + n, terms: c.terms })))); return l.length ? { n: l.length, take: Math.round(sum(l, (x) => x.take) / l.length), terms: Math.round(sum(l, (x) => x.terms) / l.length) } : null; };
  // the same rules as X.expected, in words: why this day
  X.expectedWhy = (inv) => {
    const h = X.habit(inv.cusId), d = X.expected(inv), late = X.daysLate(inv), p = X.promised(inv), say = (text, o) => Object.assign({ d, text }, o);
    if (inv.dispute) return say(T('In dispute. Not counted until it is settled.'));
    if (h.stopped && !d) return say(T('They have stopped paying. Not counted.'));
    if (running(p)) return say(p.amount < X.balance(inv) - 0.005 ? T('They promised {a} on this day.', { a: FC.rm(p.amount) }) : T('They promised this day.'), { sure: true });
    if (!d) return say(T('{n} days late, longer than they have ever been. Not counted.', { n: late }));
    if (addDays(inv.due, Math.max(0, h.usual)) > today()) return say(!h.count ? T('A guess: no paid invoice yet, so the due date is used.') : h.usual > 0 ? T('Due {d}, plus the {n} days they usually take.', { d: FC.fShort(inv.due), n: h.usual }) : T('The due date. They usually pay on time.'));
    if (!late) return say(T('Due today. Now and then they are a few days late.'));
    return h.lates.some((x) => x > late) ? say(T('{n} days late already. The times they were later than this, it took about {m} days.', { n: late, m: diff(inv.due, d) })) : say(T('Later than they have ever been. A guess: two weeks from today.'), { guess: true });
  };
  // a building job can use a special, faster way to claim unpaid money in Malaysia (CIPAA)
  X.building = (c) => !!c && (c.trade === 'Construction' || /construct|contractor|builder|renovation|developer|pembinaan|kontraktor|工程|建筑|装修/i.test(c.name));
  /* Who to chase, most urgent first. Plain order, no score: stopped paying > broke a promise > promised for today > amount x days late.
     group: now | check (a payment of theirs is on the statement and nobody has looked at it yet: X.checking) | wait (written to in the last 5 days, called today without an answer, or a promise still to come) | hold (only disputed invoices) */
  X.chase = () => {
    const t = today(), pays = X.checking(), rank = (x) => (x.h.stopped ? 0 : x.promise && x.promise.state === 'broken' ? 1 : x.promise && x.promise.state === 'today' ? 2 : 3);
    return db.where('customers', (c) => c.type !== 'Counter').map((c) => {
      const h = X.habit(c.id), hold = h.open.filter((i) => i.dispute), late = h.open.filter((i) => X.daysLate(i) > 0 && !i.dispute).sort(FC.by((i) => i.due)); if (!late.length && !hold.length) return null;
      const total = r2(sum(late, X.balance)), days = late.length ? X.daysLate(late[0]) : 0, all = late.flatMap((i) => (i.reminders || [])).reverse().sort(FC.by((r) => r.date, -1)), last = all[0] || null, sent = FC.uniq(all.map((r) => r.date + r.how)).length;
      // the newest promise; of a plan the next instalment, or everything that was missed. before: promises made earlier and not kept
      const pr = late.map((i) => ({ i, p: X.promised(i) })).filter((x) => x.p && x.p.state !== 'kept'), pl = pr.filter((x) => x.p.plan), ps = pl.length ? pl.sort(FC.by((x) => x.p.date)) : pr.sort((a, b) => (b.p.state === 'broken') - (a.p.state === 'broken') || (a.p.date < b.p.date ? 1 : -1)), p0 = ps[0], promise = p0 ? { date: p0.p.date, at: p0.i.promise.at, who: p0.i.promise.who, state: p0.p.state, plan: p0.p.plan, amount: r2(sum(ps.filter((x) => (pl.length && p0.p.state === 'broken' ? x.p.state === 'broken' : x.p.date === p0.p.date)), (x) => x.p.amount)) } : null, before = FC.uniq(late.flatMap((i) => ((i.promise || {}).old || []).map((o) => o.date))).length;
      const says = late.map((i) => i.saysPaid && i.saysPaid.date).filter(Boolean).sort().pop() || '', waitPaid = says && X.workdays(says, t) <= 3;
      let k = X.LADDER.reduce((a, s, n) => (days >= s.from ? n : a), 0), why = T('{n} days late', { n: days });
      if (promise && promise.state === 'broken' && k < X.LADDER.length - 1) { k += 1; why = T('A promise was not kept, so one step further'); } else if (total >= 50000 && X.LADDER[k].id === 'ask') { k += 1; why = T('A large amount: a call works better than a message'); }
      const soon = last && (last.step === 'No answer' ? t < X.addWork(last.date, 1) /* nobody picked up: try again the next working day */ : diff(last.date, t) < 5), check = pays.get(c.id) || null, group = !late.length ? 'hold' : check ? 'check' : waitPaid || (promise && promise.state === 'open') || (soon && !(promise && promise.state !== 'open' && last.date < promise.date)) ? 'wait' : 'now';
      return { c, h, late, hold, total, days, last, sent, promise, before, check, says: waitPaid ? says : '', step: X.LADDER[k], k, why, group };
    }).filter(Boolean).sort((a, b) => rank(a) - rank(b) || b.total * b.days - a.total * a.days);
  };
  /* may this sale go in the one monthly e-invoice, or does it need its own? LHDN e-Invoice Specific Guideline 4.10, section 3 */
  X.einvRule = (inv) => {
    const lim = (FC.rates && FC.rates.einvoiceSingle) || 10000, by = addDays(monthStart(addMonths(inv.status === 'Draft' ? today() : inv.date, 1)), 6);
    if (inv.credit) return { own: true, by: '', text: T('A credit note is sent too, pointing at the first e-invoice.') };
    if (X.invTotal(inv) > lim) return { own: true, by: '', text: T('Above {a} in one sale: it needs its own e-invoice.', { a: FC.rm0(lim) }) };
    if (inv.projId) return { own: true, by: '', text: T('Work under a construction contract needs its own e-invoice, whatever the amount.') };
    return { own: false, by, text: T('{a} or less: it may go in the monthly e-invoice, unless the customer asks for their own.', { a: FC.rm0(lim) }) };
  };
  X.einvState = (inv) => { if (inv.status === 'Draft') return 'Not sent'; const miss = FC.flow.einvMissing(inv).length; return ['Waiting', 'Needs details', 'Not sent'].includes(inv.einv) ? (miss ? 'Needs details' : 'Waiting') : inv.einv || 'Waiting'; };
  // 72 hours from the moment LHDN accepts it: the seller may cancel, the buyer may ask for a rejection
  X.einvWindow = (inv) => { if (inv.einv !== 'Validated') return null; const from = new Date(inv.einvAt || inv.createdAt || inv.date), until = new Date(from.getTime() + 72 * 36e5), hours = Math.max(0, Math.floor((until - FC.now()) / 36e5)); return { until: until.toISOString(), hours, open: hours > 0 }; };
  // what makes the lowest week low, in one or two sentences
  X.cashWhy = (f) => {
    const w = f.low, i = f.rows.indexOf(w), big = (r, n) => r.items.filter((x) => x.dir === 'out').sort(FC.by((x) => x.amount, -1)).slice(0, n), l = big(w, 2); if (!l.length) return '';
    const nm = (x) => `${x.name} (${FC.rm0(x.amount)})`, drop = f.rows.slice(0, i).filter((r) => r.out - r.in > 0.2 * Math.abs(f.start || 1)).sort(FC.by((r) => r.out - r.in, -1))[0];
    return (l.length > 1 ? T('{a} and {b} go out that week, and {c} comes in.', { a: nm(l[0]), b: nm(l[1]).replace(/^Usual /, 'usual '), c: FC.rm0(w.in) }) : T('{a} goes out that week, and {c} comes in.', { a: nm(l[0]), c: FC.rm0(w.in) })) + (drop ? ' ' + T('The biggest drop is the week of {d}: {o} goes out, {c} comes in.', { d: FC.fShort(drop.from), o: FC.rm0(drop.out), c: FC.rm0(drop.in) }) : '');
  };
  /* Ways to raise the lowest week, each worked out by running the forecast again with that one change: late customers to chase, a supplier bill to pay later, a job stage to bill now.
     week = how much better that week gets; low = the lowest week afterwards */
  X.cashFixes = (what) => {
    const w = what || {}, base = X.forecast(13, w), at = base.rows.indexOf(base.low), t = today(), to = base.low.to;
    const mix = (...p) => Object.assign({}, w, { on: Object.assign({}, w.on, ...p.map((x) => x.on)), split: Object.assign({}, w.split, ...p.map((x) => x.split)) });
    const run = (patch) => { const f = X.forecast(13, mix(patch)); return { patch, week: r2(f.rows[at].close - base.low.close), gain: r2(f.low.close - base.low.close), low: f.low }; };
    const best = (l) => l.map((x) => Object.assign(x, run(x.patch))).filter((x) => x.week > 1).sort((a, b) => b.gain - a.gain || b.week - a.week);
    const asked = nextWork(addDays(t, 7)), groups = FC.group(X.openInvoices().filter((i) => { const e = X.expected(i, w.late), p = X.promised(i); return !i.dispute && !(running(p) && p.plan) && !(w.skip || []).includes(i.cusId) && i.due < to && asked <= to && (!e || e > to); }), (i) => i.cusId);
    const chase = best(Object.keys(groups).map((c) => ({ kind: 'chase', ids: [c], amount: r2(sum(groups[c], X.balance)), patch: { on: Object.fromEntries(groups[c].map((i) => [i.id, i.due > asked ? nextWork(i.due) : asked])) } })));
    const bills = best(db.where('bills', (b) => X.billBalance(b) > 0.005 && !['Checking', 'On hold'].includes(b.status) && b.due >= t).map((b) => { const d = addDays(b.payOn || b.due, w.stretch || 0), next = nextWork(addDays(d, 14) > to ? addDays(d, 14) : addDays(to, 1)); return { kind: 'bill', id: b.id, from: d, date: next, days: diff(d, next), amount: X.billBalance(b), patch: { on: { [b.id]: next } } }; }).filter((x) => x.from <= to && x.days <= 35));
    const stages = best(X.toBill().filter((r) => r.j.status !== 'Cancelled' && r.b.when > t).map((r) => { const done = X.progress(r.j), full = r.b.when <= addDays(t, 7) || /deposit/i.test(r.b.name), share = full ? 1 : /after/i.test(r.b.name) ? 0 : done, amount = r2(r.b.amount * share); return { kind: 'stage', j: r.j.id, i: r.i, done, full: share === 1, amount, patch: { split: { [r.j.id + '#' + r.i]: { on: t, amount } } } }; }).filter((x) => x.amount > 0));
    if (chase.length > 1) { const two = Object.assign({ kind: 'chase', ids: [chase[0].ids[0], chase[1].ids[0]], amount: r2(chase[0].amount + chase[1].amount) }, run({ on: Object.assign({}, chase[0].patch.on, chase[1].patch.on) })); if (two.week > chase[0].week + 1) chase.splice(0, 2, two); }
    const out = [chase.shift(), bills.shift(), stages.shift()].filter(Boolean), more = chase.concat(bills, stages).sort((a, b) => b.week - a.week); while (out.length < 3 && more.length) out.push(more.shift());
    out.forEach((x, i) => { x.key = x.kind + i; });
    return { base, at, list: out, all: out.length ? run({ on: Object.assign({}, ...out.map((x) => x.patch.on)), split: Object.assign({}, ...out.map((x) => x.patch.split)) }) : null };
  };

  /* ---------- money out, bank and month end (Finance: supplier bills, expenses, budgets, bank match, reports) ---------- */
  X.locked = (d) => { const m = db.settings().lockedTo; return !!m && monthOf(d) <= m; };      // a closed month takes no new records
  // bills that should not be paid yet, most money first. A changed bank account puts the whole bill at risk
  X.wrongBills = () => db.where('bills', (b) => X.billBalance(b) > 0.005 && b.status !== 'On hold').map((b) => ({ b, c: X.billCheck(b) })).filter((x) => x.c.bad).map((x) => Object.assign(x, { risk: Math.max(x.c.over, x.c.lock ? X.billBalance(x.b) : 0) })).sort(FC.by((x) => x.risk, -1));
  X.billsDue = (days) => { const z = addDays(today(), days == null ? 7 : days); return db.where('bills', (b) => X.billBalance(b) > 0.005 && (b.payOn || b.due) <= z).sort(FC.by((b) => b.payOn || b.due)); };
  X.creditsToCome = () => db.where('bills', (b) => b.cut && !b.cut.got && b.status !== 'Cancelled');
  // goods that arrived and that nobody has billed yet
  X.unbilled = () => db.where('orders', (o) => ['Part received', 'Received'].includes(o.status)).map((o) => ({ o, value: r2(sum(o.items, (l) => Math.max(0, Math.min(l.got || 0, l.qty) - (l.billed || 0)) * l.price)) })).filter((x) => x.value > 0.005).sort(FC.by((x) => x.o.gotOn || x.o.date));
  /* what is printed on a supplier's bill, from the text the reader gives: for each line of the order, the quantity and price on the line with its name (accepted only when
     quantity x price = amount), and the bank account. Nothing certain = nothing filled in */
  X.readBill = (text, items) => {
    const rows = String(text || '').split(/\n/).map((l) => ({ n: FC.norm(l), nums: (l.match(/\d[\d,]*(?:\.\d+)?/g) || []).map((x) => parseFloat(x.replace(/,/g, ''))) })), lines = (items || []).map((it) => {
      const w = FC.norm(it.desc).replace(/[^a-z0-9.]+/g, ' ').split(' ').filter((x) => x.length > 1); let best = null;
      rows.forEach((r, k) => { const hit = w.filter((x) => r.n.includes(x)).length / (w.length || 1); if (hit < 0.6) return; const nums = r.nums.concat(rows[k + 1] && rows[k + 1].nums.length >= 3 && r.nums.length < 3 ? rows[k + 1].nums : []); for (let a = 0; a < nums.length; a++) for (let p = a + 1; p < nums.length; p++) for (let t = p + 1; t < nums.length; t++) if (nums[a] > 0 && nums[t] > 0 && Math.abs(nums[a] * nums[p] - nums[t]) < 0.06 && nums[p] > it.price * 0.4 && nums[p] < it.price * 2.5 && (!best || hit > best.hit)) best = { hit, qty: nums[a], price: nums[p] }; });
      return best ? { pid: it.pid, qty: best.qty, price: best.price } : null;
    });
    const m = /(maybank|malayan banking|cimb|public bank|rhb|hong leong|ambank|bsn|ocbc|uob|hsbc|affin|alliance|bank islam|bank rakyat|muamalat)[^\d\n]{0,40}(\d[\d -]{7,22}\d)/i.exec(String(text || ''));
    return { lines, bank: m ? `${m[1].toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/^(Cimb|Rhb|Bsn|Ocbc|Uob|Hsbc)$/, (x) => x.toUpperCase())} ${m[2].replace(/\s+/g, ' ').trim()}` : '' };
  };
  // true = the same account, false = another one, null = one digit apart: probably misread, so a person looks at it
  X.sameAccount = (a, b) => { const x = String(a || '').replace(/\D/g, ''), y = String(b || '').replace(/\D/g, ''); if (!x || !y || x === y) return true; if (x.length !== y.length) return false; let d = 0; for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) d++; return d <= 1 ? null : false; };

  // rent and other costs that come back every month: which are in, which are still to come
  X.recurring = (month) => { const a = month + '-01', z = monthEnd(a); const l = (db.settings().recurring || []).map((r, i) => ({ r, i, date: a.slice(0, 8) + FC.pad(Math.min(r.day, +z.slice(8))) })), used = new Set(), look = (f) => l.forEach((x) => { if (x.done) return; x.done = db.find('expenses', (e) => e.date >= a && e.date <= z && !used.has(e.id) && f(e, x.r)); if (x.done) used.add(x.done.id); }); /* one payment ticks off one cost: first by its name, then by group and amount */ look((e, r) => FC.norm(e.name) === FC.norm(r.name)); look((e, r) => !!r.cat && e.cat === r.cat && Math.abs(e.amount - r.amount) < 0.01); return l.sort(FC.by((x) => x.date)); };
  X.spendItems = (cat, from, to) => {                  // the records behind one budget group
    const o = []; db.where('expenses', (e) => e.cat === cat && e.date >= from && e.date <= to).forEach((e) => o.push({ date: e.date, name: e.name, amount: e.amount, c: 'expenses', id: e.id }));
    db.where('bills', (b) => b.cat === cat && b.status !== 'Cancelled' && b.date >= from && b.date <= to).forEach((b) => o.push({ date: b.date, name: (db.get('suppliers', b.supId) || {}).name || b.ref, amount: X.totals(b).net, c: 'bills', id: b.id }));
    if (cat === 'Staff claims') db.where('claims', (c) => ['Approved', 'Paid'].includes(c.status) && c.date >= from && c.date <= to).forEach((c) => o.push({ date: c.date, name: `${FC.emp(c.empId)} ${c.no}`, amount: X.claimTotal(c), c: 'claims', id: c.id }));
    if (cat === 'Salaries') db.where('payruns', (p) => p.status === 'Paid' && p.month + '-01' >= monthStart(from) && p.month + '-01' <= to).forEach((p) => o.push({ date: p.date, name: T('Payroll for {m}', { m: FC.fMonth(p.month + '-01') }), amount: p.sum ? p.sum.cost : 0, c: 'payruns', id: p.id }));
    X.past(from, to).forEach((p) => { if (p.spend[cat]) o.push({ date: p.z, name: T('Other costs of {m}, one total', { m: FC.fMonth(p.a) }), amount: p.spend[cat], c: '', id: '', old: true }); });
    return o.sort(FC.by((x) => x.amount, -1));
  };
  /* one month's budget per cost group. com = promised but not recorded yet: this month's pay, monthly costs still to come, claims waiting for a yes.
     state: over (already above), will (goes above with what is promised), fast (more than 15% ahead of the days gone, and ahead of this day last month) */
  X.budget = (month) => {
    const a = month + '-01', z = monthEnd(a), t = today(), now = month === monthOf(t), gone = now ? +t.slice(8) / +z.slice(8) : a > t ? 0 : 1, b = db.settings().budgets || {}, sp = X.spend(a, z), pa = addMonths(a, -1), pz = monthEnd(pa), com = {}, why = {}, put = (k, v, n) => { com[k] = r2((com[k] || 0) + v); (why[k] = why[k] || []).push({ name: n, amount: r2(v) }); };
    if (now) {
      const last = db.where('payruns', (p) => p.status === 'Paid' && p.sum).sort(FC.by((p) => p.month, -1))[0], run = db.get('payruns', 'run-' + month); if (!sp.Salaries && X.staff().some((e) => e.salary)) put('Salaries', run && run.sum ? run.sum.cost : last ? last.sum.cost : X.payrollCost().total, T('Salaries for this month'));
      X.recurring(month).filter((x) => !x.done).forEach((x) => put(x.r.cat || 'Other', x.r.amount, x.r.name)); db.where('claims', (c) => c.status === 'Waiting' && c.date >= a).forEach((c) => put('Staff claims', X.claimTotal(c), `${FC.emp(c.empId)} ${c.no}`));
    }
    const rows = FC.uniq(Object.keys(b).concat(Object.keys(sp), Object.keys(com))).map((name) => {
      const budget = +b[name] || 0, spent = sp[name] || 0, c = com[name] || 0, items = X.spendItems(name, a, z), was = FC.group(X.spendItems(name, pa, pz), (x) => x.name), by = FC.group(items, (x) => x.name), fixed = name === 'Salaries' || sum((db.settings().recurring || []).filter((r) => r.cat === name), (r) => r.amount) >= budget * 0.8;
      const big = Object.keys(by).map((n) => { const v = r2(sum(by[n], (x) => x.amount)); return { name: n, amount: v, more: was[n] ? r2(v - sum(was[n], (x) => x.amount)) : null }; }).sort((x, y) => (y.more || 0) - (x.more || 0) || y.amount - x.amount)[0] || null;
      const early = gone < 1 ? r2(sum(X.spendItems(name, pa, addMonths(t, -1)), (x) => x.amount)) : 0, state = !budget ? 'none' : spent > budget + 0.5 ? 'over' : spent + c > budget + 0.5 ? 'will' : gone < 1 && !fixed && spent > budget * gone * 1.15 && spent > early * 1.15 ? 'fast' : 'ok';
      return { name, budget, spent: r2(spent), com: r2(c), why: why[name] || [], left: r2(budget - spent - c), used: budget ? (spent + c) / budget : 0, pace: r2(budget * gone), fixed, state, cause: big, items };
    });
    const rank = { over: 0, will: 1, fast: 2, ok: 3, none: 4 }; rows.sort((x, y) => rank[x.state] - rank[y.state] || (x.state === 'ok' ? y.budget - x.budget : x.left - y.left));
    return { month, now, gone, rows, budget: r2(sum(rows, (r) => r.budget)), spent: r2(sum(rows, (r) => r.spent)), com: r2(sum(rows, (r) => r.com)), left: r2(sum(rows, (r) => r.left)) };
  };

  /* ---------- sales by customer and by product; what was owed on a day ---------- */
  X.sentIn = (from, to) => db.where('invoices', (i) => i.date >= from && i.date <= to && i.status !== 'Draft' && i.status !== 'Cancelled');
  X.salesBy = (kind, from, to) => {
    const m = {}, put = (id, name, v, c, q) => { const x = m[id] = m[id] || { id, name, value: 0, cost: 0, qty: 0, n: 0 }; x.value = r2(x.value + v); x.cost = r2(x.cost + c); x.qty = r2(x.qty + (q || 0)); x.n++; };
    X.sentIn(from, to).forEach((i) => { if (kind === 'customer') { const t = X.totals(i), c = db.get('customers', i.cusId); put(i.cusId, c ? c.name : '', t.net, t.cost); } else i.items.forEach((l) => { const p = db.get('products', l.pid), k = 1 - (+i.disc || 0) / 100; put(p ? p.id : 'job', p ? p.name : T('Stage billing on jobs'), X.lineNet(l) * k, (+l.qty || 0) * (+l.cost || 0), p ? l.qty : 0); }); });
    const old = X.past(from, to), v = sum(old, (p) => p.sales); if (v > 0.005) { put('past', T('Smaller sales, one total'), v, sum(old, (p) => p.direct), 0); m.past.n = 0; }
    return Object.values(m).sort(FC.by((x) => x.value, -1));
  };
  X.owedOn = (d) => { const m = {}; let owed = 0, late = 0; db.where('invoices', (i) => i.date <= d && i.status !== 'Draft' && i.status !== 'Cancelled').forEach((i) => { const b = r2(X.invTotal(i) - sum((i.paid || []).filter((p) => p.date <= d), (p) => p.amount)); if (b <= 0.005) return; owed += b; if (i.due < d) late += b; m[i.cusId] = r2((m[i.cusId] || 0) + b); }); const top = Object.keys(m).sort((a, b) => m[b] - m[a])[0]; return { owed: r2(owed), late: r2(late), top: top ? { id: top, name: (db.get('customers', top) || {}).name || '', value: m[top] } : null, by: m }; };
  /* every figure of the one-page report. A month that is not finished is compared with the same days of the month before, and its salaries are left out on both sides */
  X.monthFacts = (month) => {
    const a = month + '-01', t = today(), part = month === monthOf(t), z = part ? t : monthEnd(a), pa = addMonths(a, -1), pz = part ? addMonths(t, -1) : monthEnd(pa), now = X.profit(a, z), was = X.profit(pa, pz);
    if (part && !now.spend.Salaries && was.spend.Salaries) { was.run = r2(was.run - was.spend.Salaries); was.net = r2(was.net + was.spend.Salaries); delete was.spend.Salaries; }
    const biggest = Object.keys(now.spend).map((k) => ({ name: k, v: now.spend[k] })).sort(FC.by((x) => x.v, -1))[0] || null, moved = FC.uniq(Object.keys(now.spend).concat(Object.keys(was.spend))).filter((k) => !biggest || k !== biggest.name).map((k) => ({ name: k, v: now.spend[k] || 0, d: r2((now.spend[k] || 0) - (was.spend[k] || 0)) })).sort((x, y) => Math.abs(y.d) - Math.abs(x.d))[0] || null;      // the biggest is named anyway: the second sentence is about another group
    if (moved && moved.d > 0 && !X.past(pa, pz).some((p) => p.spend[moved.name])) { const g = FC.group(X.spendItems(moved.name, a, z), (x) => x.name), h0 = FC.group(X.spendItems(moved.name, pa, pz), (x) => x.name), top = Object.keys(g).map((n) => ({ n, d: r2(sum(g[n], (x) => x.amount) - sum(h0[n] || [], (x) => x.amount)) })).sort(FC.by((x) => x.d, -1))[0]; if (top && top.d > 0) moved.why = top; }
    const c0 = X.salesBy('customer', pa, pz), c1 = X.salesBy('customer', a, z), cus = FC.uniq(c0.concat(c1).map((x) => x.id)).filter((id) => id !== 'past').map((id) => { const x = c1.find((y) => y.id === id), o = c0.find((y) => y.id === id); return { id, name: (x || o).name, d: r2((x ? x.value : 0) - (o ? o.value : 0)) }; }).sort((x, y) => (now.sales >= was.sales ? y.d - x.d : x.d - y.d))[0] || null;
    const jobs = db.where('projects', (j) => j.status !== 'Cancelled' && j.value > 0 && j.start <= z && (j.status === 'In progress' || (j.status === 'Done' && j.end >= a))).map((j) => ({ j, x: X.job(j) })), best = jobs.slice().sort(FC.by((o) => o.x.now, -1))[0] || null, worst = jobs.slice().sort(FC.by((o) => o.x.now - o.x.planned))[0] || null;
    return { month, part, from: a, to: z, pfrom: pa, pto: pz, now, was, moved, biggest, cus: cus && Math.abs(cus.d) > 0.5 ? cus : null, flow: X.flow(a, z), cash: X.cashOn(z), owed: X.owedOn(z), best, worst: worst && best && worst.j.id !== best.j.id && worst.x.now < worst.x.planned - 0.005 ? worst : null, low: diff(z, t) < 62 ? X.forecast().low : null };
  };

  /* ---------- service tax: counted when the customer pays (Customs), or after 12 months when they have not ---------- */
  X.sstPeriod = (d) => { const due = ((db.settings().deadlines || []).find((x) => x.id === 'sst') || {}).months || [1, 3, 5, 7, 9, 11], odd = due.includes(1); let a = monthStart(d); if ((+a.slice(5, 7) % 2 === 1) !== odd) a = addMonths(a, -1); const z = monthEnd(addMonths(a, 1)); return { from: a, to: z, due: monthEnd(addMonths(monthStart(z), 1)) }; };
  X.sst = (from, to) => {
    const t = today(), rows = [], by = {}; let value = 0;
    db.where('invoices', (i) => i.status !== 'Draft' && i.status !== 'Cancelled').forEach((i) => {
      const x = X.totals(i), mine = i.date >= from && i.date <= to, o = i.credit ? db.get('invoices', i.credit) : i, all = o ? X.totals(o).net : 0, share = !o ? 0 : i.credit ? (all ? x.net / all : 0) : 1, taxed = (o ? o.items : []).filter((l) => +l.tax).map((l) => ({ desc: l.desc, v: X.lineNet(l) * (1 - (+o.disc || 0) / 100) * share })), net = sum(taxed, (l) => l.v); if (Math.abs(x.tax) <= 0.005) return;      // a credit note takes back its share of the taxed lines
      // got: tax on money that really came in (no credit note, no write-off), within 12 months. old: what was still open on the day 12 months were up; paid later, it is not counted a second time
      const k = x.total ? x.tax / x.total : 0, year = addMonths(i.date, 12), left = r2(X.balance(i) * k), got = i.credit ? 0 : r2(sum(X.real(i).filter((p) => p.date >= from && p.date <= to && p.date <= year), (p) => p.amount) * k), old = !i.credit && year >= from && year <= to && year <= t ? Math.max(0, r2((X.invTotal(i) - sum((i.paid || []).filter((p) => p.date <= year), (p) => p.amount)) * k)) : 0;
      if (i.date > addMonths(t, -12)) value += net;
      if (got || old || mine) rows.push({ i, net: r2(net), tax: x.tax, got, old, charged: mine ? x.tax : 0, wait: left });
      if (mine) taxed.forEach((l) => { by[l.desc] = r2((by[l.desc] || 0) + l.v); });
    });
    return { rows: rows.sort(FC.by((x) => x.i.date)), got: r2(sum(rows, (x) => x.got)), old: r2(sum(rows, (x) => x.old)), charged: r2(sum(rows, (x) => x.charged)), wait: r2(sum(rows.filter((x) => x.charged), (x) => x.wait)), value: r2(value), by: Object.keys(by).filter((n) => by[n] > 0.005).map((n) => ({ name: n, value: by[n] })).sort(FC.by((x) => x.value, -1)) };
  };

  /* month-end list: ticks itself from the records. manual = only a person can say so */
  X.monthEndList = (month) => {
    const a = month + '-01', z = monthEnd(a), t = today(), seen = (db.settings().monthEnd || {})[month] || {}, out = [], add = (id, name, n, text, o) => out.push(Object.assign({ id, name, n, text, ok: n === 0 || !!seen[id], auto: n === 0, by: seen[id] || null }, o));
    const jobs = X.toBill().filter((x) => x.b.when <= (z < t ? z : t) && x.j.status !== 'Cancelled'), drafts = db.where('invoices', (i) => i.status === 'Draft' && i.date <= z); add('invoiced', 'All finished work is invoiced', jobs.length + drafts.length, T('{a} job stages and {b} draft invoices are waiting', { a: jobs.length, b: drafts.length }), { go: 'finance/invoices' });
    const del = X.unbilled().filter((x) => (x.o.gotOn || x.o.date) <= z); add('deliveries', 'Every delivery has a supplier bill', del.length, del.map((x) => `${x.o.no} ${(db.get('suppliers', x.o.supId) || {}).name || ''}`).join(', '), { go: 'finance/bills' });
    const bills = db.where('bills', (b) => b.date <= z && X.billBalance(b) > 0.005 && b.status !== 'On hold' && X.billCheck(b).bad); add('bills', 'Supplier bills are checked', bills.length, T('{n} bills look wrong', { n: bills.length }), { go: 'finance/bills' });
    const cl = db.where('claims', (c) => c.status === 'Waiting' && c.date <= z); add('claims', 'Staff claims are decided', cl.length, T('{n} claims are waiting for approval', { n: cl.length }), { go: 'hr/claims' });
    const run = db.get('payruns', 'run-' + month), pay = run && run.status === 'Paid' ? 0 : X.staff().some((e) => e.salary && e.joined <= z) ? 1 : 0; add('salaries', 'Salaries are paid', pay, T('Payroll for {m} is not paid yet', { m: FC.fMonth(a) }), { go: 'hr/payroll' });
    const rec = X.recurring(month).filter((x) => !x.done); add('recurring', 'Rent and other monthly costs are in', rec.length, rec.map((x) => x.r.name).join(', '), { go: 'finance/expenses' });
    const ln = db.where('bankLines', (l) => l.date >= a && l.date <= z), open = ln.filter((l) => l.status === 'New').length; add('bank', 'Bank statements are matched', ln.length ? open : 1, ln.length ? T('{n} lines have no match yet', { n: open }) : T('No statement for {m} in Flow yet', { m: FC.fMonth(a) }), { go: 'finance/bank', manual: !ln.length });
    add('report', 'The report is read and shared', seen.report ? 0 : 1, T('Read the one page and share it with the directors'), { go: 'finance/reports/page', manual: true });
    const list = out.filter((x) => (!x.go || FC.has(x.go)) && (x.id !== 'deliveries' || FC.has('operations/orders')));      // a check of a tab that is switched off is not asked for
    return { list, open: list.filter((x) => !x.ok).length, locked: X.locked(z), over: z < t };
  };

  FC.x = X; FC.campaign = X.campaign;
  if (typeof module !== 'undefined' && module.exports) module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);
