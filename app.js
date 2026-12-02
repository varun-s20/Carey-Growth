/* Carey Growth public dashboard. Runs the same chart code as the Claude version through a small adapter. */
(function () {
  const raw = (window.CG_DATA && window.CG_DATA.datasets) || {};
  const calcs = {}, draws = [], ondata = [];
  const defaults = { brand: '', sort: 'purchases' };
  let params = Object.assign({}, defaults);
  try { const q = new URLSearchParams(location.search); if (q.get('brand')) params.brand = q.get('brand'); } catch (e) {}
  let cache = {};
  window.dash = {
    colors: [],
    calc(id, def) { calcs[id] = def; },
    loader() {},
    data(id) {
      if (id in cache) return cache[id];
      let r;
      if (raw[id]) r = { status: 'ok', data: raw[id] };
      else if (calcs[id]) {
        const ins = calcs[id].inputs.map((i) => dash.data(i));
        try { r = ins.every((x) => x.status === 'ok') ? { status: 'ok', data: calcs[id].fn(...ins.map((x) => x.data)) } : { status: 'error', data: [] }; }
        catch (e) { console.error(id, e); r = { status: 'error', data: [] }; }
      } else r = { status: 'missing', data: [] };
      return (cache[id] = r);
    },
    params() { return Object.assign({}, params); },
    setParams(p) {
      Object.assign(params, p);
      try { const u = new URL(location.href); if (params.brand) u.searchParams.set('brand', params.brand); else u.searchParams.delete('brand'); history.replaceState(null, '', u); } catch (e) {}
      render();
    },
    resetParams() { params = Object.assign({}, defaults); render(); },
    onData(fn) { ondata.push(fn); },
    draw(name, fn) { draws.push([name, fn]); },
    setLink(name) { try { history.replaceState(null, '', location.pathname + location.search + '#' + name); } catch (e) {} },
    refresh() {}
  };
  function render() {
    cache = {};
    ondata.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
    draws.forEach(([n, f]) => document.querySelectorAll('[data-draw="' + n + '"]').forEach((el) => { try { f(el); } catch (e) { console.error(n, e); } }));
  }
  window.CG_render = render;
  let lastW = window.innerWidth, t;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; render(); } }, 150); });
})();

(function(){
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const has = (v) => v !== null && v !== undefined && v !== '';
  const brandColor = { 'PhoneLock Pro': '#173f2e', 'Essential Cooler': '#c9893a', 'Galley Stone': '#7fa392' };
  window.GD = {
    num, has, brandColor,
    chanColor(brand, platform){ return platform === 'Amazon Ads' ? '#3f6f8a' : (brandColor[brand] || '#5f6b64'); },
    money(v){ v = num(v); return v >= 10000 ? '$' + d3.format(',.0f')(v) : '$' + d3.format(',.2f')(v); },
    money0(v){ return '$' + d3.format(',.0f')(num(v)); },
    short(v){ v = num(v); return v >= 1000 ? '$' + d3.format('.3~s')(v).replace('G', 'B') : '$' + d3.format(',.0f')(v); },
    x(v){ return has(v) ? d3.format('.2f')(num(v)) + 'x' : 'n/a'; },
    pct(v){ return has(v) ? d3.format('.2%')(num(v)) : 'n/a'; },
    int(v){ return d3.format(',')(Math.round(num(v))); },
    brand(){ return dash.params().brand || ''; },
    day: d3.utcFormat('%-d %b'),
    dayY: d3.utcFormat('%-d %b %Y'),
    parse: d3.utcParse('%Y-%m-%d')
  };
})();

dash.calc('period', {
  title: 'Date range',
  description: 'First and last day that has ad data.',
  inputs: ['ad_daily'],
  fn: (ad_daily) => {
    const ds = ad_daily.map((r) => r.date).filter(Boolean).sort();
    return [{ start: ds[0] || '', end: ds[ds.length - 1] || '' }];
  }
});

dash.calc('kpis', {
  title: 'Headline numbers',
  description: 'Totals for the selected brand across ad platforms, plus Shopify store sales.',
  inputs: ['ad_daily', 'store_daily'],
  fn: (ad_daily, store_daily) => {
    const b = dash.params().brand || '';
    const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    const ads = ad_daily.filter((r) => !b || r.brand === b);
    const st = store_daily.filter((r) => !b || r.brand === b);
    const spend = d3.sum(ads, (r) => n(r.spend));
    const revenue = d3.sum(ads, (r) => n(r.revenue));
    const purchases = d3.sum(ads, (r) => n(r.purchases));
    const platforms = new Set(ads.filter((r) => n(r.spend) > 0).map((r) => r.platform)).size;
    return [{
      spend: +spend.toFixed(2), revenue: +revenue.toFixed(2),
      roas: spend ? +(revenue / spend).toFixed(2) : null,
      purchases, cpa: purchases ? +(spend / purchases).toFixed(2) : null,
      store_sales: st.length ? +d3.sum(st, (r) => n(r.store_sales)).toFixed(2) : null,
      store_orders: st.length ? d3.sum(st, (r) => n(r.orders)) : null,
      platforms, store_count: new Set(st.map((r) => r.brand + '|' + (r.store || 'Shopify'))).size
    }];
  }
});

