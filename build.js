#!/usr/bin/env node
/*
 * Thinklens site build — zero dependencies, multi-page capable.
 *
 * Reads:
 *   - src/head.html               homepage <head> (per-page; sub-pages will get their own)
 *   - src/styles.css              shared CSS (inlined into every page)
 *   - src/main.js                 shared JS  (inlined into every page)
 *   - src/partials/shared/*.html  used on every page (nav, footer, etc.)
 *   - src/partials/common/*.html  used on more than one page
 *   - src/partials/home/*.html    homepage-only sections
 *
 * Emits:
 *   - index.html        homepage
 *   - <route>/index.html  for each non-home entry in PAGES (when added)
 *   - 404.html          custom 404
 *
 * Template substitution applied to every partial:
 *   {{HOME}}       → ''  on homepage,   '/' on sub-pages  (so links like
 *                     href="{{HOME}}#why" resolve to "#why" / "/#why")
 *   {{HOME_ROOT}}  → '#' on homepage,   '/' on sub-pages  (used by the logo
 *                     so the homepage logo stays a no-op anchor and sub-page
 *                     logos jump back to /)
 *
 * Usage:  node build.js   (or: npm run build)
 *
 * Edit the source in src/, then re-run this to regenerate the output. GitHub
 * Pages serves the generated HTML directly — no CI required.
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8').replace(/\s+$/g, '');

// Runs before first paint so the page starts hidden only when JS is on
// (no-JS users never see a blank page). Drives the fade-in/out transitions.
const FADE_BOOT = "<script>document.documentElement.classList.add('js-fade')</script>";

// Apply the page-route template substitutions to one chunk of HTML.
// Replacements are passed as functions so a literal `$` in the injected content
// (e.g. a salary in a job description) is never read as a `$&` pattern token.
function applyTpl(content, route) {
  const isHome = route === '/';
  return content
    .replace(/\{\{HOME\}\}/g, () => (isHome ? '' : '/'))
    .replace(/\{\{HOME_ROOT\}\}/g, () => (isHome ? '#' : '/'))
    .replace(/\{\{JOB_LIST\}\}/g, () => renderJobList(JOBS))
    .replace(/\{\{JOB_OPTIONS\}\}/g, () => renderJobOptions(JOBS))
    .replace(/\{\{CASE_CARDS\}\}/g, () => renderCaseCards(CASE_STUDIES, 'h2', true))
    .replace(/\{\{INDUSTRY_CARDS\}\}/g, () => renderIndustryCards(CASE_STUDIES))
    .replace(/\{\{SERVICE_OBJECT\}\}/g, () => renderServiceObject(route))
    .replace(/\{\{SERVICE_CARDS\}\}/g, () => renderServiceCards(false))
    .replace(/\{\{SERVICE_OPTIONS\}\}/g, () => renderServiceCards(true))
    .replace(/\{\{PAGE_OBJECT\}\}/g, () => renderServiceFigure(PAGE_OBJECTS[route], 'svc-art r', false))
    .replace(/\{\{ABOUT_WORK\}\}/g, () => renderAboutWork(CASE_STUDIES))
    .replace(/\{\{CASE_STUDY\}\}/g, () => renderCaseStudy(CASE_STUDIES.find((c) => caseRoute(c) === route)));
}

// Read a partial by its path under src/partials/ (e.g. 'shared/nav').
const readPartial = (relPath, route) =>
  applyTpl(read('src', 'partials', relPath + '.html'), route);

/* ── Careers: job openings ──────────────────────────────────────────────────
   src/data/jobs.json is the single source of truth. Each job renders into the
   card list, the apply dropdown, and — only when status is 'open' — the
   JobPosting JSON-LD. A 'draft' job is visible on the page but deliberately
   kept out of the structured data so a placeholder can never be picked up by
   Google for Jobs as a real vacancy. 'closed' jobs are dropped entirely. */
const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const JOBS = JSON.parse(read('src', 'data', 'jobs.json')).jobs
  .filter((j) => j.status !== 'closed');

function renderJobList(jobs) {
  if (!jobs.length) {
    return [
      '<div class="job-empty r">',
      '  <h3 class="job-empty-h">No open roles right now.</h3>',
      '  <p class="job-empty-p">We hire in bursts as client work lands. Check back here for new openings.</p>',
      '</div>',
    ].join('\n');
  }
  return ['<div class="job-list">'].concat(jobs.map((j) => {
    const li = (items) => items.map((t) => '        <li>' + esc(t) + '</li>').join('\n');
    return [
      '  <details class="job r" id="job-' + esc(j.id) + '">',
      '    <summary class="job-sum">',
      '      <div class="job-sum-main">',
      '        <h3 class="job-t">' + esc(j.title) +
        (j.status === 'draft' ? ' <span class="job-draft">Draft</span>' : '') + '</h3>',
      '        <p class="job-meta">' +
        [j.department, j.workplace, j.type, j.experience].filter(Boolean).map(esc).join('<span class="job-dot">·</span>') +
        '</p>',
      '      </div>',
      '      <span class="job-chev" aria-hidden="true"></span>',
      '    </summary>',
      '    <div class="job-body">',
      '      <p class="job-summary">' + esc(j.summary) + '</p>',
      '      <div class="job-cols">',
      '        <div><h4 class="job-h4">What you\'ll do</h4><ul class="job-ul">',
      li(j.responsibilities || []),
      '        </ul></div>',
      '        <div><h4 class="job-h4">What we\'re looking for</h4><ul class="job-ul">',
      li(j.requirements || []),
      '        </ul></div>',
      '      </div>',
      '      <button type="button" class="job-apply" data-role="' + esc(j.title) + '">Apply for this role</button>',
      '    </div>',
      '  </details>',
    ].join('\n');
  })).concat(['</div>']).join('\n');
}

