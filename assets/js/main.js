(() => {
  'use strict';

  const I18N = window.AIXCODER_I18N || { ui: {}, products: {} };
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Header state + scroll progress ---------- */
  const header = document.querySelector('[data-header]');
  const progress = document.querySelector('.scroll-progress span');
  let ticking = false;

  const onScroll = () => {
    if (!header || ticking) return;
    ticking = true;
    window.requestAnimationFrame(() => {
      const y = window.scrollY || document.documentElement.scrollTop;
      header.classList.toggle('is-scrolled', y > 12);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (progress) progress.style.width = `${max > 0 ? Math.min(100, (y / max) * 100) : 0}%`;
      ticking = false;
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- Mobile menu ---------- */
  const menuToggle = document.querySelector('[data-menu-toggle]');
  const mobileMenu = document.querySelector('[data-mobile-menu]');
  const openLabel = menuToggle?.dataset.labelOpen || I18N.ui.menuOpen || '';
  const closeLabel = menuToggle?.dataset.labelClose || I18N.ui.menuClose || '';
  const setMenu = (open) => {
    if (!menuToggle || !mobileMenu) return;
    menuToggle.setAttribute('aria-expanded', String(open));
    mobileMenu.classList.toggle('is-open', open);
    mobileMenu.toggleAttribute('inert', !open);
    document.body.classList.toggle('menu-open', open);
    const label = menuToggle.querySelector('.sr-only');
    if (label) label.textContent = open ? closeLabel : openLabel;
  };
  menuToggle?.addEventListener('click', () => {
    setMenu(menuToggle.getAttribute('aria-expanded') !== 'true');
  });
  mobileMenu?.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => setMenu(false)));
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menuToggle?.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
      menuToggle.focus();
    }
  });
  window.matchMedia('(min-width: 861px)').addEventListener('change', (event) => {
    if (event.matches) setMenu(false);
  });

  /* ---------- Language switch links keep query + hash ---------- */
  const syncLangLinks = () => {
    document.querySelectorAll('[data-lang-switch] a').forEach((link) => {
      const url = new URL(link.getAttribute('href'), window.location.href);
      url.search = window.location.search;
      url.hash = window.location.hash;
      link.href = url.href;
    });
  };
  syncLangLinks();
  window.addEventListener('hashchange', syncLangLinks);

  /* ---------- Reveal on scroll ---------- */
  const revealItems = Array.from(document.querySelectorAll('[data-reveal]'));
  if (reduceMotion || !('IntersectionObserver' in window)) {
    revealItems.forEach((el) => el.classList.add('is-visible'));
  } else {
    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -4% 0px' });
    revealItems.forEach((el) => revealObserver.observe(el));
  }

  /* ---------- Number counters ---------- */
  const formatNumber = (value, decimals) => {
    const fixed = decimals > 0 ? value.toFixed(decimals) : String(Math.round(value));
    if (!decimals) return Number(fixed).toLocaleString('en-US');
    const [int, dec] = fixed.split('.');
    return `${Number(int).toLocaleString('en-US')}.${dec}`;
  };
  const counters = Array.from(document.querySelectorAll('[data-count]'));
  const animateCount = (el) => {
    const target = parseFloat(el.dataset.count);
    const decimals = parseInt(el.dataset.decimals || '0', 10);
    const suffix = el.dataset.suffix || '';
    if (Number.isNaN(target)) return;
    if (reduceMotion) {
      el.textContent = formatNumber(target, decimals) + suffix;
      return;
    }
    const duration = 1300;
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = formatNumber(target * eased, decimals) + suffix;
      if (p < 1) requestAnimationFrame(tick);
      else el.textContent = formatNumber(target, decimals) + suffix;
    };
    requestAnimationFrame(tick);
  };
  if (counters.length) {
    if (!('IntersectionObserver' in window)) counters.forEach(animateCount);
    else {
      const counterObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            animateCount(entry.target);
            counterObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.5 });
      counters.forEach((el) => counterObserver.observe(el));
    }
  }

  /* ---------- Active navigation ---------- */
  const navLinks = Array.from(document.querySelectorAll('.desktop-nav a'));
  const sectionIds = ['approach', 'products', 'platform', 'cases', 'about'];
  const sections = sectionIds.map((id) => document.getElementById(id)).filter(Boolean);
  if (sections.length && 'IntersectionObserver' in window) {
    const navObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        navLinks.forEach((link) => {
          link.classList.toggle('is-active', link.getAttribute('href') === `#${entry.target.id}`);
        });
      });
    }, { rootMargin: '-35% 0px -55% 0px', threshold: 0 });
    sections.forEach((section) => navObserver.observe(section));
  }

  /* ---------- Product dialogs ---------- */
  const dialog = document.querySelector('[data-product-dialog]');
  let dialogTrigger = null;

  const cardFallback = (card) => ({
    index: card.querySelector('.p-index')?.textContent || '',
    kicker: '',
    name: card.querySelector('.p-name')?.textContent?.trim() || '',
    tagline: card.querySelector('.p-cn')?.textContent || '',
    desc: card.querySelector('.p-desc')?.textContent || '',
    points: [],
    meta: []
  });

  const fillDialog = (product) => {
    if (!dialog) return;
    dialog.querySelector('[data-dialog-index]').textContent = product.index || '';
    dialog.querySelector('[data-dialog-kicker]').textContent = product.kicker || '';
    dialog.querySelector('[data-dialog-title]').textContent = product.name || '';
    dialog.querySelector('[data-dialog-cn]').textContent = product.tagline || '';
    dialog.querySelector('[data-dialog-desc]').textContent = product.desc || '';
    const list = dialog.querySelector('[data-dialog-list]');
    list.replaceChildren(...(product.points || []).map((point) => {
      const li = document.createElement('li');
      li.textContent = point;
      return li;
    }));
    const meta = dialog.querySelector('[data-dialog-meta]');
    meta.replaceChildren(...(product.meta || []).map((item) => {
      const span = document.createElement('span');
      span.textContent = item;
      return span;
    }));
    dialog.querySelector('.dialog-body').scrollTop = 0;
  };

  document.querySelectorAll('[data-product]').forEach((card) => {
    card.addEventListener('click', () => {
      const key = card.dataset.product;
      const product = I18N.products?.[key];
      if (!product) {
        console.error(`Missing i18n product data for "${key}"; falling back to localized card content.`);
      }
      const payload = product || cardFallback(card);
      if (!payload || !dialog) return;
      dialogTrigger = card;
      fillDialog(payload);
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    });
  });

  if (dialog) {
    dialog.querySelectorAll('[data-dialog-close]').forEach((button) => {
      button.addEventListener('click', () => dialog.close());
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      dialogTrigger?.focus({ preventScroll: true });
      dialogTrigger = null;
    });
  }
})();
