(() => {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Header state + scroll progress ---------- */
  const header = document.querySelector('[data-header]');
  const progress = document.querySelector('.scroll-progress span');
  let ticking = false;

  const onScroll = () => {
    if (ticking) return;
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
  const setMenu = (open) => {
    if (!menuToggle || !mobileMenu) return;
    menuToggle.setAttribute('aria-expanded', String(open));
    mobileMenu.classList.toggle('is-open', open);
    mobileMenu.toggleAttribute('inert', !open);
    document.body.classList.toggle('menu-open', open);
    const label = menuToggle.querySelector('.sr-only');
    if (label) label.textContent = open ? '关闭菜单' : '打开菜单';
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
  const PRODUCTS = {
    plugin: {
      index: '01',
      name: 'CodeAgent Plugin',
      cn: 'IDE 内的团队级编码智能体',
      desc: '覆盖 VS Code 与 JetBrains 两大主流 IDE。Agent / Plan / Ask 三种模式按任务复杂度自由切换，既能做跨文件改动与终端、MCP 工具调用，也能完成项目级代码库理解与补全。',
      points: [
        '三种工作模式：Agent 自主执行、Plan 先规划后执行、Ask 只读问答。',
        '跨文件改动、终端命令与 MCP 工具调用，完整运行在企业内网。',
        '调用企业自有模型与知识库，团队经验可封装为自定义智能体统一下发。',
        'AI 生成的每处改动都可逐一复审、一键采纳或驳回，大小模型协同控制算力成本。'
      ],
      meta: ['交付形态 · IDE 插件', '部署 · 全内网私有化', '适用 · 企业研发团队']
    },
    cli: {
      index: '02',
      name: 'CodeAgent CLI',
      cn: '终端里的编码智能体',
      desc: '把编码智能体放进终端。支持自然语言对话与跨文件、跨仓库批量改动，可被 shell 脚本、Makefile 与 CI 流水线直接调用，与 Plugin 同源共享模型与能力。',
      points: [
        '自然语言驱动的跨文件、跨仓库批量改动。',
        '可作为 shell、Makefile 或 CI 流水线中的一步自动执行。',
        '与 CodeAgent Plugin 同源，共享企业模型、知识与配置。',
        '适合终端重度用户、平台工程与自动化团队。'
      ],
      meta: ['交付形态 · 命令行工具', '集成 · shell / CI', '适用 · 平台工程与自动化']
    },
    test: {
      index: '03',
      name: 'TestAgent',
      cn: '软件测试智能体',
      desc: '面向研发团队的软件测试智能体，覆盖单元、集成与系统测试。从需求文档出发自动生成测试用例与脚本，执行并反馈结果，形成完整的测试闭环。',
      points: [
        '需求 → 用例 → 脚本 → 执行，全流程自动生成与验证。',
        '单元、集成、系统测试全覆盖，适配企业既有测试框架。',
        '测试结果回流，辅助定位问题并驱动修复迭代。',
        '已在通信行业规模化落地，测试用例接受率 70%+。'
      ],
      meta: ['交付形态 · 测试智能体', '覆盖 · 单元 / 集成 / 系统', '成效 · 用例接受率 70%+']
    },
    wiki: {
      index: '04',
      name: 'CodeWiki',
      cn: '代码库分析与文档智能体',
      desc: '全面解析项目架构与代码逻辑，自动生成项目级高质量文档。文档随代码变更实时更新，并在企业内网共享，让代码库从个人资产变成组织知识。',
      points: [
        '自动解析项目架构、模块依赖与核心调用链。',
        '生成项目级文档，并随代码变更实时更新。',
        '企业内网共享，支持团队知识复用与交接。',
        '与代码库分析能力协同，帮助智能体真正读懂企业代码。'
      ],
      meta: ['交付形态 · 文档智能体', '部署 · 企业内网', '适用 · 架构治理与知识沉淀']
    },
    requirement: {
      index: '05',
      name: 'Requirement Agent',
      cn: '需求智能体',
      desc: '用 AI 重塑软件需求与设计，把研发过程中的「翻译损耗」转化为可管理的过程。AI 深度融入需求挖掘、梳理、生成与管理全生命周期，让需求到实现可控、可追溯。',
      points: [
        '需求挖掘、澄清、拆解与文档生成。',
        '从需求到设计、任务与实现的链路追溯。',
        '降低业务与研发之间的信息损耗。',
        '融入企业既有需求管理流程，而非另起一套。'
      ],
      meta: ['交付形态 · 需求智能体', '覆盖 · 需求全生命周期', '价值 · 可追溯的研发链路']
    },
    math: {
      index: '06',
      name: 'Math2Code',
      cn: '公式与算法规约 → 工程代码',
      desc: '规则引擎与大模型结合，将 LaTeX、设计文档、论文中的复杂公式与算法规约转换为高可靠工程代码。代码与公式双向溯源，适合算法密集型与高可信场景。',
      points: [
        '解析 LaTeX、设计文档与论文中的复杂公式。',
        '生成可运行的工程代码，并配套测试校验闭环。',
        '代码与公式双向溯源，便于审查、验证与维护。',
        '面向航天、能源等算法与可靠性要求高的领域。'
      ],
      meta: ['交付形态 · 代码生成智能体', '输入 · LaTeX / 设计文档', '特性 · 代码与公式双向溯源']
    }
  };

  const dialog = document.querySelector('[data-product-dialog]');
  let dialogTrigger = null;

  const fillDialog = (product) => {
    if (!dialog) return;
    dialog.querySelector('[data-dialog-index]').textContent = product.index;
    dialog.querySelector('[data-dialog-kicker]').textContent = `PRODUCT / ${product.index}`;
    dialog.querySelector('[data-dialog-title]').textContent = product.name;
    dialog.querySelector('[data-dialog-cn]').textContent = product.cn;
    dialog.querySelector('[data-dialog-desc]').textContent = product.desc;
    const list = dialog.querySelector('[data-dialog-list]');
    list.replaceChildren(...product.points.map((point) => {
      const li = document.createElement('li');
      li.textContent = point;
      return li;
    }));
    const meta = dialog.querySelector('[data-dialog-meta]');
    meta.replaceChildren(...product.meta.map((item) => {
      const span = document.createElement('span');
      span.textContent = item;
      return span;
    }));
    dialog.querySelector('.dialog-body').scrollTop = 0;
  };

  document.querySelectorAll('[data-product]').forEach((card) => {
    card.addEventListener('click', () => {
      const product = PRODUCTS[card.dataset.product];
      if (!product || !dialog) return;
      dialogTrigger = card;
      fillDialog(product);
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
