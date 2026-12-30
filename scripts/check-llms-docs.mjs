#!/usr/bin/env node

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const DOCS = join(ROOT, 'docs');

const failures = [];

for (const name of ['llms.txt', 'llms-full.txt']) {
  const rootPath = join(ROOT, name);
  const docsPath = join(DOCS, name);
  if (!existsSync(rootPath)) {
    failures.push(`Missing root ${name}`);
    continue;
  }
  if (!existsSync(docsPath)) {
    failures.push(`Missing docs/${name} — run \`npm run docs\` to rebuild sdk-docs.sogni.ai`);
    continue;
  }
  const rootContent = readFileSync(rootPath, 'utf8');
  const docsContent = readFileSync(docsPath, 'utf8');
  if (rootContent !== docsContent) {
    failures.push(`docs/${name} is out of sync with root ${name} — run \`npm run docs\``);
  }
}

const llms = readFileSync(join(ROOT, 'llms.txt'), 'utf8');
if (/Current package:\s*4\./i.test(llms)) {
  failures.push('llms.txt still declares a stale 4.x package version');
}

for (const name of ['CNAME', 'robots.txt', 'sitemap.xml']) {
  if (!existsSync(join(DOCS, name))) {
    failures.push(`Missing docs/${name} — run \`npm run docs\``);
  }
}

const sitemapPath = join(DOCS, 'sitemap.xml');
if (existsSync(sitemapPath)) {
  const sitemapXml = readFileSync(sitemapPath, 'utf8');
  if (sitemapXml.includes('_internal_')) {
    failures.push('docs/sitemap.xml must not list _internal_ TypeDoc pages — run `npm run postdocs`');
  }
}

if (failures.length) {
  for (const failure of failures) console.error(`✗ ${failure}`);
  process.exit(1);
}

console.log('✓ sdk-docs discovery assets (llms.txt, llms-full.txt, robots.txt, sitemap.xml) are in sync');