function renderJobOptions(jobs) {
  return ['<option value="" selected>Select a role…</option>']
    .concat(jobs.map((j) => '<option>' + esc(j.title) + '</option>'))
    .concat(['<option>General / future openings</option>'])
    .map((o) => '            ' + o)
    .join('\n');
}

// JobPosting JSON-LD — only for genuinely open roles (see note above).
function renderJobsJsonLd(jobs) {
  const open = jobs.filter((j) => j.status === 'open');
  const graph = open.map((j) => ({
    '@type': 'JobPosting',
    '@id': 'https://www.thinklens.in/careers/#' + j.id,
    title: j.title,
    description: j.summary,
    datePosted: j.datePosted,
    validThrough: j.validThrough,
    // schema.org only accepts a fixed vocabulary here (FULL_TIME, CONTRACTOR, …),
    // so it comes from an explicit field rather than being derived from `type`.
    employmentType: j.employmentType || 'CONTRACTOR',
    hiringOrganization: {
      '@type': 'Organization',
      name: 'Thinklens Consulting LLP',
      sameAs: 'https://www.thinklens.in/',
    },
    directApply: true,
  })).map((posting, i) => {
    // Location comes from the job itself. Fully-remote roles get TELECOMMUTE +
    // a country-level applicant requirement; on-site/hybrid roles get the real
    // city, because a wrong address is worse than none for Google for Jobs.
    const j = open[i];
    if (j.remote) {
      posting.jobLocationType = 'TELECOMMUTE';
      posting.applicantLocationRequirements = { '@type': 'Country', name: 'India' };
    }
    if (j.city) {
      posting.jobLocation = {
        '@type': 'Place',
        address: Object.assign(
          { '@type': 'PostalAddress', addressLocality: j.city, addressCountry: 'IN' },
          j.region ? { addressRegion: j.region } : {}
        ),
      };
    }
    return posting;
  });
  graph.push({
    '@type': 'BreadcrumbList',
    '@id': 'https://www.thinklens.in/careers/#breadcrumb',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.thinklens.in/' },
      { '@type': 'ListItem', position: 2, name: 'Careers', item: 'https://www.thinklens.in/careers/' },
    ],
  });
  return [
    '<!-- ── Structured data (JSON-LD) — generated from src/data/jobs.json ── -->',
    '<script type="application/ld+json">',
    JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2),
    '</script>',
  ].join('\n');
}

/* ── Case studies ───────────────────────────────────────────────────────────
   src/data/case-studies.json is the single source of truth: the cards, the
   detail pages, their head tags and JSON-LD all render from it. Clients stay
   anonymized — see the _README in that file before editing. */
const CASE_STUDIES = JSON.parse(read('src', 'data', 'case-studies.json')).studies;
const SITE = 'https://www.thinklens.in';
const caseRoute = (c) => '/case-studies/' + c.slug + '/';
const caseOg = (c) => SITE + '/og/case-studies-' + c.slug + '.png';

const renderCaseStatus = (c) => c.status === 'ongoing'
  ? '<span class="cs-status cs-status--ongoing">Ongoing</span>'
  : '<span class="cs-status">Completed</span>';

const renderTags = (tags) =>
  '<ul class="cs-tags">' + tags.map((t) => '<li>' + esc(t) + '</li>').join('') + '</ul>';

// A case study's wireframe, with a canvas over it for the solid 3D version: frames from
// scripts/gen-industry-3d.py, played by main.js when the visitor points at the card or picture.
// The engine's frames loop, the others open and close.
function renderArt(c, cls, lazy) {
  const dir = path.join(ROOT, 'images', 'industries', c.art);
  const frames = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.webp')).length : 0;
  const film = frames ? ' data-film="' + c.art + '" data-frames="' + frames + '"' + (c.art === 'aerospace' ? ' data-loop' : '') : '';
  return '<div class="cs-art' + cls + '"' + film + '>'
    + '<img src="/images/case-studies/' + c.art + '.svg" alt="' + esc(c.artAlt) + '" width="640" height="400"' + (lazy ? ' loading="lazy" decoding="async"' : '') + '>'
    + '<canvas width="960" height="600" aria-hidden="true"></canvas></div>';
}

/* ── Services ───────────────────────────────────────────────────────────────
   One entry per service page. It feeds the object at the top of that page and its card and
   JSON-LD on /services/, in this order: the way data travels, then the options that go around
   the work. `when` is a situation the visitor recognises, `text` is what we do about it; the
   service page must back up both. The object shows a before (`from`) and an after (`to`), acted
   out by main.js: frames come from scripts/gen-service-3d.py and the last one is the still.
   `flat` objects stay between 4% and 82% of the way down the frame while they move, so a
   card may crop the rest (.sh-card--flat). */
