#!/usr/bin/env node
/*
 * Draws the wireframe illustrations in /images/case-studies/*.svg, in the same
 * line language as the homepage globe. Zero dependencies:
 *
 *   node scripts/gen-case-study-art.js
 *
 * Each object is a set of parametric surfaces projected to 2D. Lines facing the
 * viewer are drawn bright, lines facing away faint, so shapes read as see-through.
 *
 * Subjects are deliberately generic to the industry. Don't swap in a product that
 * would point to a particular company: the case studies are anonymized.
 */
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'images', 'case-studies');
const W = 640, H = 400;
const PANEL = '#0e0f13', ACCENT = '#007AFF', TINT = '#4da2ff';
const { sin, cos, PI } = Math;
const TAU = PI * 2;

const rot = ([x, y, z], [ax, ay, az]) => {
  [x, z] = [x * cos(ay) + z * sin(ay), -x * sin(ay) + z * cos(ay)];
  [y, z] = [y * cos(ax) - z * sin(ax), y * sin(ax) + z * cos(ax)];
  [x, y] = [x * cos(az) - y * sin(az), x * sin(az) + y * cos(az)];
  return [x, y, z];
};
// Yaw, then pitch, then roll. An object's pose: rotation, scale (px per unit) and screen centre. +z faces the viewer.
const pose = (r, s, cx, cy) => (p) => {
  const [x, y, z] = rot(p, r);
  return [cx + x * s, cy - y * s, z * s];
};

// Drop points that sit on the straight line between their neighbours (Douglas–Peucker).
function simplify(p, tol = 0.12) {
  if (p.length < 3) return p;
  const a = p[0], b = p[p.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let worst = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const d = L < 1e-6 ? Math.hypot(p[i][0] - a[0], p[i][1] - a[1])
      : Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / L;
    if (d > worst) { worst = d; at = i; }
  }
  return worst <= tol ? [a, b] : simplify(p.slice(0, at + 1), tol).slice(0, -1).concat(simplify(p.slice(at), tol));
}

const n1 = (v) => Math.round(v * 10) / 10;
const poly = (pts, close) => 'M' + pts.map((p) => n1(p[0]) + ' ' + n1(p[1])).join('L') + (close ? 'Z' : '');

