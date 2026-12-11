// The configuration as Gladys sends it: strings, blanks, mistakes.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addressOf, DEFAULT_CONFIG, normalizeConfig, parseHosts } from '../src/config.js';

test('defaults: automatic discovery, no address, 10 seconds, French names', () => {
  assert.deepEqual(normalizeConfig(), {
    autoDiscovery: true,
    hosts: [],
    invalidHosts: [],
    refreshSeconds: 10,
    language: 'fr',
  });
  assert.deepEqual(normalizeConfig(null), normalizeConfig(DEFAULT_CONFIG));
});

test('values arrive as strings and are checked', () => {
  const config = normalizeConfig({
    auto_discovery: 'false',
    refresh_interval: '30',
    language: 'de',
  });
  assert.equal(config.autoDiscovery, false);
  assert.equal(config.refreshSeconds, 30);
  assert.equal(config.language, 'de');
  const wrong = normalizeConfig({ refresh_interval: '7', language: 'it', auto_discovery: 'x' });
  assert.equal(wrong.refreshSeconds, 10);
  assert.equal(wrong.language, 'fr');
  assert.equal(wrong.autoDiscovery, true);
});

test('addresses: separators, MAC, port, duplicates and mistakes', () => {
  const { hosts, invalid } = parseHosts(
    '192.0.2.10, 192.0.2.11=AC:CF:23:12:34:56;192.0.2.012\n192.0.2.10 300.1.1.1 host.lan 192.0.2.13=zz 192.0.2.14:10001',
  );
  assert.deepEqual(hosts, [
    { host: '192.0.2.10', port: 10000, mac: null },
    { host: '192.0.2.11', port: 10000, mac: 'accf23123456' },
    { host: '192.0.2.12', port: 10000, mac: null },
    { host: '192.0.2.14', port: 10001, mac: null },
  ]);
  assert.deepEqual(invalid, ['300.1.1.1', 'host.lan', '192.0.2.13=zz']);
  assert.equal(addressOf(hosts[0]), '192.0.2.10');
  assert.equal(addressOf(hosts[3]), '192.0.2.14:10001');
  assert.deepEqual(parseHosts(42), { hosts: [], invalid: [] });
});