const SERVICES = {
  'sap-workday-data': {
    name: 'SAP & Workday Data', film: 'sap', from: 'Old system', to: 'New system', flat: true,
    alt: 'A stack of records moved, one at a time, from an old base to a new one.',
    when: "You're moving to a new system, or cleaning up before you do.",
    text: 'Material master cleanup, migration testing and stewardship across SAP ECC, S/4HANA and MM, plus Workday integrations and workforce dashboards.',
  },
  'etl-testing-report-qa': {
    name: 'ETL Testing & Report QA', film: 'etl', from: 'Unchecked', to: 'Signed off', flat: true,
    alt: 'Records passing through a checkpoint. Four come out uniform and one is set aside.',
    when: 'A pipeline or a report needs proof before sign-off.',
    text: 'Source-to-target reconciliation, transformation checks and regression suites, then the same scrutiny for the reports built on top.',
  },
  'data-quality-cleanup': {
    name: 'Data Quality & Cleanup', film: 'quality', from: 'Messy', to: 'Clean',
    alt: 'A heap of mixed blocks sorted into a neat cube, one kind to each layer.',
    when: "The numbers don't match, and nobody is sure which are right.",
    text: 'Profiling, deduplication, schema fixes and validation rules, with a record of every change.',
  },
  'data-governance-technical-ba': {
    name: 'Data Governance & Technical BA', film: 'governance', from: 'Scattered', to: 'Governed',
    alt: 'Separate data sources feeding one governed record, which holds up a report.',
    when: 'Teams disagree on what a field means, or who owns it.',
    text: 'Ownership, definitions, lineage and master data rules, plus technical business analysts who turn business questions into validated specifications.',
    link: ['technical business analysts', '#dg-technical-ba'],
  },
  'power-bi-tableau-spotfire': {
    name: 'Power BI, Tableau & Spotfire', film: 'bi', from: 'Raw data', to: 'Clear reports', flat: true,
    alt: 'Three kinds of chart, a bar chart, a ring chart and a line chart, rising from one shared base.',
    when: 'Reports are slow, dated or spread across different tools.',
    text: 'New dashboards, report modernization with parity testing, and performance tuning on all three platforms.',
  },
  'project-support': {
    name: 'Project Support & Overflow', film: 'project', from: 'Stretched', to: 'Supported', option: true,
    alt: 'A loaded platform on three columns, held level by a fourth, blue column.',
    when: 'A deadline is close and the team is a person short.',
    text: "Experienced help for a final stretch, a staffing gap or a skill you're missing, working inside your tools and process.",
  },
  'support-maintenance': {
    name: 'Support & Maintenance', film: 'support', from: 'Fault', to: 'Fixed', option: true,
    alt: 'A cabinet of five units with every status light on.',
    when: "It's live, and now someone has to look after it.",
    text: 'Refresh and pipeline monitoring, fixes and small changes, with agreed response times.',
  },
  training: {
    name: 'Training & Enablement', film: 'training', from: 'Starting out', to: 'Skilled', option: true,
    alt: 'Three balls on a staircase, one of them at the top step.',
    when: 'Your team has the tools, but not yet the confidence.',
    text: 'Hands-on remote sessions on BI tools, SQL, ETL testing and governance: a workshop, a bootcamp or ongoing help.',
  },
};
// Other pages with an object at the top that works the same way.
const PAGE_OBJECTS = {
  '/about/': {                                                     // the parts of the logo come together
    dir: 'about/mark', from: 'Three strengths', to: 'One practice',
    alt: 'The Thinklens mark as an object: a sliced glass sphere inside a dark ring that carries two blue dots.',
  },
  '/partnerships/': {                                              // two halves of a joint lock, and the ball crosses
    dir: 'partnerships/join', from: 'Two firms', to: 'One delivery',
    alt: 'Two blocks, one dark and one blue, locked together by interleaved fingers, with a silver ball that has rolled across the joint.',
  },
};
const serviceRoute = (slug) => '/services/' + slug + '/';

function renderServiceFigure(o, cls, lazy) {
  const src = '/images/' + (o.dir || 'services/' + o.film) + '/';
  const frames = fs.readdirSync(path.join(ROOT, src)).filter((f) => f.endsWith('.webp')).length;
  return '<figure class="' + cls + '" data-film="' + src + '" data-frames="' + frames + '">'
    + '<div class="svc-pic"><img src="' + src + String(frames - 1).padStart(2, '0') + '.webp" alt="' + esc(o.alt) + '" width="760" height="760"' + (lazy ? ' loading="lazy" decoding="async"' : '') + '>'
    + '<canvas width="760" height="760" aria-hidden="true"></canvas></div>'
    + '<figcaption aria-hidden="true"><span>' + esc(o.from) + '</span><i></i><span>' + esc(o.to) + '</span></figcaption></figure>';
}
const renderServiceObject = (route) => renderServiceFigure(SERVICES[route.split('/')[2]], 'svc-art r', false);

// The cards on /services/: the core services, or the options around them.
function renderServiceCards(options) {
  const h = options ? 'h3' : 'h2';
  const list = Object.entries(SERVICES).filter(([, o]) => !!o.option === options);
  return ['<div class="sh-grid">'].concat(list.map(([slug, o], i) => {
    const link = o.link ? '<a href="' + serviceRoute(slug) + o.link[1] + '">' + o.link[0] + '</a>' : '';
    return [
      '  <article class="sh-card' + (o.flat ? ' sh-card--flat' : '') + ' r">',
      '    ' + renderServiceFigure(o, 'sh-art', options || i > 1),
      '    <div class="sh-copy">',
      '      <' + h + ' class="sh-h"><a href="' + serviceRoute(slug) + '">' + esc(o.name) + '</a><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg></' + h + '>',
      '      <p class="sh-when">' + esc(o.when) + '</p>',
      '      <p class="sh-text">' + (link ? esc(o.text).replace(o.link[0], () => link) : esc(o.text)) + '</p>',
      '    </div>',
      '  </article>',
    ].join('\n');
  })).concat(['</div>']).join('\n');
}

function renderServicesJsonLd() {
  const url = SITE + '/services/', org = { '@id': SITE + '/#organization' };
  return [
    '<!-- ── Structured data (JSON-LD) — generated from SERVICES in build.js ── -->',
    '<script type="application/ld+json">',
    JSON.stringify({ '@context': 'https://schema.org', '@graph': [
      {
        '@type': 'CollectionPage', '@id': url + '#page',
        name: 'Thinklens Services', url,
        description: 'Enterprise data services: SAP and Workday data, ETL testing, data quality, data governance, technical business analysis and BI, with project support, maintenance and training around them.',
        isPartOf: { '@id': SITE + '/#website' }, about: org, inLanguage: 'en-US',
        mainEntity: {
          '@type': 'ItemList',
          itemListElement: Object.entries(SERVICES).map(([slug, o], i) => ({ '@type': 'ListItem', position: i + 1, name: o.name, url: SITE + serviceRoute(slug) })),
        },
      },
      { '@type': 'Organization', '@id': org['@id'], name: 'Thinklens Consulting LLP', url: SITE + '/' },
      { '@type': 'BreadcrumbList', '@id': url + '#breadcrumb',
        itemListElement: [['Home', SITE + '/'], ['Services', url]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) },
    ] }, null, 2),
    '</script>',
  ].join('\n');
}

