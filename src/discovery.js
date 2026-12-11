// -----------------------------------------------------------------------------
// Automatic discovery through the Gladys core. The plugs only answer a
// discovery request, in unicast towards whoever sent it, and a broadcast sent
// from the integration container never leaves its bridge network: the core
// (host network) broadcasts the request the integration forges and relays
// the raw answers (manifest `network_discovery`, type udp-active-broadcast,
// Gladys 5.2+).
// -----------------------------------------------------------------------------

import { isSocket, ORVIBO_PORT, parseFrame, COMMANDS } from './orvibo/protocol.js';

export const SCAN_TIMEOUT_SECONDS = 3;

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/**
 * Plugs that answered the broadcast, one per MAC:
 * `[{ mac, model, on, host, port }]`.
 * @param {Array} replies raw results `[{ source_ip, source_port, payload_base64 }]`
 */
export function parseScanReplies(replies) {
  const found = new Map();
  for (const reply of Array.isArray(replies) ? replies : []) {
    if (!reply || typeof reply !== 'object' || !IPV4.test(String(reply.source_ip ?? ''))) {
      continue;
    }
    let frame;
    try {
      frame = parseFrame(Buffer.from(String(reply.payload_base64 ?? ''), 'base64'));
    } catch {
      frame = null;
    }
    if (!frame || frame.command !== COMMANDS.DISCOVER || !isSocket(frame.model)) {
      continue;
    }
    const port =
      Number.isInteger(reply.source_port) && reply.source_port > 0 && reply.source_port < 65536
        ? reply.source_port
        : ORVIBO_PORT;
    found.set(frame.mac, {
      mac: frame.mac,
      model: frame.model,
      on: frame.on,
      host: reply.source_ip,
      port,
    });
  }
  return [...found.values()];
}

/**
 * Run `task` on every item, `limit` at a time; resolves with the results in
 * order (`{ value }` or `{ error }`).
 */
export async function mapLimit(items, limit, task) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      try {
        results[index] = { value: await task(items[index]) };
      } catch (error) {
        results[index] = { error };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
