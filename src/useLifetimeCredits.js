// Review 03/12 S2: lifetime credit per person for pages other than Credits (Coaching, Team),
// with the same rule as Credits: closed years from the frozen snapshots, open years live.
// Owner only reads year docs; others get the live figure, as before.
// `compute(projects, period, dirIndex)` = App's computeWorkspaceCredits (kept in App.jsx).
import { useEffect, useMemo, useState } from 'react';
import { creditPeriodYears, LIFETIME } from './creditYears.js';
import { lifetimeReport, reportFromSnapshot } from './creditYearClose.js';
import { loadCreditYearDocs, loadYearSnapshot } from './creditYearsStore';
import { currentYearVN } from './vnDate.js';

export function useLifetimeCredits({ projects, dirIndex, isOwner, compute }) {
  const [closedYears, setClosedYears] = useState([]);
  const [snaps, setSnaps] = useState({});
  useEffect(() => {
    if (!isOwner) { setClosedYears([]); return undefined; }
    let alive = true;
    loadCreditYearDocs()
      .then((docs) => { if (alive) setClosedYears(Object.keys(docs).map(Number).filter((y) => docs[y]?.status === 'closed')); })
      .catch((e) => console.warn('[lifetime credits] year docs failed', e));
    return () => { alive = false; };
  }, [isOwner]);
  useEffect(() => {
    for (const y of closedYears) {
      if (snaps[y]) continue;
      loadYearSnapshot(y)
        .then((sn) => setSnaps((c) => ({ ...c, [y]: reportFromSnapshot({ year: y, people: sn.people, projects: sn.projects }) })))
        .catch((e) => console.warn('[lifetime credits] snapshot failed', y, e));
    }
  }, [closedYears, snaps]);
  return useMemo(() => {
    const years = [...new Set([...creditPeriodYears(projects, currentYearVN()), ...closedYears])];
    const r = lifetimeReport({
      years, closedYears, snapOf: (y) => snaps[y] || null,
      liveOf: (y) => compute(projects, y, dirIndex),
      liveLifetime: () => compute(projects, LIFETIME, dirIndex),
    });
    return { perPic: r.perPic, loading: closedYears.some((y) => !snaps[y]) };
  }, [projects, dirIndex, closedYears, snaps, compute]);
}
