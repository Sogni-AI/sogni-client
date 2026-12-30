#!/usr/bin/env node

import { copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const DOCS = join(ROOT, 'docs');
const HOST = 'sdk-docs.sogni.ai';
const BASE = `https://${HOST}`;
const MIN_SYMBOL_CONTENT_CHARS = 800;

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

function mainContentLength(html) {
  const match = html.match(/<div class="col-content">([\s\S]*?)<div class="col-sidebar">/);
  const body = match ? match[1] : html;
  return body
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim().length;
}

function isSitemapCandidate(rel, abs) {
  if (rel.includes('_internal_')) return false;
  if (!rel.includes('/')) return true;
  if (rel.startsWith('classes/') || rel.startsWith('enums/')) return true;
  const html = readFileSync(abs, 'utf8');
  return mainContentLength(html) >= MIN_SYMBOL_CONTENT_CHARS;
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
  .map((abs) => ({ abs, rel: relative(DOCS, abs).split('\\').join('/') }))
  .filter(({ rel, abs }) => isSitemapCandidate(rel, abs))
  .map(({ rel }) => rel)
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
