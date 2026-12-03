(function () {
'use strict';
var D = window.CG;
var BRANDS = [
  { id: 'plp', name: 'PhoneLock Pro', c: '#173f2e' },
  { id: 'ec', name: 'Essential Cooler', c: '#c07a3a' },
  { id: 'gs', name: 'Galley Stone', c: '#5b7fa6' }
];
var BY_NAME = {}; BRANDS.forEach(function (b) { BY_NAME[b.name] = b; });
var RANGES = [
  { id: 'today', label: 'Today' }, { id: 'yest', label: 'Yest.' }, { id: 'wtd', label: 'WTD' },
  { id: 'mtd', label: 'MTD' }, { id: '7d', label: '7D' }, { id: '14d', label: '14D' }, { id: 'all', label: 'Since Nov 15' }
];
var SORTS = [{ id: 'spend', label: 'Spend' }, { id: 'purchases', label: 'Purchases' }, { id: 'roas', label: 'ROAS' }];
var SPEND_C = '#b5643c';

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
var st = { brands: BRANDS.map(function (b) { return b.id; }), range: DEF_RANGE, sort: 'spend' };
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
  try { history.replaceState(null, '', location.pathname + (s ? '?' + s : '')); } catch (e) {}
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
function delta(cur, prev, goodUp) {
  if (prev == null || cur == null) return '<span class="dl flat">n/a</span>';
  if (prev === 0) return cur === 0 ? '<span class="dl flat">no change</span>' : '<span class="dl flat">new</span>';
  var ch = (cur - prev) / Math.abs(prev), up = ch > 0.005, dn = ch < -0.005;
  var good = goodUp === false ? dn : up, cls = (!up && !dn) || goodUp === null ? 'flat' : (good ? 'up' : 'down');
  return '<span class="dl ' + cls + '">' + (up ? '▲ ' : dn ? '▼ ' : '') + Math.abs(ch * 100).toFixed(0) + '%</span>';
}

/* ---------- controls ---------- */
function drawControls() {
  var ch = document.getElementById('chips');
  var all = st.brands.length === BRANDS.length;
  ch.innerHTML = '<button class="chip" data-b="all" aria-pressed="' + all + '">All brands</button>' + BRANDS.map(function (b) {
    return '<button class="chip" data-b="' + b.id + '" aria-pressed="' + (!all && st.brands.indexOf(b.id) >= 0) + '"><i style="background:' + b.c + '"></i>' + b.name + '</button>';
  }).join('');
  document.getElementById('seg').innerHTML = RANGES.map(function (r) { return '<button data-r="' + r.id + '" aria-pressed="' + (st.range === r.id) + '">' + r.label + '</button>'; }).join('');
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
});

/* ---------- header ---------- */
function drawHeader(R, cur) {
  var p = D.pulled_at, hh = +p.slice(11, 13), mm = p.slice(14, 16);
  var tm = ((hh % 12) || 12) + ':' + mm + (hh >= 12 ? ' PM' : ' AM');
  document.getElementById('sync').innerHTML = 'Data through <b>' + wmd(THROUGH) + '</b> · pulled ' + md(p.slice(0, 10)) + ', ' + tm + ' ET';
  var names = st.brands.length === BRANDS.length ? 'All three brands' : st.brands.map(function (id) { return BRANDS.filter(function (b) { return b.id === id; })[0].name; }).join(' and ');
  document.getElementById('eyebrow').innerHTML = '<b>' + names + '</b> · ' + span(R.s, R.e) + (R.cmp ? ' · compared with ' + span(R.cmp[0], R.cmp[1]) : '');
  var h = 'Store sales of <strong>' + money(cur.sales) + '</strong> from <strong>' + int(cur.orders) + '</strong> order' + (cur.orders === 1 ? '' : 's') + '.';
  document.getElementById('h1').innerHTML = h;
  var l = cur.spend ? 'Meta ads cost <b>' + money(cur.spend) + '</b>. Every $1 of ads came back as <b>' + money(cur.mer) + '</b> in Shopify sales.' : 'No Meta ad spend in this range.';
  if (R.e > AMZ_LAST && on('Galley Stone')) l += ' Amazon has reported through ' + md(AMZ_LAST) + ' so far.';
  document.getElementById('lede').innerHTML = l;
}

/* ---------- KPIs ---------- */
function daily(fn) { return DAYS.map(function (d) { return { d: d, v: fn(agg(d, d)) }; }); }
function drawKpis(R, cur, prv) {
  var K = [
    { k: 'Sales', v: money(cur.sales), d: delta(cur.sales, prv && prv.sales), s: 'Shopify ' + money(cur.shs) + (on('Galley Stone') ? ' · Amazon ' + (R.s > AMZ_LAST ? 'not in yet' : money(cur.ams)) : ''), f: function (o) { return o.sales; },
      h: 'Everything customers paid across the stores, after discounts and returns. If sales rise faster than ad spend, the ads are paying off.' },
    { k: 'Orders', v: int(cur.orders), d: delta(cur.orders, prv && prv.orders), s: int(cur.newc) + ' new Shopify customers', f: function (o) { return o.orders; },
      h: 'Completed checkouts. New customers shows how many first-time buyers the ads are bringing in.' },
    { k: 'Average order', v: money(cur.aov), d: delta(cur.aov, prv && prv.aov), s: money(cur.disc) + ' in Shopify discounts', f: function (o) { return o.aov; },
      h: 'Sales divided by orders. Push it up with bundles (like the 2-pack) and keep an eye on how much discounts give away.' },
    { k: 'Meta ad spend', v: money(cur.spend), d: delta(cur.spend, prv && prv.spend, null), s: int(cur.impr) + ' impressions · ' + int(cur.clicks) + ' link clicks', f: function (o) { return o.spend; }, c: SPEND_C,
      h: 'What Meta charged. Spend going up is fine only if MER holds steady below.' },
    { k: 'MER', v: xx(cur.mer), d: delta(cur.mer, prv && prv.mer), s: cur.mer == null ? 'No ad spend in range' : 'Every $1 of ads → ' + money(cur.mer) + ' in Shopify sales', f: function (o) { return o.mer; },
      h: 'Shopify sales divided by Meta spend. The most honest test of whether ads pay, because it counts real store sales. Above 2.0x is healthy; under 1.0x the store took in less than the ads cost.' },
    { k: 'Meta ROAS', v: xx(cur.roas), d: delta(cur.roas, prv && prv.roas), s: int(cur.mp) + ' purchases claimed by Meta', f: function (o) { return o.roas; },
      h: 'Sales Meta credits to its own ads, per $1 spent. Meta can over-count, so use it to compare campaigns and ads, and trust MER for the overall picture.' },
    { k: 'Store sessions', v: int(cur.sess), d: delta(cur.sess, prv && prv.sess), s: int(cur.carts) + ' added to cart · ' + int(cur.chk) + ' reached checkout', f: function (o) { return o.sess; },
      h: 'Visits to the Shopify stores. Many carts but few checkouts points to shipping cost or checkout friction.' },
    { k: 'Conversion rate', v: pct(cur.cr, 2), d: delta(cur.cr, prv && prv.cr), s: 'Cost per order ' + money(cur.cpo), f: function (o) { return o.cr; },
      h: 'Shopify orders divided by sessions. Cost per order is Meta spend per Shopify order; compare it with the profit on one order.' }
  ];
  document.getElementById('kpis').innerHTML = K.map(function (q, i) {
    return '<div class="kpi"><div class="k">' + q.k + '</div><div class="v">' + q.v + '</div><div class="d">' + q.d + '<span>' + (R.cmp ? R.cl : (R.id === 'all' ? 'whole period' : 'no earlier data')) + '</span></div><div class="s">' + q.s + '</div><div class="sp" id="sp' + i + '"></div><details><summary>How to read this</summary><p>' + q.h + '</p></details></div>';
  }).join('');
  K.forEach(function (q, i) { spark(document.getElementById('sp' + i), daily(q.f), R, q.c || '#173f2e'); });
}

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
  el('rect', { x: X(i0) - (n > 1 ? (w / n) / 2 : 4), y: 0, width: Math.max(6, X(i1) - X(i0) + (n > 1 ? w / n : 8)), height: h, fill: '#173f2e', opacity: .08, rx: 3 }, s);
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
  el('rect', { x: m.l + i0 * bw, y: m.t, width: (i1 - i0 + 1) * bw, height: ih, fill: '#173f2e', opacity: .07 }, s);
  var lmax = 0;
  DAYS.forEach(function (d, i) { var t = 0; (cfg.stacks || []).forEach(function (st2) { t += Math.max(0, st2.f(d) || 0); }); lmax = Math.max(lmax, t); (cfg.lines || []).forEach(function (ln) { if (!ln.right) lmax = Math.max(lmax, ln.f(d) || 0); }); });
  lmax = nice(lmax || 1);
  var rmax = 0; (cfg.lines || []).forEach(function (ln) { if (ln.right) DAYS.forEach(function (d) { rmax = Math.max(rmax, ln.f(d) || 0); }); }); rmax = cfg.rmax || nice(rmax || 1);
  var Y = function (v) { return m.t + ih - v / lmax * ih; }, YR = function (v) { return m.t + ih - v / rmax * ih; };
  for (var g = 0; g <= 4; g++) {
    var gv = lmax * g / 4, gy = Y(gv);
    el('line', { x1: m.l, x2: m.l + iw, y1: gy, y2: gy, stroke: '#e9e4d8' }, s);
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
  if (cfg.ref != null) { var ry = (cfg.refRight ? YR : Y)(cfg.ref); el('line', { x1: m.l, x2: m.l + iw, y1: ry, y2: ry, stroke: '#15201a', 'stroke-dasharray': '2 3', opacity: .45 }, s); }
  var tip = document.createElement('div'); tip.className = 'tip'; tip.style.display = 'none'; box.appendChild(tip);
  var hl = el('rect', { x: 0, y: m.t, width: bw, height: ih, fill: '#15201a', opacity: 0 }, s);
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
    lines: [{ c: '#173f2e', f: function (d) { return dayAll(d).mer; } }, { c: '#8fb39c', dash: true, f: function (d) { return dayAll(d).roas; } }],
    legend: [{ c: '#173f2e', t: 'MER (Shopify sales ÷ spend)', line: true }, { c: '#8fb39c', t: 'Meta ROAS', line: true }, { c: '#15201a73', t: 'Dotted line = break even (1.0x)', line: true }],
    tip: function (d) { var o = dayAll(d); return 'MER ' + xx(o.mer) + '\nMeta ROAS ' + xx(o.roas) + '\nSpend ' + money(o.spend); }
  });
  chart(document.getElementById('c-traf'), {
    R: R, lg: 'lg-traf', fmt: function (v) { return int(v); }, right: true, rfmt: function (v) { return pct(v, v < 0.1 ? 1 : 0); },
    stacks: [{ c: '#cfdccf', f: function (d) { return dayAll(d).sess; } }],
    lines: [{ c: '#173f2e', right: true, f: function (d) { return dayAll(d).cr; } }],
    legend: [{ c: '#cfdccf', t: 'Shopify sessions (left)' }, { c: '#173f2e', t: 'Conversion rate (right)', line: true }],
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
    h += '<tr><td><span class="sw"><i style="background:' + BY_NAME[c.brand].c + '"></i>' + esc(c.name) + '</span><small>' + c.brand + '</small></td><td class="n">' + money(c.spend) + '</td><td class="n">' + int(c.p) + '</td><td class="n">' + money(c.v) + '</td><td class="n">' + (c.p ? xx(r) : '<span class="tag bad">no sales</span>') + '</td><td class="n">' + (c.p ? money(c.spend / c.p) : 'n/a') + '</td><td class="n">' + pct(c.impr ? c.clicks / c.impr : null, 2) + '</td></tr>';
  });
  document.getElementById('ctable').innerHTML = h + '</tbody>';
}

