import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const zh = JSON.parse(read('content/zh-CN.json'));
const en = JSON.parse(read('content/en.json'));
const PRODUCT_KEYS = ['plugin', 'cli', 'test', 'wiki', 'requirement', 'math'];
const CJK_RE = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u;

const flatten = (value, prefix = '', out = new Map()) => {
  if (value && typeof value === 'object') {
    if (Array.isArray(value)) value.forEach((item, index) => flatten(item, `${prefix}${prefix ? '.' : ''}${index}`, out));
    else Object.entries(value).forEach(([key, item]) => flatten(item, `${prefix}${prefix ? '.' : ''}${key}`, out));
  } else {
    out.set(prefix, value);
  }
  return out;
};

const parsePack = (file) => {
  const source = read(file);
  const match = source.match(/window\.AIXCODER_I18N\s*=\s*([\s\S]*);\s*$/);
  assert.ok(match, `${file} should assign window.AIXCODER_I18N`);
  return JSON.parse(match[1]);
};

test('content sources are structurally aligned and complete', () => {
  const zhFlat = flatten(zh);
  const enFlat = flatten(en);
  assert.deepEqual([...enFlat.keys()].sort(), [...zhFlat.keys()].sort(), 'zh/en must expose identical key paths');
  for (const [key, value] of zhFlat) {
    assert.ok(value !== null && String(value).trim() !== '', `zh-CN content empty at ${key}`);
    assert.equal(typeof enFlat.get(key), typeof value, `type mismatch at ${key}`);
  }
  for (const locale of [zh, en]) {
    assert.deepEqual(locale.products.order, PRODUCT_KEYS);
    assert.deepEqual(Object.keys(locale.products.items).sort(), [...PRODUCT_KEYS].sort());
    for (const key of PRODUCT_KEYS) {
      const item = locale.products.items[key];
      assert.equal(item.tags.length, 3, `${locale.locale}.${key}.tags`);
      assert.equal(item.dialog.points.length, 4, `${locale.locale}.${key}.dialog.points`);
      assert.equal(item.dialog.meta.length, 3, `${locale.locale}.${key}.dialog.meta`);
    }
    assert.equal(locale.cases.items.length, 4);
    assert.equal(locale.about.timeline.length, 4);
  }
});

test('english content contains no Chinese outside the legal whitelist', () => {
  for (const [key, value] of flatten(en)) {
    if (typeof value !== 'string' || !CJK_RE.test(value)) continue;
    assert.equal(key, 'footer.beianLabel', `unexpected CJK in en content at ${key}: ${value}`);
  }
});

