#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATE_PATH = path.join(ROOT, 'src/index.template.html');
const CONTENT_DIR = path.join(ROOT, 'content');
const LOCALES = [
  { file: 'zh-CN.json', locale: 'zh-CN', output: 'index.html', root: '', prefix: '' },
  { file: 'en.json', locale: 'en', output: 'en/index.html', root: '../', prefix: 'en/' }
];
const PRODUCT_KEYS = ['plugin', 'cli', 'test', 'wiki', 'requirement', 'math'];
const GENERATED_HEADER = '<!-- GENERATED FILE. Edit src/index.template.html and content/*.json, then run node scripts/build-i18n.mjs. -->\n';
const CJK_RE = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u;

const read = (file) => fs.readFileSync(file, 'utf8');
const writeIfChanged = (file, content) => {
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  if (current === content) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return true;
};
const escapeHtml = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');
const escapeJsonForHtml = (value) => JSON.stringify(value, null, 2).replaceAll('<', '\\u003c');

export const flatten = (value, prefix = '', out = new Map()) => {
  if (value && typeof value === 'object') {
    if (Array.isArray(value)) value.forEach((item, index) => flatten(item, `${prefix}${prefix ? '.' : ''}${index}`, out));
    else Object.entries(value).forEach(([key, item]) => flatten(item, `${prefix}${prefix ? '.' : ''}${key}`, out));
  } else {
    out.set(prefix, value);
  }
  return out;
};

const assertSameShape = (a, b, keyPath = '') => {
  const type = (value) => Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value;
  if (type(a) !== type(b)) throw new Error(`Content shape mismatch at ${keyPath || '<root>'}: ${type(a)} vs ${type(b)}`);
  if (Array.isArray(a)) {
    if (a.length !== b.length) throw new Error(`Content array length mismatch at ${keyPath}: ${a.length} vs ${b.length}`);
    a.forEach((item, index) => assertSameShape(item, b[index], `${keyPath}[${index}]`));
    return;
  }
  if (a && typeof a === 'object') {
    const aKeys = Object.keys(a).sort();
    const bKeys = Object.keys(b).sort();
    const missing = aKeys.filter((key) => !bKeys.includes(key));
    const extra = bKeys.filter((key) => !aKeys.includes(key));
    if (missing.length || extra.length) throw new Error(`Content key mismatch at ${keyPath || '<root>'}: missing ${missing.join(', ') || '-'} extra ${extra.join(', ') || '-'}`);
    aKeys.forEach((key) => assertSameShape(a[key], b[key], `${keyPath}.${key}`));
    return;
  }
  if (typeof a === 'string' && !a.trim()) throw new Error(`Empty required content at ${keyPath}`);
};

const assertNoCjk = (content, label) => {
  for (const [key, value] of flatten(content)) {
    if (typeof value !== 'string' || !CJK_RE.test(value)) continue;
    if (key === 'footer.beianLabel') continue;
    throw new Error(`${label} contains CJK outside whitelist at ${key}: ${value}`);
  }
};

const assertProducts = (content, label) => {
  if (JSON.stringify(content.products.order) !== JSON.stringify(PRODUCT_KEYS)) {
    throw new Error(`${label}: products.order must be ${PRODUCT_KEYS.join(', ')}`);
  }
  const itemKeys = Object.keys(content.products.items).sort();
  if (JSON.stringify(itemKeys) !== JSON.stringify([...PRODUCT_KEYS].sort())) {
    throw new Error(`${label}: products.items keys must match products.order`);
  }
  for (const key of PRODUCT_KEYS) {
    const item = content.products.items[key];
    if (item.tags.length !== 3) throw new Error(`${label}: ${key}.tags must contain 3 items`);
    if (item.dialog.points.length !== 4) throw new Error(`${label}: ${key}.dialog.points must contain 4 items`);
    if (item.dialog.meta.length !== 3) throw new Error(`${label}: ${key}.dialog.meta must contain 3 items`);
  }
};

