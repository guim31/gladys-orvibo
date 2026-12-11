// -----------------------------------------------------------------------------
// Scene action handlers (manifest `scene_actions`, Gladys 5.1+).
//
// Turning a plug on or off is already a core scene action on its feature;
// `toggle` adds what the core cannot do: invert the plug, whatever it is now
// (read from the plug itself), and say whether it is on afterwards.
// -----------------------------------------------------------------------------

import { ACTION_TEXT, ActionFailure } from './texts.js';

export const SCENE_ACTIONS = {
  async toggle(hub, { fields }) {
    if (!fields.device) {
      throw new ActionFailure(ACTION_TEXT.unknownDevice);
    }
    return { on: await hub.toggle(fields.device) };
  },
};
