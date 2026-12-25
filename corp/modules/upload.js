/* Flow Corporate, Upload files: two boxes side by side, the invoices this company sent (made in another program) and the bank statement. Collect, Invoices and Bank match open it.
   Reading: X.readInvoicePdf (core/papers.js) and X.readStatementPdf (core/bank.js), on this device. Nothing is saved before a person has seen the list. Saving: FC.flow.addInvoices. */
(function (root) {
  'use strict';
  const FC = root.FC, { h, icon, T, db, ui, rm, sum, r2, today, addDays } = FC, X = FC.x, F = FC.flow, M = FC.money;
  const mayInv = () => FC.sees('finance/invoices', 'edit'), mayBank = () => FC.sees('finance/bank', 'full'), isPdf = (f) => /pdf/i.test(f.type) || /\.pdf$/i.test(f.name || '');
  const NAME = { no: 'Invoice number', name: 'Customer', date: 'Date', due: 'Due date', total: 'Amount' };
  const WHY = { picture: 'A scan, not text. Type it in', credit: 'A credit note. Make it on the invoice in Flow', bill: 'A bill to you. Add it under Supplier bills', other: 'Not an invoice', paid: 'Already paid: nothing left to collect', foreign: 'Not in ringgit. Type it in with the ringgit amount', statement: 'A bank statement. Drop it in the other box', locked: 'It has a password', big: 'The file is too big', long: 'Too many pages', broken: 'It can\'t be opened', type: 'Only PDF files' };

  /* ---------- the list of what was read: tick, correct, add ---------- */
  function review(files) {
    const rows = [], st = { read: 0, of: files.length, busy: true, turn: 0 }; let p = null;
    const look = () => rows.forEach((r, i) => { r.s = X.invoiceIn(r.v, rows.slice(0, i).filter((x) => !x.v.why).map((x) => x.v)); if (r.s.state !== 'ok') r.on = false; });
    const chosen = () => rows.filter((r) => r.on && r.s.state === 'ok'), ready = () => rows.some((r) => r.s.state === 'ok'), RANK = { fill: 0, not: 1, locked: 1, ok: 2, have: 3 };
    const put = (v, file) => { rows.push({ v: Object.assign({ missing: [], look: [], file }, v), on: true }); look(); };
    function change(r) {
      const v = r.v, vals = { cusId: r.s.cus ? r.s.cus.id : 'new', name: v.name || '', no: v.no || '', date: v.date || '', due: v.due || '', total: v.total };
      ui.formPanel({ title: v.no || 'Invoice', sub: v.file, one: true, values: vals, save: 'Save', fields: [{ k: 'cusId', label: 'Customer', type: 'select', need: true, options: () => [{ id: 'new', name: T('A new customer') }].concat(db.where('customers', (c) => c.type !== 'Counter').sort(FC.by((c) => c.name)).map((c) => ({ id: c.id, name: c.name, raw: 1 }))) }, { k: 'name', label: 'Their name', show: (x) => x.cusId === 'new' }, { k: 'no', label: 'Invoice number', need: true }, { k: 'date', label: 'Date', type: 'date', need: true, max: today() }, { k: 'due', label: 'Due date', type: 'date', need: true }, { k: 'total', label: 'Amount', type: 'money', need: true, min: 0 }],
        onsave: (x) => { if (x.cusId === 'new' && !String(x.name || '').trim()) { ui.toast('Please type the customer\'s name', { tone: 'bad' }); return false; } if (x.due < x.date) { ui.toast('The due date is before the invoice date', { tone: 'bad' }); return false; } if (Math.abs((+x.total || 0) - (v.total || 0)) > 0.005) Object.assign(v, { tax: 0, rate: 0, parts: [] }); if (x.due !== v.due) v.parts = []; Object.assign(v, x, { total: r2(+x.total), why: '', look: [] }); r.on = true; look(); p.paint(); return true; } });
    }
    function row(r) {
      const v = r.v, s = r.s, ok = s.state === 'ok', off = s.state === 'have', name = s.cus ? s.cus.name : v.name || v.no || v.file, facts = [v.no, v.date ? FC.fShort(v.date) : '', v.due ? T('due {d}', { d: FC.fShort(v.due) }) : '', v.no ? '' : v.file].filter(Boolean).join(' · ');
      const pill = s.state === 'not' ? null : off ? ui.pill('Already in Flow', 'idle') : s.state === 'locked' ? ui.pill('That month is locked', 'bad') : s.state === 'fill' ? ui.pill(T('Fill in: {l}', { l: s.miss.map((k) => T(NAME[k])).join(', ') }), 'wait') : v.look.length ? ui.pill('Check the amount', 'wait') : s.cus ? null : ui.pill('New customer', 'go');
      const mark = ok ? h('input', { type: 'checkbox', checked: r.on, 'aria-label': name, onchange: (e) => { r.on = e.target.checked; foot(); } }) : h('span', { class: 'iic ' + (off ? '' : 'wait') }, icon(off ? 'check' : 'warn'));
      return h('div', { class: 'upl-row' + (ok ? '' : ' no') }, h('label', { class: 'upl-tick' }, mark), h('div', { class: 'upl-what' }, h('b', { raw: name }), h('small', {}, s.state === 'not' ? T(WHY[v.why]) + (v.name || v.no ? ` · ${v.file}` : '') : h('span', { raw: facts })), pill), v.total && s.state !== 'not' ? h('span', { class: 'upl-amt tnum', raw: rm(v.total) }) : null, off || ['credit', 'bill', 'statement'].includes(v.why) ? h('span', { class: 'upl-gap' }) : ui.btn('', { icon: 'edit', small: true, kind: 'plain', label: 'Change', onclick: () => change(r) }));
    }
    const foot = () => p && p.paint();
    p = ui.panel({ title: () => (st.busy ? T('Reading {a} of {b}', { a: Math.min(st.read + 1, st.of), b: st.of }) : st.of === 1 && rows.every((r) => r.s.state === 'not' && !['credit', 'bill', 'statement', 'other'].includes(r.v.why)) ? T('This file can\'t be read') : T('{n} invoices read', { n: rows.filter((r) => r.s.state !== 'not').length })), sub: () => (st.busy || !ready() ? '' : T('{a} to add', { a: rm(sum(chosen(), (r) => r.v.total)) })), wide: true, live: false, hold: true, class: 'upl', keep: () => rows.some((r) => ['ok', 'fill'].includes(r.s.state)), back: () => { if (st.busy) go(); }, onclose: () => { st.turn++; },
      body: () => [st.busy ? ui.bar(st.read / (st.of || 1)) : null, rows.length ? h('div', { class: 'upl-list' }, rows.slice().sort((a, b) => RANK[a.s.state] - RANK[b.s.state]).map(row)) : null],
      foot: (api) => { const n = chosen().length; return [ui.btn('Cancel', { onclick: () => api.close() }), !st.busy && !ready() ? null : ui.btn(n === 1 ? T('Add 1 invoice') : T('Add {n} invoices', { n }), { kind: 'primary', icon: 'check', disabled: st.busy || !n, onclick: () => { const l = chosen().map((r) => Object.assign({}, r.v, { cusId: r.s.cus ? r.s.cus.id : '' })), shut = l.find((v) => X.locked(v.date)); if (shut) { ui.toast(T('{m} is locked. Open it again under Reports, Month end', { m: FC.fMonth(shut.date) }), { tone: 'bad', ms: 6000 }); return; } ui.closeAll(); ui.undoable(n === 1 ? T('1 invoice added') : T('{n} invoices added', { n }), () => F.addInvoices(l)); } })]; } });
    async function go() {
      const me = ++st.turn;
      while (st.read < files.length) {
        const f = files[st.read]; let got = { why: 'type', pages: [] }; if (isPdf(f)) got = await M.pdfPages(f, { max: 400 }); let l = [{ why: got.why }];
        if (!got.why) { try { l = X.readInvoicePdf(got.pages); if (l.length === 1 && (l[0].why === 'other' || !l[0].no) && X.readStatementPdf(got.pages).rows.length > 2) l = [{ why: 'statement' }]; } catch (e) { console.warn('The invoice could not be read', e); l = [{ why: 'broken' }]; } }
        if (st.turn !== me) return;      // closed in the meantime: it goes on when it is opened again
        l.forEach((v) => put(v, f.name)); st.read++; p.paint();
      }
      st.busy = false; p.paint();
    }
    go();
    return p;
  }

  /* ---------- sample invoices, as another program would print them: made up, one PDF with five pages ---------- */
  async function sampleInvoices() {
    await root.Lazy.need('jspdf'); const d = new root.jspdf.jsPDF({ unit: 'mm', format: 'a4' }), t = today(), dmy = (x) => x.split('-').reverse().join('/'), co = (db.settings().company || {}).name || 'Our company', cus = (i, n) => (db.get('customers', i) || { name: n }).name, right = { align: 'right' }, old = X.openInvoices().filter((i) => !i.from && !i.dispute).pop();
    const L = [{ no: 'SI-10452', to: cus('c14', 'Contoh Klinik Gigi Sdn Bhd'), date: addDays(t, -44), days: 30, items: [['Chemical cleaning, 6 units', 6, 180], ['Fan motor, replaced', 2, 420]], tax: 8 }, { no: 'SI-10467', to: 'Contoh Maju Bakery Sdn Bhd', attn: 'Ms Lina', mail: 'accounts@contohmaju.example', date: addDays(t, -38), days: 14, items: [['Cold room service, yearly', 1, 3600]], tax: 8 }, { no: 'SI-10471', to: cus('c11', 'Contoh Cool Centre'), date: addDays(t, -9), days: 30, items: [['Copper pipe set', 12, 268], ['Wall bracket', 12, 45]] }, { no: 'SI-10475', to: 'Contoh Rumah Tamu Enterprise', date: addDays(t, -6), items: [['Wall unit 1.0HP, installed', 3, 1450]] }].concat(old ? [{ no: old.no, to: cus(old.cusId, ''), date: old.date, days: 30, items: [['As on the first copy', 1, X.invTotal(old)]] }] : []);
    L.forEach((v, n) => {
      if (n) d.addPage(); const net = r2(sum(v.items, (i) => i[1] * i[2])), tax = v.tax ? r2((net * v.tax) / 100) : 0, text = (s, x, y, o) => d.text(String(s).replace(/[^\x20-\x7e]/g, ''), x, y, o), bold = (on) => d.setFont('helvetica', on ? 'bold' : 'normal'); let y = 92;
      d.setTextColor(30, 34, 44); bold(true); d.setFontSize(15); text(co, 16, 22); d.setFontSize(8.5); bold(false); d.setTextColor(110); text('Sample invoice for the Flow demo. Made up.', 16, 28); d.setTextColor(30, 34, 44); bold(true); d.setFontSize(17); text('INVOICE', 194, 23, right); d.setFontSize(9.5);
      if (n % 2) { ['Invoice No.', 'Date', v.days != null ? 'Terms' : 'Salesman', v.days != null ? 'Due Date' : 'Page'].forEach((s, i) => text(s, 16 + i * 46, 44)); bold(false); [v.no, dmy(v.date), v.days != null ? `${v.days} days` : 'Aisyah', v.days != null ? dmy(addDays(v.date, v.days)) : '1'].forEach((s, i) => text(s, 16 + i * 46, 50)); bold(true); text('Bill To', 16, 62); bold(false); text(v.to, 16, 68); if (v.attn) text(`Attn: ${v.attn}`, 16, 73); if (v.mail) text(v.mail, 16, 78); }
      else { bold(true); text('Bill To :', 16, 44); bold(false); text(v.to, 16, 50); text('Shah Alam, Selangor', 16, 55); [['Invoice No', v.no], ['Invoice Date', dmy(v.date)], ['Payment Terms', `${v.days} days`]].forEach(([k, s], i) => { bold(true); text(k, 128, 44 + i * 6); text(':', 156, 44 + i * 6); bold(false); text(s, 160, 44 + i * 6); }); }
      bold(true); text('Description', 16, 84); text('Qty', 118, 84, right); text('Unit Price', 154, 84, right); text('Amount (RM)', 194, 84, right); d.setDrawColor(150).line(16, 86, 194, 86); bold(false);
      v.items.forEach(([a, q, m]) => { text(a, 16, y); text(q, 118, y, right); text(FC.num(m, 2), 154, y, right); text(FC.num(q * m, 2), 194, y, right); y += 7; }); d.line(16, y, 194, y); y += 7;
      if (tax) { text('Sub Total', 154, y, right); text(FC.num(net, 2), 194, y, right); y += 6; text(`Service Tax ${v.tax}%`, 154, y, right); text(FC.num(tax, 2), 194, y, right); y += 6; } bold(true); d.setFontSize(11); text('Total (RM)', 154, y, right); text(FC.num(net + tax, 2), 194, y, right);
    });
    return new root.File([d.output('blob')], 'Sample invoices.pdf', { type: 'application/pdf' });
  }

  /* ---------- the two boxes ---------- */
  // Android phones name a CSV in different ways and grey out what is not listed. Excel files are listed so readText can say what to do with them
  const BANK = { accept: '.pdf,application/pdf,.csv,.txt,text/csv,text/comma-separated-values,application/csv,application/vnd.ms-excel,text/plain,.xls,.xlsx' };
  // a sample takes a moment to make on a slow phone: a second tap must not make a second one, and one that fails says so
  let making = false;
  const make = async (fn) => { if (making) return; making = true; try { await fn(); } catch (e) { console.warn('The sample could not be made', e); ui.toast('This file could not be opened', { tone: 'bad' }); } finally { making = false; } };
  function box(o) {
    const take = (l) => { if (l.length) o.take(l); }, inp = h('input', { type: 'file', accept: o.accept, multiple: o.many || null, 'aria-label': o.name, onchange: (e) => { const l = Array.from(e.target.files); e.target.value = ''; take(l); } });
    const el = h('label', { class: 'fdrop upl-box', tabindex: 0, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } }, ondragover: (e) => { e.preventDefault(); el.classList.add('over'); }, ondragleave: () => el.classList.remove('over'), ondrop: (e) => { e.preventDefault(); el.classList.remove('over'); const l = Array.from(e.dataTransfer.files); if (l.length) take(l); else if (o.text) o.text(e.dataTransfer.getData('text')); } }, icon(o.icon), h('b', {}, o.name), h('span', {}, o.sub), inp); return el;
  }
  function boxes(o) {
    const acc = (o || {}).acc || db.all('accounts')[0], inv = mayInv(), bank = mayBank() && acc, demo = db.settings().demo, area = h('textarea', { rows: 5, 'aria-label': 'Paste the statement', placeholder: '15/12/2026, IBG CREDIT STUDIO REKA, 23834.80' });
    return h('div', { class: 'stackv' },
      h('div', { class: 'upl-boxes' }, inv ? box({ name: 'Invoices you sent', sub: 'PDF, one or many', icon: 'doc', accept: '.pdf,application/pdf', many: true, take: review }) : null, bank ? box({ name: 'Bank statement', sub: 'PDF or CSV', icon: 'bank', accept: BANK.accept, take: (l) => M.readText(l[0]), text: (t) => M.takeStatement(t, 'pasted') }) : null),
      demo ? h('div', { class: 'mon-try' }, h('div', { class: 'rowx' }, h('b', {}, 'No files at hand?'), ui.demo('Made-up papers from the sample company')), h('div', { class: 'rowx' },
        ui.btn('Save the samples', { icon: 'download', onclick: (e) => ui.menu(e.currentTarget, [inv ? { name: 'Sample invoices', icon: 'doc', run: () => make(async () => { const f = await sampleInvoices(); ui.download(f.name, f); }) } : null, bank ? { name: 'Sample statement', icon: 'bank', run: () => make(async () => { const f = await M.samplePdf(acc.id); ui.download(f.name, f); }) } : null]) }),
        inv ? ui.btn('Try sample invoices', { icon: 'doc', kind: 'tint', onclick: () => make(async () => review([await sampleInvoices()])) }) : null, bank ? ui.btn('Try the sample statement', { icon: 'bank', kind: 'tint', onclick: () => make(async () => M.readPdf(await M.samplePdf(acc.id))) }) : null)) : null,
      bank ? h('details', { class: 'mon-pic' }, h('summary', { style: { padding: '10px 0' } }, 'Paste the statement instead'), h('div', { class: 'stackv', style: { gap: '10px' } }, area, h('div', {}, ui.btn('Read it', { icon: 'check', onclick: () => M.takeStatement(area.value, 'pasted') })))) : null);
  }
  const open = (o) => ui.panel({ title: 'Upload files', wide: true, live: false, keep: true, body: () => boxes(o) });
  // a file dropped beside a box must not replace the page
  if (root.document) ['dragover', 'drop'].forEach((k) => root.document.addEventListener(k, (e) => { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files') && !e.defaultPrevented) e.preventDefault(); }));

  FC.upload = { open, boxes, review, sampleInvoices };
  FC.action({ name: 'Upload files', icon: 'upload', module: 'finance', need: 'edit', tab: 'finance/invoices', hint: 'Invoices and bank statements', run: () => open() });
})(window);
