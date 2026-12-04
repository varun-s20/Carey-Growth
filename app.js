(function () {
'use strict';
var D = window.CG;
var BRANDS = [
  { id: 'plp', name: 'PhoneLock Pro', c: '#2E44E8' },
  { id: 'ec', name: 'Essential Cooler', c: '#EE8A14' },
  { id: 'gs', name: 'Galley Stone', c: '#0E9F8E' }
];
var BY_NAME = {}; BRANDS.forEach(function (b) { BY_NAME[b.name] = b; });
var RANGES = [
  { id: 'today', label: 'Today' }, { id: 'yest', label: 'Yest.' }, { id: 'wtd', label: 'WTD' },
  { id: 'mtd', label: 'MTD' }, { id: '7d', label: '7D' }, { id: '14d', label: '14D' }, { id: 'all', label: 'Since Nov 15' }
];
var SORTS = [{ id: 'spend', label: 'Spend' }, { id: 'purchases', label: 'Purchases' }, { id: 'roas', label: 'ROAS' }];
var SPEND_C = '#D9467A';

/* ---------- dates ---------- */
function P(s) { var a = s.split('-'); return new Date(Date.UTC(+a[0], +a[1] - 1, +a[2])); }
function F(d) { return d.toISOString().slice(0, 10); }
function add(s, n) { var d = P(s); d.setUTCDate(d.getUTCDate() + n); return F(d); }
function diff(a, b) { return Math.round((P(b) - P(a)) / 864e5); }
var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function md(s) { var d = P(s); return MON[d.getUTCMonth()] + ' ' + d.getUTCDate(); }
function wmd(s) { var d = P(s); return DOW[d.getUTCDay()] + ', ' + md(s); }
function span(a, b) { return a === b ? wmd(a) : md(a) + ' to ' + md(b); }

var START = D.start;
var THROUGH = D.pulled_at.slice(0, 10);
var DAYS = []; for (var x = START; x <= THROUGH; x = add(x, 1)) DAYS.push(x);

function rangeOf(id) {
  var t = THROUGH, s, e = t, cmp = null, cl = '';
  if (id === 'today') { s = t; cl = +D.pulled_at.slice(11, 13) < 23 ? 'vs all of the day before (today is still going)' : 'vs the day before'; }
  else if (id === 'yest') { s = e = add(t, -1); cl = 'vs the day before'; }
  else if (id === 'wtd') { var dw = (P(t).getUTCDay() + 6) % 7; s = add(t, -dw); cmp = [add(s, -7), add(e, -7)]; cl = 'vs same days last week'; }
  else if (id === 'mtd') { s = t.slice(0, 8) + '01'; var pm = P(s); pm.setUTCMonth(pm.getUTCMonth() - 1); var ps = F(pm); var pe = add(ps, diff(s, e)); cmp = [ps, pe]; cl = 'vs same days last month'; }
  else if (id === '7d') { s = add(t, -6); cl = 'vs the 7 days before'; }
  else if (id === '14d') { s = add(t, -13); cl = 'vs the 14 days before'; }
  else { s = START; }
  if (s < START) s = START;
  if (!cmp && id !== 'all') { var n = diff(s, e) + 1; cmp = [add(s, -n), add(s, -1)]; }
  if (cmp && cmp[0] < START) cmp = null;
  return { id: id, s: s, e: e, cmp: cmp, cl: cl };
}

/* ---------- state ---------- */
var DEF_RANGE = +D.pulled_at.slice(11, 13) < 12 ? 'yest' : 'today';
var st = { brands: BRANDS.map(function (b) { return b.id; }), range: DEF_RANGE, sort: 'spend', fmt: 'all', live: 'all' };
(function () {
  var q = new URLSearchParams(location.search);
  if (q.get('brands')) { var b = q.get('brands').split(',').filter(function (v) { return BRANDS.some(function (x) { return x.id === v; }); }); if (b.length) st.brands = b; }
  if (q.get('range') && RANGES.some(function (r) { return r.id === q.get('range'); })) st.range = q.get('range');
})();
function saveUrl() {
  var q = new URLSearchParams();
  if (st.brands.length !== BRANDS.length) q.set('brands', st.brands.join(','));
  if (st.range !== DEF_RANGE) q.set('range', st.range);
  var s = q.toString();
  try { history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash); } catch (e) {}
}
function on(bn) { var b = BY_NAME[bn]; return b && st.brands.indexOf(b.id) >= 0; }

/* ---------- data ---------- */
var MC = D.meta_cols, SC = D.store_cols;
var META = D.meta.map(function (r) { var o = { date: r[0], brand: r[1], campaign: r[2] }; MC.forEach(function (c, i) { o[c] = r[3 + i] || 0; }); return o; });
var STORE = D.store.map(function (r) { var o = { date: r[0], brand: r[1], channel: r[2] }; SC.forEach(function (c, i) { o[c] = r[3 + i]; }); return o; });
var ADS = D.ads.map(function (r) { var o = { w: r[0], brand: r[1], ad: r[2], img: r[8] }; MC.forEach(function (c, i) { o[c] = r[3 + i] || 0; }); return o; });
var AMZ_LAST = STORE.filter(function (r) { return r.channel === 'Amazon'; }).reduce(function (m, r) { return r.date > m ? r.date : m; }, '');

function inR(d, a, b) { return d >= a && d <= b; }
function sum(rows, k) { return rows.reduce(function (t, r) { return t + (+r[k] || 0); }, 0); }
function agg(a, b, brandName) {
  var m = META.filter(function (r) { return inR(r.date, a, b) && (brandName ? r.brand === brandName : on(r.brand)); });
  var s = STORE.filter(function (r) { return inR(r.date, a, b) && (brandName ? r.brand === brandName : on(r.brand)); });
  var sh = s.filter(function (r) { return r.channel === 'Shopify'; }), am = s.filter(function (r) { return r.channel === 'Amazon'; });
  var o = {
    spend: sum(m, 'spend'), impr: sum(m, 'impressions'), clicks: sum(m, 'link_clicks'), mp: sum(m, 'purchases'), mv: sum(m, 'revenue'),
    shs: sum(sh, 'sales'), sho: sum(sh, 'orders'), ams: sum(am, 'sales'), amo: sum(am, 'orders'), amRows: am.length,
    disc: -sum(sh, 'discounts'), ret: -sum(sh, 'returns'), newc: sum(sh, 'new_customers'),
    sess: sum(sh, 'sessions'), carts: sum(sh, 'carts'), chk: sum(sh, 'checkouts')
  };
  o.sales = o.shs + o.ams; o.orders = o.sho + o.amo;
  o.aov = o.orders ? o.sales / o.orders : null;
  o.mer = o.spend ? o.shs / o.spend : null;
  o.roas = o.spend ? o.mv / o.spend : null;
  o.cr = o.sess ? o.sho / o.sess : null;
  o.cpo = o.sho ? o.spend / o.sho : null;
  o.ctr = o.impr ? o.clicks / o.impr : null;
  return o;
}

/* ---------- format ---------- */
function money(v, dp) { if (v == null || isNaN(v)) return 'n/a'; var neg = v < 0; v = Math.abs(v); var s = (dp === 0 || (dp == null && v >= 1000)) ? Math.round(v).toLocaleString('en-US') : v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return (neg ? '-$' : '$') + s; }
function int(v) { return v == null ? 'n/a' : Math.round(v).toLocaleString('en-US'); }
function pct(v, dp) { return v == null ? 'n/a' : (v * 100).toFixed(dp == null ? 1 : dp) + '%'; }
function xx(v) { return v == null ? 'n/a' : v.toFixed(2) + 'x'; }
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
/* ---------- controls ---------- */
function drawControls() {
  var ch = document.getElementById('chips');
  var all = st.brands.length === BRANDS.length;
  ch.innerHTML = '<button class="chip" data-b="all" aria-pressed="' + all + '">All brands</button>' + BRANDS.map(function (b) {
    return '<button class="chip" data-b="' + b.id + '" aria-pressed="' + (!all && st.brands.indexOf(b.id) >= 0) + '"><i style="background:' + b.c + '"></i>' + b.name + '</button>';
  }).join('');
  document.getElementById('seg').innerHTML = RANGES.map(function (r) { return '<button data-r="' + r.id + '" aria-pressed="' + (st.range === r.id) + '">' + r.label + '</button>'; }).join('');
  document.getElementById('adfmt').innerHTML = [['all', 'All formats'], ['video', 'Video'], ['static', 'Static']].map(function (r) { return '<button data-f="' + r[0] + '" aria-pressed="' + (st.fmt === r[0]) + '">' + r[1] + '</button>'; }).join('');
  document.getElementById('adlive').innerHTML = [['all', 'Any status'], ['on', 'Running now']].map(function (r) { return '<button data-l="' + r[0] + '" aria-pressed="' + (st.live === r[0]) + '">' + r[1] + '</button>'; }).join('');
  document.getElementById('adsort').innerHTML = SORTS.map(function (r) { return '<button data-s="' + r.id + '" aria-pressed="' + (st.sort === r.id) + '">' + r.label + '</button>'; }).join('');
}
document.addEventListener('click', function (e) {
  var t = e.target.closest('button'); if (!t) return;
  if (t.dataset.b) {
    var b = t.dataset.b;
    if (b === 'all') st.brands = BRANDS.map(function (x) { return x.id; });
    else if (st.brands.length === BRANDS.length) st.brands = [b];
    else if (st.brands.indexOf(b) >= 0) { st.brands = st.brands.filter(function (x) { return x !== b; }); if (!st.brands.length) st.brands = BRANDS.map(function (x) { return x.id; }); }
    else st.brands = st.brands.concat(b);
    render();
  } else if (t.dataset.r) { st.range = t.dataset.r; render(); }
  else if (t.dataset.s) { st.sort = t.dataset.s; drawControls(); drawAds(rangeOf(st.range)); }
  else if (t.dataset.f) { st.fmt = t.dataset.f; drawControls(); drawAds(rangeOf(st.range)); }
  else if (t.dataset.l) { st.live = t.dataset.l; drawControls(); drawAds(rangeOf(st.range)); }
});

/* ---------- header ---------- */
/* ---------- KPIs ---------- */
function daily(fn) { return DAYS.map(function (d) { return { d: d, v: fn(agg(d, d)) }; }); }
/* ---------- svg helpers ---------- */
var NS = 'http://www.w3.org/2000/svg';
function el(tag, attrs, parent) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
function spark(box, pts, R, color) {
  box.innerHTML = '';
  var w = box.clientWidth || 200, h = 34, n = pts.length;
  var vals = pts.map(function (p) { return p.v; }).filter(function (v) { return v != null; });
  if (!vals.length) return;
  var mx = Math.max.apply(null, vals.concat([0])), mn = Math.min.apply(null, vals.concat([0])); if (mx === mn) mx = mn + 1;
  var X = function (i) { return n === 1 ? w / 2 : 2 + i * (w - 4) / (n - 1); }, Y = function (v) { return h - 3 - (v - mn) / (mx - mn) * (h - 6); };
  var s = el('svg', { width: w, height: h, viewBox: '0 0 ' + w + ' ' + h }, box);
  var i0 = DAYS.indexOf(R.s), i1 = DAYS.indexOf(R.e);
  el('rect', { x: X(i0) - (n > 1 ? (w / n) / 2 : 4), y: 0, width: Math.max(6, X(i1) - X(i0) + (n > 1 ? w / n : 8)), height: h, fill: '#2E44E8', opacity: .08, rx: 3 }, s);
  var d = '', pen = false;
  pts.forEach(function (p, i) { if (p.v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.v).toFixed(1); pen = true; });
  el('path', { d: d, fill: 'none', stroke: color, 'stroke-width': 1.8, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, s);
  var last = i1; if (pts[last] && pts[last].v != null) el('circle', { cx: X(last), cy: Y(pts[last].v), r: 3, fill: color }, s);
}

function chart(box, cfg) {
  box.innerHTML = '';
  var w = box.clientWidth || 500, h = 210, m = { l: 44, r: cfg.right ? 40 : 8, t: 8, b: 24 }, iw = w - m.l - m.r, ih = h - m.t - m.b, n = DAYS.length, bw = iw / n;
  var s = el('svg', { width: w, height: h, viewBox: '0 0 ' + w + ' ' + h }, box);
  var R = cfg.R, i0 = DAYS.indexOf(R.s), i1 = DAYS.indexOf(R.e);
  el('rect', { x: m.l + i0 * bw, y: m.t, width: (i1 - i0 + 1) * bw, height: ih, fill: '#2E44E8', opacity: .07 }, s);
  var lmax = 0;
  DAYS.forEach(function (d, i) { var t = 0; (cfg.stacks || []).forEach(function (st2) { t += Math.max(0, st2.f(d) || 0); }); lmax = Math.max(lmax, t); (cfg.lines || []).forEach(function (ln) { if (!ln.right) lmax = Math.max(lmax, ln.f(d) || 0); }); });
  lmax = nice(lmax || 1);
  var rmax = 0; (cfg.lines || []).forEach(function (ln) { if (ln.right) DAYS.forEach(function (d) { rmax = Math.max(rmax, ln.f(d) || 0); }); }); rmax = cfg.rmax || nice(rmax || 1);
  var Y = function (v) { return m.t + ih - v / lmax * ih; }, YR = function (v) { return m.t + ih - v / rmax * ih; };
  for (var g = 0; g <= 4; g++) {
    var gv = lmax * g / 4, gy = Y(gv);
    el('line', { x1: m.l, x2: m.l + iw, y1: gy, y2: gy, stroke: '#E3E6EC' }, s);
    el('text', { x: m.l - 6, y: gy + 4, 'text-anchor': 'end' }, s).textContent = cfg.fmt(gv);
    if (cfg.right) el('text', { x: m.l + iw + 6, y: YR(rmax * g / 4) + 4 }, s).textContent = cfg.rfmt(rmax * g / 4);
  }
  DAYS.forEach(function (d, i) {
    if (i % Math.ceil(n / (w < 420 ? 4 : 7)) === 0 || i === n - 1) el('text', { x: m.l + i * bw + bw / 2, y: h - 6, 'text-anchor': 'middle' }, s).textContent = md(d);
    var y0 = m.t + ih;
    (cfg.stacks || []).forEach(function (st2) { var v = Math.max(0, st2.f(d) || 0); if (!v) return; var hh = v / lmax * ih; y0 -= hh; el('rect', { x: m.l + i * bw + bw * .15, y: y0, width: bw * .7, height: hh, fill: st2.c, opacity: (i < i0 || i > i1) ? .55 : 1 }, s); });
  });
  (cfg.lines || []).forEach(function (ln) {
    var d2 = '', pen = false, YY = ln.right ? YR : Y;
    DAYS.forEach(function (d, i) { var v = ln.f(d); if (v == null) { pen = false; return; } d2 += (pen ? 'L' : 'M') + (m.l + i * bw + bw / 2).toFixed(1) + ' ' + YY(v).toFixed(1); pen = true; });
    el('path', { d: d2, fill: 'none', stroke: ln.c, 'stroke-width': 2.2, 'stroke-dasharray': ln.dash ? '5 4' : '', 'stroke-linejoin': 'round' }, s);
  });
  if (cfg.ref != null) { var ry = (cfg.refRight ? YR : Y)(cfg.ref); el('line', { x1: m.l, x2: m.l + iw, y1: ry, y2: ry, stroke: '#0B1220', 'stroke-dasharray': '2 3', opacity: .45 }, s); }
  var tip = document.createElement('div'); tip.className = 'tip'; tip.style.display = 'none'; box.appendChild(tip);
  var hl = el('rect', { x: 0, y: m.t, width: bw, height: ih, fill: '#0B1220', opacity: 0 }, s);
  function show(ev) {
    var r = s.getBoundingClientRect(), px = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left, i = Math.floor((px - m.l) / bw);
    if (i < 0 || i >= n) { hide(); return; }
    hl.setAttribute('x', m.l + i * bw); hl.setAttribute('opacity', .06);
    tip.textContent = wmd(DAYS[i]) + '\n' + cfg.tip(DAYS[i]); tip.style.display = 'block';
    var tx = m.l + i * bw + bw + 8; if (tx + 190 > w) tx = m.l + i * bw - 196; tip.style.left = Math.max(0, tx) + 'px'; tip.style.top = '6px';
  }
  function hide() { tip.style.display = 'none'; hl.setAttribute('opacity', 0); }
  s.addEventListener('mousemove', show); s.addEventListener('mouseleave', hide); s.addEventListener('touchstart', show, { passive: true });
  document.getElementById(cfg.lg).innerHTML = cfg.legend.map(function (q) { return '<span><i class="' + (q.line ? 'ln' : '') + '" style="background:' + q.c + '"></i>' + q.t + '</span>'; }).join('');
}
function nice(v) { var t = v / 4, p = Math.pow(10, Math.floor(Math.log10(t))), f = t / p, st = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].filter(function (q) { return q >= f - 1e-9; })[0]; return st * p * 4; }

var memo = {};
function dayB(d, bn) { var k = d + '|' + bn + '|' + st.brands.join(); if (!memo[k]) memo[k] = agg(d, d, bn); return memo[k]; }
function dayAll(d) { var k = d + '|*|' + st.brands.join(); if (!memo[k]) memo[k] = agg(d, d); return memo[k]; }

function drawCharts(R) {
  var bs = BRANDS.filter(function (b) { return st.brands.indexOf(b.id) >= 0; });
  chart(document.getElementById('c-sales'), {
    R: R, lg: 'lg-sales', fmt: function (v) { return money(v, 0); },
    stacks: bs.map(function (b) { return { c: b.c, f: function (d) { return dayB(d, b.name).sales; } }; }),
    lines: [{ c: SPEND_C, dash: true, f: function (d) { return dayAll(d).spend; } }],
    legend: bs.map(function (b) { return { c: b.c, t: b.name + ' sales' }; }).concat([{ c: SPEND_C, t: 'Meta ad spend', line: true }]),
    tip: function (d) { var o = dayAll(d); return 'Sales ' + money(o.sales) + '\nAd spend ' + money(o.spend) + bs.map(function (b) { return '\n  ' + b.name + ' ' + money(dayB(d, b.name).sales); }).join(''); }
  });
  chart(document.getElementById('c-eff'), {
    R: R, lg: 'lg-eff', fmt: function (v) { return (Math.round(v * 100) / 100) + 'x'; }, ref: 1,
    lines: [{ c: '#2E44E8', f: function (d) { return dayAll(d).mer; } }, { c: '#98A2B3', dash: true, f: function (d) { return dayAll(d).roas; } }],
    legend: [{ c: '#2E44E8', t: 'MER (Shopify sales ÷ spend)', line: true }, { c: '#98A2B3', t: 'Meta ROAS', line: true }, { c: '#0B122073', t: 'Dotted line = break even (1.0x)', line: true }],
    tip: function (d) { var o = dayAll(d); return 'MER ' + xx(o.mer) + '\nMeta ROAS ' + xx(o.roas) + '\nSpend ' + money(o.spend); }
  });
  chart(document.getElementById('c-traf'), {
    R: R, lg: 'lg-traf', fmt: function (v) { return int(v); }, right: true, rfmt: function (v) { return pct(v, v < 0.1 ? 1 : 0); },
    stacks: [{ c: '#C9D2FB', f: function (d) { return dayAll(d).sess; } }],
    lines: [{ c: '#2E44E8', right: true, f: function (d) { return dayAll(d).cr; } }],
    legend: [{ c: '#C9D2FB', t: 'Shopify sessions (left)' }, { c: '#2E44E8', t: 'Conversion rate (right)', line: true }],
    tip: function (d) { var o = dayAll(d); return 'Sessions ' + int(o.sess) + '\nAdded to cart ' + int(o.carts) + '\nReached checkout ' + int(o.chk) + '\nConversion ' + pct(o.cr, 2); }
  });
  chart(document.getElementById('c-ord'), {
    R: R, lg: 'lg-ord', fmt: function (v) { return int(v); },
    stacks: bs.map(function (b) { return { c: b.c, f: function (d) { return dayB(d, b.name).orders; } }; }),
    legend: bs.map(function (b) { return { c: b.c, t: b.name }; }),
    tip: function (d) { return bs.map(function (b) { var o = dayB(d, b.name); return b.name + ' ' + int(o.orders) + ' orders · ' + money(o.sales); }).join('\n'); }
  });
}

/* ---------- daily table ---------- */
var COLS = [{ id: 'today', t: 'Today' }, { id: 'yest', t: 'Yesterday' }, { id: 'wtd', t: 'Week to date' }, { id: 'mtd', t: 'Month to date' }, { id: 'all', t: 'Since Nov 15' }];
function lines() {
  var L = [];
  BRANDS.forEach(function (b) {
    if (st.brands.indexOf(b.id) < 0) return;
    ['Shopify', 'Amazon'].forEach(function (ch) { if (STORE.some(function (r) { return r.brand === b.name && r.channel === ch; })) L.push({ b: b, ch: ch }); });
  });
  return L;
}
function cell(b, ch, rid) {
  var R = rangeOf(rid), rows = STORE.filter(function (r) { return (!b || r.brand === b.name) && (!b ? on(r.brand) : true) && (!ch || r.channel === ch) && inR(r.date, R.s, R.e); });
  return { s: sum(rows, 'sales'), o: sum(rows, 'orders'), n: rows.length };
}
function drawTable(R) {
  var L = lines();
  var h = '<thead><tr><th>Brand · channel</th>' + COLS.map(function (c) { return '<th class="n">' + c.t + '</th>'; }).join('') + '</tr></thead><tbody>';
  L.forEach(function (l) {
    h += '<tr><td><span class="sw"><i style="background:' + l.b.c + '"></i>' + l.b.name + '</span><small>' + l.ch + '</small></td>';
    COLS.forEach(function (c) { var v = cell(l.b, l.ch, c.id); h += v.n ? '<td class="n' + (c.id === st.range ? ' cur' : '') + '">' + money(v.s) + '<small>' + int(v.o) + ' order' + (v.o === 1 ? '' : 's') + '</small></td>' : '<td class="n na">not in yet</td>'; });
    h += '</tr>';
  });
  h += '<tr class="tot"><td>Total</td>' + COLS.map(function (c) { var v = cell(null, null, c.id); return '<td class="n">' + money(v.s) + '<small>' + int(v.o) + ' orders</small></td>'; }).join('') + '</tr>';
  h += '<tr><td><small>Meta ad spend</small></td>' + COLS.map(function (c) { var q = rangeOf(c.id), o = agg(q.s, q.e); return '<td class="n"><small>' + money(o.spend) + '</small></td>'; }).join('') + '</tr></tbody>';
  document.getElementById('dtable').innerHTML = h;
}
function slackText() {
  var t = '*Carey Growth daily numbers* (data through ' + wmd(THROUGH) + ')\n';
  lines().forEach(function (l) {
    t += '\n*' + l.b.name + ' ' + l.ch + '*: ' + COLS.slice(0, 4).map(function (c) { var v = cell(l.b, l.ch, c.id); return c.t + ' ' + (v.n ? money(v.s) + ' (' + int(v.o) + ')' : 'not in yet'); }).join(' | ');
  });
  t += '\n\n*Total*: ' + COLS.slice(0, 4).map(function (c) { var v = cell(null, null, c.id); return c.t + ' ' + money(v.s) + ' (' + int(v.o) + ')'; }).join(' | ');
  t += '\n*Meta ad spend*: ' + COLS.slice(0, 4).map(function (c) { var q = rangeOf(c.id); return c.t + ' ' + money(agg(q.s, q.e).spend); }).join(' | ');
  return t + '\n' + location.href.split('?')[0];
}
document.getElementById('copy').addEventListener('click', function () {
  var t = slackText();
  function done() { toast('Copied. Paste it into Slack.'); }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, fallback); else fallback();
  function fallback() { var a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Copy did not work on this browser'); } a.remove(); }
});
function toast(m) { var t = document.getElementById('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('on'); }, 2200); }

/* ---------- campaigns ---------- */
function camps(R) {
  var g = {};
  META.forEach(function (r) { if (!on(r.brand) || !inR(r.date, R.s, R.e)) return; var k = r.brand + '|' + r.campaign; var o = g[k] || (g[k] = { brand: r.brand, name: r.campaign, spend: 0, impr: 0, clicks: 0, p: 0, v: 0 }); o.spend += r.spend; o.impr += r.impressions; o.clicks += r.link_clicks; o.p += r.purchases; o.v += r.revenue; });
  return Object.keys(g).map(function (k) { return g[k]; }).filter(function (c) { return c.spend > 0; }).sort(function (a, b) { return b.spend - a.spend; });
}
function drawCamps(R) {
  var C = camps(R);
  var h = '<thead><tr><th>Campaign</th><th class="n">Spend</th><th class="n">Purchases</th><th class="n">Meta sales</th><th class="n">ROAS</th><th class="n">Cost per purchase</th><th class="n">CTR</th></tr></thead><tbody>';
  if (!C.length) h += '<tr><td colspan="7" class="empty">No Meta spend in this range.</td></tr>';
  C.forEach(function (c) {
    var r = c.spend ? c.v / c.spend : null;
    h += '<tr class="click" data-b="' + esc(c.brand) + '" data-c="' + esc(c.name) + '"><td><span class="sw"><i style="background:' + BY_NAME[c.brand].c + '"></i><span>' + esc(c.name) + '<small>' + c.brand + '</small></span></span></td><td class="n">' + money(c.spend) + '</td><td class="n">' + int(c.p) + '</td><td class="n">' + money(c.v) + '</td><td class="n">' + (c.p ? '<span class="tag ' + (r >= 2 ? '' : r >= 1 ? 'warn' : 'bad') + '">' + xx(r) + '</span>' : '<span class="tag bad">no sales</span>') + '</td><td class="n">' + (c.p ? money(c.spend / c.p) : 'n/a') + '</td><td class="n">' + pct(c.impr ? c.clicks / c.impr : null, 2) + '</td></tr>';
  });
  document.getElementById('ctable').innerHTML = h + '</tbody>';
}
document.getElementById('ctable').addEventListener('click', function (e) { var tr = e.target.closest('tr[data-c]'); if (tr) openCamp(tr.getAttribute('data-b'), tr.getAttribute('data-c')); });

/* ---------- ads ---------- */
var AWIN = { today: 'today', yest: 'yest', wtd: 'wtd', mtd: 'mtd', '7d': '7d', '14d': '14d', all: 'all' };
var WLABEL = { today: 'Today', yest: 'Yesterday', wtd: 'Week to date', mtd: 'Month to date', '7d': 'Last 7 days', '14d': 'Last 14 days', all: 'Since Nov 15' };
var IMG = {}; ADS.forEach(function (a) { if (a.img) IMG[a.ad] = a.img; });
var CR = (D.creative || []).map(function (r) { return { w: r[0], brand: r[1], ad: r[2], status: r[3], spend: r[4], impr: r[5], reach: r[6], clicks: r[7], v3: r[8], thru: r[9], p: r[10], val: r[11], img: r[12] }; });
CR.forEach(function (c) { if (c.img && !IMG[c.ad]) IMG[c.ad] = c.img; });
function crWin(R) { return (R.id === '14d' || R.id === 'all') ? 'all' : '7d'; }
function crFor(ad, brand, w) { var c = CR.filter(function (x) { return x.ad === ad && x.brand === brand && x.w === w; })[0]; if (!c && w === '7d') c = CR.filter(function (x) { return x.ad === ad && x.brand === brand && x.w === 'all'; })[0]; return c || null; }
function statusOf(ad, brand) { var c = crFor(ad, brand, 'all') || crFor(ad, brand, '7d'); return c ? c.status : ''; }
function isLive(s) { return /^(Active|Learning)/.test(s || ''); }
function isVideo(a, c) { return /video|reel/i.test(a) || !!(c && c.v3 > 0); }
var AOV = {}; BRANDS.forEach(function (b) { var o = agg(START, THROUGH, b.name); AOV[b.name] = o.aov || 50; });
function verdict(a, c) {
  var live = isLive(a.status), roas = a.spend ? a.revenue / a.spend : 0, ctr = a.impressions ? a.link_clicks / a.impressions : 0;
  var hook = c && c.impr && c.v3 ? c.v3 / c.impr : null, freq = c && c.reach ? c.impr / c.reach : null, v;
  if (a.spend < 20 && !a.purchases) v = { k: 'early', t: 'Too early', d: 'Under $20 spent. Not enough data to judge yet.' };
  else if (a.purchases >= 2 && roas >= 2) v = { k: 'scale', t: 'Scale', d: 'Strong return on real purchases. Give it more budget or make variations of it.' };
  else if (a.purchases >= 1 && roas >= 1) v = { k: 'keep', t: 'Keep', d: 'Paying for itself. Keep it running and watch the cost per purchase.' };
  else if (a.purchases >= 1) v = { k: 'watch', t: 'Watch', d: 'It sells, but costs more than it brings back. Give it a few more days or test a new hook.' };
  else if (a.spend < AOV[a.brand]) v = { k: 'early', t: 'Too early', d: 'No purchase yet, but it has spent less than one average order (' + money(AOV[a.brand]) + ').' };
  else if (hook != null && hook < 0.2) v = { k: 'fix', t: 'Fix the hook', d: 'Only ' + pct(hook, 0) + ' of viewers watched 3 seconds. The opening is not stopping the scroll. Try a new first frame.' };
  else if (ctr < 0.01) v = { k: 'fix', t: 'Fix the creative', d: 'Few people click (' + pct(ctr) + ' CTR) and nobody bought. Change the angle or the offer shown in the ad.' };
  else v = { k: 'fix', t: 'Check the page', d: 'People click (' + pct(ctr) + ' CTR) but do not buy. The landing page or price is losing them, not the ad.' };
  if (freq != null && freq >= 2.5) v.d += ' Frequency is ' + freq.toFixed(2) + ', so the same people are seeing it often: expect fatigue soon.';
  if (!live && a.status) { v.d = 'This ad is ' + a.status.toLowerCase() + ' right now. ' + v.d; if (v.k === 'fix' || v.k === 'early') v = { k: 'off', t: 'Leave off', d: v.d }; }
  return v;
}
function adsFor(R) {
  var list = ADS.filter(function (a) { return a.w === AWIN[R.id] && on(a.brand) && a.spend > 0; }).map(function (a) {
    var o = Object.assign({}, a); o.img = o.img || IMG[o.ad]; o.roas = o.spend ? o.revenue / o.spend : 0; o.status = statusOf(o.ad, o.brand);
    o.cr = crFor(o.ad, o.brand, crWin(R)); o.video = isVideo(o.ad, o.cr); o.v = verdict(o, o.cr); return o; });
  var k = st.sort === 'roas' ? 'roas' : st.sort === 'purchases' ? 'purchases' : 'spend';
  return list.sort(function (a, b) { return (b[k] - a[k]) || (b.spend - a.spend); });
}
var CUR_ADS = [];
function drawAds(R) {
  var allAds = adsFor(R).filter(function (a) { return (st.fmt === 'all' || (st.fmt === 'video') === a.video) && (st.live === 'all' || isLive(a.status)); });
  CUR_ADS = allAds.filter(function (a) { return a.spend >= 1; }); var small = allAds.length - CUR_ADS.length;
  var g = document.getElementById('adgrid');
  if (!CUR_ADS.length) { g.innerHTML = '<p class="empty">No ad matches these filters in this range.</p>'; document.getElementById('adnote').textContent = ''; return; }
  var LIM = st.showAll ? CUR_ADS.length : 12;
  g.innerHTML = CUR_ADS.slice(0, LIM).map(function (a, i) {
    var b = BY_NAME[a.brand], rc = a.purchases ? (a.roas >= 2 ? 'good' : '') : 'zero', c = a.cr;
    var fourth = a.video && c && c.impr ? ['Hook', pct(c.v3 / c.impr, 0)] : ['CPC', money(a.link_clicks ? a.spend / a.link_clicks : null)];
    return '<button class="ad" data-i="' + i + '" type="button"><div class="im">' + (a.img ? '<img loading="lazy" src="' + a.img + '" alt="Frame from ' + esc(a.ad) + '">' : ic(a.video ? 'play' : 'image')) +
      '<div class="badges"><span class="pill">#' + (i + 1) + '</span><span class="pill ' + rc + '">' + (a.purchases ? xx(a.roas) + ' ROAS' : 'No sales') + '</span></div></div>' +
      '<div class="bd"><div class="meta"><span class="sw"><i style="background:' + b.c + '"></i>' + a.brand + '</span><span class="stt' + (isLive(a.status) ? ' live' : '') + '"><i></i>' + (isLive(a.status) ? 'Running' : (a.status || 'n/a')) + '</span></div><div class="nm">' + esc(a.ad) + '</div>' +
      '<span class="vd v-' + a.v.k + '"><i></i>' + a.v.t + '</span>' +
      '<dl class="mx"><div><dt>Spend</dt><dd>' + money(a.spend) + '</dd></div><div><dt>Orders</dt><dd>' + int(a.purchases) + '</dd></div><div><dt>CTR</dt><dd>' + pct(a.impressions ? a.link_clicks / a.impressions : null) + '</dd></div><div><dt>' + fourth[0] + '</dt><dd>' + fourth[1] + '</dd></div></dl></div></button>';
  }).join('');
  var ts = CUR_ADS.reduce(function (t, a) { return t + a.spend; }, 0), z = CUR_ADS.filter(function (a) { return !a.purchases; });
  document.getElementById('adnote').textContent = (small ? small + ' more ads spent under $1 each and are left out. ' : '') + CUR_ADS.length + ' ads shown spent ' + money(ts) + '. ' + (z.length ? z.length + ' of them (' + money(z.reduce(function (t, a) { return t + a.spend; }, 0)) + ') have no purchases yet.' : 'Every one of them has at least one purchase.') + ' Running means the ad is live in Meta right now.';
  if (CUR_ADS.length > 12) g.insertAdjacentHTML('beforeend', '<div style="grid-column:1/-1;text-align:center"><button class="btn ghost" type="button" id="moreads">' + (st.showAll ? 'Show top 12 only' : 'Show all ' + CUR_ADS.length + ' ads') + '</button></div>');
}
function bench(v, good, ok, hi) { if (v == null) return ''; var g = hi === false ? v <= good : v >= good, o = hi === false ? v <= ok : v >= ok; return g ? 'good' : o ? '' : 'bad'; }
document.getElementById('adgrid').addEventListener('click', function (e) { if (e.target.id === 'moreads') { st.showAll = !st.showAll; drawAds(rangeOf(st.range)); return; } var c = e.target.closest('.ad'); if (c) openAd(CUR_ADS[+c.dataset.i]); });

function openAd(a) {
  var R = rangeOf(st.range), c = a.cr, ctr = a.impressions ? a.link_clicks / a.impressions : null, cpp = a.purchases ? a.spend / a.purchases : null, b = BY_NAME[a.brand];
  var h = a.img ? '<img class="dimg" src="' + a.img + '" alt="Frame from ' + esc(a.ad) + '">' : '';
  h += '<div><div class="dcmp" style="margin:0 0 4px"><span class="sw"><i style="background:' + b.c + '"></i>' + a.brand + '</span><span>' + (a.video ? 'Video' : 'Static') + '</span><span class="stt' + (isLive(a.status) ? ' live' : '') + '"><i></i>' + (a.status || 'status unknown') + '</span></div><h3 style="font-size:18px;overflow-wrap:anywhere">' + esc(a.ad) + '</h3></div>';
  h += '<div class="vbox vb-' + a.v.k + '"><b>' + ic(a.v.k === 'scale' || a.v.k === 'keep' ? 'ok' : a.v.k === 'fix' || a.v.k === 'watch' ? 'alert' : 'info') + a.v.t + '</b>' + a.v.d + '</div>';
  h += '<div><h4>' + WLABEL[R.id] + '</h4><dl class="dgrid"><div><dt>Spend</dt><dd>' + money(a.spend) + '</dd></div><div><dt>Purchases</dt><dd>' + int(a.purchases) + '</dd></div><div><dt>Meta sales</dt><dd>' + money(a.revenue) + '</dd></div><div><dt>ROAS</dt><dd>' + xx(a.roas) + '</dd></div><div><dt>Cost per purchase</dt><dd>' + money(cpp) + '</dd></div><div><dt>CTR</dt><dd>' + pct(ctr, 2) + '<span class="hint ' + bench(ctr, .015, .01) + '">1.5% or more is strong</span></dd></div></dl></div>';
  if (c) {
    var cpm = c.impr ? c.spend / c.impr * 1000 : null, cpc = c.clicks ? c.spend / c.clicks : null, fq = c.reach ? c.impr / c.reach : null, hook = c.impr && c.v3 ? c.v3 / c.impr : null, hold = c.v3 ? c.thru / c.v3 : null;
    h += '<div><h4>Creative health, ' + (c.w === '7d' ? 'last 7 days' : 'since Nov 15') + '</h4><dl class="dgrid">';
    h += '<div><dt>CPM</dt><dd>' + money(cpm) + '<span class="hint">Cost per 1,000 views</span></dd></div><div><dt>CPC</dt><dd>' + money(cpc) + '<span class="hint">Cost per link click</span></dd></div>';
    h += '<div><dt>Frequency</dt><dd>' + (fq ? fq.toFixed(2) : 'n/a') + '<span class="hint ' + (fq >= 2.5 ? 'warn' : 'good') + '">' + (fq >= 2.5 ? 'High, fatigue risk' : 'Fine under 2.5') + '</span></dd></div><div><dt>Reach</dt><dd>' + int(c.reach) + '<span class="hint">People who saw it</span></dd></div>';
    if (a.video) h += '<div><dt>Hook rate</dt><dd>' + pct(hook, 0) + '<span class="hint ' + bench(hook, .3, .2) + '">Watched 3 seconds; 30%+ is strong</span></dd></div><div><dt>Hold rate</dt><dd>' + pct(hold, 0) + '<span class="hint ' + bench(hold, .25, .15) + '">Of those, watched 15 seconds</span></dd></div>';
    h += '</dl></div>';
  }
  var rows = ['today', 'yest', 'wtd', 'mtd', '7d', '14d', 'all'].map(function (w) {
    var x = ADS.filter(function (q) { return q.w === w && q.ad === a.ad && q.brand === a.brand; })[0];
    return '<tr><td' + (w === R.id ? ' class="cur"' : '') + '>' + WLABEL[w] + '</td>' + (x ? '<td class="n">' + money(x.spend) + '</td><td class="n">' + int(x.purchases) + '</td><td class="n">' + (x.purchases ? xx(x.revenue / x.spend) : '—') + '</td>' : '<td class="n na" colspan="3">no spend</td>') + '</tr>';
  }).join('');
  h += '<div><h4>Across date ranges</h4><div class="card twrap"><table><thead><tr><th>Range</th><th class="n">Spend</th><th class="n">Orders</th><th class="n">ROAS</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
  h += '<div class="links" style="padding:0"><a href="' + LINKS[b.id].ads + '" target="_blank" rel="noopener">' + ic('ext') + 'Open Ads Manager</a><a href="' + LINKS[b.id].lib + '" target="_blank" rel="noopener">' + ic('ext') + 'Meta Ad Library</a></div>';
  openDrawer('ads', 'Ad report', h);
}

/* ---------- insights ---------- */
function drawInsights(R, cur, prv) {
  var I = [];
  if (cur.spend > 0) I.push({ t: 'Ad efficiency', c: cur.mer >= 2 ? '' : cur.mer >= 1 ? 'warn' : 'bad', h: 'Ads return <b>' + xx(cur.mer) + '</b> in Shopify sales: ' + money(cur.shs) + ' in sales against ' + money(cur.spend) + ' of Meta spend.' + (cur.mer < 1 ? ' The stores took in less than the ads cost.' : '') });
  if (prv && prv.sales) { var ch = (cur.sales - prv.sales) / Math.abs(prv.sales); I.push({ t: 'Sales trend', c: ch >= 0 ? '' : 'bad', h: 'Sales are <b>' + (ch >= 0 ? 'up ' : 'down ') + Math.abs(ch * 100).toFixed(0) + '%</b> ' + R.cl + ' (' + money(cur.sales) + ' vs ' + money(prv.sales) + ').' }); }
  var bs = BRANDS.filter(function (b) { return st.brands.indexOf(b.id) >= 0; }).map(function (b) { return { b: b, o: agg(R.s, R.e, b.name) }; });
  if (bs.length > 1 && cur.sales > 0) { var top = bs.slice().sort(function (a, b) { return b.o.sales - a.o.sales; })[0]; I.push({ t: 'Top brand', c: '', h: '<b>' + top.b.name + '</b> brought in ' + money(top.o.sales) + ', ' + pct(top.o.sales / cur.sales, 0) + ' of all store sales in this range.' }); }
  bs.forEach(function (x) { if (x.o.spend > 25 && x.o.sho === 0) I.push({ t: 'Spend with no store orders', c: 'bad', h: '<b>' + x.b.name + '</b> spent ' + money(x.o.spend) + ' on Meta with <b>no Shopify orders</b> in this range.' }); });
  var C = camps(R).filter(function (c) { return c.p > 0; }).sort(function (a, b) { return b.v / b.spend - a.v / a.spend; });
  if (C.length) I.push({ t: 'Best campaign', c: '', h: '<b>' + esc(C[0].name) + '</b> returns ' + xx(C[0].v / C[0].spend) + ' with ' + int(C[0].p) + ' purchases on ' + money(C[0].spend) + '.' });
  var A = adsFor(R);
  var best = A.filter(function (a) { return a.purchases >= 2 && a.roas >= 1; }).sort(function (a, b) { return b.roas - a.roas; })[0];
  if (best) I.push({ t: 'Best ad', c: '', h: '<b>' + esc(best.ad) + '</b> (' + best.brand + ') returns ' + xx(best.roas) + ' from ' + int(best.purchases) + ' purchases.' });
  var z = A.filter(function (a) { return !a.purchases; }).sort(function (a, b) { return b.spend - a.spend; });
  if (z.length && z[0].spend >= 20) I.push({ t: 'No purchases yet', c: 'warn', h: '<b>' + esc(z[0].ad) + '</b> has spent ' + money(z[0].spend) + ' with no purchases.' + (z.length > 1 ? ' ' + (z.length - 1) + ' more ads are in the same spot, ' + money(z.slice(1).reduce(function (t, a) { return t + a.spend; }, 0)) + ' between them.' : '') });
  if (cur.carts > 0 && cur.chk / cur.carts < 0.5) I.push({ t: 'Checkout drop-off', c: 'warn', h: 'Only <b>' + pct(cur.chk / cur.carts, 0) + '</b> of carts reached checkout. Shipping cost or checkout steps may be losing buyers.' });
  I = I.concat(opsInsights(R));
  if (R.e > AMZ_LAST && on('Galley Stone')) I.push({ t: 'Amazon lag', c: 'warn', h: 'Amazon has reported through <b>' + md(AMZ_LAST) + '</b>. Days after that will fill in on the next update.' });
  document.getElementById('insights').innerHTML = I.length ? I.map(function (q) { return '<div class="in ' + q.c + '"><span class="ib">' + ic(q.c ? 'alert' : 'trend') + '</span><div><div class="it">' + q.t + '</div>' + q.h + '</div></div>'; }).join('') : '<p class="empty">Nothing notable in this range.</p>';
}

/* ---------- links ---------- */
var LIB = function (q) { return 'https://www.facebook.com/ads/library/?active_status=all&ad_type=all&country=US&search_type=keyword_unordered&q=' + encodeURIComponent(q); };
var LINKS = {
  plp: { site: 'https://phonelockpro.com', host: 'phonelockpro.com', admin: 'https://admin.shopify.com/store/0zhmjf-fw', ig: 'https://www.instagram.com/phonelockpro/', igh: '@phonelockpro', ads: 'https://adsmanager.facebook.com/adsmanager/manage/ads?act=3874181849483316&business_id=567999109318642', lib: LIB('PhoneLock Pro') },
  ec: { site: 'https://essentialcooler.com', host: 'essentialcooler.com', admin: 'https://admin.shopify.com/store/tryessentialcooler', ig: 'https://www.instagram.com/essentialcooler/', igh: '@essentialcooler', ads: 'https://adsmanager.facebook.com/adsmanager/manage/ads?act=1150643166696752&business_id=603095722419239', lib: LIB('Essential Cooler') },
  gs: { site: 'https://galleystone.com', host: 'galleystone.com', admin: 'https://admin.shopify.com/store/galleystone', ig: 'https://www.instagram.com/galleystoneco/', igh: '@galleystoneco', ads: 'https://adsmanager.facebook.com/adsmanager/manage/ads?act=1121973330602256&business_id=603095722419239', lib: LIB('GalleyStone'), amz: 'https://sellercentral.amazon.com/business-reports' }
};
var OPS = D.ops || {};
function ago(s) {
  if (!s) return 'n/a';
  var d = new Date(s.length === 16 ? s + ':00-05:00' : s), now = new Date(D.pulled_at), h = (now - d) / 36e5;
  if (h < 1) return Math.max(1, Math.round(h * 60)) + ' min ago';
  if (h < 36) return Math.round(h) + 'h ago';
  return Math.round(h / 24) + ' days ago';
}

/* ---------- pages ---------- */
var VIEWS = [['overview', 'Overview', 'overview'], ['brands', 'Brands', 'brands'], ['ads', 'Ads', 'ads'], ['campaigns', 'Campaigns', 'camps'], ['products', 'Stock', 'products'], ['orders', 'Orders', 'orders'], ['traffic', 'Traffic', 'traffic'], ['history', 'History', 'history'], ['links', 'Links', 'links']];
var MAIN_M = ['overview', 'brands', 'ads', 'products'];
var VIEW = 'overview';
function viewFromHash() { var h = (location.hash || '').slice(1); return VIEWS.some(function (v) { return v[0] === h; }) ? h : 'overview'; }
function drawNav() {
  var waiting = BRANDS.reduce(function (t, b) { return t + (on(b.name) && OPS[b.name] && OPS[b.name].orders ? OPS[b.name].orders.open : 0); }, 0);
  var adsN = ADS.filter(function (a) { return a.w === AWIN[st.range] && on(a.brand) && a.spend >= 1; }).length;
  var cnt = function (id) { return id === 'ads' ? '<span class="cnt">' + adsN + '</span>' : id === 'orders' && waiting ? '<span class="cnt warn">' + waiting + '</span>' : ''; };
  var TOP = ['overview', 'brands', 'ads', 'products', 'orders'], rest = VIEWS.filter(function (v) { return TOP.indexOf(v[0]) < 0; }), inRest = rest.some(function (v) { return v[0] === VIEW; });
  var wasOpen = document.querySelector('.more.open');
  document.getElementById('tabs').innerHTML = VIEWS.filter(function (v) { return TOP.indexOf(v[0]) >= 0; }).map(function (v) { return '<a class="tab" href="#' + v[0] + '"' + (VIEW === v[0] ? ' aria-current="page"' : '') + '>' + ic(v[2]) + v[1] + '</a>'; }).join('') +
    '<div class="more' + (wasOpen ? ' open' : '') + '"><button class="tab" type="button" id="moretab" aria-haspopup="true" aria-expanded="' + (!!wasOpen) + '"' + (inRest ? ' aria-current="page"' : '') + '>' + ic('more') + (inRest ? rest.filter(function (v) { return v[0] === VIEW; })[0][1] : 'More') + '</button><div class="menu" role="menu">' +
    rest.map(function (v) { return '<a role="menuitem" href="#' + v[0] + '"' + (VIEW === v[0] ? ' aria-current="page"' : '') + '>' + ic(v[2]) + v[1] + cnt(v[0]) + '</a>'; }).join('') + '</div></div>';
  var inMore = MAIN_M.indexOf(VIEW) < 0;
  document.getElementById('mbar').innerHTML = MAIN_M.map(function (id) { var v = VIEWS.filter(function (x) { return x[0] === id; })[0]; return '<a href="#' + id + '"' + (VIEW === id ? ' aria-current="page"' : '') + '>' + ic(v[2], 'l') + v[1] + '</a>'; }).join('') + '<button type="button" id="morebtn"' + (inMore ? ' aria-current="page"' : '') + '>' + ic('more', 'l') + 'More</button>';
  document.getElementById('sheetin').innerHTML = VIEWS.filter(function (v) { return MAIN_M.indexOf(v[0]) < 0; }).map(function (v) { return '<a href="#' + v[0] + '">' + ic(v[2]) + v[1] + cnt(v[0]) + '</a>'; }).join('');
}
function showView(id, keepScroll) {
  VIEW = id;
  document.querySelectorAll('.view').forEach(function (v) { v.classList.toggle('on', v.id === 'v-' + id); });
  document.body.classList.remove('sheet-open'); document.body.classList.remove('drawer-open');
  if (!keepScroll) window.scrollTo(0, 0);
  render();
}
window.addEventListener('hashchange', function () { var v = viewFromHash(); if (v !== VIEW) showView(v); });
document.getElementById('tabs').addEventListener('click', function (e) {
  var m = e.target.closest('#moretab'); var box = document.querySelector('.more');
  if (m) { box.classList.toggle('open'); m.setAttribute('aria-expanded', box.classList.contains('open')); return; }
  if (e.target.closest('.menu a') && box) box.classList.remove('open');
});
document.addEventListener('click', function (e) { var box = document.querySelector('.more.open'); if (box && !e.target.closest('.more')) box.classList.remove('open'); });
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var box = document.querySelector('.more.open'); if (box) box.classList.remove('open'); } });
document.getElementById('mbar').addEventListener('click', function (e) { if (e.target.closest('#morebtn')) document.body.classList.add('sheet-open'); });
document.getElementById('sheetin').addEventListener('click', function () { document.body.classList.remove('sheet-open'); });

