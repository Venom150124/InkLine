import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const zh = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/zh-CN.json'), 'utf8'));
const en = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/en.json'), 'utf8'));
const CJK_RE = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml; charset=utf-8'
};

let server;
let baseUrl;
let browser;

before(async () => {
  server = createServer((req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      let relative = pathname.replace(/^\/+/, '');
      if (!relative || relative.endsWith('/')) relative += 'index.html';
      let file = path.resolve(ROOT, relative);
      const rel = path.relative(ROOT, file);
      if (rel.startsWith('..') || path.isAbsolute(rel)) {
        res.writeHead(403).end('forbidden');
        return;
      }
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!fs.existsSync(file)) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('not found');
        return;
      }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    } catch (error) {
      res.writeHead(500).end(String(error));
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium-browser',
    args: ['--no-sandbox']
  });
});

after(async () => {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
});

async function withPage(fn, contextOptions = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...contextOptions });
  try {
    const page = await context.newPage();
    await fn(page, context);
  } finally {
    await context.close();
  }
}

const goto = async (page, pathname, options = {}) => {
  await page.goto(`${baseUrl}${pathname}`, { waitUntil: 'load', ...options });
};

const bodyText = (page) => page.evaluate(() => document.body.innerText);

test('E2E-01 Chinese root page renders complete Chinese content', async () => {
  await withPage(async (page) => {
    await goto(page, '/');
    assert.equal(await page.getAttribute('html', 'lang'), 'zh-CN');
    assert.equal(await page.title(), zh.meta.title);
    assert.ok((await page.textContent('h1')).includes('确定的交付'));
    assert.ok((await page.textContent('.hero-lead')).includes(zh.hero.lead.slice(0, 24)));
    const nav = await page.locator('.desktop-nav a').allTextContents();
    assert.deepEqual(nav.map((text) => text.trim()), zh.nav.items.map((item) => item.label));
    const text = await bodyText(page);
    assert.ok(!text.includes(en.hero.lead.slice(0, 32)), 'Chinese page must not leak English hero copy');
  });
});

test('E2E-02 English /en/ page renders complete English content without Chinese leakage', async () => {
  await withPage(async (page) => {
    await goto(page, '/en/');
    assert.equal(await page.getAttribute('html', 'lang'), 'en');
    assert.equal(await page.title(), en.meta.title);
    assert.ok((await page.textContent('h1')).includes('certain delivery'));
    assert.ok((await page.textContent('.hero-lead')).includes(en.hero.lead.slice(0, 32)));
    const nav = await page.locator('.desktop-nav a').allTextContents();
    assert.deepEqual(nav.map((text) => text.trim()), en.nav.items.map((item) => item.label));
    const text = (await bodyText(page)).replaceAll('中文', '').replaceAll('京ICP备17028945号-2', '');
    assert.ok(!CJK_RE.test(text), 'English page must not leak Chinese copy outside whitelist');
  });
});

test('E2E-03 language switch navigates between / and /en/ in both directions', async () => {
  await withPage(async (page) => {
    await goto(page, '/');
    await Promise.all([
      page.waitForURL(`${baseUrl}/en/`),
      page.click('.lang-switch--desktop a[hreflang="en"]')
    ]);
    assert.equal(await page.getAttribute('html', 'lang'), 'en');
    assert.ok((await page.textContent('h1')).includes('certain delivery'));

    await Promise.all([
      page.waitForURL(`${baseUrl}/`),
      page.click('.lang-switch--desktop a[hreflang="zh-CN"]')
    ]);
    assert.equal(await page.getAttribute('html', 'lang'), 'zh-CN');
    assert.ok((await page.textContent('h1')).includes('确定的交付'));
  });
});

