/* Flow Corporate: small helpers every other file uses (dates, money, drawing elements, icons, events).
   No library. Works in the browser and, for the pure parts, in Node (corp/tests). */
(function (root) {
  'use strict';
  const FC = root.FC = root.FC || {};
  const doc = root.document;

  /* ---------- dates: always 'YYYY-MM-DD' text, local time ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (s) => { const t = String(s); if (t.length > 10 && t.endsWith('Z')) { const z = new Date(t); if (!isNaN(z)) return new Date(z.getFullYear(), z.getMonth(), z.getDate()); } const [y, m, d] = t.slice(0, 10).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };      // a full time stamp is in world time: before 8 in the morning its first ten letters are still yesterday
  FC.whole = (s) => String(s || '').replace(/ /g, '\u00a0').replace(/-/g, '\u2011');      // a phone number that stays on one line
  FC.now = () => new Date();                       // tests replace this
  const today = () => iso(FC.now());
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const addMonths = (s, n) => { const d = parse(s), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return iso(d); };
  const diff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);          // days from a to b
  const monthOf = (s) => String(s).slice(0, 7);
  const monthStart = (s) => monthOf(s) + '-01';
  const monthEnd = (s) => { const d = parse(monthStart(s)); return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };
  const weekStart = (s) => { const d = parse(s), w = (d.getDay() + 6) % 7; return addDays(s, -w); };       // Monday
  const dow = (s) => parse(s).getDay();
  const isWeekend = (s) => dow(s) === 0 || dow(s) === 6;
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const DAY = DAYS.map((d) => d.slice(0, 3));
  const L = () => (FC.lang && FC.lang() !== 'en' && FC.dateWords ? FC.dateWords[FC.lang()] : null);
  const monShort = (i) => (L() ? L().mon[i] : MON[i]);
  const dayShort = (i) => (L() ? L().day[i] : DAY[i]);
  const ZH = () => !!FC.lang && FC.lang() === 'zh', zhDay = (d) => `${d.getMonth() + 1}月${d.getDate()}日`;      // Chinese writes month before day
  const fDate = (s) => { if (!s) return ''; const d = parse(s); if (ZH()) return `${d.getFullYear()}年${zhDay(d)}`; return `${d.getDate()} ${monShort(d.getMonth())} ${d.getFullYear()}`; };
  const fShort = (s) => { if (!s) return ''; const d = parse(s); if (ZH()) return (d.getFullYear() !== FC.now().getFullYear() ? `${d.getFullYear()}年` : '') + zhDay(d); return `${d.getDate()} ${monShort(d.getMonth())}` + (d.getFullYear() !== FC.now().getFullYear() ? ` ${d.getFullYear()}` : ''); };
  const fDay = (s) => { if (!s) return ''; const d = parse(s); if (ZH()) return `${zhDay(d)} ${dayShort(d.getDay())}`; return `${dayShort(d.getDay())} ${d.getDate()} ${monShort(d.getMonth())}`; };
  const fMonth = (s) => { const d = parse(monthStart(s)); if (ZH()) return `${d.getFullYear()}年${d.getMonth() + 1}月`; return `${L() ? L().months[d.getMonth()] : MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
  const fMon = (s) => monShort(parse(monthStart(s)).getMonth());
  const fRange = (a, b) => (a === b || !b ? fShort(a) : monthOf(a) === monthOf(b) && !ZH() ? `${parse(a).getDate()} – ${fShort(b)}` : `${fShort(a)} – ${fShort(b)}`);
  const rel = (s) => {
    const n = diff(today(), s);
    if (n === 0) return T('today'); if (n === 1) return T('tomorrow'); if (n === -1) return T('yesterday');
    return n > 0 ? T('in {n} days', { n }) : T('{n} days ago', { n: -n });
  };
  const ago = (stamp) => {                          // for a full time stamp
    const m = Math.round((FC.now() - new Date(stamp)) / 60000);
    if (m < 1) return T('just now'); if (m < 60) return T('{n} min ago', { n: m });
    if (m < 1440 && iso(new Date(stamp)) === today()) return T('{n} h ago', { n: Math.round(m / 60) });
    return rel(iso(new Date(stamp)));
  };
  const onDay = (stamp) => (String(stamp || '').length > 10 ? iso(new Date(stamp)) : String(stamp || ''));      // the local day of a full time stamp (at 1 am it is already the next day here, not yet in UTC)
  const time = (stamp, l) => { const d = new Date(stamp), hr = d.getHours(), t = `${hr % 12 || 12}:${pad(d.getMinutes())}`, g = l || (FC.lang ? FC.lang() : 'en'); return g === 'zh' ? (hr < 12 ? '上午' : '下午') + t : `${t} ${g === 'ms' ? (hr < 12 ? 'pagi' : hr < 14 ? 'tengah hari' : hr < 19 ? 'petang' : 'malam') : hr < 12 ? 'am' : 'pm'}`; };      // l: for a message in another language than the screen

  /* ---------- numbers ---------- */
  const r2 = (n) => { const a = Math.abs(+n) * 100, v = Math.round(a + a * 1e-12) / 100; return v === 0 ? 0 : n < 0 ? -v : v; };      // to the sen; half a sen goes up (10.075 = 10.08), the same for money in and out
  const num = (n, d = 0) => (+n || 0).toLocaleString('en-MY', { minimumFractionDigits: d, maximumFractionDigits: d });
  const rm = (n, d = 2) => `${n < 0 ? '−' : ''}RM ${num(Math.abs(+n || 0), d)}`;
  const rm0 = (n) => rm(Math.round(+n || 0), 0);
  const rmk = (n) => { const a = Math.abs(+n || 0), s = n < 0 ? '−' : ''; return a >= 1e6 ? `${s}RM ${(a / 1e6).toFixed(a >= 1e7 ? 1 : 2)}m` : a >= 1e4 ? `${s}RM ${(a / 1e3).toFixed(a >= 1e5 ? 0 : 1)}k` : rm0(n); };
  const axis = (n) => { const a = Math.abs(n), s = n < 0 ? '−' : ''; return a >= 1e6 ? `${s}${+(a / 1e6).toFixed(1)}m` : a >= 1e3 ? `${s}${+(a / 1e3).toFixed(1)}k` : s + num(a); };
  const pct = (n, d = 0) => `${(100 * (+n || 0)).toFixed(d)}%`;
  const sum = (list, f) => list.reduce((a, x) => a + (+(f ? f(x) : x) || 0), 0);
  const group = (list, f) => list.reduce((m, x) => { const k = f(x); (m[k] = m[k] || []).push(x); return m; }, {});
  const by = (f, dir = 1) => (a, b) => { const x = f(a), y = f(b); return (x < y ? -1 : x > y ? 1 : 0) * dir; };
  const uniq = (l) => Array.from(new Set(l));
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const plural = (n, one, many) => `${num(n, n % 1 ? 1 : 0)} ${n === 1 ? one : many || one + 's'}`;
  const norm = (s) => String(s == null ? '' : s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

  /* ---------- words: T('Approve') gives the word in the chosen language; T('{n} days', { n: 3 }) fills in ---------- */
  /* English, when the count is 1: 1 day, 1 item differs, 1 person loses. The noun and the verb must stand right behind the count */
  const ONE = { are: 'is', have: 'has', were: 'was', differ: 'differs', look: 'looks', lose: 'loses', wait: 'waits', get: 'gets', report: 'reports', need: 'needs', run: 'runs', fall: 'falls', 'don\'t': 'doesn\'t' };
  const MANY = /\{(\w+)\} ((?:other |new |open |more |sensitive |bank |job |sure )?)(day|hour|week|month|minute|time|unit|item|task|invoice|quotation|receipt|photo|deal|customer|change|job|place|detail|record|bill|claim|line|post|team|lead|sale|stage|supplier|service|draft|step|file|list|thing|payslip|price|order|module|tab|word|account|renewal|announcement|one|people)(s?)\b(?! and [a-z])(?:((?: still| in your team)?) (are|have|were|differ|look|lose|wait|get|report|need(?! a new)|run|fall|don't)\b)?/g;
  const single = (t, v) => t.replace(MANY, (m, k, a, w, s, y, x) => (String(v[k]) !== '1' || !(s || w === 'people') ? m : `{${k}} ${a}${w === 'people' ? 'person' : w}${x ? `${y} ${ONE[x]}` : ''}`));
  function T(s, v) {
    let t = FC.translate ? FC.translate(s) : s;
    if (v && t === s) t = single(t, v).replace(/( was [a-z ]+ and )were\b/g, '$1was');
    if (v) t = ZH() ? fillZh(t, v) : t.replace(/\{(\w+)\}/g, (m, k) => (v[k] == null ? '' : v[k]));
    return t;
  }
  /* Chinese: a space beside a filled-in name or figure (付 RM 20), none beside Chinese words and dates, whatever the word list has */
  const HAN = /[\u3400-\u9fff]/, bareZh = (s) => s.replace(/([\u3400-\u9fff]) (?=\{)/g, '$1').replace(/\} (?=[\u3400-\u9fff])/g, '}');
  const gap = (a, b) => ((HAN.test(a.slice(-1)) && /^[−+A-Za-z\d]/.test(b) && !/^\d+[年月]/.test(b)) || (/[A-Za-z\d%]$/.test(a) && /^[\u3400-\u9fff]/.test(b) && !/^[年月日]/.test(b)) ? ' ' : '');
  const fillZh = (s, v) => bareZh(s).split(/(\{\w+\})/).map((x) => { const k = /^\{(\w+)\}$/.exec(x); return k ? (v[k[1]] == null ? '' : String(v[k[1]])) : x; }).filter(Boolean).reduce((a, x) => a + gap(a, x) + x, '');
  /* pieces that a screen joins with ", " ". " or ": " get Chinese marks when they stand beside Chinese words */
  const marks = (t) => { if (!ZH() || !HAN.test(t)) return t; const M = { ',': '，', '.': '。', ':': '：' }; return t.replace(/([\u3400-\u9fff）”])([,.:]) +(?=\S)|([\w%)])([,.:]) +(?=[\u3400-\u9fff])/g, (m, a, b, c, d) => (a || c) + M[b || d]).replace(/([\d%)])\. +(?=[A-Z])|(%)\. +(?=\d)/g, '$1$2。').replace(/([\u3400-\u9fff]) ?\(([^()]*)\)/g, '$1（$2）').replace(/([\u3400-\u9fff\d%)）])\.$/, '$1。').replace(/([。，：！？]) +/g, '$1').replace(/([\u3400-\u9fff]) (?=[上下]午\d)/g, '$1').replace(/(\d)(?=[年月日])|([年月])(?=\d)/g, '$&\u2060'); };      // the last part: a date is never split over two lines

  /* ---------- events ---------- */
  const subs = {};
  const on = (n, f) => { (subs[n] = subs[n] || []).push(f); return () => { subs[n] = subs[n].filter((x) => x !== f); }; };
  const emit = (n, a) => { (subs[n] || []).slice().forEach((f) => { try { f(a); } catch (e) { console.error(e); } }); };

  /* ---------- drawing ---------- */
  const SVGNS = 'http://www.w3.org/2000/svg';
  const whole = (t) => t.replace(/\bRM (?=[\d−])/g, 'RM\u00a0').replace(/\b\d\d? (?:Jan|Feb|Mar|Mac|Apr|May|Mei|Jun|Jul|Aug|Ogos|Sep|Oct|Okt|Nov|Dec|Dis)\b(?: (?=20\d\d\b))?/g, (m) => m.replace(/ /g, '\u00a0')).replace(/\b(\d\d?) – (?=\d\d?\u00a0[A-Z])/g, '$1\u00a0–\u00a0').replace(/(\S) – (?=[\dA-Z])/g, '$1\u00a0– ').replace(/日 (?=周)/g, '日\u00a0');      // RM and its figure stay on one line, and so does a date
  const add = (el, kid) => {
    if (kid == null || kid === false || kid === true) return;
    if (Array.isArray(kid)) { kid.forEach((k) => add(el, k)); return; }
    el.append(kid.nodeType ? kid : doc.createTextNode(typeof kid === 'string' ? whole(marks(T(kid))) : String(kid)));
  };
  /* an address from typed or imported data can't run code (javascript:) and a picture can't call another website: only known kinds pass, anything else is left out */
  const safeUrl = (v, pic) => { const t = String(v); return /^(blob:|data:image\/(png|jpe?g|webp|gif|svg\+xml)[;,])/i.test(t) || (!pic && /^(https?:\/\/|mailto:|tel:)/i.test(t)) || (!/[:\\]/.test(t) && !/^[\x00-\x20]*\/[\x00-\x20]*\//.test(t)); };
  /* h('div', { class, onclick, ... }, kids). Text is always text (never markup), and passes through the dictionary. raw: true keeps names and typed data as they are */
  function h(tag, props, ...kids) {
    const el = doc.createElement(tag);
    const p = props || {};
    Object.keys(p).forEach((k) => {
      const v = p[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'raw') el.textContent = tag === 'textarea' ? marks(String(v)) : whole(marks(String(v)));      // not in a box to type in: what is copied from there keeps its plain spaces
      else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach((s) => (s.startsWith('--') ? el.style.setProperty(s, v[s]) : (el.style[s] = v[s])));
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') el[k] = v;
      else if (k === 'data') Object.keys(v).forEach((d) => { el.dataset[d] = v[d]; });
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'placeholder' || k === 'title' || k === 'aria-label') el.setAttribute(k, T(String(v)));
      else if (k === 'href' || k === 'src') { if (safeUrl(v, k === 'src')) el.setAttribute(k, v); }
      else el.setAttribute(k, v === true ? '' : v);
    });
    kids.forEach((k) => add(el, k));
    return el;
  }
  function s(tag, props, ...kids) {                  // svg element
    const el = doc.createElementNS(SVGNS, tag);
    Object.keys(props || {}).forEach((k) => { const v = props[k]; if (v == null || v === false) return; if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v); else el.setAttribute(k, v); });
    kids.flat().forEach((k) => { if (k != null && k !== false) el.append(k.nodeType ? k : doc.createTextNode(k)); });
    return el;
  }

  /* ---------- icons: 24 x 24 outlines, drawn for Flow (same stroke as the existing ones) ---------- */
  const I = {
    home: 'M4 11l8-7 8 7M6 9.5V19a1 1 0 0 0 1 1h3v-5.5h4V20h3a1 1 0 0 0 1-1V9.5',
    megaphone: 'M4 10v4a1 1 0 0 0 1 1h3l9 4.5V4.5L8 9H5a1 1 0 0 0-1 1zM8 15l1.3 5h2.4L10.6 16M20 10.2a2.6 2.6 0 0 1 0 3.6',
    handshake: 'M3 8l4-2 5 2 5-2 4 2v7l-3 1.5M3 8v7l2.5 1.2M12 8l-3.5 3.4a1.6 1.6 0 0 0 2.3 2.2L13 11.6l4.6 4.2a1.4 1.4 0 0 1-2 2l-.6-.6a1.4 1.4 0 0 1-2 2l-.8-.8a1.4 1.4 0 0 1-2 1.6l-4.7-3.8',
    box: 'M4 7.8L12 3.5l8 4.3v8.4l-8 4.3-8-4.3zM4 7.8l8 4.4 8-4.4M12 12.2v8.3M8 5.7l8 4.3',
    people: 'M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11zM3.2 19.5c.5-3.4 2.8-5 5.8-5s5.3 1.6 5.8 5M16.5 11a2.6 2.6 0 1 0-1-5M17 14.6c2.2.2 3.6 1.7 4 4',
    wallet: 'M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3M4 7.5V17a2.5 2.5 0 0 0 2.5 2.5H18a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2H4.6M16 13.8h.01',
    building: 'M5 20V5.5A1.5 1.5 0 0 1 6.5 4h7A1.5 1.5 0 0 1 15 5.5V20M15 9.5h2.5A1.5 1.5 0 0 1 19 11v9M3.5 20h17M8.5 8h3M8.5 12h3M8.5 16h3',
    spark: 'M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9zM18.5 16l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z',
    shield: 'M12 3.5l7 2.6v5.4c0 4.4-2.9 7.3-7 9-4.1-1.7-7-4.6-7-9V6.1zM9 12l2.2 2.2L15.2 10',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.2 16.2L20.5 20.5',
    bell: 'M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2H5zM10 21a2 2 0 0 0 4 0',
    plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', check: 'M5 12.5l4.5 4.5L19 7.5', x: 'M6 6l12 12M18 6L6 18',
    chev: 'M9 6l6 6-6 6', down: 'M6 9l6 6 6-6', back: 'M15 6l-6 6 6 6', up: 'M6 15l6-6 6 6',
    arrow: 'M5 12h14M13 6l6 6-6 6', upright: 'M7 17L17 7M9 7h8v8', downright: 'M7 7l10 10M17 9v8H9',
    menu: 'M4 7h16M4 12h16M4 17h16', dots: 'M5.5 12h.01M12 12h.01M18.5 12h.01', grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
    calendar: 'M6 5h12a2.5 2.5 0 0 1 2.5 2.5v10A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5v-10A2.5 2.5 0 0 1 6 5zM3.5 10h17M8 3v4M16 3v4',
    clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2', sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1',
    receipt: 'M6 3.5h12v17l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', camera: 'M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.2-1.8a1.5 1.5 0 0 1 1.2-.7h3a1.5 1.5 0 0 1 1.2.7L15.9 6h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5zM12 15.7a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8z',
    doc: 'M7 3.5h7l4 4v13H7zM14 3.5v4h4M10 12h5M10 16h5', folder: 'M3.5 7A1.5 1.5 0 0 1 5 5.5h4l2 2.5h8A1.5 1.5 0 0 1 20.5 9.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z',
    card: 'M6 5h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM8.5 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5.8 16.3c.8-1.8 4.6-1.8 5.4 0M14 10h4M14 14h4',
    phone: 'M6.5 4h3l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 6.2 2 2 0 0 1 6.5 4z',
    mail: 'M6 5h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM3.5 8l8.5 6 8.5-6', chat: 'M5 5h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 17h-7l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 5zM8 9.5h8M8 12.7h5',
    send: 'M20.5 4L3.5 10.5l7 3 3 7zM10.5 13.5L20.5 4', link: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1',
    download: 'M12 4v11M7.5 11l4.5 4.5L16.5 11M5 20h14', upload: 'M12 16V5M7.5 9.5L12 5l4.5 4.5M5 20h14', print: 'M7 9V4h10v5M7 17H5.5A1.5 1.5 0 0 1 4 15.5v-5A1.5 1.5 0 0 1 5.5 9h13a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5H17M7 14h10v6H7z',
    edit: 'M5 19l.8-3.8L16 5a2 2 0 0 1 3 3L8.8 18.2zM14 7l3 3', trash: 'M5 7h14M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7M10.3 11v5M13.7 11v5', copy: 'M9 9h10v11H9zM15 9V4H5v11h4',
    filter: 'M4 6h16M7 12h10M10 18h4', sort: 'M8 5v14M4.5 8.5L8 5l3.5 3.5M16 19V5M12.5 15.5L16 19l3.5-3.5', eye: 'M3 12s3.3-6 9-6 9 6 9 6-3.3 6-9 6-9-6-9-6zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    flag: 'M6 21V4.5M6 5h11l-2 4 2 4H6', target: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 12h.01', chart: 'M4 4v16h16M8 16v-4M12 16V8M16 16v-6', pulse: 'M3 12h4l2.5-6.5L14 18l2.5-6H21',
    warn: 'M12 4L21 19.5H3zM12 10v4M12 17h.01', info: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 11v5M12 8h.01', star: 'M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7L12 17l-5.1 2.7 1-5.7-4.1-4 5.7-.8z', heart: 'M12 19.5S4 15 4 9.3A4.2 4.2 0 0 1 12 7.5a4.2 4.2 0 0 1 8 1.8c0 5.7-8 10.2-8 10.2z',
    truck: 'M3 6.5h11v10H3zM14 10h4l3 3.2v3.3h-7zM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', cart: 'M3.5 5h2l2.2 10h9.8l2-7.5H6.3M9 19.5h.01M16 19.5h.01', tag: 'M4 4.5h7.5L20 13l-7 7-8.5-8.5zM8 8.5h.01',
    tool: 'M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5L15 12l-3-3z', car: 'M4 16v-3.5l2-5.5h12l2 5.5V16M4 12.5h16M4 16h16v2.5h-2.5V16M6.5 16v2.5H4V16M7.5 14.3h.01M16.5 14.3h.01', laptop: 'M5.5 5h13v10h-13zM3 18.5h18', qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5v2.5M20 14v6h-6v-2',
    bank: 'M4 9.5L12 4l8 5.5zM6 10v7M10 10v7M14 10v7M18 10v7M4 20h16', coins: 'M9 12.5c3 0 5.5-1.3 5.5-3S12 6.5 9 6.5 3.5 7.8 3.5 9.5s2.5 3 5.5 3zM3.5 9.5v5c0 1.7 2.5 3 5.5 3M14.5 9.5v1M15 17.5c3 0 5.5-1.3 5.5-3s-2.5-3-5.5-3-5.5 1.3-5.5 3 2.5 3 5.5 3zM9.5 14.5V18c0 1.7 2.5 3 5.5 3s5.5-1.3 5.5-3v-3.5',
    task: 'M5 4.5h14v15H5zM8.5 12l2.5 2.5 4.5-5', board: 'M4 5h4.5v14H4zM9.8 5h4.4v9H9.8zM15.5 5H20v11h-4.5z', list: 'M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01', gantt: 'M4 5h8M7 10h9M11 15h7M4 20h16', meeting: 'M4 5h16v10H4zM9 20h6M12 15v5', mic: 'M12 14.5a3 3 0 0 0 3-3V7a3 3 0 0 0-6 0v4.5a3 3 0 0 0 3 3zM6 11.5a6 6 0 0 0 12 0M12 17.5V21',
    help: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM9.7 9.5a2.4 2.4 0 1 1 3.3 2.3c-.7.3-1 .8-1 1.5v.4M12 16.5h.01', gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 3.5l1 2.6 2.2.9 2.5-1.2 1.5 1.5-1.2 2.5.9 2.2 2.6 1-2.6 1-.9 2.2 1.2 2.5-1.5 1.5-2.5-1.2-2.2.9-1 2.6-1-2.6-2.2-.9-2.5 1.2-1.5-1.5 1.2-2.5-.9-2.2-2.6-1 2.6-1 .9-2.2-1.2-2.5 1.5-1.5 2.5 1.2 2.2-.9z',
    refresh: 'M4 12a8 8 0 0 1 14-5.3L20 9M20 4.5V9h-4.5M20 12a8 8 0 0 1-14 5.3L4 15M4 19.5V15h4.5', lock: 'M7 10.5h10a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19v-7A1.5 1.5 0 0 1 7 10.5zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5', user: 'M12 11.5a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4zM5 20c.8-3.8 3.6-5.5 7-5.5s6.2 1.7 7 5.5',
    grid: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z', globe: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM3.5 12h17M12 3.5c2.5 2.5 3.5 5.3 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.3-3.5-8.5s1-6 3.5-8.5z', play: 'M8 5.5l10 6.5-10 6.5z', pause: 'M8.5 6v12M15.5 6v12', volume: 'M4 10v4h3.5L12 18V6L7.5 10zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
    plane: 'M3.5 13.5l17-7-4.5 14-3.5-5.5zM12.5 15l8-8.5', cap: 'M3 9l9-4 9 4-9 4zM7 11v4.5c1.5 1.5 8.5 1.5 10 0V11M21 9v5', gift: 'M4 9h16v3.5H4zM5.5 12.5V20h13v-7.5M12 9v11M12 9c-4 0-5-1.5-4.5-3S11 4.5 12 9c1-4.5 4-4.5 4.5-3S16 9 12 9z', out: 'M9 20.5H5.5A1.5 1.5 0 0 1 4 19V5a1.5 1.5 0 0 1 1.5-1.5H9M15.5 16.5L20 12l-4.5-4.5M20 12H9',
    map: 'M12 20.5s6.5-5.7 6.5-10.7a6.5 6.5 0 0 0-13 0c0 5 6.5 10.7 6.5 10.7zM12 12.2a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6z', steps: 'M6 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 8v4a3 3 0 0 0 3 3h3a3 3 0 0 1 3 3h1', split: 'M6 4v6a4 4 0 0 0 4 4h4a4 4 0 0 1 4 4v2M6 14v6', bolt: 'M13 3.5L5.5 13.5H11L10 20.5l8-10.5h-5.5z', pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7.5',
    layers: 'M12 4l8.5 4.5L12 13 3.5 8.5zM4.5 12.5L12 16.5l7.5-4M4.5 16.2L12 20.2l7.5-4', history: 'M4.5 12a7.5 7.5 0 1 0 2.3-5.4L4.5 9M4.5 4.5V9H9M12 8v4.3l2.8 1.7', sign: 'M4 19.5h16M5 14.5c2.5-7 5-10 6-8.5s-3 8-1.5 8.5S13 11 14.5 11s-.5 3 1 3 2-1 3.5-1.5', whatsapp: 'M4 20l1.2-4A8.3 8.3 0 1 1 8.4 19zM9 8.8c-.3 3 2.8 6 5.8 6l1.2-1.8-2-1.2-1 1c-1.2-.5-2-1.4-2.5-2.5l1-1L10.5 7.5z',
    panel: 'M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5zM9 4.5v15', swap: 'M4 8.5h14M14.5 5L18 8.5 14.5 12M20 15.5H6M9.5 12L6 15.5 9.5 19', percent: 'M6 18L18 6M7.5 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM16.5 18a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z', snow: 'M12 3.5v17M4.6 7.8l14.8 8.4M19.4 7.8L4.6 16.2M9.5 5l2.5 2 2.5-2M9.5 19l2.5-2 2.5 2',
  };
  const icon = (name, cls) => {
    const el = s('svg', { viewBox: '0 0 24 24', class: 'ic' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true' });
    el.append(s('path', { d: I[name] || I.dots }));
    return el;
  };

  /* ---------- the device's own storage (a private window may refuse it) ---------- */
  const ls = {
    get(k, d) { try { const v = root.localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { root.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    put(k, text) { try { root.localStorage.setItem(k, text); return true; } catch (e) { return false; } },
    del(k) { try { root.localStorage.removeItem(k); } catch (e) { /* nothing kept */ } },
  };

  Object.assign(FC, { iso, parse, today, addDays, addMonths, diff, monthOf, monthStart, monthEnd, weekStart, dow, isWeekend, MON, MONTHS, DAYS, DAY, dayShort, fDate, fShort, fDay, fMonth, fMon, fRange, rel, ago, time, onDay, pad,
    r2, num, rm, rm0, rmk, axis, pct, sum, group, by, uniq, clamp, plural, norm, T, gap, bareZh, marks, on, emit, h, s, icon, ICONS: I, ls });
  if (typeof module !== 'undefined' && module.exports) module.exports = FC;
})(typeof window !== 'undefined' ? window : globalThis);