/* ---------- search ---------- */
var jin = document.getElementById('jump'), jres = document.getElementById('jres'), srch = document.getElementById('srch'), jsel = 0, jitems = [];
function jsearch() {
  var q = jin.value.trim().toLowerCase(); if (!q) { jres.style.display = 'none'; return; }
  var items = VIEWS.filter(function (v) { return v[1].toLowerCase().indexOf(q) >= 0; }).map(function (v) { return { i: v[2], t: v[1], s: 'Page', go: function () { location.hash = v[0]; } }; });
  KDEF.forEach(function (k) { if (k.label.toLowerCase().indexOf(q) >= 0) items.push({ i: k.icon, t: k.label, s: 'Metric details', go: function () { openMetric(k.k); } }); });
  BRANDS.forEach(function (b) { if (b.name.toLowerCase().indexOf(q) >= 0) items.push({ i: 'brands', t: b.name, s: 'Brand details', go: function () { openBrand(b.id); } }); });
  var seen = {};
  ADS.filter(function (a) { return a.w === 'all' && a.ad.toLowerCase().indexOf(q) >= 0; }).forEach(function (a) { if (seen[a.ad]) return; seen[a.ad] = 1; items.push({ i: 'image', t: a.ad, s: 'Ad, ' + a.brand, go: function () { st.range = 'all'; if (!on(a.brand)) st.brands = BRANDS.map(function (x) { return x.id; }); if (VIEW !== 'ads') location.hash = 'ads'; else render(); var hit = adsFor(rangeOf('all')).filter(function (x) { return x.ad === a.ad && x.brand === a.brand; })[0]; if (hit) openAd(hit); } }); });
  jitems = items.slice(0, 12); jsel = 0;
  jres.innerHTML = jitems.length ? jitems.map(function (it, i) { return '<button type="button" data-j="' + i + '" class="' + (i ? '' : 'on') + '">' + ic(it.i) + '<span>' + esc(it.t) + '<small>' + it.s + '</small></span></button>'; }).join('') : '<button type="button" disabled><span>No match<small>Try a brand, a page, a metric or part of an ad name</small></span></button>';
  jres.style.display = 'block';
}
function jgo(i) { var it = jitems[i]; if (!it) return; jin.value = ''; jres.style.display = 'none'; srch.classList.remove('open'); jin.blur(); it.go(); }
jin.addEventListener('input', jsearch);
jin.addEventListener('keydown', function (e) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); jsel = Math.max(0, Math.min(jitems.length - 1, jsel + (e.key === 'ArrowDown' ? 1 : -1))); jres.querySelectorAll('button').forEach(function (b, i) { b.classList.toggle('on', i === jsel); }); }
  else if (e.key === 'Enter') { e.preventDefault(); jgo(jsel); } else if (e.key === 'Escape') { jin.value = ''; jres.style.display = 'none'; jin.blur(); }
});
jres.addEventListener('mousedown', function (e) { var b = e.target.closest('button[data-j]'); if (b) { e.preventDefault(); jgo(+b.dataset.j); } });
jin.addEventListener('blur', function () { setTimeout(function () { jres.style.display = 'none'; if (!jin.value) srch.classList.remove('open'); }, 150); });
srch.addEventListener('click', function () { srch.classList.add('open'); jin.focus(); });
document.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); srch.classList.add('open'); jin.focus(); } });

