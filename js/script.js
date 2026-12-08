/* ==========================================================================
   CHETAN SHARMA — PORTFOLIO SCRIPTS (Vanilla JS, no dependencies)
   --------------------------------------------------------------------------
   Every module is independent and wrapped in a safe initialiser, so one
   failure never breaks the rest of the page. All content is already in the
   HTML — JavaScript only enhances it.

   Modules
   • Header      – scrolled state + scroll progress bar
   • Nav         – mobile menu (Esc / outside-click / link-click to close)
   • ScrollSpy   – highlights the active nav link while scrolling
   • Score       – Professional Effectiveness Score (see SCORE_MODEL)
   • Reveal      – scroll-reveal with stagger (IntersectionObserver)
   • Counters    – animated numbers 0 → target
   • Faq         – accessible accordion (multiple open, arrow-key support)
   • CardDetails – responsive details for Certifications and Career Journey
   • CertFilter  – certification category filters
   • SkillFilter – highlight skills by proficiency
   • BackToTop   – button + progress ring
   • Spotlight   – cursor-following glow on cards
   • Parallax    – subtle hero parallax
   • Utilities   – placeholder-link toast, copy email, footer year,
                   placeholder highlighter (?placeholders)
   ========================================================================== */

(() => {
  'use strict';

  /* ------------------------------------------------------------------------
     PROFESSIONAL EFFECTIVENESS SCORE — REPLACE / TUNE HERE
     ------------------------------------------------------------------------
     Values are read from the dashboard cards (data-metric + data-target in
     index.html), so updating a statistic automatically updates the score.

     For each input:  points = min(value / benchmark, 1) × weight
     Total score     = sum of points (weights add up to 100)

     • benchmark = the value that earns full points for that input
     • weight    = how much that input matters (all weights should total 100)
     • metrics   = one or more data-metric names whose values are summed
  ------------------------------------------------------------------------ */
  const SCORE_MODEL = {
    inputs: [
      { label: 'Years of experience',     metrics: ['experience'],               benchmark: 15, weight: 30 },
      { label: 'Certifications',          metrics: ['certifications'],           benchmark: 20, weight: 25 },
      { label: 'Skills',                  metrics: ['skills'],                   benchmark: 40, weight: 20 },
      { label: 'Projects + achievements', metrics: ['projects', 'achievements'], benchmark: 60, weight: 25 }
    ],
    // Score bands (min score → label). Checked from highest to lowest.
    bands: [
      { min: 80, label: 'Exceptional' },
      { min: 60, label: 'Strong' },
      { min: 40, label: 'Developing' },
      { min: 0,  label: 'Building' }
    ]
  };

  const CONFIG = {
    counterDuration: 1600,   // ms
    revealStagger: 70,       // ms between items in a [data-stagger] group
    backToTopOffset: 600,    // px scrolled before the button appears
    toastDuration: 2600      // ms
  };

  /* ---------------------------- Helpers ---------------------------- */
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reducedMotion = () => motionQuery.matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const hasIO = 'IntersectionObserver' in window;
  const clamp = (n, min, max) => Math.min(Math.max(n, min), max);
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

  /** Batch scroll work into a single rAF per frame. */
  const scrollTasks = [];
  let scrollTicking = false;
  const onScroll = (fn) => scrollTasks.push(fn);
  const runScrollTasks = () => {
    scrollTicking = false;
    const y = window.scrollY;
    scrollTasks.forEach((fn) => fn(y));
  };
  window.addEventListener('scroll', () => {
    if (!scrollTicking) { scrollTicking = true; requestAnimationFrame(runScrollTasks); }
  }, { passive: true });
  window.addEventListener('resize', () => requestAnimationFrame(runScrollTasks), { passive: true });

  /* ------------------------------ Toast ------------------------------ */
  const Toast = (() => {
    const el = $('.toast');
    let timer;
    return {
      show(message) {
        if (!el) return;
        el.textContent = message;
        el.classList.add('is-visible');
        clearTimeout(timer);
        timer = setTimeout(() => el.classList.remove('is-visible'), CONFIG.toastDuration);
      }
    };
  })();

  /* ------------------------------ Header ------------------------------ */
  const Header = {
    init() {
      const header = $('.site-header');
      const bar = $('.scroll-progress');
      if (!header) return;
      onScroll((y) => {
        header.classList.toggle('is-scrolled', y > 8);
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const p = max > 0 ? clamp(y / max, 0, 1) : 0;
        if (bar) bar.style.setProperty('--progress', p.toFixed(4));
        document.documentElement.style.setProperty('--page-progress', p.toFixed(4));
      });
    }
  };

  /* ------------------------------- Nav ------------------------------- */
  const Nav = {
    init() {
      const toggle = $('.nav__toggle');
      const menu = $('#nav-menu');
      if (!toggle || !menu) return;

      const setOpen = (open, { focusToggle = false } = {}) => {
        toggle.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
        menu.classList.toggle('is-open', open);
        if (open) { const first = $('a', menu); if (first) first.focus({ preventScroll: true }); }
        else if (focusToggle) toggle.focus();
      };
      const isOpen = () => toggle.getAttribute('aria-expanded') === 'true';

      toggle.addEventListener('click', () => setOpen(!isOpen()));
      menu.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) setOpen(false, { focusToggle: true }); });
      document.addEventListener('click', (e) => {
        if (isOpen() && !menu.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
      });
      // Close the mobile menu if the viewport grows to desktop size
      window.matchMedia('(min-width: 1181px)').addEventListener('change', (e) => { if (e.matches) setOpen(false); });
    }
  };

  /* ---------------------------- ScrollSpy ---------------------------- */
  const ScrollSpy = {
    init() {
      const links = $$('.nav__link[href^="#"]');
      const items = links
        .map((link) => ({ link, section: document.getElementById(link.hash.slice(1)) }))
        .filter((i) => i.section);
      if (!items.length) return;

      let current = null;
      let requested = null;
      let settleTimer;
      const activate = (item) => {
        if (item === current) return;
        items.forEach(({ link }) => { link.classList.remove('is-active'); link.removeAttribute('aria-current'); });
        item.link.classList.add('is-active');
        item.link.setAttribute('aria-current', 'location');
        current = item;
      };
      const finishNavigation = () => {
        clearTimeout(settleTimer);
        requested = null;
        update(window.scrollY);
      };
      const update = (y) => {
        const offset = (parseInt(getComputedStyle(document.documentElement).getPropertyValue('--header-h'), 10) || 72) + 80;
        if (requested) {
          if (requested.section.getBoundingClientRect().top <= offset) requested = null;
          else {
            activate(requested);
            return;
          }
        }
        let active = items[0];
        items.forEach((item) => {
          if (item.section.getBoundingClientRect().top + y - offset <= y) active = item;
        });
        // At the very bottom, activate the last link (Contact)
        if (window.innerHeight + y >= document.documentElement.scrollHeight - 4) active = items[items.length - 1];
        activate(active);
      };
      links.forEach((link) => {
        link.addEventListener('click', () => {
          requested = items.find((item) => item.link === link);
          if (!requested) return;
          activate(requested);
          clearTimeout(settleTimer);
          settleTimer = setTimeout(finishNavigation, 2000);
        });
      });
      window.addEventListener('scroll', () => {
        if (!requested) return;
        clearTimeout(settleTimer);
        settleTimer = setTimeout(finishNavigation, 180);
      }, { passive: true });
      onScroll(update);
      update(window.scrollY);
    }
  };

  /* ------------------------------ Score ------------------------------ */
  const Score = {
    readMetric(name) {
      const el = $(`[data-metric="${name}"]`);
      const v = el ? parseFloat(el.dataset.target) : NaN;
      return Number.isFinite(v) ? v : 0;
    },
    calculate(model = SCORE_MODEL) {
      const rows = model.inputs.map((input) => {
        const value = input.metrics.reduce((sum, m) => sum + this.readMetric(m), 0);
        const ratio = input.benchmark > 0 ? clamp(value / input.benchmark, 0, 1) : 0;
        return { ...input, value, points: ratio * input.weight };
      });
      const maxWeight = rows.reduce((s, r) => s + r.weight, 0) || 100;
      const raw = rows.reduce((s, r) => s + r.points, 0);
      const total = Math.round((raw / maxWeight) * 100); // normalised to 0–100 even if weights don't sum to 100
      const band = model.bands.find((b) => total >= b.min) || model.bands[model.bands.length - 1];
      return { rows, total, band: band.label, maxWeight };
    },
    init() {
      const valueEl = $('#score-value');
      const bandEl = $('#score-band');
      const tbody = $('#score-rows');
      const fill = $('.gauge__fill');
      const toggle = $('.score__toggle');
      const panel = $('#score-explainer');
      const card = $('.score');
      if (!valueEl) return;

      const { rows, total, band } = this.calculate();

      valueEl.dataset.target = String(total);
      valueEl.textContent = String(total);
      if (bandEl) bandEl.textContent = band;

      if (tbody) {
        tbody.innerHTML = rows.map((r) => `
          <tr><th scope="row">${r.label}</th><td>${r.value}</td><td>${r.benchmark}</td><td>${r.weight}</td><td>${r.points.toFixed(1)}</td></tr>`).join('') +
          `<tr><th scope="row"><strong>Total</strong></th><td></td><td></td><td></td><td><strong>${total}</strong></td></tr>`;
      }

      // Gauge
      if (fill) {
        const C = 2 * Math.PI * 52;
        const target = C * (1 - total / 100);
        fill.style.strokeDasharray = C.toFixed(2);
        if (hasIO && !reducedMotion()) {
          fill.style.setProperty('--offset', C.toFixed(2));
          const io = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting) { fill.style.setProperty('--offset', target.toFixed(2)); io.disconnect(); }
          }, { threshold: 0.4 });
          io.observe(card || fill);
        } else {
          fill.style.setProperty('--offset', target.toFixed(2));
        }
      }

      // "How is this calculated?" disclosure
      if (toggle && panel) {
        panel.hidden = true;
        toggle.addEventListener('click', () => {
          const open = toggle.getAttribute('aria-expanded') !== 'true';
          toggle.setAttribute('aria-expanded', String(open));
          panel.hidden = !open;
        });
      }
    }
  };

  /* ------------------------------ Reveal ------------------------------ */
  const Reveal = {
    init() {
      const els = $$('[data-reveal]');
      // Stagger children of [data-stagger] groups
      $$('[data-stagger]').forEach((group) => {
        $$(':scope > [data-reveal]', group).forEach((child, i) => {
          child.style.setProperty('--d', `${Math.min(i, 8) * CONFIG.revealStagger}ms`);
        });
      });

      const show = (el) => {
        el.classList.add('is-visible');
        // Remove the stagger delay afterwards so hover transitions stay instant
        const delay = parseInt(el.style.getPropertyValue('--d'), 10) || 0;
        setTimeout(() => el.style.removeProperty('--d'), delay + 800);
      };

      if (!hasIO || reducedMotion()) { els.forEach(show); return; }

      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) { show(entry.target); io.unobserve(entry.target); }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
      els.forEach((el) => io.observe(el));

      // Safety net: reveal anything the visitor has already scrolled past (e.g. very fast scrolling / anchor jumps)
      let last = 0;
      onScroll(() => {
        const now = performance.now();
        if (now - last < 250) return;
        last = now;
        els.forEach((el) => {
          if (!el.classList.contains('is-visible') && el.getBoundingClientRect().top < window.innerHeight) { show(el); io.unobserve(el); }
        });
      });
    }
  };

  /* ----------------------------- Counters ----------------------------- */
  const Counters = {
    format(n, decimals) {
      return Number(n).toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    },
    animate(el) {
      const target = parseFloat(el.dataset.target) || 0;
      const decimals = parseInt(el.dataset.decimals || '0', 10);
      const start = performance.now();
      const step = (now) => {
        const t = clamp((now - start) / CONFIG.counterDuration, 0, 1);
        el.textContent = this.format(target * easeOutCubic(t), decimals);
        if (t < 1) requestAnimationFrame(step);
        else el.textContent = this.format(target, decimals);
      };
      requestAnimationFrame(step);
    },
    init() {
      const els = $$('.js-counter');
      if (!els.length || !hasIO || reducedMotion()) return; // numbers already show final values
      els.forEach((el) => { el.textContent = this.format(0, parseInt(el.dataset.decimals || '0', 10)); });
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) { this.animate(entry.target); io.unobserve(entry.target); }
        });
      }, { threshold: 0.5 });
      els.forEach((el) => io.observe(el));
    }
  };

  /* ------------------------------- FAQ ------------------------------- */
  const Faq = {
    init() {
      const items = $$('.faq__item');
      const triggers = $$('.faq__trigger');
      const allBtn = $('.faq__all');
      if (!items.length) return;

      const setItem = (item, open) => {
        const btn = $('.faq__trigger', item);
        const panel = $('.faq__panel', item);
        if (!btn || !panel) return;
        btn.setAttribute('aria-expanded', String(open));
        if (open) {
          panel.hidden = false;
          void panel.offsetHeight; // force reflow so the height transition runs
          item.classList.add('is-open');
        } else {
          item.classList.remove('is-open');
          const finish = () => { if (!item.classList.contains('is-open')) panel.hidden = true; };
          if (reducedMotion()) finish();
          else setTimeout(finish, 420);
        }
      };

      const syncAllBtn = () => {
        if (!allBtn) return;
        const allOpen = items.every((i) => i.classList.contains('is-open'));
        allBtn.textContent = allOpen ? 'Collapse all' : 'Expand all';
        allBtn.setAttribute('aria-pressed', String(allOpen));
      };

      // Initial state: collapsed (content is visible without JS)
      items.forEach((item) => { item.classList.remove('is-open'); const p = $('.faq__panel', item); if (p) p.hidden = true; });

      triggers.forEach((btn, idx) => {
        btn.addEventListener('click', () => {
          const item = btn.closest('.faq__item');
          setItem(item, btn.getAttribute('aria-expanded') !== 'true');
          syncAllBtn();
        });
        // WAI-ARIA accordion keyboard pattern
        btn.addEventListener('keydown', (e) => {
          const map = { ArrowDown: idx + 1, ArrowUp: idx - 1, Home: 0, End: triggers.length - 1 };
          if (!(e.key in map)) return;
          e.preventDefault();
          triggers[(map[e.key] + triggers.length) % triggers.length].focus();
        });
      });

      if (allBtn) {
        allBtn.addEventListener('click', () => {
          const open = allBtn.getAttribute('aria-pressed') !== 'true';
          items.forEach((item) => setItem(item, open));
          syncAllBtn();
        });
      }
    }
  };

  /* ---------------------------- Cert filter ---------------------------- */
  const CertFilter = {
    init() {
      const buttons = $$('[data-filter]');
      const cards = $$('#cert-grid [data-category]');
      const status = $('#cert-status');
      if (!buttons.length || !cards.length) return;

      const applyFilter = (filter) => {
        let shown = 0;
        cards.forEach((card) => {
          const matches = filter === 'all' || card.dataset.category === filter;
          card.classList.remove('is-entering');
          card.hidden = !matches;
          if (!card.hidden) {
            shown += 1;
            card.classList.add('is-visible');
            if (!reducedMotion()) { void card.offsetWidth; card.classList.add('is-entering'); }
          }
        });
        if (status) status.textContent = `Showing ${shown} matching certification and knowledge-sharing items.`;
      };

      buttons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const filter = btn.dataset.filter;
          buttons.forEach((b) => { const on = b === btn; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', String(on)); });
          applyFilter(filter);
        });
      });
    }
  };

  /* ---------------------- Responsive card details ---------------------- */
  const CardDetails = {
    init() {
      const compactWindow = window.matchMedia('(max-width: 960px)');
      this.setup({
        control: '#cert-view', cards: '.cert', details: '.cert__meta, .cert__summary, ul.chips, .cert__link', moreLabel: 'See details'
      }, compactWindow);
      this.setup({
        control: '#journey-view', cards: '.journey__card', details: '.journey__description', moreLabel: 'See more'
      }, compactWindow);
    },

    setup(group, compactWindow) {
      const control = $(group.control);
      if (!control) return;
      const detailed = $('input[value="detailed"]', control);
      const grid = document.getElementById(detailed.getAttribute('aria-controls'));
      if (!grid) return;

      const items = $$(group.cards, grid).flatMap((card, index) => {
        const content = $$(group.details, card);
        if (!content.length) return [];
        const details = document.createElement('div');
        details.className = 'card-details';
        details.id = `${grid.id}-details-${index + 1}`;
        card.insertBefore(details, content[0]);
        details.append(...content);

        const label = document.createElement('span');
        const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        icon.classList.add('icon');
        icon.setAttribute('aria-hidden', 'true');
        const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
        use.setAttribute('href', '#i-chevron');
        icon.append(use);

        const button = document.createElement('button');
        button.className = 'card-details-toggle';
        button.type = 'button';
        button.setAttribute('aria-controls', details.id);
        button.append(label, icon);
        card.insertBefore(button, details);
        return [{ card, details, button, label, title: $('h3', card).textContent, expanded: false }];
      });

      const updateCard = (item) => {
        const isCompactWindow = compactWindow.matches;
        const showDetails = isCompactWindow ? item.expanded : detailed.checked;
        const label = showDetails ? 'Show less' : group.moreLabel;
        item.card.dataset.detailsExpanded = String(showDetails);
        item.details.hidden = !showDetails;
        item.button.hidden = !isCompactWindow;
        item.button.setAttribute('aria-expanded', String(showDetails));
        item.button.setAttribute('aria-label', `${label} for ${item.title}`);
        item.label.textContent = label;
      };

      const updateView = () => {
        control.hidden = compactWindow.matches;
        items.forEach(updateCard);
      };

      items.forEach((item) => {
        item.button.addEventListener('click', () => {
          item.expanded = !item.expanded;
          updateCard(item);
        });
      });
      control.addEventListener('change', updateView);
      compactWindow.addEventListener('change', updateView);
      updateView();
    }
  };

  /* ---------------------------- Skill filter ---------------------------- */
  const SkillFilter = {
    labels: { all: 'all levels', 1: 'Foundation', 2: 'Developing', 3: 'Proficient', 4: 'Advanced' },
    init() {
      const grid = $('#skills-grid');
      const buttons = $$('[data-level-filter]');
      const status = $('#skill-status');
      if (!grid || !buttons.length) return;
      buttons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const level = btn.dataset.levelFilter;
          buttons.forEach((b) => { const on = b === btn; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', String(on)); });
          grid.dataset.activeLevel = level;
          const count = level === 'all' ? $$('.skill', grid).length : $$(`.skill[data-level="${level}"]`, grid).length;
          if (status) status.textContent = `Highlighting ${count} skills: ${this.labels[level]}`;
        });
      });
    }
  };

  /* ----------------------------- Back to top ----------------------------- */
  const BackToTop = {
    init() {
      const btn = $('.to-top');
      if (!btn) return;
      onScroll((y) => {
        btn.classList.toggle('is-visible', y > CONFIG.backToTopOffset);
        const max = document.documentElement.scrollHeight - window.innerHeight;
        btn.style.setProperty('--progress', max > 0 ? clamp(y / max, 0, 1).toFixed(4) : 0);
      });
      btn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
        const brand = $('.brand');
        if (brand) brand.focus({ preventScroll: true });
      });
    }
  };

  /* ------------------------------ Spotlight ------------------------------ */
  const Spotlight = {
    init() {
      if (!finePointer || reducedMotion()) return;
      let frame = null;
      document.addEventListener('pointermove', (e) => {
        const card = e.target.closest && e.target.closest('.spotlight');
        if (!card || frame) return;
        frame = requestAnimationFrame(() => {
          const r = card.getBoundingClientRect();
          card.style.setProperty('--mx', `${e.clientX - r.left}px`);
          card.style.setProperty('--my', `${e.clientY - r.top}px`);
          frame = null;
        });
      }, { passive: true });
    }
  };

  /* ------------------------------ Parallax ------------------------------ */
  const Parallax = {
    init() {
      const hero = $('.hero');
      const els = $$('[data-parallax]');
      if (!hero || !els.length || reducedMotion()) return;
      let mx = 0, my = 0, sy = 0, frame = null;

      const render = () => {
        frame = null;
        els.forEach((el) => {
          const f = parseFloat(el.dataset.parallax) || 0;
          el.style.transform = `translate3d(${(mx * f * 40).toFixed(1)}px, ${(sy * f + my * f * 40).toFixed(1)}px, 0)`;
        });
      };
      const request = () => { if (!frame) frame = requestAnimationFrame(render); };

      onScroll((y) => { if (y < hero.offsetHeight + 200) { sy = y; request(); } });
      if (finePointer) {
        hero.addEventListener('pointermove', (e) => {
          const r = hero.getBoundingClientRect();
          mx = (e.clientX - r.left) / r.width - 0.5;
          my = (e.clientY - r.top) / r.height - 0.5;
          request();
        }, { passive: true });
      }
    }
  };

  /* ------------------------------ Utilities ------------------------------ */
  const Utilities = {
    init() {
      // 1) Placeholder links (href="#") → friendly toast instead of jumping to the top
      document.addEventListener('click', (e) => {
        const a = e.target.closest('a[href="#"]');
        if (!a) return;
        e.preventDefault();
        Toast.show('Placeholder link — replace "#" with the real URL in index.html.');
      });

      // 2) Move focus to in-page targets after anchor navigation (accessibility)
      document.addEventListener('click', (e) => {
        const a = e.target.closest('a[href^="#"]:not([href="#"])');
        if (!a) return;
        const target = document.getElementById(a.hash.slice(1));
        if (!target) return;
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        setTimeout(() => target.focus({ preventScroll: true }), reducedMotion() ? 0 : 450);
      });

      // 3) Copy email
      $$('[data-copy]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const text = btn.dataset.copy;
          try {
            if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
            else {
              const ta = Object.assign(document.createElement('textarea'), { value: text });
              ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
              document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
            }
            Toast.show('Email address copied to clipboard.');
          } catch (err) {
            Toast.show(`Email: ${text}`);
          }
        });
      });

      // 4) Footer year
      const year = $('#year');
      if (year) year.textContent = String(new Date().getFullYear());

      // 5) Placeholder highlighter — open index.html?placeholders
      if (new URLSearchParams(window.location.search).has('placeholders')) this.highlightPlaceholders();
    },

    highlightPlaceholders() {
      document.documentElement.classList.add('show-placeholders');
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode: (node) => (/\[[^\[\]]{2,}\]/.test(node.nodeValue) && !node.parentElement.closest('script, style, mark'))
          ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT
      });
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      let count = 0;
      nodes.forEach((node) => {
        const frag = document.createDocumentFragment();
        node.nodeValue.split(/(\[[^\[\]]{2,}\])/).forEach((part) => {
          if (/^\[[^\[\]]{2,}\]$/.test(part)) {
            const mark = document.createElement('mark');
            mark.className = 'ph'; mark.textContent = part; frag.appendChild(mark); count += 1;
          } else if (part) frag.appendChild(document.createTextNode(part));
        });
        node.replaceWith(frag);
      });
      Toast.show(`${count} placeholders highlighted.`);
      console.info(`[Portfolio] ${count} placeholders remaining.`);
    }
  };

  /* ------------------------------ Boot ------------------------------ */
  const safeInit = (name, mod) => {
    try { mod.init(); } catch (err) { console.warn(`[Portfolio] ${name} failed to initialise:`, err); }
  };

  const boot = () => {
    // Score must run before Counters so the counter animates the calculated value
    [
      ['Header', Header], ['Nav', Nav], ['ScrollSpy', ScrollSpy], ['Score', Score],
      ['Reveal', Reveal], ['Counters', Counters], ['Faq', Faq], ['CardDetails', CardDetails], ['CertFilter', CertFilter],
      ['SkillFilter', SkillFilter], ['BackToTop', BackToTop],
      ['Spotlight', Spotlight], ['Parallax', Parallax], ['Utilities', Utilities]
    ].forEach(([name, mod]) => safeInit(name, mod));
    runScrollTasks();
    window.__portfolioReady = true;
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
