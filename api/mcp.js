// MCP server (Streamable HTTP, stateless) so Claude can search and analyse the directory.
// Same limits as the site: 40 rows per call, 800 rows per query, per-IP rate limit.
// If MCP_TOKEN is set, requests must send it as "Authorization: Bearer <token>" or "?key=<token>".
const { list, stats, item, guard } = require('./_lib');

const SCOPE = { type: 'string', enum: ['curated', 'reviewed', 'mined', 'all'], description: 'curated = hand-read benchmarks; reviewed = arXiv papers that introduce a benchmark (summary, tasks, setting extracted); mined = unverified leads; all = everything' };
const FILTERS = {
  query: { type: 'string', description: 'Words that must all appear in name/description' },
  category: { type: 'string', description: 'e.g. "Manipulation", "World models", "VLA & generalist eval", "Nav / locomotion / humanoid / driving"' },
  topic: { type: 'string', description: 'e.g. "World models", "Manipulation", "VLA / policy", "Humanoid / locomotion", "Driving", "Tactile", "Safety"' },
  year: { type: 'integer' },
  setting: { type: 'string', enum: ['Simulation', 'Real-world', 'Sim + real'] },
  class: { type: 'string', enum: ['Simulation', 'Real-world', 'Dataset', 'Competition / leaderboard', 'Simulator / infra', 'Other'] },
  source: { type: 'string', enum: ['curated', 'arxiv', 'neurips', 'icra', 'iros'] },
};
const TOOLS = [
  { name: 'search_benchmarks', description: 'Search and filter the robotics / physical-AI benchmark directory. Returns up to 40 entries per page with id, name, category, year, tasks, setting and a short description, plus facet counts. Use get_benchmark for full detail.',
    inputSchema: { type: 'object', properties: { scope: SCOPE, ...FILTERS, sort: { type: 'string', enum: ['name', '-year', 'year', 'cat', 'tasks', '-tasks'], description: 'default: name for curated, -year otherwise' }, page: { type: 'integer', minimum: 1 } } } },
  { name: 'get_benchmark', description: 'Full detail for one entry by id: description, paper link, category, tasks, setting, topics, the arXiv abstract when available, and related entries.',
    inputSchema: { type: 'object', properties: { id: { type: 'integer' } }, required: ['id'] } },
  { name: 'directory_stats', description: 'Aggregate counts for a filtered slice (by category, year, source, setting, class, topic) and the largest benchmarks by task count. Use it for overviews and trends, e.g. "how many real-world manipulation benchmarks appeared in 2026".',
    inputSchema: { type: 'object', properties: { scope: { ...SCOPE, description: SCOPE.description + ' (default all)' }, ...FILTERS } } },
];
const toQuery = a => ({ scope: a.scope, q: a.query, cat: a.category, topic: a.topic, year: a.year != null ? String(a.year) : '', setting: a.setting, cls: a.class, src: a.source, sort: a.sort, page: a.page });

function call(name, a = {}) {
  if (name === 'search_benchmarks') return list(toQuery(a));
  if (name === 'get_benchmark') return item(Number(a.id)) || { error: 'No entry with that id.' };
  if (name === 'directory_stats') return stats(toQuery(a));
  return { error: 'Unknown tool: ' + name };
}

function handle(msg) {
  const { id, method, params = {} } = msg;
  const ok = result => ({ jsonrpc: '2.0', id, result });
  if (method === 'initialize') return ok({
    protocolVersion: ['2025-06-18', '2025-03-26', '2024-11-05'].includes(params.protocolVersion) ? params.protocolVersion : '2025-06-18',
    capabilities: { tools: {} }, serverInfo: { name: 'robotics-benchmark-directory', version: '1.0.0' },
    instructions: 'Directory of physical-AI and robotics benchmarks. Start with directory_stats for an overview, search_benchmarks to find entries, get_benchmark to read one. Curated entries are the most reliable; reviewed entries are pattern-extracted from arXiv abstracts; mined entries are unverified leads. Coverage is best-effort, not exhaustive.',
  });
  if (method === 'ping') return ok({});
  if (method === 'tools/list') return ok({ tools: TOOLS });
  if (method === 'tools/call') {
    const out = call(params.name, params.arguments || {});
    return ok({ content: [{ type: 'text', text: JSON.stringify(out) }], isError: !!out.error });
  }
  if (id === undefined) return null; // notification
  return { jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } };
}

module.exports = async (req, res) => {
  const tok = process.env.MCP_TOKEN, u = new URL(req.url, 'http://x');
  if (tok && (req.headers.authorization || '') !== 'Bearer ' + tok && u.searchParams.get('key') !== tok) { res.statusCode = 401; res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ error: 'unauthorized' })); }
  if (req.method !== 'POST') { res.statusCode = 405; res.setHeader('Allow', 'POST'); return res.end(); }
  if (!(await guard(req, res, 1))) return;
  let body = req.body;
  if (body === undefined) body = await new Promise(r => { let d = ''; req.on('data', c => d += c); req.on('end', () => r(d)); });
  try { if (typeof body === 'string') body = JSON.parse(body || 'null'); } catch (e) { res.statusCode = 400; return res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })); }
  const out = Array.isArray(body) ? body.map(handle).filter(Boolean) : handle(body || {});
  if (!out || (Array.isArray(out) && !out.length)) { res.statusCode = 202; return res.end(); }
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(out));
};