dash.calc('daily', {
  title: 'Daily totals',
  description: 'Ad spend, ad revenue, purchases and store sales per day for the selected brand.',
  inputs: ['ad_daily', 'store_daily'],
  fn: (ad_daily, store_daily) => {
    const b = dash.params().brand || '';
    const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    const m = new Map();
    const get = (d) => { if (!m.has(d)) m.set(d, { date: d, spend: 0, revenue: 0, purchases: 0, store_sales: null }); return m.get(d); };
    ad_daily.filter((r) => !b || r.brand === b).forEach((r) => { const o = get(r.date); o.spend += n(r.spend); o.revenue += n(r.revenue); o.purchases += n(r.purchases); });
    store_daily.filter((r) => !b || r.brand === b).forEach((r) => { const o = get(r.date); o.store_sales = (o.store_sales || 0) + n(r.store_sales); });
    return [...m.values()].sort((a, z) => d3.ascending(a.date, z.date))
      .map((o) => ({ ...o, spend: +o.spend.toFixed(2), revenue: +o.revenue.toFixed(2), store_sales: o.store_sales === null ? null : +o.store_sales.toFixed(2) }));
  }
});

dash.calc('daily_channel', {
  title: 'Daily spend by channel',
  description: 'Ad spend per day for each brand and ad platform, for the stacked bars.',
  inputs: ['ad_daily'],
  fn: (ad_daily) => {
    const b = dash.params().brand || '';
    const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    return d3.flatRollup(ad_daily.filter((r) => !b || r.brand === b), (rs) => +d3.sum(rs, (r) => n(r.spend)).toFixed(2), (r) => r.date, (r) => r.brand, (r) => r.platform)
      .map(([date, brand, platform, spend]) => ({ date, brand, platform, key: brand + '|' + platform, spend }))
      .sort((a, z) => d3.ascending(a.date, z.date));
  }
});

dash.calc('by_channel', {
  title: 'Channel totals',
  description: 'Totals per brand and ad platform, sorted by spend.',
  inputs: ['ad_daily'],
  fn: (ad_daily) => {
    const b = dash.params().brand || '';
    const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    const g = d3.groups(ad_daily.filter((r) => !b || r.brand === b), (r) => r.brand + '|' + r.platform);
    const tot = d3.sum(ad_daily.filter((r) => !b || r.brand === b), (r) => n(r.spend));
    return g.map(([key, rs]) => {
      const spend = d3.sum(rs, (r) => n(r.spend)), revenue = d3.sum(rs, (r) => n(r.revenue)), purchases = d3.sum(rs, (r) => n(r.purchases));
      const share = tot ? +(spend / tot).toFixed(4) : null;
      const hasImp = rs.some((r) => r.impressions !== null && r.impressions !== '');
      const imp = d3.sum(rs, (r) => n(r.impressions)), clicks = d3.sum(rs, (r) => n(r.clicks));
      return {
        key, brand: rs[0].brand, platform: rs[0].platform, label: rs[0].brand + ', ' + rs[0].platform, share,
        spend: +spend.toFixed(2), revenue: +revenue.toFixed(2), roas: spend ? +(revenue / spend).toFixed(2) : null,
        purchases, cpa: purchases ? +(spend / purchases).toFixed(2) : null,
        ctr: hasImp && imp ? +(clicks / imp).toFixed(4) : null, cpm: hasImp && imp ? +(spend / imp * 1000).toFixed(2) : null
      };
    }).sort((a, z) => d3.descending(a.spend, z.spend));
  }
});

dash.calc('by_brand', {
  title: 'Brand totals',
  description: 'Totals per brand across all ad platforms, with Shopify store sales where connected. Not filtered, so brands can be compared.',
  inputs: ['ad_daily', 'store_daily'],
  fn: (ad_daily, store_daily) => {
    const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    return d3.groups(ad_daily, (r) => r.brand).map(([brand, rs]) => {
      const spend = d3.sum(rs, (r) => n(r.spend)), revenue = d3.sum(rs, (r) => n(r.revenue)), purchases = d3.sum(rs, (r) => n(r.purchases));
      const st = store_daily.filter((r) => r.brand === brand);
      return { brand, spend: +spend.toFixed(2), revenue: +revenue.toFixed(2), roas: spend ? +(revenue / spend).toFixed(2) : null,
        purchases, cpa: purchases ? +(spend / purchases).toFixed(2) : null,
        platforms: [...new Set(rs.filter((r) => n(r.spend) > 0).map((r) => r.platform))].join(' and '),
        store_sales: st.length ? +d3.sum(st, (r) => n(r.store_sales)).toFixed(2) : null,
        store_roas: st.length && spend ? +(d3.sum(st, (r) => n(r.store_sales)) / spend).toFixed(2) : null };
    }).sort((a, z) => d3.descending(a.spend, z.spend));
  }
});

dash.calc('funnel', {
  title: 'Meta funnel',
  description: 'Meta impressions, link clicks and purchases for the selected brand, with the rate from each step to the next.',
  inputs: ['ad_daily'],
  fn: (ad_daily) => {
    const b = dash.params().brand || '';
    const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    const rs = ad_daily.filter((r) => r.platform === 'Meta' && (!b || r.brand === b));
    const imp = d3.sum(rs, (r) => n(r.impressions)), clicks = d3.sum(rs, (r) => n(r.clicks)), pur = d3.sum(rs, (r) => n(r.purchases));
    return [
      { step: 'Impressions', value: imp, rate: null, rate_label: '' },
      { step: 'Link clicks', value: clicks, rate: imp ? +(clicks / imp).toFixed(4) : null, rate_label: 'of impressions clicked' },
      { step: 'Purchases', value: pur, rate: clicks ? +(pur / clicks).toFixed(4) : null, rate_label: 'of clicks bought' }
    ];
  }
});

