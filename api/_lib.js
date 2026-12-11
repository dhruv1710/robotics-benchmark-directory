// Shared server-side logic. The dataset is loaded here and never sent to the browser in bulk.
let raw;
try { raw = require('./_data.json'); } catch (e) { raw = require('./_data.sample.json'); }

const ROWS = raw.rows, ABS = raw.abs || {};
const CLS = r => {
  const t = (r.name + ' ' + r.note + ' ' + r.sub).toLowerCase();
  if (r.cat === 'Competitions & leaderboards' || /challenge|competition|leaderboard|arena|\bcup\b/.test(t)) return 'Competition / leaderboard';
  if (r.cat === 'Simulators & infra') return 'Simulator / infra';
  if (r.cat === 'Datasets as benchmarks' || /dataset|demos|trajector|hours of/.test(t)) return 'Dataset';
  if (/real[- ]robot|real[- ]world|real tasks|real machines|physical robot/.test(t)) return 'Real-world';
  if (/\bsim\b|simulat|isaac|mujoco|maniskill|habitat|suite|sim-to-real|benchmark/.test(t) || r.sub === 'Simulation suites') return 'Simulation';
  return 'Other';
};
ROWS.forEach((r, i) => { r.id = i; r.cls = CLS(r); r.topics = r.topics || []; });

const inScope = (r, scope) =>
  scope === 'curated' ? r.src === 'curated' :
  scope === 'reviewed' ? r.src === 'arxiv' && r.tier === 'A' :
  scope === 'mined' ? r.src !== 'curated' && !(r.src === 'arxiv' && r.tier === 'A') : true;

const letter = r => /^[A-Za-z]/.test(r.name) ? r.name[0].toUpperCase() : '#';

function matcher(S) {
  const words = S.q ? S.q.toLowerCase().split(/\s+/).filter(Boolean) : [];
  return (r, skip) =>
    (skip === 'cat' || !S.cat || r.cat === S.cat) &&
    (skip === 'sub' || !S.sub || r.sub === S.sub) &&
    (skip === 'year' || !S.year || String(r.year) === S.year) &&
    (skip === 'src' || !S.src || r.src === S.src) &&
    (skip === 'tier' || !S.tier || r.tier === S.tier) &&
    (skip === 'cls' || !S.cls || r.cls === S.cls) &&
    (skip === 'setting' || !S.setting || r.setting === S.setting) &&
    (skip === 'topic' || !S.topic || r.topics.includes(S.topic)) &&
    (skip === 'L' || !S.L || letter(r) === S.L) &&
    (!words.length || (t => words.every(w => t.includes(w)))((r.name + ' ' + r.note + ' ' + r.sub + ' ' + r.cat).toLowerCase()));
}

const PAGE = 40, MAX_DEPTH = 800; // rows reachable per query; refine filters to go further

function list(q) {
  const scope = ['curated', 'reviewed', 'mined', 'all'].includes(q.scope) ? q.scope : 'curated';
  const S = {};
  for (const k of ['q', 'cat', 'sub', 'year', 'src', 'tier', 'cls', 'setting', 'topic', 'L']) S[k] = String(q[k] || '').slice(0, 80);
  const base = ROWS.filter(r => inScope(r, scope)), m = matcher(S);
  let f = base.filter(r => m(r));
  const sortKey = String(q.sort || (scope === 'curated' ? 'name' : '-year')), sk = sortKey.replace('-', ''), dir = sortKey[0] === '-' ? -1 : 1;
  if (!['name', 'cat', 'year', 'src', 'tasks', 'setting'].includes(sk)) return { error: 'bad sort' };
  f = f.slice().sort((a, b) => {
    if (sk === 'name') return a.name.localeCompare(b.name) * dir;
    let x = a[sk] ?? '', y = b[sk] ?? '';
    if (sk === 'tasks') { x = parseInt(x, 10) || ''; y = parseInt(y, 10) || ''; }
    if (x === '' && y !== '') return 1; if (y === '' && x !== '') return -1;
    return (x > y ? 1 : x < y ? -1 : 0) * dir || a.name.localeCompare(b.name);
  });
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  if (page * PAGE > MAX_DEPTH + PAGE - 1 && f.length > MAX_DEPTH) return { error: 'Result list too long to page further. Narrow it with filters or search.', total: f.length };
  const count = (key, fn) => {
    const c = new Map();
    for (const r of base) if (m(r, key)) { const v = fn(r); if (v !== '' && v != null) c.set(String(v), (c.get(String(v)) || 0) + 1); }
    return [...c].sort((a, b) => key === 'year' ? b[0] - a[0] : b[1] - a[1]);
  };
  const letters = new Set(base.filter(r => m(r, 'L')).map(letter));
  const facets = {
    cat: count('cat', r => r.cat), src: count('src', r => r.src), tier: count('tier', r => r.tier),
    year: count('year', r => r.year), cls: count('cls', r => r.cls), setting: count('setting', r => r.setting),
    sub: S.cat && scope === 'curated' ? count('sub', r => r.sub) : [],
  };
  const rows = f.slice((page - 1) * PAGE, page * PAGE).map(r => ({
    id: r.id, name: r.name, cat: r.cat, src: r.src, tier: r.tier, year: r.year, note: (r.note || (r.src === 'curated' ? r.sub : '')).slice(0, 220), tasks: r.tasks || '', setting: r.setting || '',
  }));
  return { total: f.length, page, pages: Math.ceil(f.length / PAGE), pageSize: PAGE, rows, facets, letters: [...letters], meta: meta() };
}

