"""Builds the public Carey Growth site's data.js from the dashboard CSV files.

Usage: python3 build.py <csv_dir> <thumb_dir> <out_dir>
- csv_dir holds ad_daily.csv, top_ads.csv, store_daily.csv, store_summary.csv, connections.csv
- top_ads.csv's thumbnail column may hold a file name found in thumb_dir (or a /_blob/<id> url,
  mapped through thumb_map.json in csv_dir if present)
- out_dir gets data.js and img/<file>
"""
import csv, json, os, shutil, sys, datetime

csv_dir, thumb_dir, out_dir = sys.argv[1], sys.argv[2], sys.argv[3]
NUM = {"spend", "impressions", "clicks", "purchases", "revenue", "link_clicks", "store_sales", "orders", "sessions", "conversion_rate"}

def load(name):
    rows = []
    with open(os.path.join(csv_dir, name), newline="") as f:
        for r in csv.DictReader(f):
            for k, v in list(r.items()):
                if k in NUM:
                    r[k] = None if v == "" else float(v)
            rows.append(r)
    return rows

data = {k: load(k + ".csv") for k in ["ad_daily", "top_ads", "store_daily", "store_summary", "connections"]}

tmap = {}
mp = os.path.join(csv_dir, "thumb_map.json")
if os.path.exists(mp):
    tmap = json.load(open(mp))
os.makedirs(os.path.join(out_dir, "img"), exist_ok=True)
for r in data["top_ads"]:
    t = r.get("thumbnail") or ""
    t = tmap.get(t, t)
    src = os.path.join(thumb_dir, os.path.basename(t)) if t else ""
    if src and os.path.exists(src):
        shutil.copy(src, os.path.join(out_dir, "img", os.path.basename(t)))
        r["thumbnail"] = "img/" + os.path.basename(t)
    else:
        r["thumbnail"] = ""

meta = {"updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes")}
with open(os.path.join(out_dir, "data.js"), "w") as f:
    f.write("window.CG_DATA = ")
    json.dump({"meta": meta, "datasets": data}, f, separators=(",", ":"))
    f.write(";\n")
print("rows:", {k: len(v) for k, v in data.items()}, "thumbs:", sum(1 for r in data["top_ads"] if r["thumbnail"]))
