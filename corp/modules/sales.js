/* Flow Corporate, Sales: the pipeline, who to contact today, customers, handing over a leaver's customers, targets and commission.
   Quotations and the price list are in quotes.js. Every figure comes from FC.x, every step that changes records goes through FC.flow.
   Cost and margin are never shown here to the sales role. */
(function (root) {
  'use strict';
  const FC = root.FC, { h, icon, T, db, ui, rm, rm0, sum, today, addDays, diff } = FC, X = FC.x, F = FC.flow;

  /* ---------- who is looking ---------- */
  const me = () => FC.me() || {};
  const canEdit = () => FC.can('sales', 'edit');
  const lead = () => FC.can('sales', 'full') || (canEdit() && !!me().lead);                                  // the sales manager and the director see the whole team
  const justMe = () => me().role === 'sales' && !me().lead;
  const seeOwed = (c) => FC.can('finance', 'view') || lead() || (canEdit() && c && c.owner === me().id);      // a salesperson sees what their own customers owe
  const seeMargin = () => FC.can('finance', 'view') || FC.can('operations', 'full');
  const editCus = () => canEdit() || FC.can('finance', 'edit');
  const sellers = () => { const l = X.staff().filter((e) => e.dept === 'Sales'); return l.length ? l : X.staff().filter((e) => FC.can('sales', 'edit', e)); };
  const open4 = () => X.STAGES.filter((s) => s.limit > 0);
  const raw = (s) => h('span', { raw: s == null ? '' : s });
  const cusOf = (d) => db.get('customers', d.cusId) || { id: '', name: '', contact: '', phone: '', email: '', lang: 'en', terms: 0 };
  const gone = () => ui.toast('That record is no longer here', { tone: 'bad' });
  const openInv = (i) => (FC.can('finance', 'view') ? FC.open('invoices', i.id) : FC.docs.preview('invoice', i));
  const newQuote = (text) => { if (FC.enquiry) FC.enquiry(text || ''); else FC.go('sales/quotes'); };             // paste a message
  const quoteFor = (cusId, dealId) => (FC.newQuote ? FC.newQuote({ cusId, dealId: dealId || '' }) : newQuote());      // a quotation for somebody we know
  const ms0 = () => FC.monthStart(today());

  /* ---------- small pieces used on several pages ---------- */
  const whoBar = (st, list, ownerOf, paint) => {
    const g = FC.group(list, ownerOf), l = sellers().map((e) => ({ id: e.id, name: e.short || e.name, count: (g[e.id] || []).length })).filter((x) => x.count || x.id === st.who);
    return l.length > 1 ? ui.segments([{ id: 'all', name: 'Everyone', count: list.length }].concat(l), st.who, (v) => { st.who = v; paint(); }, 'Salesperson') : null;
  };
  const whenText = (d) => { const n = diff(today(), d); return n === 0 ? T('today') : n === 1 ? T('tomorrow') : n === -1 ? T('1 day late') : n < 0 ? T('{n} days late', { n: -n }) : FC.fDay(d); };
  const nextLine = (d) => (!d.next && !d.nextOn ? h('span', { class: 'sal-next none' }, icon('clock'), h('span', {}, 'No next step planned'))
    : h('span', { class: 'sal-next' + (d.nextOn && d.nextOn < today() ? ' late' : d.nextOn === today() ? ' now' : '') }, icon('clock'), h('span', {}, raw((d.next || T('Follow up')) + ' '), d.nextOn ? h('b', { class: 'nowrap', raw: whenText(d.nextOn) }) : null)));
  const KINDS = { opened: ['eye', 'go', 'They just opened your quotation'], promised: ['calendar', 'wait', 'Planned for today or earlier'], cold: ['snow', 'wait', 'Going cold'], nostep: ['flag', '', 'No next step'] };
  const whyLine = (w) => h('span', { class: 'sal-why ' + w.kind }, whyChips(w, { short: true }));
  const quotePill = (q) => { const s = X.quoteState(q), n = (q.views || []).length; return h('span', { class: 'rowx', style: { gap: '6px' } }, ui.pill(s === 'Viewed' ? 'Opened' : s, s === 'Viewed' ? 'go' : undefined), n && ['Sent', 'Viewed', 'Expired'].includes(s) && !(s === 'Viewed' && n === 1) ? ui.tag(n === 1 ? T('opened once') : T('opened {n} times', { n }), 'eye') : null); };
  const linkTo = (text, run) => h('button', { type: 'button', class: 'flink', onclick: run }, raw(text));

  /* figures and states as small chips instead of sentences */
  const chip = (ic, text, tone) => h('span', { class: 'sal-chip' + (tone ? ' ' + tone : '') }, ic ? icon(ic) : null, h('span', { raw: text }));
  const chips = (...l) => h('span', { class: 'sal-chips' }, l.flat().filter(Boolean));
  const opens = (n) => (n === 1 ? T('Opened once') : T('Opened {n} times', { n }));
  /* why a deal needs somebody: days quiet, sent, opened, the planned step */
  function whyChips(w, o) {
    if (!w) return null; const d = w.d, q = w.q || X.dealQuote(d), v = q ? (q.views || []).slice().sort() : [], sent = q && ['Sent', 'Viewed'].includes(q.status), p = o || {};
    if (w.kind === 'opened') { const last = v[v.length - 1]; return chips(chip('eye', opens(v.length), 'go'), p.short ? null : chip('clock', `${FC.rel(FC.iso(new Date(last)))}, ${FC.time(last)}`)); }
    const head = w.kind === 'cold' ? chip('snow', T('{n} days quiet', { n: X.cold(d).days }), 'wait') : w.kind === 'nostep' ? chip('flag', T('No next step'), 'wait') : w.kind === 'promised' ? (p.short ? null : nextLine(d)) : null;
    return chips(head, p.short || !sent ? null : [chip('send', T('Sent {d}', { d: FC.rel(X.sentOn(q)) })), chip('eye', v.length ? opens(v.length) : T('Not opened'), v.length ? 'go' : 'dim')]);
  }
  /* how a customer pays, in two chips */
  const payChips = (hb) => chips(hb.stopped ? chip('warn', T('{n} days unpaid', { n: hb.since }), 'bad') : !hb.count ? chip('', T('No paid invoice yet')) : chip('clock', hb.usual > 0 ? T('Usually {n} days late', { n: hb.usual }) : T('Usually on time'), hb.usual > 14 ? 'wait' : ''), !hb.stopped && hb.slower ? chip('warn', T('Now {n} days late', { n: hb.worst }), 'wait') : null);

  /* what to do first: one line on top of the page */
  function firstThing(w) {
    if (!w) return null; const c = cusOf(w.d), k = KINDS[w.kind];
    return h('section', { class: 'sal-first ' + w.kind }, h('span', { class: 'iic ' + k[1] }, icon(k[0])), h('div', { class: 'sal-ft' }, h('small', {}, 'Start here'), h('b', { raw: c.name }), h('span', { class: 'sal-fm', raw: `${w.d.title} · ${rm0(w.d.value)}` }), whyChips(w)),
      canEdit() ? h('div', { class: 'rowx' }, ui.btn('Call', { icon: 'phone', small: true, onclick: () => callSheet(w.d.id) }), ui.btn('Write', { icon: 'chat', small: true, kind: 'tint', onclick: () => FC.followUp(w.d.id) })) : ui.btn('Open', { small: true, onclick: () => FC.open('deals', w.d.id) }));
  }

  /* ---------- messages to a customer: real facts, three languages, a different text for each situation ---------- */
  const dIn = (lang, d) => { const x = FC.parse(d), m = lang === 'en' ? FC.MON : FC.dateWords[lang].mon; return lang === 'zh' ? `${m[x.getMonth()]}${x.getDate()}日` : `${x.getDate()} ${m[x.getMonth()]}`; };
  const fill = (t, v) => t.replace(/\{(\w+)\}/g, (m, k) => (v[k] == null ? '' : v[k]));
  const SAY = {
    new: {
      en: 'Hi {who}, this is {me} from {co}. Thank you for asking about "{title}".\n\nTo give you the right price I need three things: how many units, where the place is, and when you need it ready.\n\nCan we come for 20 minutes on {day} to measure?',
      ms: 'Salam sejahtera {who}, saya {me} dari {co}. Terima kasih kerana bertanya tentang "{title}".\n\nUntuk beri harga yang tepat, saya perlukan tiga perkara: berapa unit, lokasi, dan bila perlu siap.\n\nBoleh kami datang 20 minit pada {day} untuk mengukur tempat?',
      zh: '您好 {who}，我是 {co} 的 {me}。谢谢您询问“{title}”。\n\n为了给您准确的价格，我需要三项资料：数量、地点、需要完成的日期。\n\n我们可以在{day}过去 20 分钟量尺寸吗？' },
    visit: {
      en: 'Hi {who}, {me} from {co} here, about "{title}".\n\nCan we come on {day}? It takes about 30 minutes. We will measure the rooms and check the power supply, and you will have the quotation within 2 working days after that.',
      ms: 'Salam sejahtera {who}, saya {me} dari {co}, mengenai "{title}".\n\nBoleh kami datang pada {day}? Ia mengambil masa lebih kurang 30 minit. Kami akan mengukur bilik dan memeriksa bekalan elektrik, dan sebut harga akan sampai dalam 2 hari bekerja selepas itu.',
      zh: '您好 {who}，我是 {co} 的 {me}，关于“{title}”。\n\n我们可以在{day}过去吗？大约 30 分钟。我们会量尺寸并检查电源，之后 2 个工作天内给您报价单。' },
    arrived: {
      en: 'Hi {who}, {me} from {co}. I sent quotation {no} for {amt} on {sent}. Did it reach you?\n\nIf anything in it is not clear, just reply here and I will explain.',
      ms: 'Salam sejahtera {who}, saya {me} dari {co}. Saya telah menghantar sebut harga {no} berjumlah {amt} pada {sent}. Adakah tuan/puan sudah menerimanya?\n\nJika ada yang kurang jelas, balas sahaja di sini dan saya akan terangkan.',
      zh: '您好 {who}，我是 {co} 的 {me}。我在{sent}发了报价单 {no}，总额 {amt}。您收到了吗？\n\n如果有不清楚的地方，直接回复我，我来说明。' },
    opened: {
      en: 'Hi {who}, {me} from {co}. Thank you for looking through quotation {no} ({amt}).\n\nIs there any part you want me to explain or change? I am free for a short call today.',
      ms: 'Salam sejahtera {who}, saya {me} dari {co}. Terima kasih kerana meneliti sebut harga {no} ({amt}).\n\nAda bahagian yang perlu saya terangkan atau ubah? Saya ada masa untuk panggilan ringkas hari ini.',
      zh: '您好 {who}，我是 {co} 的 {me}。谢谢您看了报价单 {no}（{amt}）。\n\n有哪一部分需要我说明或修改吗？我今天可以和您简短通话。' },
    week: {
      en: 'Hi {who}, {me} from {co}. I am checking on quotation {no} from {sent}, {amt}. {seen}\n\nIf the number of units, the price or the date needs to change, tell me and you will have a new version the same day.',
      ms: 'Salam sejahtera {who}, saya {me} dari {co}. Saya ingin bertanya tentang sebut harga {no} bertarikh {sent}, {amt}. {seen}\n\nJika bilangan unit, harga atau tarikh perlu diubah, beritahu saya dan versi baharu akan siap pada hari yang sama.',
      zh: '您好 {who}，我是 {co} 的 {me}。想跟进{sent}的报价单 {no}，{amt}。{seen}\n\n如果数量、价格或日期需要调整，告诉我，当天就给您新的版本。' },
    weeks: {
      en: 'Hi {who}, {me} from {co}. Quotation {no} of {sent} ({amt}) is still open, and the price is held until {valid}. {seen}\n\nIs this project still going ahead? "Yes", "no" or "later" is enough, so I can plan our team.',
      ms: 'Salam sejahtera {who}, saya {me} dari {co}. Sebut harga {no} bertarikh {sent} ({amt}) masih terbuka, dan harganya kekal sehingga {valid}. {seen}\n\nAdakah projek ini masih diteruskan? Jawapan "ya", "tidak" atau "nanti" sudah memadai supaya saya boleh merancang pasukan kami.',
      zh: '您好 {who}，我是 {co} 的 {me}。{sent}的报价单 {no}（{amt}）仍然有效，价格保留到{valid}。{seen}\n\n这个项目还会进行吗？回复“会”、“不会”或“以后”就可以，方便我安排团队。' },
    expire: {
      en: 'Hi {who}, {me} from {co}. The price in quotation {no} ({amt}) is held until {valid}. After that I have to check it again with our suppliers.\n\nIf you confirm before then, the price stays. Shall I send the deposit details?',
      ms: 'Salam sejahtera {who}, saya {me} dari {co}. Harga dalam sebut harga {no} ({amt}) kekal sehingga {valid}. Selepas itu saya perlu menyemak semula dengan pembekal.\n\nJika disahkan sebelum tarikh itu, harga tidak berubah. Boleh saya hantar butiran deposit?',
      zh: '您好 {who}，我是 {co} 的 {me}。报价单 {no}（{amt}）的价格保留到{valid}，之后需要重新向供应商确认。\n\n如果在那之前确认，价格不变。需要我发订金资料给您吗？' },
    last: {
      en: 'Hi {who}, {me} from {co}. I do not want to keep writing to you about quotation {no} ({amt}).\n\nIf I do not hear from you by {by}, I will close it on our side. You can come back any time and I will prepare it again with the prices of that day. Thank you for considering us.',
      ms: 'Salam sejahtera {who}, saya {me} dari {co}. Saya tidak mahu terus mengganggu tuan/puan tentang sebut harga {no} ({amt}).\n\nJika tiada jawapan sebelum {by}, saya akan menutupnya di pihak kami. Tuan/puan boleh hubungi semula bila-bila masa dan saya akan sediakan dengan harga semasa. Terima kasih kerana mempertimbangkan kami.',
      zh: '您好 {who}，我是 {co} 的 {me}。关于报价单 {no}（{amt}），我不想一直打扰您。\n\n如果在{by}之前没有收到回复，我会先在我们这边结案。您随时可以再联系，我会按当时的价格重新准备。谢谢您考虑我们。' },
    deal: {
      en: 'Hi {who}, {me} from {co}. We are nearly there on "{title}"{amtx}.\n\nTo keep a team for you I need two things: your confirmation and the start date. Would the week of {day} suit you?',
      ms: 'Salam sejahtera {who}, saya {me} dari {co}. Kita hampir selesai untuk "{title}"{amtx}.\n\nUntuk menempah pasukan bagi pihak tuan/puan, saya perlukan dua perkara: pengesahan dan tarikh mula. Adakah minggu {day} sesuai?',
      zh: '您好 {who}，我是 {co} 的 {me}。“{title}”{amtx}已经差不多谈好了。\n\n为了给您安排团队，我需要两件事：您的确认和开工日期。{day}那一周可以吗？' },
  };
  const SEEN = { en: ['In case it did not reach you, I can send it again here.', 'I hope you had time to look at it.'], ms: ['Jika ia belum sampai, saya boleh hantar semula di sini.', 'Saya harap tuan/puan sempat menelitinya.'], zh: ['如果您没有收到，我可以在这里再发一次。', '希望您已经有时间看了。'] };
  // after this message, when and what next
  const TRY = { new: [1, 'Call if they have not replied'], visit: [1, 'Confirm the visit'], arrived: [2, 'Ask if the quotation is clear'], opened: [1, 'Call if they have not replied'], week: [3, 'Call them'], weeks: [4, 'Call them'], expire: [1, 'Call before the price ends'], last: [5, 'Close the deal if there is no reply'], deal: [2, 'Call to agree the start date'] };
  const FITS = { new: 'First reply', visit: 'Book the visit', arrived: 'Just sent', opened: 'They opened it', week: 'Quiet for a week', weeks: 'Quiet for 2 weeks', expire: 'The price ends soon', last: 'Last try', deal: 'Close the deal' };
  function words(d) {
    const c = cusOf(d), q = X.dealQuote(d), sit = X.situation(d), co = db.settings().company || {}, t = today(), n = q ? (q.views || []).length : 0, total = q ? rm0(X.totals(q).total) : '', texts = {};
    const day = d.nextOn && d.nextOn > t ? d.nextOn : X.addWork(t, sit === 'deal' ? 6 : 2);
    ['en', 'ms', 'zh'].forEach((l) => { texts[l] = fill(SAY[sit][l], { who: c.contact || c.name, me: me().short || me().name || '', co: co.short || co.name || '', title: d.title, no: q ? q.no : '', amt: total, amtx: q ? (l === 'zh' ? `（${total}）` : ` (${total})`) : '', sent: q ? dIn(l, X.sentOn(q)) : '', valid: q ? dIn(l, q.valid) : '', by: dIn(l, X.addWork(t, 5)), day: dIn(l, sit === 'deal' ? FC.weekStart(day) > t ? FC.weekStart(day) : addDays(FC.weekStart(t), 7) : day), seen: SEEN[l][n ? 1 : 0] }).replace(/ +\n/g, '\n').trim(); });
    const w = X.followWhy(d); return { sit, texts, lang: c.lang || 'en', subject: q ? `${q.no}: ${d.title}` : d.title, why: [w ? w.why : '', w && w.more].filter(Boolean).join('. ') };
  }
  const nextTry = (sit) => ({ on: X.addWork(today(), TRY[sit][0]), next: TRY[sit][1] });
  const toOf = (c) => ({ name: [c.contact, c.name].filter(Boolean).join(', '), phone: c.phone, email: c.email });

  /* the ready message for a deal. When it is sent, the contact and the next date are written on the deal */
  FC.followUp = (dealId) => {
    const d = db.get('deals', dealId); if (!d) { gone(); return; } if (!canEdit()) { FC.open('deals', dealId); return; }
    const m = words(d), c = cusOf(d);
    FC.docs.message({ title: T('Message: {s}', { s: T(FITS[m.sit]) }), to: toOf(c), texts: m.texts, lang: m.lang, subject: m.subject, note: whyChips(X.followWhy(d)), onsent: (how, text) => { const n = nextTry(m.sit); F.contact(d.id, { type: how === 'Email' ? 'email' : 'whatsapp', text, next: n.next, nextOn: n.on }); setTimeout(() => askNext(d.id), 220); } });
  };
  const dayChips = (value, onpick) => {                // when to try again
    const t = today(), l = [[X.addWork(t, 1), 'Next working day'], [X.addWork(t, 3), 'In 3 working days'], [addDays(t, 7), 'In a week'], [addDays(t, 14), 'In 2 weeks']], custom = !l.some((x) => x[0] === value);
    return h('div', { class: 'sal-days' }, h('div', { class: 'fpick' }, l.map(([d, n]) => h('button', { type: 'button', class: d === value ? 'on' : '', 'aria-pressed': String(d === value), onclick: () => onpick(d) }, n))), h('input', { type: 'date', value: value || '', min: t, 'aria-label': 'Pick a date', class: custom ? 'on' : '', onchange: (e) => { if (e.target.value >= t) onpick(e.target.value); }, onblur: (e) => { e.target.value = value || ''; } }));      // a year half typed is not a date yet, and an iPhone lets a past day be picked
  };
  function askNext(id) {
    const d = db.get('deals', id); if (!d) return; const v = { on: d.nextOn, next: d.next };
    const p = ui.panel({ title: 'Saved on the deal', center: true, live: false, keep: true,
      body: () => [dayChips(v.on, (x) => { v.on = x; p.paint(); }), h('div', { class: 'ff' }, h('label', { for: 'salNext' }, 'Next step'), h('input', { id: 'salNext', type: 'text', value: v.next, oninput: (e) => { v.next = e.target.value; } }))],
      foot: (api) => ui.btn(T('Try again {d}', { d: FC.fDay(v.on) }), { kind: 'primary', icon: 'check', onclick: () => { db.set('deals', id, { next: v.next, nextOn: v.on }); api.close(); ui.toast(T('Next: {x}, {d}', { x: v.next, d: FC.fDay(v.on) })); } }) });
  }

  /* ---------- speaking: the browser's own speech service, when it has one ---------- */
  const Rec = root.SpeechRecognition || root.webkitSpeechRecognition;
  function speaker(onText, typed) {                   // typed: what is already in the box stays, speech is added after it
    let rec = null, watch = 0;
    const android = /Android/.test(root.navigator.userAgent);      // Chrome on Android can give the whole sentence again in every new piece
    const b = ui.btn('Speak', { icon: 'mic', title: 'Your browser turns the speech into text', onclick: () => { if (rec) rec.stop(); else start(); } });
    const look = (on) => { b.classList.toggle('sal-live', on); b.querySelector('span').textContent = T(on ? 'Stop' : 'Speak'); };
    function start() {
      try {
        rec = new Rec(); rec.lang = { en: 'en-MY', ms: 'ms-MY', zh: 'zh-CN' }[FC.lang()]; rec.interimResults = true; rec.continuous = true; const base = typed().trim();
        rec.onresult = (e) => { let s = ''; for (let i = 0; i < e.results.length; i++) { const x = e.results[i][0].transcript; s = android && s && x.trim().startsWith(s.trim()) ? x : s + x; } onText([base, s.trim()].filter(Boolean).join(' ')); };
        rec.onerror = (e) => { if (e.error !== 'aborted' && e.error !== 'no-speech') ui.toast(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'The microphone is blocked' : 'Speech is not working. Type instead.', { tone: 'bad' }); };
        rec.onend = () => { clearInterval(watch); rec = null; look(false); }; rec.start(); look(true);
        watch = setInterval(() => { if (rec && !b.isConnected) rec.abort(); }, 500);      // the panel was closed: the microphone goes off with it
      } catch (e) { rec = null; look(false); ui.toast('Speech is not working. Type instead.', { tone: 'bad' }); }
    }
    b.stopTalking = () => { if (rec) rec.stop(); };
    return b;
  }

  /* ---------- "Tell Flow what happened": one sentence fills the type of contact, the budget, the next step and its date. Shown for a check, saved by a person ---------- */
  const TITLES = /^(mr|ms|mrs|en|encik|pn|puan|cik|dr|datin|dato|datuk|cikgu|mdm|madam)\.?$/i;
  function guessDeal(text) {
    const t = ' ' + FC.norm(text).replace(/[^\p{L}\p{N} ]/gu, ' ') + ' ', has = (w) => t.includes(' ' + w + ' '), parts = (s, n) => FC.norm(s).replace(/[^\p{L}\p{N} ]/gu, ' ').split(' ').filter((w) => w.length > n && !TITLES.test(w));
    const l = X.openDeals().map((d) => { const c = cusOf(d), s = parts(c.contact, 2).filter(has).length * 3 + parts(c.name, 3).filter(has).length * 2 + parts(d.title, 4).filter(has).length; return { d, s: s ? s + (d.owner === me().id ? 0.5 : 0) : 0 }; }).sort((a, b) => b.s - a.s);
    return l.length && l[0].s >= 2 ? l[0].d : null;
  }
  function marked(text, r) {                           // the sentence with what was found coloured in
    const spots = [], put = (re, cls) => { const m = re.exec(text); if (m && m[0]) spots.push([m.index, m.index + m[0].length, cls]); };
    if (r.budget) put(/(?:(?:rm|myr)\s*[\d,]+(?:\.\d+)?\s*(?:k|thousand|ribu|million|juta|m)?|[\d,]+(?:\.\d+)?\s*(?:k|thousand|ribu|million|juta))\b|[\d.一两二三四五六七八九十]+\s*[万千]/i, 'g');
    if (r.span) { const w = text.slice(r.span[0], r.span[1]); spots.push([r.span[0] + w.length - w.trimStart().length, r.span[1] - w.length + w.trimEnd().length, 'b']); }
    if (r.type !== 'note') put(/\b(?:met|visit(?:ed)?|jumpa|site|call(?:ed)?|telefon|phoned?|rang|spoke|whatsapp(?:ed)?|wa|messaged?|e-?mail(?:ed)?)\b|拜访|见了|见面|碰面|打电话|致电|通电话|打给|微信|电邮/i, 'p');
    spots.sort((a, b) => a[0] - b[0]); const out = []; let at = 0; spots.forEach(([a, b, c]) => { if (a < at) return; if (a > at) out.push(raw(text.slice(at, a))); out.push(h('span', { class: 'hl ' + c, raw: text.slice(a, b) })); at = b; }); out.push(raw(text.slice(at))); return out;
  }
  function teller(dealId, o) {                         // o: { onsaved, type, bare }. The class 'read' says the sentence is being checked
    const p = o || {}, st = { text: '', read: null }, el = h('section', { class: 'sal-tell' + (p.bare ? ' bare' : '') });
    const c0 = dealId ? cusOf(db.get('deals', dealId)) : null, who = (c0 && c0.contact) || 'Puan Aisyah', sample = p.type === 'call' ? T('Called {who}, happy with the price, send the final quotation on Monday', { who }) : T('Met {who}, budget around 80 thousand, send quote Thursday', { who });
    function write() {
      el.classList.remove('read');
      const a = h('textarea', { rows: 3, placeholder: sample, 'aria-label': 'What happened', oninput: (e) => { st.text = e.target.value; go.disabled = !st.text.trim(); } }); a.value = st.text;
      const mic = Rec ? speaker((s) => { a.value = s; a.dispatchEvent(new Event('input', { bubbles: true })); }, () => a.value) : null; el.words = () => st.text.trim();
      const go = ui.btn('Read it', { icon: 'spark', kind: p.bare ? 'primary' : 'tint', disabled: !st.text.trim(), onclick: () => { if (mic) mic.stopTalking(); read(); } });
      el.replaceChildren(h('header', {}, icon('spark'), h('div', {}, h('b', {}, 'Tell Flow what happened')), ui.linkBtn('Try an example', () => { st.text = sample; a.value = sample; go.disabled = false; })), a, h('div', { class: 'rowx' }, go, mic));
    }
    function read() {
      const r = FC.nlp.dealNote(st.text.trim()), guess = dealId ? db.get('deals', dealId) : guessDeal(st.text); if (p.type && r.type === 'note') r.type = p.type; st.read = r; show(r, guess);
    }
    function show(r, d) {
      const q = d ? X.dealQuote(d) : null, up = d && r.type === 'visit' && d.stage === 'Enquiry', v = { dealId: d ? d.id : '', type: r.type, next: r.next || '', nextOn: r.nextOn || (r.next ? X.addWork(today(), 1) : ''), val: !!(r.budget && !q), up };
      const opts = X.openDeals().slice().sort(FC.by((x) => (x.owner === me().id ? 0 : 1))).map((x) => ({ id: x.id, name: `${cusOf(x).name}: ${x.title}` }));
      const f = ui.form([
        dealId ? null : { k: 'dealId', label: 'Deal', type: 'select', need: true, span: true, options: opts, hint: d ? '' : T('No customer name found. Choose the deal.'), onchange: (x) => show(r, db.get('deals', x.dealId)) },
        { k: 'type', label: 'What it was', type: 'chips', options: [{ id: 'visit', name: 'Visit', icon: 'map' }, { id: 'call', name: 'Call', icon: 'phone' }, { id: 'whatsapp', name: 'WhatsApp', icon: 'whatsapp' }, { id: 'email', name: 'Email', icon: 'mail' }, { id: 'note', name: 'Only a note', icon: 'edit' }] },
        { k: 'next', label: 'Next step', ph: 'What you will do next' }, { k: 'nextOn', label: 'On', type: 'date', min: today() },
        r.budget && d ? { k: 'val', type: 'check', span: true, label: T('Change the deal value from {a} to {b}', { a: rm0(d.value), b: rm0(r.budget) }) } : null,
        up ? { k: 'up', type: 'check', span: true, label: T('Move the deal to {s}', { s: T('Site visit') }) } : null,
      ].filter(Boolean), v);
      el.classList.add('read');
      const found = [r.type !== 'note' ? 1 : 0, r.budget ? 1 : 0, r.next ? 1 : 0, r.nextOn ? 1 : 0].reduce((a, b) => a + b, 0);
      el.replaceChildren(h('header', {}, icon('spark'), h('div', {}, h('b', {}, 'Check what Flow understood'), h('small', {}, found ? T('{n} things found', { n: found }) : T('Saved as a note')))), h('div', { class: 'msgbox' }, marked(st.text.trim(), r)), f.el,
        h('div', { class: 'rowx sal-end' }, ui.btn('Back', { small: true, kind: 'plain', onclick: write }), ui.btn('Save', { icon: 'check', kind: 'primary', onclick: () => { if (!f.check()) return; const x = f.values, id = dealId || x.dealId, text = st.text.trim(); st.text = ''; write(); ui.undoable('Saved on the deal', () => F.contact(id, { type: x.type, text, next: x.next, nextOn: x.nextOn, value: x.val ? r.budget : null, stage: x.up ? 'Site visit' : '', ai: true })); st.text = ''; if (p.onsaved) p.onsaved(id); } })));
    }
    write(); return el;
  }
  const tellAnywhere = () => { let p = null; const el = teller('', { bare: true, onsaved: (id) => { p.close(); FC.open('deals', id); } }); p = ui.panel({ title: 'Log a call or visit', center: true, live: false, keep: true, class: 'sal-tellp', body: () => el }); };

  /* ---------- before a call: the number, why, and what to know. After it: say what happened ---------- */
  function callSheet(id, onsaved) {
    const d = db.get('deals', id); if (!d) { gone(); return; } const c = cusOf(d), w = X.followWhy(d), q = X.dealQuote(d), tell = teller(id, { type: 'call', bare: true, onsaved: () => { p.close(); if (onsaved) onsaved(); } });
    const p = ui.panel({ title: T('Call {w}', { w: c.contact || c.name }), sub: c.contact ? c.name : '', center: true, live: false, keep: true, class: 'sal-call', body: () => [
      h('div', { class: 'sal-num' }, icon('phone'), h('b', { class: 'tnum', raw: c.phone || T('No phone number saved') }), c.phone ? ui.btn('Copy', { small: true, icon: 'copy', onclick: () => ui.copy(c.phone) }) : null, c.phone && !db.settings().demo ? h('a', { class: 'fb sm tint', href: 'tel:' + c.phone.replace(/[^\d+]/g, '') }, 'Start the call') : null, db.settings().demo ? ui.demo('The number is made up, so there is no call button.') : null),
      ui.kv([[T('About'), raw(`${d.title} · ${rm0(d.value)}`)], w ? [T('Why now'), whyChips(w)] : null, q ? [T('Quotation'), h('span', { class: 'rowx', style: { gap: '8px' } }, raw(q.no), quotePill(q))] : null, seeOwed(c) && db.where('invoices', (i) => i.cusId === c.id).length ? [T('They pay'), h('span', { class: 'rowx' }, ui.pill(X.habit(c.id).label, X.habit(c.id).tone), payChips(X.habit(c.id)))] : null]), tell] });
  }

  /* ---------- pipeline ---------- */
  function cardOf(d) {
    const c = cusOf(d), w = X.followWhy(d), shut = !X.stage(d.stage).limit;
    return h('div', { class: 'sal-card' }, h('b', { class: 'bt', raw: d.title }), h('span', { class: 'mut sal-cn', raw: c.name }), h('div', { class: 'bfoot' }, h('b', { class: 'sal-v tnum', raw: rm0(d.value) }), ui.avatar(d.owner, 'xs')),
      shut ? null : w && ['cold', 'opened'].includes(w.kind) ? whyLine(w) : null, shut ? (d.lost ? h('span', { class: 'mut small' }, T(d.lost)) : null) : d.later && d.later > today() ? h('span', { class: 'sal-next' }, icon('clock'), raw(T('Put aside until {d}', { d: FC.fShort(d.later) }))) : nextLine(d));
  }
  function moveDeal(d, to) {
    if (d.stage === to) return; if (to === 'Won') { won(d); return; } if (to === 'Lost') { lost(d); return; }
    ui.undoable(T('Moved to {s}', { s: T(to) }), () => F.moveDeal(d.id, to));
  }
  const moveMenu = (b, d) => ui.menu(b, [{ head: 'Move to' }].concat(X.STAGES.filter((s) => s.id !== d.stage).map((s) => ({ name: s.id, run: () => moveDeal(d, s.id) }))));

  /* yes: the quotation is accepted, the job opens and the deposit invoice is drafted, in one go */
  function won(d) {
    const q = X.dealQuote(d), c = cusOf(d), s = q ? X.quoteState(q) : '', ready = q && ['Sent', 'Viewed', 'Expired', 'Ready'].includes(s), plan = q ? X.jobPlan(q) : null, bills = q ? X.stages(q.terms, X.totals(q).net, addDays(today(), 1), addDays(today(), 30)) : [], first = bills[0] ? Object.assign({}, bills[0], { amount: FC.r2(X.totals(q).total * bills[0].pct) }) : null, now = first && first.when <= today(), isDep = first && first.name === 'Deposit'; let r = null;
    const step = (ic, name, sub, run) => h(run ? 'button' : 'div', { class: 'irow', type: run ? 'button' : null, onclick: run || null }, h('span', { class: 'iic' + (r ? ' ok' : '') }, icon(r ? 'check' : ic)), h('div', {}, h('b', { raw: name }), h('small', { raw: sub })), run ? icon('chev') : null);
    const mark = () => ui.undoable(T('Won: {t}', { t: d.title }), () => F.moveDeal(d.id, 'Won'));
    ui.panel({ title: () => (r ? T('Won: {a}', { a: rm0(r.quote ? X.totals(r.quote).net : d.value) }) : T('{c} said yes', { c: c.name })), sub: () => h('p', { raw: d.title }), center: true, live: false, class: 'sal-won',
      body: () => (ready ? [h('div', { class: 'ilist' },
        step('doc', T('Quotation {n} accepted', { n: q.no }), rm0(X.totals(q).total), r ? () => FC.open('quotes', q.id) : null),
        step('tool', r ? T('Job {n} opened', { n: r.project.no }) : T('Open the job for Operations'), T('{n} tasks, materials, budget', { n: F.TEMPLATES.find((x) => x.id === plan.template).steps.length }), r ? () => FC.open('projects', r.project.id) : null),
        now ? step('receipt', r ? T(isDep ? 'Deposit invoice {n} drafted' : 'Invoice {n} drafted', { n: r.invoice.no }) : T(isDep ? 'Draft the deposit invoice for Finance' : 'Draft the invoice for Finance'), r ? T('{a}, waiting in Finance', { a: rm0(X.invTotal(r.invoice)) }) : `${FC.pct(first.pct)}, ${rm0(first.amount)}`, r ? () => openInv(r.invoice) : null) : step('receipt', FC.billsAhead(bills, X.totals(q).total), T('Flow reminds Finance'), null))]
        : [q ? ui.note('wait', h('span', { class: 'rowx', style: { gap: '8px' } }, h('b', { raw: q.no }), ui.pill(s), ['Draft', 'Waiting approval'].includes(s) ? h('span', {}, 'Not sent yet') : null)) : ui.note('info', 'No quotation yet')]),
      foot: (api) => (r ? [ui.btn('Done', { kind: 'primary', onclick: () => api.close() })] : ready ? [ui.btn('Only mark as won', { onclick: () => { api.close(); mark(); } }), ui.btn('Accept and open the job', { icon: 'check', kind: 'primary', onclick: () => { r = ui.undoable(T('Won: {t}', { t: d.title }), () => F.acceptQuote(q.id, null)); api.paint(); } })]
        : [ui.btn('Only mark as won', { onclick: () => { api.close(); mark(); } }), q ? ui.btn('Open the quotation', { icon: 'doc', kind: 'primary', onclick: () => { api.close(); FC.open('quotes', q.id); } }) : ui.btn('Make the quotation', { icon: 'doc', kind: 'primary', onclick: () => { api.close(); quoteFor(d.cusId, d.id); } })]) });
  }
  const REASONS = ['Price too high', 'Chose another brand', 'We replied too late', 'Went quiet', 'No budget', 'Bad timing', 'Not what they needed', 'Other'];
  function lost(d, after) {
    ui.formPanel({ title: 'Why did we lose it?', sub: `${cusOf(d).name}: ${d.title}, ${rm0(d.value)}`, one: true, values: { why: '', note: '', again: '' }, save: 'Mark as lost',
      fields: [{ k: 'why', label: 'Reason', type: 'chips', options: REASONS, need: true }, { k: 'note', label: 'What did they say?', type: 'area', rows: 2 }, { k: 'again', label: 'Try them again on', type: 'date', min: addDays(today(), 1) }],
      onsave: (v) => {
        if (v.why === 'Other' && !v.note.trim()) { ui.toast('Write a few words about the reason', { tone: 'bad' }); return false; }
        ui.undoable(T('Marked as lost: {w}', { w: T(v.why) }), () => { const q = X.dealQuote(d); if (q && ['Sent', 'Viewed'].includes(q.status)) F.declineQuote(q.id, v.why); F.moveDeal(d.id, 'Lost', { lost: v.why }); if (v.note.trim()) { db.set('deals', d.id, { lostNote: v.note.trim() }); F.activity(d.id, d.cusId, 'note', v.note.trim()); } if (v.again) F.newTask({ title: `Try ${cusOf(d).name} again: ${d.title}`, due: v.again, who: d.owner }); });
        if (after) after(); return true;
      } });
  }

  function closedList(stage) {
    const l = db.where('deals', (d) => d.stage === stage).sort(FC.by((d) => d.closed || d.date, -1));
    ui.panel({ title: stage === 'Won' ? 'Deals we won' : 'Deals we lost', sub: `${FC.plural(l.length, T('deal'), T('deals'))}, ${rm0(sum(l, (d) => d.value))}`, body: () => (l.length ? h('div', { class: 'ilist' }, l.map((d) => h('button', { type: 'button', class: 'irow', onclick: () => FC.open('deals', d.id) }, ui.avatar(d.owner, 'sm'), h('div', {}, h('b', { raw: d.title }), h('small', { raw: [cusOf(d).name, FC.fShort(d.closed), d.lost ? T(d.lost) : ''].filter(Boolean).join(' · ') })), h('span', { class: 'iend tnum', raw: rm0(d.value) })))) : ui.empty({ icon: 'flag', title: 'Nothing here yet' })) });
  }

  function pipeline() {
    const st = ui.state('sal-pipe:' + me().id, { view: 'board', who: justMe() ? me().id : 'all', stage: 'Quoted' }), all = X.openDeals(), edit = canEdit();
    if (!db.all('deals').length) return ui.page({ title: 'Pipeline' }, ui.card(null, {}, ui.empty({ icon: 'handshake', title: 'No deals yet', action: edit ? h('div', { class: 'rowx', style: { justifyContent: 'center' } }, ui.btn('Paste an enquiry', { icon: 'chat', onclick: () => newQuote() }), ui.btn('New deal', { icon: 'plus', kind: 'primary', onclick: () => FC.newDeal() })) : null })));
    const own = (d) => st.who === 'all' || d.owner === st.who, body = h('div', { class: 'stackv' });
    function paint() {
      const who = st.who === 'all' ? '' : st.who, deals = all.filter(own), todo = X.followUps(who), cold = deals.filter((d) => X.cold(d).cold), month = X.likely(ms0(), FC.monthEnd(today()), who), rank = (d) => { const w = X.followWhy(d); return w ? w.rank : 9; };
      const closed = db.where('deals', (d) => ['Won', 'Lost'].includes(d.stage) && own(d) && (d.closed || d.date) >= ms0()), wonM = closed.filter((d) => d.stage === 'Won');
      const view = ui.segments([{ id: 'board', name: 'Board', icon: 'board' }, { id: 'list', name: 'List', icon: 'list' }], st.view, (v) => { st.view = v; paint(); }, 'View');
      const kp = ui.kpis([{ label: 'Open deals', icon: 'handshake', value: rm0(sum(deals, (d) => d.value)), sub: FC.plural(deals.length, T('deal'), T('deals')) }, { label: 'Likely to come in', icon: 'target', value: rm0(sum(deals, (d) => d.value * X.stage(d.stage).chance)), sub: 'all open deals' }, { label: 'Going cold', icon: 'snow', tone: cold.length ? 'wait' : '', value: rm0(sum(cold, (d) => d.value)), sub: FC.plural(cold.length, T('deal'), T('deals')), go: 'sales/follow' }, { label: 'Won this month', icon: 'check', value: rm0(month.won), sub: FC.plural(wonM.length, T('deal'), T('deals')), onclick: () => closedList('Won') }]);
      const items = deals.slice().sort((a, b) => rank(a) - rank(b) || b.value - a.value); let main;
      if (st.view === 'list') main = listView(deals.concat(db.where('deals', (d) => ['Won', 'Lost'].includes(d.stage) && own(d))));
      else if (FC.narrow()) {                          // a phone shows one stage at a time
        const l = items.concat(closed).filter((d) => d.stage === st.stage);
        main = h('div', { class: 'stackv', style: { gap: '10px' } }, ui.segments(X.STAGES.map((x) => ({ id: x.id, name: x.id, count: items.concat(closed).filter((d) => d.stage === x.id).length })), st.stage, (v) => { st.stage = v; paint(); }, 'Stage'), h('p', { class: 'mut small gapless' }, T('{a} in {n} deals', { a: rm0(sum(l, (d) => d.value)), n: l.length })),
          l.length ? h('div', { class: 'blist' }, l.map((d) => h('div', { class: 'bcard', tabindex: '0', onclick: (e) => { if (!e.target.closest('button')) FC.open('deals', d.id); }, onkeydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) FC.open('deals', d.id); } }, cardOf(d), edit ? h('button', { type: 'button', class: 'bmove', 'aria-label': 'Move to…', onclick: (e) => moveMenu(e.currentTarget, d) }, icon('dots')) : null))) : ui.card(null, {}, ui.empty({ icon: 'handshake', title: 'No deals in this stage' })));
      } else {
        main = ui.board({ cols: open4().map((s) => ({ id: s.id, name: s.id, sum: (l) => rm0(sum(l, (d) => d.value)) })).concat(['Won', 'Lost'].map((id) => ({ id, name: id, sum: (l) => T('this month {a}', { a: rm0(sum(l, (d) => d.value)) }) }))), items: items.concat(closed), col: (d) => d.stage, card: cardOf, onopen: (d) => FC.open('deals', d.id), onmove: edit ? moveDeal : null });
        main.classList.add('sal-board');
        ['Won', 'Lost'].forEach((id) => { const col = main.querySelector(`.blist[data-col="${id}"]`).parentNode; col.classList.add('sal-drop', id === 'Won' ? 'won' : 'lost'); col.querySelector('header').append(ui.linkBtn('See them', () => closedList(id))); });
      }
      body.replaceChildren(...[kp, todo.length && !FC.narrow() ? firstThing(todo[0]) : null, h('div', { class: 'rowx sb sal-bar' }, whoBar(st, all, (d) => d.owner, paint) || h('span', {}), view), main].filter(Boolean));
    }
    paint();
    return ui.page({ title: 'Pipeline', actions: edit ? [ui.btn('Paste an enquiry', { icon: 'chat', onclick: () => newQuote() }), ui.btn('New deal', { icon: 'plus', kind: 'primary', onclick: () => FC.newDeal() })] : null }, body);
  }
  function listView(rows) {
    return ui.table({ id: 'sal-deals', rows, filter: 'open', allName: 'All', searchText: 'Deal or customer', onrow: (d) => FC.open('deals', d.id), mark: (d) => X.cold(d).cold,
      filters: [{ id: 'open', name: 'Open', test: (d) => X.stage(d.stage).limit > 0 }, { id: 'cold', name: 'Going cold', test: (d) => X.cold(d).cold }, { id: 'won', name: 'Won', test: (d) => d.stage === 'Won' }, { id: 'lost', name: 'Lost', test: (d) => d.stage === 'Lost' }],
      cols: [{ label: 'Deal', main: true, get: (d) => `${d.title} ${cusOf(d).name}`, cell: (d) => h('div', {}, h('b', { raw: d.title }), h('small', { raw: cusOf(d).name })) }, { label: 'Stage', badge: true, get: (d) => d.stage, sortBy: (d) => X.STAGES.findIndex((s) => s.id === d.stage), cell: (d) => ui.pill(d.stage, d.stage === 'Won' ? 'ok' : d.stage === 'Lost' ? 'bad' : d.stage === 'Enquiry' ? 'idle' : 'go') }, { label: 'Value', amount: true, right: true, get: (d) => d.value, cell: (d) => rm0(d.value) },
        { label: 'Next step', meta: true, get: (d) => d.next || d.lost || '', sortBy: (d) => d.nextOn || '9999', cell: (d) => (X.stage(d.stage).limit ? nextLine(d) : d.lost ? h('span', {}, d.lost) : null) }, { label: 'Expected by', hide: 'm', right: true, get: (d) => (X.stage(d.stage).limit ? d.close || '' : ''), cell: (d) => (X.stage(d.stage).limit && d.close ? h('span', { raw: FC.fShort(d.close) }) : null) }, { label: 'Last contact', hide: 'm', right: true, get: (d) => X.lastTouch(d), cell: (d) => FC.rel(X.lastTouch(d)) }, { label: 'With', hide: 'm', get: (d) => FC.empFirst(d.owner), cell: (d) => ui.person(d.owner) }],
      empty: { icon: 'handshake', title: 'No deals yet' } });
  }

  /* ---------- one deal ---------- */
  const ACTS = { call: ['phone', 'Call', 'go'], whatsapp: ['whatsapp', 'WhatsApp', 'ok'], email: ['mail', 'Email', 'go'], visit: ['map', 'Visit', 'go'], note: ['edit', 'Note', ''] };
  /* what Flow wrote on the timeline itself is kept in English: read here in the language on screen. A person's own words stay as they are */
  const said = (a) => { const t = String(a.text || ''), m = a.type === 'note' && /^(?:Moved from (\w[\w ]*) to (\w[\w ]*)|Lost: (.+)|Handed over from (.+) to (.+))$/.exec(t); return !m ? t : m[1] ? T('Moved from {a} to {b}', { a: T(m[1]), b: T(m[2]) }) : m[3] ? `${T('Lost')}: ${T(m[3])}` : T('Handed over from {a} to {b}', { a: m[4], b: m[5] }); };
  const actItem = (a) => { const k = ACTS[a.type] || ACTS.note; return { icon: k[0], title: T(k[1]), tone: k[2], text: said(a), when: [FC.empFirst(a.by), FC.rel(a.date)].filter(Boolean).join(' · '), at: a.date + (a.createdAt || '').slice(10) }; };
  function dealEvents(d) {
    const q = X.dealQuote(d), l = db.where('activities', (a) => a.dealId === d.id).map(actItem);
    if (q) { l.push({ icon: 'doc', title: T('Quotation {n}', { n: q.no }), text: `${rm0(X.totals(q).total)}, ${T(X.quoteState(q))}`, when: FC.rel(X.sentOn(q)), at: X.sentOn(q) + 'T09' }); const g = FC.group(q.views || [], (v) => FC.iso(new Date(v))); Object.keys(g).forEach((day) => l.push({ icon: 'eye', tone: 'ok', title: g[day].length === 1 ? T('The customer opened the quotation') : T('The customer opened the quotation {n} times', { n: g[day].length }), when: `${FC.rel(day)}, ${g[day].map(FC.time).join(', ')}`, at: day + 'T' + g[day][g[day].length - 1].slice(11) })); }
    return l.sort(FC.by((x) => x.at, -1));
  }
  function nextForm(d) {
    ui.formPanel({ title: 'Next step', sub: d.title, one: true, values: { next: d.next, nextOn: d.nextOn >= today() ? d.nextOn : X.addWork(today(), 1) }, fields: [{ k: 'next', label: 'What will you do?', need: true, auto: true, ph: 'Call about the start date' }, { k: 'nextOn', label: 'On', type: 'date', need: true, min: today() }], onsave: (v) => { ui.undoable(T('Next: {x}, {d}', { x: v.next, d: FC.fDay(v.nextOn) }), () => { db.set('deals', d.id, { next: v.next, nextOn: v.nextOn, later: '' }); db.log('Planned {x} on {t}', { vars: { x: v.next, t: d.title }, module: 'sales', ref: d.id }); }); } });
  }
  const aside = (d, day) => ui.undoable(T('Put aside until {d}', { d: FC.fShort(day) }), () => { db.set('deals', d.id, { later: day }); db.log('Put {t} aside until {d}', { vars: { t: d.title, d: FC.fShort(day) }, module: 'sales', ref: d.id }); });
  const asideItems = (d) => [{ head: 'Put aside' }, { name: 'Until the next working day', icon: 'clock', run: () => aside(d, X.addWork(today(), 1)) }, { name: 'For a week', icon: 'clock', run: () => aside(d, addDays(today(), 7)) }, { name: 'For a month', icon: 'clock', run: () => aside(d, FC.addMonths(today(), 1)) }];
  function editDeal(d) {
    ui.formPanel({ title: 'Edit deal', values: Object.assign({}, d), save: 'Save', fields: [{ k: 'title', label: 'What they want', need: true, span: true }, { k: 'value', label: 'Value before tax', type: 'money', min: 0 }, { k: 'close', label: 'Expected to close', type: 'date' }, { k: 'owner', label: 'Salesperson', type: 'select', options: sellers().map((e) => ({ id: e.id, name: e.name, raw: 1 })) }, { k: 'source', label: 'Came from', type: 'select', options: SOURCES }, { k: 'next', label: 'Next step' }, { k: 'nextOn', label: 'On', type: 'date' }],
      onsave: (v) => { ui.undoable('Saved', () => { const was = d.owner; db.set('deals', d.id, { title: v.title, value: +v.value || 0, close: v.close, owner: v.owner, source: v.source, next: v.next, nextOn: v.nextOn }); if (v.owner !== was) F.activity(d.id, d.cusId, 'note', `Passed from ${FC.emp(was)} to ${FC.emp(v.owner)}`); db.log('Changed deal {t}', { vars: { t: v.title }, module: 'sales', ref: d.id }); }); } });
  }
  function removeDeal(d, api) { ui.confirm('Delete this deal?', { text: 'The customer and quotations stay', ok: 'Delete', danger: true }).then((ok) => { if (!ok) return; api.close(); ui.undoable('Deal deleted', () => { db.where('activities', (a) => a.dealId === d.id).slice().forEach((a) => db.del('activities', a.id)); db.del('deals', d.id); db.log('Deleted deal {t}', { vars: { t: d.title }, module: 'sales' }); }); }); }

  const noEntry = () => ui.toast('Your role can\'t open this record', { tone: 'bad' });
  function openDeal(id) {
    if (!FC.can('sales', 'view')) { noEntry(); return; } if (!db.get('deals', id)) { gone(); return; }
    const tell = canEdit() ? teller(id) : null, st = { all: false };
    ui.panel({ keep: () => !!(tell && tell.words()), title: () => (db.get('deals', id) || {}).title || '', class: 'sal-deal',
      sub: () => { const d = db.get('deals', id); return d ? h('p', {}, linkTo(cusOf(d).name, () => FC.open('customers', d.cusId)), h('span', { raw: ` · ${FC.emp(d.owner)}${d.source ? ' · ' + T(d.source) : ''}` })) : null; },
      body: (api) => {
        const d = db.get('deals', id); if (!d) return ui.empty({ icon: 'folder', title: 'This deal was deleted' });
        const c = cusOf(d), q = X.dealQuote(d), s = X.stage(d.stage), shut = !s.limit, w = shut ? null : X.followWhy(d), job = db.get('projects', d.projId), at = X.STAGES.findIndex((x) => x.id === d.stage), ev = dealEvents(d), edit = canEdit(), has = db.where('invoices', (i) => i.cusId === c.id).length;
        return [
          h('div', { class: 'chain sal-steps' }, shut ? [ui.pill(d.stage), h('span', { class: 'sal-shut', raw: [FC.fShort(d.closed), d.lost ? T(d.lost) : ''].filter(Boolean).join(' · ') }), edit ? ui.linkBtn('Open it again', () => ui.undoable('Open again', () => F.moveDeal(id, q ? 'Negotiating' : 'Enquiry'))) : null]
            : open4().map((x, i) => [i ? icon('chev') : null, h(edit && i !== at ? 'button' : 'span', { type: edit && i !== at ? 'button' : null, class: i < at ? 'done' : i === at ? 'now' : '', 'aria-current': i === at ? 'step' : null, onclick: edit && i !== at ? () => moveDeal(d, x.id) : null }, i < at ? icon('check') : null, x.id)])),
          w && w.kind !== 'promised' ? whyChips(w) : null,
          h('div', { class: 'sal-facts' }, h('div', {}, h('small', {}, 'Value'), h('b', { class: 'tnum', raw: rm0(d.value) })), shut ? h('div', {}, h('small', {}, 'Took'), h('b', { raw: T('{n} days', { n: Math.max(0, diff(d.date, d.closed || d.date)) }) })) : h('div', { class: 'sal-chance' }, h('small', {}, 'Chance'), h('span', {}, FC.chart.ring(s.chance, { size: 30, text: ' ', tone: s.chance >= 0.5 ? 'ok' : '' }), h('b', { raw: FC.pct(s.chance) }))), h('div', {}, h('small', {}, shut ? 'Closed' : 'Expected by'), h('b', { raw: FC.fShort(shut ? d.closed : d.close) || '–' }))),
          shut ? null : h('div', { class: 'sal-step' }, h('div', {}, h('small', {}, 'Next step'), nextLine(d)), edit ? ui.btn('Change', { small: true, onclick: () => nextForm(d) }) : null),
          ui.kv([[T('Quotation'), q ? h('span', { class: 'rowx', style: { gap: '8px' } }, linkTo(q.no, () => FC.open('quotes', q.id)), quotePill(q)) : edit && !shut ? ui.linkBtn('Make one', () => quoteFor(d.cusId, d.id), 'arrow') : T('None yet')], job ? [T('Job'), h('span', { class: 'rowx', style: { gap: '8px' } }, linkTo(`${job.no} ${job.name}`, () => FC.open('projects', job.id)), ui.pill(job.status))] : null,
            seeOwed(c) && has ? [T('How they pay'), h('span', { class: 'rowx', style: { gap: '6px' } }, ui.pill(X.habit(c.id).label, X.habit(c.id).tone), payChips(X.habit(c.id)))] : null, [T('Contact'), raw([c.contact, c.phone].filter(Boolean).join(', '))], d.lostNote ? [T('They said'), raw(d.lostNote)] : null]),
          !shut && tell ? tell : null,
          h('div', { class: 'sect' }, h('h4', {}, 'What happened so far'), ev.length ? ui.timeline(ev.slice(0, st.all ? 99 : 6)) : h('p', { class: 'mut small gapless' }, 'Nothing yet'), ev.length > 6 && !st.all ? h('div', {}, ui.linkBtn(T('Show all {n}', { n: ev.length }), () => { st.all = true; api.paint(); })) : null)];
      },
      foot: (api) => {
        const d = db.get('deals', id); if (!d || !canEdit()) return [ui.btn('Close', { onclick: () => api.shut() })]; const shut = !X.stage(d.stage).limit, q = X.dealQuote(d), job = db.get('projects', d.projId);
        const more = ui.btn('', { icon: 'dots', label: 'More', onclick: (e) => ui.menu(e.currentTarget, [{ name: 'Edit', icon: 'edit', run: () => editDeal(d) }, { name: 'Add a task', icon: 'task', run: () => (FC.newTask ? FC.newTask({ title: d.title, who: d.owner, due: d.nextOn }) : null) }].concat(shut ? [] : ['-'], shut ? [] : asideItems(d), ['-', { name: 'Delete', icon: 'trash', danger: true, run: () => removeDeal(d, api) }])) });
        if (shut) return [more, job ? ui.btn('Open the job', { icon: 'tool', kind: 'primary', onclick: () => FC.open('projects', job.id) }) : q ? ui.btn('Open the quotation', { icon: 'doc', kind: 'primary', onclick: () => FC.open('quotes', q.id) }) : ui.btn('Close', { onclick: () => api.shut() })];
        return [more, ui.btn('Lost', { onclick: () => lost(d) }), ui.btn('Won', { icon: 'check', onclick: () => won(d) }), ui.btn('Follow up', { icon: 'chat', kind: 'primary', onclick: () => FC.followUp(id) })];
      } });
  }

  /* ---------- new deal ---------- */
  const SOURCES = ['WhatsApp', 'Phone', 'Walk-in', 'Referral', 'Repeat customer', 'Website', 'Facebook', 'TikTok', 'Event', 'Cold call', 'Campaign', 'Other'];
  FC.newDeal = (values) => {
    if (!canEdit()) return; const v = Object.assign({ cus: '', phone: '', title: '', value: null, source: 'WhatsApp', owner: canEdit() && me().role === 'sales' ? me().id : (sellers()[0] || me()).id, next: 'Reply and ask what they need', nextOn: today() }, values); if (v.cusId) v.cus = (db.get('customers', v.cusId) || {}).name || '';
    const known = (x) => db.find('customers', (c) => c.type !== 'Counter' && FC.norm(c.name) === FC.norm(x.cus)), tip = h('div', { class: 'sal-tip' });
    let of = values && values.owner ? v.cusId || '' : ''; const look = (x) => { const c = known(x), near = c ? [] : X.sameCustomer({ name: x.cus, phone: x.phone }); tip.replaceChildren(...(c ? [ui.note('ok', h('span', { class: 'rowx', style: { gap: '8px' } }, h('b', { raw: c.name }), h('span', { raw: T('with {w}', { w: FC.empFirst(c.owner) }) }), seeOwed(c) && X.credit(c.id).over ? chip('lock', T('Owes {a}, over limit', { a: rm0(X.credit(c.id).owed) }), 'bad') : null))] : near.length ? [ui.note('wait', h('span', { raw: T('Is it {c}? ({w})', { c: near[0].c.name, w: near[0].why }) }), ui.linkBtn('Use this one', () => { f.set('cus', near[0].c.name); look(f.values); }))] : []));
      if (c && c.id !== of) { of = c.id; if (me().role !== 'sales' && sellers().some((e) => e.id === c.owner)) f.set('owner', c.owner); } };      // their own salesperson, until somebody picks another
    const f = ui.form([{ k: 'cus', label: 'Who is asking?', need: true, auto: !v.cus, span: true, ph: 'Company or person', list: () => db.where('customers', (c) => c.type !== 'Counter').map((c) => c.name) }, { k: 'title', label: 'What do they want?', need: true, span: true, ph: '8 units for a new office' }, { k: 'value', label: 'Rough value', type: 'money', min: 0 }, { k: 'phone', label: 'Phone', type: 'tel', show: (x) => !known(x) }, { k: 'next', label: 'Next step', need: true }, { k: 'nextOn', label: 'On', type: 'date', need: true, min: today() }, { k: 'source', label: 'Came from', type: 'select', options: SOURCES }, { k: 'owner', label: 'Salesperson', type: 'select', options: sellers().map((e) => ({ id: e.id, name: e.name, raw: 1 })) }], v, { onchange: look });
    look(v);
    ui.panel({ title: 'New deal', live: false, hold: true, body: (api) => [h('button', { type: 'button', class: 'sal-paste', onclick: () => { api.shut(); newQuote(); } }, h('span', { class: 'iic' }, icon('spark')), h('div', {}, h('b', {}, 'Have their message? Paste it instead')), icon('chev')), f.el, tip], foot: (api) => [ui.btn('Cancel', { onclick: () => api.close() }), ui.btn('Save deal', { kind: 'primary', onclick: () => {
      if (!f.check()) return; const x = f.values; let d;
      ui.undoable(T('Deal added: {t}', { t: x.title }), () => { const c = known(x) || db.add('customers', { name: x.cus.trim(), type: 'Project', terms: 14, owner: x.owner, limit: 20000, reg: '', tin: '', email: '', phone: x.phone || '', addr: '', contact: '', lang: 'en', date: today() }); d = db.add('deals', { title: x.title.trim(), cusId: c.id, stage: 'Enquiry', owner: x.owner, date: today(), value: +x.value || 0, source: x.source, campId: x.campId || '', next: x.next, nextOn: x.nextOn, close: addDays(today(), 30), lost: '', closed: '' }); F.activity(d.id, c.id, 'note', `${x.source} enquiry. ${x.title.trim()}.`); db.log('Added deal {t}', { vars: { t: d.title }, module: 'sales', ref: d.id }); });
      api.close(); FC.open('deals', d.id);
    } })] });
  };

  /* ---------- follow-ups ---------- */
  // who called, wrote or visited whom: one group for each salesperson. Seven days back, so a Monday meeting still sees last week
  function contactList(l) {
    const g = FC.group(l, (a) => a.by), ids = Object.keys(g).sort(FC.by((id) => g[id].length, -1));
    ui.panel({ title: 'Contacts, last 7 days', body: () => ids.map((id) => h('div', { class: 'sect' }, h('h4', { raw: FC.emp(id) }), h('div', { class: 'ilist' }, g[id].slice().sort(FC.by((a) => a.date + (a.createdAt || ''), -1)).map((a) => { const k = ACTS[a.type] || ACTS.note, words = said(a).replace(/\s+/g, ' '); return h('button', { type: 'button', class: 'irow', onclick: () => (db.get('deals', a.dealId) ? FC.open('deals', a.dealId) : FC.open('customers', a.cusId)) }, h('span', { class: 'iic ' + k[2] }, icon(k[0])), h('div', {}, h('b', { raw: cusOf(a).name }), h('small', { raw: `${T(k[1])}: ${words.length > 90 ? words.slice(0, 88).trimEnd() + '…' : words}` })), h('span', { class: 'iend small', raw: FC.rel(a.date) })); })))) });
  }
  function follow() {
    const st = ui.state('sal-follow:' + me().id, { who: justMe() ? me().id : 'all', aside: false }), every = X.followUps(), edit = canEdit(), body = h('div', { class: 'stackv' }), btnBox = h('div', { class: 'pacts' });
    function row(w, n) {
      const c = cusOf(w.d), k = KINDS[w.kind];
      return h('div', { class: 'sal-row' }, h('span', { class: 'sal-no', raw: String(n) }), h('span', { class: 'iic ' + k[1] }, icon(k[0])),
        h('button', { type: 'button', class: 'sal-main', onclick: () => FC.open('deals', w.d.id) }, h('b', { raw: c.name }), h('span', { class: 'sal-sub', raw: w.d.title }), whyChips(w)),
        h('div', { class: 'sal-amt' }, h('b', { class: 'tnum', raw: rm0(w.d.value) }), h('small', { raw: FC.empFirst(w.d.owner) })),
        edit ? h('div', { class: 'sal-do' }, ui.btn('', { icon: 'phone', small: true, label: 'Call', onclick: () => callSheet(w.d.id) }), ui.btn('Write', { icon: 'chat', small: true, kind: 'tint', onclick: () => FC.followUp(w.d.id) }), ui.btn('', { icon: 'dots', small: true, kind: 'plain', label: 'More', onclick: (e) => ui.menu(e.currentTarget, [{ name: 'Open the deal', icon: 'handshake', run: () => FC.open('deals', w.d.id) }, { name: 'Change the next step', icon: 'calendar', run: () => nextForm(w.d) }, '-'].concat(asideItems(w.d), ['-', { name: 'Mark as lost', icon: 'x', danger: true, run: () => lost(w.d) }])) })) : null);
    }
    function paint() {
      const own = (d) => st.who === 'all' || d.owner === st.who, l = every.filter((w) => own(w.d)), cold = X.openDeals().filter((d) => own(d) && X.cold(d).cold), opened = l.filter((w) => w.kind === 'opened'), wk = addDays(today(), -7), did = db.where('activities', (a) => a.type !== 'note' && a.date >= wk && (st.who === 'all' || a.by === st.who)), put = X.openDeals().filter((d) => own(d) && d.later && d.later > today()); let n = 0;
      btnBox.replaceChildren(...(edit && l.length ? [ui.btn('Go through them one by one', { icon: 'play', kind: 'primary', onclick: () => oneByOne(l) })] : []));
      body.replaceChildren(...[
        !db.all('deals').length ? null : ui.kpis([{ label: 'To follow up', icon: 'coins', value: rm0(sum(l, (w) => w.d.value)), sub: FC.plural(l.length, T('deal'), T('deals')) }, { label: 'Going cold', icon: 'snow', tone: cold.length ? 'wait' : '', value: rm0(sum(cold, (d) => d.value)), sub: cold.length ? T('{n} deals, oldest {d} days', { n: cold.length, d: Math.max(...cold.map((d) => X.cold(d).days)) }) : '' }, { label: 'Just opened', icon: 'eye', value: String(opened.length) }, { label: 'Contacts, last 7 days', icon: 'check', value: String(did.length), onclick: did.length ? () => contactList(did) : null }]),
        whoBar(st, every, (w) => w.d.owner, paint),
        l.length ? h('section', { class: 'fcard sal-list' }, Object.keys(KINDS).map((k) => { const g = l.filter((w) => w.kind === k); return g.length ? h('div', { class: 'sal-grp' }, h('h3', {}, KINDS[k][2], h('span', { raw: rm0(sum(g, (w) => w.d.value)) })), g.map((w) => row(w, ++n))) : null; })) : ui.card(null, {}, ui.empty({ icon: 'check', title: db.all('deals').length ? 'Nobody is waiting for you' : 'Nothing to follow up yet', action: edit ? ui.btn('New deal', { icon: 'plus', onclick: () => FC.newDeal() }) : null })),
        put.length ? h('div', { class: 'mut small' }, T('{n} put aside for later.', { n: put.length }), ' ', ui.linkBtn(st.aside ? 'Hide them' : 'Show them', () => { st.aside = !st.aside; paint(); })) : null,
        put.length && st.aside ? h('div', { class: 'fcard' }, h('div', { class: 'ilist' }, put.map((d) => h('div', { class: 'irow' }, h('div', {}, h('b', { raw: cusOf(d).name }), h('small', { raw: `${d.title} · ${T('until {d}', { d: FC.fShort(d.later) })}` })), edit ? ui.btn('Bring back', { small: true, onclick: () => db.set('deals', d.id, { later: '' }) }) : null)))) : null].filter(Boolean));
    }
    paint();
    const p = ui.page({ title: 'Follow-ups' }, body); p.querySelector('.phead').append(btnBox); return p;
  }

  /* one customer at a time: why, what to say, when to try again. Nothing leaves before a person presses send in their own WhatsApp or email */
  function oneByOne(list) {
    const ids = list.map((w) => w.d.id), got = { sent: 0, skip: 0, lost: 0, rm: 0 }; let i = 0, cur = null;
    const load = () => { const d = db.get('deals', ids[i]); if (!d) { cur = null; return; } const m = words(d); cur = { d, c: cusOf(d), m, w: X.followWhy(d) || list[i], lang: m.texts[m.lang] ? m.lang : 'en', on: nextTry(m.sit).on, call: null, mine: {} }; cur.text = m.texts[cur.lang]; };
    /* a call note that was typed and not saved is kept on the deal when the next customer comes */
    const step = (sent, shut) => { const told = cur && cur.told ? cur.told.words() : ''; if (told) { const d = cur.d; ui.undoable('Saved in the notes', () => F.activity(d.id, d.cusId, 'note', told)); } if (sent) { got.sent++; got.rm += cur.d.value; } else if (shut) got.lost++; else got.skip++; i++; if (i < ids.length) load(); p.saved(); p.paint(); p.body.scrollTop = 0; };
    const send = (how) => { const { d, c, m, text, on } = cur; if (how === 'Email') ui.mail(c.email || '', m.subject, text); else ui.wa(db.settings().demo ? '' : c.phone, text); F.contact(d.id, { type: how === 'Email' ? 'email' : 'whatsapp', text, next: TRY[m.sit][1], nextOn: on }); ui.toast(T('Saved. Next try {d}', { d: FC.fDay(on) })); step(true); };
    load(); const names = { en: 'English', ms: 'Bahasa Malaysia', zh: '中文' }, end = () => i >= ids.length;
    const p = ui.panel({ title: () => (end() ? 'That is everyone' : 'Follow-ups'), sub: () => (end() ? '' : T('{a} of {b}', { a: i + 1, b: ids.length })), center: true, wide: true, live: false, hold: true, strip: true, class: 'sal-run',
      body: () => {
        if (end()) return [h('div', { class: 'sal-done' }, h('span', { class: 'eic' }, icon('check')), h('b', { raw: T('{a} covered', { a: rm0(got.rm) }) }), chips(chip('check', T('{n} contacted', { n: got.sent }), 'ok'), got.skip ? chip('', T('{n} skipped', { n: got.skip })) : null, got.lost ? chip('x', T('{n} closed as lost', { n: got.lost }), 'bad') : null))];
        if (!cur) return ui.note('info', 'This deal is no longer here.'); const { d, c, w, m } = cur, q = X.dealQuote(d);
        return [ui.bar(i / ids.length),
          h('div', { class: 'sal-head' }, ui.avatar(c.name), h('div', {}, h('b', { raw: c.name }), h('small', {}, raw(c.contact ? c.contact + (c.phone ? ' · ' : '') : ''), c.phone ? h('span', { class: 'nowrap', raw: c.phone }) : '')), h('div', { class: 'sal-amt' }, h('b', { class: 'tnum', raw: rm0(d.value) }), linkTo(q ? q.no : T('Open the deal'), () => (q ? FC.open('quotes', q.id) : FC.open('deals', d.id))))),
          h('div', { class: 'sal-why1' }, h('b', { raw: d.title }), whyChips(w), seeOwed(c) && X.habit(c.id).count ? h('span', { class: 'rowx', style: { gap: '6px' } }, ui.pill(X.habit(c.id).label, X.habit(c.id).tone), payChips(X.habit(c.id))) : null),
          cur.call ? cur.call : [h('div', { class: 'rowx sb' }, ui.segments(Object.keys(names).map((l) => ({ id: l, name: names[l] })), cur.lang, (l) => { cur.mine[cur.lang] = cur.text; cur.lang = l; cur.text = l in cur.mine ? cur.mine[l] : m.texts[l]; p.paint(); }, 'Language'), ui.tag(FITS[m.sit])), (() => { const a = h('textarea', { rows: 8, 'aria-label': 'Message', oninput: (e) => { cur.text = e.target.value; } }); a.value = cur.text; return a; })(), h('div', { class: 'sal-again' }, h('small', {}, 'No answer? Try again on'), dayChips(cur.on, (x) => { cur.on = x; p.paint(); }))]];
      },
      foot: (api) => (end() ? [ui.btn('Done', { kind: 'primary', onclick: () => api.close() })] : !cur ? [ui.btn('Next', { onclick: () => step(false) })] : cur.call ? [ui.btn('Back to the message', { onclick: () => { cur.call = null; p.paint(); } })]
        : [cur.m.sit === 'last' ? ui.btn('Close as lost', { kind: 'plain', class: 'dangerlink', onclick: () => lost(cur.d, () => step(false, true)) }) : null, ui.btn('Skip', { kind: 'plain', onclick: () => step(false) }), ui.btn('I phoned them', { icon: 'phone', onclick: () => { cur.call = cur.told = cur.told || teller(cur.d.id, { type: 'call', bare: true, onsaved: () => step(true) }); p.paint(); } }), cur.c.email ? ui.btn('Email', { icon: 'mail', onclick: () => send('Email') }) : null, ui.btn('WhatsApp', { icon: 'whatsapp', kind: 'primary', onclick: () => send('WhatsApp') })]) });
  }

  /* ---------- customers ---------- */
  const KIND = { Project: 'Project', Dealer: 'Dealer', 'Service contract': 'Service contract', Counter: 'Counter' };
  const missing = (c) => (c.type === 'Counter' ? [] : F.einvMissing({ cusId: c.id }));
  const leavers = () => X.staff().filter((e) => e.lastDay && diff(today(), e.lastDay) >= 0 && diff(today(), e.lastDay) <= 30 && (db.where('customers', (c) => c.owner === e.id).length || X.openDeals().some((d) => d.owner === e.id)));
  function strip(ic, tone, title, bits, label, run) { return h('section', { class: 'sal-first' }, h('span', { class: 'iic ' + tone }, icon(ic)), h('div', { class: 'sal-ft' }, h('b', { raw: title }), bits), ui.btn(label, { small: true, kind: 'tint', onclick: run })); }
  function customers() {
    const all = db.where('customers', (c) => c.type !== 'Counter'), money = FC.can('finance', 'view') || canEdit(), edit = editCus();
    const acts = edit ? [lead() && sellers().length > 1 ? ui.btn('Hand over', { icon: 'swap', onclick: () => handOver() }) : null, ui.btn('New customer', { icon: 'plus', kind: 'primary', onclick: () => editCustomer() })] : null;
    if (!all.length) return ui.page({ title: 'Customers' }, ui.card(null, {}, ui.empty({ icon: 'building', title: 'No customers yet', action: edit ? h('div', { class: 'rowx', style: { justifyContent: 'center' } }, ui.btn('Scan a name card', { icon: 'card', go: 'sales/cards' }), ui.btn('New customer', { icon: 'plus', kind: 'primary', onclick: () => editCustomer() })) : null })));
    const info = new Map(all.map((c) => [c.id, { h: X.habit(c.id), see: seeOwed(c), cr: X.credit(c.id), miss: missing(c) }])), I = (c) => info.get(c.id), lateOf = (c) => sum(I(c).h.open.filter((i) => X.daysLate(i) > 0), X.balance), seen = all.filter((c) => I(c).see), only = (id) => { ui.setFilter('sal-cus' + (justMe() ? me().id : ''), id); FC.refresh(); };
    const owed = sum(seen, (c) => I(c).h.owed), late = sum(seen, lateOf), over = seen.filter((c) => I(c).cr.over), miss = all.filter((c) => I(c).miss.length), risk = seen.filter((c) => ['At risk', 'Getting slower'].includes(I(c).h.label)), gone1 = lead() ? leavers()[0] : null, stop = seen.filter((c) => I(c).h.stopped).sort((a, b) => I(b).h.owed - I(a).h.owed)[0];
    const cols = [{ label: 'Customer', main: true, get: (c) => c.name, cell: (c) => h('div', { class: 'who' }, ui.avatar(c.name, 'sm'), h('span', {}, h('b', { raw: c.name }), h('small', { raw: [c.contact, T(KIND[c.type] || c.type)].filter(Boolean).join(' · ') }))) },
      { label: 'With', meta: true, get: (c) => FC.empFirst(c.owner), cell: (c) => ui.person(c.owner) }, { label: 'Terms', hide: 'm', right: true, get: (c) => c.terms, cell: (c) => T('{n} days', { n: c.terms }) }];
    if (money) cols.push({ label: 'Owes us', amount: true, right: true, get: (c) => (I(c).see ? I(c).h.owed : 0), cell: (c) => (I(c).see ? h('div', {}, h('b', { raw: I(c).h.owed ? rm0(I(c).h.owed) : '–' }), lateOf(c) ? h('small', { class: 'sal-late', raw: T('{a} late', { a: rm0(lateOf(c)) }) }) : null) : h('span', { class: 'dim', title: 'Only the customer\'s own salesperson, the sales manager and finance see this' }, icon('lock'))) }, { label: 'How they pay', badge: true, get: (c) => (I(c).see ? I(c).h.label : ''), cell: (c) => (I(c).see ? h('span', { title: X.habitText(I(c).h) }, ui.pill(I(c).h.label, I(c).h.tone)) : null) });
    cols.push({ label: 'E-invoice', hide: 'm', get: (c) => (I(c).miss.length ? 0 : 1), cell: (c) => (I(c).miss.length ? h('span', { class: 'sal-mis', raw: T('{x} missing', { x: I(c).miss.map((x) => T(x)).join(', ') }) }) : h('span', { class: 'sal-ok' }, icon('check'), 'Ready')) });
    return ui.page({ title: 'Customers', actions: acts },
      ui.kpis(money ? [{ label: justMe() ? 'My customers owe' : 'Customers owe us', icon: 'coins', value: rm0(owed), sub: T('{n} customers', { n: seen.filter((c) => I(c).h.owed).length }) }, { label: 'Late', icon: 'clock', tone: late ? 'wait' : '', value: rm0(late), sub: T('{n} customers', { n: seen.filter((c) => lateOf(c)).length }), onclick: () => only('late') }, { label: 'Over credit limit', icon: 'lock', tone: over.length ? 'wait' : '', value: String(over.length), sub: over.length ? T('{a} above the limits', { a: rm0(sum(over, (c) => I(c).cr.over)) }) : '', onclick: () => only('over') }, { label: 'Details missing', icon: 'doc', value: String(miss.length), sub: T('not ready for e-invoices').replace('e-', 'e-\u2060'), onclick: () => only('miss') }]
        : [{ label: 'Customers', icon: 'building', value: String(all.length), sub: T('{n} with a service contract', { n: all.filter((c) => c.type === 'Service contract').length }) }, { label: 'With an open deal', icon: 'handshake', value: String(all.filter((c) => X.openDeals().some((d) => d.cusId === c.id)).length) }, { label: 'With a running job', icon: 'tool', value: String(all.filter((c) => db.all('projects').some((j) => j.cusId === c.id && j.status === 'In progress')).length) }]),
      gone1 ? strip('swap', 'wait', T('{w} leaves on {d}', { w: gone1.name, d: FC.fDay(gone1.lastDay) }), chips(chip('building', T('{n} customers', { n: db.where('customers', (c) => c.owner === gone1.id).length })), chip('handshake', FC.plural(X.openDeals().filter((d) => d.owner === gone1.id).length, T('open deal'), T('open deals')))), 'Hand over', () => handOver(gone1.id)) : stop ? strip('coins', 'bad', T('{c} has stopped paying', { c: stop.name }), chips(chip('warn', T('{n} days unpaid', { n: I(stop).h.since }), 'bad'), chip('coins', rm0(I(stop).h.owed), 'bad')), 'Open customer', () => FC.open('customers', stop.id)) : null,
      ui.table({ id: 'sal-cus' + (justMe() ? me().id : ''), rows: all, cols, sort: 0, filter: justMe() ? 'mine' : 'all', searchText: 'Name or phone', find: (c) => [c.contact, c.phone, c.email, c.reg, c.tin], onrow: (c) => FC.open('customers', c.id), filters: [me().role === 'sales' ? { id: 'mine', name: 'Mine', test: (c) => c.owner === me().id } : null, money ? { id: 'late', name: 'Late', test: (c) => I(c).see && lateOf(c) > 0 } : null, money ? { id: 'risk', name: 'Paying slower', test: (c) => risk.includes(c) } : null, money ? { id: 'over', name: 'Over limit', test: (c) => over.includes(c) } : null, { id: 'miss', name: 'Details missing', test: (c) => I(c).miss.length > 0 }].filter(Boolean),
        tools: edit ? ui.btn('', { icon: 'download', small: true, label: 'Save as a file for Excel', onclick: () => ui.saveCsv('Customers', [['Name', 'Contact', 'Phone', 'Email', 'SSM number', 'TIN', 'Address', 'Terms', 'Salesperson']].concat(all.filter((c) => !justMe() || c.owner === me().id).map((c) => [c.name, c.contact, c.phone, c.email, c.reg, c.tin, c.addr, c.terms, FC.emp(c.owner)]))) }) : null }));
  }

  /* how late the last invoices were paid, oldest to newest; those still waiting are drawn open */
  function delayBars(hb) {
    const l = hb.lates.slice(0, 8).reverse().map((n) => ({ n })).concat(hb.open.map(X.daysLate).filter((n) => n > 0).sort((a, b) => b - a).slice(0, 5).map((n) => ({ n, open: 1 }))); if (!l.length) return null; const max = Math.max(20, ...l.map((x) => x.n));
    return h('div', { class: 'sal-bars', role: 'img', 'aria-label': X.habitText(hb) }, l.map((x) => h('div', { class: (x.open ? 'open ' : '') + (x.n <= 0 ? 'ok' : x.n > 30 ? 'bad' : 'wait'), title: x.open ? T('Not paid yet, {n} days late', { n: x.n }) : x.n > 0 ? T('Paid {n} days late', { n: x.n }) : T('Paid on time') }, h('b', { raw: String(Math.max(0, x.n)) }), h('i', { style: { height: Math.max(4, (54 * Math.max(0, x.n)) / max) + 'px' } }))));
  }
  const delayBox = (hb) => { const b = delayBars(hb); return b ? h('div', { class: 'sal-pay' }, b, h('div', { class: 'sal-leg' }, h('span', {}, 'Days late, oldest to newest'), hb.open.some((i) => X.daysLate(i) > 0) ? h('span', {}, h('i', {}), 'still not paid') : null)) : null; };

  /* everything that belongs to one customer, as chains: deal, quotation, job, invoices */
  function linksOf(c) {
    const used = new Set(), chains = [], invOf = (f) => db.where('invoices', (i) => i.cusId === c.id && f(i)).sort(FC.by((i) => i.date)), node = (ic, text, state, run, tone) => ({ ic, text, state, run, tone }), money = seeOwed(c);
    const invNodes = (l) => l.slice(0, 4).map((i) => { used.add(i.id); return node('receipt', i.no, money ? X.invState(i) : '', money ? () => openInv(i) : null); });
    const jobs = new Set();
    db.where('deals', (d) => d.cusId === c.id).sort(FC.by((d) => d.date, -1)).forEach((d) => { const n = [node('handshake', d.title, d.stage, () => FC.open('deals', d.id))], camp = db.get('campaigns', d.campId); if (camp) n.unshift(node('megaphone', camp.name, '', FC.sees('marketing', 'view') ? () => FC.open('campaigns', camp.id) : null)); const q = X.dealQuote(d), j = db.get('projects', d.projId) || (q && db.find('projects', (x) => x.quoteId === q.id)) || (d.stage === 'Won' ? db.find('projects', (x) => x.cusId === c.id && !jobs.has(x.id) && x.value === d.value) : null); if (q) n.push(node('doc', q.no, X.quoteState(q), () => FC.open('quotes', q.id))); if (j) { jobs.add(j.id); n.push(node('tool', j.no, j.status, () => FC.open('projects', j.id))); n.push(...invNodes(invOf((i) => i.projId === j.id))); } chains.push(n); });
    db.where('projects', (j) => j.cusId === c.id && !jobs.has(j.id)).forEach((j) => chains.push([node('tool', `${j.no} ${j.name}`, j.status, () => FC.open('projects', j.id))].concat(invNodes(invOf((i) => i.projId === j.id)))));
    const rest = invOf((i) => !used.has(i.id)); return { chains, rest };
  }
  function linkMap(c, st, api) {
    const { chains, rest } = linksOf(c), show = st.map ? chains : chains.slice(0, 3); if (!chains.length && !rest.length) return h('p', { class: 'mut small gapless' }, 'Nothing yet');
    return h('div', { class: 'sal-map' }, show.map((n) => h('div', { class: 'sal-chain' }, n.map((x, i) => [i ? icon('chev', 'sal-ar') : null, h(x.run ? 'button' : 'span', { type: x.run ? 'button' : null, class: 'sal-node', onclick: x.run || null }, icon(x.ic), h('span', { raw: x.text }), x.state ? h('em', { class: ui.toneOf(x.state) === 'idle' ? '' : ui.toneOf(x.state) }, x.state) : null)]))),
      rest.length ? h('div', { class: 'sal-chain' }, h('button', { type: 'button', class: 'sal-node', disabled: !seeOwed(c), onclick: () => showTab(st, api, 'money') }, icon('receipt'), h('span', { raw: T('{n} other invoices', { n: rest.length }) }), seeOwed(c) ? h('em', { raw: rm0(sum(rest, X.invTotal)) }) : null)) : null,
      chains.length > show.length ? h('div', {}, ui.linkBtn(T('Show all {n}', { n: chains.length }), () => { st.map = true; api.paint(); })) : null);
  }

  const hello = (c) => { const co = db.settings().company || {}, v = { who: c.contact || c.name, me: me().short || me().name, co: co.short || co.name }; FC.docs.message({ title: 'Message', to: toOf(c), lang: c.lang, subject: co.short || co.name, texts: { en: fill('Hi {who}, this is {me} from {co}. ', v), ms: fill('Salam sejahtera {who}, saya {me} dari {co}. ', v), zh: fill('您好 {who}，我是 {co} 的 {me}。', v) }, onsent: (how, text) => db.add('activities', { dealId: '', cusId: c.id, type: how === 'Email' ? 'email' : 'whatsapp', date: today(), by: me().id, text }) }); };
  function askDetails(c) {                             // the buyer's details MyInvois needs, asked for politely
    const W = { en: { Name: 'Registered name', TIN: 'TIN (tax number)', 'SSM number': 'SSM registration number', Address: 'Registered address', Phone: 'Phone number' }, ms: { Name: 'Nama berdaftar', TIN: 'TIN (nombor cukai)', 'SSM number': 'Nombor pendaftaran SSM', Address: 'Alamat berdaftar', Phone: 'Nombor telefon' }, zh: { Name: '注册名称', TIN: 'TIN（税务号码）', 'SSM number': 'SSM 注册号码', Address: '注册地址', Phone: '电话号码' } };
    const m = missing(c), co = db.settings().company || {}, v = { who: c.contact || c.name, me: me().short || me().name, co: co.short || co.name }, l = (k) => m.map((x, i) => `${i + 1}. ${W[k][x]}`).join('\n');
    FC.docs.message({ title: 'Ask for the e-invoice details', to: toOf(c), lang: c.lang, subject: 'Details for your e-invoice', texts: { en: fill('Hi {who}, this is {me} from {co}. To send you correct e-invoices, we still need:\n\n', v) + l('en') + '\n\nYou can reply here. Thank you.', ms: fill('Salam sejahtera {who}, saya {me} dari {co}. Untuk menghantar e-invois yang betul, kami masih perlukan:\n\n', v) + l('ms') + '\n\nTuan/puan boleh balas di sini. Terima kasih.', zh: fill('您好 {who}，我是 {co} 的 {me}。为了开出正确的电子发票，我们还需要：\n\n', v) + l('zh') + '\n\n直接在这里回复就可以。谢谢。' }, onsent: (how) => { db.add('activities', { dealId: '', cusId: c.id, type: how === 'Email' ? 'email' : 'whatsapp', date: today(), by: me().id, text: `Asked for e-invoice details: ${m.join(', ')}` }); ui.toast('Saved in the notes'); } });
  }

  function openCustomer(id) {
    if (!FC.can('sales', 'view')) { noEntry(); return; } if (!db.get('customers', id)) { gone(); return; }
    const st = { tab: 'all', map: false, all: false, note: '' };
    const statement = (c) => FC.docs.preview('statement', c, { list: db.where('invoices', (i) => i.cusId === c.id && X.balance(i) > 0.005).sort(FC.by((i) => i.due)) });
    ui.panel({ wide: true, keep: () => !!st.note.trim(), class: 'sal-cusp', title: () => (db.get('customers', id) || {}).name || '', sub: () => { const c = db.get('customers', id); return c ? h('p', { raw: [T(KIND[c.type] || c.type), T('with {w}', { w: FC.emp(c.owner) || T('nobody') }), T('{n} days credit', { n: c.terms })].join(' · ') }) : null; },
      body: (api) => {
        const c = db.get('customers', id); if (!c) return ui.empty({ icon: 'building', title: 'This customer was deleted' });
        const money = seeOwed(c), counter = c.type === 'Counter', tabs = [['all', 'Overview'], ['deals', 'Deals and quotations'], money ? ['money', 'Invoices and payments'] : null, counter ? null : ['jobs', 'Jobs'], ['notes', 'Contacts and notes']].filter(Boolean);
        return [h('div', { class: 'ptab', role: 'tablist' }, tabs.map(([k, n]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(st.tab === k), class: st.tab === k ? 'on' : '', onclick: () => showTab(st, api, k) }, n)))].concat(({ all: overview, deals: dealsTab, money: moneyTab, jobs: jobsTab, notes: notesTab })[st.tab](c, st, api));
      },
      foot: (api) => {
        const c = db.get('customers', id); if (!c) return [ui.btn('Close', { onclick: () => api.shut() })]; const money = seeOwed(c), late = money && X.habit(id).open.some((i) => X.daysLate(i) > 0), owes = money && X.credit(id).owed > 0, deal = X.openDeals().filter((d) => d.cusId === id)[0], miss = missing(c), sell = canEdit();
        return [editCus() ? ui.btn('', { icon: 'edit', label: 'Edit', onclick: () => editCustomer(c) }) : null, owes ? ui.btn('Statement', { icon: 'doc', onclick: () => statement(c) }) : null, late && FC.remind && (sell || FC.can('finance', 'edit')) ? ui.btn('Reminder', { icon: 'bell', onclick: () => FC.remind(id) }) : null,
          editCus() && c.type !== 'Counter' ? ui.btn('WhatsApp', { icon: 'whatsapp', kind: 'wa', onclick: (e) => ui.menu(e.currentTarget, [{ head: 'Message ready for' }, deal && sell ? { name: 'Follow-up', sub: deal.title, icon: 'chat', run: () => FC.followUp(deal.id) } : null, miss.length ? { name: 'Ask for e-invoice details', sub: T('{x} missing', { x: miss.map((x) => T(x)).join(', ') }), icon: 'doc', run: () => askDetails(c) } : null, { name: 'Write my own', icon: 'edit', run: () => hello(c) }]) }) : null,
          sell ? ui.btn('New quotation', { icon: 'plus', kind: 'primary', onclick: () => { api.close(); quoteFor(c.id); } }) : ui.btn('Close', { onclick: () => api.shut() })];
      } });
  }
  const showTab = (st, api, k) => { st.tab = k; api.paint(); api.body.scrollTop = 0; const on = api.body.querySelector('.ptab .on'), row = on && on.parentNode; if (row) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2; };      // a phone shows only some tabs at once
  const fact = (label, value, sub, tone) => h('div', { class: tone || '' }, h('small', {}, label), h('b', { class: 'tnum', raw: value }), sub ? h('em', { raw: sub }) : null);
  function overview(c, st, api) {
    const money = seeOwed(c), hb = X.habit(c.id), cr = X.credit(c.id), yr = today().slice(0, 4), deals = X.openDeals().filter((d) => d.cusId === c.id), acts = db.where('activities', (a) => a.cusId === c.id && a.type !== 'note').sort(FC.by((a) => a.date, -1)), miss = missing(c), items = X.bought(c.id), late = sum(hb.open.filter((i) => X.daysLate(i) > 0), X.balance), bill = sum(db.where('invoices', (i) => i.cusId === c.id && i.date >= yr + '-01-01' && !['Draft', 'Cancelled'].includes(i.status)), (i) => X.totals(i).net), jobMoney = seeMargin();
    return [
      h('div', { class: 'sal-facts four' }, money ? fact('Billed this year', rm0(bill)) : null, fact('Open deals', rm0(sum(deals, (d) => d.value)), FC.plural(deals.length, T('deal'), T('deals'))), money ? fact('Owes us', rm0(hb.owed), late ? T('{a} late', { a: rm0(late) }) : hb.owed ? T('not due yet') : '', late ? 'wait' : '') : null, fact('Last contact', acts[0] ? FC.rel(acts[0].date) : '–', acts[0] ? FC.empFirst(acts[0].by) : '')),
      money && hb.stopped ? h('div', { class: 'sal-alert bad' }, icon('warn'), h('b', { raw: T('{n} days unpaid', { n: hb.since }) }), h('span', { raw: T('{k} invoices waiting', { k: hb.open.length }) }), h('b', { class: 'tnum', raw: rm0(hb.owed) })) : money && cr.over ? h('div', { class: 'sal-alert wait' }, icon('lock'), h('b', { class: 'tnum', raw: rm0(cr.over) }), h('span', {}, 'over the credit limit')) : null,
      ...(money ? hb.open.filter((i) => i.dispute) : []).map((i) => h('div', { class: 'sal-alert' }, icon('info'), h('b', { raw: i.no }), h('span', { raw: T('In dispute: {w}', { w: T(i.dispute.why).toLowerCase() }) }), h('b', { class: 'tnum', raw: rm0(X.balance(i)) }), ui.linkBtn('Open', () => openInv(i)))),
      h('div', { class: 'cols sal-two' },
        money ? h('section', { class: 'sect c6' }, h('h4', {}, 'How they pay'), hb.count || hb.open.length ? [h('div', { class: 'rowx', style: { gap: '6px' } }, ui.pill(hb.label, hb.tone), hb.stopped ? null : payChips(hb)), delayBox(hb)] : h('p', { class: 'mut small gapless' }, 'No invoice yet'),
          cr.limit ? h('div', { class: 'sal-limit' }, h('div', { class: 'rowx sb small' }, h('span', { class: 'mut' }, 'Credit limit used'), h('b', { class: 'tnum', raw: `${rm0(cr.owed)} / ${rm0(cr.limit)}` })), ui.bar(cr.used, cr.used > 1 ? 'bad' : cr.used > 0.8 ? 'wait' : 'ok')) : null) : null,
        h('section', { class: 'sect c6' }, h('h4', {}, 'What they buy'), items.length ? h('div', { class: 'ilist' }, items.slice(0, 5).map((x) => { const s = x.last || x.quoted, p = db.get('products', x.pid), off = p && s ? s.price / p.price - 1 : 0; return h('div', { class: 'irow sal-item' }, h('div', {}, h('b', { raw: x.desc }), h('small', { raw: x.n ? x.n === 1 ? T('{q} bought on 1 invoice', { q: FC.num(x.qty) }) : T('{q} bought on {n} invoices', { q: FC.num(x.qty), n: x.n }) : T('quoted only') })), h('span', { class: 'iend' }, h('span', { class: 'tnum', raw: rm(s.price) }), h('small', { raw: `${x.last ? T('last price') : T('last quoted')} ${FC.fShort(s.date)}${Math.abs(off) > 0.005 ? ` (${off < 0 ? '−' : '+'}${FC.pct(Math.abs(off), Math.abs(off) < 0.1 ? 1 : 0)})` : ''}` }))); })) : h('p', { class: 'mut small gapless' }, 'Nothing bought yet'))),
      h('section', { class: 'sect' }, h('h4', {}, 'Everything linked'), linkMap(c, st, api)),
      c.type === 'Counter' ? null : h('section', { class: 'sect' }, h('div', { class: 'rowx sb' }, h('h4', {}, 'For e-invoices'), miss.length ? ui.pill(T('{x} missing', { x: miss.map((x) => T(x)).join(', ') }), 'wait') : ui.pill('Ready', 'ok')), ui.kv([[T('SSM number'), raw(c.reg || '–')], [T('TIN'), raw(c.tin || '–')], c.sst ? [T('SST number'), raw(c.sst)] : null, [T('Address'), raw(c.addr || '–')], [T('Phone'), raw(c.phone || '–')]]), miss.length && editCus() ? h('div', { class: 'rowx' }, ui.btn('Ask the customer', { icon: 'whatsapp', small: true, onclick: () => askDetails(c) }), ui.btn('Fill it in', { icon: 'edit', small: true, onclick: () => editCustomer(c) })) : null)];
  }
  function dealsTab(c) {
    const dl = db.where('deals', (d) => d.cusId === c.id).sort(FC.by((d) => (X.stage(d.stage).limit ? '1' : '0') + d.date, -1)), ql = db.where('quotes', (q) => q.cusId === c.id && q.status !== 'Replaced').sort(FC.by((q) => q.date, -1));
    return [h('section', { class: 'sect' }, h('div', { class: 'rowx sb' }, h('h4', {}, 'Deals'), canEdit() && c.type !== 'Counter' ? ui.btn('New deal', { icon: 'plus', small: true, onclick: () => FC.newDeal({ cusId: c.id }) }) : null), dl.length ? h('div', { class: 'ilist' }, dl.map((d) => h('button', { type: 'button', class: 'irow', onclick: () => FC.open('deals', d.id) }, ui.avatar(d.owner, 'sm'), h('div', {}, h('b', { raw: d.title }), X.stage(d.stage).limit ? ((fw) => (fw && fw.kind !== 'promised' ? whyChips(fw, { short: true }) : nextLine(d)))(X.followWhy(d)) : h('small', { raw: [FC.fShort(d.closed), d.lost ? T(d.lost) : ''].filter(Boolean).join(' · ') })), h('span', { class: 'iend' }, h('span', { class: 'tnum', raw: rm0(d.value) }), h('small', { style: { display: 'block' } }, d.stage))))) : h('p', { class: 'mut small gapless' }, 'No deals yet')),
      h('section', { class: 'sect' }, h('h4', {}, 'Quotations'), ql.length ? h('div', { class: 'ilist' }, ql.map((q) => h('button', { type: 'button', class: 'irow', onclick: () => FC.open('quotes', q.id) }, h('span', { class: 'iic' }, icon('doc')), h('div', {}, h('b', { raw: q.no + (q.rev > 1 ? ` (${T('version {n}', { n: q.rev })})` : '') }), h('small', { raw: `${FC.fDate(q.date)} · ${(db.get('deals', q.dealId) || {}).title || ''}` })), quotePill(q), h('span', { class: 'iend tnum', raw: rm0(X.totals(q).total) })))) : h('p', { class: 'mut small gapless' }, 'No quotations yet'))];
  }
  function moneyTab(c) {
    const l = db.where('invoices', (i) => i.cusId === c.id && i.status !== 'Cancelled').sort(FC.by((i) => i.date, -1)), hb = X.habit(c.id), paidOn = (i) => (X.balance(i) <= 0.005 && (i.paid || []).length ? i.paid[i.paid.length - 1].date : ''), ag = X.aging(l.filter((i) => X.balance(i) > 0.005));
    return [h('div', { class: 'cols sal-two' }, h('section', { class: 'sect c6' }, h('h4', {}, 'How they pay'), h('div', { class: 'rowx', style: { gap: '6px' } }, ui.pill(hb.label, hb.tone), payChips(hb)), delayBox(hb)), h('section', { class: 'sect c6' }, h('h4', {}, T('Owed now: {a}', { a: rm0(hb.owed) })), hb.owed ? FC.chart.parts(ag.map((x, i) => ({ name: x.name, value: x.value, color: ['#9fb4f3', '#f2b96b', '#e08a2c', '#b94d17', '#b42318'][i] }))) : ui.note('ok', 'Nothing is owed.'))),
      ui.table({ id: 'sal-inv-' + c.id, rows: l, pageSize: 12, search: false, onrow: openInv, filters: [{ id: 'open', name: 'Not paid', test: (i) => X.balance(i) > 0.005 }], cols: [{ label: 'Invoice', main: true, get: (i) => i.no, cell: (i) => h('div', {}, h('b', { raw: i.no }), h('small', { raw: i.stage ? `${(db.get('projects', i.projId) || {}).name || ''}, ${T(i.stage).toLowerCase()}` : FC.plural(i.items.length, T('item'), T('items')) })) }, { label: 'Date', meta: true, get: (i) => i.date, cell: (i) => FC.fShort(i.date) }, { label: 'Due', hide: 'm', get: (i) => i.due, cell: (i) => FC.fShort(i.due) }, { label: 'Amount', amount: true, right: true, get: X.invTotal, cell: (i) => rm0(X.invTotal(i)) }, { label: 'Paid', meta: true, get: paidOn, cell: (i) => { const p = paidOn(i), n = p ? diff(i.due, p) : X.daysLate(i); return raw(p ? `${FC.fShort(p)}${n > 0 ? ', ' + T('{n} days late', { n }) : ''}` : n ? T('{n} days late', { n }) : T('not due yet')); } }, { label: 'Status', badge: true, get: X.invState, cell: (i) => (i.dispute && X.balance(i) > 0 ? ui.pill('In dispute', 'bad') : ui.pill(X.invState(i))) }], empty: { icon: 'receipt', title: 'No invoices yet' } })];
  }
  function jobsTab(c) {
    const l = db.where('projects', (j) => j.cusId === c.id).sort(FC.by((j) => j.start, -1)), m = seeMargin();
    return [l.length ? h('div', { class: 'ilist' }, l.map((j) => { const x = X.job(j); return h('button', { type: 'button', class: 'irow', onclick: () => FC.open('projects', j.id) }, h('span', { class: 'iic' }, icon('tool')), h('div', {}, h('b', { raw: j.name }), h('small', { raw: `${j.no} · ${FC.fRange(j.start, j.end)} · ${rm0(j.value)}` }), h('span', { class: 'sal-prog' }, ui.bar(x.done, x.health === 'On track' || x.health === 'Done' ? 'ok' : x.health === 'At risk' ? 'wait' : 'bad'))), h('span', { class: 'iend' }, ui.pill(x.health), m ? h('small', { style: { display: 'block', marginTop: '4px' } }, T('margin {a}, planned {b}', { a: FC.pct(x.now), b: FC.pct(x.planned) })) : null)); })) : ui.empty({ icon: 'tool', title: 'No jobs yet' })];
  }
  function notesTab(c, st, api) {
    const people = [{ name: c.contact, phone: c.phone, email: c.email, main: 1 }].concat(c.people || []).filter((p) => p.name || p.phone), edit = editCus(), l = db.where('activities', (a) => a.cusId === c.id).map((a) => Object.assign(actItem(a), { deal: db.get('deals', a.dealId) })).sort(FC.by((x) => x.at, -1));
    const person = (i) => ui.formPanel({ title: i == null ? 'Add a person' : 'Edit person', one: true, values: i == null ? {} : c.people[i], danger: i == null ? null : { name: 'Remove', run: () => ui.undoable('Removed', () => db.set('customers', c.id, { people: c.people.filter((x, k) => k !== i) })) }, fields: [{ k: 'name', label: 'Name', need: true, auto: true }, { k: 'role', label: 'What they do', ph: 'Accounts, site manager, owner' }, { k: 'phone', label: 'Phone', type: 'tel' }, { k: 'email', label: 'Email', type: 'email' }], onsave: (v) => { const p = (c.people || []).slice(); if (i == null) p.push(v); else p[i] = v; db.set('customers', c.id, { people: p }); db.log('Changed the contacts of {c}', { vars: { c: c.name }, module: 'sales', ref: c.id }); } });
    const box = h('textarea', { rows: 2, placeholder: 'Panel billing goes to head office', 'aria-label': 'Write a note', oninput: (e) => { st.note = e.target.value; } }); box.value = st.note;      // not added yet: another tab, or a change elsewhere, does not wipe it
    return [h('section', { class: 'sect' }, h('div', { class: 'rowx sb' }, h('h4', {}, 'People'), edit ? ui.btn('Add a person', { icon: 'plus', small: true, onclick: () => person() }) : null), people.length ? h('div', { class: 'ilist' }, people.map((p, i) => h('div', { class: 'irow' }, ui.avatar(p.name || '?', 'sm'), h('div', {}, h('b', { raw: p.name || T('No name') }), h('small', { raw: [p.main ? T('Main contact') : p.role, p.phone, p.email].filter(Boolean).join(' · ') })), edit && p.phone ? ui.btn('', { icon: 'whatsapp', small: true, label: 'WhatsApp', onclick: () => hello(Object.assign({}, c, { contact: p.name, phone: p.phone, email: p.email })) }) : null, edit ? ui.btn('', { icon: 'edit', small: true, kind: 'plain', label: 'Edit', onclick: () => (p.main ? editCustomer(c) : person(i - (people[0].main ? 1 : 0))) }) : null))) : h('p', { class: 'mut small gapless' }, 'Nobody yet')),
      c.note ? ui.note('info', h('span', { raw: c.note })) : null,
      h('section', { class: 'sect' }, h('h4', {}, 'Notes and contact'), edit ? h('div', { class: 'sal-addnote' }, box, ui.btn('Add', { small: true, onclick: () => { if (!box.value.trim()) { box.focus(); return; } const text = box.value.trim(); st.note = ''; ui.undoable('Note added', () => { db.add('activities', { dealId: '', cusId: c.id, type: 'note', date: today(), by: me().id, text }); }); } })) : null,
        l.length ? ui.timeline(l.slice(0, st.all ? 200 : 8).map((x) => Object.assign(x, { when: [x.when, x.deal ? x.deal.title : ''].filter(Boolean).join(' · ') }))) : h('p', { class: 'mut small gapless' }, 'Nothing yet'), l.length > 8 && !st.all ? h('div', {}, ui.linkBtn(T('Show all {n}', { n: l.length }), () => { st.all = true; api.paint(); })) : null)];
  }

  /* add or edit. The e-invoice part follows LHDN's buyer fields: name, TIN, registration number, address, phone, SST number if registered */
  const BUYER = { company: ['SSM number', '202401999999', 'Starts with C, then 10 or 11 digits'], person: ['MyKad number', '900101-10-5555', 'Starts with IG, then 9 to 11 digits'], foreign: ['Company number in their country', '', 'Leave empty if they have none: EI00000000020 is used'] };
  function editCustomer(c, preset) {
    if (!editCus()) return; const v = Object.assign({ name: '', buyer: 'company', contact: '', phone: '', email: '', lang: 'en', reg: '', tin: '', sst: '', addr: '', type: 'Project', terms: 30, limit: 20000, owner: me().role === 'sales' ? me().id : (sellers()[0] || me()).id, note: '' }, preset, c), terms = FC.can('sales', 'full') || FC.can('finance', 'edit') || lead(), tip = h('div', { class: 'sal-tip' });
    const look = (x) => { const s = X.sameCustomer(x, c && c.id)[0], tin = String(x.tin || '').replace(/\s|\(sample\)/g, ''), odd = tin && !/^(C|CS|D|E|F|FA|PT|TA|TC|TN|TR|TP|J|LE|IG|EI|OG|SG)\d{8,13}$/i.test(tin); tip.replaceChildren(...[s ? ui.note('wait', h('span', { raw: T('{c} is already on file ({w}), with {p}.', { c: s.c.name, w: s.why, p: FC.empFirst(s.c.owner) || T('nobody') }) }), ui.linkBtn('Open it', () => { p.close(); FC.open('customers', s.c.id); })) : null, odd ? ui.note('wait', 'That does not look like a TIN') : null].filter(Boolean)); };
    const f = ui.form([{ k: 'name', label: 'Name', need: true, auto: !c, span: true, ph: 'As registered: Kota Pelita Sdn Bhd' }, { k: 'contact', label: 'Contact person', ph: 'Ms Farah' }, { k: 'phone', label: 'Phone', type: 'tel' }, { k: 'email', label: 'Email', type: 'email' }, { k: 'lang', label: 'Write to them in', type: 'select', options: [{ id: 'en', name: 'English' }, { id: 'ms', name: 'Bahasa Malaysia' }, { id: 'zh', name: '中文' }] },
      { type: 'head', label: 'For e-invoices', hint: 'Needed for a sale above RM 10,000' }, { k: 'buyer', label: 'They are', type: 'chips', options: [{ id: 'company', name: 'A Malaysian company' }, { id: 'person', name: 'A person' }, { id: 'foreign', name: 'A foreign company' }], onchange: (x, api) => { ['reg', 'tin'].forEach((k) => api.redraw(k)); } }, { k: 'reg', type: 'custom', draw: (x, set) => h('div', { class: 'ff' }, h('label', { for: 'salReg' }, BUYER[x.buyer][0]), h('input', { id: 'salReg', type: 'text', value: x.reg || '', placeholder: BUYER[x.buyer][1], oninput: (e) => set(e.target.value) })) }, { k: 'tin', type: 'custom', draw: (x, set) => h('div', { class: 'ff' }, h('label', { for: 'salTin' }, 'TIN'), h('input', { id: 'salTin', type: 'text', value: x.tin || '', oninput: (e) => set(e.target.value.toUpperCase()) }), h('small', { class: 'hint' }, BUYER[x.buyer][2])) }, { k: 'sst', label: 'SST number', hint: 'Only if they are registered for SST' }, { k: 'addr', label: 'Address', type: 'area', rows: 2 },
      { type: 'head', label: 'How we work with them' }, { k: 'type', label: 'Type', type: 'select', options: ['Project', 'Service contract', 'Dealer'] }, { k: 'owner', label: 'Salesperson', type: 'select', options: sellers().concat(c && !sellers().some((e) => e.id === c.owner) && db.get('employees', c.owner) ? [db.get('employees', c.owner)] : []).map((e) => ({ id: e.id, name: e.name, raw: 1 })) }, terms ? { k: 'terms', label: 'Pays within (days)', type: 'number', min: 0, max: 180 } : null, terms ? { k: 'limit', label: 'Credit limit', type: 'money', min: 0 } : null, FC.can('finance', 'edit') ? { k: 'acc', label: 'Account code', hint: 'As in your accounting software' } : null, { k: 'note', label: 'Note', type: 'area', rows: 2 }].filter(Boolean), v, { onchange: look });
    const p = ui.panel({ title: c ? 'Edit customer' : 'New customer', live: false, hold: true, class: 'sal-edit', body: () => [tip, f.el], foot: (api) => [ui.btn('Cancel', { onclick: () => api.close() }), ui.btn(c ? 'Save' : 'Add customer', { kind: 'primary', onclick: () => {
      if (!f.check()) { api.body.scrollTop = 0; return; } const x = Object.assign({}, f.values), twin = X.sameCustomer(x, c && c.id)[0]; delete x.id; x.name = x.name.trim(); x.terms = +x.terms || 0; x.limit = +x.limit || 0; if (x.buyer === 'foreign') { x.tin = x.tin || 'EI00000000020'; x.reg = x.reg || 'NA'; }
      const save = () => { let r; ui.undoable(c ? 'Saved' : T('Added {c}', { c: x.name }), () => { if (c) { r = db.set('customers', c.id, x); db.log('Changed customer {c}', { vars: { c: x.name }, module: 'sales', ref: c.id }); } else { r = db.add('customers', Object.assign({ date: today() }, x)); db.log('Added customer {c}', { vars: { c: x.name }, module: 'sales', ref: r.id }); } }); api.close(); if (!c) FC.open('customers', r.id); };
      if (twin && !c) ui.confirm('Add it anyway?', { text: T('{c} is already on file ({w})', { c: twin.c.name, w: twin.why }), ok: 'Add anyway', no: 'Go back' }).then((ok) => ok && save()); else save();
    } })] });
    look(v);
  }
  FC.newCustomer = (preset) => editCustomer(null, preset);

  /* ---------- hand over: somebody leaves, the customers stay ---------- */
  // written in the name of whoever sends it: the new person, or the manager who introduces them
  const INTRO = {
    self: { en: 'Hi {who}, this is {to} from {co}. {from} is leaving us{on}, and I will look after you from now on.', ms: 'Salam sejahtera {who}, saya {to} dari {co}. {from} akan meninggalkan syarikat kami{on}, dan mulai sekarang saya yang akan membantu tuan/puan.', zh: '您好 {who}，我是 {co} 的 {to}。{from} {on}离开公司，从现在起由我为您服务。' },
    boss: { en: 'Hi {who}, this is {me} from {co}. {from} is leaving us{on}. From now on {to} will look after you{tel}.', ms: 'Salam sejahtera {who}, saya {me} dari {co}. {from} akan meninggalkan syarikat kami{on}. Mulai sekarang {to} yang akan membantu tuan/puan{tel}.', zh: '您好 {who}，我是 {co} 的 {me}。{from} {on}离开公司，从现在起由 {to} 为您服务{tel}。' },
    end: { en: '\n\nYour prices, terms and open quotations stay the same.{deal} If anything is unclear, just reply here.', ms: '\n\nHarga, terma dan sebut harga yang masih terbuka tidak berubah.{deal} Jika ada pertanyaan, balas sahaja di sini.', zh: '\n\n您的价格、付款期限和未结的报价单都不变。{deal}有任何问题，直接在这里回复。' } };
  function intro(c, fromId, toId, onsent) {
    const a = db.get('employees', fromId) || {}, b = db.get('employees', toId) || {}, co = db.settings().company || {}, d = X.openDeals().find((x) => x.cusId === c.id), from = a.short || a.name || '', to = b.short || b.name || '', kind = toId === me().id ? 'self' : 'boss';
    const v = (l) => ({ who: c.contact || c.name, me: me().short || me().name, to: kind === 'boss' ? b.name : to, from, co: co.short || co.name, tel: b.phone ? { en: `, at ${b.phone}`, ms: ` (${b.phone})`, zh: `，电话 ${b.phone}` }[l] : '', on: a.lastDay ? (l === 'zh' ? `将于${dIn(l, a.lastDay)}` : (l === 'ms' ? ' pada ' : ' on ') + dIn(l, a.lastDay)) : l === 'zh' ? '即将' : '', deal: d ? { en: ` ${to} already has everything about "${d.title}".`, ms: ` ${to} sudah menerima semua maklumat tentang "${d.title}".`, zh: `“${d.title}”的资料 ${to} 已经全部接手。` }[l] : '' });
    const texts = {}; ['en', 'ms', 'zh'].forEach((l) => { const x = v(l); if (kind === 'self' && d) x.deal = { en: ` I already have everything about "${d.title}".`, ms: ` Saya sudah menerima semua maklumat tentang "${d.title}".`, zh: `“${d.title}”的资料我已经全部接手。` }[l]; texts[l] = fill(INTRO[kind][l] + INTRO.end[l], x); });
    FC.docs.message({ title: 'Introduce the new person', to: toOf(c), lang: c.lang, subject: T('Your new contact at {c}', { c: co.short || co.name }), texts, onsent: (how) => { db.add('activities', { dealId: d ? d.id : '', cusId: c.id, type: how === 'Email' ? 'email' : 'whatsapp', date: today(), by: me().id, text: `Introduced ${b.name} as the new contact` }); if (onsent) onsent(); } });
  }
  function handOver(fromId) {
    const first = fromId || (leavers()[0] || {}).id || '', st = { from: first, how: 'spread', to: '', who: null, pick: {}, done: null, sent: new Set() };
    const others = () => sellers().filter((e) => e.id !== st.from && !e.lastDay), take = () => (st.who || others().filter((e) => e.target).concat(others()).filter((e, i, l) => l.indexOf(e) === i && (e.target || !others().some((x) => x.target))).map((e) => e.id)).filter((id) => others().some((e) => e.id === id));
    const things = () => ({ cus: db.where('customers', (c) => c.owner === st.from), deals: X.openDeals().filter((d) => d.owner === st.from), leads: db.where('leads', (l) => l.owner === st.from && !['Converted', 'Lost'].includes(l.status)), tasks: db.where('tasks', (t) => t.who === st.from && t.status !== 'Done') });
    const plan = () => {                               // { map: record or customer -> person }
      const t = things(), map = {}, ppl = take(), one = st.to || (others()[0] || {}).id;
      if (st.how === 'one') return { map, to: one }; if (!ppl.length) return { map, to: one };
      Object.assign(map, X.spread(st.from, ppl)); if (st.how === 'pick') t.cus.forEach((c) => { if (st.pick[c.id]) map[c.id] = st.pick[c.id]; });
      let k = 0; t.deals.forEach((d) => { if (!map[d.cusId]) map[d.id] = ppl[k++ % ppl.length]; }); t.leads.concat(t.tasks).forEach((x) => { map[x.id] = ppl[k++ % ppl.length]; }); return { map, to: ppl[0] };
    };
    const p = ui.panel({ wide: true, live: false, keep: () => !st.done && Object.keys(st.pick || {}).length > 0, class: 'sal-hand', title: () => (st.done ? 'Handed over' : 'Hand over'), sub: () => { const e = db.get('employees', st.from); return st.done ? T('{n} records moved', { n: st.done.n }) : e ? h('p', { raw: e.name + (e.lastDay ? ', ' + T('last day {d}', { d: FC.fDay(e.lastDay) }) : '') }) : ''; },
      body: () => {
        if (st.done) return [h('div', { class: 'ilist' }, st.done.list.map((x) => { const c = db.get('customers', x.cusId); return h('div', { class: 'irow' }, ui.avatar(x.to, 'sm'), h('div', {}, h('b', { raw: c.name }), h('small', { raw: T('now with {w}', { w: FC.emp(x.to) }) })), st.sent.has(c.id) ? ui.pill('Sent', 'ok') : ui.btn('Introduce', { icon: 'whatsapp', small: true, kind: 'tint', onclick: () => intro(c, st.from, x.to, () => { st.sent.add(c.id); p.paint(); }) })); }))];
        const t = things(), pl = plan(), to = (id, cusId) => pl.map[id] || pl.map[cusId] || pl.to, total = t.cus.length + t.deals.length + t.leads.length + t.tasks.length;
        const out = [h('div', { class: 'ff' }, h('label', { for: 'salFrom' }, 'Who is leaving or changing role?'), h('select', { id: 'salFrom', onchange: (e) => { st.from = e.target.value; st.who = null; st.pick = {}; p.paint(); } }, h('option', { value: '' }, 'Choose…'), sellers().map((e) => h('option', { value: e.id, selected: e.id === st.from, raw: e.name }))))];
        if (!st.from) return out; if (!total) return out.concat(ui.empty({ icon: 'check', title: 'Nothing to hand over' })); if (!others().length) return out.concat(ui.note('wait', 'Add a salesperson in HR first'));
        out.push(h('div', { class: 'sal-facts four' }, fact('Customers', String(t.cus.length)), fact('Open deals', String(t.deals.length), rm0(sum(t.deals, (d) => d.value))), fact('Leads', String(t.leads.length)), fact('Tasks', String(t.tasks.length))));
        out.push(h('div', { class: 'sect' }, h('h4', {}, 'Who takes over?'), ui.segments([{ id: 'spread', name: 'Share evenly' }, { id: 'one', name: 'All to one person' }, { id: 'pick', name: 'Choose for each customer' }], st.how, (v) => { st.how = v; p.paint(); }, 'How to share'),
          h('div', { class: 'fpick' }, others().map((e) => { const on = st.how === 'one' ? (st.to || others()[0].id) === e.id : take().includes(e.id); return h('button', { type: 'button', class: on ? 'on' : '', 'aria-pressed': String(on), onclick: () => { if (st.how === 'one') st.to = e.id; else { const l = take(); st.who = on ? l.filter((x) => x !== e.id) : l.concat(e.id); if (!st.who.length) st.who = [e.id]; } p.paint(); } }, ui.avatar(e.id, 'xs'), raw(e.short)); }))));
        const ppl = FC.uniq(t.cus.map((c) => to(c.id)).concat(t.deals.map((d) => to(d.id, d.cusId)), t.leads.map((l) => to(l.id)), t.tasks.map((x) => to(x.id))));
        out.push(h('div', { class: 'sal-after' }, ppl.map((id) => { const had = db.where('customers', (c) => c.owner === id).length, n = t.cus.filter((c) => to(c.id) === id).length, dl = t.deals.filter((d) => to(d.id, d.cusId) === id), other = t.leads.filter((l) => to(l.id) === id).length + t.tasks.filter((x) => to(x.id) === id).length; return h('div', {}, ui.person(id, T('{a} → {b} customers', { a: had, b: had + n })), h('small', { raw: [dl.length ? `+${FC.plural(dl.length, T('deal'), T('deals'))}, ${rm0(sum(dl, (d) => d.value))}` : '', other ? T('+{n} leads and tasks', { n: other }) : ''].filter(Boolean).join(' · ') })); })));
        out.push(h('div', { class: 'sect' }, h('h4', {}, 'What moves'), h('div', { class: 'ilist' }, t.cus.map((c) => { const dl = t.deals.filter((d) => d.cusId === c.id), ow = X.credit(c.id).owed; return h('div', { class: 'irow' }, h('div', {}, h('b', { raw: c.name }), h('small', { raw: [dl.length ? T('{a} in open deals', { a: rm0(sum(dl, (d) => d.value)) }) : T('no open deal'), ow ? T('owes {a}', { a: rm0(ow) }) : ''].filter(Boolean).join(' · ') })), icon('arrow', 'sal-ar'), st.how === 'pick' ? h('select', { class: 'sal-sel', 'aria-label': T('New person for {c}', { c: c.name }), onchange: (e) => { st.pick[c.id] = e.target.value; p.paint(); } }, others().map((e) => h('option', { value: e.id, selected: e.id === to(c.id), raw: e.short }))) : ui.person(to(c.id))); }))));
        return out;
      },
      foot: (api) => { if (st.done) return [ui.btn('Done', { kind: 'primary', onclick: () => api.close() })]; const t = st.from ? things() : null, n = t ? t.cus.length + t.deals.length + t.leads.length + t.tasks.length : 0; return [ui.btn('Cancel', { onclick: () => api.close() }), ui.btn(n ? T('Hand over {n} records', { n }) : 'Hand over', { icon: 'swap', kind: 'primary', disabled: !n || !others().length, onclick: () => { const pl = plan(), list = t.cus.map((c) => ({ cusId: c.id, to: pl.map[c.id] || pl.to })), e = db.get('employees', st.from), job = db.find('tasks', (x) => x.status !== 'Done' && /hand ?over/i.test(x.title) && FC.norm(x.title).includes(FC.norm(e.short))); const k = ui.undoable(T('{n} records handed over', { n }), () => { const r = F.handOver(st.from, pl.to, pl.map); if (job) F.taskDone(job.id); return r; }); st.done = { n: k, list }; p.paint(); p.body.scrollTop = 0; } })]; } });
  }

  /* ---------- targets ---------- */
  // the open deals that should close this month. Won deals are left out: they are already in "Sold this month" once they are invoiced
  const likelySub = (l) => `${FC.plural(l.openN, T('deal'), T('deals'))}, ${T('by {d}', { d: FC.fShort(FC.monthEnd(today())) })}`;
  function likelyList(who) {
    const end = FC.monthEnd(today()), l = X.openDeals().filter((d) => (!who || d.owner === who) && !(d.close > end)).sort(FC.by((d) => d.close || '')), c = (d) => X.stage(d.stage).chance;
    ui.panel({ title: 'Likely to come in', sub: `${T('by {d}', { d: FC.fShort(end) }).replace(/^\p{Ll}/u, (c) => c.toUpperCase())}: ${rm0(X.likely(ms0(), end, who).likely)}`, body: () => h('div', { class: 'ilist' }, l.map((d) => h('button', { type: 'button', class: 'irow', onclick: () => FC.open('deals', d.id) }, ui.avatar(d.owner, 'sm'), h('div', {}, h('b', { raw: d.title }), h('small', { raw: [cusOf(d).name, T(d.stage), d.close ? T('expected {d}', { d: FC.fShort(d.close) }) : ''].filter(Boolean).join(' · ') })), h('span', { class: 'iend' }, h('span', { class: 'tnum', raw: rm0(d.value * c(d)) }), h('small', { style: { display: 'block' }, raw: T('{p} of {a}', { p: FC.pct(c(d)), a: rm0(d.value) }) }))))) });
  }
  const soldBy = (id, a, b) => X.billed(a, b, (i) => i.by === id);
  function targets() {
    const t = today(), ms = ms0(), me1 = justMe(), team = sellers().filter((e) => e.target || soldBy(e.id, FC.addMonths(ms, -2), t) > 0).filter((e) => !me1 || e.id === me().id), st = ui.state('sal-tgt:' + me().id, { who: me1 ? me().id : 'all', m: 0 }), who = st.who === 'all' ? '' : st.who, body = h('div', { class: 'stackv' });
    const target = (id) => (id ? (db.get('employees', id) || {}).target || 0 : db.settings().target || 0), sold = (id, a, b) => (id ? soldBy(id, a, b) : X.billed(a, b)), pc = X.pace(target(who), sold(who, ms, t)), likely = X.likely(ms, FC.monthEnd(t), who), full = FC.can('sales', 'full');
    const dl = db.where('deals', (d) => ['Won', 'Lost'].includes(d.stage) && (!who || d.owner === who) && (d.closed || d.date) >= addDays(t, -180)), wonN = dl.filter((d) => d.stage === 'Won').length;
    const months = Array.from({ length: 6 }, (_, i) => FC.addMonths(ms, i - 5)), v = months.map((m) => sold(who, m, FC.monthEnd(m))), short = who ? FC.empFirst(who) : '';
    const bar = (e) => { const x = X.pace(e.target || 0, soldBy(e.id, ms, t)); return h('button', { type: 'button', class: 'sal-tp', onclick: () => personPanel(e) }, ui.avatar(e.id, 'sm'), h('div', { class: 'sal-tn' }, h('b', { raw: e.name }), h('small', { raw: e.target ? (x.left ? T('{a} a day still needed', { a: rm0(x.perDay) }) : T('target reached')) : T('no target set') })), h('div', { class: 'sal-tb' }, h('span', { class: 'sal-track' + (e.target ? '' : ' none') }, e.target ? h('i', { class: x.done >= x.time ? 'ok' : x.done >= x.time * 0.6 ? 'wait' : 'bad', style: { width: FC.clamp(x.done, 0.01, 1) * 100 + '%' } }) : null, e.target ? h('u', { style: { left: x.time * 100 + '%' }, title: 'Where today should be' }) : null)), h('div', { class: 'sal-amt' }, h('b', { class: 'tnum', raw: rm0(x.sold) }), h('small', { raw: e.target ? T('{p} of {a}', { p: FC.pct(x.done), a: FC.rmk(e.target) }) : '' }))); };
    const ahead = [0, 1, 2].map((i) => { const m = FC.addMonths(ms, i); return { m, x: X.likely(m, FC.monthEnd(m), who) }; }), why = X.whyLost(180, who), cm = FC.addMonths(ms, st.m), cEnd = FC.monthEnd(cm) > t ? t : FC.monthEnd(cm), seeComm = FC.can('finance', 'view') || lead() || me1, comm = seeComm ? team.map((e) => ({ e, c: X.commission(e.id, cm, cEnd) })).filter((x) => x.c.rows.length || x.e.target) : [];
    const repaint = () => FC.refresh();
    if (!db.settings().target && !db.all('invoices').length) return ui.page({ title: 'Targets' }, ui.card(null, {}, ui.empty({ icon: 'target', title: 'Set a target first', action: full ? ui.btn('Set the targets', { kind: 'primary', onclick: editTargets }) : null })));
    body.append(
      ui.kpis([{ label: who ? T('{w}, this month', { w: short }) : 'Sold this month', icon: 'chart', value: rm0(pc.sold), sub: pc.target ? T('{p} of {a}', { p: FC.pct(pc.done), a: rm0(pc.target) }) : T('no target set'), tone: pc.target && pc.done < pc.time * 0.6 ? 'wait' : '' }, { label: 'Needed a day', icon: 'target', value: pc.left ? rm0(pc.perDay) : T('Reached'), sub: pc.left ? T('{n} working days left', { n: pc.days }) : T('so far {a} a day', { a: FC.rmk(pc.soFar) }) }, { label: 'Likely to come in', icon: 'handshake', value: rm0(likely.likely), sub: likelySub(likely), onclick: likely.openN ? () => likelyList(who) : null }, { label: 'We win', icon: 'check', value: dl.length ? FC.pct(wonN / dl.length) : '–', sub: T('{a} of {b} deals in 6 months', { a: wonN, b: dl.length }) }]),
      ...[me1 ? null : whoTabs(st, team, repaint)].filter(Boolean),
      h('div', { class: 'cols even' },
        ui.card('This month', { class: 'c7', sub: h('span', { class: 'sal-tleg' }, h('i'), T('Where today should be')) }, team.length ? h('div', { class: 'sal-team' }, team.filter((e) => !who || e.id === who).map(bar), who ? stillComing(who) : null) : ui.empty({ icon: 'people', title: 'No salespeople yet', text: 'Add people in HR with the department Sales.' })),
        FC.chart.card({ id: 'sal-6m', class: 'c5', title: who ? T('{w}, last 6 months', { w: short }) : 'Last 6 months', sub: 'Invoiced, before tax', draw: () => FC.chart.bars({ height: 210, label: 'Sales by month', labels: months.map(FC.fMon), long: months.map(FC.fMonth), series: [{ name: 'Sales', values: v }], mark: 5, ref: target(who) ? { value: target(who), name: 'Target' } : null }), head: ['Month', 'Sales', 'Of target'], rows: months.map((m, i) => [FC.fMonth(m), rm0(v[i]), target(who) ? FC.pct(v[i] / target(who)) : '–']) })),
      h('div', { class: 'cols even' },
        FC.chart.card({ id: 'sal-ahead', class: 'c6', title: 'What is likely to come in', sub: 'By closing date', draw: () => FC.chart.bars({ height: 210, stacked: true, label: 'Likely orders', labels: ahead.map((a) => FC.fMon(a.m)), long: ahead.map((a) => FC.fMonth(a.m)), series: [{ name: 'Won', values: ahead.map((a) => a.x.won), color: FC.chart.C.blue }, { name: 'Likely', values: ahead.map((a) => a.x.likely), color: FC.chart.C.soft }] }), head: ['Month', 'Won', 'Likely', 'Open deals'], rows: ahead.map((a) => [FC.fMonth(a.m), rm0(a.x.won), rm0(a.x.likely), `${a.x.openN}, ${rm0(a.x.open)}`]) }),
        ui.card('Why we lost', { class: 'c6', sub: why.length ? T('{n} deals in 6 months, {a}', { n: sum(why, (x) => x.n), a: rm0(sum(why, (x) => x.value)) }) : '' }, why.length ? FC.chart.ranked(why.map((x) => ({ label: x.why, value: x.n, text: FC.plural(x.n, T('deal'), T('deals')), sub: rm0(x.value), color: x.why === 'We replied too late' ? FC.chart.C.amber : FC.chart.C.blue, onclick: () => ui.panel({ title: x.why, sub: `${FC.plural(x.n, T('deal'), T('deals'))}, ${rm0(x.value)}`, body: () => h('div', { class: 'ilist' }, x.list.map((d) => h('button', { type: 'button', class: 'irow', onclick: () => FC.open('deals', d.id) }, h('div', {}, h('b', { raw: d.title }), h('small', { raw: `${cusOf(d).name} · ${FC.fShort(d.closed)}` })), h('span', { class: 'iend tnum', raw: rm0(d.value) })))) }) }))) : ui.empty({ icon: 'flag', title: 'No lost deals' }))),
      ...[seeComm ? ui.card('Commission', { sub: T('{r}% of money received, estimate', { r: X.commissionRate() }), action: h('div', { class: 'cact' }, full ? ui.btn('Change the rate', { small: true, onclick: editRate }) : null) }, h('div', {}, ui.segments([{ id: 0, name: 'This month' }, { id: -1, name: 'Last month' }], st.m, (x) => { st.m = x; repaint(); }, 'Month')), comm.length ? h('div', { class: 'ilist' }, comm.map(({ e, c }) => h('button', { type: 'button', class: 'irow', onclick: () => commPanel(e, cm, cEnd) }, ui.avatar(e.id, 'sm'), h('div', {}, h('b', { raw: e.name }), h('small', { raw: c.rows.length === 1 ? T('{a} arrived in 1 payment', { a: rm0(c.net) }) : c.rows.length ? T('{a} arrived in {n} payments', { a: rm0(c.net), n: c.rows.length }) : T('no payment arrived yet') })), h('span', { class: 'iend tnum', raw: rm(c.total) }), icon('chev')))) : ui.empty({ icon: 'coins', title: 'No payments yet' })) : null].filter(Boolean));
    return ui.page({ title: 'Targets', actions: full ? ui.btn('Change the targets', { icon: 'edit', onclick: editTargets }) : null }, body);
  }
  function stillComing(id) {                           // one person: the open deals that can still fill the gap
    const l = X.openDeals().filter((d) => d.owner === id).sort(FC.by((d) => d.value * X.stage(d.stage).chance, -1)).slice(0, 4);
    return h('div', { class: 'sal-still' }, h('h4', {}, 'What can still come in'), l.length ? h('div', { class: 'ilist' }, l.map((d) => h('button', { type: 'button', class: 'irow', onclick: () => FC.open('deals', d.id) }, h('div', {}, h('b', { raw: d.title }), h('small', { raw: [T(d.stage), d.close ? T('expected {d}', { d: FC.fShort(d.close) }) : ''].filter(Boolean).join(' · ') })), h('span', { class: 'iend tnum', raw: rm0(d.value) })))) : h('p', { class: 'mut small gapless' }, 'No open deals'));
  }
  const whoTabs = (st, team, go) => (team.length > 1 ? ui.segments([{ id: 'all', name: 'Company' }].concat(team.map((e) => ({ id: e.id, name: e.short }))), st.who, (x) => { st.who = x; go(); }, 'Salesperson') : null);
  function personPanel(e) {
    const t = today(), x = X.pace(e.target || 0, soldBy(e.id, ms0(), t)), l = X.likely(ms0(), FC.monthEnd(t), e.id), inv = db.where('invoices', (i) => i.by === e.id && i.date >= ms0() && !['Draft', 'Cancelled'].includes(i.status)).sort(FC.by((i) => X.totals(i).net, -1)), deals = X.openDeals().filter((d) => d.owner === e.id).sort(FC.by((d) => d.value, -1)), seeMoney = FC.can('finance', 'view') || lead() || e.id === me().id;
    ui.panel({ title: e.name, sub: T(e.position), body: () => [h('div', { class: 'sal-facts' }, fact('Sold this month', rm0(x.sold), e.target ? T('{p} of {a}', { p: FC.pct(x.done), a: rm0(e.target) }) : ''), fact('Needed a day', x.left ? rm0(x.perDay) : '–', T('{n} days left', { n: x.days })), fact('Likely to come in', rm0(l.likely), likelySub(l))),
      h('div', { class: 'sect' }, h('h4', {}, 'Invoiced this month'), inv.length ? h('div', { class: 'ilist' }, inv.slice(0, 8).map((i) => h(seeMoney ? 'button' : 'div', { type: seeMoney ? 'button' : null, class: 'irow', onclick: seeMoney ? () => openInv(i) : null }, h('div', {}, h('b', { raw: cusOf(i).name }), h('small', { raw: `${i.no} · ${FC.fShort(i.date)}` })), h('span', { class: 'iend tnum', raw: rm0(X.totals(i).net) })))) : h('p', { class: 'mut small gapless' }, 'Nothing invoiced yet this month')),
      h('div', { class: 'sect' }, h('h4', {}, T('Open deals: {a}', { a: rm0(sum(deals, (d) => d.value)) })), deals.length ? h('div', { class: 'ilist' }, deals.map((d) => h('button', { type: 'button', class: 'irow', onclick: () => FC.open('deals', d.id) }, h('div', {}, h('b', { raw: d.title }), h('small', { raw: cusOf(d).name })), h('span', { class: 'iend' }, h('span', { class: 'tnum', raw: rm0(d.value) }), h('small', { style: { display: 'block' } }, d.stage))))) : h('p', { class: 'mut small gapless' }, 'No open deals'))], foot: (api) => [ui.btn('Close', { onclick: () => api.shut() }), seeMoney ? ui.btn('Commission', { icon: 'coins', kind: 'primary', onclick: () => commPanel(e, ms0(), t) }) : null] });
  }
  function commPanel(e, a, b) {
    const c = X.commission(e.id, a, b), rate = c.rate + '%';
    ui.panel({ title: T('Commission: {w}', { w: e.short }), sub: T('{m}, estimate', { m: FC.fMonth(a) }), live: false, body: () => [h('div', { class: 'sal-sum' }, h('div', {}, h('small', {}, 'Money arrived'), h('b', { class: 'tnum', raw: rm(c.amount) })), h('div', {}, h('small', {}, 'Before tax'), h('b', { class: 'tnum', raw: rm(c.net) })), h('span', { raw: '×' }), h('div', {}, h('small', {}, 'Rate'), h('b', { raw: rate })), h('span', { raw: '=' }), h('div', { class: 'go' }, h('small', {}, 'Commission'), h('b', { class: 'tnum', raw: rm(c.total) }))),
      c.rows.length ? h('div', { class: 'tscroll' }, h('table', { class: 'ftab sal-ct' }, h('thead', {}, h('tr', {}, ['Paid on', 'Customer', 'Before tax', 'Commission'].map((x, i) => h('th', { class: i > 1 ? 'r' : '' }, x)))), h('tbody', {}, c.rows.map((r) => h('tr', {}, h('td', { class: 'nowrap', raw: FC.fShort(r.date) }), h('td', {}, h('b', { raw: cusOf(r.inv).name }), h('small', { raw: r.inv.no })), h('td', { class: 'r', raw: FC.num(r.net, 2) }), h('td', { class: 'r', raw: FC.num(r.comm, 2) })))), h('tfoot', {}, h('tr', {}, h('td', {}, 'Total'), h('td', {}), h('td', { class: 'r', raw: FC.num(c.net, 2) }), h('td', { class: 'r', raw: FC.num(c.total, 2) }))))) : ui.empty({ icon: 'coins', title: 'No payments in this month' }),
      ui.note('info', 'Type it into payroll yourself')],
    foot: (api) => [c.rows.length ? ui.btn('Save for Excel', { icon: 'download', onclick: () => ui.saveCsv(`Commission ${e.short} ${FC.monthOf(a)}`, [['Paid on', 'Customer', 'Invoice', 'Received', 'Before tax', 'Rate %', 'Commission']].concat(c.rows.map((r) => [r.date, cusOf(r.inv).name, r.inv.no, r.amount, r.net, c.rate, r.comm]), [['Total', '', '', c.amount, c.net, '', c.total]])) }) : null, ui.btn('Close', { kind: 'primary', onclick: () => api.close() })] });
  }
  const editRate = () => ui.formPanel({ title: 'Commission rate', one: true, values: { rate: X.commissionRate() }, fields: [{ k: 'rate', label: 'Percent of money collected', type: 'number', step: '0.1', min: 0, max: 50, need: true, auto: true, test: (x) => x >= 0 && x <= 50 }], onsave: (v) => { ui.undoable('Saved', () => { db.setSettings({ commission: +v.rate }); db.log('Changed the commission rate to {r}%', { vars: { r: v.rate }, module: 'sales', kind: 'sensitive' }); }); } });
  function editTargets() {
    const l = sellers(), v = { all: db.settings().target || 0 }; l.forEach((e) => { v[e.id] = e.target || null; });
    const note = h('div', {}), look = (x) => { const s = sum(l, (e) => x[e.id]); note.replaceChildren(s ? ui.note(Math.abs(s - x.all) < 1 ? 'ok' : 'info', h('span', { raw: Math.abs(s - x.all) < 1 ? T('The people add up to the company target.') : T('The people add up to {a}. The company target is {b}.', { a: rm0(s), b: rm0(x.all) }) })) : ''); };
    look(v); ui.formPanel({ title: 'Monthly targets', sub: 'Invoiced sales before tax', one: true, values: v, onchange: look, fields: [{ k: 'all', label: 'Company', type: 'money', step: '1000', min: 0, need: true }].concat(l.map((e) => ({ k: e.id, label: e.name, type: 'money', step: '1000', min: 0 }))), extra: () => note, onsave: (x) => { ui.undoable('Targets saved', () => { db.setSettings({ target: +x.all || 0 }); l.forEach((e) => db.set('employees', e.id, { target: +x[e.id] || 0 })); db.log('Changed the sales targets', { module: 'sales', kind: 'sensitive' }); }); } });
  }

  /* ---------- hand in to the frame ---------- */
  FC.opener('deals', openDeal); FC.opener('customers', openCustomer);
  FC.finder('sales/customers', (w, hit) => (FC.sees('sales', 'view') ? db.where('customers', (c) => hit(`${c.name} ${c.contact || ''} ${c.phone || ''}`)).slice(0, 5).map((c) => ({ name: c.name, sub: [c.contact, T('Customer')].filter(Boolean).join(' · '), icon: 'building', kind: T('Customer'), run: () => FC.open('customers', c.id) })) : []));
  FC.finder('sales/pipeline', (w, hit) => (FC.sees('sales', 'view') ? db.where('deals', (d) => hit(`${d.title} ${cusOf(d).name}`)).sort(FC.by((d) => d.date, -1)).slice(0, 4).map((d) => ({ name: d.title, sub: `${cusOf(d).name} · ${rm0(d.value)} · ${T(d.stage)}`, icon: 'handshake', kind: T('Deal'), run: () => FC.open('deals', d.id) })) : []));
  FC.action({ name: 'New deal', icon: 'handshake', module: 'sales', tab: 'sales/pipeline', need: 'edit', hint: 'Somebody asked for a price', run: () => FC.newDeal() });
  FC.action({ name: 'New customer', icon: 'building', module: 'sales', tab: 'sales/customers', need: 'edit', hint: 'With the e-invoice details', run: () => editCustomer() });
  FC.action({ name: 'Log a call or visit', icon: 'mic', module: 'sales', tab: 'sales/customers', need: 'edit', hint: 'Say it, Flow fills it in', run: tellAnywhere });

  FC.module({ id: 'sales', name: 'Sales', icon: 'handshake', need: 'view', pages: [
    { o: 1, id: 'pipeline', name: 'Pipeline', icon: 'board', render: pipeline, also: 'deals jualan 销售 商机' },
    { o: 2, id: 'follow', name: 'Follow-ups', icon: 'phone', render: follow, badge: () => X.followUps(justMe() ? me().id : '').length, also: 'calls going cold susulan 跟进' },
    { o: 3, id: 'customers', name: 'Customers', icon: 'building', render: customers, also: 'clients pelanggan 客户' },
    { o: 6, id: 'targets', name: 'Targets', icon: 'target', render: targets, also: 'commission forecast win rate sasaran 目标 佣金' },
    { o: 7, id: 'cards', name: 'Name cards', icon: 'card', tool: 'cards', backTo: 'sales/customers', backName: 'Customers', need: 'edit', also: 'scan kad nama 名片' }] });
})(window);
