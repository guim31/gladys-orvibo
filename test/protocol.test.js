// The Orvibo S20 frames, against the fixtures built from python-orvibo
// (test/fixtures/orvibo), and the parser's refusals.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  controlRequest,
  discoverRequest,
  formatMac,
  isSocket,
  normalizeMac,
  parseFrame,
  subscribeRequest,
} from '../src/orvibo/protocol.js';
import { parseScanReplies } from '../src/discovery.js';
import { FakeOrvibo } from '../tools/fake-orvibo.mjs';

const frames = JSON.parse(
  await readFile(new URL('./fixtures/orvibo/frames.json', import.meta.url), 'utf8'),
);
const hex = (value) => Buffer.from(value, 'hex');

test('the requests are the ones python-orvibo sends', () => {
  assert.equal(discoverRequest().toString('hex'), frames.discover_request);
  assert.equal(subscribeRequest(frames.mac).toString('hex'), frames.subscribe_request);
  assert.equal(controlRequest(frames.mac, true).toString('hex'), frames.control_request_on);
  assert.equal(
    controlRequest(frames.mac, false).toString('hex'),
    frames.control_request_on.slice(0, -2) + '00',
  );
});

test('the answers are read at the offsets python-orvibo reads', () => {
  assert.deepEqual(parseFrame(hex(frames.discover_answer_on)), {
    command: 'qa',
    mac: frames.mac,
    on: true,
    model: 'SOC002',
  });
  assert.deepEqual(parseFrame(hex(frames.subscribe_answer_off)), {
    command: 'cl',
    mac: frames.mac,
    on: false,
  });
  assert.deepEqual(parseFrame(hex(frames.control_answer_on)), {
    command: 'sf',
    mac: frames.mac,
    on: true,
  });
});

test('the fake plug answers the very bytes of the fixtures', () => {
  const plug = new FakeOrvibo({ mac: frames.mac, on: true });
  // The clock bytes aside (37-40), the discovery answer is the fixture.
  const answer = plug.discoveryAnswer();
  const fixture = hex(frames.discover_answer_on);
  assert.ok(answer.subarray(0, 37).equals(fixture.subarray(0, 37)));
  assert.equal(answer[41], fixture[41]);
  plug.on = false;
  assert.equal(plug.subscribeAnswer().toString('hex'), frames.subscribe_answer_off);
  plug.on = true;
  assert.equal(plug.stateFrame().toString('hex'), frames.control_answer_on);
});

test('anything else is dropped: truncated, wrong length field, bad MAC, odd state', () => {
  const answer = hex(frames.discover_answer_on);
  assert.equal(parseFrame(answer.subarray(0, 30)), null);
  assert.equal(parseFrame(Buffer.from('hello world')), null);
  assert.equal(parseFrame(null), null);
  const lying = Buffer.from(answer);
  lying.writeUInt16BE(40, 2);
  assert.equal(parseFrame(lying), null);
  const mismatch = Buffer.from(answer);
  mismatch[19] ^= 0xff; // reversed MAC no longer matches
  assert.equal(parseFrame(mismatch), null);
  const odd = hex(frames.control_answer_on);
  odd[22] = 7;
  assert.equal(parseFrame(odd), null);
  // A request (the plug's own echo of a broadcast) is not an answer.
  assert.equal(parseFrame(discoverRequest()), null);
});

test('MAC addresses: every common spelling, never all-zero or broadcast', () => {
  assert.equal(normalizeMac('AC:CF:23:12:34:56'), 'accf23123456');
  assert.equal(normalizeMac('ac-cf-23-12-34-56'), 'accf23123456');
  assert.equal(normalizeMac('accf.2312.3456'), 'accf23123456');
  assert.equal(normalizeMac('00:00:00:00:00:00'), null);
  assert.equal(normalizeMac('ff:ff:ff:ff:ff:ff'), null);
  assert.equal(normalizeMac('accf2312345'), null);
  assert.equal(formatMac('accf23123456'), 'AC:CF:23:12:34:56');
});

test('the AllOne IR blaster is not a plug; an unexpected identifier is kept', () => {
  assert.equal(isSocket('SOC002'), true);
  assert.equal(isSocket('SOC005'), true);
  assert.equal(isSocket('IRD001'), false);
  assert.equal(isSocket(''), true);
});

test('the core relays: one plug per MAC, garbage ignored', () => {
  const payload = Buffer.from(frames.discover_answer_on, 'hex').toString('base64');
  const found = parseScanReplies([
    { source_ip: '192.0.2.10', source_port: 10000, payload_base64: payload },
    { source_ip: '192.0.2.10', source_port: 10000, payload_base64: payload },
    { source_ip: '192.0.2.11', source_port: 10000, payload_base64: 'bm9pc2U=' },
    { source_ip: 'not an ip', source_port: 10000, payload_base64: payload },
    null,
  ]);
  assert.deepEqual(found, [
    { mac: frames.mac, model: 'SOC002', on: true, host: '192.0.2.10', port: 10000 },
  ]);
  assert.deepEqual(parseScanReplies(undefined), []);
});
