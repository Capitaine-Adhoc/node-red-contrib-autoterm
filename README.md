<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# node-red-contrib-autoterm [![npm](https://img.shields.io/npm/v/node-red-contrib-autoterm?color=cb3837&logo=npm)](https://www.npmjs.com/package/node-red-contrib-autoterm) [![CI](https://img.shields.io/github/actions/workflow/status/Capitaine-Adhoc/node-red-contrib-autoterm/ci.yml?branch=main&label=CI)](https://github.com/Capitaine-Adhoc/node-red-contrib-autoterm/actions) [![License](https://img.shields.io/badge/license-GPL--2.0--or--later-blue)](LICENSE) [![Venus OS](https://img.shields.io/badge/Victron-Venus%20OS-005596?style=flat-square)](https://www.victronenergy.com/live/venus-os:large)

<p align="center">
  <img src=".github/assets/banner.png" alt="node-red-contrib-autoterm">
</p>

## 📋 Description

Node-RED nodes to **monitor and control Autoterm heaters** through an Arduino Mega USB serial proxy.

- Decode live frames: status, temperature, settings, version, diagnostics
- Send commands: start, stop, power, fan, temperature, EEPROM report
- Pure-JavaScript library (CRC, frames, commands, decoders) reusable outside Node-RED

> [!WARNING]
> The protocol comes from **reverse engineering and community efforts**; it is not an official specification. Unrecognized bytes, fields and commands remain raw/unknown rather than being given guessed meanings.

---

## 🚀 Installation

In your Node-RED user directory:

```sh
npm install node-red-contrib-autoterm
```

| Step | Action |
|---|---|
| 1️ | Create one **Autoterm serial** config node and share it among all nodes |
| 2️ | Set the serial path (`/dev/ttyUSB0` or a Windows `COM` port). baud rate defaults to `115200` |
| 3️ | Import `examples/basic-flow.json` and update the serial port |

> [!NOTE]
> The config node opens the port and reconnects automatically.

---

## 🔌 Hardware 

