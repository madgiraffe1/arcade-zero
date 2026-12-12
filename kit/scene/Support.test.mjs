import { test } from 'node:test';
import assert from 'node:assert/strict';
import { auditSupport, footingBelow, headroom, postsBetween } from './Support.ts';

const ground = { id: 'road', kind: 'pavement', x: 0, y: 0, w: 12 };
const beam = { id: 'gantry', kind: 'beam', x: 0, y: 5, w: 8, h: 0.5 };
const lamp = { id: 'light', kind: 'light', x: 2, y: 4.5, h: 1 };
const rules = { pavement: 'ground', post: 'rest', beam: 'span', light: 'hang' };
const [left, right] = postsBetween(beam, ground, 0.4);

test('race gantry bears a hanging light regardless of declaration order', () => {
  assert.deepEqual(auditSupport([lamp, beam, left, right, ground], rules), []);
  assert.equal(headroom(ground, [beam]), 4.5);
  assert.equal(footingBelow(beam, [ground], 5), ground);
  assert.equal(footingBelow(beam, [ground], 2), undefined);
  assert.match(auditSupport([beam, ground, left], rules).join(), /gantry: right end unsupported/);
  assert.match(auditSupport([{ ...lamp, y: 4 }, beam, left, right, ground], rules).join(), /light: missing overhead/);
});

test('a deck and its posts over a void still fail', () => {
  const errors = auditSupport([beam, left, right, { ...ground, w: 5 }], rules);
  assert.equal(errors.length, 3);
  assert.match(errors.join(), /gantry: both ends unsupported/);
});

test('freight stays on its own carrier through travel, including crossings', () => {
  const policy = { crate: 'rest', ferry: { floatBy: 'visible hull on the waterline' } };
  const box = { id: 'cargo', kind: 'crate', x: 1, y: 2, w: 1, on: 'ship' };
  const deck = { id: 'ship', kind: 'ferry', x: 1, y: 2, w: 4 };
  for (const x of [-5, 1, 8]) {
    assert.deepEqual(auditSupport([{ ...deck, x }, { ...box, x }], policy), []);
  }
  assert.equal(auditSupport([{ ...deck, x: 8 }, { ...deck, id: 'other' }, box], policy).length, 1);
  assert.equal(auditSupport([deck], { ferry: { floatBy: '' } }).length, 1);
});
