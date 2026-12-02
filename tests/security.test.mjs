import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicAddress, validHost, validUpgrade } from '../server/security.mjs';

test('relay blocks private, loopback, reserved, and mapped private IP addresses', () => {
  for (const address of ['127.0.0.1', '10.0.0.1', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', '::', 'fe80::1', 'fc00::1', '::ffff:127.0.0.1', '::ffff:192.168.0.1', '255.255.255.255', '224.0.0.1', 'invalid']) assert.equal(isPublicAddress(address), false, address);
  assert.equal(isPublicAddress('1.1.1.1'), true);
  assert.equal(isPublicAddress('2606:4700:4700::1111'), true);
});
test('host and websocket checks prevent remote origin and DNS rebinding access', () => {
  assert.equal(validHost('localhost:3001', 3001), true);
  assert.equal(validHost('evil.example:3001', 3001), false);
  const request = { url: '/wisp/', headers: { host: 'localhost:3001', origin: 'http://localhost:3001' } };
  assert.equal(validUpgrade(request, 3001), true);
  assert.equal(validUpgrade({ ...request, url: '/wisp/?bypass=1' }, 3001), false);
  assert.equal(validUpgrade({ ...request, headers: { ...request.headers, origin: 'https://example.org' } }, 3001), false);
  assert.equal(validUpgrade({ ...request, headers: { ...request.headers, origin: undefined } }, 3001), false);
});