// `full` cards carry the summary and tags (landing page); the short form is
// used for "related case studies". `h` keeps the heading level correct in both.
function renderCaseCards(studies, h, full) {
  return ['<div class="cs-grid' + (full ? '' : ' cs-grid--related') + '">'].concat(studies.map((c) => [
    '  <article class="cs-card r">',
    '    ' + renderArt(c, '', true),
    '    <div class="cs-card-body">',
    '      <p class="cs-card-industry">' + esc(c.industry) + '</p>',
    '      <' + h + ' class="cs-card-h"><a href="' + caseRoute(c) + '">' + esc(c.title) + '</a></' + h + '>',
    full ? '      <p class="cs-card-p">' + esc(c.summary) + '</p>' : '',
    full ? '      ' + renderTags(c.cardTags) : '',
    '      <p class="cs-card-meta"><span>' + esc(c.period) + '</span>' + renderCaseStatus(c) + '</p>',
    full ? '      <span class="cs-card-go" aria-hidden="true">Read case study</span>' : '',
    '    </div>',
    '  </article>',
  ].filter(Boolean).join('\n'))).concat(['</div>']).join('\n');
}

// Homepage: one card per industry, each linking to its case study.
function renderIndustryCards(studies) {
  return ['<div class="in-grid">'].concat(studies.map((c) => [
    '  <article class="cs-card in-card r">',
    '    ' + renderArt(c, '', true),
    '    <div class="cs-card-body">',
    '      <h3 class="cs-card-h"><a href="' + caseRoute(c) + '">' + esc(c.industry) + '</a></h3>',
    '      <p class="cs-card-p">' + esc(c.industryLine) + '</p>',
    '      <span class="cs-card-go" aria-hidden="true">Read case study</span>',
    '    </div>',
    '  </article>',
  ].join('\n'))).concat(['</div>']).join('\n');
}

// About page: the same engagements as a plain list, by industry and role.
function renderAboutWork(studies) {
  return ['<ul class="ab-work">'].concat(studies.map((c) => [
    '  <li class="r">',
    '    <h3><a href="' + caseRoute(c) + '">' + esc(c.industry) + '</a></h3>',
    '    <p>' + esc(c.title) + '</p>',
    '    <p class="ab-role">' + esc(c.role) + '<span>' + esc(c.period) + '</span></p>',
    '    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>',
    '  </li>',
  ].join('\n'))).concat(['</ul>']).join('\n');
}

function renderCaseStudy(c) {
  const ongoing = c.status === 'ongoing';
  const row = (title, inner) => [
    '    <div class="cs-row r">',
    '      <h2 class="cs-row-h">' + title + '</h2>',
    '      <div class="cs-row-body">', inner, '      </div>',
    '    </div>',
  ].join('\n');
  const fact = (k, v) => '      <div><dt>' + k + '</dt><dd>' + v + '</dd></div>';
  return [
    '<!-- ══════════ CASE STUDY — INTRO ══════════ -->',
    '<section class="page-top cs-top">',
    '  <div class="wrap">',
    '    <div class="cs-hero">',
    '      <div>',
    '        <nav class="cs-crumb r" aria-label="Breadcrumb"><a href="/case-studies/">Case studies</a><span aria-hidden="true">/</span><span>' + esc(c.industry) + '</span></nav>',
    '        <h1 class="page-h1 r">' + esc(c.titleLead) + ' <span class="a">' + esc(c.titleAccent) + '</span></h1>',
    '        <p class="page-deck r">' + esc(c.summary) + '</p>',
    '      </div>',
    '      ' + renderArt(c, ' cs-art--hero r', false),
    '    </div>',
    '    <dl class="cs-facts r">',
    fact('Client', esc(c.client)),
    fact('Role', esc(c.role)),
    fact('Period', esc(c.period)),
    fact('Status', renderCaseStatus(c)),
    '    </dl>',
    '  </div>',
    '</section>',
    '',
    '<!-- ══════════ CASE STUDY — DETAIL ══════════ -->',
    '<section class="page-section cs-detail">',
    '  <div class="wrap">',
    row('Business context', c.context.map((p) => '        <p>' + esc(p) + '</p>').join('\n')),
    row(ongoing ? 'Current responsibilities' : 'Scope and delivery', [
      '        <div class="cs-scope">',
      c.scope.map((g) => '          <div><h3>' + esc(g.heading) + '</h3><ul>' +
        g.items.map((i) => '<li>' + esc(i) + '</li>').join('') + '</ul></div>').join('\n'),
      '        </div>',
    ].join('\n')),
    c.technologies.length ? row('Technology landscape', '        ' + renderTags(c.technologies)) : '',
    row(ongoing ? 'Engagement objectives' : 'Business value', [
      '        <div class="cs-value">',
      c.value.map((v) => '          <div><h3>' + esc(v.heading) + '</h3><p>' + esc(v.text) + '</p></div>').join('\n'),
      '        </div>',
    ].join('\n')),
    row('Capability areas', '        <ul class="cs-caps">' + c.capabilities.map((k) =>
      '<li>' + (k.href ? '<a href="' + k.href + '">' + esc(k.label) + '</a>' : esc(k.label)) + '</li>').join('') + '</ul>'),
    '    <p class="cs-note r">' + (ongoing
      ? 'This engagement is being delivered personally by the founder of Thinklens, working through a consulting partner. The client\'s name is withheld.'
      : 'This engagement was delivered personally by the founder of Thinklens, working through a consulting partner. The client\'s name is withheld.') + '</p>',
    '  </div>',
    '</section>',
    '',
    '<!-- ══════════ CASE STUDY — RELATED ══════════ -->',
    '<section class="page-section alt">',
    '  <div class="wrap">',
    '    <h2 class="section-h2 r">Related case studies</h2>',
    renderCaseCards(CASE_STUDIES.filter((o) => o !== c), 'h3', false),
    '  </div>',
    '</section>',
  ].filter((l) => l !== null).join('\n');
}