dash.calc('ads_ranked', {
  title: 'Ads ranked',
  description: 'Meta ads for the selected brand, with ROAS, cost per purchase and CTR, in the chosen order.',
  inputs: ['top_ads'],
  fn: (top_ads) => {
    const p = dash.params(); const b = p.brand || ''; const sort = p.sort || 'purchases';
    const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    const rows = top_ads.filter((r) => (!b || r.brand === b) && n(r.spend) > 0).map((r) => {
      const spend = n(r.spend), rev = n(r.revenue), pur = n(r.purchases), imp = n(r.impressions), cl = n(r.link_clicks);
      return { ad_id: r.ad_id, ad: r.ad, brand: r.brand, platform: r.platform, thumbnail: r.thumbnail || '',
        spend, purchases: pur, revenue: rev, roas: spend ? +(rev / spend).toFixed(2) : null,
        cpa: pur ? +(spend / pur).toFixed(2) : null, ctr: imp ? +(cl / imp).toFixed(4) : null, impressions: imp, link_clicks: cl };
    });
    const key = {
      purchases: (a, z) => d3.descending(a.purchases, z.purchases) || d3.descending(a.roas ?? -1, z.roas ?? -1),
      roas: (a, z) => d3.descending(a.roas ?? -1, z.roas ?? -1) || d3.descending(a.purchases, z.purchases),
      spend: (a, z) => d3.descending(a.spend, z.spend),
      cpa: (a, z) => d3.ascending(a.cpa ?? Infinity, z.cpa ?? Infinity)
    }[sort] || ((a, z) => d3.descending(a.purchases, z.purchases));
    return rows.sort(key);
  }
});

dash.calc('store', {
  title: 'Store results',
  inputs: ['store_daily', 'store_summary'],
  fn: (store_daily, store_summary) => {
    const b = dash.params().brand || '';
    const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    return d3.groups(store_daily.filter((r) => !b || r.brand === b), (r) => r.brand + '|' + (r.store || 'Shopify')).map(([key, rs]) => {
      const brand = rs[0].brand, store = rs[0].store || 'Shopify';
      const sales = d3.sum(rs, (r) => n(r.store_sales)), orders = d3.sum(rs, (r) => n(r.orders));
      const sm = store_summary.find((s) => s.brand === brand && (s.store || 'Shopify') === store) || {};
      return { key, brand, store, sales: +sales.toFixed(2), orders, aov: orders ? +(sales / orders).toFixed(2) : null,
        sessions: sm.sessions !== undefined && sm.sessions !== '' ? n(sm.sessions) : null,
        conversion: sm.conversion_rate !== undefined && sm.conversion_rate !== '' ? n(sm.conversion_rate) : null };
    }).sort((a, z) => d3.descending(a.sales, z.sales));
  }
});

dash.calc('store_days', {
  title: 'Store sales by day',
  inputs: ['store_daily'],
  fn: (store_daily) => {
    const b = dash.params().brand || '';
    const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    return d3.flatRollup(store_daily.filter((r) => !b || r.brand === b), (rs) => ({
      sales: +d3.sum(rs, (r) => n(r.store_sales)).toFixed(2), orders: d3.sum(rs, (r) => n(r.orders)),
      shopify: +d3.sum(rs.filter((r) => (r.store || 'Shopify') === 'Shopify'), (r) => n(r.store_sales)).toFixed(2),
      amazon: +d3.sum(rs.filter((r) => r.store === 'Amazon'), (r) => n(r.store_sales)).toFixed(2)
    }), (r) => r.date).map(([date, v]) => ({ date, ...v })).sort((a, z) => d3.ascending(a.date, z.date));
  }
});

(function(){
  const sync = () => {
    const b = dash.params().brand || '';
    document.querySelectorAll('.cms .pill').forEach((p) => p.setAttribute('aria-pressed', String((p.dataset.brand || '') === b)));
    document.querySelectorAll('#sort').forEach((s) => { if (document.activeElement !== s) s.value = dash.params().sort || 'purchases'; });
  };
  document.querySelectorAll('.cms .pill').forEach((p) => p.addEventListener('click', () => dash.setParams({ brand: p.dataset.brand || '' })));
  document.querySelectorAll('#sort').forEach((s) => s.addEventListener('change', () => dash.setParams({ sort: s.value })));
  dash.onData(sync);
  document.querySelectorAll('.cms .nav a').forEach((a) => a.addEventListener('click', () => dash.setLink(a.getAttribute('href').slice(1))));
})();

