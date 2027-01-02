// Pure, zero-dependency analytics calculations for Showd task data
function computeTaskMetrics(tasks = [], memberIds = [], nowMs = Date.now()) {
  const list = Array.isArray(tasks) ? tasks.filter((t) => t && typeof t === 'object') : [];
  const total = list.length;
  const doneTasks = list.filter((t) => t.status === 'done');
  const openTasks = list.filter((t) => t.status !== 'done');

  const completionRate = total > 0 ? Math.round((doneTasks.length / total) * 1000) / 10 : 0;

  const overdueOpen = openTasks.filter((t) => {
    if (!t.due) return false;
    const dueMs = new Date(t.due).getTime();
    return !Number.isNaN(dueMs) && dueMs < nowMs;
  });
  const overduePct = openTasks.length > 0 ? Math.round((overdueOpen.length / openTasks.length) * 1000) / 10 : 0;

  // On-time completion rate (strictly based on tasks that carry real completedAtMs + due)
  const onTimeEligible = doneTasks.filter((t) => typeof t.completedAtMs === 'number' && t.due && !Number.isNaN(new Date(t.due).getTime()));
  const onTimeCount = onTimeEligible.filter((t) => t.completedAtMs <= new Date(t.due).getTime()).length;
  const onTimeRate = onTimeEligible.length > 0 ? Math.round((onTimeCount / onTimeEligible.length) * 1000) / 10 : null;

  // Average completion duration in hours (strictly tasks with both createdAtMs & completedAtMs)
  const durationEligible = doneTasks.filter((t) => typeof t.createdAtMs === 'number' && typeof t.completedAtMs === 'number' && t.completedAtMs >= t.createdAtMs);
  const avgCompletionHours = durationEligible.length > 0
    ? Math.round((durationEligible.reduce((s, t) => s + (t.completedAtMs - t.createdAtMs) / 3600000, 0) / durationEligible.length) * 10) / 10
    : null;

  // Weighted workload distribution & imbalance
  const workloadByMember = {};
  (Array.isArray(memberIds) ? memberIds : []).forEach((id) => { workloadByMember[id] = 0; });
  list.forEach((t) => {
    if (!t.ownerId) return;
    const pts = [1, 2, 3].includes(Math.round(Number(t.pts))) ? Math.round(Number(t.pts)) : 2;
    workloadByMember[t.ownerId] = (workloadByMember[t.ownerId] || 0) + pts;
  });
  const loads = Object.values(workloadByMember);
  const workloadSpread = loads.length >= 2 ? Math.max(...loads) - Math.min(...loads) : 0;
  let workloadStdDev = 0;
  if (loads.length >= 2) {
    const mean = loads.reduce((a, b) => a + b, 0) / loads.length;
    const variance = loads.reduce((s, x) => s + (x - mean) ** 2, 0) / loads.length;
    workloadStdDev = Math.round(Math.sqrt(variance) * 100) / 100;
  }

  const totalReschedules = list.reduce((s, t) => s + (Number(t.rescheduleCount) > 0 ? Number(t.rescheduleCount) : 0), 0);

  return {
    total,
    doneCount: doneTasks.length,
    openCount: openTasks.length,
    completionRate,
    overdueCount: overdueOpen.length,
    overduePct,
    onTimeRate,
    onTimeSampleSize: onTimeEligible.length,
    avgCompletionHours,
    durationSampleSize: durationEligible.length,
    workloadByMember,
    workloadSpread,
    workloadStdDev,
    totalReschedules,
  };
}

module.exports = { computeTaskMetrics };