/* ---------- brand cards ---------- */
function bestImg(bn) { var a = ADS.filter(function (x) { return x.w === 'all' && x.brand === bn && IMG[x.ad]; }).sort(function (p, q) { return q.spend - p.spend; })[0]; return a ? IMG[a.ad] : null; }
/* ---------- products ---------- */
function shortT(t) { t = t.split(' - ')[0].split(' \u2013 ')[0]; return t.length > 44 ? t.slice(0, 42) + '\u2026' : t; }
function drawProducts() {
  var rows = [];
  BRANDS.forEach(function (b) {
    if (!on(b.name) || !OPS[b.name]) return; var op = OPS[b.name], seen = {};
    (op.products || []).forEach(function (p) { if (!p[0] || p[0] === 'None') return; seen[p[0]] = 1; rows.push({ b: b, t: p[0], u: p[1], s: p[2], u14: (op.pace14 || {})[p[0]] || 0, stock: (op.stock || {})[p[0]] }); });
    Object.keys(op.stock || {}).forEach(function (t) { if (!seen[t]) rows.push({ b: b, t: t, u: 0, s: 0, u14: 0, stock: op.stock[t] }); });
  });
  var h = '<thead><tr><th>Product</th><th class="n">Sold since Nov 15</th><th class="n">Sales</th><th class="n">Last 14 days</th><th class="n">In stock</th><th class="n">Days of cover</th><th>Status</th></tr></thead><tbody>';
  rows.forEach(function (r) {
    var pace = r.u14 / 14, cover = r.stock != null && pace > 0 ? Math.max(0, r.stock) / pace : null, tag;
    if (r.stock != null && r.stock <= 0 && r.u14 > 0) tag = '<span class="tag bad">' + (r.stock < 0 ? 'Oversold by ' + Math.abs(r.stock) : 'Out of stock, still selling') + '</span>';
    else if (r.stock != null && r.stock <= 0) tag = '<span class="tag warn">Out of stock</span>';
    else if (cover != null && cover < 21) tag = '<span class="tag warn">Under 3 weeks left</span>';
    else if (r.u14 === 0) tag = '<span class="tag">No recent sales</span>';
    else tag = '<span class="tag">Healthy</span>';
    h += '<tr><td><span class="sw"><i style="background:' + r.b.c + '"></i>' + esc(shortT(r.t)) + '</span><small>' + r.b.name + '</small></td><td class="n">' + int(r.u) + '</td><td class="n">' + money(r.s) + '</td><td class="n">' + int(r.u14) + '<small>' + pace.toFixed(1) + ' a day</small></td><td class="n">' + (r.stock == null ? 'n/a' : int(r.stock)) + '</td><td class="n">' + (cover == null ? (r.stock != null && r.stock <= 0 && r.u14 > 0 ? '0' : '—') : Math.round(cover)) + '</td><td>' + tag + '</td></tr>';
  });
  document.getElementById('ptable').innerHTML = h + '</tbody>';
}

