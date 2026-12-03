// Review 03/12 R1 (ops wave 1 PR B): every v2 write sets changedAt on the project doc (Owner
// writes also move updatedAt), so a return to the tab re-reads only projects whose stamp moved.
// Pure.
const msOf = (v) => {
  if (v == null) return '';
  if (typeof v.toMillis === 'function') return String(v.toMillis());
  const t = typeof v === 'number' ? v : Date.parse(v);
  return Number.isNaN(t) ? '' : String(t);
};

/** 'updatedAtMs|changedAtMs' of a project doc ('|' when it has neither). */
export function stampOf(data) {
  return `${msOf(data?.updatedAt)}|${msOf(data?.changedAt)}`;
}

/** Projects to re-read: stamp moved, or unknown before / now, or empty ('|'). */
export function changedSince(prev, next, pids) {
  return pids.filter((pid) => {
    const a = prev?.[pid];
    const b = next?.[pid];
    return !a || !b || a === '|' || a !== b;
  });
}

/** Stamps after a reload: the new stamp only for `current` pids (re-read or unchanged); others keep the old one. */
export function keepStamps(prev, next, current) {
  const out = { ...(prev || {}) };
  for (const pid of current) if (next?.[pid] != null) out[pid] = next[pid];
  return out;
}
