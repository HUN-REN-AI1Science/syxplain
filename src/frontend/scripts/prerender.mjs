/**
 * Post-build step: inject the prerendered signed-out landing page into
 * dist/index.html so the HTML served to crawlers contains real content.
 *
 * Runs after `npm run build`'s two vite passes:
 *   vite build                                   -> dist/          (client)
 *   vite build --ssr src/prerender.tsx ...       -> dist-prerender (server)
 * This script runs the server bundle under jsdom, fixes asset file names to
 * the hashed names the client build emitted, injects the markup into
 * <div id="root"> and removes the throwaway server bundle.
 */
import { JSDOM } from 'jsdom';
import { readFileSync, writeFileSync, readdirSync, rmSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const serverBundle = resolve(root, 'dist-prerender');

const indexHtmlPath = resolve(dist, 'index.html');
if (!existsSync(indexHtmlPath)) {
  console.error('prerender: dist/index.html not found, run `vite build` first.');
  process.exit(1);
}

// Minimal browser environment for module-level references during SSR render.
const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'https://syxplain.ai1science.net/',
});
for (const key of ['window', 'document', 'navigator', 'location', 'localStorage', 'matchMedia']) {
  const value = dom.window[key];
  if (value === undefined) continue;
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
}

const { renderLanding, renderFaqJsonLd } = await import(pathToFileURL(resolve(serverBundle, 'prerender.js')).href);
const markup = renderLanding();

// Point image sources at the hashed asset names the client build produced.
const assets = readdirSync(resolve(dist, 'assets'));
const fixed = markup.replace(
  /\/assets\/([A-Za-z0-9_-]+?)-[0-9a-f]{6,}\.(png|jpe?g|svg|gif|webp)/g,
  (match, base, ext) => {
    const file = assets.find((f) => f.startsWith(`${base}-`) && f.endsWith(`.${ext}`));
    return file ? `/assets/${file}` : match;
  },
);

const indexHtml = readFileSync(indexHtmlPath, 'utf8');
const rootDiv = '<div id="root"></div>';
if (!indexHtml.includes(rootDiv)) {
  console.error('prerender: empty #root div not found in dist/index.html, aborting.');
  process.exit(1);
}
const faqScript = `<script type="application/ld+json">${renderFaqJsonLd()}</script>`;
// Replacer functions, so that `$` in the content is not read as a replacement pattern
writeFileSync(
  indexHtmlPath,
  indexHtml
    .replace('</head>', () => `${faqScript}\n  </head>`)
    .replace(rootDiv, () => `<div id="root">${fixed}</div>`),
  'utf8',
);

rmSync(serverBundle, { recursive: true, force: true });
console.log(
  `prerender: injected ${fixed.length} characters of landing markup into dist/index.html`,
);
