# Robotics Benchmark Directory

A browsable directory of physical-AI and robotics benchmarks: VLA and generalist-policy evaluation, manipulation, world models, embodied reasoning, navigation, humanoids, driving, datasets and competitions.

**Live site: https://robot-bench-directory.vercel.app**

If it helps you find a benchmark, a ⭐ on this repo helps others find the directory.

## What's in it

| Tab | What it holds | How reliable |
|---|---|---|
| **Curated** | Hand-organised benchmarks, grouped by category and section | Abstract or project page read, or listed from an aggregator |
| **Reviewed** | arXiv papers whose abstract says the authors introduce a benchmark, with summary, task count and sim/real setting extracted | Pattern-matched, not hand-checked |
| **Candidates** | Remaining arXiv matches and NeurIPS, ICRA and IROS 2026 titles | Leads only, expect false positives |
| **Everything** | All of the above, browsable by topic (world models, VLA, manipulation, …) | Mixed |

## Layout

```
public/          Front end: index.html, app.js, style.css, og.png
api/             Serverless functions (Vercel)
  _lib.js          data loading, filtering, facets, paging caps, rate limit
  list.js          GET  /api/list   one page of 40 rows + facet and tab counts
  item.js          GET  /api/item   one entry + abstract + related entries
  stars.js         GET  /api/stars  live GitHub star count for the header
  mcp.js           POST /api/mcp    MCP server so Claude can query the directory
  _data.sample.json  30-entry sample so the repo runs on its own
pipeline/build.py  Builds api/_data.json from the private crawl outputs
dev.js           Local server for public/ + api/
vercel.json
```

## Run locally

Node 18+, nothing to install.

```bash
node dev.js        # http://localhost:3000, serving the 30-entry sample
```

To use a full dataset, put `_data.json` next to `_data.sample.json` in `api/`, same shape:
`{ "rows": [ { "name", "cat", "sub", "year", "src", "tier", "note", "url", "topics", "tasks", "setting" } ], "abs": { "<arxiv id>": "<abstract>" } }`.

## Use it from Claude (MCP)

`/api/mcp` is a Model Context Protocol server with three tools:

| Tool | Use it to |
|---|---|
| `directory_stats` | Get an overview of a slice: counts by category, year, source, sim/real setting, class and topic, plus the largest benchmarks by task count |
| `search_benchmarks` | Find entries by words, category, topic, year, setting, class or source, 40 per page |
| `get_benchmark` | Read one entry in full, with its arXiv abstract and related entries |

**Claude Code:**

```bash
claude mcp add --transport http benchmarks https://robot-bench-directory.vercel.app/api/mcp \
  --header "Authorization: Bearer $MCP_TOKEN"
```

**Claude.ai** (Settings → Connectors → Add custom connector): use `https://robot-bench-directory.vercel.app/api/mcp?key=<token>` as the URL.

Then ask things like "what real-world manipulation benchmarks came out in 2026?", "which world-model benchmarks evaluate physics?" or "compare the largest humanoid benchmarks by task count".

When `MCP_TOKEN` is set on the deployment, the endpoint requires it. Leave it unset to make the MCP server open to anyone.

## Data policy

The dataset behind the live site is **not** in this repository and is not offered as a bulk download. The repo contains the code, the build script and a 30-entry sample.

The API makes bulk copying harder, not impossible:

- No endpoint returns the full dataset. Pages are capped at 40 rows, and any one query at 800 reachable rows.
- Requests are rate limited per IP (45 per minute). Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to share the counters across serverless instances; without them the limit is best-effort per instance.
- The data file is a server-only module, never served as a static asset.

Anything a person can read on the site can in principle be scraped slowly. These measures raise the cost; they don't remove it.

## Method and gaps

Sources: the arXiv API, the NeurIPS, CoRL, RSS, ICRA and IROS 2026 programmes, and benchmark aggregators. Curated entries were read by hand. Reviewed and candidate entries were classified by regex over titles and abstracts, so categories, task counts and settings can be wrong or blank. Coverage is best-effort and **not exhaustive**. Known gaps: ICLR 2027, WeChat-first Chinese outlets, and benchmarks that are not on arXiv or any page we mined.

## Deploy

```bash
python3 pipeline/build.py    # needs the private data/ and curated/ folders
vercel deploy --prod
```

Optional environment variables: `MCP_TOKEN`, `GITHUB_REPO` (default `dhruv1710/robotics-benchmark-directory`), `GITHUB_TOKEN`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`.

## Contributing

Missing a benchmark? [Open an issue](../../issues/new?template=suggest-benchmark.md) with its name, paper link and what it tests.

## License

Code is MIT, see [LICENSE](LICENSE). The license does not cover the dataset served by the live site.
