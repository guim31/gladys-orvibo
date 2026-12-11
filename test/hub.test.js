// The integration against fake Orvibo S20 plugs (real UDP sockets on the
// loopback interface) and the SDK's fake Gladys.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  addAll,
  createWorld,
  deviceOf,
  fake,
  FAST_UDP,
  featureOf,
  recordingLogger,
  scanResultsOf,
  threeFakes,
  waitFor,
} from './helpers/world.js';
import { HUB_TIMINGS, OrviboHub } from '../src/hub.js';
import { normalizeConfig } from '../src/config.js';
import { discoverRequest } from '../src/orvibo/protocol.js';
import { CONNECTION_TEXT } from '../src/texts.js';
import { TRIGGERS } from '../src/triggers.js';

const stateOf = (world, plug) => world.fake.lastState(featureOf(deviceOf(world, plug)).external_id);

async function addedWorld(options = {}) {
  const devices = options.devices ?? [await fake()];
  const world = await createWorld({ devices, ...options });
  await addAll(world);
  return world;
}

test('discovery: the core broadcasts the request, every plug is published without polling', async (t) => {
  const devices = await threeFakes();
  const world = await createWorld({ devices });
  t.after(() => world.stop());
  // The request the core broadcasts is the 6-byte qa frame, on port 10000.
  const [scan] = world.fake.scans;
  assert.equal(scan.type, 'udp-active-broadcast');
  assert.equal(scan.port, 10000);
  assert.equal(Buffer.from(scan.payload_base64, 'base64').toString('hex'), '686400067161');

  const discovered = world.fake.discoveredDevices;
  assert.equal(discovered.length, 3);
  for (const device of discovered) {
    assert.equal(device.should_poll, false);
    assert.equal(device.poll_frequency, undefined);
    assert.match(device.external_id, /^ext:test-integration:orvibo:accf23[0-9a-f]{6}$/);
    assert.equal(device.params.find((param) => param.name === 'IP_ADDRESS').value, '127.0.0.1');
  }
  assert.equal(deviceOf(world, devices[1]).name, 'Orvibo plug 00:02');
  assert.deepEqual(
    deviceOf(world, devices[0]).params.find((param) => param.name === 'MAC'),
    { name: 'MAC', value: 'AC:CF:23:00:00:01' },
  );
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
  // Nothing added yet: no state published.
  assert.deepEqual(world.fake.states, []);
});

test('discovery: a typed address is asked who it is when the broadcast finds nothing', async (t) => {
  const device = await fake();
  const world = await createWorld({
    devices: [device],
    scan: false,
    config: { hosts: `127.0.0.1:${device.port}, 300.1.1.1` },
  });
  t.after(() => world.stop());
  assert.equal(world.fake.discoveredDevices.length, 1);
  assert.ok(device.received.includes('qa'));
  const ack = await world.fake.action('search', {});
  assert.equal(ack.success, true);
  assert.match(JSON.stringify(ack.data), /1 prise\(s\), 1 répond\(ent\)/);
  assert.match(JSON.stringify(ack.data), /Adresses ignorées : 300\.1\.1\.1/);
});

test('discovery: an address with its MAC needs no discovery answer', async (t) => {
  const device = await fake({ on: true });
  const world = await createWorld({
    devices: [device],
    scan: false,
    config: { auto_discovery: false, hosts: `127.0.0.1:${device.port}=AC:CF:23:00:00:01` },
  });
  t.after(() => world.stop());
  assert.equal(world.fake.scans.length, 0, 'automatic discovery is off');
  assert.equal(world.fake.discoveredDevices.length, 1);
  assert.ok(!device.received.includes('qa'));
});

test('discovery: an AllOne IR blaster answering the broadcast is not a plug', async (t) => {
  const blaster = await fake({ model: 'IRD001' });
  const world = await createWorld({ devices: [blaster] });
  t.after(() => world.stop());
  assert.equal(world.fake.discoveredDevices.length, 0);
});

test('no plug: Gladys shows why, the search fails in red with the hints', async (t) => {
  const world = await createWorld();
  t.after(() => world.stop());
  assert.deepEqual(world.fake.connectionStatus, {
    connected: false,
    message: CONNECTION_TEXT.noDevice,
  });
  const ack = await world.fake.action('search', {});
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /Aucune prise Orvibo trouvée/);
});

test('states: added plugs get their state at once, then only the changes', async (t) => {
  const devices = await threeFakes();
  const world = await addedWorld({ devices });
  t.after(() => world.stop());
  assert.equal(stateOf(world, devices[0]), 0);
  assert.equal(stateOf(world, devices[1]), 1);
  assert.ok(world.fake.widgetRefreshes.length > 0);

  // A reading with nothing new publishes nothing.
  const count = world.fake.states.length;
  world.clock.now += 10 * 1000;
  await world.hub.tick();
  assert.equal(world.fake.states.length, count);

  // The button on the plug: reported at once to the subscriber (sf).
  devices[0].press(true);
  await waitFor(() => stateOf(world, devices[0]) === 1, { label: 'button press' });

  // Changed without a report (subscription lost): seen at the next reading.
  devices[2].on = true;
  world.clock.now += 10 * 1000;
  await world.hub.tick();
  assert.equal(stateOf(world, devices[2]), 1);
});

