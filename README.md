<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# node-red-contrib-autoterm [![npm](https://img.shields.io/npm/v/node-red-contrib-autoterm?color=cb3837&logo=npm)](https://www.npmjs.com/package/node-red-contrib-autoterm) [![CI](https://img.shields.io/github/actions/workflow/status/Capitaine-Adhoc/node-red-contrib-autoterm/ci.yml?branch=main&label=CI)](https://github.com/Capitaine-Adhoc/node-red-contrib-autoterm/actions) [![License](https://img.shields.io/badge/license-GPL--2.0--or--later-blue)](LICENSE) [![Venus OS](https://img.shields.io/badge/Victron-Venus%20OS-005596?style=flat-square)](https://www.victronenergy.com/live/venus-os:large)

<p align="center">
  <img src=".github/assets/banner.png" alt="node-red-contrib-autoterm">
</p>

## 📋 Description

Node-RED nodes to **monitor and control Autoterm heaters** through an USB proxy between heater and controller.

- Decode live frames: status, temperature, settings, version, diagnostics, reports
- Send commands: start, stop, power, fan, temperature, report etc..
- Pure-JavaScript library (CRC, frames, commands, decoders) reusable outside Node-RED

> [!WARNING]
> The protocol interpretation comes from **reverse engineering and community efforts**. it is not an official specification. Unrecognized bytes, fields and commands remain raw/unknown rather than being given guessed meanings

---

## 🚀 Installation

In your Node-RED user directory:

```sh
npm install node-red-contrib-autoterm
```

| Step | Action |
|---|---|
| 1️ | Add any autoterm node and configure a **Serial connection** that can be reused among all nodes |
| 2️ | Set the serial path (`/dev/ttyUSB0` or a Windows `COM` port). baud rate defaults to `115200` |
| 3️ | Import `examples/basic-flow.json` and update the serial port (Optionnal) |


## 🪛 Configuration

| Field | Description |
|---|---|
| Serial path | `/dev/ttyUSB0` or a Windows `COM` port |
| Baud rate | `115200` (USB link to the Arduino proxy) |
| Heater model | Required to compute `consumption_Lh`: `Air 2D`, `Air 4D`, `Air 8D`, `Air 9D`, `Flow 5D`, `Flow 5B`, `Flow 14D` |

> [!IMPORTANT]
> Models other than the Air 2D and Air 4D have not been tested yet. However, any help testing and improving support for other models is welcome

---

## 🪢 Node-RED Nodes

| Node | Role | Details |
|---|---|---|
| **autoterm-config** | Shared config | Serial path, baud rate, heater model, reconnect loop, serialized writes. `BUSY` retries the command (default 3), then rejects |
| **autoterm-in** | Receive | Valid CRC-OK frames, optional source/command filter, decoded payload |
| **autoterm-command** | Send command | Takes `{action, ...}` (object or JSON string) or a raw hex frame, and builds the frame |


### Output of `autoterm-in`

