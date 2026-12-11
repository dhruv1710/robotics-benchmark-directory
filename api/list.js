const { list, guard, send } = require('./_lib');
module.exports = async (req, res) => {
  if (!(await guard(req, res, 1))) return;
  const q = Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  send(res, list(q));
};