test('the hub reads the added plugs itself, at the configured interval, never onPoll', async (t) => {
  const device = await fake();
  const world = await addedWorld({ devices: [device], config: { refresh_interval: '30' } });
  t.after(() => world.stop());
  const subscriptions = () => device.received.filter((command) => command === 'cl').length;
  const before = subscriptions();
  world.clock.now += 10 * 1000;
  await world.hub.tick();
  assert.equal(subscriptions(), before, 'not due yet');
  world.clock.now += 20 * 1000;
  await world.hub.tick();
  assert.equal(subscriptions(), before + 1);
});

test('commands: on and off reach the plug, which confirms', async (t) => {
  const device = await fake();
  const world = await addedWorld({ devices: [device] });
  t.after(() => world.stop());
  const gladysDevice = deviceOf(world, device);
  const ack = await world.fake.setValue(gladysDevice, featureOf(gladysDevice), 1);
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  assert.equal(device.on, true);
  assert.equal(stateOf(world, device), 1);
  await world.fake.setValue(gladysDevice, featureOf(gladysDevice), 0);
  assert.equal(device.on, false);
  assert.equal(stateOf(world, device), 0);
});

test('commands: an old subscription is renewed before the command', async (t) => {
  const device = await fake();
  const world = await addedWorld({ devices: [device] });
  t.after(() => world.stop());
  // The plug forgot the subscription: it ignores dc until a new cl.
  device.subscriber = null;
  world.clock.now += HUB_TIMINGS.subscriptionMs + 1000;
  const gladysDevice = deviceOf(world, device);
  const ack = await world.fake.setValue(gladysDevice, featureOf(gladysDevice), 1);
  assert.equal(ack.success, true);
  assert.deepEqual(device.received.slice(-2), ['cl', 'dc']);
});

test('commands: a plug that does not answer fails in red, in every language', async (t) => {
  const device = await fake();
  const world = await addedWorld({ devices: [device] });
  t.after(() => world.stop());
  device.mute();
  const gladysDevice = deviceOf(world, device);
  const ack = await world.fake.setValue(gladysDevice, featureOf(gladysDevice), 1);
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /La prise ne répond pas/);
  assert.match(ack.error.de, /Die Steckdose antwortet nicht/);

  const unknown = await world.fake.setValue(
    { ...gladysDevice, external_id: 'ext:test-integration:orvibo:accf23999999' },
    featureOf(gladysDevice),
    1,
  );
  assert.equal(unknown.success, false);
  assert.match(unknown.error.en, /Unknown Orvibo plug/);
});

test('reachability: a plug unplugged then back fires the triggers and the badge', async (t) => {
  const device = await fake();
  const world = await addedWorld({ devices: [device] });
  t.after(() => world.stop());
  const externalId = deviceOf(world, device).external_id;
  assert.deepEqual(world.fake.transports.at(-1), {
    device_external_id: externalId,
    transport: 'local',
  });

  device.mute();
  world.clock.now += HUB_TIMINGS.offlineGraceMs + 1000;
  await world.hub.tick();
  await waitFor(() => world.fake.transports.at(-1)?.transport === 'unreachable', {
    label: 'badge',
  });
  assert.deepEqual(world.fake.sceneEvents.at(-1), {
    key: TRIGGERS.OFFLINE,
    data: { device: externalId, name: 'Orvibo plug 00:01' },
  });
  await waitFor(() => world.fake.connectionStatus?.connected === false, { label: 'status' });
  assert.deepEqual(world.fake.connectionStatus.message, CONNECTION_TEXT.noAnswer);

  device.mute(false);
  world.clock.now += 10 * 1000;
  await world.hub.tick();
  await waitFor(() => world.fake.sceneEvents.at(-1)?.key === TRIGGERS.ONLINE, {
    label: 'back',
  });
  await waitFor(() => world.fake.transports.at(-1)?.transport === 'local', { label: 'local' });
  assert.equal(world.fake.sceneEvents.length, 2);
});

test('reachability: nothing fires for a plug already unplugged at start', async (t) => {
  const device = await fake();
  const first = await addedWorld({ devices: [device] });
  const created = structuredClone(deviceOf(first, device));
  await first.app.stop();
  await first.gladys.disconnect();
  device.mute();

  const world = await createWorld({ devices: [device], scan: false, connect: false });
  t.after(() => world.stop());
  world.fake.devices = [created];
  await world.gladys.connect();
  await world.app.ready;
  world.clock.now += HUB_TIMINGS.offlineGraceMs + 1000;
  await world.hub.tick();
  await waitFor(() => world.fake.transports.at(-1)?.transport === 'unreachable', {
    label: 'badge',
  });
  assert.deepEqual(world.fake.sceneEvents, []);
});

