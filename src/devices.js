// -----------------------------------------------------------------------------
// The Gladys device of an Orvibo S20 plug: one switch/binary feature (on/off).
// The S20 measures nothing else (no power, no energy, no signal over the
// local protocol): no other feature.
//
// The devices are published with should_poll: false: the hub reads them
// itself at the configured interval (see src/hub.js and CLAUDE.md, 5.2.0 trap).
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as CAT,
  DEVICE_FEATURE_TYPES as TYPE,
} from '@gladysassistant/integration-sdk';
import { formatMac } from './orvibo/protocol.js';

export const DEVICE_TYPE = 'orvibo';

export const FEATURES = {
  POWER: 'power',
};

// Feature names, frozen at creation in Gladys: one table per language.
export const NAMES = {
  en: { [FEATURES.POWER]: 'On/off' },
  fr: { [FEATURES.POWER]: 'Marche/arrêt' },
  de: { [FEATURES.POWER]: 'Ein/Aus' },
  es: { [FEATURES.POWER]: 'Encendido/apagado' },
};

// Default device name; the end of the MAC address tells two plugs apart.
export const DEVICE_NAMES = {
  en: { plug: 'Orvibo plug' },
  fr: { plug: 'Prise Orvibo' },
  de: { plug: 'Orvibo-Steckdose' },
  es: { plug: 'Enchufe Orvibo' },
};

export const MODEL = 'S20';

/**
 * @param {object} gladys GladysIntegration (for externalIds)
 * @param {{ mac: string, model: string|null, host: string, port: number }} record
 * @param {string} language feature names
 */
export function buildDevice(gladys, record, language) {
  const ids = gladys.externalIds(DEVICE_TYPE, record.mac);
  const params = [
    { name: 'IP_ADDRESS', value: record.host },
    { name: 'PORT', value: String(record.port) },
    { name: 'MAC', value: formatMac(record.mac) },
  ];
  if (record.model) {
    params.push({ name: 'IDENTIFIER', value: record.model });
  }
  return {
    name: `${DEVICE_NAMES[language].plug} ${formatMac(record.mac).slice(-5)}`,
    external_id: ids.device,
    model: MODEL,
    should_poll: false,
    params,
    features: [
      {
        name: NAMES[language][FEATURES.POWER],
        external_id: ids.feature(FEATURES.POWER),
        category: CAT.SWITCH,
        type: TYPE.SWITCH.BINARY,
        read_only: false,
        has_feedback: true,
        keep_history: true,
        min: 0,
        max: 1,
      },
    ],
  };
}

/** The feature states of a plug, from what the hub knows of it. */
export function statesOf(gladys, record) {
  if (record.on === null || record.on === undefined) {
    return [];
  }
  return [
    {
      device_feature_external_id: gladys
        .externalIds(DEVICE_TYPE, record.mac)
        .feature(FEATURES.POWER),
      state: record.on ? 1 : 0,
    },
  ];
}

/** The feature key of a feature external id (`…:power` -> `power`). */
export function featureKeyOf(externalId) {
  const key = String(externalId ?? '')
    .split(':')
    .pop();
  return Object.values(FEATURES).includes(key) ? key : null;
}
