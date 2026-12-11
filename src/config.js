// -----------------------------------------------------------------------------
// Integration configuration: defaults (they mirror the `default` values of the
// manifest `config_schema`, see test/manifest.test.js) and normalization, so
// the rest of the code never deals with strings, blanks or `undefined`.
// -----------------------------------------------------------------------------

import { normalizeMac, ORVIBO_PORT } from './orvibo/protocol.js';

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

// Seconds between two readings of a plug (`refresh_interval` options).
export const REFRESH_INTERVALS = [5, 10, 30, 60];

export const DEFAULT_CONFIG = {
  auto_discovery: true,
  hosts: '',
  refresh_interval: '10',
  language: 'fr',
};

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const MAX_HOSTS = 32;

/**
 * One entry of the list: an IPv4 address, optionally followed by `=` and the
 * MAC address of the plug (then no discovery is needed to reach it).
 * `:port` is accepted for tests and unusual setups (10000 by default).
 * @returns {{ host: string, port: number, mac: string | null } | null}
 */
export function parseHost(raw) {
  const entry = String(raw ?? '').trim();
  if (!entry) {
    return null;
  }
  const [address, macText, ...rest] = entry.split('=');
  if (rest.length > 0) {
    return null;
  }
  let mac = null;
  if (macText !== undefined) {
    mac = normalizeMac(macText);
    if (!mac) {
      return null;
    }
  }
  const [name, portText, ...more] = address.split(':');
  if (more.length > 0) {
    return null;
  }
  let port = ORVIBO_PORT;
  if (portText !== undefined) {
    if (!/^\d{1,5}$/.test(portText) || Number(portText) < 1 || Number(portText) > 65535) {
      return null;
    }
    port = Number(portText);
  }
  const match = name.match(IPV4);
  if (!match || !match.slice(1).every((part) => Number(part) <= 255)) {
    return null;
  }
  // Leading zeros would make another string for the same address.
  return { host: match.slice(1).map(Number).join('.'), port, mac };
}

/** `host` or `host:port` when the port is not the default one. */
export function addressOf({ host, port }) {
  return port === ORVIBO_PORT ? host : `${host}:${port}`;
}

/**
 * Parse the manual address list (commas, semicolons, spaces or new lines).
 * @param {unknown} raw
 * @returns {{ hosts: Array<{ host, port, mac }>, invalid: string[] }}
 */
export function parseHosts(raw) {
  const hosts = [];
  const invalid = [];
  const entries = typeof raw === 'string' ? raw.split(/[\s,;]+/) : [];
  for (const entry of entries) {
    if (!entry.trim()) {
      continue;
    }
    const parsed = parseHost(entry);
    if (parsed === null) {
      invalid.push(entry.trim().slice(0, 64));
    } else if (
      !hosts.some((known) => known.host === parsed.host && known.port === parsed.port) &&
      hosts.length < MAX_HOSTS
    ) {
      hosts.push(parsed);
    }
  }
  return { hosts, invalid };
}

function toBoolean(value, fallback) {
  if (typeof value === 'boolean') {
    return value;
  }
  if (value === 'true' || value === 1 || value === '1') {
    return true;
  }
  if (value === 'false' || value === 0 || value === '0') {
    return false;
  }
  return fallback;
}

/**
 * @param {Record<string, unknown>} raw the configuration returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const { hosts, invalid } = parseHosts(
    typeof source.hosts === 'string' ? source.hosts : DEFAULT_CONFIG.hosts,
  );
  const interval = Number(source.refresh_interval ?? DEFAULT_CONFIG.refresh_interval);
  return {
    autoDiscovery: toBoolean(source.auto_discovery, DEFAULT_CONFIG.auto_discovery),
    hosts,
    invalidHosts: invalid,
    refreshSeconds: REFRESH_INTERVALS.includes(interval)
      ? interval
      : Number(DEFAULT_CONFIG.refresh_interval),
    language: LANGUAGES.includes(source.language) ? source.language : DEFAULT_CONFIG.language,
  };
}
