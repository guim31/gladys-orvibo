# Orvibo for Gladys Assistant

An external integration for [Gladys Assistant](https://gladysassistant.com) that switches the
**Orvibo S20** Wi-Fi plugs (WiWo app) over their local UDP protocol: no Orvibo account, no cloud.

> **Developed without the hardware: feedback welcome.** Built from the protocol of python-orvibo
> (the library of Home Assistant's `orvibo` integration) and tested against a simulated plug; please
> report how it works with yours in the [issues](https://github.com/guim31/gladys-orvibo/issues).

## Features

- **Discovery**: Gladys broadcasts the Orvibo discovery request (UDP 10000, `udp-active-broadcast`)
  and relays the answers; or typed IP addresses, with the MAC address for a plug that answers no
  search.
- **On/off** of each plug, read at the configured interval (5 s to 1 min). A press on the plug's
  own button is reported by the plug and reaches Gladys within a second.
- **Reachability**: a local/unreachable badge per plug, and two scene triggers, _An Orvibo plug
  stops answering_ and _An Orvibo plug answers again_.
- **Scene action**: toggle a plug from the state read on it.
- **Dashboard widget**: every plug and its state, with an _All off_ button.
- Every text in English, French, German and Spanish.

The S20 measures nothing but its relay state: there are no power or energy features.

## Requirements

- Gladys 5.2 or later (core-mediated UDP discovery).
- Orvibo S20 plugs set up with the WiWo app on the same network as Gladys.

## Installation

In Gladys: **Integrations → Install from GitHub**, with `https://github.com/guim31/gladys-orvibo`.
Then open the **Discovery** tab and add your plugs. Full guide: [English](docs/en.md),
[français](docs/fr.md), [Deutsch](docs/de.md), [español](docs/es.md).

## How it works

| Frame (UDP 10000) | Use                                                                    |
| ----------------- | ---------------------------------------------------------------------- |
| `qa`              | discovery, broadcast by Gladys or sent to a typed address: MAC, state  |
| `cl`              | subscription: returns the state, and the plug then reports its changes |
| `dc` → `sf`       | switch on or off; the plug confirms with `sf`                          |
| `sf`              | sent by the plug on its own when its button is pressed                 |

The container keeps one UDP socket, bound to port 10000 when it can (the plugs answer the port they
are asked from). The plugs are published with `should_poll: false`: the container's own clock
subscribes again to each added plug at the refresh interval (which reads its state and keeps the
subscription alive), watches the reachability (90 s, or three intervals, without an answer), and
looks for a plug that stopped answering every 10 minutes (new DHCP address). The subscription is
renewed before a command when older than 60 s, like python-orvibo.

## Checked, and what was not

Checked: the test suite drives the integration against the SDK's fake Gladys and fake plugs
(`tools/fake-orvibo.mjs`, real UDP sockets answering byte for byte the frames of python-orvibo,
`test/fixtures/orvibo`): discovery through the core and by address, states, button reports,
commands and subscription renewal, power cut and return, address change, widget, scene action, and
the conformity of every published device with the Gladys core. The Docker image was run under the
Gladys sandbox constraints, against a fake plug in another container.

Not checked: real plugs (none at hand), a real Gladys instance, the model identifier real plugs put
in their discovery answer (any identifier but the AllOne's `IRD…` is accepted).

## Limitations

- Local network only; the Orvibo cloud is never used.
- S20 sockets only: not the AllOne IR blaster nor the HomeMate / ZigBee range.
- Timers and countdowns stay in the WiWo app.
- The protocol is not encrypted or authenticated: anyone on the network can switch the plugs.

## Development

```bash
npm ci
npm run format:check && npm run lint && npm test
node tools/fake-orvibo.mjs 10000   # a fake plug
```

See [CLAUDE.md](CLAUDE.md) for the project rules.

## Credits

- [python-orvibo](https://github.com/happyleavesaoc/python-orvibo) (MIT, © happyleavesaoc) and Home
  Assistant's
  [`orvibo`](https://github.com/home-assistant/core/tree/dev/homeassistant/components/orvibo)
  integration (Apache 2.0): the frames, offsets, retries and subscription lifetime.
- Cover: the Orvibo wordmark, from the official site https://www.orvibo.com.
- Built from the official
  [JavaScript integration template](https://github.com/GladysAssistant/integration-template-js).

## Disclaimer

Orvibo and WiWo are trademarks of Orvibo. This project is not affiliated with or endorsed by Orvibo.

## License

[Apache-2.0](LICENSE)