function renderCaseMeta(c) {
  const url = SITE + caseRoute(c);
  const title = esc(c.seoTitle), desc = esc(c.seoDescription);
  return [
    '<title>' + title + ' | Thinklens</title>',
    '<meta name="description" content="' + desc + '">',
    '<meta name="author" content="Thinklens Consulting LLP">',
    '<meta name="robots" content="index, follow, max-image-preview:large">',
    '<link rel="canonical" href="' + url + '">',
    '',
    '<!-- ── Open Graph ── -->',
    '<meta property="og:type" content="article">',
    '<meta property="og:site_name" content="Thinklens">',
    '<meta property="og:title" content="' + title + '">',
    '<meta property="og:description" content="' + desc + '">',
    '<meta property="og:url" content="' + url + '">',
    '<meta property="og:image" content="' + caseOg(c) + '">',
    '<meta property="og:image:type" content="image/png">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="' + esc('Thinklens case study: ' + c.title + '.') + '">',
    '<meta property="og:locale" content="en_US">',
    '',
    '<!-- ── Twitter / X ── -->',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="' + title + '">',
    '<meta name="twitter:description" content="' + desc + '">',
    '<meta name="twitter:image" content="' + caseOg(c) + '">',
    '<meta name="twitter:image:alt" content="' + esc('Thinklens case study: ' + c.title + '.') + '">',
  ].join('\n');
}

// One study → its own page graph; no study → the /case-studies/ collection.
function renderCaseJsonLd(c) {
  const url = SITE + (c ? caseRoute(c) : '/case-studies/');
  const org = { '@id': SITE + '/#organization' };
  const crumbs = [['Home', SITE + '/'], ['Case Studies', SITE + '/case-studies/']]
    .concat(c ? [[c.title, url]] : []);
  const page = c ? {
    '@type': 'Article', '@id': url + '#article',
    headline: c.title, description: c.seoDescription, articleSection: c.industry,
    about: c.capabilities.map((k) => k.label),
    temporalCoverage: c.start === c.end ? c.start : c.start + '/' + (c.end || '..'),
    image: caseOg(c), author: org, publisher: org,
    mainEntityOfPage: url, isPartOf: { '@id': SITE + '/case-studies/#page' }, inLanguage: 'en-US',
  } : {
    '@type': 'CollectionPage', '@id': url + '#page',
    name: 'Thinklens Case Studies', url,
    description: 'Four anonymized enterprise data engagements in aerospace, medical technology, consumer goods and pharmaceuticals, delivered by the founder of Thinklens.',
    isPartOf: { '@id': SITE + '/#website' }, about: org, inLanguage: 'en-US',
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: CASE_STUDIES.map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: s.title, url: SITE + caseRoute(s) })),
    },
  };
  return [
    '<!-- ── Structured data (JSON-LD) — generated from src/data/case-studies.json ── -->',
    '<script type="application/ld+json">',
    JSON.stringify({ '@context': 'https://schema.org', '@graph': [
      page,
      { '@type': 'Organization', '@id': org['@id'], name: 'Thinklens Consulting LLP', url: SITE + '/' },
      { '@type': 'BreadcrumbList', '@id': url + '#breadcrumb',
        itemListElement: crumbs.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) },
    ] }, null, 2),
    '</script>',
  ].join('\n');
}

