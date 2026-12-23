#!/usr/bin/env node
/*
 * Share images (1200x630) for the homepage, /about/, /partnerships/, /services/, /case-studies/ and each case
 * study, built from src/data/case-studies.json, the art in images/case-studies/ and the service objects.
 *
 *   node scripts/gen-case-study-og.js              all of them
 *   node scripts/gen-case-study-og.js services     one or more, by file name
 *
 * Renders with the locally installed Google Chrome (headless), so there is
 * nothing to install. Set CHROME=/path/to/chrome if it lives elsewhere.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const { studies } = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/case-studies.json'), 'utf8'));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const art = (n) => 'file://' + path.join(ROOT, n.includes('/') ? n : 'images/case-studies/' + n + '.svg');

const page = ({ lead, accent, sub, arts, objects }) => `<!DOCTYPE html><meta charset="utf-8"><style>
@font-face{font-family:J;font-weight:700 800;src:url('file://${ROOT}/fonts/plusjakarta.woff2')}
@font-face{font-family:I;font-weight:400 700;src:url('file://${ROOT}/fonts/inter.woff2')}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#0a0a0b;color:#fff;font-family:I;overflow:hidden;display:grid;grid-template-columns:1fr 500px}
.l{padding:64px 36px 60px 72px;display:flex;flex-direction:column}
.b{font:800 34px J;letter-spacing:-.02em;display:flex;align-items:center;gap:14px}
.b i{width:22px;height:22px;border-radius:50%;background:#007AFF}
h1{font:800 58px/1.08 J;letter-spacing:-.04em;margin:auto 0 22px;text-wrap:balance}
h1 span{display:block;color:#007AFF}
p{font-size:25px;line-height:1.45;color:#a4a4ac;margin-bottom:auto}
.u{font-size:24px;font-weight:500;color:#a4a4ac}
.r{display:grid;background:#0e0f13;border-left:1px solid rgba(255,255,255,.1);overflow:hidden}
.r.four{grid-template-columns:1fr 1fr}
.r img{width:100%;height:100%;object-fit:cover}
.r.one img{width:840px;margin-left:-170px;object-fit:contain}
${objects ? '.r{background:none;border:0;padding:30px 24px 30px 0}.r img,.r.one img{width:100%;margin:0;object-fit:contain}' : ''}
</style><div class="l"><div class="b"><i></i>Thinklens</div><h1>${esc(lead)} <span>${esc(accent)}</span></h1><p>${esc(sub)}</p><div class="u">thinklens.in</div></div>
<div class="r ${arts.length > 1 ? 'four' : 'one'}">${arts.map((a) => `<img src="${art(a)}">`).join('')}</div>`;

const jobs = [{
  out: 'og-image.png', file: 'home', lead: 'Enterprise data.', accent: 'Trusted delivery.',
  sub: 'Founder-led data, analytics and enterprise reporting consulting.',
  arts: studies.map((s) => s.art),
}, {
  file: 'about', lead: 'Led by the person', accent: 'who does the work.',
  sub: 'A founder-led enterprise data consulting firm in Hyderabad, India.', objects: true,
  arts: ['images/about/mark/66.webp'],
}, {
  file: 'partnerships', lead: 'Three ways to', accent: 'work together.',
  sub: 'Hire us directly, or bring us in for your client. Delivered from India.', objects: true,
  arts: ['images/partnerships/join/66.webp'],
}, {
  file: 'services', lead: 'Enterprise data services,', accent: 'from source to report.',
  sub: 'SAP and Workday data, ETL testing, data quality, governance and BI.', objects: true,
  arts: ['sap/66', 'quality/44', 'governance/44', 'bi/44'].map((f) => 'images/services/' + f + '.webp'),
}, {
  file: 'case-studies', lead: 'Enterprise data work,', accent: 'delivered hands-on.',
  sub: 'Case studies in aerospace, medical technology, consumer goods and pharmaceuticals.',
  arts: studies.map((s) => s.art),
}].concat(studies.map((s) => ({
  file: 'case-studies-' + s.slug, lead: s.titleLead, accent: s.titleAccent,
  sub: 'Case study: ' + s.industry, arts: [s.art],
})));

const only = process.argv.slice(2);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-og-'));
for (const j of jobs.filter((j) => !only.length || only.includes(j.file))) {
  const html = path.join(tmp, j.file + '.html');
  const rel = j.out || 'og/' + j.file + '.png';
  const out = path.join(ROOT, rel);
  fs.writeFileSync(html, page(j));
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
    '--user-data-dir=' + path.join(tmp, 'profile'), '--window-size=1200,630', '--virtual-time-budget=3000',
    '--screenshot=' + out, 'file://' + html], { stdio: 'ignore' });
  console.log('Wrote ' + rel + ' — ' + Math.round(fs.statSync(out).size / 1024) + ' KB');
}
fs.rmSync(tmp, { recursive: true, force: true });
