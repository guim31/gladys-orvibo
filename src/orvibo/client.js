// -----------------------------------------------------------------------------
// The three exchanges the integration has with a plug, over the shared UDP
// transport: identify an address (unicast discovery), subscribe (which reads
// the power state and renews the right to command it), and switch.
// -----------------------------------------------------------------------------

import {
  COMMANDS,
  controlRequest,
  discoverRequest,
  isSocket,
  subscribeRequest,
} from './protocol.js';
import { OrviboError } from './transport.js';

/**
 * Asks one address who it is (the discovery request, sent to it alone).
 * @returns {Promise<{ mac: string, model: string, on: boolean }>}
 */
export async function identify(transport, { host, port }) {
  const { frame } = await transport.request(
    host,
    port,
    discoverRequest(),
    ({ frame: answer, address, port: from }) =>
      answer.command === COMMANDS.DISCOVER && address === host && from === port,
  );
  if (!isSocket(frame.model)) {
    throw new OrviboError(`${host}: not an Orvibo socket (${frame.model})`, 'notSocket');
  }
  return { mac: frame.mac, model: frame.model, on: frame.on };
}

/**
 * Subscribes to a plug; resolves its power state.
 * @param {{ host: string, port: number, mac: string }} plug
 */
export async function subscribe(transport, plug) {
  const { frame } = await transport.request(
    plug.host,
    plug.port,
    subscribeRequest(plug.mac),
    ({ frame: answer }) => answer.command === COMMANDS.SUBSCRIBE && answer.mac === plug.mac,
  );
  return frame.on;
}

/**
 * Switches a plug (subscribed beforehand); resolves once it confirms the
 * requested state.
 */
export async function control(transport, plug, on) {
  await transport.request(
    plug.host,
    plug.port,
    controlRequest(plug.mac, on),
    ({ frame: answer }) =>
      answer.command === COMMANDS.STATE && answer.mac === plug.mac && answer.on === on,
  );
  return on;
}
