const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Extract pure helper patterns to verify regression protections stay intact
const root = path.resolve(__dirname, '../..');
const appJs = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');

function extractFn(src, name) {
  const start = src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `Expected function ${name} to exist in app.js`);
  const end = src.indexOf('\n}', start);
  assert.ok(end > start, `Expected closing brace for function ${name}`);
  // eslint-disable-next-line no-new-func
  return new Function(`return (${src.slice(start, end + 2)})`)();
}

test('safeImageSrc blocks SVG, HTML, javascript:, and attribute breakout payloads', () => {
  const safeImageSrc = extractFn(appJs, 'safeImageSrc');

  // Allowed formats
  assert.equal(safeImageSrc('data:image/jpeg;base64,/9j/4AAQ'), 'data:image/jpeg;base64,/9j/4AAQ');
  assert.equal(safeImageSrc('data:image/png;base64,iVBORw0KGgo='), 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(safeImageSrc('data:image/webp;base64,UklGRh4='), 'data:image/webp;base64,UklGRh4=');
  assert.equal(safeImageSrc('https://cdn.example.com/photo.jpg'), 'https://cdn.example.com/photo.jpg');

  // Blocked XSS payloads
  assert.equal(safeImageSrc('" onerror="alert(1)'), '');
  assert.equal(safeImageSrc('javascript:alert(1)'), '');
  assert.equal(safeImageSrc('data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+'), '');
  assert.equal(safeImageSrc('data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='), '');
  assert.equal(safeImageSrc('http://insecure.example.com/a.png'), '');
});

test('esc escapes HTML and attribute quotes for task/subtask IDs', () => {
  const esc = extractFn(appJs, 'esc');
  const payload = `t1" onclick="alert('x')`;
  const escaped = esc(payload);
  assert.equal(escaped.includes('"'), false);
  assert.equal(escaped.includes("'"), false);
  assert.equal(escaped.includes('&quot;'), true);
  assert.equal(escaped.includes('&#39;'), true);
});

test('localDateIso uses local calendar date instead of shifting via UTC', () => {
  const localDateIso = extractFn(appJs, 'localDateIso');
  const localMidnight = new Date(2027, 0, 2, 0, 30, 0); // Jan 2 00:30 local
  assert.equal(localDateIso(localMidnight), '2027-01-02');
});

test('app notification types match firestore.rules allow-list', () => {
  const allowMatch = rules.match(/data\.type in \[([^\]]+)\]/);
  assert.ok(allowMatch, 'Expected notification type allow-list in firestore.rules');
  const allowed = new Set(
    allowMatch[1].split(',').map((s) => s.trim().replace(/^'|'$/g, ''))
  );
  for (const required of ['like', 'comment', 'repost', 'follow', 'follow_request', 'follow_accepted', 'reminder', 'group_invite', 'info']) {
    assert.equal(allowed.has(required), true, `Missing notification type "${required}" in firestore.rules`);
  }
});

test('renderUserSearchResults queries users_public instead of private users', () => {
  const fnBlock = appJs.slice(appJs.indexOf('async function renderUserSearchResults'));
  const snippet = fnBlock.slice(0, 1200);
  assert.equal(snippet.includes(".collection('users_public')"), true);
  assert.equal(snippet.includes(".collection('users')"), false);
});

test('app.js has no remaining UTC toISOString().slice(0, 10) date shifts', () => {
  assert.equal(/toISOString\(\)\.slice\(0,\s*10\)/.test(appJs), false);
});

test('no raw img.src = post.imageData sink remains in app.js', () => {
  assert.equal(/img\.src\s*=\s*post\.imageData/.test(appJs), false);
});

test('vercel.json includes hardened CSP header', () => {
  const vercelCfg = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  const headers = vercelCfg.headers?.[0]?.headers || [];
  const csp = headers.find((h) => h.key === 'Content-Security-Policy')?.value || '';
  assert.equal(csp.includes("frame-ancestors 'none'"), true);
  assert.equal(csp.includes("object-src 'none'"), true);
  assert.equal(csp.includes("base-uri 'self'"), true);
});