let META;
function meta() {
  if (META) return META;
  const topics = new Map();
  ROWS.forEach(r => r.topics.forEach(t => topics.set(t, (topics.get(t) || 0) + 1)));
  return META = {
    counts: { curated: ROWS.filter(r => inScope(r, 'curated')).length, reviewed: ROWS.filter(r => inScope(r, 'reviewed')).length, mined: ROWS.filter(r => inScope(r, 'mined')).length, all: ROWS.length },
    topics: [...topics].sort((a, b) => b[1] - a[1]),
  };
}

// Aggregates for a filtered slice: what Claude uses to find patterns without pulling rows in bulk.
function stats(q) {
  const scope = ['curated', 'reviewed', 'mined', 'all'].includes(q.scope) ? q.scope : 'all';
  const S = {};
  for (const k of ['q', 'cat', 'sub', 'year', 'src', 'tier', 'cls', 'setting', 'topic', 'L']) S[k] = String(q[k] || '').slice(0, 80);
  const m = matcher(S), f = ROWS.filter(r => inScope(r, scope) && m(r));
  const by = fn => { const c = new Map(); for (const r of f) for (const v of [].concat(fn(r))) if (v !== '' && v != null) c.set(String(v), (c.get(String(v)) || 0) + 1); return [...c].sort((a, b) => b[1] - a[1]); };
  const n = t => parseInt(String(t || '').replace(/[^0-9].*$/, ''), 10) || 0;
  return {
    scope, filters: Object.fromEntries(Object.entries(S).filter(([, v]) => v)), total: f.length,
    byCategory: by(r => r.cat), byYear: by(r => r.year).sort((a, b) => b[0] - a[0]), bySource: by(r => r.src),
    bySetting: by(r => r.setting), byClass: by(r => r.cls), byTopic: by(r => r.topics),
    largestByTaskCount: f.filter(r => n(r.tasks)).sort((a, b) => n(b.tasks) - n(a.tasks)).slice(0, 10).map(r => ({ id: r.id, name: r.name, tasks: r.tasks })),
    note: 'Counts come from keyword-based tags and pattern-extracted fields; coverage is best-effort, not exhaustive.',
  };
}

function item(id) {
  const r = ROWS[id]; if (!r) return null;
  const aid = /arxiv\.org/.test(r.url) ? r.url.split('/').pop() : '';
  const key = r.name.split(/ \/ | \(|,/)[0].toLowerCase().trim();
  const related = key.length >= 4 ? ROWS.filter(x => x.id !== r.id && x.name.toLowerCase().includes(key)).slice(0, 10).map(x => ({ id: x.id, name: x.name.slice(0, 110), src: x.src })) : [];
  const same = r.src === 'curated' ? ROWS.filter(x => x.src === 'curated' && x.cat === r.cat && x.sub === r.sub && x.id !== r.id).slice(0, 12).map(x => ({ id: x.id, name: x.name })) : [];
  return { item: { id: r.id, name: r.name, cat: r.cat, sub: r.sub, year: r.year, src: r.src, tier: r.tier, note: r.note, url: r.url, tasks: r.tasks || '', setting: r.setting || '', topics: r.topics, verified: r.verified }, abstract: r.tier === 'A' ? ABS[aid] || '' : '', related, same };
}

// ---- rate limiting: shared (Upstash REST, if configured) else best-effort per instance ----
const mem = new Map();
async function limited(ip, cost = 1, limit = 45, windowSec = 60) {
  const url = process.env.UPSTASH_REDIS_REST_URL, tok = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && tok) {
    try {
      const key = `rl:${ip}:${Math.floor(Date.now() / 1000 / windowSec)}`;
      const res = await fetch(`${url}/pipeline`, { method: 'POST', headers: { Authorization: `Bearer ${tok}` }, body: JSON.stringify([['INCRBY', key, cost], ['EXPIRE', key, windowSec * 2]]) });
      const j = await res.json(); return Number(j[0].result) > limit;
    } catch (e) { /* fall through to memory */ }
  }
  const now = Date.now(), e = mem.get(ip) || { t: now, n: 0 };
  if (now - e.t > windowSec * 1000) { e.t = now; e.n = 0; }
  e.n += cost; mem.set(ip, e);
  if (mem.size > 5000) for (const [k, v] of mem) if (now - v.t > windowSec * 1000) mem.delete(k);
  return e.n > limit;
}

async function guard(req, res, cost) {
  const ip = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  if (await limited(ip, cost)) { res.statusCode = 429; res.setHeader('Retry-After', '60'); res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ error: 'Too many requests. Please slow down.' })); return false; }
  return true;
}
const send = (res, obj, code = 200) => { res.statusCode = obj && obj.error ? (obj.total ? 400 : code === 200 ? 400 : code) : code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); };

module.exports = { list, meta, stats, item, guard, send, ROWS };
