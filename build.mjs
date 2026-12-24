// Builds the Klenora website into ./dist
//   SITE_API   = Apps Script web app URL (live content). If unset, data/site.json (sample content) is used.
//   SITE_URL   = optional override of the public address (for sitemap and canonical links)
//   SITE_MODE  = set to 'live' only when the site is approved to be listed by search engines
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { routes, renderRoute, render404, sitemapXml, robotsTxt } from './src/render.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'dist');
const API = (process.env.SITE_API || '').trim();
const write = (p, t) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); };
const hash = (t) => crypto.createHash('sha1').update(t).digest('hex').slice(0, 8);

async function getJson(url) {
  const r = await fetch(url, { redirect: 'follow' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

async function loadSite() {
  if (!API) { console.log('SITE_API not set: using data/site.json (sample content)'); return JSON.parse(fs.readFileSync(path.resolve(root, process.env.SITE_DATA_FILE || 'data/site.json'), 'utf8')); }
  // Fail closed: if live content cannot be read, stop, so the previous live site stays online.
  const j = await getJson(`${API}?a=site`).catch((e) => { throw new Error('Could not read live content: ' + e.message); });
  if (!j || !j.ok || !j.site) throw new Error('Live content response was not valid: ' + (j && j.error));
  return j.site;
}

// Media: each item has {fileId, fileIdSmall?, w, h, alt}. Files are fetched from the Apps Script endpoint at build time
// and saved into dist/img, so visitors never load images from Google.
async function prepareImages(site) {
  const out = {};
  for (const [id, m] of Object.entries(site.media || {})) {
    try {
      const sizes = [];
      const fetchOne = async (fid, tag) => {
        if (!fid) return;
        const j = await getJson(`${API}?a=img&id=${encodeURIComponent(fid)}`);
        if (!j.ok) throw new Error(j.error || 'image not available');
        const ext = j.mime === 'image/webp' ? 'webp' : j.mime === 'image/png' ? 'png' : 'jpg';
        const file = `/img/${id}-${tag}.${ext}`;
        fs.mkdirSync(path.join(dist, 'img'), { recursive: true });
        fs.writeFileSync(path.join(dist, file), Buffer.from(j.data, 'base64'));
        sizes.push({ file, w: tag === 'l' ? m.w : m.ws || 640 });
      };
      if (m.src && m.src.startsWith('/')) { sizes.push({ file: m.src, w: m.w }); }
      else if (API) { await fetchOne(m.fileIdSmall, 's'); await fetchOne(m.fileId, 'l'); }
      if (!sizes.length) continue;
      sizes.sort((a, b) => a.w - b.w);
      const big = sizes[sizes.length - 1];
      out[id] = { src: big.file, srcset: sizes.length > 1 ? sizes.map((s) => `${s.file} ${s.w}w`).join(', ') : '', w: m.w, h: m.h, alt: m.alt || '' };
    } catch (e) { console.warn(`Image ${id} skipped: ${e.message}`); }
  }
  return out;
}

async function main() {
  const site = await loadSite();
  if (process.env.SITE_URL) site.meta.siteUrl = process.env.SITE_URL;
  fs.rmSync(dist, { recursive: true, force: true });
  fs.cpSync(path.join(root, 'public'), dist, { recursive: true });
  const images = await prepareImages(site);

  const css = fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8');
  const js = fs.readFileSync(path.join(root, 'src/site.js'), 'utf8');
  const cssName = `/assets/site.${hash(css)}.css`; const jsName = `/assets/site.${hash(js)}.js`;
  write(path.join(dist, cssName), css); write(path.join(dist, jsName), js);

  const og = site.meta.ogImage && images[site.meta.ogImage] ? images[site.meta.ogImage].src : '/img/og-default.png';
  // Hidden from search engines unless SITE_MODE is exactly 'live'. A new or test site is therefore never listed by accident.
  const staging = process.env.SITE_MODE !== 'live';
  const ctx = { noindexAll: staging, img: (id) => images[id] || null, assets: { css: cssName, js: jsName, icon: '/img/klenora-icon.png', og }, year: new Date().getFullYear(), now: new Date().toISOString().slice(0, 10) };

  let n = 0;
  for (const r of routes(site)) { const out = renderRoute(site, r.path, ctx); write(path.join(dist, r.path, 'index.html'), out.html); n++; }
  write(path.join(dist, '404.html'), render404(site, ctx));
  write(path.join(dist, 'sitemap.xml'), sitemapXml(site, ctx));
  write(path.join(dist, 'robots.txt'), robotsTxt(site, ctx));
  write(path.join(dist, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' https://challenges.cloudflare.com; connect-src 'self' https://script.google.com https://script.googleusercontent.com; frame-src https://challenges.cloudflare.com https://www.google.com; font-src 'self'; form-action 'self'; base-uri 'self'; object-src 'none'
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
/img/*
  Cache-Control: public, max-age=2592000
`);
  console.log(`Built ${n} pages + 404, sitemap, robots into dist/ (${Object.keys(images).length} images)${staging ? ' [hidden from search engines: set SITE_MODE=live to allow listing]' : ''}`);
}
main().catch((e) => { console.error('BUILD FAILED:', e.message); process.exit(1); });
