/* SPDX-License-Identifier: GPL-2.0-or-later */
'use strict';

const helper = require('node-red-node-test-helper');
const assert = require('assert');

const configNode = require('../nodes/autoterm-config');
const inNode = require('../nodes/autoterm-in');
const commandNode = require('../nodes/autoterm-command');
const { buildFrame, parseProxyLine } = require('../lib/frame');
const { TOPICS } = require('../lib/decoders');

// Build a proxy line from a frame: "H: AA 03 ... [CRC OK]"
function proxyLine(source, bytes) {
  const hex = bytes
    .map((x) => x.toString(16).padStart(2, '0'))
    .join(' ')
    .toUpperCase();
  return `${source}: ${hex} [CRC OK]`;
}

// Status frame sent by the heater, state 4 = "Running", pump 0.99 Hz
function statusFrame() {
  const data = Array(19).fill(0);
  data[9] = 4;
  data[16] = 99;
  return buildFrame(0x0F, data);
}

describe('Node-RED nodes', function () {
  this.timeout(10000);

  before(() => helper.init(require.resolve('node-red')));
  afterEach(() => helper.unload());

  describe('autoterm-in', () => {
    it('routes a decoded status from a simulated proxy line', (done) => {
      const flow = [
        { id: 'cfg', type: 'autoterm-config', port: '', baudRate: 115200, heaterType: 'Air 2D' },
        { id: 'src', type: 'autoterm-in', serial: 'cfg', wires: [['sink']] },
        { id: 'sink', type: 'helper' },
      ];

      helper.load([configNode, inNode, commandNode], flow, () => {
        const sink = helper.getNode('sink');
        const cfg = helper.getNode('cfg');

        sink.on('input', (msg) => {
          try {
            assert.equal(msg.topic, TOPICS.STATUS);
            assert.equal(msg.source, 'H');
            assert.equal(msg.cmd, 0x0F);
            assert.equal(msg.payload.state_code, 4);
            assert.equal(msg.payload.state, 'Running');
            assert.equal(msg.payload.consumption_Lh, 0.157);
            assert.deepEqual(msg.state, {
              '/GenericInput/0/Value': 2,
              '/GenericInput/0/Status': 0,
            });
            assert.equal(msg.error, undefined);
            assert.equal(msg.frame.length, 26);
            done();
          } catch (e) {
            done(e);
          }
        });

        cfg.bus.emit('line', parseProxyLine(proxyLine('H', statusFrame())));
      });
    });

    it('adds msg.error when the heater reports a fault', (done) => {
      const flow = [
        { id: 'cfg', type: 'autoterm-config', port: '', baudRate: 115200, heaterType: 'Air 2D' },
        { id: 'src', type: 'autoterm-in', serial: 'cfg', wires: [['sink']] },
        { id: 'sink', type: 'helper' },
      ];

      helper.load([configNode, inNode], flow, () => {
        const sink = helper.getNode('sink');
        const cfg = helper.getNode('cfg');

        sink.on('input', (msg) => {
          try {
            assert.equal(msg.payload.error_code, 9);
            assert(msg.error.includes('Faulty glow plug'));
            done();
          } catch (e) {
            done(e);
          }
        });

        const data = Array(19).fill(0);
        data[2] = 9; // error code 9
        const frame = buildFrame(0x0F, data);
        cfg.bus.emit('line', parseProxyLine(proxyLine('H', frame)));
      });
    });

    it('filters by source', (done) => {
      const flow = [
        { id: 'cfg', type: 'autoterm-config', port: '', baudRate: 115200, heaterType: 'Air 2D' },
        { id: 'src', type: 'autoterm-in', serial: 'cfg', source: 'H', wires: [['sink']] },
        { id: 'sink', type: 'helper' },
      ];

      helper.load([configNode, inNode], flow, () => {
        const sink = helper.getNode('sink');
        const cfg = helper.getNode('cfg');
        const received = [];

        sink.on('input', (msg) => received.push(msg.source));

        // Controller frame first (filtered out), then heater frame (kept)
        cfg.bus.emit('line', parseProxyLine(proxyLine('C', statusFrame())));
        cfg.bus.emit('line', parseProxyLine(proxyLine('H', statusFrame())));

        setTimeout(() => {
          try {
            assert.deepEqual(received, ['H']);
            done();
          } catch (e) {
            done(e);
          }
        }, 100);
      });
    });
  });

  describe('autoterm-command', () => {
    // Loads a command node wired to a fake serial config capturing the bytes sent
    function load(onReady) {
      const flow = [
        { id: 'fakecfg', type: 'helper' },
        { id: 'cmd', type: 'autoterm-command', serial: 'fakecfg', wires: [['sink']] },
        { id: 'sink', type: 'helper' },
      ];
      helper.load([commandNode], flow, () => {
        const sent = [];
        helper.getNode('fakecfg').send = async (bytes) => { sent.push(bytes); };
        onReady(helper.getNode('cmd'), helper.getNode('sink'), sent);
      });
    }

    it('sends a high-level command object', (done) => {
      load((cmd, sink, sent) => {
        sink.on('input', (msg) => {
          try {
            assert.equal(msg.frames.length, 1);
            assert.equal(sent.length, 1);
            assert.equal(sent[0][4], 0x0F);
            done();
          } catch (e) {
            done(e);
          }
        });
        cmd.receive({ payload: { action: 'status' } });
      });
    });

    it('sends start with thermostat, power and boolean vent', (done) => {
      load((cmd, sink, sent) => {
        sink.on('input', () => {
          try {
            assert.equal(sent[0][4], 0x01);
            assert.deepEqual(sent[0].slice(5, 11), [0xFF, 0xFF, 2, 21, 1, 3]);
            done();
          } catch (e) {
            done(e);
          }
        });
        cmd.receive({
          payload: { action: 'start', mode: 2, thermostat: 21, power: 3, vent: true },
        });
      });
    });

    it('encodes vent false as 2', (done) => {
      load((cmd, sink, sent) => {
        sink.on('input', () => {
          try {
            assert.deepEqual(sent[0].slice(5, 11), [0xFF, 0xFF, 2, 21, 2, 3]);
            done();
          } catch (e) {
            done(e);
          }
        });
        cmd.receive({
          payload: { action: 'start', mode: 2, thermostat: 21, power: 3, vent: false },
        });
      });
    });

    it('accepts a JSON string payload', (done) => {
      load((cmd, sink, sent) => {
        sink.on('input', () => {
          try {
            assert.equal(sent[0][4], 0x23);
            assert.equal(sent[0][7], 5);
            done();
          } catch (e) {
            done(e);
          }
        });
        cmd.receive({ payload: '{"action":"fan","power":5}' });
      });
    });

    it('sends the 4 EEPROM page requests for "report"', (done) => {
      load((cmd, sink, sent) => {
        sink.on('input', (msg) => {
          try {
            assert.equal(msg.frames.length, 4);
            assert.equal(sent.length, 4);
            done();
          } catch (e) {
            done(e);
          }
        });
        cmd.receive({ payload: { action: 'report' } });
      });
    });

    it('sends nothing and raises an error on an invalid command', (done) => {
      load((cmd, sink, sent) => {
        cmd.once('call:error', (call) => {
          try {
            assert.equal(sent.length, 0);
            const err = call && call.arguments ? call.arguments[0] : call;
            assert(/vent/i.test(String(err && err.message ? err.message : err)));
            done();
          } catch (e) {
            done(e);
          }
        });
        // vent must be a boolean: a number is rejected
        cmd.receive({
          payload: { action: 'start', mode: 2, thermostat: 21, power: 3, vent: 2 },
        });
      });
    });
  });
});