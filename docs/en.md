# Orvibo

Switch the **Orvibo S20** Wi-Fi plugs (WiWo app) from Gladys, over their local UDP protocol: no
Orvibo account, no cloud. Each plug becomes a switch in Gladys, and a press on its own button
shows up at once.

> **Developed without the hardware: feedback welcome.** This integration speaks the protocol of
> the python-orvibo library used by Home Assistant, frame by frame, and was tested against a
> simulated plug that answers the same bytes. Tell us how it works with yours:
> https://github.com/guim31/gladys-orvibo/issues

## What you need

- Gladys 5.2 or later.
- Orvibo S20 plugs set up on your Wi-Fi (2.4 GHz) with the WiWo app, on the same local network as
  Gladys.
- UDP port 10000 not filtered between Gladys and the plugs.

## Set up

1. In Gladys, open **Integrations**, then install **Orvibo** from the store (or **Install from
   GitHub** with `https://github.com/guim31/gladys-orvibo`).
2. Open the **Discovery** tab: Gladys broadcasts the Orvibo discovery request on the network and
   lists the plugs that answer. Add the ones you want.
3. A plug is not found (another subnet, broadcast filtered)? Type its IP address in **IP
   addresses of Orvibo plugs**, then run **Search for Orvibo plugs**. Give it a fixed address in
   your router.

Settings:

- **Automatic discovery**: on by default. Turn it off to use only the typed addresses.
- **IP addresses of Orvibo plugs**: optional, separated by commas. A plug that answers no search
  can be given with its MAC address: `192.168.1.41=AC:CF:23:12:34:56` (printed on the plug or shown
  in the WiWo app).
- **Refresh interval**: how often each added plug is read (5 s, 10 s, 30 s or 1 min).
- **Language of the feature names**: used when you add a plug.

## The Gladys devices

Each added plug has one feature, **On/off** (a switch). Its name is "Orvibo plug" followed by the
end of its MAC address; rename it in Gladys if you like.

The integration subscribes to each plug when it reads it: the plug then reports a press on its
button by itself, and Gladys shows it within a second. A change the plug does not report is seen at
the next reading. The badge of each plug says whether it answers (local) or not (unreachable).

The S20 measures nothing else: no power, no energy, no temperature.

## Dashboard widget

**Orvibo plugs**: every plug at a glance, with its state (on, off, not answering), and an **All
off** button (with a confirmation) for when you leave home or go to bed.

Widget settings: **Plugs shown** (leave empty for all, 10 at most) and **Show the All off button**.

## Scenes

### Triggers

- **An Orvibo plug stops answering**: no answer from the plug for 90 seconds, or three refresh
  intervals when that is longer (unplugged, power cut, Wi-Fi lost). Optional plug filter; the
  `name` variable holds its name.
- **An Orvibo plug answers again**: the plug is back after it stopped answering.

Nothing fires for a plug that was already unreachable when the integration started.

### Actions

- **Toggle an Orvibo plug**: off if it is on, on if it is off, from the state read on the plug
  itself at that moment. Output: `on`.

Turning a plug on or off uses the usual Gladys scene action on its feature.

### Scene ideas

- A Zigbee button: **Toggle an Orvibo plug** of the living room lamp.
- **An Orvibo plug stops answering** on the freezer plug: send a message.

## Troubleshooting

- **Not found in Discovery**: check that the plug is on the same network as Gladys, then type its
  IP address in the settings; if it still does not answer a search, add `=MAC` after the address.
- **"The plug does not answer"**: the plug is unplugged, out of Wi-Fi range or has a new IP
  address; while a plug does not answer, the integration looks for it again every 10 minutes. A
  fixed address in the router avoids it.
- Logs: set `LOG_LEVEL=debug` on the integration to see every exchange.

## Limits

- Local network only: the Orvibo cloud is never used, and the plugs must first be set up with the
  WiWo app.
- Only the S20 plugs (and other Orvibo WiWo sockets speaking the same protocol). The AllOne IR
  blaster and the newer Orvibo devices (HomeMate, ZigBee hubs) are not supported.
- The timers and countdowns stay in the WiWo app.
- The local protocol is not encrypted: anyone on your network can switch the plugs, as with the
  WiWo app.
- Developed without the hardware (see above).

Orvibo and WiWo are trademarks of Orvibo. This integration is not affiliated with or endorsed by
Orvibo. Protocol: python-orvibo by happyleavesaoc (MIT), used by Home Assistant.
