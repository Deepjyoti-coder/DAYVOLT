import assert from 'node:assert/strict';
import {
  computeVoltScore,
  compareLeaderboardEntries,
  localDateKey,
  shiftDateKey,
  dayOfWeekUTC,
  sanitizeRestDays,
  MAX_DAILY_SCORED_XP,
} from '../server/scoring.js';

// 1. Timezone midnight boundary tests
const utcLateNight = new Date('2026-12-23T22:30:00.000Z');
assert.equal(localDateKey(utcLateNight, 'UTC'), '2026-12-23');
assert.equal(localDateKey(utcLateNight, 'Asia/Kolkata'), '2026-12-24'); // UTC+5:30 crosses midnight!
assert.equal(localDateKey(utcLateNight, 'America/New_York'), '2026-12-23'); // UTC-5
assert.equal(localDateKey(utcLateNight, 'Invalid/Zone'), '2026-12-23'); // Safe fallback to UTC

// 2. Rest days capped at 2/week
assert.deepEqual(sanitizeRestDays([0, 6, 3, 2, 6]), [0, 6]);
assert.deepEqual(sanitizeRestDays([-1, 9, 'bad']), []);

// 3. Empty user scores 0 with selfReported = true
const ref = '2026-12-23';
const empty = computeVoltScore({
  tasks: [{ id: 't1', title: 'Study', category: 'study', start: '2026-12-01', repeat: true, days: [0, 1, 2, 3, 4, 5, 6] }],
  done: {},
  goals: [],
  periodType: 'weekly',
  category: 'consistent',
  createdAt: '2026-11-01T00:00:00Z',
  referenceDate: ref,
});
assert.equal(empty.voltScore, 0);
assert.equal(empty.earnedXp, 0);
assert.equal(empty.selfReported, true);

// 4. Perfect 7-day consistency reaches high normalized score (<= 100)
const done7 = {};
for (let i = 0; i < 7; i++) {
  const d = shiftDateKey(ref, -i);
  done7[d] = {
    t1: { title: 'Study Python', category: 'study', minutes: 45 },
    t2: { title: 'Workout', category: 'fitness', minutes: 30 },
    t3: { title: 'Skincare', category: 'selfcare', minutes: 15 },
  };
}
const tasks = [
  { id: 't1', title: 'Study Python', category: 'study', start: '2026-12-01', repeat: true, days: [0, 1, 2, 3, 4, 5, 6] },
  { id: 't2', title: 'Workout', category: 'fitness', start: '2026-12-01', repeat: true, days: [0, 1, 2, 3, 4, 5, 6] },
  { id: 't3', title: 'Skincare', category: 'selfcare', start: '2026-12-01', repeat: true, days: [0, 1, 2, 3, 4, 5, 6] },
];
const full = computeVoltScore({
  tasks, done: done7, goals: [{ id: 'g1', title: 'Finish course', category: 'study', current: 10, target: 10 }],
  periodType: 'weekly', category: 'consistent', createdAt: '2026-11-01T00:00:00Z', referenceDate: ref,
});
assert.ok(full.voltScore >= 95 && full.voltScore <= 100, `Expected >=95, got ${full.voltScore}`);
assert.equal(full.activeDays, 7);
assert.equal(full.completionScore, 40);
assert.equal(full.consistencyScore, 30);
assert.equal(full.streakScore, 10);

// 5. Scheduled rest days are NOT penalized
const restDayDow = dayOfWeekUTC(shiftDateKey(ref, -2));
const doneWithRest = { ...done7 };
delete doneWithRest[shiftDateKey(ref, -2)];
const withRest = computeVoltScore({
  tasks, done: doneWithRest, goals: [{ id: 'g1', title: 'Finish course', category: 'study', current: 10, target: 10 }],
  periodType: 'weekly', category: 'consistent', restDays: [restDayDow], createdAt: '2026-11-01T00:00:00Z', referenceDate: ref,
});
const withoutRest = computeVoltScore({
  tasks, done: doneWithRest, goals: [{ id: 'g1', title: 'Finish course', category: 'study', current: 10, target: 10 }],
  periodType: 'weekly', category: 'consistent', restDays: [], createdAt: '2026-11-01T00:00:00Z', referenceDate: ref,
});
assert.ok(withRest.voltScore > withoutRest.voltScore, 'Rest day must protect consistency and streak');

// 6. Anti-gaming: trivial repeated tasks & daily XP cap
const spamDone = {};
spamDone[ref] = {};
for (let i = 0; i < 15; i++) {
  spamDone[ref]['s' + i] = { title: 'Drink water', category: 'life', minutes: 1 };
}
const spamScore = computeVoltScore({
  tasks: [], done: spamDone, goals: [], periodType: 'weekly', category: 'consistent',
  createdAt: '2026-11-01T00:00:00Z', referenceDate: ref,
});
assert.equal(spamScore.earnedXp, 20, 'Repeated identical titles on same day only award 1x XP');

const diverseCapDone = {};
diverseCapDone[ref] = {};
for (let i = 0; i < 12; i++) {
  diverseCapDone[ref]['u' + i] = { title: `Unique activity ${i}`, category: 'study', minutes: 15 };
}
const capScore = computeVoltScore({
  tasks: [], done: diverseCapDone, goals: [], periodType: 'weekly', category: 'consistent',
  createdAt: '2026-11-01T00:00:00Z', referenceDate: ref,
});
assert.equal(capScore.earnedXp, MAX_DAILY_SCORED_XP, 'Daily scored XP capped at 120');

// 7. Newcomer fairness ramp (day 1 user gets newcomer confidence & ramp factor)
const newcomer = computeVoltScore({
  tasks: [{ id: 't1', title: 'Study', category: 'study', start: ref, repeat: false }],
  done: { [ref]: { t1: { title: 'Study', category: 'study', minutes: 60 } } },
  goals: [], periodType: 'weekly', category: 'consistent',
  createdAt: `${ref}T06:00:00Z`, referenceDate: ref,
});
assert.equal(newcomer.confidence, 'newcomer');
assert.ok(newcomer.voltScore < full.voltScore, 'Day-1 newcomer should not trivially beat 7-day consistent user');

// 8. Comeback Champions rewards upward rebound
const comebackDone = {};
for (let i = 0; i < 6; i++) {
  comebackDone[shiftDateKey(ref, -i)] = { a: { title: 'Study', category: 'study', minutes: 40 } };
}
const comeback = computeVoltScore({
  tasks: [], done: comebackDone, goals: [], periodType: 'weekly', category: 'comeback',
  createdAt: '2026-11-01T00:00:00Z', referenceDate: ref,
});
assert.ok(comeback.comebackDelta > 0 && comeback.voltScore > 0);

// 9. Deterministic tie-breaking
const tied = [
  { userId: 'u2', voltScore: 80, earnedXp: 100, activeDays: 5, joinedAt: '2026-10-02T00:00:00Z' },
  { userId: 'u1', voltScore: 80, earnedXp: 100, activeDays: 5, joinedAt: '2026-10-01T00:00:00Z' },
  { userId: 'u3', voltScore: 80, earnedXp: 120, activeDays: 5, joinedAt: '2026-10-05T00:00:00Z' },
].sort(compareLeaderboardEntries);
assert.deepEqual(tied.map((x) => x.userId), ['u3', 'u1', 'u2']);

console.log('All scoring tests passed: timezone boundaries, rest days, anti-gaming caps, newcomer ramp, comeback score, and deterministic tie-breaking.');