The Arduino proxy board sketch can be found in this dedicated repository : [Capitaine-Adhoc/AutotermProxy](https://github.com/Capitaine-Adhoc/AutotermProxy)

```mermaid
flowchart LR
    CMD["Autoterm Controller"] -->|"UART 9600 baud<br/>TX → RX1 (19)"| MEGA["Arduino Mega 2560<br/><br/>Transparent relay<br/>byte by byte"]
    MEGA -->|"UART 9600 baud<br/>TX1 (18) → RX"| CMD

    MEGA -->|"Serial2<br/>TX2 (16) → RX"| HEAT["Autoterm Heater"]
    HEAT -->|"UART 9600 baud<br/>TX → RX2 (17)"| MEGA

    PC["PC / Node-RED"] <-->|"USB Serial<br/>115200 baud"| MEGA

    subgraph MEGA
        direction TB
        RX["Serial1 / Serial2 reception"]
        RELAY["Immediate relay<br/>without frame filtering"]
        MON["Frame assembly for display<br/>CRC OK / CRC KO / BROKEN"]
        INJ["USB injection → Serial2<br/>Length and CRC validation<br/>bus idle: silence ≥ 5 ms"]
        RX --> RELAY
        RX --> MON
        INJ -->|"Validated frame"| RELAY
    end
```

> [!CAUTION]
> Check voltage levels, common ground, wiring and the original heater documentation before connecting. Never connect logic pins directly to an incompatible bus.

## 🪢 Nodes

| Node | Role | Details |
|---|---|---|
| **autoterm-config** | Shared config | Serial path, baud rate, heater model, reconnect loop, serialized writes. `BUSY` retries the command (default 3), then rejects |
| **autoterm-in** | Receive | Valid CRC-OK frames, optional source/command filter, decoded payload |
| **autoterm-command** | Send command | Takes `{action, ...}` (object or JSON string) or a raw hex frame, and builds the frame |

### Configuration

| Field | Description |
|---|---|
| Serial path | `/dev/ttyUSB0` or a Windows `COM` port |
| Baud rate | `115200` (USB link to the Arduino proxy) |
| Heater model | Required to compute `consumption_Lh`: `Air 2D`, `Air 4D`, `Air 8D`, `Air 9D`, `Flow 5D`, `Flow 5B`, `Flow 14D` |

Models other than Air 2D and Air 4D are not tested.

### Output of `autoterm-in`

| Property | Content |
|---|---|
| `msg.topic` | See [Topics](#️-topics) |
| `msg.payload` | Decoded object |
| `msg.frame` | Byte array |
| `msg.source` | `C` (controller) or `H` (heater) |
| `msg.cmd` / `msg.type` / `msg.device` | Frame metadata |
| `msg.raw` | Raw proxy line |
| `msg.state` | Status only: Victron-style values (`/GenericInput/0/Value`, `/GenericInput/0/Status`) |
| `msg.error` | Status only: readable fault message, present only when an error code is set |

### Fuel consumption

`msg.payload.consumption_Lh` (litres per hour) is computed from the measured pump frequency:

```
consumption_Lh = pump_actual_Hz × (ml_per_100_pulses / 100) × 3600 / 1000
```

| Model | Fuel | ml / 100 pulses |
|---|---|---|
| Air 2D | Diesel | 4.4 |
| Air 4D | Diesel | 6.8 |
| Air 8D | Diesel | 6.8 |
| Air 9D | Diesel | 6.8 |
| Flow 5D | Diesel | 4.4 |
| Flow 5B | Gasoline | 4.4 |
| Flow 14D | Diesel | 6.8 |

This is an **estimate** derived from the pulse rate, not a measurement. No heater model is assumed: without one configured, decoding of status and diagnostic frames fails with an explicit error.

* * *

## 🏷️ Topics

| Topic | Content |
|---|---|
| `autoterm/status` | Heater status (state, temperatures, fan, pump, `consumption_Lh`) |
| `autoterm/temp` | Panel temperature |
| `autoterm/settings` | Settings (mode, thermostat, ventilation, power) |
| `autoterm/version` | Firmware version |
| `autoterm/diagnostic` | Diagnostics |
| `autoterm/report` | Full EEPROM report (assembled from the 4 pages) |
| `autoterm/request` | Panel read requests (only if the option is checked) |
| `autoterm/unknown` | Frames with an unrecognized command |

* * *

## 🧩 Commands

Send these objects to **autoterm-command** in `msg.payload` (object or JSON string).

| Action | Parameters | Description |
|---|---|---|
| `init` | – | Initialize |
| `stop` | – | Stop the heater |
| `status` | – | Request status |
| `getsettings` | – | Read settings |
| `version` | – | Read version |
| `diag` | `enable` (boolean) | Toggle diagnostics |
| `fan` | `power` (0-9) | Cold ventilation at a given power |
| `start` / `set` | `mode`, `thermostat`, `power`, `vent` | Start, or update a running heater |
| `report` | – | Read the heater EEPROM (4 pages, 150 ms apart) |

### Parameters of `start` / `set`

All four fields are **required**; no default value is applied.

| Field | Type | Range | Notes |
|---|---|---|---|
| `mode` | integer | 1-4 | `2` = panel temperature (thermostat), `4` = power. Modes 1 and 3 are not tested |
| `thermostat` | integer | 0-40 | Target temperature in °C, ignored by the heater in mode 4 |
| `power` | integer | 0-9 | Power level, ignored by the heater in mode 2 |
| `vent` | boolean | – | `true` = ventilation on, `false` = off |

### Examples

```json
{"action":"start","mode":2,"thermostat":20,"power":5,"vent":true}
{"action":"set","mode":2,"thermostat":20,"power":5,"vent":true}

{"action":"start","mode":4,"thermostat":16,"power":3,"vent":false}
{"action":"set","mode":4,"thermostat":16,"power":3,"vent":false}

{"action":"fan","power":1}
{"action":"fan","power":9}

{"action":"diag","enable":true}
{"action":"diag","enable":false}

{"action":"report"}
{"action":"version"}

{"action":"stop"}
```

A raw hex frame (string or Buffer), e.g. `AA 03 00 00 0F 58 7C`, is also accepted as payload.

### Errors

An invalid command (missing field, out-of-range value, unknown action) is reported with `node.error` and nothing is sent. Example: `vent must be a boolean`.

---

## 🔍 Protocol

| Item | Value |
|---|---|
| Proxy line | `H: AA 03 00 00 0F 58 7C [CRC OK]`, LF-terminated |
| Other lines | `PROXY READY`, `INJ: ...`, `ERR BUSY/CRC/HEX/LENGTH/OVERFLOW`, `[CRC KO]`, `[BROKEN]` |
| Injection | Case-insensitive hex bytes, ending in LF |
| CRC16 | Modbus `0xA001`, init `0xFFFF`, high byte first |

Frame layout:

```
AA | device | payload_len | type | cmd_id | payload... | CRC_hi | CRC_lo
```

**External source:**

- https://grimoire314.wordpress.com/2019/03/21/autoterm-planar-diesel-heater-controller-reverse-engineering-part-2/
- https://schlussdienst.net/html/planar-2d-protocol.md
- https://github.com/tim0816/autoterm_esphome/tree/main
- https://github.com/prclm/AutotermHeaterController

---

## 📚 Library

`lib/` exports pure-JavaScript CRC, frame, command and decoder helpers.

```js
const { buildFrame, parseProxyLine } = require('node-red-contrib-autoterm/lib/frame');
const { TOPICS } = require('node-red-contrib-autoterm/lib/decoders');
```

- State labels and faults follow the original flow
- Consumption estimate assumes a TH11 pump (4.4 ml / 100 pulses)
- EEPROM pages are joined externally, then passed as a 256-byte buffer to `decodeEeprom`
- Unknown values stay labeled *unknown* or raw

---

## 🧪 Tests

```
npm install
npm test
```

| File | Covers |
|---|---|
| `test/lib_spec.js` | CRC, frames, proxy lines, decoders, consumption, command encoding and validation |
| `test/nodes_spec.js` | `autoterm-in` routing, `autoterm-command` sending |

## 📄 License

GPL-2.0-or-later, see [`LICENSE`](LICENSE). Contributions are offered under the same license.
