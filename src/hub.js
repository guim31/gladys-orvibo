// -----------------------------------------------------------------------------
// The Orvibo hub: finds the plugs (broadcast through the core, typed
// addresses, known addresses), publishes them, reads the plugs added in
// Gladys at the configured interval (a subscription returns the power state),
// takes the state changes a plug reports on its own, sends the commands, and
// watches whether each plug answers.
//
// Everything time-related goes through `now` and the `timers` switch, so the
// tests drive the hub without waiting.
// -----------------------------------------------------------------------------

import { createLogger, DEVICE_TRANSPORTS } from '@gladysassistant/integration-sdk';
import { addressOf } from './config.js';
import { buildDevice, DEVICE_TYPE, FEATURES, featureKeyOf, statesOf } from './devices.js';
import { mapLimit, parseScanReplies, SCAN_TIMEOUT_SECONDS } from './discovery.js';
import { control, identify, subscribe } from './orvibo/client.js';
import { COMMANDS, discoverRequest, normalizeMac, ORVIBO_PORT } from './orvibo/protocol.js';
import { UdpTransport } from './orvibo/transport.js';
import { ACTION_TEXT, ActionFailure, CONNECTION_TEXT, failureOf } from './texts.js';
import { TRIGGERS } from './triggers.js';

export const WIDGET_KEY = 'devices_overview';

export const HUB_TIMINGS = {
  // The hub's clock: readings and reachability.
  tickMs: 1000,
  // No answer for this long (or three refresh intervals, when longer): the
  // plug is unreachable.
  offlineGraceMs: 90 * 1000,
  // A subscription older than this is renewed before a command
  // (python-orvibo; the plug forgets it after a few minutes).
  subscriptionMs: 60 * 1000,
  // While a plug is unreachable, look for a new address this often.
  rescanMs: 10 * 60 * 1000,
  // Until a search has succeeded, search again this often.
  retrySearchMs: 30 * 1000,
  // An unchanged state is published again this often (Gladys shows "no
  // recent value" past 48 hours).
  heartbeatMs: 6 * 60 * 60 * 1000,
};

const READ_CONCURRENCY = 4;

export class OrviboHub {
  /**
   * @param {object} options
   * @param {object} options.gladys GladysIntegration (or the SDK's fake)
   * @param {boolean} [options.timers] run the hub's clock (off in most tests)
   * @param {object} [options.timings] overrides of HUB_TIMINGS
   * @param {object} [options.transport] options of the UDP transport (bindPort, timings)
   * @param {() => number} [options.now] clock
   * @param {object} [options.logger]
   */
  constructor({ gladys, timers = true, timings = {}, transport = {}, now, logger }) {
    this.gladys = gladys;
    this.useTimers = timers;
    this.timings = { ...HUB_TIMINGS, ...timings };
    this.now = now ?? (() => Date.now());
    this.log = logger ?? createLogger({ name: 'orvibo' });
    this.transport = new UdpTransport(transport);
    this.transport.on('frame', (message) => this.#onFrame(message));
    this.transport.on('fallback', () =>
      this.log.warn('UDP port 10000 is taken: answers from the plugs may not come back'),
    );
    this.transport.on('socketError', (err) => this.log.debug(`UDP: ${err.message}`));
    this.config = null;
    /** @type {Map<string, object>} MAC -> record */
    this.records = new Map();
    this.timer = null;
    this.ticking = null;
    this.discovering = null;
    this.pendingDiscovery = null;
    this.lastScan = 0;
    this.lastSummary = null;
    this.connectionKey = null;
    this.startedAt = this.now();
    this.stopped = false;
  }

  // --- Lifecycle -------------------------------------------------------------

  async start(config) {
    this.config = config;
    this.startedAt = this.now();
    this.log.info('Starting');
    await this.transport.open();
    // The clock first: a failed first search must not leave the hub without
    // readings and reachability for good.
    this.#armClock();
    await this.discover();
  }

  #armClock() {
    if (this.useTimers && !this.timer && !this.stopped) {
      this.timer = setInterval(() => {
        this.tick().catch((err) => this.log.error('Clock failed', err));
      }, this.timings.tickMs);
    }
  }

