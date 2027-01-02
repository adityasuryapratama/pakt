// Pure validator & sanitizer for AI-generated task split outputs (zero dependencies)
const VALID_LEVELS = new Set(['light', 'med', 'heavy']);
const LEVEL_PTS = { light: 1, med: 2, heavy: 3 };
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(str) {
  if (typeof str !== 'string') return false;
  const trimmed = str.trim();
  if (!ISO_DATE_RE.test(trimmed)) return false;
  const d = new Date(`${trimmed}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === trimmed;
}

function addDaysIso(iso, days) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function clampDate(iso, minIso, maxIso) {
  if (!isValidIsoDate(iso)) return minIso;
  if (iso < minIso) return minIso;
  if (maxIso && iso > maxIso) return maxIso;
  return iso;
}

function spreadDate(idx, count, startIso, endIso) {
  if (count <= 1 || !endIso || endIso <= startIso) return startIso;
  const startMs = new Date(`${startIso}T12:00:00Z`).getTime();
  const endMs = new Date(`${endIso}T12:00:00Z`).getTime();
  const ratio = idx / (count - 1);
  return new Date(startMs + Math.round((endMs - startMs) * ratio)).toISOString().slice(0, 10);
}

function validateSplitTasks(rawTasks, { todayStr, dueStr = '', maxTasks = 8 } = {}) {
  if (!Array.isArray(rawTasks) || rawTasks.length === 0) return [];

  const minIso = isValidIsoDate(todayStr) ? todayStr : new Date().toISOString().slice(0, 10);
  let maxIso = '';
  if (isValidIsoDate(dueStr)) {
    const startMs = new Date(`${minIso}T12:00:00Z`).getTime();
    const rawEndMs = new Date(`${dueStr}T12:00:00Z`).getTime();
    // Preserve at least 1-day anti-deadliner buffer when timeline >= 2 days
    maxIso = rawEndMs - startMs >= 2 * 86400000 ? addDaysIso(dueStr, -1) : (dueStr >= minIso ? dueStr : minIso);
  } else {
    maxIso = addDaysIso(minIso, 14);
  }

  const seenTitles = new Set();
  const cleaned = [];

  for (let i = 0; i < rawTasks.length && cleaned.length < maxTasks; i++) {
    const tk = rawTasks[i];
    if (!tk || typeof tk !== 'object') continue;

    const title = String(tk.title || '').replace(/\s+/g, ' ').trim().slice(0, 72);
    if (!title) continue;
    const titleKey = title.toLowerCase();
    if (seenTitles.has(titleKey)) continue;
    seenTitles.add(titleKey);

    const rawLevel = String(tk.level || '').toLowerCase().trim();
    const level = VALID_LEVELS.has(rawLevel) ? rawLevel : 'med';

    const parsedPts = Math.round(Number(tk.pts));
    const pts = [1, 2, 3].includes(parsedPts) ? parsedPts : LEVEL_PTS[level];

    const fallbackDue = spreadDate(cleaned.length, Math.min(rawTasks.length, maxTasks), minIso, maxIso);
    const due = isValidIsoDate(tk.due) ? clampDate(tk.due.trim(), minIso, maxIso) : fallbackDue;
    const note = String(tk.note || '').replace(/\s+/g, ' ').trim().slice(0, 220);

    const rawSubs = Array.isArray(tk.subtasks) ? tk.subtasks : [];
    const seenSubs = new Set();
    const subtasks = [];
    for (let j = 0; j < rawSubs.length && subtasks.length < 8; j++) {
      const sub = rawSubs[j];
      const subTitle = (typeof sub === 'object' && sub ? String(sub.title || '') : String(sub || ''))
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 90);
      if (!subTitle) continue;
      const subKey = subTitle.toLowerCase();
      if (seenSubs.has(subKey)) continue;
      seenSubs.add(subKey);
      const subDue = typeof sub === 'object' && sub && isValidIsoDate(sub.due)
        ? clampDate(sub.due.trim(), minIso, due)
        : due;
      subtasks.push({ title: subTitle, due: subDue });
    }

    cleaned.push({ title, level, pts, due, note, subtasks });
  }

  return cleaned;
}

module.exports = {
  isValidIsoDate,
  clampDate,
  validateSplitTasks,
};
