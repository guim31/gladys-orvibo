// -----------------------------------------------------------------------------
// A complete test world: the SDK's fake Gladys, fake Orvibo S20 plugs (real
// UDP sockets on the loopback interface, tools/fake-orvibo.mjs) whose
// discovery answers are the core's `udp-active-broadcast` results, with the
// integration wired on top through registerHandlers. The hub's clock does
// not run: tests call `world.hub.tick()` and move `world.clock.now`.
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { FakeOrvibo } from '../../tools/fake-orvibo.mjs';

// The integration logs its lifecycle; keep the test output readable.
process.env.LOG_LEVEL ??= 'silent';

// Short UDP timeouts: a silent plug fails in 0.2 s instead of 3.
export const FAST_UDP = { bindPort: 0, timings: { retries: 2, timeoutMs: 100 } };

/** A started fake plug; `index` makes a distinct MAC. */
export function fake({ index = 1, ...options } = {}) {
  const mac = `accf23${index.toString(16).padStart(6, '0')}`;
  return new FakeOrvibo({ mac, ...options }).start();
}

/** Three plugs, the second one on. */
export async function threeFakes() {
  return [await fake({ index: 1 }), await fake({ index: 2, on: true }), await fake({ index: 3 })];
}

/** Polls `condition` until true (UDP answers arrive asynchronously). */
export async function waitFor(condition, { timeout = 3000, label = 'condition' } = {}) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await condition()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

/** A logger that records what it is given. */
export function recordingLogger() {
  const lines = [];
  const at =
    (level) =>
    (...args) =>
      lines.push({ level, text: args.map(String).join(' ') });
  return {
    lines,
    debug: at('debug'),
    info: at('info'),
    warn: at('warn'),
    error: at('error'),
    child: () => recordingLogger(),
  };
}

/** The raw results the core relays for the broadcast. */
export function scanResultsOf(devices) {
  return { 'udp-active-broadcast': devices.map((device) => device.scanReply()) };
}

/**
 * @param {object} [options]
 * @param {FakeOrvibo[]} [options.devices] started fake plugs
 * @param {boolean} [options.scan] whether the core's broadcast reaches them
 * @param {object} [options.config] raw integration config
 */
export async function createWorld({
  devices = [],
  scan = true,
  config = { language: 'en' },
  connect = true,
  timings = {},
  logger,
} = {}) {
  const gladys = createFakeGladys({
    config,
    scanResults: scanResultsOf(scan ? devices : []),
  });
  const clock = { now: 1_000_000 };
  const app = registerHandlers(gladys, {
    timers: false,
    timings,
    transport: FAST_UDP,
    now: () => clock.now,
    logger,
  });
  const world = {
    gladys,
    fake: gladys.fake,
    app,
    hub: app.hub,
    clock,
    devices,
    async stop() {
      await app.stop();
      await gladys.disconnect().catch(() => {});
      await Promise.all(devices.map((device) => device.stop()));
    },
  };
  if (connect) {
    await gladys.connect();
    await app.ready;
  }
  return world;
}

/** The user adds every discovered plug in Gladys. */
export async function addAll(world) {
  for (const device of world.fake.discoveredDevices) {
    await world.fake.deviceCreated(structuredClone(device));
  }
}

/** The device of Gladys for a fake plug. */
export function deviceOf(world, plug) {
  return world.fake.discoveredDevices.find((device) =>
    device.external_id.endsWith(`:orvibo:${plug.mac}`),
  );
}

export function featureOf(device, key = 'power') {
  return device.features.find((feature) => feature.external_id.endsWith(`:${key}`));
}