/* ---------- orders ---------- */
/* ---------- traffic ---------- */
function drawTraffic() {
  var tot = {}, by = [];
  BRANDS.forEach(function (b) { if (!on(b.name) || !OPS[b.name]) return; (OPS[b.name].traffic || []).forEach(function (r) { var k = (r[0] || 'unknown').toLowerCase(); if (k === 'none') k = 'unknown'; var t = tot[k] || (tot[k] = { s: 0, o: 0, br: {} }); t.s += r[1]; t.o += r[2]; t.br[b.name] = (t.br[b.name] || 0) + r[1]; }); });
  var keys = Object.keys(tot).sort(function (a, b) { return tot[b].s - tot[a].s; }), all = keys.reduce(function (t, k) { return t + tot[k].s; }, 0), mx = keys.length ? tot[keys[0]].s : 1;
  var bs = BRANDS.filter(function (b) { return on(b.name); });
  var h = '<thead><tr><th>Source</th><th>Share of visits</th><th class="n">Sessions</th>' + (bs.length > 1 ? bs.map(function (b) { return '<th class="n">' + b.name + '</th>'; }).join('') : '') + '<th class="n">Orders</th><th class="n">Conversion</th></tr></thead><tbody>';
  keys.forEach(function (k) { var t = tot[k]; h += '<tr><td style="text-transform:capitalize">' + k + '</td><td><div class="bar2"><span style="width:' + (t.s / mx * 100).toFixed(1) + '%"></span></div><small>' + pct(t.s / all, 0) + '</small></td><td class="n">' + int(t.s) + '</td>' + (bs.length > 1 ? bs.map(function (b) { return '<td class="n">' + int(t.br[b.name] || 0) + '</td>'; }).join('') : '') + '<td class="n">' + int(t.o) + '</td><td class="n">' + pct(t.s ? t.o / t.s : null, 2) + '</td></tr>'; });
  document.getElementById('ttable').innerHTML = h + '</tbody>';
}

