const test = require('node:test');
const assert = require('node:assert/strict');
const { computeTaskMetrics } = require('../../api/lib/taskAnalytics');

test('computeTaskMetrics computes completion, overdue, on-time, duration, and workload metrics accurately', () => {
  const nowMs = new Date('2027-01-10T12:00:00Z').getTime();
  const tasks = [
    {
      status: 'done',
      ownerId: 'u1',
      pts: 3,
      due: '2027-01-08T18:00:00Z',
      createdAtMs: new Date('2027-01-05T12:00:00Z').getTime(),
      completedAtMs: new Date('2027-01-07T12:00:00Z').getTime(), // 48h, on time
      rescheduleCount: 0,
    },
    {
      status: 'done',
      ownerId: 'u2',
      pts: 2,
      due: '2027-01-06T18:00:00Z',
      createdAtMs: new Date('2027-01-05T12:00:00Z').getTime(),
      completedAtMs: new Date('2027-01-08T12:00:00Z').getTime(), // 72h, late
      rescheduleCount: 1,
    },
    {
      status: 'doing',
      ownerId: 'u2',
      pts: 1,
      due: '2027-01-09T18:00:00Z', // overdue
      rescheduleCount: 2,
    },
    {
      status: 'todo',
      ownerId: 'u1',
      pts: 2,
      due: '2027-01-15T18:00:00Z', // not overdue
      rescheduleCount: 0,
    },
  ];

  const m = computeTaskMetrics(tasks, ['u1', 'u2'], nowMs);

  assert.equal(m.total, 4);
  assert.equal(m.doneCount, 2);
  assert.equal(m.openCount, 2);
  assert.equal(m.completionRate, 50);
  assert.equal(m.overdueCount, 1);
  assert.equal(m.overduePct, 50);
  assert.equal(m.onTimeRate, 50);
  assert.equal(m.onTimeSampleSize, 2);
  assert.equal(m.avgCompletionHours, 60);
  assert.equal(m.durationSampleSize, 2);
  assert.deepEqual(m.workloadByMember, { u1: 5, u2: 3 });
  assert.equal(m.workloadSpread, 2);
  assert.equal(m.workloadStdDev, 1);
  assert.equal(m.totalReschedules, 3);
});

test('computeTaskMetrics returns null for metrics lacking timestamp samples instead of fake zeros', () => {
  const m = computeTaskMetrics([{ status: 'done', ownerId: 'u1', pts: 2 }]);
  assert.equal(m.completionRate, 100);
  assert.equal(m.onTimeRate, null);
  assert.equal(m.onTimeSampleSize, 0);
  assert.equal(m.avgCompletionHours, null);
  assert.equal(m.durationSampleSize, 0);
});
