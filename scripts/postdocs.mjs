#!/usr/bin/env node

import { copyFileSync, existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const DOCS = join(ROOT, 'docs');
const HOST = 'sdk-docs.sogni.ai';
const BASE = `https://${HOST}`;

function walkHtml(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) {
      walkHtml(abs, out);
    } else if (entry.isFile() && entry.name.endsWith('.html')) {
      out.push(abs);
    }
  }
  return out;
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

if (!existsSync(DOCS)) {
  console.error('docs/ directory not found. Run `npm run docs` first.');
  process.exit(1);
}

writeFileSync(join(DOCS, 'CNAME'), `${HOST}\n`, 'utf8');

for (const name of ['llms.txt', 'llms-full.txt']) {
  const src = join(ROOT, name);
  if (!existsSync(src)) {
    throw new Error(`Missing required root file: ${name}`);
  }
  copyFileSync(src, join(DOCS, name));
}

const robots = `User-agent: *\nAllow: /\n\nSitemap: ${BASE}/sitemap.xml\n`;
writeFileSync(join(DOCS, 'robots.txt'), robots, 'utf8');

const htmlFiles = walkHtml(DOCS)
  .map((abs) => relative(DOCS, abs).split('\\').join('/'))
  .sort();

const urls = htmlFiles.map((rel) => {
  if (rel === 'index.html') return `${BASE}/`;
  return `${BASE}/${rel}`;
});

const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...urls.map((loc) => `  <url><loc>${escapeXml(loc)}</loc></url>`),
  '</urlset>',
  '',
].join('\n');

writeFileSync(join(DOCS, 'sitemap.xml'), sitemap, 'utf8');
console.log(
  `[postdocs] wrote docs/CNAME, docs/llms.txt, docs/llms-full.txt, docs/robots.txt, docs/sitemap.xml (${urls.length} URLs)`
);