function hull(pts) {
  const p = pts.map((q) => [q[0], q[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const x = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (arr) => arr.reduce((h, q) => {
    while (h.length > 1 && x(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
    h.push(q); return h;
  }, []);
  return half(p).slice(0, -1).concat(half(p.slice().reverse()).slice(0, -1));
}

/* Grid lines of a surface f(u,v), u and v in 0..1, split into front/back strokes. */
function surface(f, view, { nu, nv, steps = 240, flip = 1, uLines = true, vLines = true }) {
  const at = (u, v) => view(f(u, v));
  const facing = (u, v) => {
    const e = 1e-3, a = at(u - e, v), b = at(u + e, v), c = at(u, v - e), d = at(u, v + e);
    return ((b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])) * flip < 0;
  };
  const front = [], back = [], all = [];
  const trace = (pt) => {
    let run = null, side = null;
    for (let i = 0; i < steps; i++) {
      const a = pt(i / steps), b = pt((i + 1) / steps), m = pt((i + 0.5) / steps);
      const s = facing(...m);
      const A = at(...a), B = at(...b);
      all.push(A, B);
      if (s !== side) { if (run) (side ? front : back).push(poly(simplify(run))); run = [A]; side = s; }
      run.push(B);
    }
    if (run) (side ? front : back).push(poly(simplify(run)));
  };
  if (uLines) for (let i = 0; i <= nu; i++) trace((t) => [i / nu, t]);
  if (vLines) for (let j = 0; j < nv; j++) trace((t) => [t, j / nv]);
  return { front: front.join(''), back: back.join(''), all };
}

// Piecewise-linear profile [[axial, radius], …] sampled by arc length.
function profile(pts) {
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  const total = seg.reduce((a, b) => a + b, 0);
  return (u) => {
    let d = Math.min(Math.max(u, 0), 1) * total, i = 0;
    while (i < seg.length - 1 && d > seg[i]) d -= seg[i++];
    const k = seg[i] ? d / seg[i] : 0;
    return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
  };
}
const revolveY = (prof) => (u, v) => { const [h, r] = prof(u); return [r * cos(v * TAU), h, r * sin(v * TAU)]; };
const revolveZ = (prof) => (u, v) => { const [h, r] = prof(u); return [r * cos(v * TAU), r * sin(v * TAU), h]; };
const arc = (cx, cy, r, a0, a1, n = 10) => Array.from({ length: n + 1 }, (_, i) => {
  const a = a0 + (a1 - a0) * i / n; return [cx + r * cos(a), cy + r * sin(a)];
});

const line = (d, o = 0.9, w = 1.3, c = ACCENT) => d ? `<path d="${d}" stroke="${c}" stroke-opacity="${o}" stroke-width="${w}"/>` : '';
const fill = (d, c = PANEL, o = 1) => `<path d="${d}" fill="${c}" fill-opacity="${o}" stroke="none"/>`;
// `outline` closes the silhouette of a convex shape; `solid` hides whatever is behind it.
const draw = (s, { f = 0.85, b = 0.16, w = 1.2, solid = true, outline = false } = {}) =>
  (solid ? fill(poly(hull(s.all), true)) : '') + line(s.back, b, 1) + line(s.front, f, w) +
  (outline ? line(poly(simplify(hull(s.all)), true), f, 1.4) : '');
const dot = (x, y, r = 4) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${r}" fill="${TINT}" stroke="none"/>`;

const svg = (title, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" fill="none" stroke-linejoin="round" stroke-linecap="round">
<title>${title}</title>
<defs><radialGradient id="g" cx=".5" cy=".5" r=".6"><stop stop-color="${ACCENT}" stop-opacity=".16"/><stop offset="1" stop-color="${ACCENT}" stop-opacity="0"/></radialGradient></defs>
<rect width="${W}" height="${H}" fill="${PANEL}"/><rect width="${W}" height="${H}" fill="url(#g)"/>
${body}
</svg>
`;

/* ── Aerospace: jet engine fan ── */
function aerospace() {
  const view = pose([0.22, -0.62, 0], 142, 318, 200);
  const shell = profile([[-1.5, 0.78], [-0.9, 0.98], [-0.2, 1.1], [0.12, 1.1], [0.26, 1.05], [0.3, 1.0], [0.24, 0.95], [0.0, 0.92], [-0.12, 0.92]]);
  const nacelle = surface(revolveZ(shell), view, { nu: 14, nv: 40, flip: 1 });
  const spinner = surface(revolveZ(profile([[0.22, 0.001], [0.14, 0.1], [0.02, 0.18], [-0.12, 0.24]])), view, { nu: 4, nv: 12, flip: 1 });
  const ring = (r, z) => Array.from({ length: 97 }, (_, i) => view([r * cos(i / 96 * TAU), r * sin(i / 96 * TAU), z]));
  let blades = '', mids = '';
  const N = 22;
  for (let k = 0; k < N; k++) {
    const edge = (side) => Array.from({ length: 13 }, (_, i) => {
      const t = i / 12, r = 0.23 + 0.68 * t, tw = 0.55 * t * t;
      const a = k / N * TAU + tw + side * (0.1 + 0.02 * t) * (1.35 - 0.45 * t);
      return view([r * cos(a), r * sin(a), -0.12 + side * 0.07 * (1 - 0.4 * t)]);
    });
    blades += poly(edge(-1).concat(edge(1).reverse()), true);
    mids += poly(edge(0));
  }
  const face = poly(ring(0.92, -0.12), true);
  return svg('Wireframe drawing of a jet engine fan', [
    fill(poly(hull(nacelle.all), true)),
    line(nacelle.back, 0.12, 1), line(nacelle.front, 0.6, 1.1),
    fill(face), line(face, 0.8, 1.2), line(blades, 0.85, 1.2), line(mids, 0.3, 1),
    draw(spinner, { f: 0.95 }),
    line(poly(ring(1.0, 0.3), true), 1, 1.8, TINT),
  ].join('\n'));
}

/* ── Medical technology: imaging scanner ── */
function medtech() {
  const view = pose([0.24, -0.66, 0], 100, 352, 178);
  const sq = (c) => Math.sign(c) * Math.pow(Math.abs(c), 0.55);
  const gantry = (u, v) => {
    const a = u * TAU, R = 1.0 + 0.36 * sq(cos(a));
    return [R * cos(v * TAU) * 1.04, R * sin(v * TAU), 0.42 * sq(sin(a))];
  };
  const g = surface(gantry, view, { nu: 16, nv: 44, flip: 1 });
  const slab = (x, y0, y1, z0, z1) => {
    const c = [[-x, y0, z0], [x, y0, z0], [x, y0, z1], [-x, y0, z1], [-x, y1, z0], [x, y1, z0], [x, y1, z1], [-x, y1, z1]].map(view);
    const e = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
    return { pts: c, d: e.map(([i, j]) => poly([c[i], c[j]])).join('') };
  };
  const bed = slab(0.34, -0.34, -0.24, 0.0, 2.55);
  const ped = slab(0.22, -1.5, -0.34, 1.5, 2.2);
  const foot = slab(0.95, -1.5, -1.34, -0.4, 0.4);
  let rungs = '';
  for (let i = 1; i < 12; i++) { const z = 2.55 * i / 12; rungs += poly([view([-0.34, -0.24, z]), view([0.34, -0.24, z])]); }
  const bore = Array.from({ length: 97 }, (_, i) => view([0.64 * 1.04 * cos(i / 96 * TAU), 0.64 * sin(i / 96 * TAU), 0.2]));
  return svg('Wireframe drawing of a medical imaging scanner', [
    fill(poly(hull(foot.pts), true)), line(foot.d, 0.5, 1.1),
    draw(g, { f: 0.62, b: 0.1, w: 1.1 }),
    line(poly(bore, true), 1, 1.8, TINT),
    fill(poly(hull(ped.pts), true)), line(ped.d, 0.7, 1.2),
    fill(poly(hull(bed.pts), true)), line(bed.d, 0.95, 1.4), line(rungs, 0.4, 1),
  ].join('\n'));
}

/* ── Consumer goods: carton, pump dispenser, jar ── */
function cpg() {
  const tilt = 0.2;
  const V = (ry, cx, cy, s = 100) => pose([tilt, ry, 0], s, cx, cy);
  const carton = (() => {
    const v = V(-0.62, 178, 214), w = 0.62, h = 1.15, d = 0.42;
    const faces = [
      [[-w, -h, d], [w, -h, d], [w, h, d], [-w, h, d]],
      [[w, -h, d], [w, -h, -d], [w, h, -d], [w, h, d]],
      [[-w, h, d], [w, h, d], [w, h, -d], [-w, h, -d]],
    ];
    const mix = (a, b, t) => a.map((q, i) => q + (b[i] - q) * t);
    let grid = '', out = '', body = '';
    faces.forEach(([a, b, c, e], i) => {
      const [nu, nv] = [[6, 11], [4, 11], [6, 4]][i];
      for (let k = 1; k < nu; k++) grid += poly([v(mix(a, b, k / nu)), v(mix(e, c, k / nu))]);
      for (let k = 1; k < nv; k++) grid += poly([v(mix(a, e, k / nv)), v(mix(b, c, k / nv))]);
      out += poly([a, b, c, e].map(v), true); body += poly([a, b, c, e].map(v), true);
    });
    return fill(body) + line(grid, 0.32, 1) + line(out, 0.95, 1.5);
  })();
  const pump = (() => {
    const v = V(0.35, 330, 214);
    const body = surface(revolveY(profile([[-1.15, 0.001], [-1.15, 0.5], [0.22, 0.5], ...arc(0.22, 0.17, 0.33, PI / 2, 0, 8), [0.68, 0.17], [0.68, 0.22], [0.86, 0.22], [0.86, 0.06]])), v, { nu: 24, nv: 24, flip: 1 });
    const stem = surface(revolveY(profile([[0.86, 0.06], [1.16, 0.06]])), v, { nu: 2, nv: 6, flip: 1 });
    const head = [[-0.16, 1.16, 0.12], [0.5, 1.16, 0.09], [0.56, 1.06, 0.09], [0.62, 1.08, 0.09], [0.56, 1.28, 0.09], [-0.16, 1.32, 0.12]].map(v);
    const base = Array.from({ length: 49 }, (_, i) => v([0.5 * cos(i / 48 * TAU), -1.15, 0.5 * sin(i / 48 * TAU)]));
    return draw(body, { f: 0.72, solid: false }) + line(poly(simplify(base.filter((p) => p[2] >= v([0, -1.15, 0])[2]).sort((a, b) => a[0] - b[0]))), 0.72, 1.4) + draw(stem, { f: 0.7 }) + fill(poly(head, true)) + line(poly(head, true), 1, 1.7, TINT);
  })();
  const jar = (() => {
    const v = V(0, 478, 262);
    const body = surface(revolveY(profile([[-0.67, 0.001], [-0.67, 0.6], [-0.6, 0.66], [0.2, 0.66], [0.28, 0.58]])), v, { nu: 12, nv: 26, flip: 1 });
    const lid = surface(revolveY(profile([[0.28, 0.63], [0.58, 0.63], [0.62, 0.59], [0.62, 0.001]])), v, { nu: 9, nv: 40, flip: 1 });
    return draw(body, { f: 0.65, outline: true }) + draw(lid, { f: 0.9, outline: true });
  })();
  return svg('Wireframe drawing of packaged household goods: a carton, a pump dispenser and a jar', [carton, pump, jar].join('\n'));
}

/* ── Pharmaceuticals: capsule and tablets ── */
function pharma() {
  const r = 0.62, L = 0.95;
  const v = pose([0.5, 0, -0.92], 112, 292, 196);
  const lower = surface(revolveY(profile([...arc(0, 0, r, -PI / 2, 0, 12).map(([x, y]) => [-L + y, x]), [0.02, r]])), v, { nu: 13, nv: 28, flip: 1 });
  const R = r + 0.05;
  const upper = surface(revolveY(profile([[-0.12, R], [L, R], ...arc(0, 0, R, 0, PI / 2, 12).map(([x, y]) => [L + y, x])])), v, { nu: 13, nv: 28, flip: 1 });
  const rim = Array.from({ length: 97 }, (_, i) => v([R * cos(i / 96 * TAU), -0.12, R * sin(i / 96 * TAU)]));
  const tablet = (cx, cy, s, rx, rz) => {
    const tv = pose([rx, 0, rz], s, cx, cy);
    const t = surface(revolveY(profile([[-0.2, 0.001], [-0.16, 0.5], [-0.1, 0.6], [0.1, 0.6], [0.16, 0.5], [0.2, 0.001]])), tv, { nu: 10, nv: 24, flip: 1 });
    return draw(t, { f: 0.75, outline: true }) + line(poly([tv([-0.5, 0.165, 0]), tv([0.5, 0.165, 0])]), 1, 1.8, TINT);
  };
  return svg('Wireframe drawing of a capsule and two tablets', [
    draw(lower, { f: 0.6, outline: true }),
    fill(poly(hull(upper.all), true)), fill(poly(hull(upper.all), true), ACCENT, 0.14),
    line(upper.back, 0.14, 1), line(upper.front, 0.9, 1.2), line(poly(rim, true), 1, 1.8, TINT),
    tablet(486, 270, 92, 0.75, -0.2), tablet(150, 108, 70, 1.0, 0.35),
  ].join('\n'));
}

fs.mkdirSync(OUT, { recursive: true });
for (const [name, fn] of Object.entries({ aerospace, medtech, cpg, pharma })) {
  const s = fn();
  fs.writeFileSync(path.join(OUT, name + '.svg'), s);
  console.log('Wrote images/case-studies/' + name + '.svg — ' + Math.round(s.length / 1024) + ' KB');
}