const G = window.GD;
const enc = (s) => encodeURIComponent(s);
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const mark = (e, src, field, where) => { e.setAttribute('data-source', src); e.setAttribute('data-field', field); if (where !== undefined) e.setAttribute(typeof where === 'number' ? 'data-row' : 'data-where', String(where)); return e; };
const state = (el, d, what) => {
  el.replaceChildren();
  if (d.status === 'loading') { el.classList.add('dash-skeleton'); return false; }
  el.classList.remove('dash-skeleton');
  if (d.status !== 'ok') { el.append(mk('p', 'err', what + ' could not load.')); return false; }
  return true;
};
const fill = (el, src, text) => {
  const d = dash.data(src);
  if (d.status === 'loading') { el.textContent = ''; el.classList.add('dash-skeleton'); return null; }
  el.classList.remove('dash-skeleton');
  if (d.status !== 'ok' || !d.data || !d.data.length) { el.textContent = 'n/a'; return null; }
  el.textContent = text(d.data[0]);
  return d.data[0];
};
const tipFor = (el) => {
  const t = mk('div', 'tip'); t.hidden = true; el.append(t);
  return {
    show(lines, x, y) {
      t.replaceChildren(); lines.forEach((l, i) => t.append(mk(i ? 'div' : 'b', '', l)));
      t.hidden = false;
      const w = t.offsetWidth, W = el.clientWidth;
      t.style.left = Math.max(0, Math.min(x + 14, W - w - 4)) + 'px'; t.style.top = Math.max(0, y - 10) + 'px';
    },
    hide() { t.hidden = true; }
  };
};
const axisStyle = (g) => { g.select('.domain').remove(); g.selectAll('line').attr('stroke', '#ece7dc'); };

dash.draw('through', (el) => fill(el, 'period', (r) => r.end ? G.dayY(G.parse(r.end)) : 'n/a'));
dash.draw('p-start', (el) => fill(el, 'period', (r) => r.start ? G.dayY(G.parse(r.start)) : 'n/a'));
dash.draw('p-end', (el) => fill(el, 'period', (r) => r.end ? G.dayY(G.parse(r.end)) : 'n/a'));
dash.draw('scope', (el) => { el.textContent = G.brand() || 'All brands'; });
dash.draw('h-spend', (el) => fill(el, 'kpis', (r) => G.money(r.spend)));
dash.draw('h-rev', (el) => fill(el, 'kpis', (r) => G.money(r.revenue)));
dash.draw('h-roas', (el) => fill(el, 'kpis', (r) => G.x(r.roas)));

dash.draw('k-spend', (el) => fill(el, 'kpis', (r) => G.money(r.spend)));
dash.draw('k-spend-s', (el) => { const d = dash.data('kpis'); el.textContent = d.status === 'ok' && d.data[0] ? d.data[0].platforms + (d.data[0].platforms === 1 ? ' ad platform' : ' ad platforms') : ''; });
dash.draw('k-rev', (el) => fill(el, 'kpis', (r) => G.money(r.revenue)));
dash.draw('k-roas', (el) => fill(el, 'kpis', (r) => G.x(r.roas)));
dash.draw('k-roas-tag', (el) => {
  const d = dash.data('kpis'); el.replaceChildren();
  if (d.status !== 'ok' || !d.data[0] || d.data[0].roas === null) return;
  const v = d.data[0].roas;
  el.append(mk('span', 'tag ' + (v < 1 ? 'bad' : v < 2 ? 'warn' : 'ok'), v < 1 ? 'Under 1.0x' : v < 2 ? '1.0x to 2.0x' : 'Over 2.0x'));
});
dash.draw('k-purch', (el) => fill(el, 'kpis', (r) => G.int(r.purchases)));
dash.draw('k-cpa', (el) => fill(el, 'kpis', (r) => r.cpa === null ? 'n/a' : G.money(r.cpa)));
dash.draw('k-store', (el) => fill(el, 'kpis', (r) => r.store_sales === null ? 'Not connected' : G.money(r.store_sales)));
dash.draw('k-store-s', (el) => {
  const d = dash.data('kpis'); const r = d.status === 'ok' ? d.data[0] : null;
  el.textContent = !r ? '' : r.store_sales === null ? 'Store not connected yet' : G.int(r.store_orders) + ' orders across ' + r.store_count + (r.store_count === 1 ? ' store' : ' stores');
});

const spark = (field, color) => (el) => {
  const d = dash.data('daily');
  if (!state(el, d, 'Trend')) return;
  const rows = d.data.filter((r) => r[field] !== null);
  if (rows.length < 2) return;
  const W = Math.max(120, el.clientWidth), H = 40;
  const x = d3.scaleLinear().domain([0, rows.length - 1]).range([2, W - 2]);
  const y = d3.scaleLinear().domain([0, d3.max(rows, (r) => r[field]) || 1]).range([H - 3, 3]);
  const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Daily trend');
  svg.append('path').datum(rows).attr('fill', color).attr('opacity', 0.12).attr('d', d3.area().x((r, i) => x(i)).y0(H).y1((r) => y(r[field])));
  svg.append('path').datum(rows).attr('fill', 'none').attr('stroke', color).attr('stroke-width', 1.6).attr('d', d3.line().x((r, i) => x(i)).y((r) => y(r[field])));
};
dash.draw('sp-spend', spark('spend', '#173f2e'));
dash.draw('sp-rev', spark('revenue', '#c9893a'));
dash.draw('sp-purch', spark('purchases', '#3f6f8a'));
dash.draw('sp-store', spark('store_sales', '#7fa392'));

dash.draw('trend-legend', (el) => {
  const d = dash.data('by_channel'); el.replaceChildren();
  if (d.status !== 'ok') return;
  d.data.forEach((c) => { const s = mk('span'); const i = mk('i'); i.style.background = G.chanColor(c.brand, c.platform); s.append(i, document.createTextNode(c.label + ' spend')); el.append(s); });
  [['Ad revenue', '#15201a', 'line'], ['Store sales', '#b5643c', 'dash']].forEach(([l, c, k]) => { const s = mk('span'); const i = mk('i', k); i.style.background = c; s.append(i, document.createTextNode(l)); el.append(s); });
});