| Property | Content |
|---|---|
| `msg.topic` | See [Topics](#️-topics) below |
| `msg.payload` | Decoded object |
| `msg.frame` | Byte array |
| `msg.source` | `C` (controller) or `H` (heater) |
| `msg.cmd` / `msg.type` / `msg.device` | Frame metadata |
| `msg.raw` | Raw proxy line |
| `msg.state` | Status only: Victron-style values (`/GenericInput/0/Value`, `/GenericInput/0/Status`) |
| `msg.error` | Status only: readable fault message, present only when an error code is set |


### 🏷️ Topics

| Topic | Content |
|---|---|
| `autoterm/status` | Heater status (state, temperatures, fan, pump, `consumption_Lh`) |
| `autoterm/temp` | Temperature from controller |
| `autoterm/settings` | Settings (mode, thermostat, ventilation, power) |
| `autoterm/version` | Firmware version |
| `autoterm/diagnostic` | Diagnostics |
| `autoterm/report` | Full report EEPROM (assembled from the 4 pages) |
| `autoterm/request` | Controller read/requests (only if the option is checked) |
| `autoterm/unknown` | Frames with an unrecognized command |


#### Examples of output

<details>
<summary>Topic : autoterm/status - (0x0F)</summary>

#### `autoterm/status` - (0x0F)
```
{
  "state_code": 4,
  "state": "Running",
  "sub_state_code": 768,
  "sub_state": "Heating",
  "error_code": 0,
  "error_message": null,
  "voltage_V": 12.9,
  "internal_temp_C": 12,
  "external_temp_C": null,
  "body_temp_C": 127,
  "fan_setpoint_rpm": 2880,
  "fan_actual_rpm": 2880,
  "pump_setpoint_Hz": 0.87,
  "pump_actual_Hz": 0.87,
  "consumption_Lh": 0.138,
  "unknown_5": 0,
  "unknown_10": 0,
  "unknown_17": 0,
  "unknown_18": 99,
  "raw_payload": "03 00 00 0c 7f 00 81 01 90 04 00 30 30 00 57 00 57 00 63"
}
```
</details>

<details>
<summary>Topic : autoterm/settings - (0x02)</summary>

#### `autoterm/settings` - (0x02)
```
{
  "use_work_time_raw": 255,
  "timer_active": false,
  "work_time_min": 255,
  "mode_code": 2,
  "mode": "Panel temperature",
  "thermostat_setpoint_C": 18,
  "ventilation": "Off",
  "power": 1,
  "raw_payload": "ff ff 02 12 02 01"
}
```
</details>

<details>
<summary>Topic : autoterm/temp - (0x11)</summary>

#### `autoterm/temp` - (0x11)
```
{
  "panel_temp_C": 17
}
```
</details>

<details>
<summary>Topic : autoterm/version - (0x06)</summary>

#### `autoterm/version` - (0x06)
```
{
  "version": "2.1.7.3",
  "blackbox_version": 3,
  "raw_payload": "02 01 07 03 03"
}
```

</details>

<details>
<summary>Topic : autoterm/diagnostic - (0x01)</summary>

#### `autoterm/diagnostic` - (0x01)
```
{
  "status1": 3,
  "status2": 4,
  "counter_s": 20867,
  "fan_setpoint_rpm": 3000,
  "fan_actual_rpm": 3000,
  "pump_Hz": 0,
  "consumption_Lh": 0,
  "body_temp_C": 102,
  "external_temp_C": null,
  "internal_temp_C": 13,
  "voltage_V": 12.9,
  "raw_payload": "03 04 00 51 83 00 0d 2b 00 00 4c 32 32 00 00 00 00 00 01 77 ff ff f9 ff 7f 0d 00 81 00 4b 02 65 03 2a 03 ff 02 4a 01 f8 00 a4 03 ff ff ff ff ff 00 00 20 00 00 02 12 00 00 00 02 00 01 2f 01 61 00 55 2d 8b 63 ff 02 12"
}
```
</details>

<details>
<summary>Topic : autoterm/report - (0x0B)</summary>

#### `autoterm/report` - (0x0B)
```
{
  "code": 6266,
  "series": 19248,
  "total_starts": 664,
  "starts_without_faults": 296,
  "starts_with_faults": 31,
  "first_attempt": 235,
  "second_attempt": 3,
  "no_ignition": 20,
  "break_power_supply": 0,
  "total_work_s": 2951236,
  "total_work": "819h 47m",
  "ventilation_s": 1090306,
  "ventilation": "302h 51m",
  "power_s": [
    531422,
    294564,
    203622,
    82897,
    48131,
    38829,
    30264,
    28951,
    80199,
    156317
  ],
  "power_times": [
    "147h 37m",
    "81h 49m",
    "56h 33m",
    "23h 1m",
    "13h 22m",
    "10h 47m",
    "8h 24m",
    "8h 2m",
    "22h 16m",
    "43h 25m"
  ],
  "last_fault_column": 4,
  "faults": [
    {
      "code": 30,
      "repetitions": 3,
      "stage": 3,
      "mode": 0,
      "total_work_time_s": 590,
      "mode_work_time_s": 282,
      "voltage_V": 12.891,
      "frame_temp": 426,
      "panel_temp": 17,
      "external_temp": 127,
      "board_temp": 15,
      "launch_attempts": 1,
      "flame_breaks": 0,
      "flame_break_border": 357,
      "setpoint_temp": 20,
      "defined_power": 3,
      "current_power": 13,
      "ventilation_allowed": 2,
      "ventilation_mode_number": 0,
      "work_by_sensor": 2,
      "last_line": 97
    },
    {
      "code": 17,
      "repetitions": 2,
      "stage": 2,
      "mode": 0,
      "total_work_time_s": 9,
      "mode_work_time_s": 2,
      "voltage_V": 13.125,
      "frame_temp": 299,
      "panel_temp": 16,
      "external_temp": 127,
      "board_temp": 22,
      "launch_attempts": 0,
      "flame_breaks": 0,
      "flame_break_border": 0,
      "setpoint_temp": 20,
      "defined_power": 3,
      "current_power": 0,
      "ventilation_allowed": 2,
      "ventilation_mode_number": 0,
      "work_by_sensor": 2,
      "last_line": 98
    },
    {
      "code": 13,
      "repetitions": 1,
      "stage": 2,
      "mode": 3,
      "total_work_time_s": 1053,
      "mode_work_time_s": 131,
      "voltage_V": 11.662,
      "frame_temp": 320,
      "panel_temp": 14,
      "external_temp": 127,
      "board_temp": 14,
      "launch_attempts": 3,
      "flame_breaks": 1,
      "flame_break_border": 314,
      "setpoint_temp": 16,
      "defined_power": 2,
      "current_power": 13,
      "ventilation_allowed": 2,
      "ventilation_mode_number": 0,
      "work_by_sensor": 2,
      "last_line": 97
    },
    {
      "code": 30,
      "repetitions": 1,
      "stage": 3,
      "mode": 5,
      "total_work_time_s": 5897,
      "mode_work_time_s": 1538,
      "voltage_V": 12.785,
      "frame_temp": 283,
      "panel_temp": 18,
      "external_temp": 127,
      "board_temp": 8,
      "launch_attempts": 1,
      "flame_breaks": 0,
      "flame_break_border": 339,
      "setpoint_temp": 18,
      "defined_power": 9,
      "current_power": 38,
      "ventilation_allowed": 1,
      "ventilation_mode_number": 1,
      "work_by_sensor": 2,
      "last_line": 98
    }
  ]
}
```
</details>

*** 
> [!TIP]
> Helpful informations, such as **"total_work": "819h 47m"**, can be found in the report topic


### Input of `autoterm-command`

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
| `vent` | boolean | – | When thermostat is reached keep circulation vent  `true` = on, `false` = off |

### Examples

```json
{"action":"start","mode":2,"thermostat":20,"power":5,"vent":true}
{"action":"set","mode":2,"thermostat":20,"power":5,"vent":false}

{"action":"start","mode":4,"thermostat":16,"power":3,"vent":true}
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

> [!NOTE]
> This is an **estimate** derived from the pulse rate, not a real measurement

## 🔥 Autoterm protocol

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

## 📟 Hardware 

- Arduino Mega 2560 or compatible board with `Serial1` and `Serial2`.
- UART serial (TE 282090-1 connector) between the controller and the Arduino.
- UART serial (TE 282108-1 connector) between the heater and the Arduino.
- Electrical wiring and signal-level adaptation appropriate for your setup.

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

Must respect respect specifications below:

```
 Transparent byte-by-byte relay between the control unit and the heater.
 
 Serial: USB to PC / Node-RED (115200)
 Serial1: UART serial to control pannel (9600)
 Serial2: UART serial to heater (9600)
 
 USB must display, one frame per line:
   C: AA 03 00 00 0F 58 7C   [CRC OK]   frame received from the control unit
   H: AA 04 ...              [CRC OK]   frame received from the heating system
   C: AA 03 ...              [CRC KO]   complete frame, invalid CRC
   C: AA 03 00               [BROKEN]   frame discarded after timeout
   PROXY READY                          at startup
 
 Frame format:
   AA | device | payload_len | 00 | cmd_id | payload... | CRC16 (BE)
   Modbus CRC16 (poly 0xA001, init 0xFFFF), most significant byte first (big-endian),
   calculated on all bytes except the last 2.
   Note: reverse order compared to standard Modbus RTU.
 
 USB injection (always to the heater), line terminated by LF:
   AA 03 00 00 03 5D 7C      stop, CRC included (big-endian)
 
 USB responses:
   INJ: ...        frame injected
   ERR HEX         non-hexadecimal character / odd number of digits
   ERR LENGTH      length inconsistent with payload_len
   ERR CRC         invalid CRC
   ERR BUSY        bus busy or insufficient TX buffer: retry
   ERR OVERFLOW    command line too long
```

> [!CAUTION]
> Check voltage levels, common ground, wiring it following heater documentation. Never connect logic pins directly to an incompatible bus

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
