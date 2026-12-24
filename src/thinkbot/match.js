/* thinkbot's brain: finds the closest FAQ to what somebody typed. No network, no AI, no made-up text.
   build.js puts this and the data into /thinkbot.js; scripts/test-thinkbot.js checks that file. */
function thinkbotMatch(data) {
  // Words that say nothing about the subject. "work", "help" and "need" are here on purpose: "do you work
  // with X?" must be judged on X, never answered "Yes" because "work" matched.
  const SKIP = new Set(('a an the and or of to in on at for from by with as is are was were be been am do does did done can could will would should shall may might must ' +
    'i me my we us our ours you your yours he she it its they them their this that these those there here what which who whom whose when where why how ' +
    'if then than so but not no yes any some all more most much many very just also too please tell know want need like get got have has had having give make let ' +
    'work works working help helps offer offers provide provides handle use uses using about into over under up out new thinklens company kind type sort really ok hi hello hey something anything thing things u ur pls doing done worked write build made look looking project projects engagement engagements next week').split(' '));
  const JOIN = [[/pow[er]{1,3}\s*bi\b/g, 'powerbi'], [/s\s*\/?\s*4\s*-?\s*hana/g, 's4hana'], [/time[\s-]*zones?/g, 'timezone'], [/sub[\s-]+contract/g, 'subcontract'],
    [/white[\s-]*label(l?ed|ing)?/g, 'whitelabel'], [/t\s*&\s*m\b|time (and|&) materials?/g, 'tandm price'], [/fixed[\s-]*(scope|price|cost)/g, 'fixedscope price'],
    [/business analy(sts|st|sis)/g, 'ba'], [/kick[\s-]*off/g, 'kickoff'], [/how much/g, 'price'], [/business ?objects/g, 'businessobjects'], [/lead time/g, 'lead-time'],
    [/clean[\s-]*up/g, 'cleanup'], [/24\s*[\/x]\s*7/g, '24/7'], [/\bu\.?s\.?a?\.? (hours|clients?|time|based|eastern|companies)/g, 'usa $1'], [/tibco /g, '']];

  const stem = (w) => w.length < 5 ? w : w.replace(/(ations?|ments?|ings?|ies|ers?|ed|es|s)$/, '').replace(/(.)\1$/, '$1');
  const near1 = (a, b) => {                       // same word with one typo: a letter wrong, missing, extra or swapped
    if (a === b) return true;
    const n = a.length, m = b.length;
    if (Math.abs(n - m) > 1 || Math.min(n, m) < 3 || a[0] !== b[0]) return false;
    let i = 0; while (i < n && i < m && a[i] === b[i]) i++;
    let j = 0; while (j < n - i && j < m - i && a[n - 1 - j] === b[m - 1 - j]) j++;
    const x = n - i - j, y = m - i - j;
    return (x <= 1 && y <= 1 && Math.min(n, m) > 3) || (x === 2 && y === 2 && a[i] === b[i + 1] && a[i + 1] === b[i]);
  };

  function build(data) {
    const canon = new Map(), hint = new Map();
    [stem, (w) => w].forEach((form) => Object.entries(data.same).forEach(([to, from]) => [to, ...from].forEach((w) => canon.set(form(w), to))));   // whole words win over stems
    Object.entries(data.near).forEach(([to, from]) => from.forEach((w) => { hint.set(w, to); hint.set(stem(w), to); }));
    const words = (text, all) => {
      let t = ' ' + text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’']s\b/g, '').replace(/[’']/g, '') + ' ';
      JOIN.forEach(([a, b]) => { t = t.replace(a, b); });
      return (t.match(/[a-z0-9][a-z0-9/-]*[a-z0-9]|[a-z0-9]/g) || [])
        .flatMap((w) => canon.has(w) ? [w] : w.split(/[-/]/)).filter((w) => w && (all || !SKIP.has(w)))
        .map((w) => canon.get(w) || canon.get(stem(w)) || stem(w));
    };
    const plain = (text) => text.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
    const items = [
      ...data.faq.map((f) => ({ ...f, asks: [f.q, ...(data.also[f.q] || [])], body: words(f.a) })),
      ...data.more.map((m) => ({ ...m, extra: true, asks: [m.q, ...m.say].filter(Boolean), body: [] })),
    ].map((it, id) => ({ ...it, id: it.id || 'faq' + id, sets: it.whole ? [] : it.asks.map((s) => new Set(words(s))).filter((s) => s.size), said: new Set(it.asks.map(plain)), body: new Set(it.body) }));
    // Rare words count for more.
    const seen = new Map();
    items.forEach((it) => new Set([...it.sets.flatMap((s) => [...s]), ...it.body]).forEach((w) => seen.set(w, (seen.get(w) || 0) + 1)));
    const weight = (w) => Math.log(1 + items.length / (seen.get(w) || .8));
    const vocab = [...seen.keys()].map((w) => [w, w]).concat([...canon].filter(([, to]) => seen.has(to)));
    return { items, words, plain, weight, seen, vocab, hint };
  }

  /* → { kind: 'answer' | 'maybe' | 'none', items: [best first] }
     On a service page, that page's own FAQ wins when it covers everything asked.
     'answer' only when most of what was asked is covered; otherwise the visitor picks from close ones. */
  function ask(ix, text, page) {
    const said = ix.plain(text);
    let hinted = false;
    const typo = (w) => { for (const k of SKIP) if (near1(w, k)) return ''; const v = ix.vocab.find(([from]) => near1(w, from)); return v ? v[1] : w; };
    const asked = [...new Set(ix.words(text))].map((w) => {
      if (ix.hint.has(w)) { hinted = true; return ix.hint.get(w); }
      if (ix.seen.has(w)) return w;
      return typo(w);
    }).filter(Boolean);
    const total = asked.reduce((n, w) => n + ix.weight(w), 0) || 1;
    const ranked = ix.items.map((it) => {
      let best = it.said.has(said) ? 1.1 : 0, full = false;
      it.sets.forEach((set) => {
        let hit = 0, size = 0;
        asked.forEach((w) => { hit += ix.weight(w) * (set.has(w) ? 1 : it.body.has(w) ? .45 : 0); });
        set.forEach((w) => { size += ix.weight(w); });
        full = full || (asked.length && hit / total > .99);
        const own = asked.reduce((n, w) => n + (set.has(w) ? ix.weight(w) : 0), 0);
        if (own) best = Math.max(best, hit / total * .8 + own / size * .2);   // how much of the question is covered, then how closely
        else best = Math.max(best, hit / total * .8);
      });
      return { it, score: best && best + (it.p === page ? (full && page !== '/' ? .25 : .06) : it.p === '/' ? .02 : 0) };
    }).filter((r) => r.score > .3).sort((a, b) => b.score - a.score);
    if (!ranked.length) return { kind: 'none', items: [] };
    const sure = ranked[0].score >= .57 && !hinted;
    return { kind: sure ? 'answer' : 'maybe', items: ranked.slice(0, sure ? 1 : 3).map((r) => r.it), score: ranked[0].score };
  }
  const ix = build(data);
  return { items: ix.items, ask: (text, page) => ask(ix, text, page) };
}
