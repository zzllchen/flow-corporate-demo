/* Flow Corporate: invoices this company made in another program (AutoCount, SQL, Bukku, Excel ...), read from their PDF so Collect and Bank match can work with them.
   Every program draws its invoice differently, so nothing is known beforehand: the words on the paper (English, Malay, Chinese) say what stands beside or under them. What was not found is
   named in "missing" and a person fills it in: nothing is guessed silently. No drawing here (tests: corp/tests/papers.test.js). The screen is Upload files (modules/upload.js). */
(function (root) {
  'use strict';
  const FC = root.FC, { db, r2, addDays, today, diff } = FC, X = FC.x, { money, day, isMoney, pdfLines } = X.readParts;

  /* ---------- the words that name a box on the paper ---------- */
  const LAB = {
    no: /^(?:tax\s*)?(?:invoice|inv|invois|bill|doc(?:ument)?)\.?\s*(?:number|num|no|nombor|#)(?![a-z])\.?|^(?:no|nombor)\.?\s*(?:invois|invoice)(?![a-z])|^发票(?:号码?|编号)/i,
    due: /^(?:payment\s*)?due(?:\s*(?:date|on|by))?(?![a-z])|^date\s*due(?![a-z])|^(?:please\s*)?pay(?:ment)?\s*(?:by|before)(?![a-z])|^tarikh\s*(?:akhir|matang|tamat)(?:\s*bayaran)?(?![a-z])|^(?:到期日?|付款期限)/i,
    date: /^(?:(?:tax\s*)?invoice|inv|bill|issue|doc(?:ument)?)?\.?\s*date(?:\s*of\s*issue|\s*issued)?(?![a-z])(?!\s*due)|^(?:issued|dated)(?:\s*on)?(?![a-z])|^tarikh(?:\s*invois)?(?![a-z])|^(?:开票|发票)?日期/i,
    terms: /^(?:payment\s*|credit\s*)?terms?(?:\s*of\s*payment|\s*\(days\))?(?![a-z])|^(?:terma|syarat)(?:\s*(?:bayaran|kredit))?(?![a-z])|^付款(?:条件|方式)/i,
    to: /^(?:bill(?:ed)?|sold|invoiced?|charge)\s*to(?![a-z])|^to\s*(?::|$)|^m\/s(?![a-z])|^messrs(?![a-z])|^kepada(?![a-z])|^(?:customer|client|pelanggan)(?:\s*(?:name|nama))?\s*(?::|$)|^nama\s*pelanggan(?![a-z])|^(?:客户|买方)(?:名称)?/i,
    attn: /^att(?:n|ention|entn)(?![a-z])|^contact(?:\s*person)?(?![a-z])|^u\/p(?![a-z])/i, email: /^(?:client\s*|customer\s*)?e-?mail(?![a-z])/i, phone: /^(?:tel(?:ephone)?|phone|h\/?p|mobile|contact\s*no)(?![a-z])/i,
    other: /^(?:ship|deliver(?:y|ed)?)\s*(?:to|date|address)?(?![a-z])|^(?:p\.?o\.?|d\.?o\.?|purchase\s*order|your\s*(?:ref|order)|our\s*(?:ref|d\/?o)|order|ref(?:erence)?|sales(?:man|person|\s*agent)?|agent|page|currency|account|a\/c|customer\s*(?:no|code|id|acc)|(?:sst|gst|tin|brn|reg(?:istration)?|roc|ssm)(?:\s*(?:no|id|number))?|description|item|qty|quantity|unit\s*price|amount)(?![a-z])/i,
  };
  const lab = (s) => { const t = String(s).trim(); return ['due', 'no', 'terms', 'date', 'to', 'attn', 'email', 'phone', 'other'].find((k) => LAB[k].test(t)) || ''; };
  const rest = (s, k) => String(s).trim().replace(LAB[k], '').replace(/^[\s:：.#)-]+/, '').trim();
  /* what belongs to a label: behind it in the same piece, else the next piece to the right, else the piece under it */
  function read(lines, k, fits) {
    for (let i = 0; i < lines.length; i++) for (let j = 0; j < lines[i].cells.length; j++) {
      const c = lines[i].cells[j]; if (lab(c.s) !== k) continue; const own = rest(c.s, k); if (own) { const v = fits(own, i, c); if (v) return v; if (k !== 'date' && k !== 'due') continue; }
      const right = lines[i].cells.slice(j + 1).find((x) => /[\p{L}\p{N}]/u.test(x.s)); if (right && right.x - c.x1 < 190 && !lab(right.s)) { const v = fits(right.s.replace(/^[\s:：]+/, '').trim(), i, right); if (v) return v; }
      for (let n = i + 1; n <= i + 2 && n < lines.length && lines[n].pg === lines[i].pg && lines[i].y - lines[n].y < 42; n++) { const under = lines[n].cells.find((x) => x.x < c.x1 + 14 && x.x1 > c.x - 14); if (under && !(lab(under.s) && lab(under.s) !== 'to')) { const v = fits(under.s, n, under); if (v) return v; } }
    }
    return '';
  }
  const core = (s) => FC.norm(s).replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\b(sdn|bhd|berhad)\b/g, ' ').replace(/\s+/g, ' ').trim(), plain = (s) => FC.norm(s).replace(/[^a-z0-9]/g, '');
  const number = (s) => { const m = /^#?\s*([A-Z0-9][A-Z0-9/_.-]*(?: ?[-/] ?[A-Z0-9]+)*)/i.exec(String(s)), t = m ? m[1].replace(/\s/g, '').replace(/[.\-/_]+$/, '') : ''; return /\d/.test(t) && t.length > 1 && t.length < 32 && !day(t) && !isMoney(t) ? t : ''; };
  const aDay = (s) => day(String(s).replace(/^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+/i, '').trim());

  /* one invoice from its lines */
  function one(lines) {
    const text = lines.map((l) => l.text).join('\n'), first = lines.slice(0, 14).map((l) => l.text).join('\n'), o = { no: '', date: '', due: '', terms: null, name: '', attn: '', email: '', phone: '', total: null, tax: 0, rate: 0, parts: [], missing: [], look: [], why: '' }, us = core((db.settings().company || {}).name || ''), cash = (l) => l.cells.filter((c) => isMoney(c.s)).map((c) => Math.abs(money(c.s).v));
    o.no = read(lines, 'no', number); o.date = read(lines, 'date', aDay); o.due = read(lines, 'due', aDay);
    const t = read(lines, 'terms', (s) => (/\d|cash|c\.?o\.?d|immediate|tunai|现金/i.test(s) ? s : '')) || (/\bnet\s*\d{1,3}\b|\b\d{1,3}\s*(?:days|hari)\b/i.exec(text) || [''])[0], n = /(\d{1,3})\s*(?:days?|hari|天)?/i.exec(t.replace(/\d+\s*%/g, '')); o.terms = /cash|c\.?o\.?d|immediate|tunai|现金/i.test(t) ? 0 : n && +n[1] <= 180 ? +n[1] : null;
    // who it is for: a name, not an address, a number or our own name
    const person = (s, i, c) => { const v = s.replace(/^(?:m\/s|messrs|to|name|nama)\b[\s.:]*/i, '').replace(/\s{2,}.*$/, '').replace(/\s*\([\d\w-]{6,}\)\s*$/, '').trim(); if (!/\p{L}{2}/u.test(v) || v.length > 90 || lab(v) || /^(?:no\.?\s*\d|lot\b|level\b|unit\b|jalan\b|\d)/i.test(v)) return ''; return { v, i, x: c.x }; };
    const who = read(lines, 'to', person); if (who) o.name = who.v;
    if (!o.name) { const k = ` ${core(text)} `, c = db.where('customers', (x) => x.type !== 'Counter' && core(x.name).length > 5 && k.includes(` ${core(x.name)} `)).sort((a, b) => b.name.length - a.name.length)[0]; if (c) o.name = c.name; }
    o.attn = read(lines, 'attn', (s) => (/\p{L}{2}/u.test(s) && !/\d{4}/.test(s) ? s.slice(0, 60) : '')); const from = who ? lines.slice(who.i, who.i + 8).map((l) => l.cells.filter((c) => Math.abs(c.x - who.x) < 60 || lab(c.s) === 'email').map((c) => c.s).join(' ')).join('\n') : ''; o.email = ((/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(from) || [''])[0]).toLowerCase(); o.phone = (/(?:tel|phone|h\/?p|mobile)\D{0,6}(\+?[\d][\d -]{7,14}\d)/i.exec(from) || ['', ''])[1];
    // the amount: what is due, else the grand total, else a plain "total"
    const RANK = [/(?:amount|balance|total)\s*(?:due|payable|outstanding)|jumlah\s*(?:perlu|yang perlu|kena)\s*dibayar|应付/i, /grand\s*total|nett?\s*total|total\s*(?:amount|incl)|invoice\s*total|total\s*\(?(?:rm|myr)|jumlah\s*(?:besar|keseluruhan)|总(?:计|额)|合计/i, /^\s*(?:total|jumlah)(?![a-z])/i], NOT = /sub\s*-?\s*total|excl|before\s*(?:tax|sst)|discount|diskaun|\bqty\b|quantity|total\s*(?:tax|sst|items?)|jumlah\s*(?:kecil|cukai)/i;
    for (const re of RANK) { const v = lines.flatMap((l, i) => { const at = l.cells.find((c) => re.test(c.s) && !NOT.test(c.s)); if (!at) return []; const m = cash(l); if (m.length) return [m[m.length - 1]]; const inside = /(\d{1,3}(?:,\d{3})*\.\d{2})\s*$/.exec(at.s); if (inside) return [money(inside[1]).v]; const next = lines[i + 1], under = next && next.pg === l.pg && next.cells.filter((c) => isMoney(c.s) && c.x < at.x1 + 60 && c.x1 > at.x - 20).pop(); return under ? [Math.abs(money(under.s).v)] : []; }).filter((x) => { if (!x && re === RANK[0]) o.zero = true; return x > 0; }); if (o.zero && !v.length) o.why = 'paid'; if (v.length) { o.total = v[v.length - 1]; break; } }
    if (o.total == null) { const all = lines.flatMap(cash); if (all.length) { o.total = Math.max(...all); o.look.push('total'); } }
    const taxes = new Set(); lines.forEach((l) => { if (/(?:service|sales)\s*tax|\bs\.?s\.?t\b|\bcukai\b|销售税|服务税/i.test(l.text) && !/total\s*(?:incl|excl)|\bincl|\bexcl|before/i.test(l.text)) { const m = cash(l); const again = m.length && l.text.match(/(\d{1,2}(?:\.\d+)?)\s*%/), key = m.length ? `${m[m.length - 1]} ${again ? +again[1] : ''}` : ''; if (m.length && !taxes.has(key) && m[m.length - 1] < (o.total || 0) * 0.2) { taxes.add(key); o.tax = r2(o.tax + m[m.length - 1]); const p = /(\d{1,2}(?:\.\d+)?)\s*%/.exec(l.text); if (p) o.rate = +p[1]; } } });
    if (o.tax) { const net = r2(o.total - o.tax), k = [o.rate, 6, 8, 5, 10].find((x) => x && Math.abs(r2((net * x) / 100) - o.tax) < 0.03); if (k) o.rate = k; else if (!(o.rate && (o.tax * 100) / o.rate <= net + 0.05)) { o.tax = 0; o.rate = 0; o.look.push('total'); } } else o.rate = 0;      // a tax that does not fit the amounts is not written down
    // paid in parts: "Deposit (30%)  due 07/01/2027  300.00". Flow keeps one day, the last one
    const parts = lines.map((l) => ({ d: (/\bdue\s+(?:on\s+|by\s+)?(\d{1,2}[-/. ]\w{2,9}[-/. ]\d{2,4}|\d{4}-\d{2}-\d{2})/i.exec(l.text) || [])[1], m: cash(l) })).filter((x) => x.d && x.m.length && x.m[x.m.length - 1] <= (o.total || 0) + 0.005).map((x) => ({ due: aDay(x.d), amount: x.m[x.m.length - 1] })).filter((x) => x.due).sort(FC.by((x) => x.due)); if (parts.length > 1 && Math.abs(parts.reduce((n, x) => n + x.amount, 0) - (o.total || 0)) < 0.02) o.parts = parts; if (parts.length > 1 || (parts.length && !o.due)) o.due = parts[parts.length - 1].due;
    if (!o.due && o.date && o.terms != null) o.due = addDays(o.date, o.terms); if (o.due && o.date && o.due < o.date) { o.due = ''; }
    // papers that are not one of our invoices
    if (/credit\s*note|nota\s*kredit|贷项/i.test(first)) o.why = 'credit'; else if (us && o.name && (core(o.name) === us || core(o.name).startsWith(us + ' ') || us.startsWith(core(o.name) + ' '))) o.why = 'bill'; else if (!o.no && !/invoice|invois|发票/i.test(text)) o.why = 'other'; else if (/\b(?:USD|SGD|EUR|GBP|AUD|CNY|RMB|THB|IDR|JPY)\b|\b(?:US|S)\$/.test(text) && !/\b(?:RM|MYR)\b/.test(text)) o.why = 'foreign';
    ['no', 'name', 'date', 'total'].forEach((k) => { if (!o[k]) o.missing.push(k); }); return o;
  }
  /* a file may hold many invoices, one after another: a page with another number starts the next one. why = 'picture' (a scan) | 'credit' | 'bill' (it is addressed to us) | 'other' (not an invoice) */
  X.readInvoicePdf = (pages) => {
    const lines = pdfLines(pages); if (lines.reduce((n, l) => n + l.text.length, 0) < 30) return [{ why: 'picture', missing: [], look: [] }];
    const groups = []; pages.forEach((p, pg) => { const l = lines.filter((x) => x.pg === pg); if (!l.length) return; const no = read(l, 'no', number), last = groups[groups.length - 1]; if (last && (!no || no === last.no)) last.l.push(...l); else groups.push({ no, l }); }); return groups.map((g) => one(g.l));
  };

  /* ready to save? cus = the customer on file (null = a new one). state: ok | fill (something is missing) | have (this number is in Flow already) | locked (that month is closed) | not (not one of our invoices) */
  X.invoiceIn = (v, before) => {
    const same = v.cusId ? db.get('customers', v.cusId) : v.cusId === 'new' || !v.name ? null : (X.sameCustomer({ name: v.name })[0] || {}).c || null, miss = []; if (!v.no) miss.push('no'); if (!same && !v.name) miss.push('name'); if (!v.date || v.date > today()) miss.push('date'); if (!v.due || (v.date && v.due < v.date)) miss.push('due'); if (!(v.total > 0)) miss.push('total');
    const n = plain(v.no), have = n ? db.find('invoices', (i) => !i.credit && plain(i.no) === n) : null, twice = n && (before || []).some((x) => x !== v && plain(x.no) === n); return { cus: same, miss, have, state: v.why ? 'not' : have || twice ? 'have' : miss.length ? 'fill' : X.locked(v.date) ? 'locked' : 'ok' };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);
