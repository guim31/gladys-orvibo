// -----------------------------------------------------------------------------
// Texts the integration sends to Gladys outside the widget (src/widgets.js):
// connection status, the report of the Search action, the errors of the
// commands and actions. Four languages, the four of the Gladys interface;
// German says "du", Spanish "usted". test/i18n.test.js checks every table.
//
// Gladys shows in green what a handler returns and in red what it throws:
// every failure throws an ActionFailure carrying the four languages.
// -----------------------------------------------------------------------------

export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}

export const INIT_FAILED = {
  en: 'Initialization failed, check the integration logs.',
  fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
  de: 'Initialisierung fehlgeschlagen, sieh dir die Protokolle der Integration an.',
  es: 'La inicialización ha fallado, consulte los registros de la integración.',
};

// Shown by Gladys under the integration name when it is not connected.
export const CONNECTION_TEXT = {
  noDevice: {
    en: 'No Orvibo plug found. Check that it is on the same network as Gladys, or enter its IP address.',
    fr: "Aucune prise Orvibo trouvée. Vérifiez qu'elle est sur le même réseau que Gladys, ou saisissez son adresse IP.",
    de: 'Keine Orvibo-Steckdose gefunden. Prüfe, ob sie im selben Netzwerk wie Gladys ist, oder gib ihre IP-Adresse ein.',
    es: 'No se ha encontrado ningún enchufe Orvibo. Compruebe que está en la misma red que Gladys o introduzca su dirección IP.',
  },
  noAnswer: {
    en: 'No Orvibo plug answers.',
    fr: 'Aucune prise Orvibo ne répond.',
    de: 'Keine Orvibo-Steckdose antwortet.',
    es: 'Ningún enchufe Orvibo responde.',
  },
};

// Errors of the commands, scene actions and widget buttons.
export const ACTION_TEXT = {
  unknownDevice: {
    en: 'Unknown Orvibo plug: run a search, then add it in Gladys.',
    fr: 'Prise Orvibo inconnue : lancez une recherche, puis ajoutez-la dans Gladys.',
    de: 'Unbekannte Orvibo-Steckdose: Starte eine Suche und füge sie dann in Gladys hinzu.',
    es: 'Enchufe Orvibo desconocido: inicie una búsqueda y luego añádalo en Gladys.',
  },
  unreachable: {
    en: 'The plug does not answer: check that it is plugged in and on the Wi-Fi.',
    fr: "La prise ne répond pas : vérifiez qu'elle est branchée et connectée au Wi-Fi.",
    de: 'Die Steckdose antwortet nicht: Prüfe, ob sie eingesteckt und im WLAN ist.',
    es: 'El enchufe no responde: compruebe que está enchufado y conectado al Wi-Fi.',
  },
  failed: {
    en: 'The plug did not accept the command.',
    fr: "La prise n'a pas accepté la commande.",
    de: 'Die Steckdose hat den Befehl nicht angenommen.',
    es: 'El enchufe no ha aceptado la orden.',
  },
  noDevice: {
    en: 'No Orvibo plug added in Gladys.',
    fr: 'Aucune prise Orvibo ajoutée dans Gladys.',
    de: 'Keine Orvibo-Steckdose in Gladys hinzugefügt.',
    es: 'Ningún enchufe Orvibo añadido en Gladys.',
  },
  noneOff: {
    en: 'No plug could be switched off.',
    fr: "Aucune prise n'a pu être éteinte.",
    de: 'Keine Steckdose konnte ausgeschaltet werden.',
    es: 'No se ha podido apagar ningún enchufe.',
  },
  noneFound: {
    en: 'No Orvibo plug found: check that it is on the same network as Gladys, or enter its IP address.',
    fr: "Aucune prise Orvibo trouvée : vérifiez qu'elle est sur le même réseau que Gladys, ou saisissez son adresse IP.",
    de: 'Keine Orvibo-Steckdose gefunden: Prüfe, ob sie im selben Netzwerk wie Gladys ist, oder gib ihre IP-Adresse ein.',
    es: 'No se ha encontrado ningún enchufe Orvibo: compruebe que está en la misma red que Gladys o introduzca su dirección IP.',
  },
};

/** The error a transport error becomes for the user. */
export function failureOf(err) {
  if (err instanceof ActionFailure) {
    return err;
  }
  if (err?.code === 'unreachable') {
    return new ActionFailure(ACTION_TEXT.unreachable);
  }
  return new ActionFailure(ACTION_TEXT.failed);
}

