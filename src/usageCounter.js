// Review 03/12 R1 (ops wave 1 PR B): approximate count of Firestore document reads per
// Vietnam day, added with increment() to workspaces/main/usage/{YYYY-MM-DD} so the Owner
// sees how close the workspace is to the Spark limit. The Firebase Console is the truth.
// Pure core; the shim wires `flush`.
import { todayVN } from './vnDate.js';

export const SPARK_DAILY_READS = 50000;
export const USAGE_AMBER = 30000;
export const USAGE_RED = 40000;
export const FLUSH_EVERY_MS = 5 * 60 * 1000;

export function usageLevel(reads) {
  const n = Number(reads) || 0;
  if (n >= USAGE_RED) return 'red';
  if (n >= USAGE_AMBER) return 'amber';
  return 'ok';
}

/** flush(day, n) -> Promise; now() -> ms. */
export function createUsageCounter({ flush, now = () => Date.now() }) {
  const pending = new Map(); // day -> reads
  let lastFlush = 0;
  let busy = false;
  const add = (n) => {
    const k = Number(n);
    if (!Number.isFinite(k) || k <= 0) return;
    const day = todayVN(new Date(now()));
    pending.set(day, (pending.get(day) || 0) + Math.round(k));
  };
  const flushNow = async () => {
    if (busy || !pending.size) return;
    busy = true;
    lastFlush = now();
    const batch = [...pending.entries()];
    pending.clear();
    try {
      for (let i = 0; i < batch.length; i++) {
        const [day, n] = batch[i];
        try {
          await flush(day, n);
        } catch (e) {
          for (const [d, m] of batch.slice(i)) pending.set(d, (pending.get(d) || 0) + m);
          console.warn('[usage] flush failed', e);
          return;
        }
      }
    } finally {
      busy = false;
    }
  };
  const maybeFlush = async () => {
    if (lastFlush && now() - lastFlush < FLUSH_EVERY_MS) return;
    await flushNow();
  };
  return { add, flushNow, maybeFlush };
}

/** Activity log window: the filtered project only, else the first `shown` projects. */
export function activityLoadIds(ids, projectId, shown) {
  if (projectId) return ids.includes(projectId) ? [projectId] : [];
  return ids.slice(0, shown);
}