// Per-page configs. The order of `partials` is the rendered body order.
// `sitemap` controls what shows up in sitemap.xml — omit to exclude a page.
// Sub-pages will be added here in subsequent steps.
const PAGES = [
  {
    route: '/',
    metaFile: 'pages/home/meta.html',
    jsonldFile: 'pages/home/jsonld.html',
    partials: [
      'shared/body-open',
      'shared/nav',
      'shared/mobile-menu',
      'home/hero',
      'home/citable',
      'home/sectors',
      'home/services',
      'home/why',
      'common/trust',
      'home/faq',
      'common/cta',
      'common/contact',
      'shared/footer',
      'shared/thinkbot',
    ],
    sitemap: {
      priority: '1.0',
      changefreq: 'monthly',
      image: {
        loc: 'https://www.thinklens.in/og-image.png',
        title: 'Thinklens: Enterprise data. Trusted delivery.',
        caption: 'Founder-led data, analytics and enterprise reporting consulting.',
      },
    },
  },
  {
    route: '/about/',
    metaFile: 'pages/about/meta.html',
    jsonldFile: 'pages/about/jsonld.html',
    partials: [
      'shared/body-open',
      'shared/nav',
      'shared/mobile-menu',
      'about/intro',
      'about/strengths',
      'about/work',
      'about/setup',
      'common/trust',
      'common/cta',
      'common/contact',
      'shared/footer',
      'shared/thinkbot',
    ],
    sitemap: {
      priority: '0.8',
      changefreq: 'monthly',
    },
  },
  {
    route: '/services/',
    metaFile: 'pages/services/meta.html',
    jsonldFn: renderServicesJsonLd,
    partials: [
      'shared/body-open', 'shared/nav', 'shared/mobile-menu',
      'services/index',
      'common/trust', 'services/cta', 'common/contact', 'shared/footer', 'shared/thinkbot',
    ],
    sitemap: { priority: '0.9', changefreq: 'monthly' },
  },
  {
    route: '/services/etl-testing-report-qa/',
    metaFile: 'pages/services/etl-testing-report-qa/meta.html',
    jsonldFile: 'pages/services/etl-testing-report-qa/jsonld.html',
    partials: [
      'shared/body-open',
      'shared/nav',
      'shared/mobile-menu',
      'services/etl-testing-report-qa/body',
      'common/trust',
      'common/cta',
      'common/contact',
      'shared/footer',
      'shared/thinkbot',
    ],
    sitemap: {
      priority: '0.9',
      changefreq: 'monthly',
    },
  },
  {
    route: '/services/sap-workday-data/',
    metaFile: 'pages/services/sap-workday-data/meta.html',
    jsonldFile: 'pages/services/sap-workday-data/jsonld.html',
    partials: [
      'shared/body-open',
      'shared/nav',
      'shared/mobile-menu',
      'services/sap-workday-data/body',
      'common/trust',
      'common/cta',
      'common/contact',
      'shared/footer',
      'shared/thinkbot',
    ],
    sitemap: {
      priority: '0.9',
      changefreq: 'monthly',
    },
  },
  {
    route: '/services/power-bi-tableau-spotfire/',
    metaFile: 'pages/services/power-bi-tableau-spotfire/meta.html',
    jsonldFile: 'pages/services/power-bi-tableau-spotfire/jsonld.html',
    partials: [
      'shared/body-open',
      'shared/nav',
      'shared/mobile-menu',
      'services/power-bi-tableau-spotfire/body',
      'common/trust',
      'common/cta',
      'common/contact',
      'shared/footer',
      'shared/thinkbot',
    ],
    sitemap: {
      priority: '0.9',
      changefreq: 'monthly',
    },
  },
  {
    route: '/services/data-governance-technical-ba/',
    metaFile: 'pages/services/data-governance-technical-ba/meta.html',
    jsonldFile: 'pages/services/data-governance-technical-ba/jsonld.html',
    partials: [
      'shared/body-open',
      'shared/nav',
      'shared/mobile-menu',
      'services/data-governance-technical-ba/body',
      'common/trust',
      'common/cta',
      'common/contact',
      'shared/footer',
      'shared/thinkbot',
    ],
    sitemap: {
      priority: '0.9',
      changefreq: 'monthly',
    },
  },
  {
    route: '/services/data-quality-cleanup/',
    metaFile: 'pages/services/data-quality-cleanup/meta.html',
    jsonldFile: 'pages/services/data-quality-cleanup/jsonld.html',
    partials: [
      'shared/body-open',
      'shared/nav',
      'shared/mobile-menu',
      'services/data-quality-cleanup/body',
      'common/trust',
      'common/cta',
      'common/contact',
      'shared/footer',
      'shared/thinkbot',
    ],
    sitemap: {
      priority: '0.9',
      changefreq: 'monthly',
    },
  },
  {
    route: '/services/project-support/',
    metaFile: 'pages/services/project-support/meta.html',
    jsonldFile: 'pages/services/project-support/jsonld.html',
    partials: [
      'shared/body-open', 'shared/nav', 'shared/mobile-menu',
      'services/project-support/body',
      'common/trust', 'common/cta', 'common/contact', 'shared/footer', 'shared/thinkbot',
    ],
    sitemap: { priority: '0.9', changefreq: 'monthly' },
  },
  {
    route: '/services/support-maintenance/',
    metaFile: 'pages/services/support-maintenance/meta.html',
    jsonldFile: 'pages/services/support-maintenance/jsonld.html',
    partials: [
      'shared/body-open', 'shared/nav', 'shared/mobile-menu',
      'services/support-maintenance/body',
      'common/trust', 'common/cta', 'common/contact', 'shared/footer', 'shared/thinkbot',
    ],
    sitemap: { priority: '0.9', changefreq: 'monthly' },
  },
  {
    route: '/services/training/',
    metaFile: 'pages/services/training/meta.html',
    jsonldFile: 'pages/services/training/jsonld.html',
    partials: [
      'shared/body-open', 'shared/nav', 'shared/mobile-menu',
      'services/training/body',
      'common/trust', 'common/cta', 'common/contact', 'shared/footer', 'shared/thinkbot',
    ],
    sitemap: { priority: '0.9', changefreq: 'monthly' },
  },
  {
    route: '/case-studies/',
    metaFile: 'pages/case-studies/meta.html',
    jsonldFn: () => renderCaseJsonLd(null),
    partials: [
      'shared/body-open',
      'shared/nav',
      'shared/mobile-menu',
      'shared/page-top-vis',
      'case-studies/body',
      'common/trust',
      'case-studies/cta',
      'common/contact',
      'shared/footer',
      'shared/thinkbot',
    ],
    sitemap: {
      priority: '0.8',
      changefreq: 'monthly',
    },
  },
  // One page per entry in src/data/case-studies.json.
  ...CASE_STUDIES.map((c) => ({
    route: caseRoute(c),
    metaFn: () => renderCaseMeta(c),
    jsonldFn: () => renderCaseJsonLd(c),
    partials: [
      'shared/body-open',
      'shared/nav',
      'shared/mobile-menu',
      'case-studies/detail',
      'case-studies/cta',
      'common/contact',
      'shared/footer',
      'shared/thinkbot',
    ],
    sitemap: { priority: '0.7', changefreq: 'monthly' },
  })),
  {
    route: '/resources/',
    metaFile: 'pages/resources/meta.html',
    jsonldFile: 'pages/resources/jsonld.html',
    partials: [
      'shared/body-open', 'shared/nav', 'shared/mobile-menu', 'shared/page-top-vis',
      'resources/index',
      'common/cta', 'common/contact', 'shared/footer', 'shared/thinkbot',
    ],
    sitemap: { priority: '0.7', changefreq: 'monthly' },
  },
  {
    route: '/resources/power-bi-vs-tableau-vs-spotfire/',
    metaFile: 'pages/resources/power-bi-vs-tableau-vs-spotfire/meta.html',
    jsonldFile: 'pages/resources/power-bi-vs-tableau-vs-spotfire/jsonld.html',
    partials: [
      'shared/body-open', 'shared/nav', 'shared/mobile-menu', 'shared/page-top-vis',
      'resources/power-bi-vs-tableau-vs-spotfire/body',
      'common/cta', 'common/contact', 'shared/footer', 'shared/thinkbot',
    ],
    sitemap: { priority: '0.7', changefreq: 'monthly' },
  },
  {
    route: '/resources/what-is-etl-testing/',
    metaFile: 'pages/resources/what-is-etl-testing/meta.html',
    jsonldFile: 'pages/resources/what-is-etl-testing/jsonld.html',
    partials: [
      'shared/body-open', 'shared/nav', 'shared/mobile-menu', 'shared/page-top-vis',
      'resources/what-is-etl-testing/body',
      'common/cta', 'common/contact', 'shared/footer', 'shared/thinkbot',
    ],
    sitemap: { priority: '0.7', changefreq: 'monthly' },
  },
  {
    route: '/resources/etl-testing-tools-checklist/',
    metaFile: 'pages/resources/etl-testing-tools-checklist/meta.html',
    jsonldFile: 'pages/resources/etl-testing-tools-checklist/jsonld.html',
    partials: [
      'shared/body-open', 'shared/nav', 'shared/mobile-menu', 'shared/page-top-vis',
      'resources/etl-testing-tools-checklist/body',
      'common/cta', 'common/contact', 'shared/footer', 'shared/thinkbot',
    ],
    sitemap: { priority: '0.7', changefreq: 'monthly' },
  },
  {
    route: '/resources/technical-business-analyst-role/',
    metaFile: 'pages/resources/technical-business-analyst-role/meta.html',
    jsonldFile: 'pages/resources/technical-business-analyst-role/jsonld.html',
    partials: [
      'shared/body-open', 'shared/nav', 'shared/mobile-menu', 'shared/page-top-vis',
      'resources/technical-business-analyst-role/body',
      'common/cta', 'common/contact', 'shared/footer', 'shared/thinkbot',
    ],
    sitemap: { priority: '0.7', changefreq: 'monthly' },
  },
  {
    route: '/resources/why-data-governance-matters/',
    metaFile: 'pages/resources/why-data-governance-matters/meta.html',
    jsonldFile: 'pages/resources/why-data-governance-matters/jsonld.html',
    partials: [
      'shared/body-open', 'shared/nav', 'shared/mobile-menu', 'shared/page-top-vis',
      'resources/why-data-governance-matters/body',
      'common/cta', 'common/contact', 'shared/footer', 'shared/thinkbot',
    ],
    sitemap: { priority: '0.7', changefreq: 'monthly' },
  },
  {
    route: '/partnerships/',
    metaFile: 'pages/partnerships/meta.html',
    jsonldFile: 'pages/partnerships/jsonld.html',
    partials: [
      'shared/body-open',
      'shared/nav',
      'shared/mobile-menu',
      'partnerships/intro',
      'partnerships/models',
      'partnerships/terms',
      'common/trust',
      'partnerships/start',
      'common/contact',
      'shared/footer',
      'shared/thinkbot',
    ],
    sitemap: { priority: '0.9', changefreq: 'monthly' },
  },
  {
    route: '/engagement-models/',
    metaFile: 'pages/engagement-models/meta.html',
    jsonldFile: 'pages/engagement-models/jsonld.html',
    partials: [
      'shared/body-open',
      'shared/nav',
      'shared/mobile-menu',
      'shared/page-top-vis',
      'engagement-models/body',
      'common/trust',
      'common/cta',
      'common/contact',
      'shared/footer',
      'shared/thinkbot',
    ],
    sitemap: {
      priority: '0.8',
      changefreq: 'monthly',
    },
  },
  {
    route: '/careers/',
    metaFile: 'pages/careers/meta.html',
    jsonldFn: () => renderJobsJsonLd(JOBS),
    partials: [
      'shared/body-open',
      'shared/nav',
      'shared/mobile-menu',
      'shared/page-top-vis',
      'careers/body',
      // 'careers/apply' — the application form, currently DISABLED. Re-add it
      // right after 'careers/body' to switch it back on. Do that before adding
      // jobs again: every job card's "Apply for this role" button scrolls to it.
      'shared/footer',
      'shared/thinkbot',
    ],
    sitemap: { priority: '0.6', changefreq: 'weekly' },
  },
  {
    // Unlisted vendor candidate-intake form. Deliberately NOT in the main nav
    // and NO `sitemap` key → excluded from sitemap.xml; the page itself is
    // noindex,nofollow (see pages/candidate-tracker/meta.html). Share by direct link.
    route: '/candidate-tracker/',
    metaFile: 'pages/candidate-tracker/meta.html',
    partials: [
      'shared/body-open',
      'shared/nav',
      'shared/mobile-menu',
      'shared/page-top-vis',
      'candidate-tracker/body',
      'shared/footer',
    ],
  },
];

