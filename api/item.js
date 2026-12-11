const { item, guard, send } = require('./_lib');
module.exports = async (req, res) => {
  if (!(await guard(req, res, 2))) return; // detail pages cost more: they carry the abstract
  const id = parseInt(new URL(req.url, 'http://x').searchParams.get('id'), 10);
  const out = Number.isInteger(id) ? item(id) : null;
  if (!out) return send(res, { error: 'not found' }, 404);
  send(res, out);
};
