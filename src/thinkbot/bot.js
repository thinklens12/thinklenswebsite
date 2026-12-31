/* thinkbot's face and conversation. The answers come from match.js; nothing a visitor types leaves the page. */
document.addEventListener('DOMContentLoaded', () => {
  const $ = (id) => document.getElementById(id), root = $('thinkbot');
  if (!root) return;
  const panel = $('tbPanel'), log = $('tbLog'), form = $('tbForm'), input = $('tbInput'), opener = $('tbOpen'), hi = $('tbHi');
  const still = matchMedia('(prefers-reduced-motion: reduce)'), mouse = matchMedia('(hover:hover) and (pointer:fine)'), phone = matchMedia('(max-width:560px)');
  const page = location.pathname.replace(/index\.html$/, '');
  const track = (name, params) => { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); };
  root.hidden = false;

  // This tab only: the conversation follows the visitor from page to page and is gone when the tab closes.
  let state = { open: false, log: [] };
  try { state = { ...state, ...JSON.parse(sessionStorage.getItem('thinkbot') || '{}') }; } catch (_) { /* private mode */ }
  const save = () => { try { sessionStorage.setItem('thinkbot', JSON.stringify({ ...state, log: state.log.slice(-24) })); } catch (_) { /* private mode */ } };

  /* ── What it knows: loaded on first interest, not with the page ── */
  let brain;
  const wake = () => brain || (brain = new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = '/thinkbot.js'; s.onload = () => window.thinkbotBrain ? ok(window.thinkbotBrain) : no(); s.onerror = no;
    document.head.append(s);
  }).catch((e) => { brain = null; throw e; }));
  ['pointerenter', 'focus'].forEach((ev) => opener.addEventListener(ev, () => wake().catch(() => {}), { once: true }));

  /* ── The eyes ── they look at the pointer, at what is being typed, and the way the page scrolls. */
  const faces = [...root.querySelectorAll('.tb-eyes')].map((svg) => ({ svg, eyes: [...svg.querySelectorAll('g')].map((g) => {
    const [ball, pupil] = g.children; return { pupil, x: +ball.getAttribute('cx'), y: +ball.getAttribute('cy'), r: +ball.getAttribute('r'), px: .3, py: -.34 };
  }) }));
  const rest = [.3, -.34];                       // up and to the right: thinking
  let target = null, raf = 0, last = 0, blinked = 0, back;
  const draw = () => faces.forEach((f) => f.eyes.forEach((e) => { e.pupil.setAttribute('cx', (e.x + e.px * e.r).toFixed(1)); e.pupil.setAttribute('cy', (e.y + e.py * e.r).toFixed(1)); }));
  draw();
  const step = (t) => {
    const ease = still.matches ? 1 : 1 - Math.exp(-Math.min(.05, (t - last) / 1000 || .016) * 13);
    let moving = false; last = t; raf = 0;
    faces.forEach((f) => {
      const box = target && target.at ? f.svg.getBoundingClientRect() : null;
      if (box && !box.width) return;
      f.eyes.forEach((e) => {
        let [gx, gy] = target && target.dir || rest;
        if (box) {
          const k = box.width / 254, dx = target.at[0] - box.left - e.x * k, dy = target.at[1] - box.top - e.y * k, far = Math.hypot(dx, dy) || 1, m = .46 * Math.min(1, far / (e.r * k));
          gx = dx / far * m; gy = dy / far * m;
        }
        e.px += (gx - e.px) * ease; e.py += (gy - e.py) * ease;
        if (Math.abs(gx - e.px) + Math.abs(gy - e.py) > .004) moving = true;
      });
    });
    draw();
    if (moving) raf = requestAnimationFrame(step);
  };
  const look = (to, ms) => {
    if (still.matches) return;
    target = to; clearTimeout(back);
    if (ms) back = setTimeout(() => look(null), ms);
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); }
  };
  const blink = () => {
    if (still.matches) return;
    blinked = performance.now();
    faces.forEach(({ svg }) => { svg.classList.remove('blink'); void svg.getBoundingClientRect(); svg.classList.add('blink'); });
  };
  root.addEventListener('animationend', (e) => { const s = e.target.closest('.tb-eyes'); if (s) s.classList.remove('blink'); });
  let pause = 0, gap = 5000;                     // while it watches the keyboard it ignores the mouse
  document.addEventListener('pointermove', (e) => {
    const now = performance.now();
    if (e.pointerType !== 'mouse' || now < pause) return;
    look({ at: [e.clientX, e.clientY] });
    if (now - blinked > gap) { blink(); gap = 5000 + Math.random() * 5000; }   // blinks only while somebody is there
  }, { passive: true });
  document.addEventListener('thinkbot-look', (e) => { pause = performance.now() + 700; look({ at: e.detail }, 1200); });   // the New Year fireworks
  let from = scrollY;
  addEventListener('scroll', () => { if (mouse.matches) return; const d = scrollY - from; from = scrollY; if (Math.abs(d) > 2) look({ dir: [0, d > 0 ? .44 : -.44] }, 500); }, { passive: true });
  opener.addEventListener('pointerenter', blink);

  /* ── Writing the conversation ── everything goes in as text, never as HTML. */
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const rich = (text) => {                       // email addresses and the phone number become links
    const p = el('p');
    text.split(/([\w.]+@[\w.]+\.\w+|\+\d[\d ]{8,}\d)/).forEach((bit, i) => {
      if (i % 2) { const a = el('a', '', bit); a.href = bit.includes('@') ? 'mailto:' + bit : 'tel:' + bit.replace(/ /g, ''); p.append(a); } else p.append(bit);
    });
    return p;
  };
  const chips = (list) => { const box = el('div', 'tb-chips'); list.forEach(([text, run, cls]) => { const b = el('button', cls || '', text); b.type = 'button'; b.onclick = run; box.append(b); }); return box; };
  const links = (list, question) => chips(list.map(([text, to], i) => [text, () => go(to, question), i ? '' : 'go']));
  const faqChips = (ix, list) => chips(list.map((it) => [it.q, () => ask(it.q)]));
  const MAIL = 'hello@thinklens.in';
  const reach = () => {                          // ends every answer. The address is written out too: not everyone has a mail app set up
    const box = el('div', 'tb-reach'), a = el('a', 'tb-mail', 'Contact us');
    a.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('Enquiry from the Thinklens website');
    a.onclick = () => track('thinkbot_handover', { to: 'email' });
    box.append(el('p', '', 'To know more, please reach us.'), a, el('span', '', MAIL));
    return box;
  };
  const starters = (ix) => {
    const own = ix.items.filter((it) => !it.extra && it.p === page && page !== '/').slice(0, 2);
    const usual = ['What does Thinklens do?', 'How are engagements priced — T&M, Fixed-Scope, or retainer?', 'How quickly can you start on a new engagement?', 'Do you work as a sub-contractor under our MSA?'];
    return own.concat(usual.map((q) => ix.items.find((it) => it.q === q)).filter(Boolean)).slice(0, 4);
  };

  // One entry: { me } what the visitor asked, or { kind, ids, me } what it answered. Saved as ids, drawn from the data.
  const paint = (ix, m, fresh) => {
    if (m.me) log.append(el('div', 'tb-me' + (fresh ? ' new' : ''), m.me));
    const box = el('div', 'tb-it' + (fresh ? ' new' : '')), items = m.ids.map((id) => ix.items.find((it) => it.id === id)).filter(Boolean), it = items[0];
    if (m.kind === 'answer' && it) {
      if (it.q && it.q !== m.me) box.append(el('p', 'tb-faq', it.q));       // always shows which question it is answering
      box.append(rich(it.a));
      if (it.links) box.append(links(it.links, ''));
      let next = [];
      if (it.p) {
        const src = el('p', 'tb-src'), a = el('a', '', 'From ' + it.t); a.href = it.p === page ? '#faq' : it.p + '#faq'; src.append(a); box.append(src);
        const asked = new Set(state.log.flatMap((x) => x.ids));
        if (fresh) next = ix.items.filter((o) => o.p === it.p && !asked.has(o.id)).slice(0, 2);
      }
      const greeting = it.whole && it.id !== 'who', offered = (it.links || []).some(([, to]) => to === 'write' || to === 'call');
      if (!greeting && !offered) box.append(reach());   // "Hello" doesn't need it, and some answers are the contact details
      if (next.length) box.append(faqChips(ix, next));  // after the button, so a long answer can't push it out of sight
    } else if (m.kind === 'maybe' && items.length) {
      box.append(el('p', '', "I don't have an exact answer to that. Is it one of these?"), faqChips(ix, items), links([['None of these, ask the team', 'write']], m.me));
      box.lastChild.firstChild.className = '';
    } else {
      box.append(el('p', '', "That isn't in our FAQs, and I'd rather not guess. The team can answer it."), links([['Send this question', 'write'], ['Book a call', 'call']], m.me));
    }
    log.append(box);
    return box;
  };
  const welcome = (ix) => { const box = el('div', 'tb-it'); box.append(el('p', '', "Hello, I'm thinkbot. Ask me anything about working with Thinklens."), faqChips(ix, starters(ix))); log.append(box); };
  const broken = () => { log.textContent = ''; const box = el('div', 'tb-it'); box.append(el('p', '', "I can't load the FAQs right now. You can still reach the team."), links([['Write to us', 'write'], ['Book a call', 'call']], '')); log.append(box); };

  let drawn = false;
  const show = () => wake().then((ix) => { if (!drawn) { drawn = true; log.textContent = ''; welcome(ix); state.log.forEach((m) => paint(ix, m)); [...log.querySelectorAll('.tb-reach')].slice(0, -1).forEach((r) => r.remove()); log.scrollTop = log.scrollHeight; } return ix; }, broken);

  const ask = (text) => show().then((ix) => {
    if (!ix) return;
    const r = ix.ask(text, page), m = { me: text, kind: r.kind, ids: r.items.map((it) => it.id) };
    if (log.contains(document.activeElement)) (mouse.matches ? input : log).focus({ preventScroll: true });   // the button they pressed is about to go
    log.querySelectorAll('.tb-reach').forEach((r) => r.remove());   // only the latest answer carries it
    log.querySelectorAll('.tb-chips').forEach((c) => { if (!c.querySelector('.go')) c.remove(); });   // old suggestions have done their job
    state.log.push(m); save();
    const box = paint(ix, m, true), mine = box.previousElementSibling;
    log.scrollTo({ top: Math.min(mine.offsetTop - log.offsetTop - 16, log.scrollHeight), behavior: still.matches ? 'auto' : 'smooth' });
    blink();
    track('thinkbot_answer', { result: r.kind, faq: r.items[0] ? (r.items[0].q || r.items[0].id).slice(0, 90) : 'none' });   // which FAQ, never what was typed
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); const text = input.value.trim(); if (!text) { input.focus(); return; } input.value = ''; ask(text); });
  input.addEventListener('input', () => {        // reads along
    const b = input.getBoundingClientRect(); pause = performance.now() + 1200;
    look({ at: [b.left + 16 + Math.min(b.width - 32, input.value.length * 8.2), b.top + 20] }, 1200);
  });

  /* ── Handing over to a person ── opens the right row of the contact section, with the question filled in. */
  const deliver = (where, question) => {
    const sec = $('contact'), row = where === 'call' ? $('callRow') : $('contactForm') && $('contactForm').closest('details');
    if (!sec || !row) return false;
    row.open = true;
    const msg = $('fmessage');
    if (where === 'write' && question && msg && !msg.value) msg.value = question;
    row.scrollIntoView({ block: 'start', behavior: still.matches ? 'auto' : 'smooth' });
    // Once the row has opened. On a phone the keyboard would cover the form, so only the row gets focus there.
    setTimeout(() => (where === 'write' && mouse.matches ? $('fname') : row.querySelector('summary')).focus({ preventScroll: true }), 120);
    return true;
  };
  const go = (to, question) => {
    if (to[0] === '/') { if (phone.matches) state.open = false; save(); location.href = to; return; }
    track('thinkbot_handover', { to });
    close(true);
    if (deliver(to, question)) return;
    try { sessionStorage.setItem('thinkbot-go', JSON.stringify([to, question || ''])); } catch (_) { /* private mode */ }
    location.href = '/#contact';
  };
  try { const next = JSON.parse(sessionStorage.getItem('thinkbot-go')); if (next && $('contact')) { sessionStorage.removeItem('thinkbot-go'); setTimeout(() => deliver(...next), 400); } } catch (_) { /* private mode */ }
  root.querySelector('[data-tb-go]').onclick = () => go('write', '');

  /* ── Opening and closing ── */
  let hiding, caller = opener;                   // focus goes back to whichever button opened it
  const open = (quiet) => {
    clearTimeout(hiding);
    panel.hidden = false; hi.classList.remove('on'); state.open = true; save();
    try { localStorage.setItem('thinkbot-met', '1'); } catch (_) { /* private mode */ }
    opener.setAttribute('aria-expanded', 'true'); opener.setAttribute('aria-label', 'Close thinkbot');
    if (!quiet) { panel.classList.add('away'); void panel.offsetWidth; blink(); track('thinkbot_open'); }
    panel.classList.remove('away');
    show();
    if (!quiet) (mouse.matches ? input : panel).focus({ preventScroll: true });   // on a phone the keyboard waits until they tap
  };
  const close = (quiet) => {
    if (panel.hidden) return;
    state.open = false; save();
    opener.setAttribute('aria-expanded', 'false'); opener.setAttribute('aria-label', 'Ask thinkbot a question');
    if (!quiet || panel.contains(document.activeElement)) caller.focus({ preventScroll: true });
    panel.classList.add('away'); hiding = setTimeout(() => { panel.hidden = true; }, 220);
  };
  opener.onclick = () => { if (state.open) return close(); caller = opener; open(); };
  document.querySelectorAll('[data-tb-ask]').forEach((line) => {
    const b = line.querySelector('button');
    line.hidden = false;
    b.addEventListener('pointerenter', () => wake().catch(() => {}), { once: true });
    b.onclick = () => { caller = b; if (state.open) input.focus({ preventScroll: true }); else open(); };
  });
  $('tbClose').onclick = () => close();
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.open) { e.stopPropagation(); close(); } });
  panel.addEventListener('click', (e) => { const a = e.target.closest('a'); if (a && phone.matches && !/^(mailto|tel):/.test(a.href)) close(true); });   // so they can see where the link went
  if (state.open && !phone.matches) open(true); else state.open = false;

  // Phones: stay above the keyboard.
  const vv = window.visualViewport;
  if (vv) {
    const fit = () => {
      const below = Math.max(0, innerHeight - vv.height - vv.offsetTop);
      root.style.setProperty('--tb-b', below + 'px'); root.style.setProperty('--tb-h', vv.height + 'px');
      root.classList.toggle('typing', below > 120);
    };
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
  }

  // Say hello once, to a visitor who has never opened it.
  let met = true; try { met = !!localStorage.getItem('thinkbot-met'); } catch (_) { /* private mode */ }
  if (!met && mouse.matches && !state.open) setTimeout(() => {
    if (state.open) return;
    hi.classList.add('on'); blink();
    try { localStorage.setItem('thinkbot-met', '1'); } catch (_) { /* private mode */ }
    setTimeout(() => hi.classList.remove('on'), 6000);
  }, 3500);
});