// Render head from head-base.html with {{PAGE_META}} / {{PAGE_JSONLD}} substitutions.
// Replacement values are passed as functions (not strings) so any literal `$` in
// the content (e.g. `"priceRange": "$$$"` in JSON-LD) isn't interpreted as a
// String.replace pattern token like $$ or $&.
function renderHead(page) {
  const base = read('src', 'head-base.html');
  const meta = page.metaFn ? page.metaFn()
    : page.metaFile ? read('src', page.metaFile) : '';
  // `metaFn` does the same for the meta tags (see the case study pages).
  // `jsonldFn` lets a page generate its structured data (see /careers/, which
  // builds JobPosting entries from src/data/jobs.json) instead of reading a file.
  const jsonld = page.jsonldFn ? page.jsonldFn()
    : page.jsonldFile ? read('src', page.jsonldFile) : '';
  return base
    .replace('{{PAGE_META}}', () => meta)
    .replace('{{PAGE_JSONLD}}', () => jsonld);
}

// The New Year greeting's few lines that decide whether to play it, on public pages only. The greeting itself
// is /newyear.js, which nobody downloads outside 31 Dec to 7 Jan.
const NEWYEAR = '<script>\n' + read('src', 'newyear', 'boot.js') + '\n</script>';

// What every page inlines: the site's own files, then thinkbot's.
const CSS = [read('src', 'styles.css'), read('src', 'thinkbot', 'bot.css')].join('\n');
const JS = [read('src', 'main.js'), read('src', 'thinkbot', 'bot.js')].join('\n');