dash.draw('trend', (el) => {
  const dc = dash.data('daily_channel'), dd = dash.data('daily');
  if (!state(el, dc.status !== 'ok' ? dc : dd, 'The daily chart')) return;
  const days = dd.data.map((r) => ({ ...r, dt: G.parse(r.date) }));
  if (!days.length) { el.append(mk('p', 'empty', 'No daily data for this brand.')); return; }
  const keys = [...new Set(dc.data.map((r) => r.key))];
  const wide = days.map((r) => { const o = { date: r.date, dt: r.dt }; keys.forEach((k) => { o[k] = 0; }); return o; });
  const idx = new Map(wide.map((o) => [o.date, o]));
  dc.data.forEach((r) => { const o = idx.get(r.date); if (o) o[r.key] += r.spend; });
  const stack = d3.stack().keys(keys)(wide);
  const W = Math.max(260, el.clientWidth), H = W < 520 ? 250 : 320, m = { t: 14, r: 8, b: 28, l: W < 520 ? 46 : 56 };
  const x = d3.scaleBand().domain(days.map((r) => r.date)).range([m.l, W - m.r]).padding(0.22);
  const ymax = d3.max(days, (r) => Math.max(r.spend, r.revenue, r.store_sales || 0)) || 1;
  const y = d3.scaleLinear().domain([0, ymax]).nice().range([H - m.b, m.t]);
  const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Daily ad spend by channel, with ad revenue and store sales lines');
  svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((v) => '$' + d3.format(',.0f')(v)).tickSize(-(W - m.l - m.r))).call(axisStyle);
  const step = Math.ceil(days.length / Math.max(2, Math.floor(W / 80)));
  svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues(days.filter((r, i) => i % step === 0).map((r) => r.date)).tickFormat((v) => G.day(G.parse(v))).tickSizeOuter(0)).call(axisStyle);
  const kb = (k) => { const [b, p] = k.split('|'); return G.chanColor(b, p); };
  svg.append('g').selectAll('g').data(stack).join('g').attr('fill', (s) => kb(s.key))
    .selectAll('rect').data((s) => s).join('rect')
    .attr('x', (p) => x(p.data.date)).attr('width', x.bandwidth())
    .attr('y', (p) => y(p[1])).attr('height', (p) => Math.max(0, y(p[0]) - y(p[1]))).attr('rx', 2);
  const cx = (r) => x(r.date) + x.bandwidth() / 2;
  svg.append('path').datum(days).attr('fill', 'none').attr('stroke', '#15201a').attr('stroke-width', 2).attr('d', d3.line().x(cx).y((r) => y(r.revenue)));
  const st = days.filter((r) => r.store_sales !== null);
  if (st.length) svg.append('path').datum(st).attr('fill', 'none').attr('stroke', '#b5643c').attr('stroke-width', 2).attr('stroke-dasharray', '5 4').attr('d', d3.line().x(cx).y((r) => y(r.store_sales)));
  const tip = tipFor(el);
  const hl = svg.append('rect').attr('fill', '#15201a0d').attr('y', m.t).attr('height', H - m.t - m.b).attr('width', x.step()).attr('opacity', 0);
  svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).attr('fill', 'transparent')
    .on('pointermove pointerdown', (ev) => {
      const [px, py] = d3.pointer(ev);
      const i = Math.max(0, Math.min(days.length - 1, Math.floor((px - m.l) / x.step()))); const r = days[i];
      hl.attr('x', x(r.date) - x.step() * x.paddingInner() / 2).attr('opacity', 1);
      const lines = [G.dayY(r.dt), 'Ad spend: ' + G.money(r.spend)];
      keys.forEach((k) => { const v = idx.get(r.date)[k]; if (v) lines.push('  ' + k.replace('|', ', ') + ': ' + G.money(v)); });
      lines.push('Ad revenue: ' + G.money(r.revenue), 'Purchases: ' + G.int(r.purchases));
      if (r.store_sales !== null) lines.push('Store sales: ' + G.money(r.store_sales));
      tip.show(lines, px, py);
    })
    .on('pointerleave', () => { tip.hide(); hl.attr('opacity', 0); });
});

dash.draw('chanbars', (el) => {
  const d = dash.data('by_channel');
  if (!state(el, d, 'This chart')) return;
  if (!d.data.length) { el.append(mk('p', 'empty', 'No ad spend for this brand.')); return; }
  const rows = d.data, W = Math.max(260, el.clientWidth), rowH = 54, m = { t: 6, r: 64, b: 24, l: 8 };
  const H = m.t + m.b + rows.length * rowH;
  const x = d3.scaleLinear().domain([0, d3.max(rows, (r) => Math.max(r.spend, r.revenue)) || 1]).nice().range([m.l, W - m.r]);
  const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Ad spend and ad revenue for each channel');
  svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(Math.max(2, Math.floor(W / 120))).tickFormat((v) => '$' + d3.format(',.0f')(v)).tickSize(-(H - m.t - m.b))).call(axisStyle);
  const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (r, i) => `translate(0,${m.t + i * rowH})`);
  g.append('text').attr('x', m.l).attr('y', 12).attr('class', 'lbl').text((r) => r.label);
  g.append('rect').attr('x', m.l).attr('y', 18).attr('height', 12).attr('rx', 3).attr('width', (r) => Math.max(1, x(r.spend) - m.l)).attr('fill', (r) => G.chanColor(r.brand, r.platform));
  g.append('rect').attr('x', m.l).attr('y', 32).attr('height', 12).attr('rx', 3).attr('width', (r) => Math.max(1, x(r.revenue) - m.l)).attr('fill', (r) => G.chanColor(r.brand, r.platform)).attr('opacity', 0.38);
  g.append('text').attr('x', W - 4).attr('y', 36).attr('text-anchor', 'end').attr('class', (r) => 'val ' + ((r.roas ?? 0) < 1 ? 'bad' : (r.roas ?? 0) < 2 ? 'warn' : 'ok')).text((r) => G.x(r.roas));
  const tip = tipFor(el);
  g.append('rect').attr('x', 0).attr('y', 0).attr('width', W).attr('height', rowH).attr('fill', 'transparent')
    .on('pointermove pointerdown', (ev, r) => { const [px, py] = d3.pointer(ev, el); tip.show([r.label, 'Spend: ' + G.money(r.spend), 'Ad revenue: ' + G.money(r.revenue), 'ROAS: ' + G.x(r.roas), 'Purchases: ' + G.int(r.purchases)], px, py); })
    .on('pointerleave', () => tip.hide());
});

