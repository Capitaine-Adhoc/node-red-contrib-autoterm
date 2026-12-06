/* SPDX-License-Identifier: GPL-2.0-or-later */
'use strict';

const assert = require('assert');
const { crc16 } = require('../lib/crc');
const { buildFrame, parseFrame, parseProxyLine } = require('../lib/frame');
const dec = require('../lib/decoders');
const { commandFrame } = require('../lib/commands');

// Payload bytes of a start/set frame: frame = AA dev len type cmd | payload | CRC
const payloadOf = (frame) => frame.slice(5, frame.length - 2);

describe('AutoTerm protocol library', () => {
  describe('CRC and frames', () => {
    it('matches known CRC and transmitted big-endian bytes', () => {
      const bytes = [0xAA, 3, 0, 0, 0x0F];
      assert.equal(crc16(bytes), 0x587C);
      assert.deepEqual(buildFrame(0x0F), [0xAA, 3, 0, 0, 0x0F, 0x58, 0x7C]);
    });

    it('builds and parses frames', () => {
      const frame = parseFrame(buildFrame(0x11, [17]));
      assert.equal(frame.cmd, 0x11);
      assert.deepEqual(frame.payload, [17]);
      assert.equal(frame.crcValid, true);
    });

    it('parses proxy lines and reports unknown lines', () => {
      const line = parseProxyLine('C: AA 03 00 00 0F 58 7C [CRC OK]');
      assert.equal(line.kind, 'frame');
      assert.equal(line.source, 'C');
      assert.equal(line.frame.cmd, 15);
      assert.equal(parseProxyLine('PROXY READY').kind, 'ready');
    });
  });

  describe('Decoders', () => {
    const statusData = () => {
      const data = Array(19).fill(0);
      data[3] = 0xFE;   // internal temp = -2
      data[4] = 0x7F;   // external temp = no sensor
      data[6] = 123;    // voltage 12.3 V
      data[9] = 4;      // state = Running
      data[11] = 2;
      data[12] = 3;
      data[15] = 0;
      data[16] = 99;    // pump actual = 0.99 Hz
      return data;
    };

    it('decodes status', () => {
      const status = dec.decodeStatus(statusData(), 'Air 2D');
      assert.equal(status.internal_temp_C, -2);
      assert.equal(status.external_temp_C, null);
      assert.equal(status.voltage_V, 12.3);
      assert.equal(status.state, 'Running');
      assert.equal(status.pump_actual_Hz, 0.99);
      assert.equal(status.fan_setpoint_rpm, 120);
      assert.equal(status.fan_actual_rpm, 180);
    });

    it('decodes settings with thermostat naming', () => {
      const settings = dec.decodeSettings([0, 30, 4, 22, 1, 3]);
      assert.equal(settings.mode, 'Power');
      assert.equal(settings.mode_code, 4);
      assert.equal(settings.ventilation, 'On');
      assert.equal(settings.power, 3);
    });

    it('decodes version and panel temperature', () => {
      assert.equal(dec.decodeVersion([2, 1, 7, 3, 3]).version, '2.1.7.3');
      assert.equal(dec.decodePanelTemp([19]).panel_temp_C, 19);
    });

    it('rejects too-short payloads with a clear error', () => {
      assert.throws(() => dec.decodeStatus([0, 1], 'Air 2D'), /at least 19/);
      assert.throws(() => dec.decodeSettings([0]), /at least 6/);
      assert.throws(() => dec.decodePanelTemp([1, 2]), /exactly 1/);
    });

    it('preserves unknown commands', () => {
      const unknown = dec.decodeFrame(
        { cmd: 0x55, device: dec.DEVICE.HEATER, payload: [9] },
        'Air 2D'
      );
      assert.equal(unknown.topic, dec.TOPICS.UNKNOWN);
      assert.equal(unknown.payload.unknown, true);
    });

    it('decodes the diagnostic summary', () => {
      const diag = Array(72).fill(0);
      diag[26] = 0;
      diag[27] = 125;
      assert.equal(dec.decodeDiagnostic(diag, 'Air 2D').voltage_V, 12.5);
    });

    it('maps states and errors', () => {
      assert.equal(dec.stateTable('Running')['/GenericInput/0/Value'], 2);
      assert.equal(dec.stateTable('Nonsense')['/GenericInput/0/Status'], 1);
      assert.equal(dec.decodeError(0), null);
      assert(dec.decodeError(999).includes('Unknown fault'));
    });
  });

  describe('Fuel consumption', () => {
    it('computes litres per hour from pump frequency', () => {
      // 1 Hz x 4.4 ml/100 pulses x 3600 s = 0.1584 L/h -> 0.158
      assert.equal(dec.computeConsumption(1, 'Air 2D'), 0.158);
      // 1 Hz x 6.8 ml/100 pulses x 3600 s = 0.2448 L/h -> 0.245
      assert.equal(dec.computeConsumption(1, 'Air 4D'), 0.245);
    });

    it('handles zero and invalid frequencies', () => {
      assert.equal(dec.computeConsumption(0, 'Air 2D'), 0);
      assert.equal(dec.computeConsumption(-1, 'Air 2D'), null);
      assert.equal(dec.computeConsumption('abc', 'Air 2D'), null);
    });

    it('does not assume a heater model', () => {
      assert.throws(() => dec.computeConsumption(1), /heaterType must be one of/);
      assert.throws(() => dec.computeConsumption(1, 'Unknown 9X'), /heaterType must be one of/);
      assert.throws(() => dec.decodeStatus(Array(19).fill(0)), /heaterType must be one of/);
    });

    it('defines every supported model', () => {
      assert.deepEqual(Object.keys(dec.HEATERS), [
        'Air 2D', 'Air 4D', 'Air 8D', 'Air 9D', 'Flow 5D', 'Flow 5B', 'Flow 14D',
      ]);
    });
  });

  describe('Commands', () => {
    it('encodes simple actions', () => {
      assert.equal(commandFrame({ action: 'stop' })[4], 0x03);
      assert.equal(commandFrame({ action: 'status' })[4], 0x0F);
      assert.equal(commandFrame({ action: 'version' })[4], 0x06);
      assert.equal(commandFrame({ action: 'init' })[4], 0x04);
      assert.equal(commandFrame({ action: 'getsettings' })[4], 0x02);
    });

    it('encodes start with thermostat and vent=true as 1', () => {
      const frame = commandFrame({
        action: 'start', mode: 2, thermostat: 21, power: 3, vent: true,
      });
      assert.equal(frame[4], 0x01);
      assert.deepEqual(payloadOf(frame), [0xFF, 0xFF, 2, 21, 1, 3]);
    });

    it('encodes set with vent=false as 2', () => {
      const frame = commandFrame({
        action: 'set', mode: 4, thermostat: 16, power: 9, vent: false,
      });
      assert.equal(frame[4], 0x02);
      assert.deepEqual(payloadOf(frame), [0xFF, 0xFF, 4, 16, 2, 9]);
    });

    it('encodes fan with power', () => {
      const frame = commandFrame({ action: 'fan', power: 5 });
      assert.equal(frame[4], 0x23);
      assert.deepEqual(payloadOf(frame), [0x00, 0x1E, 5]);
    });

    it('encodes diag enable/disable', () => {
      assert.deepEqual(payloadOf(commandFrame({ action: 'diag', enable: true })), [1]);
      assert.deepEqual(payloadOf(commandFrame({ action: 'diag', enable: false })), [0]);
    });

    it('requests the 4 EEPROM pages', () => {
      const frames = commandFrame({ action: 'report' });
      assert.equal(frames.length, 4);
      assert.deepEqual(
        frames.map((f) => payloadOf(f)),
        [[0, 0, 0x40], [0, 64, 0x40], [0, 128, 0x40], [0, 192, 0x40]]
      );
    });

    it('requires every start/set field and applies no default', () => {
      const full = { action: 'start', mode: 2, thermostat: 21, power: 3, vent: true };
      for (const field of ['mode', 'thermostat', 'power', 'vent']) {
        const partial = Object.assign({}, full);
        delete partial[field];
        assert.throws(() => commandFrame(partial), new RegExp(field));
      }
    });

    it('rejects out-of-range and wrongly typed values', () => {
      const ok = { action: 'set', mode: 2, thermostat: 21, power: 3, vent: true };
      assert.throws(() => commandFrame({ ...ok, mode: 5 }), /mode/);
      assert.throws(() => commandFrame({ ...ok, thermostat: 41 }), /thermostat/);
      assert.throws(() => commandFrame({ ...ok, power: 10 }), /power/);
      assert.throws(() => commandFrame({ ...ok, power: '3' }), /power/);
      assert.throws(() => commandFrame({ ...ok, vent: 1 }), /vent must be a boolean/);
      assert.throws(() => commandFrame({ action: 'fan' }), /power/);
      assert.throws(() => commandFrame({ action: 'fan', power: 10 }), /power/);
    });

    it('rejects the legacy field names', () => {
      assert.throws(
        () => commandFrame({ action: 'fan', powerlevel: 5 }),
        /power must be an integer/
      );
      assert.throws(
        () => commandFrame({ action: 'start', mode: 2, setpoint: 21, power: 3, vent: true }),
        /thermostat/
      );
    });

    it('rejects unknown actions', () => {
      assert.throws(() => commandFrame({ action: 'nope' }), /Unknown Autoterm action/);
      assert.throws(() => commandFrame(), /Unknown Autoterm action/);
    });
  });
});