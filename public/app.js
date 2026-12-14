(() => {
const $ = id => document.getElementById(id), fmt = n => n.toLocaleString();
const SRC = { curated: 'Curated', arxiv: 'arXiv', neurips: 'NeurIPS 2026', icra: 'ICRA 2026', iros: 'IROS 2026' };
const app = $('app');
let STARS = undefined;

function h(t, a = {}, ...k) { const e = document.createElement(t); for (const [x, y] of Object.entries(a)) { if (x === 'class') e.className = y; else if (x.startsWith('on')) e[x] = y; else if (y !== false && y != null) e.setAttribute(x, y) } for (const c of k.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); return e }
const href = (p, q) => '#' + p + (() => { const s = new URLSearchParams(Object.entries(q || {}).filter(([, v]) => v)); return s.toString() ? '?' + s : '' })();
function route() { const raw = location.hash.slice(1) || '/', [p, qs] = raw.split('?'); return { p, q: Object.fromEntries(new URLSearchParams(qs || '')) } }
async function api(path) {
  const r = await fetch(path); let j = {}; try { j = await r.json() } catch (e) {}
  if (r.status === 429) throw new Error('You are making requests too quickly. Please wait a minute and try again.');
  if (!r.ok && !j.error) throw new Error('Request failed (' + r.status + ').');
  return j;
}

// ---- header: title + stars + theme, on one line ----
function themeBtn() { return h('button', { class: 'tg', title: 'Toggle theme', onclick: e => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; e.target.textContent = t === 'dark' ? 'Light' : 'Dark'; try { localStorage.t = t } catch (x) {} } }, document.documentElement.dataset.theme === 'dark' ? 'Light' : 'Dark') }
function starsLink() {
  const a = h('a', { class: 'tg stars', id: 'stars', href: STARS ? STARS.url : 'https://github.com/dhruv1710/robotics-benchmark-directory', target: '_blank', rel: 'noopener', title: 'Star this project on GitHub' }, '★ Star', STARS && STARS.stars != null ? h('b', {}, fmt(STARS.stars)) : null);
  return a;
}
function heading() { return h('div', { class: 'title' }, h('h1', {}, h('a', { href: '#/', style: 'color:inherit' }, 'Robotics Benchmark Directory')), h('div', { class: 'tools' }, starsLink(), themeBtn())) }
async function loadStars() { try { STARS = await api('/api/stars'); const old = $('stars'); if (old) old.replaceWith(starsLink()) } catch (e) { STARS = null } }

const loading = () => h('div', { class: 'empty' }, 'Loading…');
const errBox = m => h('div', { class: 'empty' }, m);
function foot() { return h('div', { class: 'foot' }, h('a', { href: '#/about' }, 'About'), ' · ', h('a', { href: 'https://github.com/dhruv1710/robotics-benchmark-directory', target: '_blank', rel: 'noopener' }, 'GitHub'), ' · Coverage is best-effort and not exhaustive. Candidates were sorted by regex: tier A = abstract says the authors introduce a benchmark; B = weaker signal; C = title only.') }

// ---- list ----
async function list(q) {
  const scope = ['mined', 'all', 'reviewed'].includes(q.scope) ? q.scope : 'curated';
  app.replaceChildren(heading(), loading());
  let d, meta;
  try { d = await api('/api/list?' + new URLSearchParams({ ...q, scope, page: q.page || 1 })); meta = d.meta } catch (e) { app.replaceChildren(heading(), errBox(e.message)); return }
  if (d.error) { app.replaceChildren(heading(), errBox(d.error), h('p', { style: 'text-align:center' }, h('a', { href: href('/', { scope: q.scope }) }, 'Clear filters'))); return }
  const S = { q: q.q || '', cat: q.cat || '', sub: q.sub || '', year: q.year || '', src: q.src || '', tier: q.tier || '', cls: q.cls || '', setting: q.setting || '', topic: q.topic || '', L: q.l || '' };
  const L = over => href('/', { ...q, ...over, page: '' });
  const sum = a => a.reduce((s, x) => s + x[1], 0);
  const facet = (title, key, items, label, qk) => items.length ? [h('h3', {}, title), ...items.map(([v, n]) => h('a', { class: S[key] === v ? 'on' : '', href: L({ [qk || key]: S[key] === v ? '' : v }) }, label ? label(v) : v, h('b', {}, n)))] : [];
  const side = h('aside', { class: 'side', id: 'side' });
  const F = d.facets;
  if (scope === 'curated' || scope === 'reviewed') {
    side.append(h('h3', {}, 'Categories'), h('a', { class: !S.cat ? 'on' : '', href: L({ cat: '', sub: '' }) }, 'All', h('b', {}, sum(F.cat))));
    F.cat.forEach(([c, n]) => { side.append(h('a', { class: S.cat === c && !S.sub ? 'on' : '', href: L({ cat: c, sub: '' }) }, c, h('b', {}, n))); if (S.cat === c && F.sub.length) F.sub.forEach(([s, k]) => side.append(h('a', { class: 'sb' + (S.sub === s ? ' on' : ''), href: L({ sub: S.sub === s ? '' : s }) }, s, h('b', {}, k)))) });
  } else {
    side.append(h('h3', {}, 'Source'), h('a', { class: !S.src ? 'on' : '', href: L({ src: '', tier: '' }) }, 'All', h('b', {}, sum(F.src))));
    F.src.forEach(([s, n]) => side.append(h('a', { class: S.src === s ? 'on' : '', href: L({ src: s, tier: '' }) }, SRC[s] || s, h('b', {}, n))));
    if (F.tier.length) { side.append(h('h3', {}, 'arXiv tier')); F.tier.sort().forEach(([t, n]) => side.append(h('a', { class: S.tier === t ? 'on' : '', href: L({ tier: S.tier === t ? '' : t, src: 'arxiv' }) }, 'Tier ' + t, h('b', {}, n)))) }
  }
  side.append(...facet('Year', 'year', F.year));
  if (scope === 'reviewed') side.append(...facet('Setting', 'setting', F.setting));
  side.append(...facet('Class', 'cls', F.cls));

  const topics = h('div', { class: 'az tp' }, h('span', { class: 'tl' }, 'Topics (all sources):'), ...meta.topics.map(([t, n]) => h('a', { class: S.topic === t ? 'on' : '', href: S.topic === t ? href('/', { scope: q.scope }) : href('/', { scope: 'all', topic: t }) }, t + ' ' + fmt(n))));
  const have = new Set(d.letters);
  const az = h('div', { class: 'az' }, h('a', { class: !S.L ? 'on' : '', href: L({ l: '' }) }, 'All'), ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ#'.split('').map(c => have.has(c) ? h('a', { class: S.L === c ? 'on' : '', href: L({ l: S.L === c ? '' : c }) }, c) : h('a', { class: 'z' }, c)));
  const chosen = [['q', S.q && '“' + S.q + '”'], ['cat', S.cat], ['sub', S.sub], ['year', S.year], ['src', SRC[S.src]], ['tier', S.tier && 'Tier ' + S.tier], ['cls', S.cls], ['setting', S.setting], ['topic', S.topic], ['l', S.L && 'Starts with ' + S.L]].filter(([, v]) => v);
  const inp = h('input', { class: 't', style: 'width:260px', type: 'search', placeholder: 'Filter this list…', value: S.q, 'aria-label': 'Filter' });
  inp.onkeydown = e => { if (e.key === 'Enter') location.hash = L({ q: inp.value.trim() }) };
  const sortKey = q.sort || (scope === 'curated' ? 'name' : '-year'), sk = sortKey.replace('-', ''), dir = sortKey[0] === '-' ? -1 : 1;
  const th = (label, key, cls) => h('th', { class: cls || '' }, h('a', { href: L({ sort: sortKey === key ? '-' + key : key }), class: sk === key ? 'on' : '', 'data-d': dir > 0 ? ' ▲' : ' ▼' }, label));
  const rev = scope === 'reviewed';
  const rows = d.rows.map(r => h('tr', {}, h('td', { class: 'nm' }, h('a', { href: href('/b/' + r.id) }, r.name)),
    h('td', { class: 'nw hide-m' }, scope === 'curated' || rev || r.src === 'curated' ? r.cat : SRC[r.src]), h('td', { class: 'nw' }, r.year || ''),
    rev ? [h('td', { class: 'nw hide-m' }, r.tasks), h('td', { class: 'nw hide-m' }, r.setting)] : null, h('td', { class: 'ds hide-m' }, r.note)));
  const pg = d.pages > 1 ? h('div', { class: 'pg' }, d.page > 1 ? h('a', { href: href('/', { ...q, page: d.page - 1 }) }, '← Prev') : null, h('span', { class: 'cur' }, d.page), 'of ' + d.pages, d.page < d.pages ? h('a', { href: href('/', { ...q, page: d.page + 1 }) }, 'Next →') : null) : null;
  const c = meta.counts;
  app.replaceChildren(heading(),
    h('div', { class: 'tabs' }, h('a', { class: scope === 'curated' ? 'on' : '', href: '#/' }, 'Curated (' + c.curated + ')'), h('a', { class: scope === 'reviewed' ? 'on' : '', href: '#/?scope=reviewed' }, 'Reviewed (' + c.reviewed + ')'), h('a', { class: scope === 'mined' ? 'on' : '', href: '#/?scope=mined' }, 'Candidates (' + fmt(c.mined) + ')'), h('a', { class: scope === 'all' ? 'on' : '', href: '#/?scope=all' }, 'Everything (' + fmt(c.all) + ')')),
    topics, az,
    S.topic ? h('p', { class: 'cnt' }, 'Topic tags are keyword-based, and the crawl behind this directory was built to find benchmarks, so this is not every paper on the topic.') : null,
    h('div', { class: 'cols' }, side, h('div', {},
      h('div', { class: 'bar' }, h('button', { class: 'tg fb', onclick: () => side.classList.toggle('open') }, 'Filters'), inp, h('span', { class: 'n' }, fmt(d.total) + ' result' + (d.total === 1 ? '' : 's')), h('span', { class: 'sp' }), chosen.length ? h('a', { href: href('/', { scope: q.scope }) }, 'Clear all') : null),
      chosen.length ? h('div', { class: 'chosen' }, chosen.map(([k, v]) => h('a', { href: L({ [k]: '' }), title: 'Remove' }, v + ' ✕'))) : null,
      d.total ? h('div', { class: 'tw' }, h('table', {}, h('thead', {}, h('tr', {}, th('Name', 'name'), th(scope === 'curated' || rev ? 'Category' : 'Source', scope === 'curated' || rev ? 'cat' : 'src', 'hide-m'), th('Year', 'year'), rev ? [th('Tasks', 'tasks', 'hide-m'), th('Setting', 'setting', 'hide-m')] : null, h('th', { class: 'hide-m' }, 'Description'))), h('tbody', {}, rows))) : h('div', { class: 'empty' }, 'No entries match.'), pg)),
    foot());
  document.title = 'Robotics Benchmark Directory';
}

// ---- detail ----
async function detail(id) {
  app.replaceChildren(heading(), loading());
  let d; try { d = await api('/api/item?id=' + encodeURIComponent(id)) } catch (e) { app.replaceChildren(heading(), errBox(e.message)); return }
  if (d.error) { app.replaceChildren(heading(), errBox('Not found.')); return }
  const r = d.item, kv = (a, b) => b ? [h('div', {}, a), h('div', {}, b)] : [];
  const ev = r.src === 'curated' ? (r.verified ? 'read' : 'listed') : r.src === 'arxiv' ? 'tier ' + r.tier : 'title only';
  app.replaceChildren(heading(), h('div', { class: 'crumb' }, h('a', { href: '#/' }, 'Directory'), r.src === 'curated' ? [' › ', h('a', { href: href('/', { cat: r.cat }) }, r.cat), r.sub ? [' › ', h('a', { href: href('/', { cat: r.cat, sub: r.sub }) }, r.sub)] : null] : [' › ', h('a', { href: '#/?scope=mined' }, 'Candidates')]),
    h('div', { class: 'det' }, h('h1', {}, r.name),
      d.abstract ? [h('p', {}, r.note), h('h3', {}, 'Abstract'), h('p', {}, d.abstract), h('p', { style: 'color:var(--mut)' }, 'Abstract from arXiv; the summary in the list is auto-extracted.')] : r.note ? h('p', {}, r.note) : h('p', { style: 'color:var(--mut)' }, 'No description captured. ' + (r.src === 'arxiv' ? 'Open the paper for the abstract.' : 'Title-only entry.')),
      /^https?:/.test(r.url) ? h('p', {}, h('a', { href: r.url, target: '_blank', rel: 'noopener' }, r.url + ' ↗')) : null,
      h('div', { class: 'dl' }, ...kv('Source', SRC[r.src]), ...kv('Category', r.src === 'curated' ? r.cat : r.cat), ...kv('Section', r.src === 'curated' ? r.sub : ''), ...kv('Year', r.year), ...kv('Tasks', r.tasks), ...kv('Setting', r.setting), ...kv('Evidence', ev), ...kv('Topics', (r.topics || []).join(', '))),
      d.same.length ? [h('h3', {}, 'Same section'), h('ul', { class: 'lst' }, d.same.map(x => h('li', {}, h('a', { href: href('/b/' + x.id) }, x.name))))] : null,
      d.related.length ? [h('h3', {}, 'Also mentioned in'), h('ul', { class: 'lst' }, d.related.map(x => h('li', {}, h('a', { href: href('/b/' + x.id) }, x.name), ' ', h('span', { style: 'color:var(--mut)' }, '(' + (SRC[x.src] || x.src) + ')'))))] : null), foot());
  document.title = r.name + ' · Robotics Benchmark Directory';
}

function about() {
  app.replaceChildren(heading(), h('div', { class: 'det' }, h('h1', {}, 'About'),
    h('p', {}, 'A directory of physical-AI and robotics benchmarks, built by crawling the arXiv API, the NeurIPS, CoRL, RSS, ICRA and IROS 2026 programmes and benchmark aggregators, then curating what could be read.'),
    h('p', {}, h('b', {}, 'Curated'), ' entries are organised by category and section. “read” means the abstract or project page was read; “listed” means taken from an aggregator.'),
    h('p', {}, h('b', {}, 'Reviewed'), ' entries are arXiv papers whose abstract says the authors introduce a benchmark, testbed or evaluation suite and whose title looks like one. Summary, Tasks and Setting are extracted from the abstract by pattern, so they can be wrong or blank; categories are keyword-based. Entries already curated are not repeated.'),
    h('p', {}, h('b', {}, 'Candidates'), ' were mined by regex over abstracts and titles and are unverified. B: weaker signal. C: title only. Expect false positives.'),
    h('p', {}, 'Known gaps: ICLR 2027, WeChat-first Chinese outlets, and benchmarks not on arXiv or any mined page.'),
    h('p', {}, 'The code is open source on ', h('a', { href: 'https://github.com/dhruv1710/robotics-benchmark-directory', target: '_blank', rel: 'noopener' }, 'GitHub'), '. The dataset is served through an API and is not offered as a download.')), foot());
}

function render() { const { p, q } = route(); window.scrollTo(0, 0); if (p.startsWith('/b/')) detail(p.slice(3)); else if (p === '/about') about(); else list(q) }
try { if (localStorage.t) document.documentElement.dataset.theme = localStorage.t } catch (e) {}
addEventListener('hashchange', render); render(); loadStars();
})();
