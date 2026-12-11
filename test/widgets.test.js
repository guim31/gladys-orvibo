// The dashboard widget: content within the core vocabulary and budget, names
// given in Gladys, the All off button and its errors.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { addAll, createWorld, deviceOf, threeFakes, waitFor } from './helpers/world.js';
import { HUB_TIMINGS, WIDGET_KEY } from '../src/hub.js';

async function addedWorld() {
  const devices = await threeFakes();
  const world = await createWorld({ devices });
  await addAll(world);
  return world;
}

test('the widget lists every plug with its state, in the user language', async (t) => {
  const world = await addedWorld();
  t.after(() => world.stop());
  const [first, second] = world.devices;
  // The name given in Gladys, not the default one.
  await world.fake.deviceUpdated({ ...deviceOf(world, second), name: 'Lampe salon' });

  const ack = await world.fake.widgetGet(WIDGET_KEY, { settings: {}, language: 'fr' });
  const { content } = ack.data;
  assert.deepEqual(validateWidgetContent(content), []);
  const [status, button] = content.components;
  assert.equal(status.items.length, 3);
  assert.deepEqual(status.items[1], {
    label: 'Lampe salon',
    value: 'Allumée',
    color: 'success',
    icon: 'power',
  });
  assert.equal(status.items[0].label, deviceOf(world, first).name);
  assert.equal(status.items[0].value, 'Éteinte');
  assert.equal(button.label, 'Tout éteindre');
});

test('the widget shows a chosen subset, hides the button on request, flags silent plugs', async (t) => {
  const world = await addedWorld();
  t.after(() => world.stop());
  const [first, second] = world.devices;
  first.mute();
  world.clock.now += HUB_TIMINGS.offlineGraceMs + 1000;
  await world.hub.tick();
  await waitFor(() => world.hub.records.get(first.mac).online === false, { label: 'offline' });
  const settings = {
    devices: [deviceOf(world, first).external_id, deviceOf(world, second).external_id],
    show_all_off: false,
  };
  const { content } = (await world.fake.widgetGet(WIDGET_KEY, { settings, language: 'en' })).data;
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components.length, 1);
  assert.equal(content.components[0].items.length, 2);
  assert.equal(content.components[0].items[0].value, 'Not answering');
});

test('All off turns off every shown plug and says how many', async (t) => {
  const world = await addedWorld();
  t.after(() => world.stop());
  for (const device of world.devices) {
    device.on = true;
  }
  world.devices[2].mute();
  const ack = await world.fake.widgetAction(WIDGET_KEY, 'all_off', {}, { settings: {} });
  assert.equal(ack.success, true);
  assert.match(JSON.stringify(ack.data), /2 of 3 plug\(s\) turned off/);
  assert.ok(world.devices.slice(0, 2).every((device) => device.on === false));
});

test('All off with no plug, or none answering, fails in red', async (t) => {
  const empty = await createWorld({ devices: [] });
  t.after(() => empty.stop());
  const content = (await empty.fake.widgetGet(WIDGET_KEY, { settings: {}, language: 'es' })).data
    .content;
  assert.deepEqual(validateWidgetContent(content), []);
  assert.match(content.components[0].text, /Ningún enchufe Orvibo/);
  const none = await empty.fake.widgetAction(WIDGET_KEY, 'all_off', {}, { settings: {} });
  assert.equal(none.success, false);
  assert.match(none.error.fr, /Aucune prise Orvibo ajoutée/);

  const world = await addedWorld();
  t.after(() => world.stop());
  for (const device of world.devices) {
    device.mute();
  }
  const ack = await world.fake.widgetAction(WIDGET_KEY, 'all_off', {}, { settings: {} });
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /No plug could be switched off/);
});
