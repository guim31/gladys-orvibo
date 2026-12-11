// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`, Gladys 5.1+): every Orvibo plug at a
// glance, with its state (on, off, not answering), and an "All off" button
// (leaving home, bedtime). The status list shows the names given in Gladys;
// the button can be hidden in the widget settings.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { WIDGET_KEY } from './hub.js';

export const MAX_ROWS = 10;
export const ALL_OFF = 'all_off';

export const TEXT = {
  on: { en: 'On', fr: 'Allumée', de: 'An', es: 'Encendido' },
  off: { en: 'Off', fr: 'Éteinte', de: 'Aus', es: 'Apagado' },
  unknown: { en: 'Unknown', fr: 'Inconnue', de: 'Unbekannt', es: 'Desconocido' },
  offline: { en: 'Not answering', fr: 'Ne répond pas', de: 'Antwortet nicht', es: 'No responde' },
  allOff: { en: 'All off', fr: 'Tout éteindre', de: 'Alles aus', es: 'Apagar todo' },
  empty: {
    en: 'No Orvibo plug added yet: add them from the Discovery tab of the integration.',
    fr: "Aucune prise Orvibo ajoutée : ajoutez-les depuis l'onglet Découverte de l'intégration.",
    de: 'Noch keine Orvibo-Steckdose hinzugefügt: Füge sie im Tab „Entdecken“ der Integration hinzu.',
    es: 'Ningún enchufe Orvibo añadido: añádalos desde la pestaña Descubrir de la integración.',
  },
  turnedOff: {
    en: (done, total) => `${done} of ${total} plug(s) turned off.`,
    fr: (done, total) => `${done} prise(s) sur ${total} éteinte(s).`,
    de: (done, total) => `${done} von ${total} Steckdose(n) ausgeschaltet.`,
    es: (done, total) => `${done} de ${total} enchufe(s) apagado(s).`,
  },
};

const pick = (text, language) => text[language] ?? text.en;

/** The plugs a widget instance shows: the chosen ones, or every added one. */
export function selectedRecords(hub, settings = {}) {
  const records = hub.createdRecords();
  const chosen = Array.isArray(settings.devices) ? settings.devices : [];
  if (chosen.length === 0) {
    return records;
  }
  return records.filter((record) => chosen.includes(hub.externalIdOf(record)));
}

function row(hub, record, language) {
  let value = pick(TEXT.unknown, language);
  let color = WIDGET_COLORS.NEUTRAL;
  let icon = 'power';
  if (record.online === false) {
    value = pick(TEXT.offline, language);
    color = WIDGET_COLORS.DANGER;
    icon = 'wifi-off';
  } else if (record.on === true) {
    value = pick(TEXT.on, language);
    color = WIDGET_COLORS.SUCCESS;
  } else if (record.on === false) {
    value = pick(TEXT.off, language);
  }
  return { label: hub.displayName(record).slice(0, 40), value, color, icon };
}

export const WIDGETS = {
  [WIDGET_KEY]: {
    async get(hub, { settings = {}, language = 'en' } = {}) {
      const records = selectedRecords(hub, settings);
      if (records.length === 0) {
        return {
          ttl_seconds: 300,
          components: [{ type: 'text', variant: 'body', text: pick(TEXT.empty, language) }],
        };
      }
      const components = [
        {
          type: 'status',
          items: records.slice(0, MAX_ROWS).map((record) => row(hub, record, language)),
        },
      ];
      if (settings.show_all_off !== false) {
        components.push({
          type: 'button',
          label: pick(TEXT.allOff, language),
          icon: 'power',
          style: 'secondary',
          action: { key: ALL_OFF, confirm: true },
        });
      }
      return { ttl_seconds: 60, components };
    },

    async action(hub, actionKey, _params, { settings = {} } = {}) {
      if (actionKey !== ALL_OFF) {
        return undefined;
      }
      // Only the plugs the widget shows: never one the user cannot see.
      const shown = selectedRecords(hub, settings).slice(0, MAX_ROWS);
      const { done, total } = await hub.allOff(shown);
      return Object.fromEntries(
        Object.entries(TEXT.turnedOff).map(([lang, render]) => [lang, render(done, total)]),
      );
    },
  },
};