const normalizeBasePath = (value = '/') => {
  let base = value.trim() || '/';
  if (!base.startsWith('/')) base = `/${base}`;
  if (!base.endsWith('/')) base = `${base}/`;
  return base.replaceAll(/\/{2,}/g, '/');
};
const absoluteUrl = (origin, basePath, relative = '') => {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}${basePath}${relative}`.replace(/([^:]\/)\/{2,}/g, '$1');
};

const parseArgs = (argv) => ({
  check: argv.includes('--check'),
  requireOrigin: argv.includes('--require-origin')
});

const build = ({ check = false, requireOrigin = false, env = process.env } = {}) => {
  const origin = (env.SITE_ORIGIN || '').trim().replace(/\/+$/, '');
  const basePath = normalizeBasePath(env.SITE_BASE_PATH || '/');
  if (requireOrigin && !origin) throw new Error('SITE_ORIGIN is required when --require-origin is set');
  const template = read(TEMPLATE_PATH);
  const contents = new Map();
  for (const item of LOCALES) {
    const content = JSON.parse(read(path.join(CONTENT_DIR, item.file)));
    contents.set(item.locale, content);
  }
  const [zh, en] = [contents.get('zh-CN'), contents.get('en')];

  assertSameShape(zh, en);
  assertNoCjk(en, 'content/en.json');
  assertProducts(zh, 'content/zh-CN.json');
  assertProducts(en, 'content/en.json');
  if (zh.htmlLang !== 'zh-CN' || zh.ogLocale !== 'zh_CN') throw new Error('content/zh-CN.json locale config is invalid');
  if (en.htmlLang !== 'en' || en.ogLocale !== 'en_US') throw new Error('content/en.json locale config is invalid');

  const mainJs = read(path.join(ROOT, 'assets/js/main.js'));
  const styles = read(path.join(ROOT, 'assets/css/styles.css'));
  const assetVersion = crypto.createHash('sha256')
    .update(template).update(read(path.join(CONTENT_DIR, 'zh-CN.json'))).update(read(path.join(CONTENT_DIR, 'en.json')))
    .update(mainJs).update(styles).digest('hex').slice(0, 8);

  const expectedGenerated = new Set(LOCALES.map((item) => path.join(ROOT, 'assets/js/i18n', `${item.locale}.js`)));
  const outputs = [];
  for (const item of LOCALES) {
    const content = contents.get(item.locale);
    const other = contents.get(item.locale === 'zh-CN' ? 'en' : 'zh-CN');
    const canonical = origin ? absoluteUrl(origin, basePath, item.prefix) : '';
    const zhUrl = origin ? absoluteUrl(origin, basePath, '') : '';
    const enUrl = origin ? absoluteUrl(origin, basePath, 'en/') : '';
    const ogImageUrl = origin ? absoluteUrl(origin, basePath, content.meta.ogImage) : `${item.root}${content.meta.ogImage}`;
    const seoHead = origin
      ? [
        `  <link rel="canonical" href="${escapeHtml(canonical)}">`,
        `  <link rel="alternate" hreflang="zh-CN" href="${escapeHtml(zhUrl)}">`,
        `  <link rel="alternate" hreflang="en" href="${escapeHtml(enUrl)}">`,
        `  <link rel="alternate" hreflang="x-default" href="${escapeHtml(zhUrl)}">`,
        `  <meta property="og:url" content="${escapeHtml(canonical)}">`
      ].join('\n')
      : '';
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: content.meta.orgName,
      alternateName: 'aiXcoder',
      foundingDate: '2017',
      description: content.meta.orgDescription,
      email: content.meta.orgEmail,
      url: canonical || content.links.officialSite,
      inLanguage: content.htmlLang
    };
    const tokens = flatten(content);
    tokens.set('root', item.root);
    tokens.set('locale', content.locale);
    tokens.set('assetVersion', assetVersion);
    tokens.set('ogLocale', content.ogLocale);
    tokens.set('ogLocaleAlternate', other.ogLocale);
    tokens.set('meta.ogImageUrl', ogImageUrl);
    tokens.set('meta.twitterImageUrl', ogImageUrl);
    tokens.set('seoHead', seoHead);
    tokens.set('jsonLd', escapeJsonForHtml(jsonLd));
    tokens.set('links.assessmentMailto', `mailto:business@aixcoder.com?subject=${encodeURIComponent(content.links.assessmentSubject)}`);
    tokens.set('links.productMailto', `mailto:business@aixcoder.com?subject=${encodeURIComponent(content.links.productSubject)}`);
    tokens.set('lang.zhHref', item.locale === 'zh-CN' ? './' : '../');
    tokens.set('lang.enHref', item.locale === 'zh-CN' ? 'en/' : './');
    tokens.set('lang.zhCurrent', item.locale === 'zh-CN' ? 'aria-current="page"' : '');
    tokens.set('lang.enCurrent', item.locale === 'en' ? 'aria-current="page"' : '');

    let html = template;
    const replaceToken = (raw, escaped) => {
      const value = tokens.get(raw.trim());
      if (value === undefined || value === null) throw new Error(`${item.locale}: unresolved token {{${raw.trim()}}}`);
      return escaped ? escapeHtml(value) : String(value);
    };
    html = html.replace(/\{\{\{([^{}]+)\}\}\}/g, (_, key) => replaceToken(key, false));
    html = html.replace(/\{\{([^{}]+)\}\}/g, (_, key) => replaceToken(key, true));
    if (/\{\{\{?[^{}]+\}\}\}/.test(html)) throw new Error(`${item.locale}: unresolved template token remains`);

    const localRefs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1])
      .filter((ref) => ref && !ref.startsWith('#') && !ref.startsWith('http') && !ref.startsWith('mailto:') && !ref.startsWith('//') && !ref.startsWith('data:'));
    for (const ref of localRefs) {
      const target = path.resolve(path.dirname(path.join(ROOT, item.output)), ref.split(/[?#]/)[0]);
      if (!fs.existsSync(target) && !expectedGenerated.has(target)) throw new Error(`${item.locale}: referenced local resource does not exist: ${ref}`);
    }
    const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]));
    for (const [, anchor] of html.matchAll(/href="#([^"]+)"/g)) {
      if (!ids.has(anchor)) throw new Error(`${item.locale}: anchor #${anchor} has no matching id`);
    }
    for (const match of html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)) {
      if (!/rel="[^"]*noopener/.test(match[0])) throw new Error(`${item.locale}: target=_blank link missing rel=noopener`);
    }
    if (item.locale === 'en') {
      const scan = html
        .replace(/<a\b[^>]*lang="zh-CN"[^>]*>[\s\S]*?<\/a>/g, '')
        .replaceAll('京ICP备17028945号-2', '');
      if (CJK_RE.test(scan)) {
        const lines = scan.split('\n').filter((line) => CJK_RE.test(line)).slice(0, 5);
        throw new Error(`en/index.html contains CJK outside whitelist:\n${lines.join('\n')}`);
      }
    }
    outputs.push({ path: path.join(ROOT, item.output), content: GENERATED_HEADER + html, label: item.output });

    const pack = {
      locale: content.locale,
      ui: {
        menuOpen: content.ui.menuOpen,
        menuClose: content.ui.menuClose,
        langSwitchLabel: content.ui.langSwitchLabel
      },
      products: Object.fromEntries(PRODUCT_KEYS.map((key) => {
        const itemContent = content.products.items[key];
        return [key, {
          index: itemContent.index,
          kicker: itemContent.dialog.kicker,
          name: itemContent.dialog.title,
          tagline: itemContent.dialog.tagline,
          desc: itemContent.dialog.desc,
          points: itemContent.dialog.points,
          meta: itemContent.dialog.meta
        }];
      }))
    };
    const packPath = path.join(ROOT, 'assets/js/i18n', `${content.locale}.js`);
    const packContent = `/* GENERATED FILE. Edit content/${item.file}, then run node scripts/build-i18n.mjs. */\nwindow.AIXCODER_I18N = ${JSON.stringify(pack, null, 2)};\n`;
    outputs.push({ path: packPath, content: packContent, label: path.relative(ROOT, packPath) });
  }

  if (origin) {
    const sitemap = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
      '  <url>',
      `    <loc>${escapeHtml(absoluteUrl(origin, basePath, ''))}</loc>`,
      `    <xhtml:link rel="alternate" hreflang="zh-CN" href="${escapeHtml(absoluteUrl(origin, basePath, ''))}"/>`,
      `    <xhtml:link rel="alternate" hreflang="en" href="${escapeHtml(absoluteUrl(origin, basePath, 'en/'))}"/>`,
      '  </url>',
      '  <url>',
      `    <loc>${escapeHtml(absoluteUrl(origin, basePath, 'en/'))}</loc>`,
      `    <xhtml:link rel="alternate" hreflang="zh-CN" href="${escapeHtml(absoluteUrl(origin, basePath, ''))}"/>`,
      `    <xhtml:link rel="alternate" hreflang="en" href="${escapeHtml(absoluteUrl(origin, basePath, 'en/'))}"/>`,
      '  </url>',
      '</urlset>',
      ''
    ].join('\n');
    outputs.push({ path: path.join(ROOT, 'sitemap.xml'), content: sitemap, label: 'sitemap.xml' });
  } else {
    console.warn('warning: SITE_ORIGIN is not set; canonical/hreflang/og:url/sitemap are omitted.');
  }

  if (check) {
    const stale = outputs.filter(({ path: file, content }) => !fs.existsSync(file) || read(file) !== content);
    if (stale.length) throw new Error(`Generated files are stale: ${stale.map(({ label }) => label).join(', ')}\nRun: node scripts/build-i18n.mjs`);
    console.log(`check ok: ${outputs.length} generated files are up to date (assetVersion ${assetVersion}).`);
    return { outputs, assetVersion, written: [] };
  }
  const written = outputs.filter(({ path: file, content }) => writeIfChanged(file, content)).map(({ label }) => label);
  console.log(`build ok: ${outputs.length} files, assetVersion ${assetVersion}, written ${written.length} (${written.join(', ') || 'no changes'}).`);
  return { outputs, assetVersion, written };
};

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    build(parseArgs(process.argv.slice(2)));
  } catch (error) {
    console.error(`build failed: ${error.message}`);
    process.exitCode = 1;
  }
}