/* ---------- monthly history ---------- */
var MNAME = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function drawHistory() {
  var bs = BRANDS.filter(function (b) { return on(b.name) && OPS[b.name] && OPS[b.name].months; }), months = [];
  bs.forEach(function (b) { OPS[b.name].months.forEach(function (m) { if (months.indexOf(m[0]) < 0) months.push(m[0]); }); }); months.sort();
  function v(b, m, i) { var r = OPS[b.name].months.filter(function (x) { return x[0] === m; })[0]; return r ? +r[i] || 0 : 0; }
  var box = document.getElementById('c-hist'); box.innerHTML = '';
  var w = box.clientWidth || 600, hh = 220, ml = 50, mb = 24, iw = w - ml - 8, ih = hh - mb - 8, n = months.length || 1, bw = iw / n;
  var mx = nice(Math.max.apply(null, months.map(function (m) { return bs.reduce(function (t, b) { return t + v(b, m, 1); }, 0); }).concat([1])));
  var s = el('svg', { width: w, height: hh, viewBox: '0 0 ' + w + ' ' + hh }, box);
  for (var g = 0; g <= 4; g++) { var y = 8 + ih - ih * g / 4; el('line', { x1: ml, x2: ml + iw, y1: y, y2: y, stroke: '#E3E6EC' }, s); el('text', { x: ml - 6, y: y + 4, 'text-anchor': 'end' }, s).textContent = money(mx * g / 4, 0); }
  months.forEach(function (m, i) {
    var y0 = 8 + ih; bs.forEach(function (b) { var val = v(b, m, 1), h2 = Math.max(0, val) / mx * ih; y0 -= h2; el('rect', { x: ml + i * bw + bw * .18, y: y0, width: bw * .64, height: h2, fill: b.c }, s); });
    el('text', { x: ml + i * bw + bw / 2, y: hh - 6, 'text-anchor': 'middle' }, s).textContent = MNAME[+m.slice(5, 7) - 1];
  });
  document.getElementById('lg-hist').innerHTML = bs.map(function (b) { return '<span><i style="background:' + b.c + '"></i>' + b.name + '</span>'; }).join('');
  var h = '<thead><tr><th>Month</th>' + bs.map(function (b) { return '<th class="n">' + b.name + '</th>'; }).join('') + '<th class="n">Total</th><th class="n">Orders</th><th class="n">New customers</th></tr></thead><tbody>';
  months.slice().reverse().forEach(function (m) {
    var ts = bs.reduce(function (t, b) { return t + v(b, m, 1); }, 0), to = bs.reduce(function (t, b) { return t + v(b, m, 2); }, 0), tn = bs.reduce(function (t, b) { return t + v(b, m, 3); }, 0);
    h += '<tr><td>' + MNAME[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4) + (m === THROUGH.slice(0, 7) ? '<small>so far</small>' : '') + '</td>' + bs.map(function (b) { return '<td class="n">' + money(v(b, m, 1)) + '</td>'; }).join('') + '<td class="n"><b>' + money(ts) + '</b></td><td class="n">' + int(to) + '</td><td class="n">' + int(tn) + '</td></tr>';
  });
  document.getElementById('htable').innerHTML = h + '</tbody>';
}

