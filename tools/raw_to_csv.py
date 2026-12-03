"""Turns the raw text pulled from Meta, Shopify and Seller Central into the CSV files build.py reads.

Usage: python3 tools/raw_to_csv.py <raw_dir> <csv_dir>

Raw files (brand keys: plp, ec, gs):
  pulled.txt          one line: ISO time of the pull, e.g. 2026-12-03T17:15:00-05:00
  meta_camp_<b>.txt   NAMES=name0;;name1 then rows idx|MMDD|spend|impr|clicks|purch|value joined by ';' (T = total row, ignored)
  ads_<b>.txt         one line per window: window@@ad|spend|impr|clicks|purch|value;;...
                      windows: all, today, yest, wtd, mtd, 7d, 14d
  shop_<b>.txt        SALES=Mon D, YYYY|sales|orders|gross|discounts|returns|new_customers|...
                      SESS=Mon D, YYYY|sessions|cart|checkout|completed|...
  amz_<b>.txt         AMZ=MM/DD/YYYY,sales,orders;...   (Seller Central, By Date)
"""
import csv, os, sys, datetime as dt

BR = {'plp': 'PhoneLock Pro', 'ec': 'Essential Cooler', 'gs': 'Galley Stone'}
raw, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
pulled = open(os.path.join(raw, 'pulled.txt')).read().strip()
py = int(pulled[:4]); pm = int(pulled[5:7])

def num(s):
    s = s.strip().replace('$', '').replace(',', '')
    return 0.0 if s in ('', '—', '-') else float(s)

def mmdd(s):
    m, d = int(s[:2]), int(s[2:])
    y = py - 1 if m > pm else py
    return f'{y}-{m:02d}-{d:02d}'

def read(name):
    p = os.path.join(raw, name)
    return open(p).read().strip() if os.path.exists(p) else None

meta, ads, store = [], [], {}
for k, b in BR.items():
    t = read(f'meta_camp_{k}.txt')
    if t:
        first, rest = t.split('\n', 1)
        names = first[len('NAMES='):].split(';;')
        for r in rest.strip().split(';'):
            f = r.split('|')
            if len(f) < 7 or f[1] == 'T':
                continue
            meta.append([mmdd(f[1]), b, names[int(f[0])]] + [num(x) for x in f[2:7]])
    t = read(f'ads_{k}.txt')
    if t:
        for line in t.split('\n'):
            if '@@' not in line:
                continue
            w, body = line.split('@@', 1)
            for item in body.split(';;'):
                f = item.rsplit('|', 5)
                if len(f) == 6 and f[0].strip():
                    ads.append([w.strip(), b, f[0].strip()] + [num(x) for x in f[1:]])
    t = read(f'shop_{k}.txt')
    if t:
        for line in t.split('\n'):
            key, _, body = line.partition('=')
            f = body.split('|')
            n = 7 if key == 'SALES' else 5
            for i in range(0, len(f) - n + 1, n):
                d = dt.datetime.strptime(f[i], '%b %d, %Y').strftime('%Y-%m-%d')
                row = store.setdefault((d, b, 'Shopify'), {})
                v = [num(x) for x in f[i + 1:i + n]]
                if key == 'SALES':
                    row.update(sales=v[0], orders=v[1], gross=v[2], discounts=v[3], returns=v[4], new_customers=v[5])
                else:
                    row.update(sessions=v[0], carts=v[1], checkouts=v[2], completed=v[3])
    t = read(f'amz_{k}.txt')
    if t:
        for r in t.split('=', 1)[1].split(';'):
            d, s, o = r.split(',')[:3]
            d = dt.datetime.strptime(d, '%m/%d/%Y').strftime('%Y-%m-%d')
            store.setdefault((d, b, 'Amazon'), {}).update(sales=num(s), orders=num(o))

def write(name, head, rows):
    with open(os.path.join(out, name), 'w', newline='') as fh:
        w = csv.writer(fh); w.writerow(head); w.writerows(rows)

write('meta_daily.csv', ['date', 'brand', 'campaign', 'spend', 'impressions', 'link_clicks', 'purchases', 'revenue'], sorted(meta))
write('ad_windows.csv', ['window', 'brand', 'ad', 'spend', 'impressions', 'link_clicks', 'purchases', 'revenue'], ads)
cols = ['sales', 'orders', 'gross', 'discounts', 'returns', 'new_customers', 'sessions', 'carts', 'checkouts', 'completed']
write('store_daily.csv', ['date', 'brand', 'channel'] + cols,
      [[d, b, c] + [v.get(x, '') for x in cols] for (d, b, c), v in sorted(store.items())])
open(os.path.join(out, 'pulled.txt'), 'w').write(pulled + '\n')
print(len(meta), 'meta rows,', len(ads), 'ad rows,', len(store), 'store rows')
