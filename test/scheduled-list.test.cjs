const test = require('node:test');
const assert = require('node:assert/strict');

process.env.MANUAL_PUBLISH_SECRET = 'test-only';
const store = require('../netlify/lib/store');
let queue = [];
store.connect = () => {};
store.recentFailures = async () => 0;
store.recordFailure = async () => {};
store.clearFailures = async () => {};
store.loadScheduled = async () => queue;
store.saveScheduled = async (list) => { queue = list; };
const { handler } = require('../netlify/functions/manual-publish');

const call = async (body) => {
  const res = await handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ password: 'test-only', ...body }) });
  return { status: res.statusCode, ...JSON.parse(res.body) };
};
const item = (id, hours, extra = {}) => {
  const publishAt = new Date(Date.now() + hours * 3600000).toISOString();
  return { publishAt, row: [id, `Titulok ${id}`, 'Perex', 'Prvý ¶¶ Druhý', '— | ', publishAt, 'ai', '', '', ''], ...extra };
};

test('lists scheduled articles by time, only with the password', async () => {
  queue = [item('2', 5), item('1', 2)];
  assert.equal((await call({ action: 'scheduled', password: 'zle' })).status, 401);
  const res = await call({ action: 'scheduled' });
  assert.deepEqual(res.items.map((x) => x.id), ['1', '2']);
  assert.equal(res.items[0].text, 'Prvý\n\nDruhý');
  assert.equal(res.items[0].source, '');
});

test('cancels exactly one article and returns its content', async () => {
  queue = [item('1', 2), item('2', 5)];
  const res = await call({ action: 'cancel', id: '1' });
  assert.equal(res.item.headline, 'Titulok 1');
  assert.deepEqual(queue.map((x) => x.row[0]), ['2']);
  assert.equal((await call({ action: 'cancel', id: '1' })).status, 404);
});

test('does not cancel an article that is being published', async () => {
  queue = [item('1', 0)];
  assert.equal((await call({ action: 'cancel', id: '1' })).status, 409);
  assert.equal(queue.length, 1);
});
