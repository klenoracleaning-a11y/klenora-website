# Klenora Cleaning Solution: public website

A fast, static website. Pages are built from content kept in your CRM (Website BackEnd), so nobody edits code to change text, products, images, links or colours.

## How it works
1. Your team edits content in **Website BackEnd** inside the CRM (drafts).
2. **Publish** in the CRM saves a snapshot and tells Cloudflare Pages to rebuild.
3. `build.mjs` reads the snapshot from the CRM (`SITE_API`), downloads the images, writes every page into `dist/`, and Cloudflare serves it.
If the CRM cannot be reached during a build, the build **stops** and the previous live site stays online.

## Cloudflare Pages settings
- Framework preset: None
- Build command: `npm run build`
- Build output directory: `dist`
- Environment variables (Production and Preview):
  - `NODE_VERSION` = `22`
  - `SITE_API` = your CRM web app URL ending in `/exec`
  - `SITE_URL` = (optional) the public address, only if different from the one saved in Website BackEnd > Settings

## Run it on a computer (optional)
```
npm run build      # uses data/site.json sample content if SITE_API is not set
npm run serve      # http://localhost:8080
```

## Files
- `src/render.mjs`   all page layouts (also powers the live preview inside Website BackEnd)
- `src/styles.css`   design (colours, fonts and spacing come from Website BackEnd > Design)
- `src/site.js`      menu, quote list and enquiry form
- `build.mjs`        the build
- `public/`          favicon, logo icon, fonts
- `data/site.json`   sample content used only when `SITE_API` is not set

## Licences
Fonts Inter and Plus Jakarta Sans (SIL Open Font Licence, see `public/fonts`). Icons from Lucide (ISC licence).

## Before going live
Privacy Policy and Terms text are drafts. Have them reviewed before publishing.
