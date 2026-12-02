# Carey Growth: Performance Console

Public dashboard of ad and store performance for PhoneLock Pro, Essential Cooler and Galley Stone.
Static site: `index.html`, `app.js` (charts, built on d3 in `vendor/`), `data.js` (the numbers), `img/` (ad frames).

## How it updates
A scheduled Claude task reads Meta Ads Manager, Amazon Ads, Amazon Seller Central and Shopify every day
at about 5:30 PM IST, writes the CSV files in `source-data/`, then rebuilds the site data with:

    python3 tools/build.py source-data source-data/thumbs .

and pushes the result to `main` and to `gh-pages`. GitHub Pages serves the `gh-pages` branch as the website:
https://varun-s20.github.io/Carey-Growth/