test('generated pages use locale-correct lang, meta and content', () => {
  const cases = [
    { file: 'index.html', content: zh, other: en },
    { file: 'en/index.html', content: en, other: zh }
  ];
  for (const { file, content, other } of cases) {
    const html = read(file);
    assert.match(html, new RegExp(`<html lang="${content.htmlLang}">`), `${file} html lang`);
    assert.ok(html.includes(`<title>${content.meta.title}</title>`), `${file} title`);
    assert.ok(html.includes(`name="description" content="${content.meta.description}"`), `${file} description`);
    assert.ok(html.includes(`property="og:locale" content="${content.ogLocale}"`), `${file} og:locale`);
    assert.ok(html.includes(`property="og:locale:alternate" content="${other.ogLocale}"`), `${file} og:locale:alternate`);
    assert.ok(!/\{\{/.test(html), `${file} must not contain unresolved template tokens`);
    assert.ok(html.includes(`inLanguage": "${content.htmlLang}"`), `${file} JSON-LD inLanguage`);
  }
});

test('english page has no CJK outside language switch and ICP license', () => {
  const html = read('en/index.html')
    .replace(/<a\b[^>]*lang="zh-CN"[^>]*>[\s\S]*?<\/a>/g, '')
    .replaceAll('京ICP备17028945号-2', '');
  const offending = html.split('\n').filter((line) => CJK_RE.test(line));
  assert.deepEqual(offending, [], 'en/index.html must not leak Chinese copy');
});

test('generated language packs match the documented contract', () => {
  const packs = { 'zh-CN': parsePack('assets/js/i18n/zh-CN.js'), en: parsePack('assets/js/i18n/en.js') };
  for (const [locale, pack] of Object.entries(packs)) {
    assert.equal(pack.locale, locale);
    assert.equal(typeof pack.ui.menuOpen, 'string');
    assert.equal(typeof pack.ui.menuClose, 'string');
    assert.deepEqual(Object.keys(pack.products).sort(), [...PRODUCT_KEYS].sort());
    for (const key of PRODUCT_KEYS) {
      assert.equal(pack.products[key].points.length, 4);
      assert.equal(pack.products[key].meta.length, 3);
    }
  }
  assert.equal(packs['zh-CN'].products.plugin.name, zh.products.items.plugin.dialog.title);
  assert.equal(packs.en.products.plugin.name, en.products.items.plugin.dialog.title);
});

test('local assets and in-page anchors referenced by generated html resolve', () => {
  for (const file of ['index.html', 'en/index.html']) {
    const html = read(file);
    const base = path.dirname(path.join(ROOT, file));
    const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1])
      .filter((ref) => ref && !ref.startsWith('#') && !ref.startsWith('http') && !ref.startsWith('mailto:') && !ref.startsWith('//') && !ref.startsWith('data:'));
    for (const ref of refs) {
      assert.ok(fs.existsSync(path.resolve(base, ref.split(/[?#]/)[0])), `${file}: missing ${ref}`);
    }
    const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]));
    for (const [, anchor] of html.matchAll(/href="#([^"]+)"/g)) {
      assert.ok(ids.has(anchor), `${file}: anchor #${anchor} has no target`);
    }
  }
});

test('build --check reports generated files are up to date', () => {
  const result = spawnSync(process.execPath, ['scripts/build-i18n.mjs', '--check'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /check ok/);
});

test('production build emits canonical, hreflang, og:url and sitemap in an isolated checkout', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'inkline-i18n-'));
  try {
    fs.cpSync(ROOT, tmp, {
      recursive: true,
      filter: (src) => !/[/\\](?:\.git|node_modules|sitemap\.xml)(?:[/\\]|$)/.test(src)
    });
    const env = { ...process.env, SITE_ORIGIN: 'https://www.aixcoder.com', SITE_BASE_PATH: '/' };
    const run = (args, runEnv = env) => spawnSync(process.execPath, ['scripts/build-i18n.mjs', ...args], { cwd: tmp, env: runEnv, encoding: 'utf8' });
    const missingOrigin = run([], { ...process.env, SITE_ORIGIN: '' });
    assert.equal(missingOrigin.status, 0, 'origin-less build remains supported for local preview');
    assert.match(missingOrigin.stderr, /SITE_ORIGIN is not set/);

    const strict = run(['--require-origin'], { ...process.env, SITE_ORIGIN: '' });
    assert.notEqual(strict.status, 0, '--require-origin should fail without SITE_ORIGIN');

    const built = run(['--require-origin']);
    assert.equal(built.status, 0, built.stderr || built.stdout);

    const index = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8');
    const enIndex = fs.readFileSync(path.join(tmp, 'en/index.html'), 'utf8');
    const sitemap = fs.readFileSync(path.join(tmp, 'sitemap.xml'), 'utf8');
    for (const html of [index, enIndex]) {
      assert.match(html, /<link rel="canonical" href="https:\/\/www\.aixcoder\.com\/(?:en\/)?">/);
      assert.ok(html.includes('hreflang="zh-CN" href="https://www.aixcoder.com/"'));
      assert.ok(html.includes('hreflang="en" href="https://www.aixcoder.com/en/"'));
      assert.ok(html.includes('hreflang="x-default" href="https://www.aixcoder.com/"'));
      assert.match(html, /property="og:url" content="https:\/\/www\.aixcoder\.com\/(?:en\/)?">/);
      assert.ok(html.includes('property="og:image" content="https://www.aixcoder.com/'));
    }
    assert.ok(sitemap.includes('<loc>https://www.aixcoder.com/</loc>'));
    assert.ok(sitemap.includes('<loc>https://www.aixcoder.com/en/</loc>'));
    assert.ok(sitemap.includes('hreflang="en" href="https://www.aixcoder.com/en/"'));

    const check = run(['--check']);
    assert.equal(check.status, 0, check.stderr || check.stdout);

    fs.appendFileSync(path.join(tmp, 'en/index.html'), '<!-- drift -->');
    const stale = run(['--check']);
    assert.notEqual(stale.status, 0, '--check must detect stale generated output');
    assert.match(stale.stderr + stale.stdout, /stale/i);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
