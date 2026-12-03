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
    'ads': [[r['window'], r['brand'], r['ad']] + [n(r[c]) for c in M] + [tmap.get(r['ad'].strip())] for r in rows('ad_windows.csv') if float(r['spend'] or 0) > 0],
}
with open(os.path.join(out, 'data.js'), 'w') as fh:
    fh.write('window.CG=' + json.dumps(data, separators=(',', ':')) + ';\n')
# Stamp script URLs so browsers and the Pages cache fetch the new files after each refresh.
import re, time
idx = os.path.join(out, 'index.html')
if os.path.exists(idx):
    v = time.strftime('%Y%m%d%H%M')
    h = open(idx).read()
    h = re.sub(r'src="(data|app)\.js(\?v=\w+)?"', lambda m: 'src="%s.js?v=%s"' % (m.group(1), v), h)
    open(idx, 'w').write(h)
print('data.js:', len(data['meta']), 'meta,', len(data['store']), 'store,', len(data['ads']), 'ads,', len(tmap), 'thumbs')
