# Carey Growth: Performance Console

Public dashboard of store sales and Meta ad performance for PhoneLock Pro, Essential Cooler and Galley Stone.
Live site: https://varun-s20.github.io/Carey-Growth/ (served from the `gh-pages` branch).

Static site, no build step for the page itself: `index.html`, `app.js` (all logic and charts, plain SVG), `data.js` (the numbers), `img/` (ad frames).
Pages (tabs on desktop, bottom bar on phones): Overview (KPIs, what stands out, daily report, trends), Brands, Ads, Campaigns, Stock, Orders, Traffic, History, Links. Every KPI, brand, ad and campaign opens a detail panel on the right. Icons: Lucide (ISC) in `icons.js`. Fonts: Bricolage Grotesque (headings and numbers) and Instrument Sans (text), both SIL OFL, in `fonts/`. Palette: ink #0B1220, cobalt #2E44E8; brands PhoneLock Pro cobalt, Essential Cooler amber #EE8A14, Galley Stone teal #0E9F8E.
Data starts on **Nov 15, 2026**. Amazon Ads is not tracked (no Amazon ads run). Google Ads has no spend and is not tracked.

## Files

    source-data/raw/          raw text pulled from each platform (formats below)
    source-data/*.csv         meta_daily.csv, ad_windows.csv, store_daily.csv (made by raw_to_csv.py)
    source-data/thumbs.csv    ad name -> frame file in source-data/thumbs/
    tools/raw_to_csv.py       raw text -> CSV
    tools/build.py            CSV + thumbs -> data.js and img/

Rebuild after a pull:

    python3 tools/raw_to_csv.py source-data/raw source-data
    python3 tools/build.py source-data source-data/thumbs .
    node --check app.js

Then commit and `git push origin main main:gh-pages`.

## Daily refresh procedure (Claude in Chrome on the user's browser desktop-s20, plus the Shopify connector)

Read numbers only from page text. Never pull access tokens or call platform APIs. If a page asks for sign-in or a code, stop that source and report it; the user signs in themselves.
Let END = today's date in US Eastern time. Window is 2026-11-15 to END. Meta date URLs use an exclusive end date, so pass END+1.

1. `source-data/raw/pulled.txt`: the pull time as ISO with ET offset, e.g. `2026-12-03T17:15:00-05:00`.

2. **Meta campaigns by day** for each account (plp act=3874181849483316 business_id=567999109318642; ec act=1150643166696752 and gs act=1121973330602256, both business_id=603095722419239):
   `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=ACT&business_id=BIZ&date=2026-11-15_ENDPLUS1&time_breakdown=days_1&sort=spend~0&columns=name%2Cspend%2Cimpressions%2Cactions%3Alink_click%2Cactions%3Aomni_purchase%2Caction_values%3Aomni_purchase`
   Save `meta_camp_<b>.txt`: first line `NAMES=campaign0;;campaign1`, second line rows `idx|MMDD|spend|impr|clicks|purch|value` joined by `;` (use `T` for a campaign's total row). The grid only renders about 14 rows; if a campaign's days are cut off, open that campaign alone. Day rows must add up to its total.

3. **Meta ads per window** for each account, on `/manage/ads` with the same columns and `sort=spend~0`, once per window:
   all = 2026-11-15..END, today = END, yest = END-1, wtd = Monday..END, mtd = 1st..END, 7d = END-6..END, 14d = END-13..END.
   Save `ads_<b>.txt`, one line per window: `window@@adname|spend|impr|clicks|purch|value;;adname|...`. Skip ads with $0.00 spend.

4. **Shopify by day.** PhoneLock Pro through the Shopify connector (run-analytics-query); Essential Cooler (`tryessentialcooler`) and Galley Stone (`galleystone`) through
   `https://admin.shopify.com/store/HANDLE/analytics/reports/sessions_over_time?ql=<url-encoded query>` (table shows about 25 rows; split longer ranges):
   - `FROM sales SHOW total_sales, orders, gross_sales, discounts, returns, new_customers TIMESERIES day SINCE 2026-11-15 UNTIL END`
   - `FROM sessions SHOW sessions, sessions_with_cart_additions, sessions_that_reached_checkout, sessions_that_completed_checkout TIMESERIES day SINCE 2026-11-15 UNTIL END`
   Save `shop_<b>.txt`: `SALES=Nov 15, 2026|sales|orders|gross|discounts|returns|new_customers|Nov 16, 2026|...` and `SESS=Nov 15, 2026|sessions|carts|checkouts|completed|...`.

5. **Amazon Seller Central** (GalleyStone account), Business Reports, Sales and Traffic by date, 2026-11-15..END:
   Save `amz_gs.txt`: `AMZ=MM/DD/YYYY,sales,orders;...` for every date that has a row.

6. **Creative health per ad** (same accounts, `/manage/ads`, windows `all` and `7d` only), columns
   `name,delivery,spend,impressions,frequency,actions:link_click,actions:video_view,video_thruplay_watched_actions:video_view,actions:omni_purchase,action_values:omni_purchase`
   (keep it to these 10 columns: Ads Manager does not render columns past the screen width).
   Save `creative_<b>.txt`: `window@@adname|delivery|spend|impr|frequency|clicks|3s plays|thruplays|purchases|value;;...`.

7. **Store extras** for each brand, saved as `ops_<b>.txt` with these lines (Shopify connector for PhoneLock Pro, admin ShopifyQL URL for the others):
   - `PRODUCTS=title|units|sales|orders;;...` from `FROM sales SHOW net_items_sold, total_sales, orders GROUP BY product_title SINCE 2026-11-15 UNTIL today ORDER BY total_sales DESC LIMIT 10`
   - `PACE14=title|units;;...` from `FROM sales SHOW net_items_sold GROUP BY product_title SINCE -13d UNTIL today ORDER BY net_items_sold DESC LIMIT 10`
   - `STOCK=title|units;;...` from `FROM inventory SHOW ending_inventory_units GROUP BY product_title SINCE -1d UNTIL today`
   - `TRAFFIC=source|sessions|completed checkouts;;...` from `FROM sessions SHOW sessions, sessions_that_completed_checkout GROUP BY referrer_source SINCE 2026-11-15 UNTIL today ORDER BY sessions DESC`
   - `MONTHS=YYYY-MM|sales|orders|new customers;;...` from `FROM sales SHOW total_sales, orders, new_customers TIMESERIES month SINCE 2026-01-01 UNTIL today`
   - `ORDERS=open unfulfilled count|last order time|last order number|last order total|oldest open order time`. PhoneLock Pro: GraphQL `ordersCount(query:"fulfillment_status:unfulfilled status:open")` and the latest orders. Others: read the first page of the admin Orders list (order number, date, total, fulfillment status only; never copy customer names). Times as `YYYY-MM-DDTHH:MM` store time or ISO with Z.

8. **Ad frames.** For any ad in the `all` or `7d` window with $20+ spend that has no entry in `source-data/thumbs.csv`, hover its thumbnail in Ads Manager, zoom the preview popover with save_to_disk, crop off the buttons, save as JPEG in `source-data/thumbs/` and add a line to `thumbs.csv`.

9. Rebuild, check, commit "Daily data refresh 2026-11-15 to END", push to `main` and `gh-pages`.
