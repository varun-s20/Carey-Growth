"""Builds the public Carey Growth site's data.js from the CSV files in source-data.

Usage: python3 tools/build.py <csv_dir> <thumb_dir> <out_dir>
Reads meta_daily.csv, ad_windows.csv, store_daily.csv, thumbs.csv and pulled.txt.
Copies every thumbnail named in thumbs.csv from thumb_dir into <out_dir>/img and writes <out_dir>/data.js.
"""
import csv, json, os, shutil, sys

src, thumbs, out = sys.argv[1], sys.argv[2], sys.argv[3]
START = '2026-11-15'


def rows(name):
    p = os.path.join(src, name)
    return list(csv.DictReader(open(p))) if os.path.exists(p) else []


def n(v):
    if v in ('', None):
        return None
    f = float(v)
    return int(f) if f.is_integer() else round(f, 2)


os.makedirs(os.path.join(out, 'img'), exist_ok=True)
tmap = {}
for r in rows('thumbs.csv'):
    f = r['file'].strip()
    if f and os.path.exists(os.path.join(thumbs, f)):
        shutil.copy(os.path.join(thumbs, f), os.path.join(out, 'img', f))
        tmap[r['ad'].strip()] = 'img/' + f

M = ['spend', 'impressions', 'link_clicks', 'purchases', 'revenue']
S = ['sales', 'orders', 'gross', 'discounts', 'returns', 'new_customers', 'sessions', 'carts', 'checkouts', 'completed']
data = {
    'pulled_at': open(os.path.join(src, 'pulled.txt')).read().strip(),
    'start': START,
    'meta_cols': M,
    'store_cols': S,
    'meta': [[r['date'], r['brand'], r['campaign']] + [n(r[c]) for c in M] for r in rows('meta_daily.csv') if r['date'] >= START],
    'store': [[r['date'], r['brand'], r['channel']] + [n(r.get(c)) for c in S] for r in rows('store_daily.csv') if r['date'] >= START],
    'ads': [],
    'creative': [],
    'ops': {},
}

# Same-named ads (one creative in two ad sets) are summed into one row.
agg = {}
for r in rows('ad_windows.csv'):
    if float(r['spend'] or 0) <= 0:
        continue
    k = (r['window'], r['brand'], r['ad'].strip())
    a = agg.setdefault(k, [0.0] * len(M))
    for i, c in enumerate(M):
        a[i] += float(r[c] or 0)
data['ads'] = [[w, b, ad] + [n(str(v)) for v in vals] + [tmap.get(ad)] for (w, b, ad), vals in agg.items()]

BR = {'plp': 'PhoneLock Pro', 'ec': 'Essential Cooler', 'gs': 'Galley Stone'}
RAW = os.path.join(src, 'raw')
LIVE = ('Active', 'Learning')
for k, b in BR.items():
    p = os.path.join(RAW, f'creative_{k}.txt')
    if os.path.exists(p):
        cg = {}
        for line in open(p).read().strip().split('\n'):
            if '@@' not in line:
                continue
            w, body = line.split('@@', 1)
            for item in body.split(';;'):
                f = item.rsplit('|', 8)
                if len(f) != 9:
                    continue
                name, status = f[0].rsplit('|', 1) if '|' in f[0] else (f[0], '')
                v = [float(x) for x in f[1:]]  # spend, impr, freq, clicks, 3s plays, thruplays, purchases, value
                c = cg.setdefault((w, name.strip()), {'st': [], 'spend': 0, 'impr': 0, 'reach': 0, 'clicks': 0, 'v3': 0, 'thru': 0, 'p': 0, 'val': 0})
                c['st'].append(status.strip())
                c['spend'] += v[0]; c['impr'] += v[1]; c['reach'] += (v[1] / v[2] if v[2] else 0)
                c['clicks'] += v[3]; c['v3'] += v[4]; c['thru'] += v[5]; c['p'] += v[6]; c['val'] += v[7]
        for (w, name), c in cg.items():
            st = next((s for s in c['st'] if s.startswith(LIVE)), c['st'][0] if c['st'] else '')
            data['creative'].append([w, b, name, st, round(c['spend'], 2), int(c['impr']), int(round(c['reach'])), int(c['clicks']),
                                     int(c['v3']), int(c['thru']), int(c['p']), round(c['val'], 2), tmap.get(name)])
    p = os.path.join(RAW, f'ops_{k}.txt')
    if os.path.exists(p):
        o = {}
        for line in open(p).read().strip().split('\n'):
            key, _, body = line.partition('=')
            items = [x.split('|') for x in body.split(';;') if x.strip()]
            if key == 'ORDERS':
                f = body.split('|') + [''] * 5
                o['orders'] = {'open': int(f[0] or 0), 'last_at': f[1], 'last_no': f[2], 'last_amt': n(f[3]), 'oldest_open': f[4]}
            elif key in ('PRODUCTS', 'TRAFFIC', 'MONTHS'):
                o[key.lower()] = [[x[0]] + [n(v) for v in x[1:]] for x in items]
            else:
                o[key.lower()] = {x[0]: n(x[1]) for x in items}
        data['ops'][b] = o
with open(os.path.join(out, 'data.js'), 'w') as fh:
    fh.write('window.CG=' + json.dumps(data, separators=(',', ':')) + ';\n')
# Stamp script URLs so browsers and the Pages cache fetch the new files after each refresh.
import re, time
idx = os.path.join(out, 'index.html')
if os.path.exists(idx):
    v = time.strftime('%Y%m%d%H%M')
    h = open(idx).read()
    h = re.sub(r'src="(data|app|icons)\.js(\?v=\w+)?"', lambda m: 'src="%s.js?v=%s"' % (m.group(1), v), h)
    open(idx, 'w').write(h)
print('data.js:', len(data['meta']), 'meta,', len(data['store']), 'store,', len(data['ads']), 'ads,', len(data['creative']), 'creative,', len(data['ops']), 'ops,', len(tmap), 'thumbs')
