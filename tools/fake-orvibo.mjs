// -----------------------------------------------------------------------------
// A fake Orvibo S20 plug: a real UDP socket that answers like the plug, byte
// for byte, as python-orvibo expects it (see test/fixtures/orvibo/README.md):
//
//   qa (discovery, 6 bytes)   -> qa answer, 42 bytes
//   cl (subscribe, 30 bytes)  -> cl answer, 24 bytes, and the subscriber is
//                                told of the later changes (sf)
//   dc (control, 23 bytes)    -> switches, then sf (23 bytes) with the state;
//                                ignored without a subscription, like the plug
//
// `press()` is the button on the plug: an sf to the subscriber. `mute()`
// makes it drop every datagram (Wi-Fi lost), `stop()` closes it (unplugged).
// Usable from the tests and by hand: `node tools/fake-orvibo.mjs [port]`.
// -----------------------------------------------------------------------------

import dgram from 'node:dgram';

const MAGIC = Buffer.from([0x68, 0x64]);
const SPACES = Buffer.alloc(6, 0x20);

function frame(command, ...parts) {
  const body = Buffer.concat([Buffer.from(command, 'ascii'), ...parts]);
  const length = Buffer.alloc(2);
  length.writeUInt16BE(body.length + 4);
  return Buffer.concat([MAGIC, length, body]);
}

export class FakeOrvibo {
  /**
   * @param {object} [options]
   * @param {string} [options.mac] 12 hex digits
   * @param {string} [options.model] identifier in the discovery answer
   * @param {boolean} [options.on]
   * @param {string} [options.address] bind address
   * @param {number} [options.port] bind port (0: any free one)
   */
  constructor({
    mac = 'accf23000001',
    model = 'SOC002',
    on = false,
    address = '127.0.0.1',
    port = 0,
  } = {}) {
    this.mac = mac;
    this.model = model;
    this.on = on;
    this.address = address;
    this.bindPort = port;
    this.port = null;
    this.subscriber = null;
    this.muted = false;
    this.received = [];
    this.socket = null;
  }

  get macBytes() {
    return Buffer.from(this.mac, 'hex');
  }

  get reversedMacBytes() {
    return Buffer.from(this.mac, 'hex').reverse();
  }

  async start() {
    this.socket = dgram.createSocket('udp4');
    this.socket.on('message', (data, rinfo) => this.#onMessage(data, rinfo));
    await new Promise((resolve) => this.socket.bind(this.bindPort, this.address, resolve));
    this.port = this.socket.address().port;
    return this;
  }

  async stop() {
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      await new Promise((resolve) => socket.close(resolve));
    }
  }

  mute(muted = true) {
    this.muted = muted;
  }

  /** The 42-byte discovery answer. */
  discoveryAnswer() {
    const clock = Buffer.alloc(4);
    // Seconds since 1900, little endian (python-orvibo _device_time).
    clock.writeUInt32LE(3_970_000_000);
    return frame(
      'qa',
      Buffer.from([0x00]),
      this.macBytes,
      SPACES,
      this.reversedMacBytes,
      SPACES,
      Buffer.from(this.model.padEnd(6).slice(0, 6), 'latin1'),
      clock,
      Buffer.from([this.on ? 1 : 0]),
    );
  }

  subscribeAnswer() {
    return frame('cl', this.macBytes, SPACES, Buffer.alloc(5), Buffer.from([this.on ? 1 : 0]));
  }

  stateFrame() {
    return frame('sf', this.macBytes, SPACES, Buffer.alloc(4), Buffer.from([this.on ? 1 : 0]));
  }

  /** The report this datagram gets as the `scanNetwork` result of the core. */
  scanReply() {
    return {
      source_ip: this.address,
      source_port: this.port,
      payload_base64: this.discoveryAnswer().toString('base64'),
    };
  }

  /** The button on the plug. */
  press(on = !this.on) {
    this.on = on;
    if (this.subscriber && this.socket && !this.muted) {
      this.#send(this.stateFrame(), this.subscriber);
    }
  }

  #send(data, { address, port }) {
    this.socket?.send(data, port, address);
  }

  #onMessage(data, rinfo) {
    if (this.muted || data.length < 6 || !data.subarray(0, 2).equals(MAGIC)) {
      return;
    }
    const command = data.toString('latin1', 4, 6);
    this.received.push(command);
    const mine = (offset) => data.subarray(offset, offset + 6).equals(this.macBytes);
    if (command === 'qa' && data.length === 6) {
      this.#send(this.discoveryAnswer(), rinfo);
    } else if (command === 'cl' && data.length === 30 && mine(6)) {
      if (!data.subarray(18, 24).equals(this.reversedMacBytes)) {
        return;
      }
      this.subscriber = { address: rinfo.address, port: rinfo.port };
      this.#send(this.subscribeAnswer(), rinfo);
    } else if (command === 'dc' && data.length === 23 && mine(6)) {
      if (!this.subscriber) {
        return;
      }
      this.on = data[22] === 1;
      this.#send(this.stateFrame(), rinfo);
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const plug = await new FakeOrvibo({
    address: '0.0.0.0',
    port: Number(process.argv[2] ?? 10000),
  }).start();
  console.log(`Fake Orvibo S20 ${plug.mac} on UDP ${plug.port}`);
}