  /** Gladys reconnected: it may have lost states, publish everything again. */
  async resync(config) {
    this.config = config;
    this.gladys.forgetPublishedStates();
    this.connectionKey = null;
    this.#armClock();
    await this.discover();
    await Promise.all([...this.records.values()].map((record) => this.publish(record)));
    await this.#publishTransports();
  }

  async reconfigure(config) {
    this.config = config;
    await this.discover();
  }

  async stop() {
    this.stopped = true;
    clearInterval(this.timer);
    this.timer = null;
    await Promise.allSettled([this.ticking, this.discovering, this.pendingDiscovery]);
    await this.transport.close();
  }

  get refreshMs() {
    return this.config.refreshSeconds * 1000;
  }

  get offlineGraceMs() {
    return Math.max(this.timings.offlineGraceMs, 3 * this.refreshMs);
  }

  // --- Discovery -------------------------------------------------------------

  /** Search, publish; one search at a time. Resolves the summary. */
  async discover() {
    if (this.discovering) {
      // The running search may have read the previous settings (a Search
      // pressed right after saving new addresses): one more after it, shared
      // by every caller meanwhile.
      this.pendingDiscovery ??= this.discovering
        .catch(() => {})
        .then(() => {
          this.pendingDiscovery = null;
          return this.stopped ? this.lastSummary : this.discover();
        });
      return this.pendingDiscovery;
    }
    this.discovering = this.#discover()
      .catch((err) => {
        // The caller may show its own status (INIT_FAILED): send ours again next time.
        this.connectionKey = null;
        throw err;
      })
      .finally(() => {
        this.discovering = null;
      });
    return this.discovering;
  }