const MAX_LISTED = 8;

// The pieces of the Search report, one table per language.
export const SEARCH_TEXT = {
  en: {
    count: (total, reachable) => `${total} plug(s), ${reachable} answering:`,
    unreachable: 'not answering',
    unidentified: (list) => `Not answering: ${list}.`,
    unavailable:
      'Automatic discovery through Gladys is unavailable: enter the IP addresses of the plugs.',
    busy: 'A search has just run: automatic discovery is available again in 10 seconds.',
    disabled: 'Automatic discovery is turned off in the configuration.',
    ignored: (list) => `Ignored addresses: ${list}.`,
  },
  fr: {
    count: (total, reachable) => `${total} prise(s), ${reachable} répond(ent) :`,
    unreachable: 'ne répond pas',
    unidentified: (list) => `Sans réponse : ${list}.`,
    unavailable:
      'La découverte automatique par Gladys est indisponible : saisissez les adresses IP des prises.',
    busy: 'Une recherche vient de tourner : la découverte automatique est de nouveau possible dans 10 secondes.',
    disabled: 'La découverte automatique est désactivée dans la configuration.',
    ignored: (list) => `Adresses ignorées : ${list}.`,
  },
  de: {
    count: (total, reachable) => `${total} Steckdose(n), ${reachable} antworten:`,
    unreachable: 'antwortet nicht',
    unidentified: (list) => `Keine Antwort: ${list}.`,
    unavailable:
      'Die automatische Erkennung über Gladys ist nicht verfügbar: Gib die IP-Adressen der Steckdosen ein.',
    busy: 'Gerade lief eine Suche: Die automatische Erkennung ist in 10 Sekunden wieder möglich.',
    disabled: 'Die automatische Erkennung ist in der Konfiguration ausgeschaltet.',
    ignored: (list) => `Ignorierte Adressen: ${list}.`,
  },
  es: {
    count: (total, reachable) => `${total} enchufe(s), ${reachable} responde(n):`,
    unreachable: 'no responde',
    unidentified: (list) => `Sin respuesta: ${list}.`,
    unavailable:
      'El descubrimiento automático a través de Gladys no está disponible: introduzca las direcciones IP de los enchufes.',
    busy: 'Acaba de realizarse una búsqueda: el descubrimiento automático vuelve a estar disponible en 10 segundos.',
    disabled: 'El descubrimiento automático está desactivado en la configuración.',
    ignored: (list) => `Direcciones ignoradas: ${list}.`,
  },
};

const list = (items) =>
  items.length > MAX_LISTED ? `${items.slice(0, MAX_LISTED).join(', ')}, …` : items.join(', ');

/**
 * The Search report, in the four languages. A search that finds nothing at
 * all is a failure: it throws (red), with the hints.
 * @param {{ devices: Array<{ name, reachable }>, unidentified: string[],
 *   scan: 'ok'|'unavailable'|'busy'|'disabled', invalidHosts: string[] }} summary
 */
export function searchMessage(summary) {
  const message = {};
  for (const [lang, text] of Object.entries(SEARCH_TEXT)) {
    const parts = [];
    if (summary.devices.length === 0) {
      parts.push(ACTION_TEXT.noneFound[lang]);
    } else {
      const reachable = summary.devices.filter((device) => device.reachable).length;
      const lines = summary.devices
        .slice(0, MAX_LISTED)
        .map((device) => (device.reachable ? device.name : `${device.name} (${text.unreachable})`));
      const more = summary.devices.length > MAX_LISTED ? ', …' : '';
      parts.push(`${text.count(summary.devices.length, reachable)} ${lines.join(', ')}${more}.`);
    }
    if (summary.unidentified.length > 0) {
      parts.push(text.unidentified(list(summary.unidentified)));
    }
    if (summary.scan === 'unavailable' || summary.scan === 'busy' || summary.scan === 'disabled') {
      parts.push(text[summary.scan]);
    }
    if (summary.invalidHosts.length > 0) {
      parts.push(text.ignored(list(summary.invalidHosts)));
    }
    message[lang] = parts.join(' ');
  }
  // Nothing found, or nothing answering: a failure (red), with the hints.
  if (summary.devices.every((device) => !device.reachable)) {
    throw new ActionFailure(message);
  }
  return message;
}
