# Orvibo

Schalte die WLAN-Steckdosen **Orvibo S20** (WiWo-App) aus Gladys, über ihr lokales UDP-Protokoll:
kein Orvibo-Konto, keine Cloud. Jede Steckdose wird in Gladys zu einem Schalter, und ein Druck auf
ihre eigene Taste ist sofort zu sehen.

> **Ohne die Hardware entwickelt: Rückmeldungen willkommen.** Diese Integration spricht das
> Protokoll der von Home Assistant genutzten Bibliothek python-orvibo, Frame für Frame, und wurde
> gegen eine simulierte Steckdose getestet, die dieselben Bytes antwortet. Sag uns, wie sie bei dir
> läuft: https://github.com/guim31/gladys-orvibo/issues

## Was du brauchst

- Gladys 5.2 oder neuer.
- Orvibo-S20-Steckdosen, mit der WiWo-App in deinem WLAN (2,4 GHz) eingerichtet, im selben lokalen
  Netz wie Gladys.
- UDP-Port 10000 zwischen Gladys und den Steckdosen nicht gefiltert.

## Einrichtung

1. Öffne in Gladys **Integrationen** und installiere **Orvibo** aus dem Store (oder **Von GitHub
   installieren** mit `https://github.com/guim31/gladys-orvibo`).
2. Öffne den Tab **Entdecken**: Gladys sendet die Orvibo-Suchanfrage per Broadcast ins Netz und
   listet die Steckdosen auf, die antworten. Füge die gewünschten hinzu.
3. Eine Steckdose wird nicht gefunden (anderes Subnetz, Broadcast gefiltert)? Gib ihre IP-Adresse
   unter **IP-Adressen der Orvibo-Steckdosen** ein und starte **Nach Orvibo-Steckdosen suchen**. Gib
   ihr eine feste Adresse in deinem Router.

Einstellungen:

- **Automatische Erkennung**: standardmäßig an. Schalte sie aus, um nur die eingegebenen Adressen
  zu nutzen.
- **IP-Adressen der Orvibo-Steckdosen**: optional, durch Kommas getrennt. Eine Steckdose, die auf
  keine Suche antwortet, kann mit ihrer MAC-Adresse angegeben werden:
  `192.168.1.41=AC:CF:23:12:34:56` (auf der Steckdose aufgedruckt oder in der WiWo-App angezeigt).
- **Aktualisierungsintervall**: wie oft jede hinzugefügte Steckdose gelesen wird (5 s, 10 s, 30 s
  oder 1 min).
- **Sprache der Funktionsnamen**: wird beim Hinzufügen einer Steckdose verwendet.

## Die Geräte in Gladys

Jede hinzugefügte Steckdose hat eine Funktion, **Ein/Aus** (ein Schalter). Der Name ist
„Orvibo-Steckdose“, gefolgt vom Ende ihrer MAC-Adresse; benenne sie in Gladys um, wenn du magst.

Die Integration abonniert jede Steckdose beim Lesen: Die Steckdose meldet dann einen Druck auf ihre
Taste von selbst, und Gladys zeigt ihn innerhalb einer Sekunde. Eine Änderung, die die Steckdose
nicht meldet, wird beim nächsten Lesen erkannt. Das Abzeichen jeder Steckdose zeigt, ob sie
antwortet (lokal) oder nicht (nicht erreichbar).

Die S20 misst sonst nichts: keine Leistung, keine Energie, keine Temperatur.

## Dashboard-Widget

**Orvibo-Steckdosen**: alle Steckdosen auf einen Blick, mit ihrem Zustand (an, aus, antwortet
nicht), und eine Taste **Alles aus** (mit Bestätigung), wenn du das Haus verlässt oder schlafen
gehst.

Widget-Einstellungen: **Angezeigte Steckdosen** (leer für alle, höchstens 10) und **Taste Alles
aus anzeigen**.

## Szenen

### Auslöser

- **Eine Orvibo-Steckdose antwortet nicht mehr**: seit 90 Sekunden keine Antwort der Steckdose,
  oder drei Aktualisierungsintervalle, wenn das länger ist (ausgesteckt, Stromausfall, WLAN
  verloren). Optionaler Steckdosenfilter; die Variable `name` enthält ihren Namen.
- **Eine Orvibo-Steckdose antwortet wieder**: die Steckdose ist zurück, nachdem sie nicht mehr
  antwortete.

Für eine Steckdose, die beim Start der Integration schon nicht erreichbar war, wird nichts
ausgelöst.

### Aktionen

- **Orvibo-Steckdose umschalten**: aus, wenn sie an ist, an, wenn sie aus ist, nach dem in diesem
  Moment an der Steckdose gelesenen Zustand. Ausgabe: `on`.

Eine Steckdose ein- oder ausschalten geht über die übliche Szenenaktion von Gladys auf ihrer
Funktion.

### Szenenideen

- Ein Zigbee-Taster: **Orvibo-Steckdose umschalten** für die Wohnzimmerlampe.
- **Eine Orvibo-Steckdose antwortet nicht mehr** an der Gefriertruhe: eine Nachricht senden.

## Fehlerbehebung

- **Nicht in Entdecken gefunden**: prüfe, ob die Steckdose im selben Netz wie Gladys ist, und gib
  ihre IP-Adresse in den Einstellungen ein; antwortet sie weiterhin auf keine Suche, hänge `=MAC`
  an die Adresse an.
- **„Die Steckdose antwortet nicht“**: die Steckdose ist ausgesteckt, außerhalb der WLAN-Reichweite
  oder hat eine neue IP-Adresse; solange eine Steckdose nicht antwortet, sucht die Integration sie
  alle 10 Minuten erneut. Eine feste Adresse im Router vermeidet das.
- Protokolle: setze `LOG_LEVEL=debug` bei der Integration, um jeden Austausch zu sehen.

## Grenzen

- Nur lokales Netz: die Orvibo-Cloud wird nie genutzt, und die Steckdosen müssen zuerst mit der
  WiWo-App eingerichtet werden.
- Nur die S20-Steckdosen (und andere Orvibo-WiWo-Steckdosen mit demselben Protokoll). Die
  Infrarot-Fernbedienung AllOne und die neueren Orvibo-Geräte (HomeMate, ZigBee-Gateways) werden
  nicht unterstützt.
- Timer und Countdowns bleiben in der WiWo-App.
- Das lokale Protokoll ist nicht verschlüsselt: jeder in deinem Netz kann die Steckdosen schalten,
  wie mit der WiWo-App.
- Ohne die Hardware entwickelt (siehe oben).

Orvibo und WiWo sind Marken von Orvibo. Diese Integration ist weder mit Orvibo verbunden noch von
Orvibo unterstützt. Protokoll: python-orvibo von happyleavesaoc (MIT), von Home Assistant genutzt.