dash.draw('donut', (el) => {
  const d = dash.data('by_channel');
  if (!state(el, d, 'This chart')) return;
  const rows = d.data.filter((r) => r.spend > 0);
  if (!rows.length) { el.append(mk('p', 'empty', 'No ad spend for this brand.')); return; }
  const total = d3.sum(rows, (r) => r.spend);
  const S = Math.min(240, Math.max(180, el.clientWidth * 0.5)), R = S / 2;
  const wrap = mk('div', 'donutwrap'); el.append(wrap);
  const svg = d3.select(wrap).append('svg').attr('width', S).attr('height', S).attr('role', 'img').attr('aria-label', 'Share of ad spend by channel');
  const g = svg.append('g').attr('transform', `translate(${R},${R})`);
  const arcs = d3.pie().sort(null).value((r) => r.spend)(rows);
  g.selectAll('path').data(arcs).join('path').attr('d', d3.arc().innerRadius(R * 0.62).outerRadius(R - 2).padAngle(0.012).cornerRadius(3)).attr('fill', (a) => G.chanColor(a.data.brand, a.data.platform));
  g.append('text').attr('text-anchor', 'middle').attr('y', -4).attr('class', 'big').text(G.short(total));
  g.append('text').attr('text-anchor', 'middle').attr('y', 16).attr('class', 'lbl').text('total spend');
  const list = mk('ul', 'keys'); wrap.append(list);
  rows.forEach((r) => {
    const li = mk('li'); const i = mk('i'); i.style.background = G.chanColor(r.brand, r.platform);
    const name = mk('span', 'kn', r.label);
    const v = mark(mk('b', '', d3.format('.0%')(r.share)), 'by_channel', 'share', 'key=' + enc(r.key));
    v.title = G.money(r.spend);
    li.append(i, name, v); list.append(li);
  });
});

dash.draw('brandcards', (el) => {
  const d = dash.data('by_brand');
  if (!state(el, d, 'Brand totals')) return;
  const sel = G.brand();
  d.data.forEach((r) => {
    const w = 'brand=' + enc(r.brand);
    const c = mk('article', 'bcard'); c.tabIndex = 0; c.setAttribute('role', 'button'); c.setAttribute('aria-pressed', String(sel === r.brand));
    const pick = () => dash.setParams({ brand: sel === r.brand ? '' : r.brand });
    c.addEventListener('click', pick); c.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    const top = mk('div', 'bt'); const dot = mk('i'); dot.style.background = G.brandColor[r.brand] || '#5f6b64';
    top.append(dot, mk('span', 'bn', r.brand)); c.append(top);
    c.append(mk('div', 'bp', r.platforms || 'No ad spend'));
    const grid = mk('dl');
    [['Spend', 'spend', G.money(r.spend)], ['Ad revenue', 'revenue', G.money(r.revenue)], ['Purchases', 'purchases', G.int(r.purchases)], ['Per purchase', 'cpa', r.cpa === null ? 'n/a' : G.money(r.cpa)]]
      .forEach(([l, f, v]) => { const b = mk('div'); b.append(mk('dt', '', l), mark(mk('dd', '', v), 'by_brand', f, w)); grid.append(b); });
    c.append(grid);
    const meter = mk('div', 'meter'); const lab = mk('div', 'ml'); lab.append(mk('span', '', 'ROAS'), mark(mk('b', '', G.x(r.roas)), 'by_brand', 'roas', w));
    const bar = mk('div', 'mb'); const fillb = mk('span'); const v = Math.min(2, r.roas ?? 0) / 2;
    fillb.style.width = (v * 100) + '%'; fillb.style.background = (r.roas ?? 0) < 1 ? '#b4472f' : (r.roas ?? 0) < 2 ? '#c9893a' : '#2f7d55';
    const one = mk('em'); one.style.left = '50%'; bar.append(fillb, one);
    const ax = mk('div', 'mx'); ax.append(mk('span', '', '0x'), mk('span', '', '1.0x breakeven'), mk('span', '', '2.0x')); meter.append(lab, bar, ax);
    c.append(meter);
    const bs = mk('div', 'bs');
    if (r.store_sales === null) bs.textContent = 'No store sales connected';
    else bs.append(document.createTextNode('Store sales '), mark(mk('b', '', G.money(r.store_sales)), 'by_brand', 'store_sales', w), document.createTextNode(', store ROAS '), mark(mk('b', '', G.x(r.store_roas)), 'by_brand', 'store_roas', w));
    c.append(bs);
    el.append(c);
  });
});