// Render and write each page.
for (const page of PAGES) {
  const head = renderHead(page);
  const body = page.partials.map((p) => readPartial(p, page.route)).join('\n\n');

  // Assemble with array-join (never template literals) so backticks / ${...}
  // inside the CSS or JS can never interfere with the build.
  const out = [
    '<!DOCTYPE html>',
    '<!-- GENERATED FILE — do not edit directly. Edit the components in src/ and run: node build.js -->',
    '<html lang="en">',
    '<head>',
    FADE_BOOT,
    head,
    page.sitemap ? NEWYEAR : '',
    '<style>',
    CSS,
    '</style>',
    '</head>',
    '<body>',
    body,
    '<script>',
    JS,
    '</script>',
    '</body>',
    '</html>',
    '', // trailing newline
  ].join('\n');

  const isHome = page.route === '/';
  const outPath = isHome
    ? path.join(ROOT, 'index.html')
    : path.join(ROOT, page.route.replace(/^\//, '').replace(/\/$/, ''), 'index.html');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, out);
  const label = isHome ? 'index.html' : page.route.replace(/^\//, '') + 'index.html';
  console.log('Built ' + label + ' — ' + out.length + ' bytes from ' + page.partials.length + ' sections.');
}

// ── 404 page ── (reuses the shared styles.css + main.js so it matches the
// site exactly; GitHub Pages serves 404.html automatically for missing paths)
const out404 = [
  '<!DOCTYPE html>',
  '<!-- GENERATED FILE — do not edit directly. Edit src/404*.* and run: node build.js -->',
  '<html lang="en">',
  '<head>',
  FADE_BOOT,
  read('src', '404-head.html'),
  '<style>',
  CSS,
  read('src', '404.css'),
  '</style>',
  '</head>',
  '<body>',
  read('src', '404.html'),
  readPartial('shared/thinkbot', '/404'),
  '<script>',
  JS,
  '</script>',
  '</body>',
  '</html>',
  '',
].join('\n');

fs.writeFileSync(path.join(ROOT, '404.html'), out404);
console.log('Built 404.html   — ' + out404.length + ' bytes.');

// ── thinkbot.js ── what the helper in the corner knows, and how it searches it. The FAQs come from each
// page's own FAQPage JSON-LD, so there is one copy to edit; src/data/thinkbot.json adds other ways of
// asking them. Pages load this file only when a visitor reaches for the bot.
const THINKBOT = JSON.parse(read('src', 'data', 'thinkbot.json'));
const botFaqs = PAGES.filter((p) => p.sitemap && p.jsonldFile).flatMap((page) => {
  const blocks = [...read('src', page.jsonldFile).matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const faq = blocks.flatMap((b) => b['@graph'] || b).find((n) => n['@type'] === 'FAQPage');
  const about = SERVICES[page.route.split('/')[2]];
  const t = about ? 'the ' + about.name + ' FAQs' : 'our general FAQs';
  return faq ? faq.mainEntity.map((q) => ({ q: q.name, a: q.acceptedAnswer.text, p: page.route, t })) : [];
});
Object.keys(THINKBOT.also).forEach((q) => {
  if (!botFaqs.some((f) => f.q === q)) throw new Error('src/data/thinkbot.json: no FAQ is called "' + q + '". Update the key under "also".');
});
const { more, also, same, near } = THINKBOT;
fs.writeFileSync(path.join(ROOT, 'thinkbot.js'), [
  '/* GENERATED FILE — do not edit directly. Edit src/thinkbot/match.js and src/data/thinkbot.json, then run: node build.js */',
  'window.thinkbotBrain = (() => {',
  read('src', 'thinkbot', 'match.js'),
  'return thinkbotMatch(' + JSON.stringify({ faq: botFaqs, more, also, same, near }) + ');',
  '})();',
  '',
].join('\n'));
console.log('Built thinkbot.js — ' + botFaqs.length + ' FAQs.');

// ── newyear.js ── the greeting, with its styles.
fs.writeFileSync(path.join(ROOT, 'newyear.js'), [
  '/* GENERATED FILE — do not edit directly. Edit src/newyear/ and run: node build.js */',
  read('src', 'newyear', 'newyear.js').replace('NEWYEAR_CSS', () => JSON.stringify(read('src', 'newyear', 'newyear.css'))),
  '',
].join('\n'));
console.log('Built newyear.js.');

// ── sitemap.xml ── generated from PAGES so it never drifts from reality.
function todayISO() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
const SITEMAP_BASE = 'https://www.thinklens.in';
const sitemapEntries = PAGES.filter((p) => p.sitemap).map((p) => {
  const sm = p.sitemap;
  const lines = [
    '  <url>',
    '    <loc>' + SITEMAP_BASE + p.route + '</loc>',
    '    <lastmod>' + todayISO() + '</lastmod>',
    '    <changefreq>' + (sm.changefreq || 'monthly') + '</changefreq>',
    '    <priority>' + sm.priority + '</priority>',
  ];
  if (sm.image) {
    lines.push('    <image:image>');
    lines.push('      <image:loc>' + sm.image.loc + '</image:loc>');
    lines.push('      <image:title>' + sm.image.title + '</image:title>');
    lines.push('      <image:caption>' + sm.image.caption + '</image:caption>');
    lines.push('    </image:image>');
  }
  lines.push('  </url>');
  return lines.join('\n');
}).join('\n');

const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
  '        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
  sitemapEntries,
  '</urlset>',
  '',
].join('\n');
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sitemap);
console.log('Built sitemap.xml — ' + PAGES.filter((p) => p.sitemap).length + ' URL' + (PAGES.filter((p) => p.sitemap).length === 1 ? '' : 's') + '.');
