/* Flow Corporate: the papers a company sends out (quotation, invoice, purchase order, statement, payslip). One description per kind, drawn two ways:
   on screen (paper) and as a PDF made on this device (pdf). The company's own logo, colour and details come from Admin > Company. */
(function (root) {
  'use strict';
  const FC = root.FC, { h, db, T, ui } = FC;
  const X = FC.x;
  const co = () => db.settings().company || {};
  /* papers are written in English, letters in the language chosen for them: their dates and words follow that, not the screen */
  const inLang = (l, f) => { const keep = FC.sayIn; FC.sayIn = l; try { return f(); } finally { FC.sayIn = keep; } }, day = (d) => inLang('en', () => FC.fDate(d));

  /* ---------- what each paper says ---------- */
  function describe(kind, r, o) {
    const c = co(), p = o || {}, cus = db.get('customers', r.cusId || (kind === 'statement' ? r.id : '')), sup = db.get('suppliers', r.supId), t = r.items ? X.totals(r) : {};
    const toCus = cus ? [cus.name, cus.addr, cus.contact ? `Attn: ${cus.contact}` : '', cus.tin ? `TIN: ${cus.tin}` : ''] : [r.toName || ''];
    const lines = (cost) => (r.items || []).map((l, i) => [String(i + 1), l.desc, `${FC.num(l.qty, l.qty % 1 ? 2 : 0)} ${l.unit || ''}`.trim(), FC.num(l.price, 2), l.disc ? `${FC.r2(l.disc)}%` : '', FC.num(X.lineNet(l), 2)]);
    const head = ['No.', 'Description', 'Qty', 'Price (RM)', 'Disc.', 'Amount (RM)'];
    const sums = [['Subtotal', t.sub], t.off ? [`Discount${r.disc ? ` ${FC.r2(r.disc)}%` : ''}`, -t.off] : null, t.tax ? ['Service tax 8%', t.tax] : null, ['Total', t.total]].filter(Boolean);
    if (kind === 'quote') return { title: 'QUOTATION', no: r.no + (r.rev > 1 ? ` (Rev ${r.rev})` : ''), meta: [['Date', day(r.date)], ['Valid until', day(r.valid)], ['Sales person', FC.emp(r.by)]], to: toCus, ship: r.site ? ['Site', r.site] : null, head, lines: lines(), sums, opts: (r.options || []).length ? { title: 'Optional items (not in the total)', rows: r.options.map((l) => [l.desc, `${FC.num(l.qty, l.qty % 1 ? 2 : 0)} ${l.unit || ''}`.trim(), FC.num(X.lineNet(l), 2)]) } : null, foot: `Payment: ${r.terms || '50% deposit, balance on completion'}\nBank: ${c.bank || ''}\nWarranty: 12 months on installation. The maker's own warranty applies to the units.${r.note ? `\n${r.note}` : ''}`, signs: ['Accepted by (name, signature, company stamp)', `For ${c.name}`] };
    if (kind === 'invoice') return { title: r.credit ? 'CREDIT NOTE' : 'INVOICE', no: r.no, meta: r.credit ? [['Date', day(r.date)], ['For invoice', (db.get('invoices', r.credit) || {}).no || '']] : [['Date', day(r.status === 'Draft' ? FC.today() : r.date)], ['Due', day(X.dueAt(r))]].concat(r.status === 'Draft' ? [] : [['Status', X.invState(r)]]), to: toCus, head, lines: lines(), sums: r.credit ? sums : X.paid(r) ? sums.concat([['Paid', -X.paid(r)], ['Balance due', X.balance(r)]]) : r.status === 'Draft' && X.fromAdvance(r) ? sums.concat([['Paid in advance', -X.fromAdvance(r)], ['Balance due', FC.r2(X.toPay(r) - X.fromAdvance(r))]]) : sums, foot: `${r.credit ? 'This amount is taken off what you owe on the invoice above.' : `Please pay to ${c.bank || ''} and send us the payment slip.`}\nThis is a computer-generated document.${r.einv === 'Validated' && db.settings().demo ? '\nDemo document: not submitted to MyInvois.' : ''}` };
    if (kind === 'order') return { title: 'PURCHASE ORDER', no: r.no, meta: [['Date', day(r.date)], ['Deliver by', day(r.eta)], ['Ordered by', FC.emp(r.by)]], to: [sup ? sup.name : '', sup ? `Attn: ${sup.contact}` : ''], ship: ['Deliver to', `${c.name}\n${r.place || ''}`], head, lines: lines(), sums, foot: `Payment terms: ${sup ? sup.terms : 30} days.\nPlease write our order number on your delivery order and invoice.`, signs: ['Approved by', 'Received by supplier'] };
    if (kind === 'statement') { const inv = p.list; return { title: 'STATEMENT OF ACCOUNT', no: cus.name, meta: [['Date', day(FC.today())], ['Terms', `${cus.terms} days`]], to: toCus, head: ['Date', 'Invoice', 'Due', 'Days late', '', 'Balance (RM)'], lines: inv.map((i) => [day(i.date), i.no, day(i.due), X.daysLate(i) ? String(X.daysLate(i)) : '-', '', FC.num(X.balance(i), 2)]), sums: X.aging(inv).filter((a) => a.value).map((a) => [a.name, a.value]).concat([['Total owed', FC.sum(inv, X.balance)]]), foot: `Please pay to ${c.bank || ''}.\nIf you have already paid, thank you. Please send us the slip so we can update our records.` }; }
    return null;
  }

  /* ---------- on screen ---------- */
  function paper(kind, r, o) {
    const d = describe(kind, r, o), c = co();
    return h('div', { class: 'paper', style: FC.brandStyle() },
      h('div', { class: 'pt' }, h('div', { class: 'pco' }, c.logo ? h('img', { src: c.logo, alt: '' }) : h('span', { class: 'plogo', raw: ui.initials(c.name) }), h('div', { style: { minWidth: 0, overflowWrap: 'anywhere' } }, h('b', { raw: c.name }), h('p', { raw: [c.reg, c.addr, [c.phone, c.email].filter(Boolean).join('  ·  '), c.sst ? `SST: ${c.sst}` : ''].filter(Boolean).join('\n') }))),
        h('div', { class: 'pk' }, h('h2', { raw: d.title }), h('span', {}, h('b', { raw: d.no })), d.meta.map(([k, v]) => h('span', { raw: `${k}: ${v}` })))),
      h('div', { class: 'pto' }, h('div', {}, h('h5', { raw: kind === 'order' ? 'Supplier' : 'To' }), h('p', { raw: d.to.filter(Boolean).join('\n') })), d.ship ? h('div', {}, h('h5', { raw: d.ship[0] }), h('p', { raw: d.ship[1] })) : null),
      h('div', { class: 'tscroll' }, h('table', { class: d.head[0] === 'No.' ? 'pnum' : '' }, h('thead', {}, h('tr', {}, d.head.map((x, i) => h('th', { class: i > 1 ? 'r' : '', raw: x })))), h('tbody', {}, d.lines.map((l) => h('tr', {}, l.map((x, i) => h('td', { class: i > 1 ? 'r' : '', raw: x }))))))),
      h('div', { class: 'ptot' }, d.sums.map(([k, v], i) => h('div', { class: /^(Total|Balance due|Total owed)$/.test(k) ? 'g' : '' }, h('span', { raw: k }), h('span', { class: 'tnum', raw: FC.rm(v) })))),
      d.opts ? h('div', { class: 'tscroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', { raw: d.opts.title }), h('th', { class: 'r', raw: 'Qty' }), h('th', { class: 'r', raw: 'Amount (RM)' }))), h('tbody', {}, d.opts.rows.map((l) => h('tr', {}, l.map((x, i) => h('td', { class: i ? 'r' : '', raw: x }))))))) : null,
      d.signs ? h('div', { class: 'papersign' }, r.signed && kind === 'quote' ? h('div', {}, r.signed.img && h('img', { src: r.signed.img, alt: 'Signature', style: { height: '44px', display: 'block', marginTop: '-48px' } }), h('span', { raw: `${r.signed.name}, ${day(r.signed.at)}` })) : h('div', { raw: d.signs[0] }), h('div', { raw: d.signs[1] })) : null,
      h('div', { class: 'pft', raw: d.foot }));
  }

  /* ---------- as a PDF (A4), made on this device with the PDF library Flow already carries ---------- */
  const latin = (s) => String(s == null ? '' : s).replace(/[–—−]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/·/g, '|').replace(/[^\n\x20-\x7e\xa0-\xff]/g, '');
  const rgb = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); const n = parseInt(m ? m[1] : '1737ad', 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  async function make() { await root.Lazy.need('jspdf'); return new root.jspdf.jsPDF({ unit: 'mm', format: 'a4' }); }
  function top(doc, title, no, meta) {
    const c = co(), col = rgb(c.color); let x = 16; const y = 16;
    if (c.logo) { try { const p = doc.getImageProperties(c.logo), k = Math.min(26 / p.width, 16 / p.height); doc.addImage(c.logo, p.fileType || 'PNG', 16, y - 2, p.width * k, p.height * k); x = 20 + p.width * k; } catch (e) { /* a logo the PDF maker can't read is left out */ } } else { doc.setFillColor(...col); doc.roundedRect(16, y - 2, 15, 15, 3, 3, 'F'); doc.setTextColor(255); doc.setFont('helvetica', 'bold').setFontSize(13); doc.text(latin(ui.initials(c.name)), 23.5, y + 7.2, { align: 'center' }); x = 35; }
    doc.setTextColor(27, 40, 73).setFont('helvetica', 'bold').setFontSize(11.5); doc.text(latin(c.name), x, y + 2); doc.setFont('helvetica', 'normal').setFontSize(8.2).setTextColor(93, 107, 140);
    const info = [c.reg, ...(c.addr || '').split('\n'), [c.phone, c.email].filter(Boolean).join('  |  ')].filter(Boolean).map(latin); info.forEach((t, i) => doc.text(t, x, y + 6.6 + i * 3.9));
    doc.setTextColor(...col).setFont('helvetica', 'bold').setFontSize(16); doc.text(latin(title), 194, y + 3, { align: 'right' }); doc.setTextColor(27, 40, 73).setFontSize(9.5); doc.text(latin(no), 194, y + 9, { align: 'right' }); doc.setFont('helvetica', 'normal').setFontSize(8.6).setTextColor(93, 107, 140); meta.forEach(([k, v], i) => doc.text(latin(`${k}: ${v}`), 194, y + 13.6 + i * 4.2, { align: 'right' }));
    return Math.max(y + 10 + info.length * 4, y + 16 + meta.length * 4.2);
  }
  async function pdf(kind, r, o) {
    const d = describe(kind, r, o), c = co(), col = rgb(c.color), doc = await make(); let y = top(doc, d.title, d.no, d.meta) + 4;
    const label = (t, x, yy) => { doc.setFont('helvetica', 'bold').setFontSize(8).setTextColor(122, 136, 168); doc.text(t, x, yy); doc.setFont('helvetica', 'normal').setFontSize(9.4).setTextColor(27, 40, 73); };
    label(kind === 'order' ? 'Supplier' : 'To', 16, y); const to = d.to.filter(Boolean).flatMap((t) => doc.splitTextToSize(latin(t), 84)); doc.text(to, 16, y + 4.6); let y2 = y + 4.6 + to.length * 4.2; if (d.ship) { label(d.ship[0], 112, y); const s = doc.splitTextToSize(latin(d.ship[1]), 82); doc.text(s, 112, y + 4.6); y2 = Math.max(y2, y + 4.6 + s.length * 4.2); } y = y2 + 5;
    const xs = [16, 26, 122, 146, 163, 194], al = ['left', 'left', 'right', 'right', 'right', 'right'], pos = kind === 'statement' ? [16, 42, 84, 130, 150, 194] : xs, als = kind === 'statement' ? ['left', 'left', 'left', 'right', 'right', 'right'] : al;
    const headRow = () => { doc.setFont('helvetica', 'bold').setFontSize(8.2).setTextColor(93, 107, 140); d.head.forEach((t, i) => doc.text(latin(t), pos[i], y, { align: als[i] })); doc.setDrawColor(...col).setLineWidth(0.5); doc.line(16, y + 2, 194, y + 2); y += 7; doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(27, 40, 73); };
    headRow();
    d.lines.forEach((l) => { const w = doc.splitTextToSize(latin(l[1]), kind === 'statement' ? 40 : 82), ht = w.length * 4.2 + 2.6; if (y + ht > 272) { doc.addPage(); y = 20; headRow(); } l.forEach((t, i) => doc.text(i === 1 ? w : latin(t), pos[i], y, { align: als[i] })); y += ht; doc.setDrawColor(230, 236, 246).setLineWidth(0.2); doc.line(16, y - 3.6, 194, y - 3.6); });
    if (y > 225) { doc.addPage(); y = 22; } y += 3;
    d.sums.forEach(([k, v]) => { const big = /^(Total|Balance due|Total owed)$/.test(k); if (big) { doc.setDrawColor(190, 200, 222).setLineWidth(0.3); doc.line(128, y - 4, 194, y - 4); } doc.setFont('helvetica', big ? 'bold' : 'normal').setFontSize(big ? 11.5 : 9.4).setTextColor(27, 40, 73); doc.text(latin(k), 128, y); doc.text(latin(FC.rm(v)), 194, y, { align: 'right' }); y += big ? 7.4 : 5.4; });
    if (d.opts) { if (y + 14 + d.opts.rows.length * 6 > 272) { doc.addPage(); y = 22; } y += 5; doc.setFont('helvetica', 'bold').setFontSize(8.2).setTextColor(93, 107, 140); doc.text(latin(d.opts.title), 16, y); doc.setDrawColor(190, 200, 222).setLineWidth(0.3); doc.line(16, y + 2, 194, y + 2); y += 7; doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(27, 40, 73); d.opts.rows.forEach((l) => { doc.text(doc.splitTextToSize(latin(l[0]), 110)[0], 16, y); doc.text(latin(l[1]), 146, y, { align: 'right' }); doc.text(latin(l[2]), 194, y, { align: 'right' }); y += 5.4; }); }
    y += 5; doc.setFont('helvetica', 'normal').setFontSize(8.6).setTextColor(93, 107, 140); const f = doc.splitTextToSize(latin(d.foot), 178); doc.text(f, 16, y); y += f.length * 4 + 18;
    if (d.signs) { if (y > 270) { doc.addPage(); y = 50; } if (r.signed && kind === 'quote') { try { doc.addImage(r.signed.img, 'PNG', 18, y - 15, 42, 14); } catch (e) { /* no picture */ } } doc.setDrawColor(150, 165, 195).setLineWidth(0.3); doc.line(16, y, 92, y); doc.line(118, y, 194, y); doc.setFontSize(8); doc.text(latin(r.signed && kind === 'quote' ? `${r.signed.name}, ${day(r.signed.at)}` : d.signs[0]), 16, y + 4.4); doc.text(latin(d.signs[1]), 118, y + 4.4); }
    foot(doc); return doc.output('blob');
  }
  function foot(doc) { const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFont('helvetica', 'normal').setFontSize(7.4).setTextColor(150, 160, 185); doc.text(`Page ${i} of ${n}`, 194, 290, { align: 'right' }); if (db.settings().demo) doc.text('Sample document from the Flow Corporate demo. Not a real transaction.', 16, 290); } }

  async function payslipPdf(run, row) {
    const e = db.get('employees', row.id), doc = await make(), col = rgb(co().color); let y = top(doc, 'PAYSLIP', FC.fMonth(run.month + '-01'), [['Paid on', day(run.date)], ['Bank', e.bank ? '****' + e.bank.slice(-4) : '-']]) + 5;
    const kv = [['Name', e.name], ['Position', e.position], ['IC / passport', e.ic || '-'], ['EPF no.', e.epf || '-'], ['Tax no.', e.tax || '-'], ['Joined', day(e.joined)]]; kv.forEach(([k, v], i) => { const x = i % 2 ? 108 : 16, yy = y + Math.floor(i / 2) * 5.6; doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(93, 107, 140); doc.text(k, x, yy); doc.setTextColor(27, 40, 73); doc.text(latin(v), x + 28, yy); }); y += 24;
    const col2 = (title, rows, x) => { let yy = y; doc.setFont('helvetica', 'bold').setFontSize(9.4).setTextColor(...col); doc.text(title, x, yy); doc.setDrawColor(...col).setLineWidth(0.4); doc.line(x, yy + 2, x + 84, yy + 2); yy += 8; rows.filter((r) => r[1]).forEach(([k, v]) => { doc.setFont('helvetica', 'normal').setFontSize(9.2).setTextColor(27, 40, 73); doc.text(k, x, yy); doc.text(FC.num(v, 2), x + 84, yy, { align: 'right' }); yy += 5.8; }); return yy; };
    const a = col2('Earnings (RM)', [['Basic pay', row.basic], ['Allowance', row.allow], [`Overtime (${row.otH} h)`, row.ot], ['Bonus or commission', row.bonus], ['Claims paid back', row.refund]], 16), b = col2('Deductions (RM)', [['EPF', row.epf], ['SOCSO', row.socso], ['LINDUNG 24 Jam', row.skbbk], ['EIS', row.eis], ['PCB (tax)', row.pcb], [`Unpaid leave (${row.unpaidD} days)`, row.unpaid], ['Other', row.deduct]], 110); y = Math.max(a, b) + 4;
    doc.setFillColor(244, 247, 255); doc.roundedRect(16, y, 178, 15, 3, 3, 'F'); doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(27, 40, 73); doc.text('Net pay', 22, y + 9.4); doc.text(`RM ${FC.num(row.net, 2)}`, 188, y + 9.4, { align: 'right' }); y += 23; doc.setFont('helvetica', 'normal').setFontSize(8.8).setTextColor(93, 107, 140); doc.text(`Paid by the company on top: EPF ${FC.num(row.eEpf, 2)}  |  SOCSO ${FC.num(row.eSocso, 2)}  |  EIS ${FC.num(row.eEis, 2)}`, 16, y); foot(doc); return doc.output('blob');
  }

  /* ---------- buttons ---------- */
  const fileName = (kind, r) => `${{ quote: 'Quotation', invoice: 'Invoice', order: 'Purchase order', statement: 'Statement' }[kind]} ${r.no || r.name}.pdf`.replace(/[\\/:*?"<>|]+/g, '-');
  let making = false;      // the first PDF takes a moment (the PDF maker loads first): a second tap meanwhile must not save it twice
  const once = async (fn) => { if (making) return; making = true; try { await fn(); } finally { making = false; } };
  async function save(kind, r, o) { await once(async () => { try { ui.download(fileName(kind, r), await pdf(kind, r, o)); ui.toast('PDF saved to your Downloads'); } catch (e) { console.error(e); ui.toast('The PDF could not be made. Check the connection and try again.', { tone: 'bad' }); } }); }
  async function savePayslip(run, row) { await once(async () => { try { ui.download(`Payslip ${run.month} ${FC.emp(row.id)}.pdf`, await payslipPdf(run, row)); ui.toast('PDF saved to your Downloads'); } catch (e) { console.error(e); ui.toast('The PDF could not be made. Check the connection and try again.', { tone: 'bad' }); } }); }
  function preview(kind, r, o) { ui.panel({ title: () => (r.no || (db.get('customers', r.cusId) || r).name), wide: true, live: false, body: () => paper(kind, r, o), foot: (api) => [ui.btn('Close', { onclick: () => api.close() }), ui.btn('Save as PDF', { icon: 'download', kind: 'primary', onclick: () => save(kind, r, o) })] }); }

  /* a message ready to send: shown first, changed freely, and it only leaves when the person presses send in their own WhatsApp or email.
     In the demo no number is filled in, so a test can't reach a stranger */
  function message(o) {                                 // { title, to: { name, phone, email }, texts: { en, ms, zh }, lang, onsent, subject }
    const langs = Object.keys(o.texts); let lang = langs.includes(o.lang) ? o.lang : langs[0]; let text = o.texts[lang]; const mine = {}, own = () => Object.keys(o.texts).some((l) => (l === lang ? text : l in mine ? mine[l] : o.texts[l]) !== o.texts[l]);      // what was changed in one language is still there after a look at another
    const names = { en: 'English', ms: 'Bahasa Malaysia', zh: '中文' };
    const p = ui.panel({ title: o.title || 'Message', sub: o.to ? o.to.name : '', live: false, center: !o.wide, keep: () => o.typed || own(), body: () => { const a = h('textarea', { rows: 9, 'aria-label': 'Message', oninput: (e) => { text = e.target.value; } }); a.value = text; return [langs.length > 1 ? ui.segments(langs.map((l) => ({ id: l, name: names[l] })), lang, (l) => { mine[lang] = text; lang = l; text = l in mine ? mine[l] : o.texts[l]; p.paint(); }, 'Language') : null, a, o.note ? ui.note('info', o.note) : null, db.settings().demo ? h('p', { class: 'mut small gapless' }, 'Demo: WhatsApp opens without a number, so you choose who gets it.') : null]; },
      foot: (api) => { const sent = (how) => { if (o.onsent) o.onsent(how, text, lang); api.close(); }; return [ui.btn('Copy', { icon: 'copy', onclick: () => ui.copy(text) }), o.to && o.to.email ? ui.btn('Email', { icon: 'mail', onclick: () => { ui.mail(o.to.email, o.subject || o.title, text); sent('Email'); } }) : null, ui.btn('WhatsApp', { icon: 'whatsapp', kind: 'primary', onclick: () => { ui.wa(db.settings().demo ? '' : o.to && o.to.phone, text); sent('WhatsApp'); } })]; } });
    return p;
  }

  FC.docs = { inLang, describe, paper, pdf, save, savePayslip, preview, message, kit: { make, top, foot, latin, rgb } };      // kit: for a paper only one module makes (the job report)
})(window);