dash.draw('funnel', (el) => {
  const d = dash.data('funnel');
  if (!state(el, d, 'The funnel')) return;
  const widths = [100, 72, 46];
  d.data.forEach((r, i) => {
    const row = mk('div', 'fr');
    const bar = mk('div', 'fb'); bar.style.width = widths[i] + '%'; bar.style.background = ['#173f2e', '#3d6b55', '#7fa392'][i];
    bar.append(mk('span', 'fs', r.step), mark(mk('b', 'fv', G.int(r.value)), 'funnel', 'value', i));
    row.append(bar);
    if (r.rate !== null) { const rt = mk('div', 'frate'); rt.append(mark(mk('b', '', G.pct(r.rate)), 'funnel', 'rate', i), document.createTextNode(' ' + r.rate_label)); row.append(rt); }
    el.append(row);
  });
});

const tableRows = (el, src, cols, key, emptyText) => {
  const d = dash.data(src); el.replaceChildren();
  const tr0 = (txt, cls) => { const tr = mk('tr'); const td = mk('td', cls, txt); td.colSpan = cols.length; tr.append(td); el.append(tr); };
  if (d.status === 'loading') { tr0('Loading', 'empty'); return; }
  if (d.status !== 'ok') { tr0('This table could not load.', 'err'); return; }
  if (!d.data.length) { tr0(emptyText, 'empty'); return; }
  d.data.forEach((r) => {
    const tr = mk('tr'); tr.setAttribute('data-key', key(r));
    cols.forEach(([f, fmt, n]) => { const td = mk('td', n ? 'n' : ''); const v = fmt(r[f], r); if (v instanceof Node) td.append(v); else td.textContent = v; tr.append(td); });
    el.append(tr);
  });
};
const roasTag = (v) => (v === null || v === undefined) ? 'n/a' : mk('span', 'tag ' + (v < 1 ? 'bad' : v < 2 ? 'warn' : 'ok'), G.x(v));
const swatch = (v, r) => { const s = mk('span', 'sw'); const i = mk('i'); i.style.background = G.chanColor(r.brand, r.platform); s.append(i, document.createTextNode(v)); return s; };
const orNA = (f) => (v) => v === null || v === undefined ? 'n/a' : f(v);

dash.draw('channels', (el) => tableRows(el, 'by_channel', [
  ['brand', swatch], ['platform', (v) => v], ['spend', G.money, 1], ['revenue', G.money, 1], ['roas', roasTag, 1],
  ['purchases', G.int, 1], ['cpa', orNA(G.money), 1], ['ctr', G.pct, 1], ['cpm', orNA(G.money), 1]
], (r) => enc(r.key), 'No ad spend for this brand.'));

dash.draw('adcards', (el) => {
  const d = dash.data('ads_ranked');
  if (!state(el, d, 'Ads')) return;
  const rows = d.data.slice(0, 8);
  if (!rows.length) { el.append(mk('p', 'empty', 'No ads with spend for this brand.')); return; }
  rows.forEach((a, i) => {
    const w = 'ad_id=' + enc(a.ad_id);
    const card = mk('article', 'ad'); card.id = 'ad-' + a.ad_id;
    const ph = mk('div', 'ph');
    if (a.thumbnail && (a.thumbnail.startsWith('/_blob/') || a.thumbnail.startsWith('img/'))) { const im = mk('img'); im.src = a.thumbnail; im.alt = 'Frame from ' + a.ad; im.decoding = 'async'; ph.append(im); }
    else ph.append(mk('span', '', 'No preview saved'));
    ph.append(mk('span', 'rk', '#' + (i + 1)));
    const bd = mk('div', 'bd');
    bd.append(mark(mk('div', 'nm', a.ad), 'ads_ranked', 'ad', w), mk('div', 'br', a.brand + ', ' + a.platform));
    const dl = mk('dl');
    [['Spend', 'spend', G.money(a.spend)], ['Purchases', 'purchases', G.int(a.purchases)], ['ROAS', 'roas', G.x(a.roas)], ['Per purchase', 'cpa', a.cpa === null ? 'n/a' : G.money(a.cpa)]]
      .forEach(([l, f, v]) => { const b = mk('div'); b.append(mk('dt', '', l), mark(mk('dd', '', v), 'ads_ranked', f, w)); dl.append(b); });
    bd.append(dl); card.append(ph, bd); el.append(card);
  });
});

