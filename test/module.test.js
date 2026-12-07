const assert = require('node:assert/strict');
const test = require('node:test');

test('creates an unconnected client with the requested database', async () => {
  const redis = new (require('..'))({config: {get: () => ({})}, logger: {info() {}, error() {}}});
  const client = await redis.makeClient(3, false);
  assert.equal(client.options.database, 3);
  assert.equal(client.isOpen, false);
  await redis.stop();
});
