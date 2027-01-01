# SPX dashboard mirror (backup)

Static backup copy of the SPX Flow Scanner dashboard, served by GitHub Pages.
It reads the same public `dashboard.json` feed as the Cloudflare dashboard.

This copy contains only the dashboard's static files. It has no scanner code, trade log or secrets.

## Manual resync (no GitHub Actions minutes)

Run this from a clone of `hidden-sketch/spx-flow-scanner` after the dashboard files change:

```sh
git pull
rsync -a --delete --exclude index.html ../spx-flow-scanner/dashboard/ ../spx-dashboard-mirror/
# keep this repo's index.html (it adds the default feed) unless dashboard/index.html changed;
# if it changed, copy it and re-add the "Backup mirror" default-feed script before edge.js.
cp ../spx-flow-scanner/dashboard/app.js ../spx-flow-scanner/dashboard/styles.css .
git add -A && git commit -m "Sync dashboard" && git push
```
