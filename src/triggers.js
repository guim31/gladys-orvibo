// -----------------------------------------------------------------------------
// Scene triggers: a plug stops answering, or answers again.
//
// Gladys does not know whether a plug is reachable: an unplugged S20 keeps its
// last state forever. The hub reads every added plug at the configured
// interval: no answer for the grace period (90 seconds, or three intervals
// when longer) makes it unreachable, the first answer after that makes it
// reachable again. Nothing fires on the first verdict after a start: a plug
// already unplugged when the integration starts is a state, not a change.
// -----------------------------------------------------------------------------

export const TRIGGERS = {
  OFFLINE: 'device_offline',
  ONLINE: 'device_online',
};
