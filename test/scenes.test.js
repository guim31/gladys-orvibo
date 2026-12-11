// Scene actions: success in green (resolved outputs), failure in red (an
// error in the four languages).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addAll, createWorld, deviceOf, fake } from './helpers/world.js';

async function world(on = true) {
  const device = await fake({ on });
  const w = await createWorld({ devices: [device] });
  await addAll(w);
  return { w, device, externalId: deviceOf(w, device).external_id };
}

test('toggle: off when on, on when off, from the state read on the plug', async (t) => {
  const { w, device, externalId } = await world(true);
  t.after(() => w.stop());
  assert.deepEqual(await w.fake.sceneAction('toggle', { device: externalId }), {
    success: true,
    data: { outputs: { on: false } },
  });
  assert.equal(device.on, false);
  // Switched by its own button meanwhile, report lost: the plug is asked.
  device.on = true;
  assert.deepEqual((await w.fake.sceneAction('toggle', { device: externalId })).data.outputs, {
    on: false,
  });
  assert.deepEqual((await w.fake.sceneAction('toggle', { device: externalId })).data.outputs, {
    on: true,
  });
  assert.equal(device.on, true);
});

test('toggle: an unknown, empty or silent plug fails with a translated error', async (t) => {
  const { w, device, externalId } = await world(false);
  t.after(() => w.stop());
  const unknown = await w.fake.sceneAction('toggle', {
    device: 'ext:test-integration:orvibo:accf23999999',
  });
  assert.equal(unknown.success, false);
  assert.match(unknown.error.fr, /inconnue/);
  const empty = await w.fake.sceneAction('toggle', {});
  assert.equal(empty.success, false);
  device.mute();
  const silent = await w.fake.sceneAction('toggle', { device: externalId });
  assert.equal(silent.success, false);
  assert.match(silent.error.es, /no responde/);
  assert.equal(device.on, false);
});