/* ---------- launchpad ---------- */
/* ---------- extra insights ---------- */
function opsInsights(R) {
  var I = [];
  BRANDS.forEach(function (b) {
    if (!on(b.name) || !OPS[b.name]) return; var op = OPS[b.name];
    Object.keys(op.stock || {}).forEach(function (t) { var sk = op.stock[t], u = (op.pace14 || {})[t] || 0; if (sk <= 0 && u > 0) I.push({ t: 'Stock', c: 'bad', h: '<b>' + esc(t.split(' - ')[0].split(' – ')[0]) + '</b> shows ' + (sk < 0 ? int(sk) + ' units (oversold)' : 'zero stock') + ' but sold ' + int(u) + ' in the last 14 days.' }); });
    if (op.orders && op.orders.open >= 10) I.push({ t: 'Shipping backlog', c: 'warn', h: '<b>' + b.name + '</b> has <b>' + op.orders.open + ' orders</b> waiting to ship' + (op.orders.oldest_open ? ', the oldest from ' + md(op.orders.oldest_open.slice(0, 10)) : '') + '.' });
    var liveN = CR.filter(function (c) { return c.brand === b.name && c.w === 'all' && isLive(c.status); }).length;
    if (CR.some(function (c) { return c.brand === b.name; }) && !liveN) I.push({ t: 'No ads running', c: 'warn', h: 'Every <b>' + b.name + '</b> ad is off right now, so new Meta-driven sales will slow down.' });
  });
  return I;
}

/* ---------- icons ---------- */
function ic(name, cls) { return '<svg class="ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + ((window.ICONS || {})[name] || '') + '</svg>'; }
function fillIcons(root) { (root || document).querySelectorAll('svg[data-i]').forEach(function (s) { s.innerHTML = (window.ICONS || {})[s.dataset.i] || ''; s.setAttribute('aria-hidden', 'true'); s.removeAttribute('data-i'); }); }
fillIcons();

/* ---------- KPI definitions ---------- */
var KDEF = [
  { k: 'sales', label: 'Sales', icon: 'sales', add: true, f: function (v) { return money(v); }, g: function (o) { return o.sales; },
    sub: function (o, R) { return 'Shopify ' + money(o.shs) + (on('Galley Stone') ? ', Amazon ' + (R.s > AMZ_LAST ? 'not in yet' : money(o.ams)) : ''); },
    what: 'Everything customers paid across the stores, after discounts and returns. Shopify plus Amazon where Amazon has reported.',
    act: 'If sales grow faster than ad spend, the ads are paying off. If sales fall while spend holds, check MER and the ads that stopped selling.' },
  { k: 'orders', label: 'Orders', icon: 'cart', add: true, f: int, g: function (o) { return o.orders; },
    sub: function (o) { return int(o.newc) + ' new Shopify customers'; },
    what: 'Completed checkouts across Shopify and Amazon. One order can hold several items.',
    act: 'Compare with sessions: more visits but flat orders points to the store or the offer, not the ads.' },
  { k: 'aov', label: 'Average order', icon: 'receipt', f: function (v) { return money(v); }, g: function (o) { return o.aov; },
    sub: function (o) { return money(o.disc) + ' in Shopify discounts'; },
    what: 'Sales divided by orders.',
    act: 'Bundles like the 2-pack push it up. If it drops, check whether discounts are giving too much away.' },
  { k: 'spend', label: 'Meta ad spend', icon: 'spend', add: true, neutral: true, f: function (v) { return money(v); }, g: function (o) { return o.spend; },
    sub: function (o) { return int(o.impr) + ' impressions, ' + int(o.clicks) + ' clicks'; },
    what: 'What Meta charged to show the ads. This is the cost side of MER and ROAS.',
    act: 'More spend is fine only if MER holds steady. Raise budget on ads marked Scale; cut ads marked Fix or Leave off.' },
  { k: 'mer', label: 'MER', icon: 'gauge', f: xx, g: function (o) { return o.mer; },
    sub: function (o) { return o.mer == null ? 'No ad spend in range' : '$1 of ads brought ' + money(o.mer) + ' in Shopify sales'; },
    what: 'Shopify sales divided by Meta ad spend. It counts every store sale, so it is the most honest test of whether ads pay.',
    act: 'Above 2.0x is healthy for most stores. Between 1.0x and 2.0x the ads pay for themselves with thin margin. Under 1.0x the store took in less than the ads cost: cut the weakest ads first.' },
  { k: 'roas', label: 'Meta ROAS', icon: 'trend', f: xx, g: function (o) { return o.roas; },
    sub: function (o) { return int(o.mp) + ' purchases claimed by Meta'; },
    what: 'Sales Meta credits to its own ads, per $1 spent. Meta can count sales that would have happened anyway.',
    act: 'Use it to compare one campaign or ad against another. Trust MER for the overall picture.' },
  { k: 'sess', label: 'Store sessions', icon: 'eye', add: true, f: int, g: function (o) { return o.sess; },
    sub: function (o) { return int(o.carts) + ' carts, ' + int(o.chk) + ' reached checkout'; },
    what: 'Visits to the Shopify stores from any source.',
    act: 'Many carts but few checkouts points to shipping cost or checkout friction. See the Traffic page for where visits come from.' },
  { k: 'cr', label: 'Conversion rate', icon: 'percent', f: function (v) { return pct(v, 2); }, g: function (o) { return o.cr; },
    sub: function (o) { return 'Cost per order ' + money(o.cpo); },
    what: 'Shopify orders divided by sessions. Cost per order is Meta spend per Shopify order.',
    act: 'If traffic rises but this falls, the landing page or price is the problem, not the ads. Compare cost per order with the profit on one order.' }
];
var KBY = {}; KDEF.forEach(function (q) { KBY[q.k] = q; });

function delta(cur, prev, goodUp) {
  if (prev == null || cur == null) return '<span class="dl flat">n/a</span>';
  if (prev === 0) return cur === 0 ? '<span class="dl flat">no change</span>' : '<span class="dl flat">new</span>';
  var ch = (cur - prev) / Math.abs(prev), up = ch > 0.005, dn = ch < -0.005;
  var good = goodUp === false ? dn : up, cls = (!up && !dn) || goodUp === null ? 'flat' : (good ? 'up' : 'down');
  return '<span class="dl ' + cls + '">' + ic(up ? 'up' : dn ? 'down' : 'flat') + Math.abs(ch * 100).toFixed(0) + '%</span>';
}
function drawHeader(R, cur) {
  var p = D.pulled_at, hh = +p.slice(11, 13), mm = p.slice(14, 16);
  var tm = ((hh % 12) || 12) + ':' + mm + (hh >= 12 ? ' PM' : ' AM');
  document.getElementById('sync').innerHTML = 'Data through ' + wmd(THROUGH) + ', pulled ' + tm + ' ET';
  var names = st.brands.length === BRANDS.length ? 'All three brands' : st.brands.map(function (id) { return BRANDS.filter(function (b) { return b.id === id; })[0].name; }).join(' and ');
  document.getElementById('eyebrow').innerHTML = '<b>' + names + '</b>, ' + span(R.s, R.e) + (R.cmp ? ', compared with ' + span(R.cmp[0], R.cmp[1]) : '');
  document.getElementById('h1').innerHTML = money(cur.sales) + ' in store sales from ' + int(cur.orders) + ' order' + (cur.orders === 1 ? '' : 's') + '.';
  var l = cur.spend ? 'Meta ads cost ' + money(cur.spend) + '. Every $1 of ads came back as ' + money(cur.mer) + ' in Shopify sales.' : 'No Meta ad spend in this range.';
  if (R.e > AMZ_LAST && on('Galley Stone')) l += ' Amazon has reported through ' + md(AMZ_LAST) + ' so far.';
  document.getElementById('lede').textContent = l;
}
function drawKpis(R, cur, prv) {
  document.getElementById('kpis').innerHTML = KDEF.map(function (q, i) {
    return '<button class="kpi" type="button" data-k="' + q.k + '" aria-label="' + q.label + ' details"><div class="top"><span>' + ic(q.icon) + q.label + '</span>' + ic('chev', 's go') + '</div><div class="v">' + q.f(q.g(cur)) + '</div><div class="d">' + delta(q.g(cur), prv && q.g(prv), q.neutral ? null : true) + '<span>' + (R.cmp ? R.cl : (R.id === 'all' ? 'whole period' : 'no earlier data')) + '</span></div><div class="s">' + q.sub(cur, R) + '</div><div class="sp" id="sp' + i + '"></div></button>';
  }).join('');
  KDEF.forEach(function (q, i) { spark(document.getElementById('sp' + i), daily(q.g), R, q.k === 'spend' ? SPEND_C : '#2E44E8'); });
}
document.getElementById('kpis').addEventListener('click', function (e) { var b = e.target.closest('.kpi'); if (b) openMetric(b.dataset.k); });

/* ---------- drawer ---------- */
var lastFocus = null;
function openDrawer(icon, title, html, after) {
  lastFocus = document.activeElement;
  document.getElementById('dtitle').innerHTML = '<span class="ib">' + ic(icon) + '</span><span>' + title + '</span>';
  var body = document.getElementById('dbody'); body.innerHTML = html; body.scrollTop = 0;
  document.body.classList.remove('sheet-open'); document.body.classList.add('drawer-open');
  if (after) requestAnimationFrame(function () { after(body); });
  setTimeout(function () { document.getElementById('dclose').focus(); }, 60);
}
function closeDrawer() { document.body.classList.remove('drawer-open'); if (lastFocus && lastFocus.focus) lastFocus.focus(); }
document.getElementById('dclose').addEventListener('click', closeDrawer);
document.getElementById('scrim').addEventListener('click', function () { closeDrawer(); document.body.classList.remove('sheet-open'); });
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (document.body.classList.contains('drawer-open')) closeDrawer(); document.body.classList.remove('sheet-open'); } });
function dchart(box, cfg) { cfg.lg = cfg.lg || 'dlg'; chart(box, cfg); }

