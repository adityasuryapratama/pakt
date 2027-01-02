const test = require('node:test');
const assert = require('node:assert/strict');
const { validateSplitTasks, isValidIsoDate, clampDate } = require('../../api/lib/validateSplit');

test('isValidIsoDate rejects impossible calendar dates', () => {
  assert.equal(isValidIsoDate('2027-01-15'), true);
  assert.equal(isValidIsoDate('2027-02-30'), false);
  assert.equal(isValidIsoDate('15-01-2027'), false);
  assert.equal(isValidIsoDate(''), false);
});

test('clampDate enforces [minIso, maxIso] bounds', () => {
  assert.equal(clampDate('2027-01-01', '2027-01-05', '2027-01-10'), '2027-01-05');
  assert.equal(clampDate('2027-01-20', '2027-01-05', '2027-01-10'), '2027-01-10');
  assert.equal(clampDate('2027-01-07', '2027-01-05', '2027-01-10'), '2027-01-07');
});

test('validateSplitTasks deduplicates titles, clamps pts, and enforces H-1 buffer', () => {
  const result = validateSplitTasks(
    [
      {
        title: 'Research & Outline',
        level: 'light',
        pts: 99, // invalid -> falls back to level (1)
        due: '2026-12-20', // past -> clamped to today
        note: 'Gather references',
        subtasks: [
          { title: 'Collect sources', due: '2027-01-25' },
          { title: 'collect sources', due: '2027-01-05' }, // duplicate
        ],
      },
      {
        title: 'research & outline', // duplicate task
        level: 'heavy',
        pts: 3,
      },
      {
        title: 'Final QA & Revision',
        level: 'INVALID_LEVEL',
        pts: -4, // invalid -> falls back to 'med' (2)
        due: '2027-01-20', // equals deadline -> clamped to H-1 (2027-01-19)
        subtasks: [{ title: 'Check citations', due: '2027-01-20' }],
      },
    ],
    { todayStr: '2027-01-02', dueStr: '2027-01-20' }
  );

  assert.equal(result.length, 2);

  assert.equal(result[0].title, 'Research & Outline');
  assert.equal(result[0].level, 'light');
  assert.equal(result[0].pts, 1);
  assert.equal(result[0].due, '2027-01-02');
  assert.equal(result[0].subtasks.length, 1);
  assert.equal(result[0].subtasks[0].due, '2027-01-02');

  assert.equal(result[1].title, 'Final QA & Revision');
  assert.equal(result[1].level, 'med');
  assert.equal(result[1].pts, 2);
  assert.equal(result[1].due, '2027-01-19');
  assert.equal(result[1].subtasks[0].due, '2027-01-19');
});

test('validateSplitTasks handles empty or malformed inputs safely', () => {
  assert.deepEqual(validateSplitTasks(null), []);
  assert.deepEqual(validateSplitTasks([]), []);
  assert.deepEqual(validateSplitTasks([null, 'bad', { title: '   ' }]), []);
});
