const test = require('node:test');
const assert = require('node:assert/strict');
const { createRateLimiter } = require('../../api/lib/rateLimit');

test('createRateLimiter allows requests up to limit and blocks excess with retryAfterSec', () => {
  const check = createRateLimiter({ limit: 3, windowMs: 10_000 });
  const t0 = 1_000_000;

  assert.equal(check('uid_1', t0).allowed, true);
  assert.equal(check('uid_1', t0 + 1000).remaining, 1);
  assert.equal(check('uid_1', t0 + 2000).allowed, true);

  const blocked = check('uid_1', t0 + 3000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.equal(blocked.retryAfterSec, 7);

  // Separate UID has its own bucket
  assert.equal(check('uid_2', t0 + 3000).allowed, true);

  // After window expires, requests are allowed again
  assert.equal(check('uid_1', t0 + 10_001).allowed, true);
});
