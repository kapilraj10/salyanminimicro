import assert from 'node:assert/strict';
import * as web from '../frontend/src/lib/seats.ts';
import * as mobile from '../mobile/src/lib/seats.ts';

for (let capacity = 1; capacity <= 60; capacity++) {
  const plan = web.layoutFor(capacity);
  assert.deepEqual(plan, mobile.layoutFor(capacity));
  const ids = [...(plan.front ?? []), ...plan.rows.flat(2)].filter(id => id !== null);
  assert.deepEqual(ids.sort((a,b)=>a-b), Array.from({length: capacity}, (_, i) => i + 1));
  const empty = {capacity, booked: [], selected: []};
  assert.deepEqual(web.counts(empty), {available:capacity, booked:0, selected:0, reserved:0, blocked:0});
  for (const [left,right] of plan.rows) assert.ok(left.length + right.length > 0);
}
// Snapshot of legacy passenger rows pending confirmation from the diagrams.
for (const [capacity, sizes] of [
  [11,[3,3,3,2]], [13,[3,3,3,3,1]], [15,[3,3,3,3,3]],
  [16,[4,4,4,4]], [18,[4,4,4,4,2]], [25,[4,4,4,4,4,4,1]],
]) {
  const {rows} = web.layoutFor(capacity);
  assert.deepEqual(rows.map(row=>row.flat().filter(Boolean).length), sizes);
  assert.deepEqual(rows.flat(2).filter(Boolean), Array.from({length:capacity},(_,i)=>i+1));
  assert.ok(rows.every(([l,r])=>l.length === (capacity<=15?1:2) && r.length===2));
}
assert.deepEqual(web.states, mobile.states);
for (const map of [web, mobile]) {
  const seats = {capacity: 11, booked: [1], reserved: [2], blocked: [3], selected: [1,2,3,4]};
  assert.deepEqual(map.counts(seats), {available: 7, booked: 1, reserved: 1, blocked: 1, selected: 1});
  assert.deepEqual([1,2,3,4,5].map(id => map.statusOf(id, seats)), ['booked','reserved','blocked','selected','available']);
}
console.log('Layout parity, numbering and status priority passed');
