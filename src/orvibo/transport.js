// -----------------------------------------------------------------------------
// One UDP socket for every plug. It is bound to port 10000 when it can, like
// python-orvibo: the plugs answer the port they are asked from, and keeping
// 10000 on the container side gives the Docker NAT the same port to map back.
// UDP is best effort, so a request is sent up to `retries` times and waits
// `timeoutMs` for its answer each time (python-orvibo: 3 times, 1 second).
//
// Every valid frame received is also emitted as 'frame' ({ frame, address,
// port }): the plugs report a button press on their own (sf).
// -----------------------------------------------------------------------------

import dgram from 'node:dgram';
import { EventEmitter } from 'node:events';
import { ORVIBO_PORT, parseFrame } from './protocol.js';

export const TRANSPORT_TIMINGS = {
  retries: 3,
  timeoutMs: 1000,
};

export class OrviboError extends Error {
  constructor(message, code = 'unreachable') {
    super(message);
    this.code = code;
  }
}

export class UdpTransport extends EventEmitter {
  /**
   * @param {object} [options]
   * @param {number} [options.bindPort] 10000; 0 picks a free port (tests)
   * @param {string} [options.bindAddress]
   * @param {object} [options.timings] overrides of TRANSPORT_TIMINGS
   */
  constructor({ bindPort = ORVIBO_PORT, bindAddress, timings = {} } = {}) {
    super();
    this.bindPort = bindPort;
    this.bindAddress = bindAddress;
    this.timings = { ...TRANSPORT_TIMINGS, ...timings };
    this.socket = null;
    this.opening = null;
    /** @type {Set<{ match: Function, resolve: Function }>} */
    this.waiters = new Set();
    this.boundPort = null;
    // Set for good by close(): a request in flight at shutdown must not bind
    // the port again.
    this.closed = false;
  }

  /** Opens the socket once; falls back to a free port when 10000 is taken. */
  async open() {
    if (this.closed) {
      throw new OrviboError('transport closed');
    }
    if (this.socket) {
      return;
    }
    if (!this.opening) {
      this.opening = this.#bind(this.bindPort)
        .catch((err) => {
          if (err?.code === 'EADDRINUSE' && this.bindPort !== 0) {
            this.emit('fallback', err);
            return this.#bind(0);
          }
          throw err;
        })
        .finally(() => {
          this.opening = null;
        });
    }
    await this.opening;
  }

  #bind(port) {
    return new Promise((resolve, reject) => {
      const socket = dgram.createSocket({ type: 'udp4' });
      const onError = (err) => {
        socket.close();
        reject(err);
      };
      socket.once('error', onError);
      socket.on('message', (data, rinfo) => this.#onMessage(data, rinfo));
      socket.bind({ port, address: this.bindAddress }, () => {
        socket.off('error', onError);
        // A send error (no route, for example) must not crash the process.
        socket.on('error', (err) => this.emit('socketError', err));
        this.socket = socket;
        this.boundPort = socket.address().port;
        resolve();
      });
    });
  }

  #onMessage(data, rinfo) {
    const frame = parseFrame(data);
    if (!frame) {
      return;
    }
    const message = { frame, address: rinfo.address, port: rinfo.port };
    for (const waiter of [...this.waiters]) {
      if (waiter.match(message)) {
        waiter.resolve(message);
      }
    }
    this.emit('frame', message);
  }

  async send(host, port, payload) {
    await this.open();
    await new Promise((resolve, reject) => {
      this.socket.send(payload, port, host, (err) => (err ? reject(err) : resolve()));
    });
  }

  /**
   * Sends `payload` until a received frame satisfies `match`.
   * @param {string} host
   * @param {number} port
   * @param {Buffer} payload
   * @param {(message: { frame, address, port }) => boolean} match
   * @param {{ retries?: number, timeoutMs?: number }} [options]
   * @returns {Promise<{ frame, address, port }>}
   */
  async request(host, port, payload, match, options = {}) {
    const { retries, timeoutMs } = { ...this.timings, ...options };
    await this.open();
    let waiter;
    const answered = new Promise((resolve) => {
      waiter = { match, resolve };
      this.waiters.add(waiter);
    });
    try {
      for (let attempt = 0; attempt < retries; attempt += 1) {
        try {
          await this.send(host, port, payload);
        } catch (err) {
          throw new OrviboError(`${host}: ${err.code ?? err.message}`);
        }
        let timer;
        const timeout = new Promise((resolve) => {
          timer = setTimeout(() => resolve(null), timeoutMs);
        });
        const message = await Promise.race([answered, timeout]);
        clearTimeout(timer);
        if (message) {
          return message;
        }
        if (!this.socket) {
          break;
        }
      }
      throw new OrviboError(`${host}: no answer`);
    } finally {
      this.waiters.delete(waiter);
    }
  }

  async close() {
    this.closed = true;
    await this.opening?.catch(() => {});
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      await new Promise((resolve) => socket.close(() => resolve()));
    }
  }
}