  async #scan() {
    if (!this.config.autoDiscovery) {
      return { scan: 'disabled', found: [] };
    }
    this.lastScan = this.now();
    try {
      const replies = await this.gladys.scanNetwork('udp-active-broadcast', {
        port: ORVIBO_PORT,
        payload: discoverRequest(),
        timeoutSeconds: SCAN_TIMEOUT_SECONDS,
      });
      return { scan: 'ok', found: parseScanReplies(replies) };
    } catch (err) {
      const busy = err?.status === 429;
      this.log.debug(`Broadcast discovery unavailable: ${err?.message ?? err}`);
      return { scan: busy ? 'busy' : 'unavailable', found: [] };
    }
  }

  async #discover() {
    const { scan, found } = await this.#scan();

    // Every plug to read, once per MAC: announced, typed, known. A typed
    // address without MAC is asked who it is first.
    const candidates = new Map();
    const add = (entry, { announced = false } = {}) => {
      const known = candidates.get(entry.mac);
      // An announced address wins: it is where the plug answered just now.
      if (!known || (announced && !known.announced)) {
        candidates.set(entry.mac, { ...entry, announced });
      }
    };
    for (const entry of found) {
      add(entry, { announced: true });
    }
    const unidentified = [];
    const typed = this.config.hosts.filter((entry) => !entry.mac);
    const identified = await mapLimit(typed, READ_CONCURRENCY, (entry) =>
      identify(this.transport, entry),
    );
    identified.forEach(({ value, error }, index) => {
      const entry = typed[index];
      if (value) {
        add({ ...entry, mac: value.mac, model: value.model }, { announced: true });
      } else {
        unidentified.push(addressOf(entry));
        this.log.debug(`${addressOf(entry)}: ${error?.message}`);
      }
    });
    for (const entry of this.config.hosts.filter((host) => host.mac)) {
      add(entry);
    }
    // The hub's own records first: the address a device was added with may
    // be stale (DHCP), the hub knows where the plug answered last.
    for (const record of [...this.records.values(), ...this.#createdRecordsFromGladys()]) {
      add({ mac: record.mac, model: record.model, host: record.host, port: record.port });
    }

    const entries = [...candidates.values()];
    const readings = await mapLimit(entries, READ_CONCURRENCY, (entry) =>
      subscribe(this.transport, entry),
    );
    readings.forEach(({ value, error }, index) => {
      const entry = entries[index];
      const record = this.#upsert(entry);
      if (error) {
        this.log.debug(`${addressOf(entry)}: ${error.message}`);
        record.reachable = false;
        return;
      }
      record.reachable = true;
      record.lastSubscribed = this.now();
      record.lastRead = this.now();
      record.on = value;
      this.#contact(record);
    });

    const devices = [...this.records.values()].map((record) =>
      buildDevice(this.gladys, record, this.config.language),
    );
    await this.gladys.publishDiscoveredDevices(devices);
    await Promise.all(this.createdRecords().map((record) => this.publish(record)));
    await this.#updateConnectionStatus();

    this.lastSummary = {
      devices: [...this.records.values()].map((record) => ({
        name: this.displayName(record),
        address: addressOf(record),
        reachable: Boolean(record.reachable),
      })),
      unidentified,
      scan,
      invalidHosts: this.config.invalidHosts,
    };
    return this.lastSummary;
  }

  /** The plugs added in Gladys, as records (address from their params). */
  #createdRecordsFromGladys() {
    const prefix = this.gladys.externalId(`${DEVICE_TYPE}:`);
    const records = [];
    for (const device of this.gladys.devices ?? []) {
      if (!device?.external_id?.startsWith(prefix)) {
        continue;
      }
      const mac = normalizeMac(device.external_id.slice(prefix.length));
      const param = (name) => device.params?.find((entry) => entry.name === name)?.value;
      const host = param('IP_ADDRESS');
      const port = Number(param('PORT')) || ORVIBO_PORT;
      if (mac && host) {
        records.push({ mac, model: param('IDENTIFIER') ?? null, host, port });
      }
    }
    return records;
  }

  #upsert({ mac, model, host, port }) {
    let record = this.records.get(mac);
    if (!record) {
      record = {
        mac,
        model: model ?? null,
        host,
        port,
        on: null,
        online: null,
        reachable: false,
        lastContact: 0,
        lastRead: 0,
        lastSubscribed: 0,
        since: this.now(),
      };
      this.records.set(mac, record);
    }
    record.model = model ?? record.model;
    if (record.host !== host || record.port !== port) {
      if (record.online !== null) {
        this.log.info(`${this.displayName(record)} moved to ${addressOf({ host, port })}`);
      }
      record.host = host;
      record.port = port;
      record.lastSubscribed = 0;
    }
    return record;
  }

  // --- Plugs added in Gladys -------------------------------------------------

  externalIdOf(record) {
    return this.gladys.externalIds(DEVICE_TYPE, record.mac).device;
  }

  /** The device of Gladys for a record, or undefined when not added. */
  gladysDevice(record) {
    const externalId = this.externalIdOf(record);
    return (this.gladys.devices ?? []).find((device) => device.external_id === externalId);
  }

  isCreated(record) {
    return this.gladysDevice(record) !== undefined;
  }

  /** The name the user sees: the one given in Gladys, else the default one. */
  displayName(record) {
    return (
      this.gladysDevice(record)?.name ?? buildDevice(this.gladys, record, this.config.language).name
    );
  }

  /** The added plugs. */
  createdRecords() {
    return [...this.records.values()].filter((record) => this.isCreated(record));
  }

  /** The record behind a device external id; throws the user-facing error. */
  resolve(externalId) {
    const record = [...this.records.values()].find(
      (entry) => this.externalIdOf(entry) === externalId,
    );
    if (!record) {
      throw new ActionFailure(ACTION_TEXT.unknownDevice);
    }
    return record;
  }

  /** Records for the plugs added in Gladys the hub does not know yet. */
  #adoptCreated() {
    for (const entry of this.#createdRecordsFromGladys()) {
      if (!this.records.has(entry.mac)) {
        this.#upsert(entry);
      }
    }
  }

  async onDeviceCreated() {
    this.#adoptCreated();
    await Promise.all(this.createdRecords().map((record) => this.publish(record)));
    await this.#publishTransports();
    await this.#updateConnectionStatus();
    this.gladys.requestWidgetRefresh(WIDGET_KEY);
  }

  async onDeviceChanged() {
    this.#adoptCreated();
    await this.#updateConnectionStatus();
    this.gladys.requestWidgetRefresh(WIDGET_KEY);
  }

  // --- States ----------------------------------------------------------------

  /** A frame from a plug: its answers and its own reports carry the state. */
  #onFrame({ frame }) {
    if (frame.command !== COMMANDS.SUBSCRIBE && frame.command !== COMMANDS.STATE) {
      return;
    }
    const record = this.records.get(frame.mac);
    if (!record || this.stopped) {
      return;
    }
    this.#onValue(record, frame.on).catch((err) => this.log.error('State not published', err));
  }

  async #onValue(record, on) {
    record.on = on;
    this.#contact(record);
    await this.publish(record);
  }

  /** Publishes the changed states of an added plug. */
  async publish(record) {
    if (!this.isCreated(record)) {
      return;
    }
    const states = statesOf(this.gladys, record);
    if (states.length === 0) {
      return;
    }
    const result = await this.gladys.publishChangedStates(states, {
      heartbeat: this.timings.heartbeatMs,
    });
    if (result?.count > 0) {
      this.gladys.requestWidgetRefresh(WIDGET_KEY);
    }
  }

  /** Reads the state (a subscription, which also renews it). */
  async refresh(record) {
    record.lastRead = this.now();
    try {
      const on = await subscribe(this.transport, record);
      record.lastSubscribed = this.now();
      await this.#onValue(record, on);
      return true;
    } catch (err) {
      this.log.debug(`${this.displayName(record)}: ${err.message}`);
      return false;
    }
  }

  // --- Reachability ----------------------------------------------------------

  #contact(record) {
    record.lastContact = this.now();
    record.reachable = true;
    if (record.online !== true) {
      this.#setOnline(record, true);
    }
  }

  #setOnline(record, online) {
    const previous = record.online;
    record.online = online;
    if (!online) {
      record.reachable = false;
    }
    if (!this.isCreated(record)) {
      return;
    }
    const name = this.displayName(record);
    if (online && previous === false) {
      this.log.info(`${name} answers again`);
    } else if (!online) {
      this.log.info(`${name} does not answer`);
    }
    // Fire only on a change seen after the first verdict (see src/triggers.js).
    if (previous !== null) {
      this.gladys
        .publishSceneEvent(online ? TRIGGERS.ONLINE : TRIGGERS.OFFLINE, {
          device: this.externalIdOf(record),
          name,
        })
        .catch((err) => this.log.warn(`Scene trigger not sent: ${err.message}`));
    }
    this.#publishTransports().catch((err) => this.log.debug(`Transports: ${err.message}`));
    this.#updateConnectionStatus().catch((err) => this.log.debug(`Status: ${err.message}`));
    this.gladys.requestWidgetRefresh(WIDGET_KEY);
  }

  async #publishTransports() {
    const entries = this.createdRecords()
      .filter((record) => record.online !== null)
      .map((record) => ({
        external_id: this.externalIdOf(record),
        transport: record.online ? DEVICE_TRANSPORTS.LOCAL : DEVICE_TRANSPORTS.UNREACHABLE,
      }));
    if (entries.length > 0) {
      await this.gladys.publishTransports(entries);
    }
  }

  async #updateConnectionStatus() {
    const created = this.createdRecords();
    let status = { connected: true };
    if (this.records.size === 0) {
      status = { connected: false, message: CONNECTION_TEXT.noDevice };
    } else if (created.length > 0 && created.every((record) => record.online === false)) {
      status = { connected: false, message: CONNECTION_TEXT.noAnswer };
    }
    const key = JSON.stringify(status);
    if (key === this.connectionKey) {
      return;
    }
    this.connectionKey = key;
    await this.gladys.setConnectionStatus(status.connected, status.message);
  }

  /** One beat of the hub's clock. */
  async tick() {
    if (this.ticking) {
      return this.ticking;
    }
    this.ticking = this.#tick().finally(() => {
      this.ticking = null;
    });
    return this.ticking;
  }

  async #tick() {
    if (this.stopped) {
      return;
    }
    const created = this.createdRecords();
    await mapLimit(created, READ_CONCURRENCY, async (record) => {
      let read = null;
      if (this.now() - record.lastRead >= this.refreshMs) {
        read = await this.refresh(record);
      }
      const last = Math.max(record.lastContact, record.since, this.startedAt);
      if (this.now() - last > this.offlineGraceMs && record.online !== false) {
        // Silent for the grace period: one reading decides.
        if (read === null) {
          read = await this.refresh(record);
        }
        if (!read) {
          this.#setOnline(record, false);
        }
      }
    });
    // No search has succeeded yet: no published plug.
    if (this.lastSummary === null) {
      if (this.now() - this.lastScan >= this.timings.retrySearchMs) {
        this.lastScan = this.now();
        // Logged once by the first failure: the retries stay in debug.
        await this.discover().catch((err) => this.log.debug(`Search failed: ${err.message}`));
      }
      return;
    }
    // A plug that stopped answering may have a new address (DHCP).
    if (
      this.config.autoDiscovery &&
      created.some((record) => record.online === false) &&
      this.now() - this.lastScan >= this.timings.rescanMs
    ) {
      await this.discover().catch((err) => this.log.debug(`Search failed: ${err.message}`));
    }
  }

  // --- Commands --------------------------------------------------------------

  /** Switches a plug; resolves the new state. Throws the user-facing error. */
  async switchTo(record, on) {
    try {
      if (this.now() - record.lastSubscribed > this.timings.subscriptionMs) {
        await subscribe(this.transport, record);
        record.lastSubscribed = this.now();
      }
      await control(this.transport, record, on);
    } catch (err) {
      this.log.warn(`${this.displayName(record)}: command not applied (${err.message})`);
      throw failureOf(err);
    }
    await this.#onValue(record, on);
    return on;
  }

  /** onSetValue: on/off. */
  async setValue(device, feature, value) {
    const record = this.resolve(device?.external_id);
    if (featureKeyOf(feature?.external_id) !== FEATURES.POWER) {
      throw new ActionFailure(ACTION_TEXT.failed);
    }
    const on = Number(value) > 0;
    this.log.info(`${this.displayName(record)}: turn ${on ? 'on' : 'off'}`);
    await this.switchTo(record, on);
  }

  /** Scene action: invert the plug, from its state read now; resolves whether it is on. */
  async toggle(externalId) {
    const record = this.resolve(externalId);
    let current;
    try {
      current = await subscribe(this.transport, record);
      record.lastSubscribed = this.now();
    } catch (err) {
      throw failureOf(err);
    }
    this.log.info(`${this.displayName(record)}: toggled ${current ? 'off' : 'on'}`);
    return this.switchTo(record, !current);
  }

  /** Widget button: turn off the given added plugs; resolves how many. */
  async allOff(records) {
    if (records.length === 0) {
      throw new ActionFailure(ACTION_TEXT.noDevice);
    }
    this.log.info(`Turning off ${records.length} plug(s)`);
    const results = await Promise.allSettled(records.map((record) => this.switchTo(record, false)));
    const done = results.filter((result) => result.status === 'fulfilled').length;
    if (done === 0) {
      throw new ActionFailure(ACTION_TEXT.noneOff);
    }
    return { done, total: records.length };
  }
}
