/* SPDX-License-Identifier: GPL-2.0-or-later */
'use strict';

const { buildFrame } = require('./frame');

// Returns p[name] if it is an integer within [min, max], otherwise throws
function integer(p, name, min, max) {
  const v = p[name];
  if (!Number.isInteger(v) || v < min || v > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
  return v;
}

// Returns p[name] if it is a boolean, otherwise throws
function boolean(p, name) {
  if (typeof p[name] !== 'boolean') {
    throw new Error(`${name} must be a boolean`);
  }
  return p[name];
}

// EEPROM pages read by the "report" action
const EEPROM_PAGES = [0, 64, 128, 192];

// Build the frame (or frames for "report") of a {action, ...} command
function commandFrame(p = {}) {
  let cmd;
  let payload = [];

  switch (p.action) {
    case 'init':
      cmd = 0x04;
      break;

    case 'stop':
      cmd = 0x03;
      break;

    case 'status':
      cmd = 0x0F;
      break;

    case 'getsettings':
      cmd = 0x02;
      break;

    case 'version':
      cmd = 0x06;
      break;

    case 'diag':
      cmd = 0x07;
      payload = [p.enable === true ? 1 : 0];
      break;

    case 'temp':
      cmd = 0x11;
      payload = [integer(p, 'temp', 5, 40)];
      break;

    case 'fan':
      cmd = 0x23;
      payload = [0x00, 0x1E, integer(p, 'power', 0, 9)];
      break;

    case 'start':
    case 'set':
      cmd = p.action === 'start' ? 0x01 : 0x02;
      payload = [
        0xFF,
        0xFF,
        integer(p, 'mode', 1, 4),
        integer(p, 'thermostat', 0, 40),
        boolean(p, 'vent') ? 1 : 2,   // true = ventilation on (1), false = off (2)
        integer(p, 'power', 0, 9),
      ];
      break;

    case 'report':
      // Four EEPROM reads: 2-byte address + length 0x40
      return EEPROM_PAGES.map((addr) => buildFrame(0x0B, [addr >>> 8, addr & 255, 0x40]));

    default:
      throw new Error(`Unknown Autoterm action: ${p.action}`);
  }

  return buildFrame(cmd, payload);
}

module.exports = { commandFrame };