/* SPDX-License-Identifier: GPL-2.0-or-later */
'use strict';

// Modbus CRC-16 (polynomial 0xA001, initial value 0xFFFF).
// This protocol transmits it in big-endian format (most significant byte first).
function crc16(input) {
  let crc = 0xFFFF;

  for (const value of input) {
    crc ^= Number(value) & 0xFF;

    for (let i = 0; i < 8; i++) {
      crc = (crc & 1) ? ((crc >>> 1) ^ 0xA001) : (crc >>> 1);
    }
  }

  return crc & 0xFFFF;
}

module.exports = { crc16 };
