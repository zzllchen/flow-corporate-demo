/* Flow Corporate: bank statements. Reads one (CSV or text, or the pieces of text of a PDF), says what each line probably is, why a payment is doubtful, and which customers
   have a payment waiting to be checked, so Collect does not chase them. No drawing here (tests: corp/tests/bank.test.js). The page is Finance > Bank match (modules/money.js). */
(function (root) {
  'use strict';
  const FC = root.FC, { db, sum, r2, diff, today, monthOf, T } = FC, X = FC.x;

  /* ---------- the pieces both readers share ---------- */
  const money = (s) => { const t = String(s || '').replace(/−/g, '-').replace(/\s+/g, ' ').trim(), m = /^\(?([+-]?) ?(?:RM|MYR)? ?([+-]?)([\d,]*\.?\d+) ?\)?(CR|DR|[+-])?$/i.exec(t); if (!m) return null; const v = parseFloat(m[3].replace(/,/g, '')), neg = m[1] === '-' || m[2] === '-' || /^(DR|-)$/i.test(m[4] || '') || t[0] === '('; return { v: neg ? -v : v, sign: neg || m[1] === '+' || /^(CR|\+)$/i.test(m[4] || '') }; };
  const MON = { jan: 1, feb: 2, mar: 3, mac: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7, aug: 8, ogo: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, dis: 12 }, make = (y, m, d, ref) => { if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return ''; const yy = y ? (y < 100 ? 2000 + y : y) : +ref.slice(0, 4), x = `${yy}-${FC.pad(m)}-${FC.pad(d)}`, z = !y && x > ref ? `${yy - 1}-${x.slice(5)}` : x; return d > +FC.monthEnd(z.slice(0, 8) + '01').slice(8) ? '' : z; };      // 31 April and 29 February 2027 are no day at all
  const day = (s, on) => { const t = String(s || '').trim(), ref = on || today(); let m; if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t))) return make(+m[1], +m[2], +m[3], ref); if ((m = /^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{2,4}))?(?:\s|$)/.exec(t))) return make(+m[3] || 0, +m[2], +m[1], ref); if ((m = /^(\d{1,2})[ -]([a-z]{3})[a-z]*\.?(?:[ ,-]+(\d{2,4}))?/i.exec(t)) && MON[m[2].toLowerCase()]) return make(+m[3] || 0, MON[m[2].toLowerCase()], +m[1], ref); if ((m = /^([a-z]{3})[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})(?!\d)/i.exec(t)) && MON[m[1].toLowerCase()]) return make(+m[3], MON[m[1].toLowerCase()], +m[2], ref); return ''; };
  const dated = (s) => /^\d{1,4}[-/.]\d{1,2}[-/.]\d{2,4}(?!\d)|^\d{1,2}[ -][a-z]{3,9}\.?[ ,-]+\d{2,4}(?!\d)/i.test(String(s || '').trim());      // written like a day, also when there is no such day
  // what a column holds, from the words above it (English, Malay, Chinese)
  const kind = (c) => { const t = String(c || '').toLowerCase(); return /date|tarikh|日期/.test(t) ? 'date' : /balance|baki|余额/.test(t) ? 'bal' : /^(dr\/?cr|cr\/?dr|d\/c|type|jenis)$/.test(t) ? 'type' : /debit|withdraw|money out|paid out|keluar/.test(t) ? 'out' : /credit|kredit|deposit|money in|paid in|masuk/.test(t) ? 'inn' : /amount|amaun|jumlah|金额/.test(t) ? 'amt' : /desc|detail|particular|keterangan|butir|transaction|reference|rujukan|remark|payee|描述/.test(t) ? 'desc' : ''; };
  // which of our accounts: its number stands somewhere above the table
  const ourAcc = (text) => { const d = String(text || '').replace(/\D/g, ''), a = db.all('accounts').find((x) => { const n = String(x.no || '').replace(/\D/g, ''); return n.length > 5 && d.includes(n); }); return a ? a.id : ''; };

  /* ---------- bank statement: read any bank's CSV, then find what each line is ---------- */
  X.readStatement = (text) => {
    const raw = String(text || '').replace(/^﻿/, '').split(/\r\n|\r|\n/).filter((l) => l.trim()), sep = ([',', ';', '\t', '|'].map((c) => [c, raw.slice(0, 25).reduce((n, l) => n + l.split(c).length - 1, 0)]).sort((a, b) => b[1] - a[1])[0] || [','])[0];
    const cut = (l) => { const o = []; let c = '', q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (ch === '"') { if (q && l[i + 1] === '"') { c += '"'; i++; } else q = !q; } else if (ch === sep && !q) { o.push(c.trim()); c = ''; } else c += ch; } o.push(c.trim()); return o; };
    const rows = raw.map(cut), h = rows.findIndex((r) => r.some((c) => /date|tarikh|日期/i.test(c)) && r.some((c) => /amount|amaun|jumlah|debit|credit|kredit|withdraw|deposit|balance|baki|money|金额/i.test(c)) && !r.some((c) => day(c))), col = { desc: [] };
    if (h >= 0) rows[h].forEach((c, i) => { const k = kind(c); if (k === 'date') { if (col.date == null) col.date = i; } else if (k === 'desc') col.desc.push(i); else if (k) col[k] = i; });
    else if (rows.length) { const w = Math.max(...rows.map((r) => r.length)), share = (i, f) => rows.filter((r) => f(r[i])).length / rows.length, nums = []; for (let i = 0; i < w; i++) { if (col.date == null && share(i, day) > 0.6) col.date = i; else if (share(i, (x) => money(x)) > 0.35) nums.push(i); else if (share(i, (x) => /[a-z]{3}/i.test(x || '')) > 0.5) col.desc.push(i); } if (nums.length === 1) col.amt = nums[0]; else if (nums.length === 2) { col.amt = nums[0]; col.bal = nums[1]; } else if (nums.length > 2) { col.out = nums[0]; col.inn = nums[1]; col.bal = nums[2]; } }
    let out = [], skipped = 0, plain = true;
    rows.slice(h + 1).forEach((r) => { const d = col.date == null ? '' : day(r[col.date]), bal = col.bal == null ? null : money(r[col.bal]), desc = FC.uniq(col.desc.map((i) => r[i]).filter(Boolean)).join(' '); let v = null; if (col.amt != null) { const m = money(r[col.amt]), ty = col.type == null ? '' : r[col.type] || ''; if (m) { v = m.v; if (m.sign || ty) plain = false; if (/^(d|dr|debit|out)/i.test(ty)) v = -Math.abs(v); } } else { const o = money(r[col.out]), i = money(r[col.inn]); plain = false; v = (i ? Math.abs(i.v) : 0) - (o ? Math.abs(o.v) : 0); } const odd = !d && col.date != null && dated(r[col.date]); if ((!d && !odd) || !v || /^(opening|closing) balance|brought forward|carried forward|baki (awal|akhir)/i.test(desc)) { if (r.some(Boolean)) skipped++; return; } out.push({ date: d || r[col.date], odd, desc: desc.slice(0, 140), amount: r2(v), balance: bal ? bal.v : null }); });
    const days = out.filter((x) => !x.odd), down = days.length > 1 && days[0].date > days[days.length - 1].date;
    // amounts without a sign: the balance tells which way the money went
    if (plain && out.some((x) => x.balance != null)) out.forEach((x, i) => { const p = out[down ? i + 1 : i - 1]; if (p && x.balance != null && p.balance != null) x.amount = r2(x.balance - p.balance); else if (/\b(debit|withdrawal|charges?|fees?|bayaran|pos)\b/i.test(x.desc)) x.amount = -Math.abs(x.amount); });
    // a day that does not exist (29/02/2027): the line is left out, and named, so a person can look it up. Its balance was still needed for the line after it
    const bad = []; out = out.filter((x) => { const o = x.odd; delete x.odd; if (o) { bad.push(x); skipped++; } return !o; }); if (down) out.reverse();
    return { rows: out, bad, skipped, accId: ourAcc(raw.slice(0, Math.max(1, h)).join(' ')), found: col.date != null && (col.amt != null || col.out != null || col.inn != null) };
  };
  /* ---------- the same for a PDF ----------
     pages = for each page the pieces of text and where they stand: [{ s, x, y (from the bottom), w, h }]. Every bank draws its table differently, so nothing is known beforehand:
     the words above the columns say what they hold, and the running balance proves every line. A line that does not add up goes to "bad" and is never counted.
     why = '' | 'picture' (a scan: no text at all) | 'none' (no table found) | 'unsure' (too many lines do not add up) */
  const OPENING = /(opening|beginning|previous) balance|balance (?:b\/?f|brought)|brought forward|\bb\/f\b|baki (?:awal|permulaan|dibawa|b\/h)/i, CLOSING = /(closing|ending) balance|balance c\/?f|carried forward|\bc\/f\b|baki (?:akhir|penutup|c\/h)/i, TOTAL = /^(?:sub ?)?total\b|^jumlah (?:debit|kredit|keseluruhan|besar)|^(?:page|muka surat)\b/i;
  const isMoney = (s) => /^\(?[+-]? ?(?:RM|MYR)? ?(?:\d{1,3}(?:,\d{3})+|\d+)?\.\d{2}\)? ?(?:CR|DR|[+-])?$/i.test(String(s).trim());
  function pdfLines(pages) {
    return pages.flatMap((items, pg) => {
      const rows = [], bits = items.flatMap((i) => { const s = String(i.s || ''); if (!s.trim()) return []; const k = (i.w || 0) / s.length, out = []; s.replace(/\S+(?: \S+)*/g, (t, at) => { out.push({ s: t, x: i.x + at * k, x1: i.x + (at + t.length) * k, y: i.y, h: i.h || 9 }); return t; }); return out; });      // one piece may hold a whole line: two spaces are a new column
      bits.sort((a, b) => b.y - a.y || a.x - b.x).forEach((b) => { const last = rows[rows.length - 1]; if (last && Math.abs(last.y - b.y) <= Math.max(2, b.h * 0.4)) last.bits.push(b); else rows.push({ pg, y: b.y, h: b.h, bits: [b] }); });
      return rows.map((r) => { const cells = []; r.bits.sort((a, b) => a.x - b.x).forEach((b) => { const c = cells[cells.length - 1], gap = c ? b.x - c.x1 : 0; if (c && gap < Math.max(3.2, b.h * 0.6) && !isMoney(c.s) && !(isMoney(b.s) && gap > b.h * 0.35)) { c.s += (gap > b.h * 0.12 ? ' ' : '') + b.s; c.x1 = b.x1; } else cells.push({ s: b.s, x: b.x, x1: b.x1 }); }); return { pg: r.pg, y: r.y, h: r.h, cells, text: cells.map((c) => c.s).join(' ') }; });
    });
  }
  X.readParts = { money, day, isMoney, pdfLines };      // also used to read invoices (papers.js)
  X.readStatementPdf = (pages) => {
    const lines = pdfLines(pages), none = (why) => ({ rows: [], bad: [], accId: '', found: false, checked: false, why }); if (lines.reduce((n, l) => n + l.text.length, 0) < 40) return none('picture');
    // the line that names the columns; sometimes the words are stacked over two or three lines
    const kinds = (cells) => cells.map((c) => Object.assign({ k: kind(c.s) }, c)).filter((c) => c.k), isHead = (l) => l.some((c) => c.k === 'date') && l.some((c) => ['bal', 'amt', 'out', 'inn'].includes(c.k)) && l.filter((c) => c.k !== 'desc').length >= 2;
    const stack = (i, n) => { const o = []; lines.slice(i, i + n).filter((l) => l.pg === lines[i].pg && lines[i].y - l.y <= 14 * n).forEach((l) => l.cells.forEach((c) => { const was = o.find((x) => c.x < x.x1 && c.x1 > x.x); if (was) { was.s += ' ' + c.s; was.x = Math.min(was.x, c.x); was.x1 = Math.max(was.x1, c.x1); } else o.push(Object.assign({}, c)); })); return kinds(o); };
    let h = -1, cols = []; for (const n of [1, 2, 3]) for (let i = 0; i < lines.length && h < 0; i++) { const k = stack(i, n); if (isHead(k) && kinds(lines[i].cells).length && !lines[i].cells.some((c) => isMoney(c.s))) { h = i; cols = k; } }      // one line first: the words above the table must not be taken for a stacked heading
    const above = lines.slice(0, h < 0 ? 12 : h), full = above.concat(lines.slice(-6)).flatMap((l) => l.text.match(/\b\d{4}-\d{1,2}-\d{1,2}\b|\b\d{1,2}[-/. ](?:\d{1,2}|[A-Za-z]{3,9})[-/. ,]+\d{2,4}\b/g) || []).map((x) => day(x)).filter((x) => x && x <= today()).sort(), on = full.length ? full[full.length - 1] : today();      // days without a year belong to the statement's own year
    const left = Math.min(...lines.flatMap((l) => l.cells.map((c) => c.x))), dcol = cols.find((c) => c.k === 'date'), dEnd = dcol ? dcol.x1 + 26 : left + 90, dateIn = (l) => { const c = l.cells[0]; return c && c.x <= dEnd && !isMoney(c.s) ? day(c.s, on) : ''; };
    let num = cols.filter((c) => ['bal', 'amt', 'out', 'inn'].includes(c.k)); const seen = {}; num = num.filter((c) => !seen[c.k] && (seen[c.k] = 1));
    if (!num.length) {      // no words above the columns: the right edges of the amounts show where the columns are; the last one is the balance
      const g = []; lines.filter(dateIn).forEach((l) => l.cells.filter((c) => isMoney(c.s)).forEach((c) => { const x = g.find((q) => Math.abs(q.x1 - c.x1) < 12); if (x) { x.n++; x.x = Math.min(x.x, c.x); } else g.push({ x: c.x, x1: c.x1, n: 1 }); }));
      g.sort((a, b) => a.x1 - b.x1); if (g.length < 2) return none('none'); g.forEach((q, i) => { q.k = i === g.length - 1 ? 'bal' : 'amt'; }); num = g;
    }
    const near = (c) => num.map((q) => ({ q, d: Math.min(Math.abs(c.x1 - q.x1), Math.abs((c.x + c.x1) / 2 - (q.x + q.x1) / 2), Math.abs(c.x - q.x)) })).sort((a, b) => a.d - b.d)[0], first = Math.min(...num.map((q) => q.x)), list = [];
    let cur = null, last = '', lastY = 0, lastPg = -1, more = 0, start = null, end = null;
    lines.slice(h + 1).forEach((l) => {
      if (isHead(kinds(l.cells)) && !l.cells.some((c) => isMoney(c.s))) { cur = null; return; }
      const cash = l.cells.filter((c) => isMoney(c.s) && c.x > left + 40).map((c) => Object.assign({ n: near(c) }, c)).filter((c) => c.n && c.n.d < 70), d = dateIn(l), bal = cash.filter((c) => c.n.q.k === 'bal').pop(), words = l.cells.filter((c) => !cash.some((x) => x.x === c.x)), text = words.map((c) => c.s).join(' ');
      if (OPENING.test(text)) { if (start == null && cash.length) start = money(cash[cash.length - 1].s).v; cur = null; return; } if (CLOSING.test(text)) { if (cash.length) end = money(cash[cash.length - 1].s).v; cur = null; return; } if (TOTAL.test(text.trim())) { cur = null; return; }
      const put = (x) => { cash.filter((c) => c.n.q.k !== 'bal').forEach((c) => { const m = money(c.s), k = c.n.q.k; if (!m || !m.v) return; x.v = Math.abs(m.v); x.sign = k === 'out' || m.v < 0 ? -1 : k === 'inn' || m.sign ? 1 : 0; }); if (bal) x.bal = money(bal.s).v; }, clean = () => { const w = words.slice(); if (d && w.length) { w[0] = Object.assign({}, w[0], { s: w[0].s.replace(/^\S+(?:[ -][A-Za-z]{3,9}\.?(?:[ ,-]+\d{2,4})?(?=\s|$))?\s*/, '') }); if (w[1] && w[1].x < first && day(w[1].s, on) && /^\S+(?: [A-Za-z]{3}(?: \d{2,4})?)?$/.test(w[1].s)) w.splice(1, 1); } return w.filter((c) => c.x < first).map((c) => c.s).join(' ').trim(); };
      const gap = l.pg === lastPg ? lastY - l.y : 99;
      if (d) { cur = { d, desc: clean(), v: 0, sign: 0, bal: null }; put(cur); list.push(cur); last = d; more = 0; }
      else if (cash.some((c) => c.n.q.k !== 'bal') && last) { if (cur && !cur.v) { put(cur); cur.desc = `${cur.desc} ${clean()}`.trim(); } else { cur = { d: last, desc: clean(), v: 0, sign: 0, bal: null }; put(cur); list.push(cur); more = 0; } }      // the day is printed once for several lines, or the amount stands under the words
      else if (cur && gap <= l.h * 2.4 && more < 5 && words.length && words[0].x >= (dcol ? dcol.x1 - 6 : left + 30) && words[0].x < first) { more++; if (bal && cur.bal == null) cur.bal = money(bal.s).v; const t = clean(); if (t) cur.desc = `${cur.desc} ${t}`.trim(); }
      else { cur = null; return; }
      lastY = l.y; lastPg = l.pg;
    });
    const all = list.filter((x) => x.v); if (!all.length) return none('none'); const down = all[0].d > all[all.length - 1].d; if (down) { all.reverse(); if (start != null && end != null) [start, end] = [end, start]; if (all[0].bal != null) start = null; }
    let prev = start, proved = 0; const rows = [], bad = [];
    all.forEach((x) => {
      let v = x.sign ? x.sign * x.v : null, ok = true; if (x.bal != null && prev != null) { const was = r2(x.bal - prev); if (Math.abs(Math.abs(was) - x.v) < 0.005) { v = was; proved++; } else ok = false; } else if (v == null) { if (!rows.length && !bad.length && x.bal != null) v = /\b(debit|withdrawal|charges?|fees?|bayaran|pos)\b/i.test(x.desc) ? -x.v : x.v; else ok = false; }
      prev = x.bal != null ? x.bal : prev != null && v != null ? r2(prev + v) : null; (ok ? rows : bad).push({ date: x.d, desc: x.desc.replace(/\s+/g, ' ').slice(0, 140) || '-', amount: v == null ? x.v : v, balance: x.bal });
    });
    if (bad.length > Math.max(3, all.length * 0.2)) return Object.assign(none('unsure'), { bad }); const endOk = end == null || prev == null || Math.abs(end - prev) < 0.005;
    return { rows, bad, accId: ourAcc(above.map((l) => l.text).join(' ')), found: true, checked: !bad.length && endOk && proved >= rows.length - 1 && proved > 0, why: '' };
  };

  /* what a bank line probably is, best first, each with its reasons. sure = one clear answer. Order: already in Flow, then invoice numbers, open invoices or bills, claims, pay, monthly costs, what we did last time.
     flag = why a payment that came in needs a person: { id, label, text, cus: the customers it may be from }. used = ids that an earlier line of the statement already takes */
  /* may this bill be paid? A yes to what Admin > Approval rules asks for, and nothing that stopped it since */
  const saidYes = (id) => !!db.find('approvals', (a) => a.kind === 'payment' && a.status === 'Approved' && (a.ids || [a.refId]).includes(id));
  X.payOk = (b) => b.status !== 'On hold' && !X.billCheck(b).lock && (saidYes(b.id) || !FC.approvals.route('payment', X.billBalance(b), '').length);
  /* bills with a yes whose payment no statement has shown yet, one week back: what a person keys in at the bank */
  X.payList = () => db.where('payments', (p) => p.kind === 'bill' && !p.bankId && p.date > FC.addDays(today(), -7) && p.date <= today() && saidYes(p.ref));
  X.CHECKS = { other: 'Different payer', twice: 'Paid twice?', over: 'Paid too much', name: 'Name differs', nonum: 'Invoice not found', amount: 'Amount differs' };
  X.bankMatch = (ln, used) => {
    const gone = used || new Set();
    const t = ' ' + FC.norm(ln.desc).replace(/[^a-z0-9]+/g, ' ') + ' ', amt = Math.abs(ln.amount), inn = ln.amount > 0, same = (v) => Math.abs(v - amt) < 0.005, o = [], put = (kind, ids, score, label, why, x) => o.push(Object.assign({ kind, ids, score, label, why: why.filter(Boolean) }, x));
    const skip = /^(sdn|bhd|berhad|enterprise|trading|services?|group|holdings?|centre|center|company|and|the|property|management|payment|transfer|cash|sales|counter|supplies|rental|online|monthly|encik|puan|datin|datuk|cikgu|mrs|bank)$/, words = (n) => FC.norm(n).replace(/[^a-z0-9]+/g, ' ').split(' ').filter((x) => x.length > 2 && !skip.test(x)), onIt = (x) => t.includes(x.length > 5 ? ' ' + x.slice(0, 6) : ` ${x} `) /* a long word may be cut short, a short one must be whole: Kumar is not Kumaran */, named = (n) => { const w = words(n); return w.length > 0 && w.filter(onIt).length >= Math.ceil(w.length / 2); }, flat = t.replace(/ /g, ''), numbered = (n) => { const x = FC.norm(n).replace(/[^a-z0-9]+/g, ''); if (x.length < 4) return false; for (let i = flat.indexOf(x); i >= 0; i = flat.indexOf(x, i + 1)) if (!/\d/.test(flat[i + x.length] || '')) return true; return false; };
    const S = T('same amount'), N = T('name on the line'), R = T('number on the line'), away = (d) => { const n = Math.abs(diff(d, ln.date)); return n ? T('{n} days apart', { n }) : T('same day'); };
    const pays = db.where('payments', (p) => p.dir === (inn ? 'in' : 'out') && p.accId === ln.accId && !p.bankId && !gone.has(p.id) && Math.abs(diff(p.date, ln.date)) <= 5), sets = {}, known = (l) => put('known', l.map((p) => p.id), 100 - Math.abs(diff(l[0].date, ln.date)) * 2 + (named(l[0].party) ? 6 : 0), l[0].party, [S, away(l[0].date), named(l[0].party) ? N : ''], { sub: l.map((p) => p.no).filter(Boolean).join(' + ') });
    pays.filter((p) => same(p.amount)).forEach((p) => known([p]));
    /* one transfer typed in by hand can be several payments here: over several invoices (lot), more than was owed (with), or all from one name on one day (a guess, so only when that name is on the line and the line does not carry the number of another invoice that is still open) */
    let named2; const another = () => (named2 = named2 == null ? inn && X.openInvoices().some((i) => !i.credit && numbered(i.no) && !pays.some((p) => p.ref === i.id)) : named2);
    pays.forEach((p) => [p.lot && 'l' + p.lot, 'w' + (p.with || p.id), p.party && named(p.party) && !another() && `d${p.party}|${p.date}`].filter(Boolean).forEach((k) => (sets[k] = sets[k] || []).push(p)));
    FC.uniq(Object.values(sets).filter((l) => l.length > 1 && same(r2(sum(l, (p) => p.amount)))).map((l) => l.map((p) => p.id).join('|'))).forEach((k) => known(k.split('|').map((id) => db.get('payments', id))));
    let flag = null; const say = (id, text, cus) => { flag = { id, label: X.CHECKS[id], text, cus: (cus || []).filter(Boolean) }; };
    if (!o.length && inn) {
      const bal = (i) => (gone.has(i.id) ? 0 : X.balance(i)), cusOf = (c) => db.get('customers', c) || { id: c, name: '' }, open = X.openInvoices().filter((i) => !i.credit && bal(i) > 0.005), g = FC.group(open, (i) => i.cusId), lab = (c, x) => `${cusOf(c).name} ${x.map((i) => i.no).join(' + ')}`, late = (i) => (X.daysLate(i) ? T('{n} days late', { n: X.daysLate(i) }) : T('due {d}', { d: FC.fShort(i.due) }));
      // who paid: the one customer whose name is on the line (banks cut long names short), and which invoice numbers are on it
      const share = (n) => { const w = words(n); return w.length ? w.filter(onIt).length / w.length : 0; }, who = db.where('customers', (c) => c.type !== 'Counter' && named(c.name)).map((c) => ({ c, s: share(c.name) })).sort((a, b) => b.s - a.s), payer = who.length && (!who[1] || who[0].s > who[1].s) ? who[0].c : null;
      const all = db.where('invoices', (i) => !i.credit && i.status !== 'Draft' && i.status !== 'Cancelled'), pre = String((db.settings().numbering || {}).invoices || 'INV').replace(/[^A-Za-z0-9]/g, ''), asked = new RegExp(`\\b(?:inv(?:oice|ois)?|${pre})[\\s#:.-]*(?:no\\.?\\s*)?(\\d[\\d-]*(?: \\d{3,6}(?!\\d))?)((?:\\s*[/&,+]\\s*\\d{2,5}(?!\\d))*)`, 'i').exec(ln.desc); let found = all.filter((i) => numbered(i.no));
      /* the number without the company's own letters (INV-26-0012 for CPS-INV-26-0012), or only its last part (INV 021): when exactly one invoice fits. INV-26-0012/0015 names two */
      if (asked) { const flatNo = (x) => FC.norm(x).replace(/[^a-z0-9]/g, ''), tail = (i) => +(/(\d+)\D*$/.exec(i.no) || [])[1], digits = asked[1].replace(/\D/g, ''), one = (l) => { const o = l.filter((i) => bal(i) > 0.005), m = payer ? l.filter((i) => i.cusId === payer.id) : []; return l.length === 1 ? l : m.length === 1 ? m : o.length === 1 ? o : []; };
        if (!found.length && digits.length > 4) found = one(all.filter((i) => flatNo(i.no).endsWith(digits))); if (!found.length && digits.length < 5 && digits.length > 1) { const x = open.filter((i) => (!payer || i.cusId === payer.id) && tail(i) === +digits); if (x.length === 1) found = x; }
        if (found.length) (asked[2].match(/\d+/g) || []).forEach((n) => { const x = all.filter((i) => i.cusId === found[0].cusId && tail(i) === +n && !found.includes(i)); if (x.length === 1) found.push(x[0]); }); }
      const put1 = (l, score, why, x) => put('invoice', l.map((i) => i.id), score, lab(l[0].cusId, l), why, Object.assign({ cusId: l[0].cusId, sub: l.length === 1 ? late(l[0]) : '' }, x)), keep = (c) => put('advance', [], 10, T('Keep it for {c}', { c: c.name }), [T('money in advance')], { cusId: c.id, party: c.name }), rest = (v) => ({ sub: T('{a} kept in advance', { a: FC.rm(v) }) });
      if (found.length) {
        const mine = payer && found.filter((i) => i.cusId === payer.id), use = mine && mine.length ? mine : found, c = cusOf(use[0].cusId), due = use.filter((i) => i.cusId === c.id && bal(i) > 0.005).sort(FC.by((i) => i.due)), owed = r2(sum(due, bal)), nos = use.map((i) => i.no).join(', '), others = (id) => (g[id] || []).filter((i) => !due.includes(i)).sort(FC.by((i) => (same(bal(i)) ? '0' : '1') + i.due));
        if (payer && !(mine && mine.length)) { say('other', T('{n} belongs to {c}', { n: nos, c: c.name }), [payer.id, c.id]); others(payer.id).filter((i) => same(bal(i))).slice(0, 1).forEach((i) => put1([i], 70, [S, N])); if (due.length) put1(due, 60, [owed > amt + 0.005 ? T('part of it') : same(owed) ? S : '', R], owed < amt - 0.005 ? rest(r2(amt - owed)) : {}); others(payer.id).filter((i) => bal(i) >= amt - 0.005 && !same(bal(i))).slice(0, 1).forEach((i) => put1([i], 40, [N, T('part of it')], { part: true })); if (!g[payer.id]) keep(payer); }
        else if (!due.length) { say('twice', T('{n} is already paid', { n: nos }), [c.id]); others(c.id).filter((i) => bal(i) >= amt - 0.005).slice(0, 2).forEach((i) => put1([i], same(bal(i)) ? 70 : 40, [same(bal(i)) ? S : T('part of it'), N])); keep(c); }
        else if (amt > owed + 0.005) { const plus = others(c.id).find((i) => same(owed + bal(i))); if (plus) put1(due.concat(plus), 91, [T('{n} invoices add up to it', { n: due.length + 1 }), R]); else { say('over', T('{a} more than {n}', { a: FC.rm(r2(amt - owed)), n: due.map((i) => i.no).join(', ') }), [c.id]); put1(due, 60, [R], rest(r2(amt - owed))); } }
        else put1(due, same(owed) ? 98 : 90, [same(owed) ? S : T('part of it'), R, payer ? N : ''], same(owed) ? {} : { part: true, sub: T('{a} stays open', { a: FC.rm(r2(owed - amt)) }) });
      } else {
        Object.keys(g).forEach((c) => {
          const cus = cusOf(c), l = g[c].sort(FC.by((i) => i.due)), nm = payer ? payer.id === c : named(cus.name), con = !nm && !payer && cus.contact && named(cus.contact), by = con ? T('{w} is the contact there', { w: cus.contact }) : ''; let hit = 0;
          if (payer && !nm && g[payer.id]) return;      // the name is on the line and that customer owes something: nobody else's invoice is offered
          l.forEach((i) => { if (!same(bal(i))) return; hit++; put1([i], (nm ? 92 : con ? 78 : 60) - (hit > 1 ? 12 : 0), [S, nm ? N : by || T('no name on the line')], { con }); });
          // an invoice paid in parts: the next part of it
          if (!hit && nm) { const i = l.find((x) => { const n = X.nextPart(x); return n && same(n.amount) && !gone.has(x.id); }); if (i) { hit++; put1([i], 88, [T('the next part of it'), N], { part: true, sub: T('{a} stays open', { a: FC.rm(r2(bal(i) - amt)) }) }); } }
          if (hit || !(nm || con)) return;
          const s = l.slice(0, 14), two = []; for (let a = 0; a < s.length; a++) for (let b = a + 1; b < s.length; b++) { if (same(bal(s[a]) + bal(s[b]))) two.push([s[a], s[b]]); for (let d = b + 1; d < s.length; d++) if (same(bal(s[a]) + bal(s[b]) + bal(s[d]))) two.push([s[a], s[b], s[d]]); }
          if (!two.length && s.length > 3 && same(sum(l, bal))) two.push(l);
          if (two.length) put1(two[0], nm ? 91 : 74, [T('{n} invoices add up to it', { n: two[0].length }), nm ? N : by], { con }); else if (!nm) return; else if (sum(l, bal) > amt) put('invoice', l.filter((i, k) => sum(l.slice(0, k), bal) < amt).map((i) => i.id), 45, cus.name, [T('part of what they owe, oldest first'), N], { cusId: c, part: true }); else put1(l, 44, [N], rest(r2(amt - sum(l, bal))));
        });
        if (o.length && !payer && Math.max(...o.map((x) => x.score)) < 85) open.filter((i) => !same(bal(i)) && bal(i) > amt && bal(i) < amt * 1.04).sort(FC.by(bal)).slice(0, 2).forEach((i) => put1([i], 22, [T('{a} more than the line', { a: FC.rm(bal(i) - amt) })], { part: true }));
        o.sort(FC.by((x) => x.score, -1)); const b = o[0], full = b && b.score > 80;
        if (!full && asked && asked[1].replace(/\D/g, '').length > 2) { say('nonum', T('{n} is not in Flow', { n: asked[0].toUpperCase().trim() }), [payer && payer.id]); if (payer && !b) keep(payer); }
        else if (!full && payer) { const o2 = r2(sum(g[payer.id] || [], bal)); say(amt > o2 + 0.005 ? 'over' : 'amount', o2 <= 0.005 ? T('{c} owes nothing', { c: payer.name }) : amt > o2 ? T('{a} more than they owe', { a: FC.rm(r2(amt - o2)) }) : T('No invoice of this amount'), [payer.id]); if (!g[payer.id]) keep(payer); }
        else if (!full && b) say('name', b.con ? T('Paid by {w}, the contact at {c}', { w: cusOf(b.cusId).contact, c: cusOf(b.cusId).name }) : T('The amount fits, the name does not'), o.filter((x) => x.score >= 60).map((x) => x.cusId));
      }
    }
    if (!o.length && !inn) {
      db.where('bills', (b) => !gone.has(b.id) && X.billBalance(b) > 0.005 && same(X.billBalance(b))).forEach((b) => { const s = db.get('suppliers', b.supId) || { name: '' }, yes = X.payOk(b); put('bill', [b.id], (named(s.name) ? 92 : 60) + (numbered(b.ref) ? 6 : 0) - (yes ? 0 : 14), `${s.name} ${b.ref}`, [yes ? '' : T('not approved yet'), S, named(s.name) ? N : T('no name on the line'), numbered(b.ref) ? R : ''], { sub: T('due {d}', { d: FC.fShort(b.due) }), noYes: !yes }); });      // paid from the bank without a yes in Flow: never sure, a person looks at it
      db.where('claims', (c) => !gone.has(c.id) && c.status === 'Approved' && !X.claimRun(c) && same(X.claimTotal(c))).forEach((c) => put('claim', [c.id], named(FC.emp(c.empId)) ? 92 : 58, `${FC.emp(c.empId)} ${c.no}`, [S, named(FC.emp(c.empId)) ? N : ''], { sub: T('Staff claim') }));
      db.where('payruns', (p) => !gone.has(p.id) && p.status === 'Approved' && p.sum && same(p.sum.net)).forEach((p) => put('payrun', [p.id], 94, T('Payroll for {m}', { m: FC.fMonth(p.month + '-01') }), [S]));
      X.recurring(monthOf(ln.date)).filter((x) => !x.done && Math.abs(x.r.amount - amt) <= x.r.amount * 0.15 && (named(x.r.name) || Math.abs(diff(x.date, ln.date)) <= 4)).forEach((x) => put('expense', [], same(x.r.amount) ? 90 : 72, x.r.name, [same(x.r.amount) ? S : T('usually {a}', { a: FC.rm(x.r.amount) }), T('comes every month on day {n}', { n: x.r.day })], { v: { name: x.r.name, cat: x.r.cat || 'Office' }, sub: T('monthly cost') }));
      const rule = (db.settings().bankRules || []).find((r) => t.includes(' ' + r.has)); if (!o.length && rule) put('expense', [], 80, rule.name, [T('you chose this last time')], { v: { name: rule.name, cat: rule.cat }, sub: T(rule.cat) });
      if (!o.length && /\b(charges?|fee|fees|caj|commission|chrg)\b/.test(t)) put('expense', [], 70, T('Bank charges'), [T('the line says it is a charge')], { v: { name: 'Bank charges', cat: 'Office' }, sub: T('Office') });
    }
    o.sort(FC.by((x) => x.score, -1));
    return { sure: !flag && !!o[0] && o[0].score >= 85 && (!o[1] || o[0].score - o[1].score >= 8), options: o.slice(0, 3), flag };
  };

  /* an invoice paid in parts (invoice.parts = [{ due, amount }]): the first part that is not paid yet, or what is still missing of it */
  X.nextPart = (i) => { let to = 0; const paid = X.paid(i); for (const p of i.parts || []) { to = r2(to + p.amount); if (to > paid + 0.005) return { due: p.due, amount: r2(to - paid) }; } return null; };
  /* every open line of one account, sorted: sure = one clear answer, check = a person decides, none = nothing fits. Two lines never take the same invoice or payment: the second one is looked at again without it */
  let sorted = {}, kept = null; FC.on('change', () => { sorted = {}; kept = null; });      // worked out once for each change of the records: a statement can have hundreds of lines
  X.bankSort = (accId) => {
    const key = accId + today(); if (sorted[key]) return sorted[key];
    const used = new Set(), out = { sure: [], check: [], none: [] }, lines = db.where('bankLines', (l) => l.accId === accId && l.status === 'New').sort(FC.by((l) => l.date)), rest = [];
    const take = (l) => { const m = X.bankMatch(l, used); if (!m.sure) return m; m.options[0].ids.forEach((id) => { if (!m.options[0].part) used.add(id); }); out.sure.push({ l, m }); return null; };
    lines.forEach((l) => { if (take(l)) rest.push(l); }); rest.forEach((l) => { const m = take(l); if (m) out[m.options.length || m.flag ? 'check' : 'none'].push({ l, m }); }); out.sure.sort(FC.by((x) => x.l.date)); out.check.sort(FC.by((x) => (x.m.flag ? '0' : '1') + x.l.date)); return (sorted[key] = out);
  };
  /* customers with money on a statement that nobody has confirmed yet: customer id -> { amount, sure, flag, ids: the invoices it may be for }. They are not chased until somebody has looked (X.chase) */
  X.checking = () => {
    if (!FC.has('finance/bank')) return new Map(); if (kept && kept.day === today()) return kept.map; const map = new Map();
    const add = (c, l, x, ids) => { const r = map.get(c) || { amount: 0, sure: true, flag: null, ids: [] }; r.amount = r2(r.amount + l.amount); r.ids = r.ids.concat(ids); if (!x.sure) { r.sure = false; r.flag = r.flag || x.flag; } map.set(c, r); };
    FC.uniq(db.where('bankLines', (l) => l.status === 'New' && l.amount > 0).map((l) => l.accId)).forEach((a) => { const s = X.bankSort(a); s.sure.concat(s.check).filter((x) => x.l.amount > 0).forEach(({ l, m }) => { const o = m.options.filter((x) => x.cusId && x.score >= 45); (m.flag ? FC.uniq(m.flag.cus) : m.sure && m.options[0].cusId ? [m.options[0].cusId] : FC.uniq(o.map((x) => x.cusId))).forEach((c) => add(c, l, m, o.filter((x) => x.cusId === c).flatMap((x) => x.ids))); }); });
    kept = { day: today(), map }; return map;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);
