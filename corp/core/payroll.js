/* Flow Corporate: Malaysian payroll arithmetic for 2026, written from the official tables:
     EPF    Third Schedule, EPF Act 1991, from 1 Oct 2025 (kwsp.gov.my)
     SOCSO  Act 4 rates from 1 Oct 2024, ceiling RM 6,000; LINDUNG 24 Jam (SKBBK) from 1 Jun 2026 (perkeso.gov.my)
     EIS    Act 800 rates from 1 Oct 2024 (perkeso.gov.my)
     PCB    LHDN "Spesifikasi Kaedah Pengiraan Berkomputer PCB", 2026 and 2027 (hasil.gov.my): 2027 has new brackets and a RM 12,000 self relief
   corp/tests/payroll.test.js compares it with the printed tables' figures and LHDN's own worked examples. The bands and test values were cross-checked with the
   MIT-licensed project davidyapcc/malaysia-payroll-mcp. Rates are data: when a table changes, change RATES. A payroll officer must check a run before it is paid. */
(function (root) {
  'use strict';
  const FC = root.FC, { r2 } = FC;
  const sen = (x) => Math.round(x * 100);

  /* ---------- EPF: wage bands of RM 20 up to 5,000 and RM 100 up to 20,000; each share = rate x the top of the band, rounded up to the ringgit ---------- */
  const EPF = { under60: { emp: 11, low: 13, high: 12 }, pr60: { emp: 5.5, low: 6.5, high: 6 }, over60: { emp: 0, low: 4, high: 4 }, foreign: { emp: 2, low: 2, high: 2 } };      // parts A, C (permanent residents from 60), E, F
  /* the other rules, as data. epfForeign: KWSP's own pages disagree for foreign workers: 'each' rounds each 2% share up (RM 1,751 = 36 + 36), 'total' rounds the two together (71). To be confirmed with KWSP */
  const RULES = { epfForeign: 'each', epfMaxAge: 75, monthDays: 26, dayHours: 8, ot: 1.5, rest: { half: 0.5, full: 1, ot: 2 }, holiday: { day: 2, ot: 3 }, hrdRate: 1, hrdFrom: 10 };
  const up = (x) => Math.ceil(Math.round(x * 1e6) / 1e6);
  /* o: { age, foreign, pr, before }: before = the month's wage without its yearly bonus. Somebody on RM 5,000 or less who passes it only because of a bonus keeps the 13% company share, on the wage itself */
  function epf(wage, o) {
    const p = o || {}, k = p.foreign ? 'foreign' : p.age >= 60 ? (p.pr ? 'pr60' : 'over60') : 'under60', R = EPF[k];
    if (wage <= 10 || p.age >= RULES.epfMaxAge) return { emp: 0, er: 0, top: 10, rate: R.emp, erRate: R.low, kind: k };
    const only = wage > 5000 && p.before != null && p.before <= 5000, erRate = wage <= 5000 || only ? R.low : R.high, out = (emp, er, top) => ({ emp, er, top, rate: R.emp, erRate, kind: k });
    if (wage > 20000 || (k === 'foreign' && RULES.epfForeign === 'total')) { const a = r2((wage * R.emp) / 100), all = up(a + (wage * erRate) / 100), emp = Math.floor(a + 1e-6); return out(emp, all - emp, wage); }      // no bands: the total is rounded up, never the employee's own share
    const top = k === 'foreign' ? wage : wage <= 5000 ? Math.ceil(r2(wage) / 20) * 20 : Math.ceil(r2(wage) / 100) * 100;
    return out(up((top * R.emp) / 100), up(((only ? wage : top) * erRate) / 100), top);
  }

  /* ---------- SOCSO, LINDUNG 24 Jam, EIS: 65 wage bands, amounts in sen as printed ---------- */
  const TOPS = [30, 50, 70, 100, 140, 200, 300, 400].concat(Array.from({ length: 56 }, (_, i) => 500 + i * 100), [Infinity]);
  const ladder = (first, start, a, b) => { const out = first.slice(); let v = start; out.push(v); for (let i = 0; out.length < 64; i++) { v += i % 2 ? b : a; out.push(v); } out.push(v); return out; };
  const T4 = { er1: ladder([40, 70, 110, 150, 210, 295, 435, 615], 785, 180, 170), ee1: ladder([10, 20, 30, 40, 60, 85, 125, 175], 225, 50, 50), er2: ladder([30, 50, 80, 110, 150, 210, 310, 440], 560, 130, 120), skb: ladder([20, 30, 50, 65, 90, 125, 185, 265], 335, 80, 70), skb28: ladder([25, 40, 65, 90, 120, 170, 250, 350], 450, 100, 100), skb31: ladder([30, 50, 80, 110, 150, 210, 310, 440], 560, 130, 120), eis: ladder([5, 10, 15, 20, 25, 35, 50, 70], 90, 20, 20) };
  const band = (wage) => TOPS.findIndex((t) => wage <= t);
  function socso(wage, o) {
    const p = o || {}, i = wage > 0 ? band(wage) : -1; if (i < 0) return { emp: 0, er: 0, skbbk: 0, eis: 0, eisEr: 0, i, second: false };
    const second = p.age >= 60, eisOn = !p.foreign && p.age < 60 && p.age >= 18, mo = p.month || '2026-12', skOn = mo >= '2026-06' && (p.foreign || !p.skOut || mo === '2026-06'), skb = mo >= '2031-06' ? T4.skb31 : mo >= '2028-06' ? T4.skb28 : T4.skb;      // LINDUNG: 0.75%, 1% from June 2028, 1.25% from June 2031. Local staff may be opted out (skOut), but not for June 2026
    return { emp: second ? 0 : T4.ee1[i] / 100, er: (second ? T4.er2[i] : T4.er1[i]) / 100, skbbk: skOn ? skb[i] / 100 : 0, eis: eisOn ? T4.eis[i] / 100 : 0, eisEr: eisOn ? T4.eis[i] / 100 : 0, i, second, from: i ? TOPS[i - 1] : 0, to: TOPS[i] };
  }

  /* ---------- PCB: the yearly tax is worked out first, then shared over the months that are left ---------- */
  const TAX = [[5000, 20000, 5000, 1, -400, -800], [20000, 35000, 20000, 3, -250, -650], [35000, 50000, 35000, 6, 600, 600], [50000, 70000, 50000, 11, 1500, 1500], [70000, 100000, 70000, 19, 3700, 3700], [100000, 400000, 100000, 25, 9400, 9400], [400000, 600000, 400000, 26, 84400, 84400], [600000, 2000000, 600000, 28, 136400, 136400], [2000000, Infinity, 2000000, 30, 528400, 528400]];
  const TAX27 = [[5000, 20000, 5000, 1, -400, -800], [20000, 35000, 20000, 3, -250, -650], [35000, 50000, 35000, 6, 600, 600], [50000, 70000, 50000, 11, 1500, 1500], [70000, 100000, 70000, 18, 3700, 3700], [100000, 150000, 100000, 24, 9100, 9100], [150000, 400000, 150000, 25, 21100, 21100], [400000, 600000, 400000, 26, 83600, 83600], [600000, 1000000, 600000, 28, 135600, 135600], [1000000, Infinity, 1000000, 30, 247600, 247600]];
  const RELIEF = { self: 9000, spouse: 4000, child: 2000, epf: 4000 }, RELIEF27 = { self: 12000, spouse: 4000, child: 2000, epf: 4000 };
  const round5 = (s) => { const x = Math.ceil(Math.floor(s + 1e-6) / 5) * 5; return x < 1000 ? 0 : x; };          // cut to the sen, up to the next 5 sen, nothing under RM 10
  /* P in sen. The bracket (and the RM 400 rebate in it) is picked on P cut to whole ringgit; the sen stay in the sum. LHDN's specification does not say this, but its own online
     calculator does it: single, RM 4,000 a month, P = 35,000.07 gives RM 16.70 there, not RM 50.00 (compared in October 2026 by davidyapcc/malaysia-payroll-mcp, case MTD-04). */
  function yearTax(P, cat, table) {
    const f = Math.floor(P / 100), b = (table || TAX).find((t) => t[0] < f && f <= t[1]); if (!b) return { tax: 0, b: null };
    return { tax: Math.floor(((P - b[2] * 100) * b[3]) / 100) + (cat === 2 ? b[5] : b[4]) * 100, b };
  }
  /* m: month 1-12, pay and epf of this month; ytd: { pay, epf, pcb, zakat } of earlier months this year; cat 1 single, 2 married with a spouse not working, 3 other; extra: bonus or commission paid once;
     zakat: taken from this month's pay, it lowers the tax. Tax under RM 10 before zakat is not taken; under RM 10 only because of zakat, it is */
  function pcb(o) {
    const late = (o.year || 2026) >= 2027, R = late ? RELIEF27 : RELIEF, table = late ? TAX27 : TAX, n = 12 - o.m, cat = o.cat || 1, y = o.ytd || { pay: 0, epf: 0, pcb: 0 }, cap = R.epf * 100;
    if (o.resident === false) return { pcb: round5(sen(o.pay + (o.extra || 0)) * 0.3) / 100, flat: true };
    const K = Math.min(sen(y.epf), cap), K1 = Math.min(sen(o.epf), cap - K), off = (R.self + (cat === 2 ? R.spouse : 0) + (cat === 1 ? 0 : R.child * (o.kids || 0)) + (o.tp1 || 0)) * 100;
    const base = (Yt, Kt) => { const K2 = n ? Math.min(K1, Math.floor((cap - K - K1 - Kt) / n)) : 0; return sen(y.pay) - K + (sen(o.pay) - K1) + (sen(o.pay) - K2) * n + Yt - Kt - off; };
    const P = base(0, 0), t = yearTax(P, cat, table), gone = sen(y.pcb) + sen(y.zakat || 0), owed = t.tax - gone, normal = owed > 0 ? round5(owed / (n + 1)) : 0;
    let more = 0;
    if (o.extra) { const Kt = Math.max(0, Math.min(sen(o.epfExtra || 0), cap - K - K1)), t2 = yearTax(base(sen(o.extra), Kt), cat, table); more = round5(Math.max(0, t2.tax - (gone + normal * (n + 1)))); }      // LHDN's method for pay that comes once (bonus, commission)
    return { pcb: Math.max(0, normal + more - sen(o.zakat || 0)) / 100, normal: normal / 100, more: more / 100, P: P / 100, tax: t.tax / 100, rate: t.b ? t.b[3] : 0, n, left: n + 1 };
  }

  /* ---------- one person, one month ---------- */
  const ageAt = (dob, month) => { if (!dob) return 30; const [y, m] = month.split('-').map(Number); return y - +dob.slice(0, 4) - (m < +dob.slice(5, 7) ? 1 : 0); };
  const taxCat = (e) => (e.married ? (e.spouseWorks ? 3 : 2) : e.kids ? 3 : 1);
  const kind = (e, month) => { const pr = e.citizen !== 'MY' && !!e.pr; return { age: ageAt(e.dob, month), foreign: e.citizen !== 'MY' && !pr, pr }; };      // pr = permanent resident: the same tables as a citizen, with their own from 60
  const daysIn = (month) => +FC.monthEnd(month + '-01').slice(8);
  /* part of a month (joined, left): monthly pay ÷ the calendar days of that month × the days employed (Employment Act s.18A) */
  function span(e, month) {
    const a = month + '-01', b = FC.monthEnd(a), last = e.status === 'Left' ? e.left : (e.lastDay || '').slice(0, 7) === month ? e.lastDay : '';
    return { a, b, from: e.joined > a ? e.joined : a, to: last && last < b ? last : b };
  }
  function share(e, month) { const s = span(e, month); return s.from === s.a && s.to === s.b ? 1 : Math.max(0, FC.diff(s.from, s.to) + 1) / daysIn(month); }
  /* the basic pay of a month, part by part. A new salary that starts after the 1st (employee.pays; employee.raise while its day has not come) is paid from that day, the old one before it: each part is
     its monthly pay ÷ the calendar days of the month × its days, like joining and leaving (s.18A). Last: the pay on the last day, used for extra work. Avg: the month's average, used for unpaid leave */
  function wages(e, month) {
    const s = span(e, month), N = daysIn(month), next = e.raise && e.raise.from && e.raise.salary ? e.raise : null, log = (e.pays || []).filter((x) => x.from && x.to), isNext = (x) => !!next && x.from === next.from && x.to === next.salary;
    if (next && !log.some(isNext)) log.push({ from: next.from, was: e.salary, to: next.salary }); log.sort(FC.by((x) => x.from));
    const before = (x) => (isNext(x) ? e.salary : x.was || e.salary), mid = log.filter((x) => x.from > s.a && x.from <= s.b), later = log.find((x) => x.from > s.b), end = later ? (isNext(later) || !mid.length ? before(later) : mid[mid.length - 1].to) : next ? next.salary : e.salary;      // a month paid late keeps the pay of that month
    const cuts = [{ from: s.a, salary: mid.length ? before(mid[0]) : end }]; mid.forEach((x, i) => { if (cuts[cuts.length - 1].from === x.from) cuts.pop(); cuts.push({ from: x.from, salary: i === mid.length - 1 ? end : x.to }); });
    const parts = []; cuts.forEach((c, i) => { const from = c.from > s.from ? c.from : s.from, stop = i < cuts.length - 1 ? FC.addDays(cuts[i + 1].from, -1) : s.b, to = stop < s.to ? stop : s.to, days = FC.diff(from, to) + 1, p = parts[parts.length - 1]; if (days <= 0) return; if (p && p.salary === c.salary) p.days += days; else parts.push({ from, days, salary: c.salary }); });
    const days = FC.sum(parts, (p) => p.days), one = parts.length === 1;
    return { parts, days, of: N, last: parts.length ? parts[parts.length - 1].salary : end, avg: one ? parts[0].salary : days ? FC.sum(parts, (p) => p.salary * p.days) / days : end, basic: one ? r2(parts[0].salary * (days === N ? 1 : days / N)) : r2(FC.sum(parts, (p) => r2((p.salary * p.days) / N))) };
  }
  /* unpaid leave by the calendar (s.18A: a month's pay is shared over all its days, rest days too). The records count working days (work = FC.x.payUnpaid); a leave also takes the rest days between its first and its last
     working day (days), inside this month and inside the job. A single day stays one day, half a day a half. No working day left in the month = all of its days (whole): no pay */
  function unpaidOf(e, month) {
    const X = FC.x, o = { work: 0, days: 0, whole: false }; if (!X || !FC.db.ready()) return o; o.work = X.payUnpaid(month)[e.id] || 0;
    const s = span(e, month), on = (d) => X.workdays(d, d) > 0, gone = new Set(); let half = 0, all = 0, left = 0;
    FC.db.where('leaves', (l) => l.empId === e.id && l.type === 'unpaid' && l.status === 'Approved' && l.from <= s.b && l.to >= s.a).forEach((l) => {
      if (l.half) { half += X.leaveDays('unpaid', l.from, l.to, l.half); return; }
      let a = l.from, b = l.to; while (a < b && !on(a)) a = FC.addDays(a, 1); while (b > a && !on(b)) b = FC.addDays(b, -1); if (!on(a)) return;
      for (let d = a < s.from ? s.from : a; d <= b && d <= s.to; d = FC.addDays(d, 1)) gone.add(d);
    });
    for (let d = s.from; d <= s.to; d = FC.addDays(d, 1)) if (on(d)) { all++; if (!gone.has(d)) left++; }
    o.whole = all > 0 && !left; o.days = o.whole ? FC.diff(s.from, s.to) + 1 : r2(gone.size + half); return o;
  }
  /* the n working days of the month before that are taken off now (FC.x.payMissed), as they would have been then: { days: by the calendar, sum: at that month's pay and days, allow and travel: what that month paid of them, when nobody worked in it }.
     A run kept before the calendar rule has no awayD: what it took off is settled, only the n days are left */
  function lateOf(e, month, n) {
    const pm = FC.monthOf(FC.addMonths(month + '-01', -1)), run = FC.db.find('payruns', (r) => r.month === pm && r.status === 'Paid'), row = run && run.rows.find((r) => r.id === e.id), u = row ? unpaidOf(e, pm) : null, W = wages(e, pm);
    const work = row ? r2(row.unpaidD - (((run.inputs || {}).late || {})[e.id] || 0)) : 0, took = row ? r2(row.unpaid - (row.lateSum || 0)) : 0, away = row && row.awayD != null ? r2(row.awayD - (row.lateD || 0)) : 0;      // that month's own days, without those it took for the month before it
    const same = !!u && r2(u.work - work) === n && !(work > 0 && row.awayD == null), days = same ? Math.max(n, r2(u.days - away)) : n, whole = same && u.whole, left = row ? r2(row.basic - took) : W.basic;
    return { days, sum: whole ? left : r2(Math.min(left, (days * W.avg) / W.of)), allow: whole ? r2(row.allow + (row.lateAllow || 0)) : 0, travel: whole ? row.travel || 0 : 0 };
  }
  /* how much of the fixed allowance is for travel: employee.travel is true (all of it) or an amount. It does not count for EPF (KWSP FAQ), SOCSO and LINDUNG (PERKESO FAQ 33), EIS (same wages) and the HRD levy (Act 612 s.2).
     The tax rules we have say nothing about it, so PCB counts it in full */
  const travelOf = (e) => (e.travel === true ? e.allow || 0 : Math.max(0, Math.min(+e.travel || 0, e.allow || 0)));
  /* work on a rest day or a public holiday, for staff on monthly pay (s.60, s.60D): lists of hours, one for each day worked. Up to half a day on a rest day = half a day's pay, longer = one day;
     a public holiday = two more days' pay however short; hours past the normal day at 2 times and 3 times */
  function dayWork(e, rest, holiday) {
    const R = RULES, H = R.dayHours, day = e.salary / R.monthDays, long = (h, k) => Math.max(0, h - H) * (day / H) * k;
    return r2(FC.sum((rest || []).filter((h) => h > 0), (h) => day * (h <= H / 2 ? R.rest.half : R.rest.full) + long(h, R.rest.ot)) + FC.sum((holiday || []).filter((h) => h > 0), (h) => day * R.holiday.day + long(h, R.holiday.ot)));
  }
  /* o: { ot: hours on normal days, rest: [hours], holiday: [hours], unpaid: working days, away: the same by the calendar (left out = the same number), whole: away the whole month (no allowance either), late: lateOf(), beside away, bonus: the yearly kind, comm: commission paid once, deduct, refund }. The row's bonus holds bonus + comm, its ot holds all extra work (days = rest days and holidays),
     its allow holds the travel part too. Only when there is any: rest + restPay, holiday + holPay, travel, parts (the month paid in parts), awayD (the days of unpaid leave in the sum, by the calendar), lateD and lateSum (of those, from the month before), lateAllow (allowance of that month taken back) */
  function person(e, month, o) {
    const p = o || {}, who = kind(e, month), { age, foreign } = who, part = share(e, month), comm = r2(p.comm || 0), W = wages(e, month), at = { salary: W.last }, rest = (p.rest || []).filter((h) => h > 0), holiday = (p.holiday || []).filter((h) => h > 0), restPay = dayWork(at, rest), holPay = dayWork(at, null, holiday), days = r2(restPay + holPay);
    const basic = W.basic, L = p.late, less = (v, k) => r2(Math.max(0, v - (L ? L[k] : 0))), allow0 = p.whole ? 0 : r2((e.allow || 0) * part), allow = less(allow0, 'allow'), travel = p.whole ? 0 : Math.min(allow, less(r2(travelOf(e) * part), 'travel')), off = p.away == null ? p.unpaid || 0 : p.away;
    const ot = r2((p.ot || 0) * (W.last / RULES.monthDays / RULES.dayHours) * RULES.ot + days), own = p.whole ? basic : r2(Math.min(basic, (off * W.avg) / W.of)), unpaid = L ? r2(Math.min(basic, own + L.sum)) : own, bonus = r2((p.bonus || 0) + comm), gross = r2(basic + allow + ot + bonus - unpaid);      // overtime divides by 26, unpaid leave by the days of the month
    const fixed = r2(basic + allow - travel - unpaid), E = epf(r2(fixed + bonus), Object.assign({ before: r2(fixed + comm) }, who)), E0 = bonus ? epf(fixed, who) : E, S = socso(r2(gross - travel - bonus + comm), { age, foreign, month, skOut: e.skOut });      // EPF leaves overtime out; SOCSO and EIS take it in (and commission) but leave a yearly bonus out
    const X = pcb({ year: +month.slice(0, 4), m: +month.slice(5), pay: r2(gross - bonus), epf: E0.emp, extra: bonus, epfExtra: E.emp - E0.emp, kids: e.kids, cat: taxCat(e), ytd: p.ytd, resident: e.resident }), tax = gross > 0 ? X.pcb : 0;
    const deduct = r2(p.deduct || 0), refund = r2(p.refund || 0), ded = r2(E.emp + S.emp + S.skbbk + S.eis + tax + deduct), hrd = p.hrd === false || e.citizen !== 'MY' ? 0 : r2((fixed * RULES.hrdRate) / 100);
    return Object.assign({ id: e.id, salary: W.last, basic, allow, otH: p.ot || 0, ot, days, bonus, comm, unpaidD: p.unpaid || 0, unpaid, gross, epf: E.emp, socso: S.emp, skbbk: S.skbbk, eis: S.eis, pcb: tax, deduct, refund, net: r2(gross - ded + refund), eEpf: E.er, eSocso: S.er, eEis: S.eisEr, hrd, cost: r2(gross + E.er + S.er + S.eisEr + hrd) }, rest.length ? { rest, restPay } : null, holiday.length ? { holiday, holPay } : null, travel ? { travel } : null, p.away != null ? { awayD: r2(off + (L ? L.days : 0)) } : null, L ? { lateD: L.days, lateSum: r2(unpaid - own) } : null, allow0 > allow ? { lateAllow: r2(allow0 - allow) } : null, W.parts.length > 1 || (W.days && W.days < W.of) ? { parts: W.parts } : null);
  }
  const totals = (rows) => { const s = (k) => r2(FC.sum(rows, (r) => r[k] || 0)); const t = {}; ['basic', 'allow', 'travel', 'ot', 'days', 'bonus', 'comm', 'unpaid', 'gross', 'epf', 'socso', 'skbbk', 'eis', 'pcb', 'deduct', 'refund', 'net', 'eEpf', 'eSocso', 'eEis', 'hrd', 'cost'].forEach((k) => { t[k] = s(k); }); t.statutory = r2(t.epf + t.eEpf + t.socso + t.eSocso + t.skbbk + t.eis + t.eEis + t.pcb + t.hrd); return t; };

  /* earlier months this year: from the runs kept in Flow; a month with no run is taken as the same basic pay (said so on the payslip) */
  function ytd(e, month, runs) {
    const y = { pay: 0, epf: 0, pcb: 0, guessed: 0 }, yr = month.slice(0, 4);
    for (let m = 1; m < +month.slice(5); m++) {
      const key = `${yr}-${FC.pad(m)}`; if (e.joined > FC.monthEnd(key + '-01')) continue;
      const run = (runs || (FC.db && FC.db.ready() ? FC.db.all('payruns') : [])).find((r) => r.month === key && r.status === 'Paid'), row = run && run.rows.find((r) => r.id === e.id);
      if (row) { y.pay = r2(y.pay + row.gross); y.epf = r2(y.epf + row.epf); y.pcb = r2(y.pcb + row.pcb); } else { const w = r2((e.salary + (e.allow || 0)) * share(e, key)), E = epf(r2(w - travelOf(e) * share(e, key)), kind(e, key)).emp; const p = pcb({ year: +yr, m, pay: w, epf: E, kids: e.kids, cat: taxCat(e), ytd: y, resident: e.resident }).pcb; y.pay = r2(y.pay + w); y.epf = r2(y.epf + E); y.pcb = r2(y.pcb + p); y.guessed += 1; }
    }
    return y;
  }
  /* a whole run. o: { ot: { id: hours }, unpaid: { id: working days }, late: { id: of those, from the month before }, bonus, comm, deduct, refund, rest: { id: [hours] }, holiday: { id: [hours] }, runs: earlier runs when they are not in the records yet } */
  function build(month, emps, o) {
    const p = o || {}, at = (k, id) => (p[k] && p[k][id]) || 0, hrd = p.hrd != null ? p.hrd : emps.filter((e) => e.citizen === 'MY' && e.status !== 'Left').length >= RULES.hrdFrom;      // the HRD levy starts at 10 Malaysian staff
    const cal = (e) => { const n = at('unpaid', e.id), u = n ? unpaidOf(e, month) : null, late = at('late', e.id); return u && n >= u.work ? { away: r2(u.days + (n - u.work - late)), whole: u.whole, late: late ? lateOf(e, month, late) : null } : null; };
    const rows = emps.filter((e) => e.status !== 'Left' || (e.left || '') >= month + '-01').map((e) => person(e, month, Object.assign({ ot: at('ot', e.id), unpaid: at('unpaid', e.id), bonus: at('bonus', e.id), comm: at('comm', e.id), rest: at('rest', e.id) || null, holiday: at('holiday', e.id) || null, deduct: at('deduct', e.id), refund: at('refund', e.id), hrd, ytd: ytd(e, month, p.runs) }, cal(e))));
    return { rows, sum: totals(rows) };
  }

  /* ---------- what changed since last month, with the reason in words ---------- */
  // a new salary needs its record (who agreed, from which day: FC.flow.raise keeps it). r.why holds the reasons typed for a bonus or a deduction
  const raiseOf = (e, month, pm) => { const x = (e.pays || []).filter((y) => y.from <= FC.monthEnd(month + '-01')).sort(FC.by((y) => y.from)).pop(); return x && x.to === wages(e, month).last && (!pm || x.from >= pm + '-01' || (x.at || '') >= pm + '-01') ? x : null; };      // only the latest one, and of the time since pm, the month it is compared with: an older record explains nothing
  const paidRow = (id, month) => FC.db.where('payruns', (x) => x.month < month && x.status === 'Paid' && (x.rows || []).some((y) => y.id === id)).sort(FC.by((x) => x.month)).map((x) => ({ p: x.rows.find((y) => y.id === id), pm: x.month })).pop() || null;      // the last pay of this person, also when they were not in the last run
  // the full monthly salary behind a row, also when only part of that month was worked (rows kept before Flow wrote the salary down: worked back from the days)
  const fullOf = (r, e, month) => { const s = share(e, month); return r.salary || (s > 0 && s < 1 ? r2(r.basic / s) : r.basic); }, newPay = (r, p, e, month, pm) => Math.abs(fullOf(r, e, month) - fullOf(p, e, pm || FC.monthOf(FC.addMonths(month + '-01', -1)))) > (r.salary && p.salary ? 0.005 : 1);
  // one IC or passport number belongs to one person: who else here has it? (somebody who left and came back may have two records)
  const idNo = (e) => { const d = String(e.ic || '').replace(/\D/g, ''), p = String(e.passport || '').replace(/[^a-z0-9]/gi, '').toUpperCase(); return e.citizen && e.citizen !== 'MY' ? (p ? e.citizen + p : '') : d; };
  const sameId = (e) => { const k = idNo(e); return (k && FC.db.find('employees', (x) => x.id !== e.id && x.status !== 'Left' && idNo(x) === k)) || null; };
  const commWhy = (r) => { const w = r.why || {}; return !r.comm ? '' : w.comm || (r.comm === r.bonus ? w.bonus || '' : ''); };      // runs made before commission had its own reason kept it under bonus
  // before: the run it is compared with, or only its rows (then of the calendar month before)
  function changes(rows, before, month) {
    const T = FC.T, prev = before && before.rows ? before.rows : before, pm0 = (before && before.rows && before.month) || FC.monthOf(FC.addMonths(month + '-01', -1)), out = [], old = new Map((prev || []).map((r) => [r.id, r]));
    rows.forEach((r) => {
      const e = FC.db.get('employees', r.id), p = old.get(r.id); if (!e) return;
      const q = p ? null : paidRow(r.id, month); if (q) { const odd = newPay(r, q.p, e, month, q.pm) && !raiseOf(e, month, q.pm); out.push({ id: r.id, diff: r.net, tone: odd ? 'bad' : 'go', why: [T('Back in payroll, last paid for {m}', { m: FC.fMonth(q.pm + '-01') })].concat(odd ? T('Basic pay {a} → {b}', { a: FC.rm(fullOf(q.p, e, q.pm)), b: FC.rm(fullOf(r, e, month)) }) + ': ' + T('no record of who agreed') : []) }); return; }
      if (!p && prev && prev.length && r.basic > 0 && e.joined < pm0 + '-01') { out.push({ id: r.id, diff: r.net, tone: 'wait', why: [T('First time in payroll, here since {d}', { d: FC.fDate(e.joined) })] }); return; }
      if (!p) { const gone = idNo(e) && FC.db.where('employees', (x) => x.id !== e.id && x.status === 'Left' && idNo(x) === idNo(e)).sort(FC.by((x) => x.left || x.lastDay || x.joined || '', -1))[0] /* the last time they left */, was = (gone && +gone.salary) || 0, now = +e.salary || 0; if (was && Math.abs(now - was) > 0.5) { out.push({ id: r.id, diff: r.net, tone: 'wait', first: true, by: Math.abs(now - was), why: [T('Hired again on {d}: {a} a month, {b} before', { d: FC.fShort(e.joined), a: FC.rm0(now), b: FC.rm0(was) })] }); return; } out.push({ id: r.id, diff: r.net, tone: 'go', why: [e.joined.slice(0, 7) !== month ? T('First time in payroll') : e.joined.slice(8) === '01' ? T('New: joined on {d}', { d: FC.fShort(e.joined) }) : T('New: joined on {d}, paid for part of the month', { d: FC.fShort(e.joined) })] }); return; }
      const d = r2(r.net - p.net); if (Math.abs(d) < 1) return; const why = [], note = r.why || {}, up = raiseOf(e, month, pm0); let odd = false;
      const was = fullOf(p, e, pm0), other = newPay(r, p, e, month, pm0), part = share(e, month) < 1, same = !other && !(up && p.parts && p.parts.length > 1) /* the monthly pay is the same: only the days differ */; if (r.basic !== p.basic) why.push(same && !part && r.basic > p.basic ? T(e.joined.slice(0, 7) === pm0 ? 'First full month' : 'Paid for the full month again') : same && part && (e.left || e.lastDay) ? T('Last day {d}, paid for part of the month', { d: FC.fShort(e.left || e.lastDay) }) : ((odd = !up), T('Basic pay {a} → {b}', other && (part || p.basic < was) ? { a: FC.rm(was), b: FC.rm(fullOf(r, e, month)) } : { a: FC.rm(p.basic), b: FC.rm(r.basic) }) + ': ' + (up ? T('new salary from {d}, recorded by {w}', { d: FC.fShort(up.from), w: FC.empFirst ? FC.empFirst(up.by) : up.by }) + (up.why ? ` (${up.why})` : '') + (r.parts && r.parts.length > 1 ? ', ' + T('each part of the month paid by the day') : '') : T('no record of who agreed'))));
      if (r.allow !== p.allow && (r.basic === p.basic || (same && p.basic > 0 && Math.abs(r.allow - p.allow * r.basic / p.basic) > Math.max(50, r.allow * 0.05)) /* more than the days explain */)) why.push(T('Allowance {a} → {b}', { a: FC.rm(p.allow), b: FC.rm(r.allow) }));
      const on = r2(r.ot - (r.days || 0)), op = r2(p.ot - (p.days || 0)); if (r.otH !== p.otH || on !== op) why.push(T('Overtime {a} h → {b} h ({x})', { a: p.otH, b: r.otH, x: (on - op >= 0 ? '+' : '−') + FC.rm(Math.abs(on - op)) }));
      const share1 = (x) => (x.allow ? (x.travel || 0) / x.allow : 0); if (r.allow && p.allow && Math.abs(share1(r) - share1(p)) > 0.005) why.push(T('Allowance for travel {a} → {b}, not counted for EPF and SOCSO', { a: FC.rm(p.travel || 0), b: FC.rm(r.travel || 0) }));
      if ((r.restPay || 0) !== (p.restPay || 0)) why.push(T('Rest day work {a} → {b}', { a: FC.rm(p.restPay || 0), b: FC.rm(r.restPay || 0) }));
      if ((r.holPay || 0) !== (p.holPay || 0)) why.push(T('Public holiday work {a} → {b}', { a: FC.rm(p.holPay || 0), b: FC.rm(r.holPay || 0) }));
      const cr = r.comm || 0, cp = p.comm || 0, br = r2(r.bonus - cr), bp = r2(p.bonus - cp), said = commWhy(r); if (cr !== cp) why.push(T('Commission {a} → {b}', { a: FC.rm(cp), b: FC.rm(cr) }) + (said ? ` (${said})` : ''));
      if (br !== bp) why.push(br ? T('Bonus {a} → {b}', { a: FC.rm(bp), b: FC.rm(br) }) + (note.bonus ? ` (${note.bonus})` : '') : T('No bonus this month'));
      const ud = (x) => x.awayD || x.unpaidD; if (ud(r) !== ud(p)) why.push(r.unpaidD ? T('{n} days unpaid leave', { n: ud(r) }) + (note.late ? ' ' + T('({n} from the month before)', { n: r.lateD || note.late }) : '') : T('No unpaid leave this month'));
      if (r.refund !== p.refund) why.push(r.refund ? T('Claims paid with salary {a}', { a: FC.rm(r.refund) }) : T('No claims this month'));
      if (r.deduct !== p.deduct) why.push(T('Other deductions {a} → {b}', { a: FC.rm(p.deduct), b: FC.rm(r.deduct) }) + (note.deduct ? ` (${note.deduct})` : ''));
      if (!why.length && r.skbbk !== p.skbbk) why.push(T('LINDUNG 24 Jam {a} → {b}', { a: FC.rm(p.skbbk), b: FC.rm(r.skbbk) }));
      if (!why.length && (r.epf !== p.epf || r.socso !== p.socso || r.eis !== p.eis)) why.push(T('EPF, SOCSO and EIS {a} → {b}', { a: FC.rm(p.epf + p.socso + p.eis), b: FC.rm(r.epf + r.socso + r.eis) }));
      if (r.pcb !== p.pcb && (!why.length || Math.abs(r.pcb - p.pcb) >= 20)) why.push(T('Tax (PCB) {a} → {b}', { a: FC.rm(p.pcb), b: FC.rm(r.pcb) }));
      out.push({ id: r.id, diff: d, tone: why.length && !odd ? (Math.abs(d) > Math.max(400, p.net * 0.15) ? 'wait' : 'ok') : 'bad', why: why.length ? why : [T('No reason found: check before paying')] });
    });
    (prev || []).forEach((p) => { if (rows.some((r) => r.id === p.id)) return; const e = FC.db.get('employees', p.id), gone = !e || e.status === 'Left' || (e.lastDay && e.lastDay < month + '-01'); out.push(Object.assign({ id: p.id, diff: -p.net, tone: gone ? 'go' : 'bad', why: [gone ? T('Left the company') : T('Still works here, but is not in this payroll')] }, gone ? null : { out: true })); });
    const rank = { bad: 0, wait: 1, go: 2, ok: 3 }; return out.sort((a, b) => rank[a.tone] - rank[b.tone] || Math.abs(b.diff) - Math.abs(a.diff));
  }
  // the monthly minimum wage is for a full month's work: part-time staff go by the hour, an intern may be a student. Below it they are worth a look, they do not stop the run
  const partPay = (e) => ['Part-time', 'Intern'].includes((e || {}).type);
  /* red stops the run, amber is worth a look */
  function checks(rows, month) {
    const T = FC.T, db = FC.db, out = [], end = FC.monthEnd(month + '-01'), seen = {}, last = db.where('payruns', (x) => x.month < month && x.status === 'Paid').sort(FC.by((x) => x.month)).pop() /* the last month that was paid */, pm = FC.monthOf(FC.addMonths(month + '-01', -1)), ids = {}, sameBank = (a, b) => (FC.x && FC.x.shareAccount ? FC.x.shareAccount(a, b) : a === b), twice = (a, b) => { const x = span(a, month), y = span(b, month); return x.from <= y.to && y.from <= x.to; } /* one person left and was hired again: two rows, but never for the same days */, missed = FC.x && FC.x.payMissed ? FC.x.payMissed(month) : {};
    rows.forEach((r) => {
      const e = db.get('employees', r.id); if (!e) return; const add = (tone, text, fix, kind) => out.push(Object.assign({ tone, id: r.id, text, fix }, kind ? { kind } : {}));
      const cash = /\bcash\b|\bche(?:que|ck)s?\b|\btunai\b|\bcek\b|现金|支票/i.test(e.bank || ''); if (!FC.x.accNo(e.bank) || (cash && !/\d{4}/.test(e.bank))) add(cash ? 'wait' : 'bad', cash ? T('{who}: paid in cash or by cheque', { who: e.name }) : T('{who}: no bank account', { who: e.name }), 'bank', cash ? 'cash' : ''); else { const k = Object.keys(seen).find((b) => sameBank(b, e.bank)), x = k && seen[k]; if (x && !(idNo(e) && idNo(e) === idNo(x)) /* one person: looked at below */) add(idNo(e) && idNo(x) && e.status !== 'Left' && x.status !== 'Left' ? 'wait' /* two people with their own IC numbers: a joint account, the director sees it before the yes. Not the account of somebody who left */ : 'bad', T('{who}: same bank account as {x}', { who: e.name, x: x.name }), 'bank', 'shared'); else if (!x) seen[e.bank] = e; }
      const no = idNo(e), all = no ? ids[no] || (ids[no] = []) : [], both = all.find((x) => twice(x, e)), one = both && (FC.norm(both.name) === FC.norm(e.name) || both.status === 'Left' || e.status === 'Left'), kin = both && both.name; if (no) all.push(e); if (one) add('bad', T('{who}: twice in this payroll for the same days', { who: e.name }), 'ic'); else if (kin) add('bad', e.citizen && e.citizen !== 'MY' ? T('{who}: same passport number as {x}', { who: e.name, x: kin }) : T('{who}: same IC number as {x}', { who: e.name, x: kin }), 'ic');
      if (r.basic && e.salary < FC.rates.minWage) add(partPay(e) ? 'wait' : 'bad', T('{who}: below the minimum wage of {a}', { who: e.name, a: FC.rm0(FC.rates.minWage) }));
      const permit = e.citizen === 'MY' || e.pr || !(r.gross > 0) /* nothing is paid */ ? '' : e.permit; if (permit && permit < FC.today() && permit < end) add(permit < month + '-01' ? 'bad' : 'wait' /* the days worked before it ended are owed */, T('{who}: work permit ended {d}. Pay only the days worked until then', { who: e.name, d: FC.fDate(permit) })); else if (permit && permit < FC.addDays(end, 45)) add('wait', T(permit < FC.today() ? '{who}: work permit ended {d}' : '{who}: work permit ends {d}', { who: e.name, d: FC.fDate(permit) }));
      if (r.otH > 104) add('bad', T('{who}: {n} overtime hours, above the 104-hour monthly limit', { who: e.name, n: r.otH })); else if (r.otH > 40) add('wait', T('{who}: {n} overtime hours this month', { who: e.name, n: r.otH }));
      if (!e.tax) add('wait', T('{who}: no tax number yet', { who: e.name }), 'tax'); if (!e.epf) add('wait', T('{who}: no EPF number yet', { who: e.name }), 'epf'); if (r.net < 0) add('bad', T('{who}: deductions are more than pay', { who: e.name })); else if (r.epf + r.socso + r.skbbk + r.eis + r.pcb + r.deduct > r.gross / 2) add('wait', T('{who}: more than half of the pay is taken off', { who: e.name }));
      const q = paidRow(r.id, month), p = q && q.p, note = r.why || {}, end1 = share(e, month) < 1 && (e.lastDay || e.left), fp = end1 && end1.slice(0, 7) === month && FC.x && FC.x.finalPay ? FC.x.finalPay(e, end1) : null;
      if (p && newPay(r, p, e, month, q.pm) && !raiseOf(e, month, q.pm)) add('bad', T('{who}: salary went from {a} to {b} with no record of who agreed', { who: e.name, a: FC.rm0(fullOf(p, e, q.pm)), b: FC.rm0(fullOf(r, e, month)) }), 'raise'); else if (!p && last && r.basic > 0 && e.joined < last.month + '-01') add('wait', T('{who}: first time in payroll, here since {d}', { who: e.name, d: FC.fDate(e.joined) }));
      if (missed[r.id] && !note.late) add('wait', T('{who}: {n} days of unpaid leave in {m} were never taken off', { who: e.name, n: lateOf(e, month, missed[r.id]).days, m: FC.fMonth(pm + '-01') }), 'late');
      const back = FC.x && FC.x.payBack ? FC.x.payBack(month)[r.id] : null; if (back) add('wait', T('{who}: {n} days of unpaid leave in {m} were taken off, but the leave was cancelled: {a} to give back', { who: e.name, n: back.days, m: FC.fMonth(pm + '-01'), a: FC.rm(back.sum) }));
      if (note.late && r.lateSum != null) { const L = lateOf(e, month, note.late), gap = r2(L.sum + L.allow - r.lateSum - (r.lateAllow || 0)); if (gap > 0.005) add('wait', T('{who}: {a} of unpaid leave in {m} is still to be taken off', { who: e.name, a: FC.rm(gap), m: FC.fMonth(pm + '-01') })); }
      if (fp && fp.leave > 0 && !note.leave) add('wait', T('{who}: last day {d}. {n} days of unused leave are worth {a}', { who: e.name, d: FC.fShort(end1), n: fp.unused, a: FC.rm(fp.leave) }), 'leaver');
    });
    // somebody who works here and is not in the run: a salary of 0 or less, or added since. A director or an intern may have no pay at all
    db.where('employees', (e) => (e.status !== 'Left' || (e.left || '') >= month + '-01') && e.joined <= end && !(e.lastDay && e.lastDay < month + '-01') && !rows.some((r) => r.id === e.id)).forEach((e) => { const s = +e.salary || 0; if (s || !(e.role === 'owner' || e.type === 'Intern')) out.push({ tone: 'bad', id: e.id, text: s > 0 ? T('{who}: not in this payroll', { who: e.name }) : T('{who}: not in this payroll, the salary on the record is {a}', { who: e.name, a: FC.rm0(s) }), fix: 'back' }); });
    db.where('leaves', (l) => l.status === 'Waiting' && l.type === 'unpaid' && l.from <= end).forEach((l) => out.push({ tone: 'wait', id: l.empId, text: T('{who}: unpaid leave still waiting for approval', { who: FC.emp(l.empId) }) }));
    const rank = { bad: 0, wait: 1 }; return out.sort((a, b) => rank[a.tone] - rank[b.tone]);
  }
  /* every line of a payslip in plain words, with the official table behind it */
  function explain(r, e, month) {
    const T = FC.T, who = kind(e, month), { age, foreign } = who, days = r.days || 0, comm = r.comm || 0, trav = r.travel || 0, pay = r.salary || e.salary, D = daysIn(month), H = RULES.dayHours, day = FC.rm(pay / RULES.monthDays), base = r2(r.basic + r.allow - trav - r.unpaid + r.bonus), E = epf(base, Object.assign({ before: r2(base - r.bonus + comm) }, who)), S = socso(r2(r.gross - trav - r.bonus + comm), { age, foreign, month, skOut: e.skOut }), y = ytd(e, month), X = pcb({ year: +month.slice(0, 4), m: +month.slice(5), pay: r2(r.gross - r.bonus), epf: epf(r2(base - r.bonus), who).emp, kids: e.kids, cat: taxCat(e), ytd: y, resident: e.resident }), row = S.to === Infinity ? T('above RM 6,000') : `${FC.rm(S.from + 0.01)} – ${FC.rm(S.to)}`;
    const worked = (l) => ({ n: l.length, h: r2(FC.sum(l, (h) => h)), s: H / 2, l: H, a: day }), once = T('Tax is worked out with LHDN\'s method for pay that comes once.');
    return [      // base: true = part of the pay itself, only explained here
      r.parts && r.parts.length === 1 ? { k: 'Basic pay', v: r.basic, base: true, t: T('{n} of the {d} days of the month, at {a} a month.', { n: r.parts[0].days, d: D, a: FC.rm(r.parts[0].salary) }), src: 'Employment Act s.18A' } : null,
      r.parts && r.parts.length > 1 ? { k: 'Basic pay', v: r.basic, base: true, t: T('The pay changed during this month, so each part is paid by the day: {l}. One day = monthly pay ÷ the {d} days of the month.', { l: r.parts.map((p) => T('{n} days at {a} from {f}', { n: p.days, a: FC.rm(p.salary), f: FC.fShort(p.from) })).join(', '), d: D }), src: 'Employment Act s.18A' } : null,
      trav ? { k: 'Travel allowance', v: trav, base: true, t: T('Paid for travel, so EPF, SOCSO, LINDUNG 24 Jam, EIS and the HRD levy are not counted on it. Tax still is.') } : null,
      r.ot - days > 0.004 ? { k: 'Overtime', v: r2(r.ot - days), t: T('{h} hours × {r} an hour × 1.5. One hour = basic pay ÷ 26 days ÷ 8 hours.', { h: r.otH, r: FC.rm(pay / 208) }) } : null,
      r.restPay ? { k: 'Rest day work', v: r.restPay, t: T('Days worked: {n}, hours: {h}. Up to {s} hours = half a day\'s pay, longer = one day\'s pay, hours after {l} = 2 times the hourly pay. One day = basic pay ÷ 26 = {a}.', worked(r.rest)), src: 'Employment Act s.60' } : null,
      r.holPay ? { k: 'Public holiday work', v: r.holPay, t: T('Days worked: {n}, hours: {h}. Each day = two more days\' pay, also for a short shift. Hours after {l} = 3 times the hourly pay. One day = basic pay ÷ 26 = {a}.', worked(r.holiday)), src: 'Employment Act s.60D' } : null,
      comm ? { k: 'Commission', v: comm, base: true, t: T('EPF, SOCSO and EIS are taken from it.') + ' ' + once } : null,
      r.bonus - comm > 0.004 ? { k: 'Bonus', v: r2(r.bonus - comm), base: true, t: T('EPF is taken from it, SOCSO and EIS are not.') + ' ' + once } : null,
      r.unpaid ? { k: 'Unpaid leave', v: -r.unpaid, t: [r.lateSum == null || r.awayD > r.lateD ? T('{n} days × basic pay ÷ the {d} days of the month.', { n: r2((r.awayD || r.unpaidD) - (r.lateSum == null ? 0 : r.lateD)), d: D }) : '', r.lateSum ? T('{n} days from the month before: {a}.', { n: r.lateD, a: FC.rm(r.lateSum) }) : '', r.lateAllow ? T('The allowance of that month is taken back too: {a}.', { a: FC.rm(r.lateAllow) }) : '', r.awayD > r.unpaidD ? T('Rest days and holidays inside the leave count too.') : ''].filter(Boolean).join(' '), src: 'Employment Act s.18A' } : null,
      !r.epf && !r.eEpf ? null : { k: 'EPF', v: -r.epf, t: foreign ? T('2% of {b}, rounded up. Foreign workers, since October 2025.', { b: FC.rm(base) }) : E.kind === 'over60' ? T('Aged 60 or above: the company pays 4%, the employee pays nothing.') : E.kind === 'pr60' ? T('5.5% of the wage band up to {b}. The company adds {c} ({r}%). Overtime is not counted.', { b: FC.rm(E.top), c: FC.rm(r.eEpf), r: E.erRate }) : T('11% of the wage band up to {b}. The company adds {c} ({r}%). Overtime is not counted.', { b: FC.rm(E.top), c: FC.rm(r.eEpf), r: E.erRate }), src: 'KWSP Third Schedule, Oct 2025' },
      !r.socso && !r.eSocso ? null : { k: 'SOCSO', v: -r.socso, t: T('Wage band {b}. The company adds {c}.', { b: row, c: FC.rm(r.eSocso) }), src: 'PERKESO Act 4 table' },
      r.skbbk ? { k: 'LINDUNG 24 Jam', v: -r.skbbk, t: T('Accident cover outside work, since June 2026. Paid by the employee, same wage band.'), src: 'PERKESO SKBBK table' } : null,
      r.eis ? { k: 'EIS', v: -r.eis, t: T('Job loss insurance. The company pays the same amount.'), src: 'PERKESO Act 800 table' } : null,
      { k: 'PCB (tax)', v: -r.pcb, t: X.flat ? T('Flat 30%: not a tax resident yet.') : T('Estimated taxable income this year {p}. Tax for the year {t}, less {x} already paid, shared over {n} months.', { p: FC.rm0(Math.max(0, X.P)), t: FC.rm(Math.max(0, X.tax)), x: FC.rm(y.pcb), n: X.left }) + (r.bonus && r.pcb - X.pcb > 0.004 ? ' ' + T('{a} of it is the tax on the bonus or commission.', { a: FC.rm(r2(r.pcb - X.pcb)) }) : '') + (y.guessed ? ' ' + T('Earlier months not kept in Flow are taken as the same pay.') : ''), src: `LHDN PCB ${month.slice(0, 4)}` },
      r.refund ? { k: 'Claims paid back', v: r.refund, t: T('Approved claims, paid with this salary. Not taxed.') } : null].filter(Boolean);
  }

  FC.pay = { EPF, RULES, epf, socso, pcb, person, share, wages, unpaidOf, lateOf, partPay, fullOf, paidRow, sameId, travelOf, commWhy, dayWork, build, totals, changes, checks, explain, ytd, ageAt, taxCat, TOPS, T4, TAX, TAX27, RELIEF, RELIEF27 };
  if (typeof module !== 'undefined' && module.exports) module.exports = FC.pay;
})(typeof window !== 'undefined' ? window : globalThis);
