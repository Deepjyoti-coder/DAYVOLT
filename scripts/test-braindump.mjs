import assert from 'node:assert/strict';
import { parseBrainDump, extractDurationMinutes } from '../public/braindump.js';

const systems = [
  { id: 'study', name: 'Study', color: '#b7a3ff', icon: 'book' },
  { id: 'fitness', name: 'Fitness', color: '#c8fa68', icon: 'dumbbell' },
  { id: 'selfcare', name: 'Self-care', color: '#ffa6c9', icon: 'sparkle' },
  { id: 'career', name: 'Career', color: '#8dcaff', icon: 'brief' },
  { id: 'life', name: 'Life', color: '#ffc391', icon: 'heart' },
  { id: 'music', name: 'Guitar Practice', color: '#7df0c4', icon: 'sparkle' },
];

// 1. Duration extraction variations
assert.equal(extractDurationMinutes('studied python for 2 hours'), 120);
assert.equal(extractDurationMinutes('workout for 45 minutes'), 45);
assert.equal(extractDurationMinutes('deep work 1h 30m'), 90);
assert.equal(extractDurationMinutes('read for half an hour'), 30);
assert.equal(extractDurationMinutes('skincare done'), 0);

// 2. User example sentence with multiple activities
const example = 'Studied Python for 2 hours, completed workout for 45 minutes and did skincare.';
const parsed = parseBrainDump(example, {
  systems,
  dailyTasks: [
    { id: 't-study', title: 'Study Python', category: 'study', minutes: 60 },
    { id: 't-gym', title: 'Daily Workout', category: 'fitness', minutes: 30 },
  ],
  completedLogs: {},
});
assert.equal(parsed.length, 3);
assert.equal(parsed[0].category, 'study');
assert.equal(parsed[0].minutes, 120);
assert.equal(parsed[0].matchedTaskId, 't-study');
assert.equal(parsed[1].category, 'fitness');
assert.equal(parsed[1].minutes, 45);
assert.equal(parsed[1].matchedTaskId, 't-gym');
assert.equal(parsed[2].category, 'selfcare');

// 3. Typo tolerance & custom category detection
const typos = parseBrainDump('studyd math 30m, wrkout 20m, guitar practice 40m', { systems });
assert.equal(typos[0].category, 'study');
assert.equal(typos[1].category, 'fitness');
assert.equal(typos[2].category, 'music');

// 4. Duplicate detection against already completed logs today
const dupCheck = parseBrainDump('Studied Python for 60 min, meditated 15 min', {
  systems,
  dailyTasks: [],
  completedLogs: { t1: { title: 'Studied Python', category: 'study', minutes: 60 } },
});
assert.equal(dupCheck[0].isDuplicate, true);
assert.equal(dupCheck[0].includeByDefault, false);
assert.equal(dupCheck[0].estimatedXp, 0);
assert.equal(dupCheck[1].isDuplicate, false);
assert.equal(dupCheck[1].includeByDefault, true);

// 5. Ambiguous entry requires confirmation (not silently checked)
const ambig = parseBrainDump('xyzabc stuff', { systems });
assert.equal(ambig[0].uncertain, true);
assert.equal(ambig[0].includeByDefault, false);

console.log('All Brain Dump tests passed: durations, multi-activity parsing, task matching, typo tolerance, custom categories, duplicates, and uncertainty guard.');
