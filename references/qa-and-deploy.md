# Local verification and optional deployment

Follow [visual-review.md](visual-review.md) for technical and visual checks. For local delivery, keep the build portable with relative URLs, preserve font notices and test via a loopback server. Check any launcher from its packaged directory.

## Cloudflare Workers Static Assets

Run the following deployment steps only when the user requests publication. Confirm the project and target from its existing configuration.

### Required Project Files
1. **`wrangler.jsonc`** (use latest `workerd` compatibility date within 30 days):
```jsonc
{
  "name": "<game-slug>",
  "compatibility_date": "2026-12-03",
  "workers_dev": true,
  "assets": {
    "directory": "./dist",
    "html_handling": "auto-trailing-slash",
    "not_found_handling": "single-page-application"
  },
  "observability": {
    "enabled": true
  }
}
```

2. **`public/.assetsignore`** (exclude raw generation dumps & OS junk):
```
assets/scenes/*/raw/
.DS_Store
**/.DS_Store
*.map
```

3. **`public/_headers`** (use explicit extension rules — NEVER match `manifest.json` with a wildcard `/*` rule or Cloudflare will append duplicate `Cache-Control` headers!):
```
/
  Cache-Control: public, max-age=0, must-revalidate
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin

/assets/*.js
  Cache-Control: public, max-age=31536000, immutable

/assets/*.css
  Cache-Control: public, max-age=31536000, immutable

/assets/scenes/*/manifest.json
  Cache-Control: public, max-age=300, must-revalidate

/assets/scenes/*/*.webp
  Cache-Control: public, max-age=604800, stale-while-revalidate=86400

/assets/scenes/*/*.png
  Cache-Control: public, max-age=604800, stale-while-revalidate=86400

/assets/scenes/*/*.jpg
  Cache-Control: public, max-age=604800, stale-while-revalidate=86400
```

4. **`package.json` script**:
```json
"deploy": "pnpm run build && wrangler deploy"
```

### Post-Deploy Verification
- Run `wrangler deploy --dry-run` first to verify `.assetsignore` filters out `raw/`.
- Run `pnpm run deploy`.
- Check `curl -sI https://<slug>.<account>.workers.dev/` and `manifest.json` for `HTTP/2 200` and clean `cache-control`, then visually verify 1 live screenshot in `ego-browser`.

---

## Repository Archiving Convention

Keep each game in its own directory. Exclude local dependencies, builds, credentials and temporary captures from version control. Preserve reusable source artwork and font notices alongside the game.
