document.addEventListener('DOMContentLoaded', function() {

  /* ─────────────────────────────────────────────────────────────────────────
     GOOGLE SHEETS SYNC — every application and candidate submission also
     appends a row to a Google Sheet you own.

     Formspree stays the source of truth: it sends the email and it is what
     the submit button waits on. This is a fire-and-forget second copy that
     runs AFTER Formspree has already succeeded, so a broken or slow Sheet
     can never block, delay, or fail a real submission.

     SETUP (about 5 minutes — see scripts/google-sheets-sync.gs for the code)
       1. Create a Google Sheet. Extensions → Apps Script.
       2. Paste in scripts/google-sheets-sync.gs and set TOKEN to a random
          string. Run setup() once and grant the permission prompt.
       3. Deploy → New deployment → Web app
            Execute as:        Me
            Who has access:    Anyone
          Copy the /exec URL.
       4. Paste the URL and the SAME token below, then: node build.js

     Until endpoint and token are both filled in, this is inert — nothing is
     sent and every form behaves exactly as it does today.

     NOTE ON THE ENDPOINT: it is public by necessity (it lives in client-side
     JS). The token stops drive-by bots, not a determined person who reads
     the page source. Treat the Sheet as append-only and never the only copy
     — the honeypot and Formspree remain the real spam gate.
     ───────────────────────────────────────────────────────────────────────── */
  const SHEET_SYNC = {
    endpoint: 'https://script.google.com/macros/library/d/1yMeWmVy_-TQepeS9Y-kTE1qBblDgopGT6-eu1zqyl4h4r3wtTeiEOXFM/2',
    token: 'cbdshfvhjsbf64775863478gade276gd672g29672g',
  };

  /* Mirrors a submitted form into the Sheet. Never throws, never awaited.
     Uses URL-encoded body so the request stays CORS-"simple" (no preflight)
     and Apps Script parses it straight into e.parameter. sendBeacon is
     preferred because it survives the page being closed right after submit;
     fetch+keepalive is the fallback for browsers that refuse the beacon. */
  function syncToSheet(sheet, form) {
    try {
      if (!SHEET_SYNC.endpoint || !SHEET_SYNC.token) return;
      const p = new URLSearchParams();
      new FormData(form).forEach((v, k) => {
        if (k === '_gotcha' || typeof v !== 'string') return; // skip honeypot + File objects
        p.append(k, v);
      });
      p.append('_sheet', sheet);
      p.append('token', SHEET_SYNC.token);
      p.append('page', location.pathname);

      const body = new Blob([p.toString()],
        { type: 'application/x-www-form-urlencoded;charset=UTF-8' });
      if (!(navigator.sendBeacon && navigator.sendBeacon(SHEET_SYNC.endpoint, body))) {
        fetch(SHEET_SYNC.endpoint, {
          method: 'POST', body: p, mode: 'no-cors', keepalive: true,
        }).catch(() => {});
      }
    } catch (err) { /* a sync failure must never surface to the candidate */ }
  }

  /* ── Page transitions: fade in on arrival, fade out on internal nav ── */
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Reveal — double rAF so the opacity:0 state paints first, then transitions to 1
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('page-ready')));
  // Restore visibility when returning via back/forward (bfcache)
  window.addEventListener('pageshow', () => {
    document.body.classList.remove('page-leaving');
    document.body.classList.add('page-ready');
  });
  // Intercept only true internal page navigations (not in-page hashes/externals)
  if (!reduceMotion) {
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest('a');
      if (!a) return;
      const href = a.getAttribute('href');
      if (!href) return;
      if (a.target && a.target !== '_self') return;          // opens new tab/window
      if (a.hasAttribute('download')) return;                // download
      if (/^(mailto:|tel:|sms:|#)/i.test(href)) return;      // mail/tel/in-page hash
      let url;
      try { url = new URL(href, location.href); } catch (_) { return; }
      if (url.origin !== location.origin) return;            // external
      if (url.pathname === location.pathname) return;        // same page (hash/no change)
      e.preventDefault();
      document.body.classList.remove('page-ready');
      document.body.classList.add('page-leaving');
      setTimeout(() => { location.href = url.href; }, 320);
    });
  }

  /* ── Nav scroll background ── */
  const nav = document.getElementById('nav');
  if (nav) window.addEventListener('scroll', () => {
    nav.classList.toggle('scrolled', scrollY > 20);
  }, {passive:true});

  /* ── Scroll progress bar ── */
  const progress = document.getElementById('scrollProgress');
  if (progress) {
    const updateProgress = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(Math.max(window.scrollY / max, 0), 1) : 0;
      progress.style.transform = 'scaleX(' + p + ')';
    };
    window.addEventListener('scroll', updateProgress, {passive:true});
    window.addEventListener('resize', updateProgress, {passive:true});
    updateProgress();
  }

  /* ── Mobile menu (hamburger) ── */
  const navToggle = document.getElementById('navToggle');
  const mobileMenu = document.getElementById('mobileMenu');
  if (navToggle && mobileMenu) {
    const openMenu = () => {
      document.body.classList.add('menu-open');
      navToggle.setAttribute('aria-expanded', 'true');
      navToggle.setAttribute('aria-label', 'Close menu');
    };
    const closeMenu = () => {
      document.body.classList.remove('menu-open');
      navToggle.setAttribute('aria-expanded', 'false');
      navToggle.setAttribute('aria-label', 'Open menu');
    };
    navToggle.addEventListener('click', () => {
      document.body.classList.contains('menu-open') ? closeMenu() : openMenu();
    });
    // Close when a menu link/CTA is tapped
    mobileMenu.querySelectorAll('a').forEach(a => a.addEventListener('click', closeMenu));
    // Close on Escape
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && document.body.classList.contains('menu-open')) closeMenu();
    });
    // Auto-close if widened to desktop
    window.addEventListener('resize', () => {
      if (window.innerWidth > 900) closeMenu();
    });
  }

  /* ── Sticky "Talk to us" CTA — appears past hero, hides over contact ── */
  const sticky = document.getElementById('stickyCta');
  const heroSec = document.getElementById('hero');
  const contactSec = document.getElementById('contact');
  if (sticky && heroSec && contactSec) {
    const updateSticky = () => {
      const heroPassed = heroSec.getBoundingClientRect().bottom < 0;
      const cr = contactSec.getBoundingClientRect();
      const contactInView = cr.top < window.innerHeight && cr.bottom > 0;
      sticky.classList.toggle('show', heroPassed && !contactInView);
    };
    window.addEventListener('scroll', updateSticky, {passive:true});
    window.addEventListener('resize', updateSticky, {passive:true});
    updateSticky();
  }

  /* ── Scroll reveal (.r → .vis) ── */
  const revealObs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.classList.add('vis');
        revealObs.unobserve(e.target);
      }
    });
  }, {threshold:0, rootMargin:'0px 0px -60px 0px'});
  document.querySelectorAll('.r').forEach(el => revealObs.observe(el));

  /* ── Staggered card reveal ── */
  function staggerReveal(selector, delayStep) {
    const cards = document.querySelectorAll(selector);
    const obs = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting) {
          const idx = Array.from(cards).indexOf(e.target);
          setTimeout(() => e.target.classList.add('vis'), idx * delayStep);
          obs.unobserve(e.target);
        }
      });
    }, {threshold:.1, rootMargin:'0px 0px -40px 0px'});
    cards.forEach(c => obs.observe(c));
  }
  staggerReveal('.tbadge', 100);

  /* ── 3D: the homepage's hero mark and services stack, and the case study pictures ──
     All are pre-rendered frames (scripts/gen-home-3d.py, gen-industry-3d.py) drawn on a canvas,
     so there is no 3D library to load. Reduced motion and data saver keep the still pictures. */
  (() => {
    const stack = document.getElementById('serviceStack');
    const markCanvas = document.getElementById('heroMark');
    const arts = [...document.querySelectorAll('.cs-art[data-film]')];
    if (!stack && !markCanvas && !arts.length) return;
    const saver = !!(navigator.connection && navigator.connection.saveData);
    const still = reduceMotion || saver;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

    // Plays frames 00.webp … on a canvas. `blend` cross-fades between neighbouring frames.
    const reel = (canvas, dir, count, blend) => {
      const ctx = canvas.getContext('2d'), frames = [];
      let want = 0, drawn = '';
      const ready = (i) => !!(frames[i] && frames[i].ready);
      const nearest = (i) => {
        for (let d = 0; d < count; d++) { if (ready(i - d)) return i - d; if (ready(i + d)) return i + d; }
        return -1;
      };
      const put = (i, alpha) => { ctx.globalAlpha = alpha; ctx.drawImage(frames[i], 0, 0, canvas.width, canvas.height); };
      const draw = () => {
        const base = blend ? Math.floor(want) : Math.round(want), i = nearest(base);
        if (i < 0) return;
        const mix = blend && ready(base) && ready(base + 1) ? want - base : 0;
        const key = i + ':' + mix.toFixed(2);
        if (key === drawn) return;
        drawn = key;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        put(i, 1);
        if (mix > .01) put(base + 1, mix);
      };
      return {
        show(p) { want = clamp(p, 0, count - 1); draw(); },
        // Fetch the first `limit` frames, once each. Resolves to whether there is anything to show.
        load(limit = count) {
          return Promise.all(Array.from({ length: limit }, (_, i) => {
            if (frames[i]) return frames[i].done;
            const img = frames[i] = new Image();
            img.src = dir + String(i).padStart(2, '0') + '.webp';
            return img.done = img.decode().then(() => { img.ready = true; drawn = ''; draw(); }, () => {});
          })).then(() => nearest(0) >= 0);
        },
      };
    };

    // Eases a value towards its target, at the same speed on slow and fast screens.
    const follow = (start, ms, apply) => {
      let now = start, target = start, running = false, last = 0;
      const step = (t) => {
        now += (target - now) * (1 - Math.exp(-Math.min(400, t - last) / ms));
        last = t;
        if (Math.abs(target - now) < .002) { now = target; running = false; }
        apply(now);
        if (running) requestAnimationFrame(step);
      };
      return (v) => {
        target = v;
        if (!running && target !== now) { running = true; last = performance.now() - 16; requestAnimationFrame(step); }
      };
    };

    /* Hero: the mark turns to follow the pointer, or turns with the scroll on touch screens. */
    if (markCanvas && !still) {
      const LAST = 12, MID = LAST / 2;
      const mark = reel(markCanvas, '/images/home/mark/', LAST + 1, true);
      const turn = follow(MID, 190, mark.show);
      const hero = document.getElementById('hero');
      mark.show(MID);
      window.addEventListener('load', () => mark.load());
      if (window.matchMedia('(hover:hover)').matches) {
        hero.addEventListener('pointermove', (e) => turn(e.clientX / innerWidth * LAST));
        hero.addEventListener('pointerleave', () => turn(MID));
      } else {
        window.addEventListener('scroll', () => {
          if (scrollY < innerHeight) turn(MID + clamp(scrollY / innerHeight, 0, 1) * MID);
        }, { passive: true });
      }
    }

    /* Case study pictures, on cards and at the top of each case study: pointing at one (or
       anywhere on its card) turns the wireframe solid, then the object does its one
       thing: the fan spins, the scanner bed slides in, the jar and the capsule open. Frame 0 has
       the wireframe's exact pose, so nothing moves until the scan line has passed. */
    const touch = !window.matchMedia('(hover:hover)').matches;
    (saver ? [] : arts).forEach((art) => {
      const card = art.closest('.cs-card') || art, count = +art.dataset.frames, loop = 'loop' in art.dataset;
      const film = reel(art.querySelector('canvas'), '/images/industries/' + art.dataset.film + '/', count, false);
      let on = false, ready = false, scan = 0, pos = 0, speed = 0, last = 0, running = false;
      const wipe = (v) => { scan = v; art.style.setProperty('--scan', ease(v)); };
      const step = (t) => {
        const dt = Math.min(50, t - last), near = (ms) => 1 - Math.exp(-dt / ms);
        last = t;
        if (scan !== +on) wipe(clamp(scan + (on ? dt : -dt) / 650, 0, 1));
        const go = on && ready && scan > .7;                                   // the line has passed the object
        if (loop) {
          speed += ((go ? .028 : 0) - speed) * near(on ? 420 : 200);           // frames per ms
          pos = (pos + speed * dt) % count;
          if (!on && !scan) speed = 0;
        } else {
          pos += ((go ? count - 1 : 0) - pos) * near(on ? 300 : 110);
          if (Math.abs((go ? count - 1 : 0) - pos) < .02) pos = go ? count - 1 : 0;
        }
        film.show(loop ? Math.floor(pos) : pos);
        running = scan !== +on || (loop ? on || speed > 0 : pos !== (go ? count - 1 : 0));
        if (running) requestAnimationFrame(step);
      };
      const run = () => { if (!running) { running = true; last = performance.now(); requestAnimationFrame(step); } };
      const set = (v) => {
        if (v === on) return;
        on = v;
        film.load(1).then((ok) => {
          if (!ok || v !== on) return;                                         // no picture: the wireframe stays
          if (reduceMotion) { wipe(+on); return; }                             // solid at once, and still
          run();
          if (on && !ready) film.load().then(() => { ready = true; if (on) run(); });
        });
      };
      new IntersectionObserver((entries, io) => {                              // one frame each, ready early
        if (entries.some((e) => e.isIntersecting)) { io.disconnect(); film.load(1); }
      }, { rootMargin: '600px' }).observe(art);
      if (touch) {                                                             // no pointer: the card in mid-screen
        new IntersectionObserver((entries) => set(entries[entries.length - 1].intersectionRatio > .6),
          { rootMargin: '-22% 0px -30% 0px', threshold: [0, .6, 1] }).observe(art);
      } else {
        card.addEventListener('pointerenter', () => set(true));
        card.addEventListener('pointerleave', () => set(card.matches(':focus-within')));
      }
      card.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) set(true); });
      card.addEventListener('focusout', () => set(!touch && card.matches(':hover')));
    });

    if (!stack) return;
    const body = stack.querySelector('.st-body'), stage = stack.querySelector('.st-stage');
    const items = [...stack.querySelectorAll('.st-item')], wire = stack.querySelector('.st-wire');
    const LAST = 40;                                     // stack frames run 00–40

    /* The lines and the lit edge are drawn over the render, so these numbers must match
       scripts/gen-home-3d.py: gaps between layers, camera, and the 70%-wide crop. */
    const CLOSED = [16.5, 8.6, 8.2, 8.8, 11], OPEN = [36, 34, 34, 35, 36];
    const TOP = [3.5, 3, 3.5, 2.5, 3.5, 3];              // half-thickness of each layer
    const REVEAL = [.05, .24, .39, .54, .69, .84];       // when each layer's service lights up
    const EYE = [380, 250, 460], AIM = [0, 17, 0], TAN = Math.tan(27.4 * Math.PI / 360), CROP = .7;
    const minus = (a, b) => a.map((v, i) => v - b[i]);
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const unit = (a) => a.map((v) => v / Math.sqrt(dot(a, a)));
    const FWD = unit(minus(AIM, EYE)), RIGHT = unit(cross(FWD, [0, 1, 0])), UP = cross(RIGHT, FWD);
    const project = (p) => {                             // 3D point → fraction of the stage
      const d = minus(p, EYE), z = dot(d, FWD) * TAN * 2;
      return [(.5 + dot(d, RIGHT) / z - (1 - CROP) / 2) / CROP, .5 - dot(d, UP) / z];
    };
    const heights = (u) => {
      const y = [0];
      CLOSED.forEach((c, k) => y.push(y[k] + c + (OPEN[k] - c) * ease((u - .15 * k) / .22)));
      return y.map((v) => v - y[5] / 2);
    };
    const frontEdge = (r) => {                           // rounded front corner of a 150 mm slab
      const pts = [[-75 + r, 75]];
      for (let a = 90; a >= 0; a -= 15) pts.push([75 - r + r * Math.cos(a * Math.PI / 180), 75 - r + r * Math.sin(a * Math.PI / 180)]);
      return pts.concat([[75, -75 + r]]);
    };
    const ROUND = frontEdge(20), SQUARE = frontEdge(1);  // the sieve (layer 1) has square corners

    const wires = items.map(() => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.innerHTML = '<path class="edge"/><path class="lead"/><circle r="2.5"/>';
      return wire.appendChild(g);
    });
    const wideQuery = window.matchMedia('(min-width:901px)');
    const pinQuery = window.matchMedia('(min-width:901px) and (min-height:720px)');
    const pinned = () => !still && pinQuery.matches;
    let progress = still ? 1 : 0, active = still ? 5 : -1, held = -1;

    const paint = () => {
      const b = body.getBoundingClientRect(), s = stage.getBoundingClientRect();
      const rows = items.map((it) => it.getBoundingClientRect());        // read first, then write
      const y = heights(progress), lit = held >= 0 ? held : active, wide = wideQuery.matches, all = !pinned();
      const at = (p) => {
        const q = project(p);
        return [+(s.left - b.left + q[0] * s.width).toFixed(1), +(s.top - b.top + q[1] * s.height).toFixed(1)];
      };
      items.forEach((it, i) => {
        const layer = +it.dataset.layer, g = wires[i], off = !all && progress < REVEAL[layer];
        [it, g].forEach((el) => { el.classList.toggle('off', off); el.classList.toggle('on', lit === layer); });
        g.children[0].setAttribute('d', 'M' + (layer === 1 ? SQUARE : ROUND)
          .map(([x, z]) => at([x, y[layer] + TOP[layer], z]).join(' ')).join('L'));
        if (!wide) return;
        const [x, h] = at([75, y[layer], -52]), endX = rows[i].left - b.left - 12, endY = rows[i].top - b.top + 25;
        g.children[1].setAttribute('d', `M${x} ${h}H${x + 18}L${endX - 16} ${endY}H${endX}`);
        g.children[2].setAttribute('cx', x);
        g.children[2].setAttribute('cy', h);
      });
    };

    // Pointing at a service, or tabbing to it, lights its layer.
    items.forEach((it) => {
      const hold = (v) => () => { held = v; paint(); }, on = hold(+it.dataset.layer), off = hold(-1);
      it.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') on(); });
      it.addEventListener('pointerleave', off);
      it.addEventListener('focus', on);
      it.addEventListener('blur', off);
    });
    window.addEventListener('load', paint);
    if (still) { window.addEventListener('resize', paint, { passive: true }); paint(); return; }

    stack.classList.add('live');
    const film = reel(stage.querySelector('canvas'), '/images/home/stack/', LAST + 1, false);
    const open = follow(0, 90, (p) => {
      progress = Math.round(p * LAST) / LAST;            // snap to a frame so the lines match it
      film.show(progress * LAST);
      if (pinned()) active = REVEAL.filter((r) => progress >= r).length - 1;
      paint();
    });
    const onScroll = () => {
      const r = stack.getBoundingClientRect(), pin = pinned();
      if (pin) {
        open(clamp(-r.top / (r.height - innerHeight) / .88, 0, 1));
      } else {                                           // phones and short windows: open on arrival
        open(clamp((innerHeight * .9 - stage.getBoundingClientRect().top) / (innerHeight * .75), 0, 1));
        const passed = items.filter((it) => it.getBoundingClientRect().top < innerHeight * .74).pop();
        active = passed ? +passed.dataset.layer : -1;
        paint();
      }
      document.documentElement.classList.toggle('st-on', pin && r.top < innerHeight * .4 && r.bottom > innerHeight * .6);
    };
    let queued = false;
    window.addEventListener('scroll', () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; onScroll(); });
    }, { passive: true });
    window.addEventListener('resize', () => { onScroll(); paint(); }, { passive: true });
    window.addEventListener('load', onScroll);
    new IntersectionObserver((entries, io) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      film.load().then((ok) => {
        if (ok) return;                                  // no frames: fall back to the still picture
        stack.classList.remove('live');
        if (!stage.querySelector('img').naturalWidth) wire.remove();
        progress = 1;
        paint();
      });
    }, { rootMargin: '1400px' }).observe(stack);
    film.show(0);
    paint();
    onScroll();
  })();

  /* ── GA4 event helper (no-ops when gtag is absent, e.g. blocked or local) ── */
  const track = (name, params) => {
    if (typeof window.gtag === 'function') window.gtag('event', name, params || {});
  };

  /* ── CTA click tracking (delegated) ── */
  document.addEventListener('click', (e) => {
    const cta = e.target.closest('a.btn, .trust-link, .sticky-cta, .nav-cta');
    if (!cta) return;
    track('cta_click', { label: (cta.textContent || '').trim().slice(0, 60) });
  });

  /* ── Contact: brief builder (imported "Contact Section v2" design) ──
     One unified form; three channels via the tabs. The 5-dot meter + live
     "Your brief" line update as chips/fields are filled. The primary button
     routes by channel: Send an enquiry → Formspree; Book a call → Cal.com
     inline calendar (lazy-mounted); WhatsApp Chat → wa.me with the brief
     prefilled. Smart defaults keep the meter off zero. */
  (() => {
    const form = document.getElementById('contactForm');
    if (!form) return;
    const $ = (id) => document.getElementById(id);
    const val = (id) => ($(id) || { value: '' }).value;

    const cta = $('submitBtn'), msg = $('formMsg');
    const briefBody = $('briefBody'), calBody = $('calBody'), waBody = $('waBody');
    const progress = form.querySelector('.cx-progress');
    const waPreview = $('waPreview'), waOpen = $('waOpen');
    const tabs = [...document.querySelectorAll('.cx-tab')];
    const groups = [...form.querySelectorAll('.cx-chips')];
    const dots = $('fjDots') ? [...$('fjDots').children] : [];
    const progLabel = $('fjLabel'), briefLine = $('fjBrief');
    const msgField = $('fmessage');

    const CAL_LINK = 'think-lens-consulting-kui4bb/30min';
    const WA_BASE = 'https://wa.me/919676291788';
    const FORMSPREE_ID = 'xdapybyb';
    // Consumer mail providers — anything else is treated as a corporate domain.
    const FREE_MAIL = ['gmail.com','yahoo.com','outlook.com','hotmail.com','live.com','icloud.com','proton.me','protonmail.com','aol.com','mail.com','gmx.com','yandex.com','zoho.com','rediffmail.com'];
    let mode = 'enquiry';

    /* ── Cal.com lazy mount (only when "Book a call" is first opened) ── */
    const calForm = $('calForm'), calMount = $('cal-inline-form'), tabCall = $('tabCall');
    let scriptReady = false, mounted = false;
    const warmCal = () => {
      if (scriptReady || !calForm) return;
      scriptReady = true;
      (function (C, A, L) { let p = function (a, ar) { a.q.push(ar); }; let d = C.document; C.Cal = C.Cal || function () { let cal = C.Cal; let ar = arguments; if (!cal.loaded) { cal.ns = {}; cal.q = cal.q || []; d.head.appendChild(d.createElement('script')).src = A; cal.loaded = true; } if (ar[0] === L) { const api = function () { p(api, arguments); }; const namespace = ar[1]; api.q = api.q || []; if (typeof namespace === 'string') { cal.ns[namespace] = cal.ns[namespace] || api; p(cal.ns[namespace], ar); p(cal, ['initNamespace', namespace]); } else p(cal, ar); return; } p(cal, ar); }; })(window, 'https://app.cal.com/embed/embed.js', 'init');
      window.Cal('init', { origin: 'https://cal.com' });
      window.Cal('ui', {
        theme: 'dark',
        cssVarsPerTheme: { dark: { 'cal-brand': '#007AFF' } },
        hideEventTypeDetails: false,
        layout: 'month_view',
      });
      window.Cal('preload', { calLink: CAL_LINK });
    };
    const mountCal = () => {
      if (mounted || !calForm) return;
      mounted = true;
      warmCal();
      window.Cal('inline', {
        elementOrSelector: '#cal-inline-form',
        calLink: CAL_LINK,
        layout: 'month_view',
        config: { theme: 'dark' },
      });
      window.Cal('on', { action: 'linkReady', callback: () => {
        calForm.classList.add('is-loaded');
        const l = calMount.querySelector('.cal-loading');
        if (l) l.style.display = 'none';
      }});
      window.Cal('on', { action: 'bookingSuccessful', callback: () => {
        track('book_appointment', { method: 'cal.com' });
      }});
    };

    /* ── Chips → hidden inputs ── */
    groups.forEach((g) => {
      const multi = g.dataset.multi === '1';
      const hidden = g.querySelector('input[type="hidden"]');
      g.querySelectorAll('.chip').forEach((ch) => ch.addEventListener('click', () => {
        if (multi) ch.classList.toggle('on');
        else { g.querySelectorAll('.chip').forEach((c) => c.classList.remove('on')); ch.classList.add('on'); }
        hidden.value = [...g.querySelectorAll('.chip.on')].map((c) => c.textContent.trim()).join(', ');
        update();
      }));
    });

    /* ── 5-dot progress + live brief line ── */
    function update() {
      const checks = [
        !!val('fname').trim(),
        !!val('femail').trim(),
        !!val('fjSkills'),
        !!val('fjStart'),
        !!(msgField && msgField.value.trim()),
      ];
      const done = checks.filter(Boolean).length, left = checks.length - done;
      dots.forEach((d, i) => d.classList.toggle('on', checks[i]));
      if (progLabel) progLabel.textContent = left === 0
        ? 'All set — ready to send'
        : left + ' quick step' + (left === 1 ? '' : 's') + ' left';
      const eng = val('fjModel'), skills = val('fjSkills'), start = val('fjStart'), region = val('fregion');
      const parts = [];
      if (eng) parts.push(eng);
      if (skills) parts.push(skills);
      if (start) parts.push('starting ' + (start === 'Just exploring' ? 'whenever — just exploring' : start));
      if (region) parts.push('for ' + region);
      if (briefLine) briefLine.textContent = parts.join(' · ');
    }
    form.addEventListener('input', update);

    /* ── Sliding "thumb" that tracks the active tab ── */
    const tabsEl = form.querySelector('.cx-tabs');
    const thumb = tabsEl ? tabsEl.querySelector('.cx-tab-thumb') : null;
    const moveThumb = (animate) => {
      if (!thumb || !tabsEl) return;
      const active = tabsEl.querySelector('.cx-tab.is-active');
      if (!active) return;
      const cr = tabsEl.getBoundingClientRect(), tr = active.getBoundingClientRect();
      const x = tr.left - cr.left - tabsEl.clientLeft;
      const y = tr.top - cr.top - tabsEl.clientTop;
      if (!animate) thumb.style.transition = 'none';
      thumb.style.width = tr.width + 'px';
      thumb.style.height = tr.height + 'px';
      thumb.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      if (!animate) { void thumb.offsetWidth; thumb.style.transition = ''; } // reflow, then re-enable
    };
    // Keep it aligned on viewport/layout changes and once fonts settle.
    window.addEventListener('resize', () => moveThumb(false), { passive: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => moveThumb(false));

    /* ── Channel tabs → swap the body: enquiry form / Cal calendar / WhatsApp ── */
    const setMode = (m, animate) => {
      mode = m;
      form.dataset.mode = m;
      tabs.forEach((t) => {
        const active = t.dataset.mode === m;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      moveThumb(animate !== false);
      if (briefBody) briefBody.toggleAttribute('hidden', m !== 'enquiry');
      if (calBody) calBody.toggleAttribute('hidden', m !== 'call');
      if (waBody) waBody.toggleAttribute('hidden', m !== 'whatsapp');
      // The 5-dot meter only tracks the enquiry form — hide it for call/WhatsApp.
      if (progress) progress.toggleAttribute('hidden', m !== 'enquiry');
      if (m === 'call') mountCal();
      if (m === 'whatsapp') syncWhatsapp();
    };
    tabs.forEach((t) => t.addEventListener('click', () => setMode(t.dataset.mode)));
    if (tabCall) {
      tabCall.addEventListener('pointerenter', warmCal, { once: true });
      tabCall.addEventListener('focus', warmCal, { once: true });
    }

    /* ── Keep the WhatsApp preview + wa.me link in sync with the brief ── */
    function syncWhatsapp() {
      const text = waMessage();
      if (waPreview) waPreview.textContent = text;
      if (waOpen) waOpen.href = WA_BASE + '?text=' + encodeURIComponent(text);
    }
    if (waOpen) waOpen.addEventListener('click', () => {
      track('generate_lead', { method: 'whatsapp', region: val('fregion') });
    });

    /* ── Build a WhatsApp opener message from the brief ── */
    function waMessage() {
      const name = val('fname').trim(), eng = val('fjModel'), skills = val('fjSkills'),
            start = val('fjStart'), region = val('fregion');
      let m = 'Hi Thinklens — ' + (name ? name + ' here. ' : '') + "I'd like to discuss an engagement";
      const b = [];
      if (eng) b.push(eng);
      if (skills) b.push(skills);
      if (start) b.push('starting ' + start);
      if (region) b.push(region);
      if (b.length) m += ' (' + b.join(' · ') + ')';
      return m + '.';
    }

    /* ── Reset restores chip defaults + smart defaults ── */
    const origReset = form.reset.bind(form);
    form.reset = () => {
      origReset();
      groups.forEach((g) => {
        const hidden = g.querySelector('input[type="hidden"]');
        g.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', !!hidden.defaultValue && c.textContent.trim() === hidden.defaultValue));
        hidden.value = hidden.defaultValue;
      });
      update();
    };

    /* ── Enquiry submit → Formspree (Book-a-call and WhatsApp have their own
         actions in their panels) ── */
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      $('replyto').value = val('femail');
      if (!val('fregion') || !val('fenquiry')) {
        msg.style.display = 'block'; msg.style.color = 'var(--err)';
        msg.textContent = 'Please select your region and enquiry type.'; return;
      }
      cta.textContent = 'Sending…'; cta.disabled = true; msg.style.display = 'none';
      const emailDomain = (val('femail').split('@')[1] || '').toLowerCase();
      const leadType = FREE_MAIL.includes(emailDomain) ? 'free' : 'corporate';
      const enquiryType = val('fenquiry');
      const isMsa = /^(MSA|Master Service Agreement|Sub-Contracting)/.test(enquiryType);
      form.querySelector('[name="_subject"]').value = isMsa
        ? 'MSA / Partnership Enquiry — Thinklens Website'
        : 'New Enquiry — Thinklens Website';
      const data = new FormData(form);
      data.append('lead_type', leadType);
      data.append('email_domain', emailDomain);
      try {
        const res = await fetch('https://formspree.io/f/' + FORMSPREE_ID, {
          method: 'POST', body: data, headers: { 'Accept': 'application/json' }
        });
        if (res.ok) {
          track('generate_lead', { enquiry_type: enquiryType, region: val('fregion'), lead_type: leadType });
          cta.classList.add('cx-cta-ok');
          cta.textContent = '✓ Enquiry sent';
          msg.style.display = 'block'; msg.style.color = '';
          msg.textContent = "We've received your message — we'll be in touch shortly.";
          form.reset();
        } else { throw new Error('Server error'); }
      } catch (err) {
        cta.disabled = false;
        cta.textContent = 'Send Enquiry';
        msg.style.display = 'block'; msg.style.color = 'var(--err)';
        msg.textContent = 'Something went wrong. Please email thinklensconsulting@gmail.com';
      }
    });

    setMode('enquiry', false); // place the thumb without sliding on first load
    update();
  })();

  /* ── Candidate Tracker (unlisted vendor intake → Formspree) ── */
  (function () {
    const form = document.getElementById('candidateForm');
    if (!form) return;
    const CT_FORMSPREE_ID = 'xdapybyb'; // shared endpoint; distinct _subject routes these
    const cta = document.getElementById('ctSubmit');
    const msg = document.getElementById('ctMsg');
    const dateInput = document.getElementById('ctDate');
    const replyto = document.getElementById('ctReplyto');

    // Default the date to today (local) unless already set.
    if (dateInput && !dateInput.value) {
      const d = new Date();
      dateInput.value = d.getFullYear() + '-' +
        String(d.getMonth() + 1).padStart(2, '0') + '-' +
        String(d.getDate()).padStart(2, '0');
    }

    function showMsg(text, ok) {
      msg.style.display = 'block';
      msg.style.color = ok ? '' : 'var(--err)';
      msg.textContent = text;
    }

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      // Native validation for the required fields.
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      if (replyto) replyto.value = (document.getElementById('ctEmail') || {}).value || '';

      cta.textContent = 'Submitting…';
      cta.disabled = true;
      msg.style.display = 'none';

      try {
        const res = await fetch('https://formspree.io/f/' + CT_FORMSPREE_ID, {
          method: 'POST',
          body: new FormData(form),
          headers: { 'Accept': 'application/json' }
        });
        if (!res.ok) throw new Error('Server error');
        syncToSheet('candidates', form); // fire-and-forget, before reset() clears fields
        if (typeof gtag === 'function') {
          gtag('event', 'candidate_submitted', { form: 'candidate_tracker' });
        }
        cta.classList.add('ct-cta-ok');
        cta.textContent = '✓ Submitted';
        showMsg("Candidate received — we'll review and get back within one business day.", true);
        form.reset();
      } catch (err) {
        cta.disabled = false;
        cta.textContent = 'Submit candidate';
        showMsg('Something went wrong. Please email thinklensconsulting@gmail.com', false);
      }
    });
  })();

  /* ── Careers: application form (role preselect + résumé upload → Formspree) ── */
  (function () {
    const form = document.getElementById('applyForm');
    if (!form) return;

    /* ─────────────────────────────────────────────────────────────────────
       RÉSUMÉ UPLOADS — one-time setup.

       Formspree's free tier can't accept file attachments, and GitHub Pages
       has no backend to receive one. So the file goes straight from the
       browser to Cloudinary (free tier), and the resulting link is submitted
       with the application — you get a clickable résumé in the same email.

       To turn it on:
         1. Create a free account at cloudinary.com
         2. Settings → Upload → Add upload preset
              · Signing mode:  Unsigned
              · Folder:        resumes
              · (recommended)  restrict formats to pdf,doc,docx and set a
                               max file size, since unsigned presets are
                               publicly writable by anyone with the name
         3. Paste the two public identifiers below and re-run: node build.js

       Until both are filled in, the upload box hides itself and candidates
       use the "link to your résumé" field instead — the form still works.
    ───────────────────────────────────────────────────────────────────────── */
    const CV_UPLOAD = {
      cloudName: '',    // ← e.g. 'thinklens'
      uploadPreset: '', // ← e.g. 'resumes_unsigned'
    };
    const UPLOAD_READY = !!(CV_UPLOAD.cloudName && CV_UPLOAD.uploadPreset);

    const MAX_BYTES = 5 * 1024 * 1024;
    const OK_EXT = ['pdf', 'doc', 'docx'];

    const FORMSPREE_ID = 'xdapybyb';
    const cta = document.getElementById('apSubmit');
    const msg = document.getElementById('apMsg');
    const roleSel = document.getElementById('apRole');
    const drop = document.getElementById('apDrop');
    const fileIn = document.getElementById('apFile');
    const fileRow = document.getElementById('apFileRow');
    const fileName = document.getElementById('apFileName');
    const fileSize = document.getElementById('apFileSize');
    const barFill = document.getElementById('apBarFill');
    const urlField = document.getElementById('apResumeUrl');
    const linkWrap = document.getElementById('apLinkWrap');
    const linkInput = document.getElementById('apResumeLink');

    let uploading = false;

    function showMsg(text, ok) {
      msg.style.display = 'block';
      msg.style.color = ok ? '' : 'var(--err)';
      msg.textContent = text;
    }
    const prettySize = (b) => b < 1024 * 1024
      ? Math.round(b / 1024) + ' KB'
      : (b / 1024 / 1024).toFixed(1) + ' MB';

    // Without credentials there's nowhere to put the file — hide the dropzone
    // and make the link field the primary path rather than showing a control
    // that would silently fail.
    if (!UPLOAD_READY) {
      drop.hidden = true;
      linkWrap.querySelector('label').innerHTML = 'Link to your résumé <b>*</b>';
      linkInput.placeholder = 'Google Drive, Dropbox, or LinkedIn URL';
    }

    /* ── "Apply for this role" → preselect + scroll ── */
    document.querySelectorAll('.job-apply').forEach((btn) => {
      btn.addEventListener('click', () => {
        const role = btn.getAttribute('data-role');
        for (let i = 0; i < roleSel.options.length; i++) {
          if (roleSel.options[i].text === role) { roleSel.selectedIndex = i; break; }
        }
        document.getElementById('apply').scrollIntoView({
          behavior: reduceMotion ? 'auto' : 'smooth', block: 'start'
        });
        setTimeout(() => document.getElementById('apName').focus({ preventScroll: true }), reduceMotion ? 0 : 500);
      });
    });

    /* ── File selection + upload ── */
    function resetFile() {
      fileRow.hidden = true;
      fileRow.classList.remove('is-done', 'is-err');
      barFill.style.width = '0';
      urlField.value = '';
      fileIn.value = '';
      if (UPLOAD_READY) drop.hidden = false;
    }

    function handleFile(file) {
      if (!file) return;
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      if (OK_EXT.indexOf(ext) === -1) {
        showMsg('Résumé must be a PDF, DOC, or DOCX file.', false); return;
      }
      if (file.size > MAX_BYTES) {
        showMsg('That file is ' + prettySize(file.size) + '. Please keep it under 5 MB.', false); return;
      }
      msg.style.display = 'none';

      drop.hidden = true;
      fileRow.hidden = false;
      fileRow.classList.remove('is-done', 'is-err');
      fileName.textContent = file.name;
      fileSize.textContent = prettySize(file.size);
      barFill.style.width = '0';

      const data = new FormData();
      data.append('file', file);
      data.append('upload_preset', CV_UPLOAD.uploadPreset);

      const xhr = new XMLHttpRequest();
      xhr.open('POST', 'https://api.cloudinary.com/v1_1/' + CV_UPLOAD.cloudName + '/raw/upload');
      uploading = true;
      cta.disabled = true;

      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) barFill.style.width = Math.round((e.loaded / e.total) * 92) + '%';
      });
      xhr.addEventListener('load', () => {
        uploading = false;
        cta.disabled = false;
        let res = null;
        try { res = JSON.parse(xhr.responseText); } catch (err) { /* handled below */ }
        if (xhr.status >= 200 && xhr.status < 300 && res && res.secure_url) {
          urlField.value = res.secure_url;
          barFill.style.width = '100%';
          fileRow.classList.add('is-done');
        } else {
          fileRow.classList.add('is-err');
          barFill.style.width = '100%';
          showMsg("Couldn't upload that file. Please paste a link to your résumé instead.", false);
        }
      });
      xhr.addEventListener('error', () => {
        uploading = false;
        cta.disabled = false;
        fileRow.classList.add('is-err');
        barFill.style.width = '100%';
        showMsg("Couldn't upload that file. Please paste a link to your résumé instead.", false);
      });
      xhr.send(data);
    }

    if (UPLOAD_READY) {
      document.getElementById('apBrowse').addEventListener('click', (e) => { e.stopPropagation(); fileIn.click(); });
      drop.addEventListener('click', () => fileIn.click());
      fileIn.addEventListener('change', () => handleFile(fileIn.files[0]));
      document.getElementById('apFileRemove').addEventListener('click', resetFile);

      ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => {
        e.preventDefault(); drop.classList.add('is-over');
      }));
      ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => {
        e.preventDefault(); drop.classList.remove('is-over');
      }));
      drop.addEventListener('drop', (e) => {
        if (e.dataTransfer && e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
      });
    }

    /* ── Submit ── */
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      if (uploading) { showMsg('Your résumé is still uploading — one moment.', false); return; }
      if (!urlField.value && !linkInput.value.trim()) {
        showMsg('Please attach your résumé or paste a link to it.', false);
        linkInput.focus();
        return;
      }

      document.getElementById('apReplyto').value = document.getElementById('apEmail').value;
      cta.textContent = 'Submitting…';
      cta.disabled = true;
      msg.style.display = 'none';

      try {
        const res = await fetch('https://formspree.io/f/' + FORMSPREE_ID, {
          method: 'POST', body: new FormData(form), headers: { 'Accept': 'application/json' }
        });
        if (!res.ok) throw new Error('Server error');
        syncToSheet('applications', form); // fire-and-forget, before reset() clears fields
        if (typeof gtag === 'function') {
          gtag('event', 'application_submitted', { role: roleSel.value });
        }
        cta.classList.add('ap-cta-ok');
        cta.textContent = '✓ Application sent';
        showMsg("Thanks — we've got your application and will reply within a week.", true);
        form.reset();
        resetFile();
      } catch (err) {
        cta.disabled = false;
        cta.textContent = 'Submit application';
        showMsg('Something went wrong. Please email thinklensconsulting@gmail.com', false);
      }
    });
  })();
});
