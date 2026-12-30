import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSES, DAYS, PERIODS, TEACHERS, conflicts, solve, substitutes } from '../src/domain.ts';

const hours = Object.values(TEACHERS).reduce((n, t) => n + t.hours * t.classes.length, 0);

test('the week never needs more periods than it has', () => assert.ok(hours <= CLASSES.length * DAYS.length * PERIODS));
test('fifty timetables: all lessons placed, no conflicts', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const plan = solve({}, seed);
    assert.ok(plan, `seed ${seed}`);
    assert.equal(plan.length, hours);
    assert.equal(conflicts(plan), 0);
  }
});
test('days off are respected', () => {
  const off = { sci: [2], ara1: [0, 1], pe: [4] };
  const plan = solve(off, 7)!;
  assert.equal(plan.length, hours);
  assert.equal(conflicts(plan, off), 0);
});
test('an impossible request is refused quickly', () => {
  const start = performance.now();
  assert.equal(solve({ sci: [0, 1, 2] }), null);
  assert.ok(performance.now() - start < 1000);
});
test('a substitute is free and not absent', () => {
  const plan = solve({}, 3)!, lesson = plan[0]!;
  const list = substitutes(plan, new Set([lesson.teacher]), lesson.day, lesson.period, TEACHERS[lesson.teacher]!.subject);
  assert.equal(list.includes(lesson.teacher), false);
  for (const t of list) assert.equal(plan.some(l => l.teacher === t && l.day === lesson.day && l.period === lesson.period), false);
});
