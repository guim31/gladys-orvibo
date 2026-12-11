# Orvibo S20 frames

`frames.json` holds the UDP datagrams of the four exchanges the integration has with an S20 plug,
built byte for byte from the constants and offsets of
[python-orvibo](https://github.com/happyleavesaoc/python-orvibo) (`orvibo/s20.py`, MIT), the
library of the Home Assistant `orvibo` integration:

| Exchange  | Request                                   | Answer                                              |
| --------- | ----------------------------------------- | --------------------------------------------------- |
| discovery | `68 64 00 06 71 61` (`qa`)                | 42 bytes: MAC at 7, reversed MAC at 19, state at 41 |
| subscribe | `cl`, MAC, 6 spaces, reversed MAC, spaces | 24 bytes: state at 23                               |
| control   | `dc`, MAC, 6 spaces, 4 zeros, state       | `sf`, 23 bytes: state at 22                         |
| button    | (none)                                    | `sf`, 23 bytes, sent by the plug to its subscriber  |

The model identifier at offset 31 of the discovery answer (`SOC002` for a socket, `IRD…` for the
AllOne IR blaster) comes from the community notes on the protocol; python-orvibo does not read it.
The MAC address is invented (Orvibo prefix `ac:cf:23`). No capture of a real plug was available:
the integration was developed without the hardware.
