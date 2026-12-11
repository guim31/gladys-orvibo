# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-11

### Added

- Orvibo S20 Wi-Fi plugs in Gladys, over their local UDP protocol: no Orvibo
  account, no cloud.
- Discovery through Gladys (UDP broadcast on port 10000), or by IP address,
  with the MAC address for a plug that answers no search.
- On/off of each plug, read at the chosen interval (5 seconds to 1 minute); a
  press on the plug's button reaches Gladys within a second.
- A local/unreachable badge per plug, and the scene triggers "An Orvibo plug
  stops answering" and "An Orvibo plug answers again".
- Scene action "Toggle an Orvibo plug".
- Dashboard widget "Orvibo plugs": every plug and its state, with an "All off"
  button.
- Texts and documentation in English, French, German and Spanish.

[Unreleased]: https://github.com/guim31/gladys-orvibo/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-orvibo/releases/tag/v1.0.0
