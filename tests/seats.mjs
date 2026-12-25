// Run with Node 24: node tests/seats.mjs after `npm run build` in backend/.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as seats from '../frontend/src/lib/seats.ts';
import * as builder from '../frontend/src/lib/seat-builder.ts';
import api from '../backend/dist/src/modules/vehicles/seat-layout.js';

const { presetLayout, seatLayoutSchema, sellableSeats } = api;
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
assert.equal(read('../mobile/src/lib/seats.ts'), read('../frontend/src/lib/seats.ts'), 'web and mobile share one seat module');

const numbers = (layout) => seats.passengerSeats(layout).map((s) => s.number);
const upTo = (n) => Array.from({ length: n }, (_, i) => i + 1);
/** The builder's checks must agree with what the API accepts. */
const agree = (layout) => {
  const clean = builder.problemsOf(layout).length === 0;
  assert.equal(seatLayoutSchema.safeParse(layout).success, clean, JSON.stringify(builder.problemsOf(layout)));
  return clean;
};

// Presets for vehicles that predate stored layouts: seats 1..n, row sizes as they were drawn before.
for (let capacity = 1; capacity <= 60; capacity++) {
  const layout = presetLayout(capacity);
  assert.deepEqual(numbers(layout), upTo(capacity));
  assert.equal(seats.capacityOf(layout), capacity);
  assert.ok(agree(layout));
}
for (const [capacity, sizes] of [
  [11,[3,3,3,2]], [13,[3,3,3,3,1]], [15,[3,3,3,3,3]],
  [16,[4,4,4,4]], [18,[4,4,4,4,2]], [25,[4,4,4,4,4,4,1]],
]) {
  const { rows } = presetLayout(capacity);
  assert.deepEqual(rows.map((row) => row.seats.filter(Boolean).length), sizes);
  assert.ok(rows.every((row) => row.seats.length - row.aisle === 2));
}

// Every pattern the builder offers is valid, sequential and correctly counted.
for (const front of [0, 1, 2]) for (const left of [1, 2, 3]) for (const right of [0, 1, 2, 3]) for (const rear of [0, 3, 6]) {
  const layout = builder.generateLayout({ driverSide: 'right', front, rows: 4, left, right, rear });
  const total = front + 4 * (left + right) + rear;
  assert.deepEqual(numbers(layout), upTo(total));
  assert.equal(seats.capacityOf(layout), total);
  assert.equal(sellableSeats(layout).length, total);
  assert.ok(agree(layout));
}

// Editing: numbers of untouched seats never change.
const base = builder.generateLayout({ driverSide: 'right', front: 2, rows: 3, left: 1, right: 2, rear: 4 });
assert.equal(seats.capacityOf(base), 15);
const crew = builder.setConductor(base, '0:0');
assert.equal(builder.conductorPosition(crew), '0:0');
assert.equal(seats.capacityOf(crew), 14, 'conductor seat is not sold');
const cab = builder.setConductor(crew, 'front');
assert.deepEqual([builder.conductorPosition(cab), builder.frontPassengers(cab), seats.capacityOf(cab)], ['front', 2, 15]);
assert.deepEqual(numbers(builder.setConductor(cab, 'none')).sort((a, b) => a - b), upTo(15));
assert.equal(builder.frontPassengers(builder.setFrontPassengers(cab, 0)), 0);
assert.equal(builder.conductorPosition(builder.setFrontPassengers(cab, 0)), 'front');
assert.deepEqual(builder.setBank(base, 0, 'left', 2).rows[0].seats.map((s) => s.number), [3, 16, 4, 5]);
assert.deepEqual(builder.setBank(base, 0, 'right', 0).rows[0], { seats: [{ type: 'seat', number: 3 }], aisle: null });
assert.deepEqual(builder.moveRow(base, 0, 1).rows[1], base.rows[0]);
assert.equal(seats.capacityOf(builder.addRow(base)), 18);
assert.equal(builder.removeRow(base, 3).rows.length, 3);
const trimmed = builder.removeCell(base, { row: 0, index: 0 });
assert.deepEqual([trimmed.rows[0].aisle, trimmed.rows[0].seats.length], [null, 2]);
assert.deepEqual(numbers(builder.renumber(builder.moveRow(base, 0, 1))), upTo(15));
for (const layout of [crew, cab, trimmed, builder.addRow(base), builder.setBank(base, 0, 'left', 2)]) assert.ok(agree(layout));
const relabel = (label) => builder.setCell(base, { row: 0, index: 0 }, { type: 'seat', number: 3, label });
assert.ok(agree(relabel('A1')));
assert.ok(!agree(relabel('4')), 'a label may not repeat another seat');
assert.ok(!agree(builder.setCell(base, { row: 0, index: 0 }, { type: 'seat', number: 4 })));
assert.ok(!agree(builder.setCell(base, { row: 0, index: 0 }, { type: 'seat', number: 0 })));
assert.ok(!agree({ ...base, rows: [{ seats: [null], aisle: null }] }));

// Status priority, counts and selection.
const layout = builder.setCell(presetLayout(11), { row: 0, index: 0 }, { type: 'seat', number: 1, label: 'A1', blocked: true });
const trip = { bookedSeats: [2], packedSeats: [3], reservedSeats: [4], unavailableSeats: [5] };
const all = { layout, ...trip, selected: [1, 2, 3, 4, 5, 6] };
assert.deepEqual(seats.passengerSeats(layout).slice(0, 7).map((s) => seats.statusOf(s, all)),
  ['unavailable', 'booked', 'packed', 'reserved', 'unavailable', 'selected', 'available']);
assert.deepEqual(seats.counts(all), { available: 5, booked: 1, selected: 1, reserved: 1, packed: 1, unavailable: 2 });
assert.deepEqual(seats.stillFree([1, 2, 3, 4, 5, 6, 99], layout, trip), [6]);
assert.deepEqual(seats.labelsFor([1, 2], layout), ['A1', '2']);
assert.equal(seats.ticketSeats([{ seatNumber: 1, seatLabel: 'A1' }, { seatNumber: 2, seatLabel: null }]), 'A1, 2');

// Seat size: rows always fit, and seats stay compact on tablets.
for (const screen of [320, 360, 412, 768, 1024]) for (const shape of [presetLayout(11), presetLayout(25), base]) {
  const available = screen - 80;
  const width = seats.seatWidth(shape, available);
  assert.ok(width >= 32 && width <= 52, `${screen}: ${width}`);
  assert.ok(seats.cabinWidth(shape, width) <= available);
}
console.log('Shared seat module, presets, builder, validation parity, status priority and sizing passed');
