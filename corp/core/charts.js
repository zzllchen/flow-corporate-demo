/* Flow Corporate: charts, drawn as plain SVG / HTML at the width they are given. Rules used throughout: one axis, thin marks, quiet grid,
   text in the text colours (never the series colour), a tooltip on every mark and a table of the same numbers one click away.
   Series colours were checked for colour-blind separation on white: blue, teal, amber, violet, rose; grey means "other".
   Teal is clearly darker than amber, so In and Out differ in a black-and-white print too. soft (months gone by, likely orders) is 3:1 on white. */
(function (root) {
  'use strict';
  const FC = root.FC, { h, s, icon, T } = FC;
  const doc = root.document;
  const C = { blue: '#0b5cbf', teal: '#0f766e', amber: '#d97706', violet: '#8b5cf6', rose: '#be3d6b', grey: '#b4bfd6', good: '#067647', bad: '#b42318', soft: '#6f9fd8' };
  const SERIES = [C.blue, C.teal, C.amber, C.violet, C.rose];

  /* one tooltip for all charts */
  let tip = null;
  function showTip(x, y, lines) {
    if (!tip) tip = h('div', { class: 'ctip', role: 'tooltip' });
    const host = FC.ui.stack.length ? FC.ui.stack[FC.ui.stack.length - 1].el : doc.body; if (tip.parentNode !== host) host.append(tip);
    tip.textContent = '';
    lines.forEach((l, i) => tip.append(h('div', { class: i ? 'cl' : 'ch' }, l.color ? h('i', { style: { background: l.color } }) : null, h('span', {}, l.name || ''), l.value != null ? h('b', {}, l.value) : null)));
    tip.hidden = false;
    const w = tip.offsetWidth, ht = tip.offsetHeight;
    const view = doc.documentElement;                  // without the scroll bar of a PC
    tip.style.left = FC.clamp(x - w / 2, 8, view.clientWidth - w - 8) + 'px';
    tip.style.top = FC.clamp(y - ht - 12 < 8 ? y + 16 : y - ht - 12, 8, Math.max(8, view.clientHeight - ht - 8)) + 'px';      // a phone on its side is short
  }
  const hideTip = () => { if (tip) tip.hidden = true; };
  /* a finger "leaves" the moment it is lifted, so what it asked for stays until the next tap elsewhere or a scroll. A mouse: gone when it moves off */
  function hover(el, show, off) {
    const away = () => { hideTip(); if (off) off(); doc.removeEventListener('pointerdown', other, true); doc.removeEventListener('scroll', away, true); root.removeEventListener('hashchange', away); };
    const other = (e) => { if (!el.contains(e.target)) away(); };
    el.addEventListener('pointermove', show);
    el.addEventListener('pointerdown', (e) => { show(e); if (e.pointerType === 'mouse') return; doc.addEventListener('pointerdown', other, true); doc.addEventListener('scroll', away, true); root.addEventListener('hashchange', away); });
    el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') away(); });
    el.addEventListener('pointercancel', away);                  // the finger turned out to be scrolling
  }

  /* draws again when the space changes */
  function fit(draw, height) {
    const el = h('div', { class: 'chart', style: { height: height + 'px' } });
    let w = 0;
    /* max-width: a drawing made for a wide screen must not hold its card open after the phone or window is turned, or the card never gets narrower and nothing is drawn again */
    const go = () => { const n = Math.round(el.clientWidth); if (!n || n === w) return; w = n; el.textContent = ''; const g = draw(w, height); g.style.maxWidth = '100%'; el.append(g); };
    if (root.ResizeObserver) new ResizeObserver(go).observe(el); else setTimeout(go, 0);
    return el;
  }
  function nice(max) { if (max <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(max))); const n = max / p; return (n <= 1 ? 1 : n <= 1.2 ? 1.2 : n <= 1.5 ? 1.5 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 3 ? 3 : n <= 4 ? 4 : n <= 5 ? 5 : n <= 6 ? 6 : n <= 8 ? 8 : 10) * p; }
  function scale(values, steps) {
    const hi = Math.max(0, ...values), lo = Math.min(0, ...values), top = nice(hi || (lo ? 0 : 1)), m = Math.round((10 * top) / Math.pow(10, Math.floor(Math.log10(top) + 1e-9))), n = steps || ({ 15: 3, 30: 3, 60: 3, 25: 5, 50: 5 }[m] || 4);      // round steps, so a label never says 1.1m for 1,125,000
    let step = top / n; const bottom = lo < 0 ? -Math.ceil(-lo / step) * step : 0;
    const ticks = []; for (let t = bottom; t <= top + step / 1e6; t += step) ticks.push(FC.r2(t));
    return { lo: bottom, hi: top, ticks };
  }
  /* how wide words are, near enough to keep them off each other: a Chinese character is as wide as it is high, a letter or a figure a little over half */
  const wordsW = (t, px) => Array.from(String(t)).reduce((n, c) => n + (c > '\u2e7f' ? 1 : 0.58) * px, 0);
  const legend = (series) => (series.length > 1 ? h('div', { class: 'clegend' }, series.map((x) => h('span', {}, h('i', { class: x.dash ? 'ln' : '', style: { background: x.color } }), x.name))) : null);

  /* columns. { labels, series: [{ name, values, color }], stacked, format, height, mark: index shown in full colour, ref: { value, name } } */
  function bars(o) {
    const series = o.series.map((x, i) => Object.assign({ color: SERIES[i] }, x)), fmt = o.format || FC.rm0, H = o.height || 210;
    const plot = fit((W, ht) => {
      const L = 46, R = 8, B = 24, top = o.ref ? 18 : 10, pw = W - L - R, ph = ht - top - B;
      const totals = o.labels.map((_, i) => (o.stacked ? FC.sum(series, (x) => Math.max(0, x.values[i])) : Math.max(...series.map((x) => x.values[i]))));
      const lows = o.labels.map((_, i) => Math.min(0, ...series.map((x) => x.values[i])));
      const sc = scale(totals.concat(lows, o.ref ? [o.ref.value * 1.05] : []));
      const y = (v) => top + ph - ((v - sc.lo) / (sc.hi - sc.lo)) * ph, band = pw / o.labels.length;
      const n = o.stacked ? 1 : series.length, bw = Math.min(24, Math.max(3, (band * 0.62 - 2 * (n - 1)) / n)), gw = bw * n + 2 * (n - 1);
      const g = s('svg', { width: W, height: ht, role: 'img', 'aria-label': T(o.label || 'Chart') });
      sc.ticks.forEach((t) => g.append(s('line', { x1: L, x2: W - R, y1: y(t), y2: y(t), class: t === 0 ? 'base' : 'grid' }), s('text', { x: L - 8, y: y(t) + 4, class: 'tick', 'text-anchor': 'end' }, FC.axis(t))));
      const every = Math.min(Math.ceil(o.labels.length / Math.max(2, Math.floor(pw / 44))), Math.max(1, Math.ceil((Math.max(0, ...o.labels.map((l) => wordsW(l, 11.5))) + 8) / band)));
      o.labels.forEach((lab, i) => {
        const cx = L + band * i + band / 2;
        if ((o.mark != null ? o.mark - i : i) % every === 0) g.append(s('text', { x: cx, y: ht - 6, class: 'tick' + (o.mark === i ? ' now' : ''), 'text-anchor': 'middle' }, lab));
        let up = 0;
        series.forEach((x, k) => {
          const v = x.values[i]; if (!v) return;
          const x0 = o.stacked ? cx - bw / 2 : cx - gw / 2 + k * (bw + 2);
          const a = o.stacked ? up : 0, y1 = y(a + v), y0 = y(a), hgt = Math.max(1, Math.abs(y0 - y1) - (o.stacked && a ? 2 : 0)), r = Math.min(4, hgt / 2, bw / 2), last = !o.stacked || series.slice(k + 1).every((z) => !z.values[i]);
          if (o.stacked) up += v;
          const t = v >= 0 ? y1 : y0, d = last && v >= 0 ? `M${x0} ${t + hgt}V${t + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${t + hgt}z` : v < 0 ? `M${x0} ${t}v${hgt - r}q0 ${r} ${r} ${r}h${bw - 2 * r}q${r} 0 ${r} ${-r}v${-(hgt - r)}z` : `M${x0} ${t}h${bw}v${hgt}h${-bw}z`;
          g.append(s('path', { d, fill: o.colorOf ? o.colorOf(v, i) : o.mark != null && o.mark !== i && series.length === 1 ? C.soft : x.color }));
        });
        const hit = s('rect', { x: L + band * i, y: top, width: band, height: ph, class: 'hit', tabindex: o.onpick ? '0' : null, role: o.onpick ? 'button' : null, 'aria-label': o.onpick ? `${(o.long || o.labels)[i]}: ${series.map((x) => fmt(x.values[i])).join(', ')}` : null });
        const show = (e) => { const b = hit.getBoundingClientRect(); showTip(b.left + b.width / 2, e && e.clientY ? Math.min(e.clientY, b.bottom) : b.top + 20, [{ name: (o.long || o.labels)[i] }].concat(series.map((x) => ({ color: x.color, name: T(x.name), value: fmt(x.values[i]) })), o.ref ? [{ name: T(o.ref.name), value: fmt(o.ref.value) }] : [])); };
        hover(hit, show); hit.addEventListener('focus', show); hit.addEventListener('blur', hideTip);
        if (o.onpick) { hit.classList.add('tap'); hit.addEventListener('click', () => { hideTip(); o.onpick(i); }); hit.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hideTip(); o.onpick(i); } }); }
        g.append(hit);
      });
      if (o.ref) { const ry = y(o.ref.value); g.append(s('line', { x1: L, x2: W - R, y1: ry, y2: ry, class: 'ref' }), s('text', { x: W - R, y: ry - 6, class: 'reft', 'text-anchor': 'end' }, `${T(o.ref.name)} ${FC.axis(o.ref.value)}`)); }
      return g;
    }, H);
    return h('div', { class: 'cwrap' }, legend(series), plot);
  }

  /* lines / areas. { labels, series: [{ name, values, color, area, dash }], format, height, ref, zero, now: index after which it is a forecast, point: { s: series, i, text } one value pointed out, onpick(i) } */
  function line(o) {
    const series = o.series.map((x, i) => Object.assign({ color: SERIES[i] }, x)), fmt = o.format || FC.rm0, H = o.height || 220;
    const plot = fit((W, ht) => {
      const L = 50, R = 14, B = 24, top = 16, pw = W - L - R, ph = ht - top - B, n = o.labels.length;
      const sc = scale(series.flatMap((x) => x.values.filter((v) => v != null)).concat(o.ref ? [o.ref.value] : []));
      const x = (i) => L + (n < 2 ? pw / 2 : (pw * i) / (n - 1)), y = (v) => top + ph - ((v - sc.lo) / (sc.hi - sc.lo)) * ph;
      const g = s('svg', { width: W, height: ht, role: 'img', 'aria-label': T(o.label || 'Chart') });
      sc.ticks.forEach((t) => g.append(s('line', { x1: L, x2: W - R, y1: y(t), y2: y(t), class: t === 0 ? 'base' : 'grid' }), s('text', { x: L - 8, y: y(t) + 4, class: 'tick', 'text-anchor': 'end' }, FC.axis(t))));
      /* every date stands under its own point, only the first and the last move in to stay on the drawing. As many are left out as it takes to keep them apart */
      const wide = Math.max(0, ...o.labels.map((l) => wordsW(l, 11.5))), every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(pw / 56))), Math.ceil(((wide + 10 + Math.max(0, wide / 2 - R)) * (n - 1)) / pw));
      o.labels.forEach((lab, i) => { const half = wordsW(lab, 11.5) / 2; if (i % every === 0) g.append(s('text', { x: FC.clamp(x(i), half, W - half), y: ht - 6, class: 'tick', 'text-anchor': 'middle' }, lab)); });
      if (o.ref) g.append(s('line', { x1: L, x2: W - R, y1: y(o.ref.value), y2: y(o.ref.value), class: 'ref' }));
      series.forEach((z) => {
        const pts = z.values.map((v, i) => (v == null ? null : [x(i), y(v)])).filter(Boolean); if (!pts.length) return;
        const path = 'M' + pts.map((p) => p.map((q) => q.toFixed(1)).join(' ')).join('L');
        if (z.area) g.append(s('path', { d: `${path}L${pts[pts.length - 1][0]} ${y(0)}L${pts[0][0]} ${y(0)}z`, fill: z.color, 'fill-opacity': '.09' }));
        g.append(s('path', { d: path, fill: 'none', stroke: z.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': z.dash ? '5 5' : null }));
        if (!z.dash) { const e = pts[pts.length - 1]; g.append(s('circle', { cx: e[0], cy: e[1], r: 4.5, fill: z.color, stroke: '#fff', 'stroke-width': 2 })); }
      });
      /* the words on the drawing (the name of the line to stay above, the point pointed out) come last and take the first place where no line runs through them */
      const low = top + ph, runs = series.map((z) => z.values.map((v, i) => (v == null ? null : [x(i), y(v)])).filter(Boolean)).filter((p) => p.length), taken = [];
      const at0 = (p, q) => { const k = p.findIndex((c) => c[0] >= q); if (k < 1) return p[k ? p.length - 1 : 0][1]; const a = p[k - 1], b = p[k]; return a[1] + ((b[1] - a[1]) * (q - a[0])) / (b[0] - a[0] || 1); };      // how high a line is at q
      const words = (t, size, tx, ty, side) => { const w = wordsW(t, size), x0 = side === 'start' ? tx : side === 'end' ? tx - w : tx - w / 2; return { t, tx, ty, side, x0, x1: x0 + w, y0: ty - size * 0.8, y1: ty + size * 0.25 }; };
      const room = (b) => {                             // the space to the nearest line above or below the words; less than nothing: they cross, or have no place at all
        if (b.x0 < L - 7 || b.x1 > W || b.y0 < 0 || b.y1 > low - 1) return -99;
        if (taken.some((z) => b.x0 < z.x1 + 4 && b.x1 > z.x0 - 4 && b.y0 < z.y1 + 2 && b.y1 > z.y0 - 2)) return -50;
        return Math.min(99, ...runs.map((p) => { const a = Math.max(b.x0, p[0][0]), z = Math.min(b.x1, p[p.length - 1][0]); if (a > z) return 99; const l = [at0(p, a), at0(p, z)].concat(p.filter((c) => c[0] > a && c[0] < z).map((c) => c[1])); return Math.max(b.y0 - Math.max(...l), Math.min(...l) - b.y1); }));
      };
      const best = (l) => l.find((b) => room(b) >= 9) || l.reduce((a, b) => (room(b) > room(a) ? b : a)), put = (b, cls) => { g.append(s('text', { x: b.tx, y: b.ty, class: cls, 'text-anchor': b.side }, b.t)); taken.push(b); };
      const pt = o.point && { v: series[o.point.s || 0].values[o.point.i], x: x(o.point.i), color: o.point.color || C.bad }; if (pt) { pt.y = y(pt.v); taken.push({ x0: pt.x - 11, x1: pt.x + 11, y0: pt.y - 11, y1: pt.y + 11 }); g.append(s('circle', { cx: pt.x, cy: pt.y, r: 11, fill: pt.color, 'fill-opacity': '.16' }), s('circle', { cx: pt.x, cy: pt.y, r: 5.5, fill: pt.color, stroke: '#fff', 'stroke-width': 2 })); }      // one week pointed out
      if (o.ref) {                                      // at the left or right end above its line, then below it, then somewhere along it. A line that keeps running through all of those (a small phone): over the drawing, with a piece of the dashes before it
        const ry = y(o.ref.value), name = `${T(o.ref.name)} ${FC.axis(o.ref.value)}`, one = (tx, side, d) => words(name, 11.5, tx, ry + d, side), l = [one(L + 4, 'start', -6), one(W - R, 'end', -6), one(L + 4, 'start', 15), one(W - R, 'end', 15)];
        [-6, 15].forEach((d) => { for (let tx = L + 16; tx < W - R; tx += 12) l.push(one(tx, 'start', d)); });
        const b = best(l), clear = room(b) >= 4; if (!clear) g.append(s('line', { x1: L, x2: L + 16, y1: 5, y2: 5, class: 'ref' })); put(clear ? b : words(name, 11.5, L + 22, 9, 'start'), 'reft'); taken.push({ x0: L, x1: W - R, y0: ry - 1, y1: ry + 1 });
      }
      if (pt && o.point.text) {                         // under its dot, then over it, beside it, further away. No clear place on a very small drawing: the dot says it alone, the figure is on the page as well
        taken.shift(); const under = Math.min(pt.y + 26, low - 5), l = [], row = (ty) => l.push(words(o.point.text, 13, pt.x, ty, 'middle'), words(o.point.text, 13, pt.x - 6, ty, 'start'), words(o.point.text, 13, pt.x + 8, ty, 'end'));
        if (under >= pt.y + 21) row(under); row(pt.y - 18); l.push(words(o.point.text, 13, pt.x + 17, pt.y + 4.5, 'start'), words(o.point.text, 13, pt.x - 17, pt.y + 4.5, 'end')); [34, 50, 66].forEach((d) => { row(pt.y + d + 8); row(pt.y - d); }); const b = best(l); if (room(b) > 2) put(b, 'cpoint');
      }
      const cross = s('line', { y1: top, y2: top + ph, class: 'cross', visibility: 'hidden' }), dots = series.map((z) => s('circle', { r: 4.5, fill: z.color, stroke: '#fff', 'stroke-width': 2, visibility: 'hidden' }));
      g.append(cross, ...dots);
      const hit = s('rect', { x: L - 10, y: 0, width: pw + 20, height: ht - B, class: 'hit' });
      const at = (e) => {
        const b = g.getBoundingClientRect(), i = FC.clamp(Math.round(((e.clientX - b.left - L) / pw) * (n - 1)), 0, n - 1);
        cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
        dots.forEach((d, k) => { const v = series[k].values[i]; d.setAttribute('visibility', v == null ? 'hidden' : 'visible'); if (v != null) { d.setAttribute('cx', x(i)); d.setAttribute('cy', y(v)); } });
        showTip(b.left + x(i), b.top + 24, [{ name: (o.long || o.labels)[i] }].concat(series.filter((z) => z.values[i] != null).map((z) => ({ color: z.color, name: T(z.name), value: fmt(z.values[i]) })), (o.extra ? o.extra(i) : []))); return i;
      };
      hover(hit, at, () => { cross.setAttribute('visibility', 'hidden'); dots.forEach((d) => d.setAttribute('visibility', 'hidden')); });
      if (o.onpick) { hit.classList.add('tap'); hit.addEventListener('click', (e) => { const i = at(e); hideTip(); o.onpick(i); }); }
      g.append(hit);
      return g;
    }, H);
    plot.style.touchAction = 'pan-y pinch-zoom';      // a finger drawn along the line reads it week by week; up and down still scrolls the page
    return h('div', { class: 'cwrap' }, legend(series), plot);
  }

  /* ranked bars lying down: [{ label, value, sub, color, onclick, max }] */
  function ranked(rows, o) {
    const p = o || {}, max = p.max || Math.max(1, ...rows.map((r) => Math.abs(r.value))), fmt = p.format || FC.rm0;
    return h('div', { class: 'hbars' }, rows.map((r) => h(r.onclick ? 'button' : 'div', { class: 'hb', type: r.onclick ? 'button' : null, onclick: r.onclick || null },
      h('span', { class: 'hbl' }, r.node || (r.raw ? h('span', { raw: r.label }) : r.label), r.sub ? h('small', {}, r.sub) : null), h('b', {}, r.text || fmt(r.value)),
      h('span', { class: 'hbt' }, h('i', { style: { width: Math.max(r.value ? 1.5 : 0, (100 * Math.abs(r.value)) / max) + '%', background: r.color || p.color || C.blue } }), r.mark != null ? h('u', { style: { left: FC.clamp((100 * r.mark) / max, 0, 100) + '%' }, title: r.markName || '' }) : null))));
  }

  /* words on a colour: white on the strong ones, dark on the light ones */
  const onto = (c) => { const n = parseInt(String(c).slice(1), 16); return !isNaN(n) && 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) > 120 ? '#16233f' : '#fff'; };
  /* one whole in parts (instead of a pie): [{ name, value, color }] */
  function parts(list, o) {
    const p = o || {}, l = list.filter((x) => x.value > 0).map((x, i) => Object.assign({ color: SERIES[i] || C.grey }, x)), tot = FC.sum(l, (x) => x.value) || 1, fmt = p.format || FC.rm0;
    return h('div', { class: 'parts' },
      h('div', { class: 'pseg', role: 'img', 'aria-label': l.map((x) => `${T(x.name)} ${FC.pct(x.value / tot)}`).join(', ') }, l.map((x) => { const e = h('span', { style: { flexGrow: x.value, background: x.color } }, x.value / tot > 0.12 ? h('b', { style: { color: onto(x.color) } }, FC.pct(x.value / tot)) : null); hover(e, () => { const b = e.getBoundingClientRect(); showTip(b.left + b.width / 2, b.top, [{ name: T(x.name) }, { color: x.color, name: FC.pct(x.value / tot), value: fmt(x.value) }]); }); return e; })),
      h('ul', { class: 'pleg' }, l.map((x) => h(x.onclick ? 'li' : 'li', {}, h('i', { style: { background: x.color } }), x.raw ? h('span', { raw: x.name }) : h('span', {}, x.name), h('b', {}, fmt(x.value))))));
  }

  /* tiny trend beside a figure */
  function spark(v) {
    const W = 96, H = 30, hi = Math.max(...v), lo = Math.min(...v), x = (i) => 3 + (i * (W - 8)) / (v.length - 1), y = (n) => H - 4 - ((n - lo) / (hi - lo || 1)) * (H - 9);
    const d = 'M' + v.map((n, i) => `${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join('L');
    return s('svg', { class: 'spark', viewBox: `0 0 ${W} ${H}`, width: W, height: H, 'aria-hidden': 'true' }, s('path', { d: `${d}L${x(v.length - 1)} ${H}L${x(0)} ${H}z`, fill: C.blue, 'fill-opacity': '.07' }), s('path', { d, fill: 'none', stroke: '#6f9fd8', 'stroke-width': 1.8, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), s('circle', { cx: x(v.length - 1), cy: y(v[v.length - 1]), r: 3, fill: C.blue }));
  }

  /* how full something is, as a ring with the figure inside */
  function ring(v, o) {
    const p = o || {}, S = p.size || 92, r = S / 2 - 7, c = 2 * Math.PI * r, val = FC.clamp(v, 0, 1), col = p.color || (p.tone === 'bad' ? C.bad : p.tone === 'wait' ? C.amber : p.tone === 'ok' ? C.good : C.blue);
    return h('div', { class: 'ring', style: { width: S + 'px', height: S + 'px' } }, s('svg', { viewBox: `0 0 ${S} ${S}`, width: S, height: S, 'aria-hidden': 'true' }, s('circle', { cx: S / 2, cy: S / 2, r, fill: 'none', stroke: '#e6ecfb', 'stroke-width': 8 }), s('circle', { cx: S / 2, cy: S / 2, r, fill: 'none', stroke: col, 'stroke-width': 8, 'stroke-linecap': 'round', 'stroke-dasharray': `${c * val} ${c}`, transform: `rotate(-90 ${S / 2} ${S / 2})` })), h('div', {}, h('b', {}, p.text || FC.pct(v)), p.sub ? h('small', {}, p.sub) : null));
  }

  /* a card with a chart and, one click away, the same numbers as a table. { title, sub, action, draw, head: [..], rows: [[..]] } */
  function card(o) {
    const st = FC.ui.state('chart:' + (o.id || o.title), { table: false }), body = h('div', { class: 'cbody' });
    const b = FC.ui.btn('', { icon: 'list', kind: 'plain', small: true, label: 'Show as a table', onclick: () => { st.table = !st.table; paint(); } });
    function paint() {
      b.classList.toggle('on', st.table); body.textContent = '';
      body.append(st.table ? h('div', { class: 'tscroll ctable' }, h('table', {}, h('thead', {}, h('tr', {}, o.head.map((x, i) => h('th', { class: i ? 'r' : '' }, x)))), h('tbody', {}, o.rows.map((r) => h('tr', {}, r.map((x, i) => h('td', { class: i ? 'r' : '' }, x))))))) : o.draw());
    }
    paint();
    return FC.ui.card(o.title, { sub: o.sub, class: 'cardc ' + (o.class || ''), action: h('div', { class: 'cact' }, o.action || null, o.rows ? b : null) }, body, o.foot || null);
  }

  FC.chart = { C, SERIES, bars, line, ranked, parts, spark, ring, card, legend, showTip, hideTip, fit, scale };
})(window);
