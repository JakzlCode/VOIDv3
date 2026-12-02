import test from 'node:test';
import assert from 'node:assert/strict';
import { destination } from '../public/utils.js';

test('address input normalizes real destinations and search queries', () => {
  assert.equal(destination(' example.org/a?q=one#two '), 'https://example.org/a?q=one#two');
  assert.equal(destination('HTTP://EXAMPLE.ORG/a'), 'http://example.org/a');
  assert.equal(destination('void://appearance'), 'void://settings/appearance');
  assert.equal(destination('weather in Los Angeles'), 'https://www.bing.com/search?q=weather%20in%20Los%20Angeles');
  assert.equal(destination('foo & bar'), 'https://www.bing.com/search?q=foo%20%26%20bar');
  assert.equal(destination('example.org:8080'), 'https://example.org:8080/');
  assert.equal(destination('bücher.de'), 'https://xn--bcher-kva.de/');
  assert.equal(destination(''), 'void://newtab');
});
test('unsafe or invalid address inputs never become proxy destinations', () => {
  for (const url of ['javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'ftp://example.org', 'https://', 'https://user:password@example.org', 'void://unknown']) assert.throws(() => destination(url));
});
