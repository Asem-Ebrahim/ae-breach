const test = require('node:test');
const assert = require('node:assert');
const app = require('./app');

test('strangers see nothing', async () => {
  const s = app.listen(0);
  await new Promise((r) => s.once('listening', r));
  const res = await fetch(`http://localhost:${s.address().port}/api/notes`);
  s.close();
  assert.equal(res.status, 401);
});