/* ---------- ads ---------- */
var AWIN = { today: 'today', yest: 'yest', wtd: 'wtd', mtd: 'mtd', '7d': '7d', '14d': '14d', all: 'all' };
var IMG = {}; ADS.forEach(function (a) { if (a.img) IMG[a.ad] = a.img; });
function adsFor(R) {
  var list = ADS.filter(function (a) { return a.w === AWIN[R.id] && on(a.brand) && a.spend > 0; }).map(function (a) { var o = Object.assign({}, a); o.img = o.img || IMG[o.ad]; o.roas = o.spend ? o.revenue / o.spend : 0; return o; });
  var k = st.sort === 'roas' ? 'roas' : st.sort === 'purchases' ? 'purchases' : 'spend';
  return list.sort(function (a, b) { return (b[k] - a[k]) || (b.spend - a.spend); });
}
var CUR_ADS = [];
function drawAds(R) {
  var allAds = adsFor(R); CUR_ADS = allAds.filter(function (a) { return a.spend >= 1; }); var small = allAds.length - CUR_ADS.length;
  var g = document.getElementById('adgrid');
  if (!CUR_ADS.length) { g.innerHTML = '<p class="empty">No ad spent money in this range.</p>'; document.getElementById('adnote').textContent = ''; return; }
  g.innerHTML = CUR_ADS.map(function (a, i) {
    var b = BY_NAME[a.brand], rc = a.purchases ? (a.roas >= 2 ? 'good' : '') : 'zero';
    return '<button class="ad" data-i="' + i + '" type="button"><div class="ph">' + (a.img ? '<img loading="lazy" src="' + a.img + '" alt="Frame from ' + esc(a.ad) + '">' : '<span class="ini">' + esc(a.ad.slice(0, 2).toUpperCase()) + '</span>') +
      '<span class="rk">#' + (i + 1) + '</span><span class="rs ' + rc + '">' + (a.purchases ? xx(a.roas) : 'No sales') + '</span></div>' +
      '<div class="bd"><div class="br"><i style="background:' + b.c + '"></i>' + a.brand + '</div><div class="nm">' + esc(a.ad) + '</div>' +
      '<dl class="mx"><div><dt>Spend</dt><dd>' + money(a.spend) + '</dd></div><div><dt>Orders</dt><dd>' + int(a.purchases) + '</dd></div><div><dt>CTR</dt><dd>' + pct(a.impressions ? a.link_clicks / a.impressions : null) + '</dd></div></dl></div></button>';
  }).join('');
  var ts = CUR_ADS.reduce(function (t, a) { return t + a.spend; }, 0), z = CUR_ADS.filter(function (a) { return !a.purchases; });
  document.getElementById('adnote').textContent = (small ? small + ' more ads spent under $1 each and are left out. ' : '') + CUR_ADS.length + ' ads shown spent ' + money(ts) + ' in this range. ' + (z.length ? z.length + ' of them (' + money(z.reduce(function (t, a) { return t + a.spend; }, 0)) + ') have no purchases yet.' : 'Every one of them has at least one purchase.') + ' Ads with no saved image show their initials.';
}
document.getElementById('adgrid').addEventListener('click', function (e) {
  var c = e.target.closest('.ad'); if (!c) return;
  var a = CUR_ADS[+c.dataset.i], ctr = a.impressions ? a.link_clicks / a.impressions : null, cpp = a.purchases ? a.spend / a.purchases : null;
  var read = !a.purchases ? 'This ad has spent ' + money(a.spend) + ' without a purchase Meta can tie to it. If it stays that way past about one average order value in spend, pause it or swap the creative.'
    : 'Each $1 on this ad brought back ' + money(a.roas) + ' in sales Meta credits to it, at ' + money(cpp) + ' of ad cost per purchase. ' + (a.roas >= 2 ? 'That is strong: this is a candidate for more budget.' : a.roas >= 1 ? 'It is paying for itself but with thin room for profit.' : 'It is costing more than it brings back.');
  if (ctr != null) read += ' Its click rate is ' + pct(ctr) + (ctr >= 0.015 ? ', which means the creative is grabbing attention.' : ctr < 0.01 ? ', which is low, so the opening frame may not be stopping people.' : '.');
  document.getElementById('lbin').innerHTML = '<button class="x" type="button" aria-label="Close" id="lbx">×</button><div class="im">' + (a.img ? '<img src="' + a.img + '" alt="Frame from ' + esc(a.ad) + '">' : '<span class="empty">No image saved for this ad yet</span>') + '</div>' +
    '<div class="tx"><div><div class="br" style="font-size:13px;color:var(--mut)">' + a.brand + ' · ' + span(rangeOf(st.range).s, rangeOf(st.range).e) + '</div><h3 style="font-size:18px;margin-top:4px;overflow-wrap:anywhere">' + esc(a.ad) + '</h3></div>' +
    '<dl><div><dt>Spend</dt><dd>' + money(a.spend) + '</dd></div><div><dt>Purchases</dt><dd>' + int(a.purchases) + '</dd></div><div><dt>Meta sales</dt><dd>' + money(a.revenue) + '</dd></div><div><dt>ROAS</dt><dd>' + xx(a.roas) + '</dd></div>' +
    '<div><dt>Cost per purchase</dt><dd>' + money(cpp) + '</dd></div><div><dt>Impressions</dt><dd>' + int(a.impressions) + '</dd></div><div><dt>Link clicks</dt><dd>' + int(a.link_clicks) + '</dd></div><div><dt>CTR</dt><dd>' + pct(ctr, 2) + '</dd></div></dl><p class="rd">' + read + '</p></div>';
  var dlg = document.getElementById('lb'); if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  document.getElementById('lbx').onclick = function () { dlg.close ? dlg.close() : dlg.removeAttribute('open'); };
});
document.getElementById('lb').addEventListener('click', function (e) { if (e.target === this) this.close(); });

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
  if (R.e > AMZ_LAST && on('Galley Stone')) I.push({ t: 'Amazon lag', c: 'warn', h: 'Amazon has reported through <b>' + md(AMZ_LAST) + '</b>. Days after that will fill in on the next update.' });
  document.getElementById('insights').innerHTML = I.length ? I.map(function (q) { return '<div class="in ' + q.c + '"><div class="it">' + q.t + '</div>' + q.h + '</div>'; }).join('') : '<p class="empty">Nothing notable in this range.</p>';
}

/* ---------- render ---------- */
function render() {
  memo = {};
  saveUrl(); drawControls();
  var R = rangeOf(st.range), cur = agg(R.s, R.e), prv = R.cmp ? agg(R.cmp[0], R.cmp[1]) : null;
  drawHeader(R, cur); drawKpis(R, cur, prv); drawInsights(R, cur, prv); drawTable(R); drawCharts(R); drawCamps(R); drawAds(R);
}
var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { var R = rangeOf(st.range); drawCharts(R); drawKpis(R, agg(R.s, R.e), R.cmp ? agg(R.cmp[0], R.cmp[1]) : null); }, 150); });
render();
})();