test('E2E-04 language switch preserves query string and hash', async () => {
  await withPage(async (page) => {
    await goto(page, '/?utm_source=e2e#products');
    await Promise.all([
      page.waitForURL(/\/en\/\?utm_source=e2e#products$/),
      page.click('.lang-switch--desktop a[hreflang="en"]')
    ]);
    assert.equal(new URL(page.url()).search, '?utm_source=e2e');
    assert.equal(new URL(page.url()).hash, '#products');

    await Promise.all([
      page.waitForURL(/\/\?utm_source=e2e#products$/),
      page.click('.lang-switch--desktop a[hreflang="zh-CN"]')
    ]);
    assert.equal(new URL(page.url()).search, '?utm_source=e2e');
    assert.equal(new URL(page.url()).hash, '#products');
  });
});

test('E2E-05 aria-current and hreflang mark the active locale on desktop and mobile switches', async () => {
  await withPage(async (page) => {
    await goto(page, '/');
    for (const selector of ['.lang-switch--desktop', '.lang-switch--mobile']) {
      assert.equal(await page.getAttribute(`${selector} a[hreflang="zh-CN"]`, 'aria-current'), 'page');
      assert.equal(await page.getAttribute(`${selector} a[hreflang="en"]`, 'aria-current'), null);
    }
    await goto(page, '/en/');
    for (const selector of ['.lang-switch--desktop', '.lang-switch--mobile']) {
      assert.equal(await page.getAttribute(`${selector} a[hreflang="en"]`, 'aria-current'), 'page');
      assert.equal(await page.getAttribute(`${selector} a[hreflang="zh-CN"]`, 'aria-current'), null);
    }
  });
});

test('E2E-06 in-page navigation anchors resolve and scroll on both locales', async () => {
  await withPage(async (page) => {
    for (const pathname of ['/', '/en/']) {
      await goto(page, pathname);
      const hrefs = await page.locator('.desktop-nav a').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
      for (const href of hrefs) {
        assert.match(href, /^#[a-z-]+$/);
        assert.equal(await page.locator(href).count(), 1, `${pathname} missing target ${href}`);
      }
      await page.click('.desktop-nav a[href="#products"]');
      await page.waitForFunction(() => window.location.hash === '#products');
      await page.waitForFunction(() => document.getElementById('products').getBoundingClientRect().top < 300);
      const top = await page.locator('#products').evaluate((element) => element.getBoundingClientRect().top);
      assert.ok(top < 300, `${pathname} #products should scroll into view`);
    }
  });
});

test('E2E-07 Chinese product dialog shows localized details and restores focus', async () => {
  await withPage(async (page) => {
    await goto(page, '/');
    await page.click('[data-product="plugin"]');
    const dialog = page.locator('[data-product-dialog]');
    await dialog.waitFor({ state: 'visible' });
    assert.equal(await page.textContent('[data-dialog-title]'), zh.products.items.plugin.dialog.title);
    assert.equal(await page.textContent('[data-dialog-cn]'), zh.products.items.plugin.dialog.tagline);
    assert.equal(await page.locator('[data-dialog-list] li').count(), 4);
    assert.equal(await page.locator('[data-dialog-meta] span').count(), 3);
    await page.click('[data-dialog-close]');
    await dialog.waitFor({ state: 'hidden' });
    const focused = await page.evaluate(() => document.activeElement?.dataset.product);
    assert.equal(focused, 'plugin');
  });
});

test('E2E-08 English product dialog shows English details and no Chinese', async () => {
  await withPage(async (page) => {
    await goto(page, '/en/');
    await page.click('[data-product="cli"]');
    const dialog = page.locator('[data-product-dialog]');
    await dialog.waitFor({ state: 'visible' });
    assert.equal(await page.textContent('[data-dialog-title]'), en.products.items.cli.dialog.title);
    assert.equal(await page.textContent('[data-dialog-cn]'), en.products.items.cli.dialog.tagline);
    assert.equal(await page.locator('[data-dialog-list] li').count(), 4);
    assert.equal(await page.locator('[data-dialog-meta] span').count(), 3);
    const text = await dialog.evaluate((element) => element.innerText);
    assert.ok(!CJK_RE.test(text), 'English dialog must not contain Chinese');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
  });
});

test('E2E-09 mobile menu opens, exposes locale switch and closes on Escape', async () => {
  await withPage(async (page) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await goto(page, '/en/');
    const toggle = page.locator('[data-menu-toggle]');
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert.ok(await page.locator('[data-mobile-menu]').evaluate((element) => element.classList.contains('is-open')));
    assert.equal((await page.textContent('[data-menu-toggle] .sr-only')).trim(), en.ui.menuClose);
    assert.equal(await page.locator('[data-mobile-menu] a[hreflang="zh-CN"]').getAttribute('href'), `${baseUrl}/`);
    assert.equal(await page.locator('[data-mobile-menu] a[hreflang="en"]').getAttribute('aria-current'), 'page');
    await page.keyboard.press('Escape');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.ok(await toggle.evaluate((element) => element === document.activeElement));
  });
});

test('E2E-10 no-JavaScript rendering still exposes localized content and switch links', async () => {
  await withPage(async (page) => {
    await goto(page, '/en/');
    assert.equal(await page.getAttribute('html', 'lang'), 'en');
    assert.ok((await page.textContent('h1')).includes('certain delivery'));
    assert.equal(await page.locator('.desktop-nav a').count(), 5);
    assert.equal(await page.locator('[data-product="plugin"]').count(), 1);
    assert.equal(await page.locator('.lang-switch--desktop a[hreflang="zh-CN"]').getAttribute('href'), '../');
    assert.equal(await page.locator('.lang-switch--desktop a[hreflang="en"]').getAttribute('href'), './');
  }, { javaScriptEnabled: false });
});

test('E2E-11 every referenced local asset returns HTTP 200 on both locales', async () => {
  await withPage(async (page) => {
    for (const pathname of ['/', '/en/']) {
      await goto(page, pathname);
      const urls = await page.evaluate(() => [...new Set([
        ...Array.from(document.querySelectorAll('script[src]'), (node) => node.src),
        ...Array.from(document.querySelectorAll('link[href]'), (node) => node.href),
        ...Array.from(document.querySelectorAll('img[src]'), (node) => node.src)
      ])]);
      for (const url of urls) {
        const response = await page.request.get(url);
        assert.equal(response.status(), 200, `${pathname}: ${url}`);
      }
    }
  });
});

test('E2E-12 responsive layouts avoid overflow from 390 to 1440 px', async () => {
  await withPage(async (page) => {
    for (const pathname of ['/', '/en/']) {
      for (const width of [390, 768, 900, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await goto(page, pathname);
        const layout = await page.evaluate(() => {
          const header = document.querySelector('.header-inner');
          return {
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            headerOverflow: header.scrollWidth - header.clientWidth,
            navVisible: getComputedStyle(document.querySelector('.desktop-nav')).display !== 'none',
            toggleVisible: getComputedStyle(document.querySelector('.menu-toggle')).display !== 'none'
          };
        });
        assert.ok(layout.overflow <= 1, `${pathname} overflows by ${layout.overflow}px at ${width}px`);
        assert.ok(layout.headerOverflow <= 1, `${pathname} header overflows by ${layout.headerOverflow}px at ${width}px`);
        assert.ok(layout.navVisible || layout.toggleVisible, `${pathname} has no usable navigation at ${width}px`);
      }
    }
  });
});

test('E2E-13 reduced-motion visitors get final counters and visible reveal content', async () => {
  await withPage(async (page) => {
    await goto(page, '/en/');
    const revealTotal = await page.locator('[data-reveal]').count();
    const revealVisible = await page.locator('[data-reveal].is-visible').count();
    assert.ok(revealTotal > 0);
    assert.equal(revealVisible, revealTotal, 'reduced motion should reveal all content immediately');
    const counterCount = await page.locator('[data-count]').count();
    for (let index = 0; index < counterCount; index += 1) {
      await page.locator('[data-count]').nth(index).scrollIntoViewIfNeeded();
    }
    await page.waitForTimeout(150);
    const counters = await page.locator('[data-count]').evaluateAll((elements) => elements.map((element) => {
      const target = parseFloat(element.dataset.count);
      const decimals = parseInt(element.dataset.decimals || '0', 10);
      const suffix = element.dataset.suffix || '';
      const fixed = decimals > 0 ? target.toFixed(decimals) : String(Math.round(target));
      const expected = decimals
        ? `${Number(fixed.split('.')[0]).toLocaleString('en-US')}.${fixed.split('.')[1]}${suffix}`
        : `${Number(fixed).toLocaleString('en-US')}${suffix}`;
      return { text: element.textContent, expected };
    }));
    assert.ok(counters.length > 0);
    for (const counter of counters) assert.equal(counter.text, counter.expected);
  }, { reducedMotion: 'reduce' });
});

test('E2E-14 missing i18n product pack falls back to card copy and logs a diagnosable error', async () => {
  await withPage(async (page) => {
    const errors = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.addInitScript(() => {
      Object.defineProperty(window, 'AIXCODER_I18N', {
        configurable: true,
        get: () => undefined,
        set: () => {}
      });
    });
    await goto(page, '/');
    const cardName = (await page.textContent('[data-product="plugin"] .p-name')).trim();
    await page.click('[data-product="plugin"]');
    await page.locator('[data-product-dialog]').waitFor({ state: 'visible' });
    assert.equal(await page.textContent('[data-dialog-title]'), cardName);
    assert.equal(await page.locator('[data-dialog-list] li').count(), 0);
    assert.ok(errors.some((text) => text.includes('Missing i18n product data')), `captured: ${errors.join(' | ')}`);
  });
});

test('E2E-15 meta, Open Graph, JSON-LD and language packs match the active locale', async () => {
  await withPage(async (page) => {
    for (const [pathname, content, other] of [['/', zh, en], ['/en/', en, zh]]) {
      await goto(page, pathname);
      assert.equal(await page.getAttribute('meta[property="og:locale"]', 'content'), content.ogLocale);
      assert.equal(await page.getAttribute('meta[property="og:locale:alternate"]', 'content'), other.ogLocale);
      assert.equal(await page.getAttribute('meta[name="description"]', 'content'), content.meta.description);
      assert.equal(await page.getAttribute('meta[name="twitter:card"]', 'content'), 'summary_large_image');
      const jsonLd = JSON.parse(await page.textContent('script[type="application/ld+json"]'));
      assert.equal(jsonLd['@type'], 'Organization');
      assert.equal(jsonLd.inLanguage, content.htmlLang);
      assert.equal(jsonLd.name, content.meta.orgName);
      const pack = await page.evaluate(() => window.AIXCODER_I18N);
      assert.equal(pack.locale, content.locale);
      assert.deepEqual(Object.keys(pack.products).sort(), ['cli', 'math', 'plugin', 'requirement', 'test', 'wiki']);
    }
  });
});
