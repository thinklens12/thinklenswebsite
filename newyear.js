/* GENERATED FILE — do not edit directly. Edit src/newyear/ and run: node build.js */
/* The New Year greeting. Scattered dots gather into last year, its last digit rearranges into the new one,
   fireworks go off, and the dots fly into the Thinklens mark as the page appears. About five seconds; any
   click, key or scroll ends it. Every position is worked out from the time, so nothing is remembered
   between frames. boot.js decides whether it plays at all. */
(() => {
  const root = document.documentElement;
  if (!root.classList.contains('ny')) return;              // it took too long to arrive and the page has opened
  window.newYearOn = true;
  const GATHER = .15, TURN = 1.4, SAY = 1.75, LEAVE = 4.05, OVER = 5;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const today = new Date(), year = today.getFullYear() + (today.getMonth() ? 1 : 0);
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const out = (t) => 1 - Math.pow(1 - clamp(t), 4), both = (t) => { t = clamp(t); return t * t * t * (t * (6 * t - 15) + 10); };
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  const start = async () => {
    if (document.readyState === 'loading') await new Promise((ok) => document.addEventListener('DOMContentLoaded', ok, { once: true }));
    if (document.hidden) await new Promise((ok) => { const see = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', see); ok(); } }; document.addEventListener('visibilitychange', see); });
    await Promise.race([document.fonts.load('800 80px "Plus Jakarta Sans"', '0123456789'), wait(900)]);
    if (!/[?&]newyear\b/.test(location.search)) try { localStorage.setItem('newyear', today.toDateString()); } catch (_) { /* private mode */ }

    const style = document.createElement('style'); style.textContent = ".nye{position:fixed;inset:0;z-index:2000;overflow:hidden;color:#fff;cursor:pointer;-webkit-tap-highlight-color:transparent}\n.nye-bg{position:absolute;inset:0;background:radial-gradient(70% 60% at 50% 52%,rgba(0,122,255,.13),transparent 70%),var(--bg)}\n.nye canvas{position:absolute;inset:0;width:100%;height:100%}\n.nye-in{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 20px 24px;text-align:center}\n.nye-h{margin:0;font:800 clamp(2.2rem,5.4vw,4.6rem)/1.15 var(--display);letter-spacing:-.035em}\n.nye-h span{display:inline-block;overflow:hidden;padding:0 .04em .16em;margin:0 .07em -.16em;vertical-align:top}\n.nye-h i{display:inline-block;font-style:normal;transform:translateY(115%)}\n.nye-p{margin:0;font:400 clamp(1rem,1.5vw,1.2rem)/1.5 var(--body);color:var(--g200);opacity:0}\n.nye.say .nye-h i{transform:none;transition:transform .7s var(--ease-out)}\n.nye.say .nye-h span:nth-child(2) i{transition-delay:.09s}\n.nye.say .nye-h span:nth-child(3) i{transition-delay:.18s}\n.nye.say .nye-p{opacity:1;transition:opacity .5s .45s var(--ease-out)}\n.nye-skip{position:absolute;left:50%;bottom:max(22px,env(safe-area-inset-bottom));transform:translateX(-50%);min-width:72px;min-height:44px;border:0;background:none;color:var(--g300);font:500 .9rem var(--body);cursor:pointer}\n.nye-skip:hover{color:#fff}\n.nye-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}\n.nye.out{pointer-events:none}\n.nye.out .nye-bg{opacity:0;transition:opacity .5s .28s var(--ease)}\n.nye.out .nye-in,.nye.out .nye-skip{opacity:0;transition:opacity .22s var(--ease-out)}\n.nye.bye{opacity:0;pointer-events:none;transition:opacity .28s var(--ease-out)}\n.nye.calm{animation:nyeIn .4s var(--ease-out) both}\n@keyframes nyeIn{from{opacity:0}}"; document.head.append(style);
    const box = document.createElement('div'); box.className = 'nye' + (calm ? ' calm' : '');
    box.innerHTML = '<div class="nye-bg"></div><canvas aria-hidden="true"></canvas><div class="nye-in" aria-hidden="true"><p class="nye-h"><span><i>Happy</i></span><span><i>New</i></span><span><i>Year</i></span></p><div class="nye-gap"></div><p class="nye-p">Wishing you clean data and clear answers.</p></div><p class="nye-sr" role="status"></p><button type="button" class="nye-skip">Skip</button>';
    root.append(box); root.classList.add('ny-on');
    setTimeout(() => { box.querySelector('.nye-sr').textContent = 'Happy New Year ' + year + ' from Thinklens. Wishing you clean data and clear answers.'; }, 120);

    /* ── The digits, as dots ── */
    const W = innerWidth, H = innerHeight, D = Math.min(devicePixelRatio || 1, 2);
    const canvas = box.querySelector('canvas'), ctx = canvas.getContext('2d');
    canvas.width = W * D; canvas.height = H * D; ctx.scale(D, D);
    const size = Math.min(W * .345, H * .4), gap = Math.max(4, Math.min(9, size / 34)), font = '800 ' + size + 'px "Plus Jakarta Sans",sans-serif';
    ctx.font = font;
    const zero = ctx.measureText('0'), cell = zero.width * 1.03, tall = zero.actualBoundingBoxAscent;
    const space = box.querySelector('.nye-gap'); space.style.height = tall + Math.max(48, size * .24) + 'px';
    const at = space.getBoundingClientRect(), midY = at.top + at.height / 2;
    const dotsOf = (ch, cx) => {
      const c = document.createElement('canvas'), w = c.width = Math.ceil(cell * 1.1), h = c.height = Math.ceil(tall * 1.1), g = c.getContext('2d', { willReadFrequently: true });
      g.font = font; g.textAlign = 'center'; g.fillText(ch, w / 2, h / 2 + tall / 2);
      const px = g.getImageData(0, 0, w, h).data, list = [];
      for (let y = (h / 2) % gap; y < h; y += gap) for (let x = (w / 2) % gap; x < w; x += gap) if (px[(Math.round(y) * w + Math.round(x)) * 4 + 3] > 120) list.push([cx + x - w / 2, midY + y - h / 2]);
      return list;
    };
    const was = String(year - 1), now = String(year), dots = [];
    [...now].forEach((ch, i) => {
      const cx = W / 2 + (i - (now.length - 1) / 2) * cell, a = dotsOf(was[i], cx), b = ch === was[i] ? null : dotsOf(ch, cx);
      const n = b ? Math.max(a.length, b.length) : a.length, used = new Map();
      if (b) b.forEach((p, k) => used.set(a.length >= b.length ? Math.floor(k * a.length / b.length) : k, p));
      for (let k = 0; k < n; k++) {
        const home = a[k] || [cx, midY], far = Math.sqrt(.02 + rnd()) * .62, ang = rnd() * 6.283;
        dots.push({
          from: [W / 2 + Math.cos(ang) * far * W, H / 2 + Math.sin(ang) * far * H], home, born: !a[k], drift: rnd() * 6.283,
          late: (home[0] - W / 2 + cell * 2) / (cell * 4) * .3 + rnd() * .12, bend: (rnd() - .5) * 160,
          to: b ? used.get(k) || null : home, turns: !!b, late2: rnd() * .16, ang, push: .4 + rnd() * .9, late3: rnd() * .22,
        });
      }
    });

    /* ── Where they go at the end: the big mark on the homepage, or the one in the header ── */
    const big = document.querySelector('.hero-mark'), small = document.querySelector('.nav-logo svg'), r1 = big && big.getBoundingClientRect(), r2 = small && small.getBoundingClientRect();
    const mark = r1 && r1.width && r1.top + r1.height / 2 > 0 && r1.top + r1.height / 2 < H ? { x: r1.left + r1.width / 2, y: r1.top + r1.height / 2, r: r1.width * .38 }
      : r2 && r2.width ? { x: r2.left + r2.height / 2, y: r2.top + r2.height / 2, r: r2.height * .42 } : { x: W / 2, y: H / 2, r: 40 };
    dots.forEach((d, i) => { const a = i * 2.39996, ring = i % 5 < 3, r = mark.r * (ring ? 1 : .55 * Math.sqrt(rnd())); d.end = [mark.x + Math.cos(a) * r, mark.y + Math.sin(a) * r]; });

    const DRAG = 3.4, FALL = 34;
    /* ── Fireworks ── [when, across, down, size]. The first is the turning digit's own leftover dots. */
    const narrow = W < 700, reach = narrow ? W * .42 : Math.min(W, H) * .34, wide = cell * 2.2;
    const shells = [[1.9, .2, .25, 1], [2.15, .82, .21, 1.1], [2.45, .5, .1, .8], [2.65, .12, .74, .9], [2.9, .88, .72, 1.05], [3.15, .33, .13, .95], [3.4, .7, .15, .9]].map(([t, x, y, k], n) => {
      const cx = W * x, cy = H * y, count = narrow ? 60 : 96;
      return {
        t, x: cx, y: cy, k, hue: n % 2, under: cy < midY && Math.abs(cx - W / 2) < wide ? at.top - 40 : H,   // rockets don't cross the digits
        sparks: Array.from({ length: count }, (_, i) => { const a = i * 2.39996 + n, v = reach * k * DRAG * (i % 4 ? .8 + rnd() * .26 : .3 + rnd() * .3); return [Math.cos(a) * v, Math.sin(a) * v, .8 + rnd() * .55, i % 4 === 0 || rnd() > .72]; }),
      };
    });
    const fly = (v, t) => v * (1 - Math.exp(-DRAG * t)) / DRAG;

    const sprite = (color) => { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 32; g.fillStyle = color; g.arc(16, 16, 15, 0, 7); g.fill(); return c; };
    const white = sprite('#fff'), blue = sprite('#007AFF'), pale = sprite('#6db3ff');
    const glow = document.createElement('canvas'); glow.width = glow.height = 128;
    { const g = glow.getContext('2d'), f = g.createRadialGradient(64, 64, 0, 64, 64, 64); f.addColorStop(0, 'rgba(0,122,255,.5)'); f.addColorStop(1, 'rgba(0,122,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 128, 128); }
    const put = (img, x, y, r, a) => { if (a <= .01 || r <= .1) return; ctx.globalAlpha = a; ctx.drawImage(img, x - r, y - r, r * 2, r * 2); };

    const paint = (t) => {
      ctx.clearRect(0, 0, W, H);
      ctx.lineCap = 'round';
      shells.forEach((s) => {
        const up = (t - s.t + .4) / .4, age = t - s.t, stay = 1 - clamp((t - LEAVE) / .3);
        if (up > 0 && up < 1) {                             // the rocket climbing
          const y = s.under + (s.y - s.under) * out(up), y0 = s.under + (s.y - s.under) * out(up - .14);
          ctx.globalAlpha = .55 * (1 - up * .7); ctx.strokeStyle = '#6db3ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(s.x, y); ctx.lineTo(s.x, y0); ctx.stroke();
        }
        if (age < 0 || age > 1.35 || !stay) return;
        put(glow, s.x, s.y, reach * s.k * 1.25, .6 * Math.pow(1 - clamp(age / .8), 2) * stay);
        ctx.lineWidth = narrow ? 1.5 : 2;
        s.sparks.forEach(([vx, vy, life, bright]) => {      // a head with a tail that shortens as it slows
          const left = 1 - age / life; if (left <= 0) return;
          const back = Math.max(0, age - .13), x = s.x + fly(vx, age), y = s.y + fly(vy, age) + FALL * age * age, a = Math.min(1, left * 1.6) * stay;
          ctx.globalAlpha = a * .5; ctx.strokeStyle = bright ? '#fff' : s.hue ? '#4da2ff' : '#007AFF'; ctx.beginPath();
          ctx.moveTo(s.x + fly(vx, back), s.y + fly(vy, back) + FALL * back * back); ctx.lineTo(x, y); ctx.stroke();
          put(bright ? white : s.hue ? pale : blue, x, y, (narrow ? 1.5 : 2.1) * (.5 + .5 * left), a);
        });
      });
      const R = gap * .4, seen = clamp(t / .25);
      dots.forEach((d) => {
        const g = out((t - GATHER - d.late) / 1), loose = 1 - g, side = Math.sin(g * Math.PI) * d.bend;
        let x = d.from[0] + Math.cos(d.drift + t) * 14 * loose, y = d.from[1] + Math.sin(d.drift + t) * 14 * loose;
        x += (d.home[0] - x) * g + side * .5; y += (d.home[1] - y) * g - side;
        let r = R * (.75 + .25 * g) * (1 + .13 * g * Math.sin(t * 5 - d.home[0] * .018)), a = seen * (.45 + .55 * g), b = 0;
        if (d.turns) {
          const m = both((t - TURN - d.late2) / .55);
          if (d.to) { const arc = Math.sin(m * Math.PI) * size * .12 * d.push; x += (d.to[0] - d.home[0]) * m + Math.cos(d.ang) * arc; y += (d.to[1] - d.home[1]) * m + Math.sin(d.ang) * arc; b = m; if (d.born) a *= m; }
          else { const age = Math.max(0, t - TURN - .2); x += fly(Math.cos(d.ang) * reach * 3.4 * d.push, age); y += fly(Math.sin(d.ang) * reach * 3.4 * d.push, age) + FALL * age * age; b = clamp(age * 4); a *= d.born ? 0 : 1 - clamp(age / 1.1); }
        }
        const e = both((t - LEAVE - d.late3) / .55);
        if (e) { x += (d.end[0] - x) * e; y += (d.end[1] - y) * e; r *= 1 - .55 * e; a *= 1 - clamp((t - LEAVE - .62) / .33); }
        put(white, x, y, r, a * (1 - b)); put(blue, x, y, r, a * b);
      });
      ctx.globalAlpha = 1;
    };

    /* ── Playing it ── */
    let over = false;
    const see = (x, y) => document.dispatchEvent(new CustomEvent('thinkbot-look', { detail: [x, y] }));   // thinkbot watches
    const close = () => { box.remove(); style.remove(); root.classList.remove('ny', 'ny-on'); };
    const stop = () => {
      if (over) return; over = true;
      ['pointerdown', 'keydown', 'wheel', 'touchmove', 'resize'].forEach((ev) => removeEventListener(ev, quit, true));
    };
    const quit = (e) => {
      if (e.type === 'keydown' && ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
      if (e.type === 'resize' && innerWidth === W) return;  // a phone's address bar sliding away
      stop(); box.classList.add('bye'); setTimeout(close, 300);
    };
    ['pointerdown', 'keydown', 'wheel', 'touchmove', 'resize'].forEach((ev) => addEventListener(ev, quit, { capture: true, passive: true }));
    box.querySelector('.nye-skip').onclick = () => quit({});

    if (calm) { dots.forEach((d) => { d.late = 0; }); shells.length = 0; box.classList.add('say'); paint(LEAVE); await wait(3000); if (!over) quit({}); return; }
    let t = 0, last = 0, next = 0;
    const cues = [[.1, () => see(W / 2, midY)], [SAY, () => box.classList.add('say')], ...shells.map((s) => [s.t - .25, () => see(s.x, s.y)]), [LEAVE, () => { stop(); box.classList.add('out'); see(mark.x, mark.y); }]].sort((a, b) => a[0] - b[0]);
    const step = (ms) => {
      if (box.classList.contains('bye')) return;
      t += last ? Math.min(.1, (ms - last) / 1000) : 0; last = ms;
      while (cues[next] && t >= cues[next][0]) cues[next++][1]();
      paint(t);
      if (t < OVER) requestAnimationFrame(step); else close();
    };
    requestAnimationFrame(step);
  };
  start().catch(() => { root.classList.remove('ny', 'ny-on'); const b = document.querySelector('.nye'); if (b) b.remove(); });
})();