function openMetric(k) {
  var q = KBY[k], R = rangeOf(st.range), cur = agg(R.s, R.e), prv = R.cmp ? agg(R.cmp[0], R.cmp[1]) : null;
  var bs = BRANDS.filter(function (b) { return on(b.name); });
  var rows = bs.map(function (b) { var o = agg(R.s, R.e, b.name), p = R.cmp ? agg(R.cmp[0], R.cmp[1], b.name) : null; return { b: b, v: q.g(o), p: p && q.g(p) }; });
  var tot = q.g(cur);
  var h = '<div><div class="dbig">' + q.f(tot) + '</div><div class="dcmp">' + delta(tot, prv && q.g(prv), q.neutral ? null : true) + '<span>' + (prv ? R.cl + ' (' + q.f(q.g(prv)) + ')' : WLABEL[R.id]) + '</span></div></div>';
  h += '<div><h4>Every day since Nov 15</h4><div class="legend" id="dlg"></div><div class="chart" id="dch"></div></div>';
  h += '<div><h4>By brand, ' + WLABEL[R.id].toLowerCase() + '</h4><div class="card twrap"><table><thead><tr><th>Brand</th><th class="n">' + q.label + '</th>' + (q.add ? '<th class="n">Share</th>' : '') + '<th class="n">Change</th></tr></thead><tbody>' +
    rows.map(function (r) { return '<tr class="click" data-brand="' + r.b.id + '"><td><span class="sw"><i style="background:' + r.b.c + '"></i>' + r.b.name + '</span></td><td class="n">' + q.f(r.v) + '</td>' + (q.add ? '<td class="n">' + (tot ? pct((r.v || 0) / tot, 0) : 'n/a') + '</td>' : '') + '<td class="n">' + delta(r.v, R.cmp ? r.p : null, q.neutral ? null : true) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
  if (k === 'sales') h += '<div><h4>By channel</h4><dl class="dgrid"><div><dt>Shopify</dt><dd>' + money(cur.shs) + '</dd></div><div><dt>Amazon' + (R.e > AMZ_LAST ? ' (through ' + md(AMZ_LAST) + ')' : '') + '</dt><dd>' + money(cur.ams) + '</dd></div></dl></div>';
  if (R.s !== R.e) {
    var ds = DAYS.filter(function (d) { return inR(d, R.s, R.e); }).map(function (d) { return { d: d, v: q.g(dayAll(d)) }; }).filter(function (x) { return x.v != null; });
    if (ds.length > 1) { var hi = ds.slice().sort(function (a, b) { return b.v - a.v; }); h += '<div><h4>Best and weakest day in range</h4><dl class="dgrid"><div><dt>' + wmd(hi[0].d) + '</dt><dd>' + q.f(hi[0].v) + '</dd></div><div><dt>' + wmd(hi[hi.length - 1].d) + '</dt><dd>' + q.f(hi[hi.length - 1].v) + '</dd></div></dl></div>'; }
  }
  h += '<div class="note">' + ic('info') + '<div><p><b>What it means.</b> ' + q.what + '</p><p><b>How to act.</b> ' + q.act + '</p></div></div>';
  openDrawer(q.icon, q.label, h, function (body) {
    var box = body.querySelector('#dch');
    if (q.add) dchart(box, { R: R, fmt: k === 'sales' || k === 'spend' ? function (v) { return money(v, 0); } : function (v) { return int(v); },
      stacks: bs.map(function (b) { return { c: k === 'spend' ? b.c : b.c, f: function (d) { return q.g(dayB(d, b.name)); } }; }),
      legend: bs.map(function (b) { return { c: b.c, t: b.name }; }),
      tip: function (d) { return q.label + ' ' + q.f(q.g(dayAll(d))) + bs.map(function (b) { return '\n  ' + b.name + ' ' + q.f(q.g(dayB(d, b.name))); }).join(''); } });
    else dchart(box, { R: R, fmt: k === 'cr' ? function (v) { return pct(v, 1); } : k === 'aov' ? function (v) { return money(v, 0); } : function (v) { return (Math.round(v * 100) / 100) + 'x'; }, ref: (k === 'mer' || k === 'roas') ? 1 : null,
      lines: [{ c: '#0B1220', f: function (d) { return q.g(dayAll(d)); } }].concat(bs.length > 1 ? bs.map(function (b) { return { c: b.c, dash: true, f: function (d) { return q.g(dayB(d, b.name)); } }; }) : []),
      legend: [{ c: '#0B1220', t: bs.length > 1 ? 'All selected brands' : bs[0].name, line: true }].concat(bs.length > 1 ? bs.map(function (b) { return { c: b.c, t: b.name, line: true }; }) : []),
      tip: function (d) { return q.label + ' ' + q.f(q.g(dayAll(d))) + (bs.length > 1 ? bs.map(function (b) { return '\n  ' + b.name + ' ' + q.f(q.g(dayB(d, b.name))); }).join('') : ''); } });
    body.querySelectorAll('tr[data-brand]').forEach(function (tr) { tr.addEventListener('click', function () { openBrand(tr.dataset.brand); }); });
  });
}

function openBrand(id) {
  var b = BRANDS.filter(function (x) { return x.id === id; })[0], R = rangeOf(st.range), o = agg(R.s, R.e, b.name), p = R.cmp ? agg(R.cmp[0], R.cmp[1], b.name) : null, op = OPS[b.name] || {}, ord = op.orders || {};
  var cell = function (q) { return '<div><dt>' + q.label + '</dt><dd>' + q.f(q.g(o)) + ' ' + (p ? delta(q.g(o), q.g(p), q.neutral ? null : true) : '') + '</dd></div>'; };
  var h = '<div><div class="dcmp" style="margin:0 0 6px">' + WLABEL[R.id] + (R.cmp ? ', compared with ' + span(R.cmp[0], R.cmp[1]) : '') + '</div><dl class="dgrid">' + KDEF.map(cell).join('') + '</dl></div>';
  h += '<div><h4>Sales and ad spend by day</h4><div class="legend" id="dlg"></div><div class="chart" id="dch"></div></div>';
  var ads = ADS.filter(function (a) { return a.w === AWIN[R.id] && a.brand === b.name && a.spend >= 1; }).sort(function (x, y) { return y.spend - x.spend; }).slice(0, 5);
  if (ads.length) h += '<div><h4>Top ads by spend</h4><div class="card twrap"><table><tbody>' + ads.map(function (a) { var r = a.spend ? a.revenue / a.spend : 0, im = a.img || IMG[a.ad]; return '<tr class="click" data-ad="' + esc(a.ad) + '"><td><span class="sw">' + (im ? '<img src="' + im + '" alt="" style="width:36px;height:44px;object-fit:cover;object-position:top;border-radius:6px">' : '') + '<span style="white-space:normal;max-width:220px;display:block">' + esc(a.ad) + '<small>' + money(a.spend) + ' spent</small></span></span></td><td class="n">' + (a.purchases ? '<span class="tag' + (r >= 2 ? '' : r >= 1 ? ' warn' : ' bad') + '">' + xx(r) + '</span>' : '<span class="tag bad">no sales</span>') + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
  var best = (op.products || []).filter(function (x) { return x[0] && x[0] !== 'None' && x[1] > 0; })[0];
  h += '<div><h4>Store</h4><dl class="dgrid"><div><dt>Waiting to ship</dt><dd>' + int(ord.open || 0) + '</dd></div><div><dt>Last order</dt><dd>' + (ord.last_no || 'n/a') + ' <span class="hint">' + ago(ord.last_at) + '</span></dd></div><div><dt>Best seller since Nov 15</dt><dd style="font-size:14px">' + (best ? esc(shortT(best[0])) + ' <span class="hint">' + int(best[1]) + ' sold</span>' : 'none yet') + '</dd></div><div><dt>New customers</dt><dd>' + int(o.newc) + '</dd></div>' + (b.id === 'gs' ? '<div><dt>Amazon sales</dt><dd>' + money(o.ams) + '</dd></div><div><dt>Amazon orders</dt><dd>' + int(o.amo) + '</dd></div>' : '') + '</dl></div>';
  h += '<div class="links" style="padding:0">' + linkRow(b.id) + '</div>';
  openDrawer('brands', b.name, h, function (body) {
    dchart(body.querySelector('#dch'), { R: R, fmt: function (v) { return money(v, 0); },
      stacks: [{ c: b.c, f: function (d) { return dayB(d, b.name).sales; } }], lines: [{ c: SPEND_C, dash: true, f: function (d) { return dayB(d, b.name).spend; } }],
      legend: [{ c: b.c, t: 'Sales' }, { c: SPEND_C, t: 'Meta ad spend', line: true }],
      tip: function (d) { var x = dayB(d, b.name); return 'Sales ' + money(x.sales) + ' (' + int(x.orders) + ' orders)\nAd spend ' + money(x.spend) + '\nMER ' + xx(x.mer); } });
    body.querySelectorAll('tr[data-ad]').forEach(function (tr) { tr.addEventListener('click', function () { var a = adsFor(R).filter(function (x) { return x.ad === tr.dataset.ad && x.brand === b.name; })[0]; if (a) openAd(a); }); });
  });
}

function openCamp(brand, name) {
  var R = rangeOf(st.range), b = BY_NAME[brand];
  var rows = META.filter(function (r) { return r.brand === brand && r.campaign === name; });
  var tot = function (a, z) { var x = rows.filter(function (r) { return inR(r.date, a, z); }); return { s: sum(x, 'spend'), p: sum(x, 'purchases'), v: sum(x, 'revenue'), i: sum(x, 'impressions'), c: sum(x, 'link_clicks') }; };
  var t = tot(R.s, R.e), all = tot(START, THROUGH), byDay = function (d) { return rows.filter(function (r) { return r.date === d; })[0] || null; };
  var h = '<div><div class="dcmp" style="margin:0 0 6px">' + b.name + ', ' + WLABEL[R.id].toLowerCase() + '</div><dl class="dgrid"><div><dt>Spend</dt><dd>' + money(t.s) + '</dd></div><div><dt>Purchases</dt><dd>' + int(t.p) + '</dd></div><div><dt>Meta sales</dt><dd>' + money(t.v) + '</dd></div><div><dt>ROAS</dt><dd>' + (t.s ? xx(t.v / t.s) : 'n/a') + '</dd></div><div><dt>Cost per purchase</dt><dd>' + (t.p ? money(t.s / t.p) : 'n/a') + '</dd></div><div><dt>CTR</dt><dd>' + pct(t.i ? t.c / t.i : null, 2) + '</dd></div></dl></div>';
  h += '<div><h4>Spend and ROAS by day</h4><div class="legend" id="dlg"></div><div class="chart" id="dch"></div></div>';
  h += '<div><h4>Day by day</h4><div class="card twrap"><table><thead><tr><th>Day</th><th class="n">Spend</th><th class="n">Purchases</th><th class="n">ROAS</th></tr></thead><tbody>' + DAYS.slice().reverse().map(function (d) { var r = byDay(d); if (!r || !r.spend) return ''; return '<tr><td' + (inR(d, R.s, R.e) ? ' class="cur"' : '') + '>' + wmd(d) + '</td><td class="n">' + money(r.spend) + '</td><td class="n">' + int(r.purchases) + '</td><td class="n">' + (r.purchases ? xx(r.revenue / r.spend) : '—') + '</td></tr>'; }).join('') + '<tr class="tot"><td>Since Nov 15</td><td class="n">' + money(all.s) + '</td><td class="n">' + int(all.p) + '</td><td class="n">' + (all.s ? xx(all.v / all.s) : 'n/a') + '</td></tr></tbody></table></div></div>';
  openDrawer('camps', esc(name), h, function (body) {
    dchart(body.querySelector('#dch'), { R: R, fmt: function (v) { return money(v, 0); }, right: true, rfmt: function (v) { return (Math.round(v * 10) / 10) + 'x'; },
      stacks: [{ c: b.c, f: function (d) { var r = byDay(d); return r ? r.spend : 0; } }], lines: [{ c: '#0B1220', right: true, f: function (d) { var r = byDay(d); return r && r.spend ? r.revenue / r.spend : null; } }],
      legend: [{ c: b.c, t: 'Spend (left)' }, { c: '#0B1220', t: 'ROAS (right)', line: true }],
      tip: function (d) { var r = byDay(d); return r ? 'Spend ' + money(r.spend) + '\nPurchases ' + int(r.purchases) + '\nROAS ' + (r.spend ? xx(r.revenue / r.spend) : 'n/a') : 'No spend'; } });
  });
}

function linkRow(id) {
  var L = LINKS[id], a = function (u, t) { return '<a href="' + u + '" target="_blank" rel="noopener">' + ic('ext') + t + '</a>'; };
  return a(L.admin, 'Shopify admin') + a(L.admin + '/orders', 'Orders') + a(L.ads, 'Ads Manager') + a(L.lib, 'Ad Library') + a(L.ig, L.igh) + (L.amz ? a(L.amz, 'Seller Central') : '');
}
function drawBrands(R) {
  document.getElementById('brands-sub').textContent = WLABEL[R.id] + ' for each store' + (R.cmp ? ', compared with ' + span(R.cmp[0], R.cmp[1]) : '') + '. Open a store for its full report.';
  var bs = BRANDS.filter(function (b) { return st.brands.indexOf(b.id) >= 0; });
  document.getElementById('bcards').innerHTML = bs.map(function (b) {
    var o = agg(R.s, R.e, b.name), p = R.cmp ? agg(R.cmp[0], R.cmp[1], b.name) : null, op = OPS[b.name] || {}, L = LINKS[b.id], img = bestImg(b.name), ord = op.orders || {};
    var best = (op.products || []).filter(function (x) { return x[0] && x[0] !== 'None' && x[1] > 0; })[0];
    var m = function (k, lab) { var q = KBY[k]; return '<button type="button" data-ob="' + b.id + '"><b>' + q.f(q.g(o)) + '</b><span>' + (lab || q.label) + '</span></button>'; };
    return '<article class="bc"><button class="hd" type="button" data-ob="' + b.id + '">' + (img ? '<img class="bhero" src="' + img + '" alt="" loading="lazy">' : '<div class="bhero"></div>') +
      '<div style="min-width:0"><div class="bn"><i style="background:' + b.c + '"></i>' + b.name + '</div><div class="bsub">' + delta(o.sales, p && p.sales) + '<span>' + (R.cmp ? 'sales ' + R.cl : L.host) + '</span></div></div></button>' +
      '<div class="grid">' + m('sales') + m('orders') + m('aov', 'Avg order') + m('spend', 'Meta spend') + m('mer') + m('cr', 'Conversion') + '</div>' +
      '<div class="mini" data-mini="' + b.id + '"></div>' +
      '<ul class="facts"><li>' + ic('star', 's') + '<span>Best seller: <b>' + (best ? esc(shortT(best[0])) + '</b>, ' + int(best[1]) + ' sold since Nov 15' : 'none yet</b>') + '</span></li>' +
      '<li>' + ic('clock', 's') + '<span>Last order <b>' + (ord.last_no || 'n/a') + '</b> ' + ago(ord.last_at) + (ord.last_amt != null ? ', ' + money(ord.last_amt) : '') + '</span></li>' +
      '<li>' + ic('orders', 's') + '<span><b>' + int(ord.open || 0) + '</b> waiting to ship, <b>' + int(o.sess) + '</b> sessions</span></li></ul>' +
      '<div class="links">' + linkRow(b.id) + '</div></article>';
  }).join('');
  bs.forEach(function (b) { miniBars(document.querySelector('[data-mini="' + b.id + '"]'), b, R); });
}
document.getElementById('bcards').addEventListener('click', function (e) { var t = e.target.closest('[data-ob]'); if (t) openBrand(t.dataset.ob); });
function miniBars(box, b, R) {
  var w = (box.clientWidth - 40) || 300, h = 80, n = DAYS.length, bw = w / n, vals = DAYS.map(function (d) { return dayB(d, b.name).sales; }), mx = nice(Math.max.apply(null, vals.concat([1])));
  var s = el('svg', { width: w, height: h, viewBox: '0 0 ' + w + ' ' + h }, box), i0 = DAYS.indexOf(R.s), i1 = DAYS.indexOf(R.e);
  vals.forEach(function (v, i) { var hh = Math.max(0, v) / mx * (h - 18); el('rect', { x: i * bw + bw * .2, y: h - 16 - hh, width: bw * .6, height: Math.max(hh, v > 0 ? 1.5 : 0), rx: 2, fill: b.c, opacity: (i < i0 || i > i1) ? .3 : 1 }, s); });
  el('line', { x1: 0, x2: w, y1: h - 16, y2: h - 16, stroke: '#E3E6EC' }, s);
  el('text', { x: 0, y: h - 2 }, s).textContent = md(DAYS[0]);
  el('text', { x: w, y: h - 2, 'text-anchor': 'end' }, s).textContent = md(DAYS[n - 1]);
}
function drawOrders() {
  document.getElementById('opcards').innerHTML = BRANDS.filter(function (b) { return on(b.name); }).map(function (b) {
    var o = (OPS[b.name] || {}).orders || {}, old = o.oldest_open ? Math.floor((new Date(D.pulled_at) - new Date(o.oldest_open.length === 16 ? o.oldest_open + ':00-05:00' : o.oldest_open)) / 864e5) : null;
    var t = agg(THROUGH, THROUGH, b.name), col = o.open > 10 ? 'var(--bad)' : o.open ? 'var(--warn)' : 'var(--ok)';
    return '<div class="card op"><div class="sw"><i style="background:' + b.c + '"></i><h3>' + b.name + '</h3></div><div><div class="big" style="color:' + col + '">' + int(o.open || 0) + '</div><div class="sub">orders waiting to ship</div></div>' +
      '<dl><div><dt>Oldest open order</dt><dd>' + (old == null ? 'None' : old + ' day' + (old === 1 ? '' : 's') + ' old') + '</dd></div><div><dt>Last order</dt><dd>' + (o.last_no || 'n/a') + ', ' + ago(o.last_at) + '</dd></div><div><dt>Orders on ' + md(THROUGH) + '</dt><dd>' + int(t.sho) + '</dd></div></dl>' +
      '<a class="btn ghost" href="' + LINKS[b.id].admin + '/orders?fulfillment_status=unshipped" target="_blank" rel="noopener">' + ic('ext', 's') + 'Open unfulfilled orders</a></div>';
  }).join('');
}
function drawLaunchpad() {
  var a = function (u, t) { return '<a href="' + u + '" target="_blank" rel="noopener">' + ic('ext') + t + '</a>'; };
  document.getElementById('lp').innerHTML = BRANDS.map(function (b) {
    var L = LINKS[b.id];
    return '<div class="card"><h3><i style="background:' + b.c + '"></i>' + b.name + '</h3><div class="links">' + a(L.site, 'Storefront') + linkRow(b.id) + a(L.admin + '/products', 'Products') + a(L.admin + '/analytics', 'Shopify analytics') + '</div></div>';
  }).join('') + '<div class="card"><h3><i style="background:#0B1220"></i>Shared</h3><div class="links">' + a('https://business.facebook.com/', 'Meta Business Suite') + a('https://www.facebook.com/ads/library/', 'Meta Ad Library') + a('https://sellercentral.amazon.com/', 'Amazon Seller Central') + a('https://github.com/varun-s20/Carey-Growth', 'Dashboard code') + '</div></div>';
}

/* ---------- render ---------- */
function render() {
  memo = {};
  saveUrl(); drawControls();
  var R = rangeOf(st.range), cur = agg(R.s, R.e), prv = R.cmp ? agg(R.cmp[0], R.cmp[1]) : null;
  drawNav(); drawHeader(R, cur);
  var V = VIEW;
  if (V === 'overview') { drawKpis(R, cur, prv); drawInsights(R, cur, prv); drawTable(R); drawCharts(R); }
  else if (V === 'brands') drawBrands(R); else if (V === 'ads') drawAds(R); else if (V === 'campaigns') drawCamps(R);
  else if (V === 'products') drawProducts(); else if (V === 'orders') drawOrders(); else if (V === 'traffic') drawTraffic(); else if (V === 'history') drawHistory(); else if (V === 'links') drawLaunchpad();
}
var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(render, 150); });
showView(viewFromHash(), true);
})();