dash.draw('adbars', (el) => {
  const d = dash.data('ads_ranked');
  if (!state(el, d, 'This chart')) return;
  const rows = d.data.slice(0, 10);
  if (!rows.length) { el.append(mk('p', 'empty', 'No ads with spend for this brand.')); return; }
  const W = Math.max(260, el.clientWidth), rowH = 30, m = { t: 4, r: 70, b: 24, l: Math.min(260, W * 0.42) };
  const H = m.t + m.b + rows.length * rowH;
  const x = d3.scaleLinear().domain([0, d3.max(rows, (r) => r.spend) || 1]).nice().range([m.l, W - m.r]);
  const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Ad spend and purchases for the top ads');
  svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(Math.max(2, Math.floor((W - m.l) / 110))).tickFormat((v) => '$' + d3.format(',.0f')(v)).tickSize(-(H - m.t - m.b))).call(axisStyle);
  const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (r, i) => `translate(0,${m.t + i * rowH})`);
  const maxc = Math.floor(m.l / 6.6);
  g.append('text').attr('x', m.l - 8).attr('y', rowH / 2 + 4).attr('text-anchor', 'end').attr('class', 'lbl').text((r) => r.ad.length > maxc ? r.ad.slice(0, maxc - 1) + '…' : r.ad);
  g.append('rect').attr('x', m.l).attr('y', 6).attr('height', rowH - 12).attr('rx', 3).attr('width', (r) => Math.max(1, x(r.spend) - m.l)).attr('fill', (r) => G.brandColor[r.brand] || '#5f6b64').attr('opacity', (r) => r.purchases ? 1 : 0.35);
  g.append('text').attr('x', (r) => x(r.spend) + 6).attr('y', rowH / 2 + 4).attr('class', 'val').text((r) => r.purchases + (r.purchases === 1 ? ' sale' : ' sales'));
  const tip = tipFor(el);
  g.append('rect').attr('x', 0).attr('width', W).attr('height', rowH).attr('fill', 'transparent')
    .on('pointermove pointerdown', (ev, r) => { const [px, py] = d3.pointer(ev, el); tip.show([r.ad, r.brand, 'Spend: ' + G.money(r.spend), 'Purchases: ' + G.int(r.purchases), 'ROAS: ' + G.x(r.roas), 'CTR: ' + G.pct(r.ctr)], px, py); })
    .on('pointerleave', () => tip.hide());
});

dash.draw('adtable', (el) => tableRows(el, 'ads_ranked', [
  ['ad', (v) => v], ['brand', (v) => v], ['spend', G.money, 1], ['purchases', G.int, 1], ['revenue', G.money, 1], ['roas', roasTag, 1],
  ['cpa', orNA(G.money), 1], ['ctr', G.pct, 1]
], (r) => enc(r.ad_id), 'No ads with spend for this brand.'));

dash.draw('storechart', (el) => {
  const d = dash.data('store_days');
  if (!state(el, d, 'The store chart')) return;
  const rows = d.data.map((r) => ({ ...r, dt: G.parse(r.date) }));
  if (!rows.length) { el.append(mk('p', 'empty', 'No connected store for this brand yet.')); return; }
  const W = Math.max(260, el.clientWidth), H = 220, m = { t: 12, r: 10, b: 26, l: 50 };
  const x = d3.scaleBand().domain(rows.map((r) => r.date)).range([m.l, W - m.r]).padding(0.25);
  const y = d3.scaleLinear().domain([0, d3.max(rows, (r) => r.sales) || 1]).nice().range([H - m.b, m.t]);
  const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Shopify store sales by day');
  svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((v) => '$' + d3.format(',.0f')(v)).tickSize(-(W - m.l - m.r))).call(axisStyle);
  const step = Math.ceil(rows.length / Math.max(2, Math.floor(W / 80)));
  svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues(rows.filter((r, i) => i % step === 0).map((r) => r.date)).tickFormat((v) => G.day(G.parse(v))).tickSizeOuter(0)).call(axisStyle);
  const pos = rows.map((r) => ({ date: r.date, shopify: Math.max(0, r.shopify), amazon: Math.max(0, r.amazon) }));
  const stk = d3.stack().keys(['shopify', 'amazon'])(pos);
  svg.append('g').selectAll('g').data(stk).join('g').attr('fill', (s) => s.key === 'amazon' ? '#3f6f8a' : '#7fa392')
    .selectAll('rect').data((s) => s).join('rect').attr('x', (p) => x(p.data.date)).attr('width', x.bandwidth())
    .attr('y', (p) => y(p[1])).attr('height', (p) => Math.max(0, y(p[0]) - y(p[1]))).attr('rx', 2);
  const tip = tipFor(el);
  svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).attr('fill', 'transparent')
    .on('pointermove pointerdown', (ev) => { const [px, py] = d3.pointer(ev); const i = Math.max(0, Math.min(rows.length - 1, Math.floor((px - m.l) / x.step()))); const r = rows[i]; tip.show([G.dayY(r.dt), 'Store sales: ' + G.money(r.sales), '  Shopify: ' + G.money(r.shopify), '  Amazon: ' + G.money(r.amazon), 'Orders: ' + G.int(r.orders)], px, py); })
    .on('pointerleave', () => tip.hide());
});

dash.draw('storetable', (el) => tableRows(el, 'store', [
  ['brand', (v) => v], ['store', (v) => v], ['sales', G.money, 1], ['orders', G.int, 1], ['aov', orNA(G.money), 1],
  ['sessions', orNA(G.int), 1], ['conversion', G.pct, 1]
], (r) => enc(r.key), 'No store sales for this brand yet.'));

dash.draw('conns', (el) => tableRows(el, 'connections', [
  ['platform', (v) => v], ['brand', (v) => v],
  ['status', (v) => mk('span', 'tag ' + (v === 'Connected' ? 'ok' : 'warn'), v)],
  ['detail', (v) => v]
], (r) => enc(r.platform) + ',' + enc(r.brand), 'No sources listed.'));



dash.draw('updated', (el) => {
  const u = window.CG_DATA && window.CG_DATA.meta && window.CG_DATA.meta.updated_at;
  el.textContent = u ? new Date(u).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'n/a';
});

CG_render();
(function () { const id = location.hash.slice(1); const t = id && document.getElementById(id); if (t) t.scrollIntoView(); })();
