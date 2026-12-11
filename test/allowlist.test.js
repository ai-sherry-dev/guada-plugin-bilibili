'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { isAllowedHost, normalizeImageUrl, assertAllowedUrl } = require('../lib/allowlist');

test('accepts Bilibili image hosts', () => {
  for (const host of ['i0.hdslb.com', 'i2.hdslb.com', 'archive.biliimg.com']) {
    assert.equal(isAllowedHost(host), true, host);
  }
});

test('rejects unrelated and private hosts', () => {
  for (const host of ['localhost', '127.0.0.1', 'hdslb.com.evil.com', 'evil-hdslb.com']) {
    assert.equal(isAllowedHost(host), false, host);
  }
});

test('normalizes protocol-relative and http image urls', () => {
  assert.equal(normalizeImageUrl('//i0.hdslb.com/a.jpg'), 'https://i0.hdslb.com/a.jpg');
  assert.equal(normalizeImageUrl('http://i0.hdslb.com/a.jpg'), 'https://i0.hdslb.com/a.jpg');
  assert.equal(normalizeImageUrl(''), '');
});

test('assertAllowedUrl checks protocol and host', () => {
  assert.equal(assertAllowedUrl('https://i0.hdslb.com/a.jpg').hostname, 'i0.hdslb.com');
  assert.throws(() => assertAllowedUrl('file:///etc/passwd'), /协议/);
  assert.throws(() => assertAllowedUrl('https://evil.com/a.jpg'), /域名/);
});