test('a plug that moved (DHCP) is found again at its new address', async (t) => {
  const device = await fake();
  const world = await addedWorld({ devices: [device] });
  t.after(() => world.stop());
  await device.stop();
  world.clock.now += HUB_TIMINGS.offlineGraceMs + 1000;
  await world.hub.tick();

  // Back on another port (another address), answering the broadcast.
  device.bindPort = 0;
  await device.start();
  world.fake.scanResults = scanResultsOf([device]);
  world.clock.now += HUB_TIMINGS.rescanMs;
  await world.hub.tick();
  const port = deviceOf(world, device).params.find((param) => param.name === 'PORT').value;
  assert.equal(port, String(device.port));
  await waitFor(() => world.fake.sceneEvents.at(-1)?.key === TRIGGERS.ONLINE, {
    label: 'online',
  });

  // A later search without its broadcast answer keeps the new address, not
  // the one the plug was added with.
  world.fake.scanResults = {};
  const events = world.fake.sceneEvents.length;
  await world.hub.discover();
  assert.equal(world.hub.records.get(device.mac).port, device.port);
  world.clock.now += 10 * 1000;
  await world.hub.tick();
  assert.equal(world.hub.records.get(device.mac).online, true);
  assert.equal(world.fake.sceneEvents.length, events);
});

test('a search asked during a search runs again with the new settings', async (t) => {
  const first = await fake({ index: 1 });
  const second = await fake({ index: 2 });
  const world = await createWorld({ devices: [first, second], scan: false });
  t.after(() => world.stop());
  assert.equal(world.fake.discoveredDevices.length, 0);
  const running = world.hub.discover();
  await world.fake.configUpdated({ hosts: `127.0.0.1:${first.port}` });
  const ack = await world.fake.action('search', {});
  await running;
  assert.equal(ack.success, true);
  assert.equal(world.fake.discoveredDevices.length, 1);
});

test('a search where no plug answers fails in red', async (t) => {
  const device = await fake();
  const world = await addedWorld({ devices: [device] });
  t.after(() => world.stop());
  device.mute();
  const ack = await world.fake.action('search', {});
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /1 plug\(s\), 0 answering/);
});

test('a request after the stop never binds the port again', async (t) => {
  const device = await fake();
  const world = await addedWorld({ devices: [device] });
  t.after(() => world.stop());
  await world.app.stop();
  const gladysDevice = deviceOf(world, device);
  const ack = await world.fake.setValue(gladysDevice, featureOf(gladysDevice), 1);
  assert.equal(ack.success, false);
  assert.equal(world.hub.transport.socket, null);
  assert.equal(device.on, false);
});

test('Gladys restarts: every state is published again', async (t) => {
  const device = await fake({ on: true });
  const world = await addedWorld({ devices: [device] });
  t.after(() => world.stop());
  const count = world.fake.states.length;
  await world.gladys.disconnect();
  await world.gladys.connect();
  await waitFor(() => world.fake.states.length > count, { label: 'republished' });
});

test('quiet logs: a normal cycle writes nothing at info level', async (t) => {
  const logger = recordingLogger();
  const device = await fake();
  const world = await addedWorld({ devices: [device], logger });
  t.after(() => world.stop());
  const before = logger.lines.length;
  device.press(true);
  await waitFor(() => stateOf(world, device) === 1, { label: 'state' });
  world.clock.now += 10 * 1000;
  await world.hub.tick();
  await world.hub.tick();
  const noisy = logger.lines.slice(before).filter((line) => line.level !== 'debug');
  assert.deepEqual(noisy, []);
  // A user command is one info line.
  const gladysDevice = deviceOf(world, device);
  await world.fake.setValue(gladysDevice, featureOf(gladysDevice), 0);
  const info = logger.lines.slice(before).filter((line) => line.level === 'info');
  assert.equal(info.length, 1);
});

test('a failed first search still arms the clock, and is retried', async (t) => {
  const gladys = createFakeGladys({ config: {} });
  await gladys.connect();
  const clock = { now: 1_000_000 };
  const hub = new OrviboHub({
    gladys,
    timers: true,
    transport: FAST_UDP,
    now: () => clock.now,
    logger: recordingLogger(),
  });
  t.after(async () => {
    await hub.stop();
    await gladys.disconnect();
  });
  const publish = gladys.publishDiscoveredDevices.bind(gladys);
  let refuse = true;
  t.mock.method(gladys, 'publishDiscoveredDevices', async (devices) => {
    if (refuse) {
      throw new Error('Gladys restarting');
    }
    return publish(devices);
  });
  await assert.rejects(hub.start(normalizeConfig({})));
  assert.ok(hub.timer, 'the clock runs');

  refuse = false;
  clock.now += 10 * 1000;
  await hub.tick();
  assert.equal(hub.lastSummary, null, 'not before the retry delay');
  clock.now += HUB_TIMINGS.retrySearchMs;
  await hub.tick();
  assert.notEqual(hub.lastSummary, null);
});

test('the request forged for the core fits its limits', () => {
  // At most 512 bytes, broadcast on a declared port.
  assert.ok(discoverRequest().length <= 512);
});
