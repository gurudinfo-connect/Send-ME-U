import test from 'node:test';
import assert from 'node:assert/strict';
import { coupleService, ME, PARTNER } from '../src/services/coupleService.js';
import { startsInPast } from '../src/couple/scheduling.js';

const at = (days, h) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, 0, 0, 0); return d.toISOString(); };

test('now is allowed, the previous minute is not', () => {
  const now = Date.parse('2026-12-16T13:05:30Z');
  assert.equal(startsInPast('2026-12-16T13:05:00Z', now), false);
  assert.equal(startsInPast('2026-12-16T13:04:00Z', now), true);
});
test('past plans are rejected', () => {
  coupleService.reset();
  assert.throws(() => coupleService.createAppointment({ title: 'x', visibility: 'private', start_time: at(-1, 10), end_time: at(-1, 11) }), /current time|already passed/);
  assert.throws(() => coupleService.addAvailability({ availability_type: 'busy', start_time: at(-1, 10), end_time: at(-1, 11) }), /current time|already passed/);
});
test('partner private plan reaches the bar as time only', () => {
  coupleService.reset();
  coupleService.createAppointment({ title: 'Secret', visibility: 'private', start_time: at(20, 10), end_time: at(20, 11) }, PARTNER);
  const [p] = coupleService.plans({ from: at(20, 0), to: at(20, 23) }, ME);
  assert.deepEqual([p.mine, p.label], [false, 'Busy']);
});
