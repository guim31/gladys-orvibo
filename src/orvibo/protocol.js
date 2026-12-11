// -----------------------------------------------------------------------------
// The Orvibo S20 (WiWo) local protocol: UDP datagrams on port 10000, the
// frames the Home Assistant `orvibo` integration sends through python-orvibo
// (happyleavesaoc, MIT), documented frame by frame in the community notes
// linked from it (pastebin LfUhsbcS). Every frame:
//
//   68 64            magic "hd"
//   LL LL            total length, big endian
//   CC CC            command, two ASCII letters
//   ...              payload: the 6-byte MAC, padded with six spaces
//
// Commands used here (the ones Home Assistant uses):
//   qa  discovery, broadcast or unicast  -> qa answer (42 bytes): MAC, reversed
//       MAC, the model identifier ("SOC002"), a clock and the power state
//   cl  subscribe (MAC + reversed MAC)   -> cl answer (24 bytes): power state.
//       Every other command needs a subscription, which expires after a few
//       minutes; it also asks the plug to report its changes (sf).
//   dc  set the power state              -> sf (23 bytes): the new state. The
//       plug also sends sf on its own when its button is pressed.
// -----------------------------------------------------------------------------

export const ORVIBO_PORT = 10000;

const MAGIC = Buffer.from([0x68, 0x64]);
const SPACES = Buffer.alloc(6, 0x20);

export const COMMANDS = {
  DISCOVER: 'qa',
  SUBSCRIBE: 'cl',
  CONTROL: 'dc',
  STATE: 'sf',
};

const LENGTHS = {
  discoverAnswer: 42,
  subscribeAnswer: 24,
  state: 23,
};

/** `ac:cf:23:0a:0b:0c`, `AC-CF-23-0A-0B-0C` or `accf230a0b0c` -> `accf230a0b0c`; else null. */
export function normalizeMac(raw) {
  const text = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[:\-.]/g, '');
  return /^[0-9a-f]{12}$/.test(text) && text !== '000000000000' && text !== 'ffffffffffff'
    ? text
    : null;
}

/** `accf230a0b0c` -> `AC:CF:23:0A:0B:0C`. */
export function formatMac(mac) {
  return mac.toUpperCase().match(/../g).join(':');
}

function frame(command, ...parts) {
  const body = Buffer.concat([Buffer.from(command, 'ascii'), ...parts]);
  const length = Buffer.alloc(2);
  length.writeUInt16BE(body.length + 4);
  return Buffer.concat([MAGIC, length, body]);
}

const macBytes = (mac) => Buffer.from(mac, 'hex');
const reversedMacBytes = (mac) => Buffer.from(mac, 'hex').reverse();

/** `68 64 00 06 71 61`: every plug on the network answers. */
export function discoverRequest() {
  return frame(COMMANDS.DISCOVER);
}

/** `68 64 00 1e 63 6c` + MAC + spaces + reversed MAC + spaces. */
export function subscribeRequest(mac) {
  return frame(COMMANDS.SUBSCRIBE, macBytes(mac), SPACES, reversedMacBytes(mac), SPACES);
}

/** `68 64 00 17 64 63` + MAC + spaces + four zeros + state (00 off, 01 on). */
export function controlRequest(mac, on) {
  return frame(COMMANDS.CONTROL, macBytes(mac), SPACES, Buffer.alloc(4), Buffer.from([on ? 1 : 0]));
}

/**
 * Reads one datagram. Resolves `null` for anything that is not a well-formed
 * Orvibo answer this integration understands.
 * @param {Buffer} data
 * @returns {null | { command: string, mac: string, on: boolean, model?: string }}
 */
export function parseFrame(data) {
  if (!Buffer.isBuffer(data) || data.length < 6 || !data.subarray(0, 2).equals(MAGIC)) {
    return null;
  }
  // The length field must tell the truth: a truncated datagram is dropped.
  if (data.readUInt16BE(2) !== data.length) {
    return null;
  }
  const command = data.toString('latin1', 4, 6);
  const state = (byte) => (byte === 0 || byte === 1 ? byte === 1 : null);
  if (command === COMMANDS.DISCOVER && data.length === LENGTHS.discoverAnswer) {
    // 6: status byte, 7-12: MAC, 19-24: reversed MAC, 31-36: model, 41: state.
    const mac = normalizeMac(data.toString('hex', 7, 13));
    const reversed = Buffer.from(data.subarray(19, 25)).reverse().toString('hex');
    const on = state(data[41]);
    if (!mac || reversed !== mac || on === null) {
      return null;
    }
    const model = data
      .toString('latin1', 31, 37)
      .replace(/[^\x20-\x7e]/g, '')
      .trim();
    return { command, mac, on, model };
  }
  if (command === COMMANDS.SUBSCRIBE && data.length === LENGTHS.subscribeAnswer) {
    const mac = normalizeMac(data.toString('hex', 6, 12));
    const on = state(data[23]);
    return mac && on !== null ? { command, mac, on } : null;
  }
  if (command === COMMANDS.STATE && data.length === LENGTHS.state) {
    const mac = normalizeMac(data.toString('hex', 6, 12));
    const on = state(data[22]);
    return mac && on !== null ? { command, mac, on } : null;
  }
  return null;
}

/**
 * Whether a discovery answer may be a socket. The AllOne IR blaster answers
 * the same discovery with an identifier starting with IRD: it has no relay.
 * The sockets say SOC002, SOC005... according to the community notes, but
 * python-orvibo reads no identifier at all: anything else is kept, rather
 * than dropping a plug whose firmware says something unexpected.
 */
export function isSocket(model) {
  return !/^IRD/i.test(String(model ?? ''));
}
