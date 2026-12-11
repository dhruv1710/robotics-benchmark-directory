// Live GitHub star count for the header badge. Cached at the edge so GitHub's API is hit rarely.
const REPO = process.env.GITHUB_REPO || 'dhruv1710/robotics-benchmark-directory';
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=120, stale-while-revalidate=60');
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}`, { headers: { 'User-Agent': 'benchmark-directory', Accept: 'application/vnd.github+json', ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) } });
    const j = r.ok ? await r.json() : null;
    res.end(JSON.stringify({ repo: REPO, url: `https://github.com/${REPO}`, stars: j ? j.stargazers_count : null }));
  } catch (e) { res.end(JSON.stringify({ repo: REPO, url: `https://github.com/${REPO}`, stars: null })); }
};
