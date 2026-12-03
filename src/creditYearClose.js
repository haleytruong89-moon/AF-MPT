// G3 (spec docs/superpowers/specs/2026-11-25-credit-by-year-design.md): year-end credit
// snapshot. Pure. The Owner closes a credit year: the year's credit (computed as in G2) is
// frozen into workspaces/{wid}/creditYears/{Y} + people/{id} + projects/{pid}; reports for a
// closed year read the snapshot; Lifetime = closed years from snapshots + open years live.
import { closeYearOf } from './creditYears.js';
import { effortMatrix } from './effortReport.js';
import { krUnlockedMet, krTotal } from './keyResults.js';

export const CREDIT_TZ = 'Asia/Ho_Chi_Minh';
const arr = (v) => (Array.isArray(v) ? v : []);
const r2 = (n) => Math.round(n * 100) / 100;
const r1 = (n) => Math.round(n * 10) / 10;

function eachTask(project, fn) {
  for (const pg of arr(project?.programs)) for (const ws of arr(pg.workstreams)) for (const t of arr(ws.tasks)) fn(t, pg, ws);
}

/**
 * Things to look at before closing year Y (the Owner may close anyway):
 *  submitted: tasks waiting for approval (they will count in the year they are approved);
 *  noDate: tasks Completed with no close date counted in Y through the project's credit year;
 *  unlocked: projects with credit in Y whose weights are not locked.
 * perProject = Map<pid, { project, breakdown }> for year Y (computeWorkspaceCredits).
 * Task 6 (R-n): kr = { krs, splits } of year Y -> krUnlocked: met KRs without a locked split.
 * Unlike the lists above, krUnlocked blocks the close (yearCloseRefusal).
 */
export function yearPrecheck(projects, year, perProject = new Map(), kr = null) {
  const submitted = [];
  const noDate = [];
  const unlocked = [];
  for (const p of Object.values(projects || {})) {
    if (!p) continue;
    eachTask(p, (t, pg, ws) => {
      const ref = { pid: p.id, projectName: p.name, taskId: t.id, taskName: t.name, where: `${pg.name} › ${ws.name}` };
      if (t.status === 'Submitted') submitted.push(ref);
      else if (t.status === 'Completed' && !t.approvedAt && closeYearOf(t, p) === year) noDate.push(ref);
    });
    if (perProject.has(p.id) && !p.weightsLocked) unlocked.push({ pid: p.id, name: p.name });
  }
  const krUnlocked = kr ? krUnlockedMet(kr.krs, kr.splits, year) : [];
  return { submitted, noDate, unlocked, krUnlocked };
}

/** Why year close must stop (R-n), one line per met KR without a locked split; null = may close. */
export function yearCloseRefusal(pc) {
  const list = arr(pc?.krUnlocked);
  if (!list.length) return null;
  return list.map((k) => `Lock the split of KR “${k.name}” first.`).join('\n');
}

/**
 * KR credit by uid (krCreditFor) -> Map<personKey, { name, cp, kr }> for reports.
 * personOfUid(uid) -> { personKey, name } | null (unknown uid: key = uid, name = uid).
 */
export function krByPerson(krCredit, personOfUid = () => null) {
  const out = new Map();
  for (const [uid, list] of krCredit || new Map()) {
    const who = personOfUid(uid) || null;
    const key = who?.personKey || uid;
    if (!out.has(key)) out.set(key, { name: who?.name || uid, cp: 0, kr: [] });
    const e = out.get(key);
    e.kr = e.kr.concat(list);
    e.cp = krTotal(e.kr);
  }
  return out;
}

/** Sum several krPerPic maps (one per year) into one (Lifetime). */
export function mergeKrPerPic(maps) {
  const out = new Map();
  for (const m of maps) {
    for (const [k, v] of m || new Map()) {
      if (!out.has(k)) out.set(k, { name: v.name, cp: 0, kr: [] });
      const e = out.get(k);
      e.kr = e.kr.concat(arr(v.kr));
      e.cp = r1(e.cp + (Number(v.cp) || 0));
    }
  }
  return out;
}

/** Firestore doc id for a person key: their uid when known, else a safe 'n_' id. */
export function personDocId(personKey, uid) {
  if (uid) return uid;
  return 'n_' + String(personKey || '').toLowerCase().replace(/[^a-z0-9@._-]+/g, '_').slice(0, 120);
}

/**
 * -> { yearDoc, people: [{ id, data }], projects: [{ id, data }] }.
 * Only earned credit is frozen (open tasks carry over to the year they close).
 * uidOf(personKey) -> uid | null. prevLog = the year doc's log so far.
 * Task 6 (R-n): krCredit = krCreditFor(...) of the year (Map<uid, [{ krId, name, cp }]>). Every
 * person doc carries krCp (number, 0 when none) and kr (list, [] when none); cp stays the
 * project credit. A uid with KR credit and no project credit gets its own doc (id = uid;
 * personKey / name from personOfUid(uid) -> { personKey, name } | null). KR credit of a uid goes
 * to one doc only; person keys sharing a doc id are merged into one doc (sums). The year doc gains no key (rules creditYearDocOk).
 */
export function buildYearSnapshot({ perProject, year, uidOf = () => null, by, byUid = null, now = new Date().toISOString(), precheck = null, prevLog = [], krCredit = new Map(), personOfUid = () => null }) {
  const m = effortMatrix(perProject);
  const people = [];
  // Review M-2: two person keys with the same uid share a doc id; merge them (one doc per id).
  const byId = new Map();
  const addPerson = (id, data) => {
    const cur = byId.get(id);
    if (!cur) { const p = { id, data }; byId.set(id, p); people.push(p); return; }
    const d = cur.data;
    d.cp = r2(d.cp + data.cp);
    d.tasks += data.tasks;
    for (const x of data.projects) {
      const same = d.projects.find((y) => y.pid === x.pid);
      if (same) { same.cp = r2(same.cp + x.cp); same.tasks += x.tasks; } else d.projects.push({ ...x });
    }
    d.rows = d.rows.concat(data.rows);
    d.kr = d.kr.concat(data.kr);
    d.krCp = krTotal(d.kr);
  };
  const krUsed = new Set();
  const krOf = (uid) => {
    if (!uid || krUsed.has(uid) || !krCredit.has(uid)) return [];
    krUsed.add(uid);
    return arr(krCredit.get(uid)).map((x) => ({ krId: x.krId, name: x.name || '', cp: r1(Number(x.cp) || 0) }));
  };
  for (const p of m.people) {
    const uid = uidOf(p.id) || null;
    const projects = [];
    const rows = [];
    for (const pr of m.projects) {
      const c = m.cell(p.id, pr.id);
      if (!c || (c.cp <= 0 && c.tasks <= 0)) continue;
      projects.push({ pid: pr.id, name: pr.name, cp: r2(c.cp), tasks: c.tasks });
      for (const x of c.rows) {
        if (x.open || (x.cp <= 0 && !x.lead)) continue;
        rows.push({
          pid: pr.id, projectName: pr.name, taskId: x.taskId, taskName: x.taskName || '',
          programName: x.programName || '', workstreamName: x.workstreamName || '',
          cp: r2(x.cp), share: x.share ?? null, lead: !!x.lead,
          closedOn: x.closedOn ? x.closedOn.toISOString() : null, timing: x.timing || null,
        });
      }
    }
    if (!projects.length) continue;
    const kr = krOf(uid);
    addPerson(personDocId(p.id, uid), { year, personKey: p.id, uid, name: p.name, cp: r2(projects.reduce((s, x) => s + x.cp, 0)), tasks: projects.reduce((s, x) => s + x.tasks, 0), projects, rows, krCp: krTotal(kr), kr });
  }
  for (const uid of krCredit.keys()) {
    const kr = krOf(uid);
    if (!kr.length) continue;
    const who = personOfUid(uid) || null;
    addPerson(personDocId(null, uid), { year, personKey: who?.personKey || uid, uid, name: who?.name || uid, cp: 0, tasks: 0, projects: [], rows: [], krCp: krTotal(kr), kr });
  }
  const projects = [];
  for (const pr of m.projects) {
    const src = perProject.get(pr.id)?.project || {};
    const ppl = [];
    for (const p of m.people) {
      const c = m.cell(p.id, pr.id);
      if (c && (c.cp > 0 || c.tasks > 0)) ppl.push({ personKey: p.id, name: p.name, cp: r2(c.cp), tasks: c.tasks });
    }
    if (!ppl.length) continue;
    projects.push({
      id: pr.id,
      data: {
        year, pid: pr.id, name: pr.name, closed: !!pr.closed,
        weightsLocked: !!src.weightsLocked, creditPoints: typeof src.creditPoints === 'number' ? src.creditPoints : null,
        cp: r2(ppl.reduce((s, x) => s + x.cp, 0)), tasks: ppl.reduce((s, x) => s + x.tasks, 0), people: ppl,
      },
    });
  }
  const pc = precheck || { submitted: [], noDate: [], unlocked: [] };
  const yearDoc = {
    year, status: 'closed', closedAt: now, closedBy: by || null, closedByUid: byUid, timezone: CREDIT_TZ,
    precheck: { submitted: pc.submitted.length, noDate: pc.noDate.length, unlocked: pc.unlocked.length },
    log: [...arr(prevLog), { at: now, by: by || null, action: 'closed', people: people.length, projects: projects.length }],
    updatedAt: now,
  };
  return { yearDoc, people, projects };
}

/** Year doc patch for Reopen (reason required by the caller). */
export function reopenYearDoc(yearDoc, { by, reason, now = new Date().toISOString() }) {
  return { ...yearDoc, status: 'open', log: [...arr(yearDoc?.log), { at: now, by: by || null, action: 'reopened', reason: String(reason || '') }], updatedAt: now };
}

/**
 * Snapshot docs -> the computeWorkspaceCredits shape { totalCp, perPic, perProject } so the
 * Credits tab and the Effort report render a closed year unchanged. Rows carry the frozen
 * close date / timing (snapClosedOn / snapTiming).
 */
export function reportFromSnapshot({ year, people = [], projects = [] }) {
  const meta = new Map(projects.map((p) => [p.pid, p]));
  const perProject = new Map();
  const perPic = new Map();
  let totalCp = 0;
  for (const p of people) {
    for (const r of arr(p.rows)) {
      if (!perProject.has(r.pid)) {
        const pm = meta.get(r.pid) || {};
        perProject.set(r.pid, {
          project: { id: r.pid, name: pm.name || r.projectName, lifecycle: pm.closed ? 'closed' : 'active', weightsLocked: !!pm.weightsLocked, creditYear: year, creditPoints: pm.creditPoints ?? null },
          breakdown: [], totalCp: 0, periodCp: 0, fromSnapshot: true,
        });
      }
      const e = perProject.get(r.pid);
      e.breakdown.push({
        picId: p.personKey, picName: p.name, taskId: r.taskId, taskName: r.taskName,
        programId: r.lead ? null : 'snap:' + r.programName, programName: r.lead ? '— Project Lead —' : r.programName, workstreamId: null, workstreamName: r.workstreamName,
        sharePct: r.share ?? 100, taskCp: r.cp, actual: r.cp, projected: r.cp, credited: !r.lead, isProjectLead: !!r.lead,
        taskStatus: r.lead ? null : 'Completed', closeYear: year, snapClosedOn: r.closedOn, snapTiming: r.timing,
      });
      e.periodCp += r.cp;
      e.totalCp += r.cp;
      totalCp += r.cp;
      if (!perPic.has(p.personKey)) perPic.set(p.personKey, { earned: 0, projected: 0, name: p.name });
      const c = perPic.get(p.personKey);
      c.earned += r.cp;
      c.projected += r.cp;
    }
  }
  // Task 6: frozen KR credit by person key (docs from before Task 6 have none).
  const krPerPic = new Map();
  for (const p of people) {
    const cp = Number(p?.krCp) || 0;
    if (cp > 0) krPerPic.set(p.personKey, { name: p.name, cp: r1(cp), kr: arr(p.kr) });
  }
  return { totalCp, perPic, perProject, krPerPic };
}

/** Review 03/12 S2: the one Lifetime rule — closed years frozen, open years live. */
export function lifetimeReport({ years, closedYears, snapOf, liveOf, liveLifetime }) {
  if (!closedYears.length) return liveLifetime();
  return mergeReports(years.map((y) => (closedYears.includes(y) ? snapOf(y) : liveOf(y))));
}

/** Sum several period reports (one per year) into one: Lifetime with closed years frozen. */
export function mergeReports(reports) {
  const perProject = new Map();
  const perPic = new Map();
  let totalCp = 0;
  for (const rep of reports) {
    if (!rep) continue;
    totalCp += rep.totalCp || 0;
    for (const [pid, e] of rep.perProject) {
      if (!perProject.has(pid)) perProject.set(pid, { ...e, breakdown: [], periodCp: 0 });
      const cur = perProject.get(pid);
      if (!e.fromSnapshot) cur.project = e.project; // live project data wins for display
      cur.breakdown = cur.breakdown.concat(e.breakdown || []);
      cur.periodCp += e.periodCp || 0;
    }
    for (const [k, v] of rep.perPic) {
      if (!perPic.has(k)) perPic.set(k, { earned: 0, projected: 0, name: v.name });
      const c = perPic.get(k);
      c.earned += v.earned;
      c.projected += v.projected;
    }
  }
  return { totalCp, perPic, perProject, krPerPic: mergeKrPerPic(reports.map((r) => r?.krPerPic)) };
}

/**
 * A member's frozen person doc -> the myCreditByYear shape (My record):
 * [{ project: { id, name }, locked: true, rows, projected, earned }], biggest first.
 */
export function myCreditFromSnapshot(personDoc) {
  const byProject = new Map();
  for (const r of arr(personDoc?.rows)) {
    if (!byProject.has(r.pid)) byProject.set(r.pid, { project: { id: r.pid, name: r.projectName }, locked: true, frozen: true, rows: [] });
    byProject.get(r.pid).rows.push({ taskId: r.taskId, taskName: r.lead ? (r.taskName || 'Project lead') : r.taskName, sharePct: r.share ?? 100, projected: r.cp, earned: r.cp, credited: true });
  }
  const out = [...byProject.values()].map((c) => {
    const t = Math.round(c.rows.reduce((s, x) => s + x.earned, 0) * 10) / 10;
    return { ...c, projected: t, earned: t };
  });
  return out.sort((a, b) => b.earned - a.earned);
}

/** Task 6: KR credit in a frozen person doc -> { cp, kr } (docs from before Task 6: 0, []). */
export function myKrFromSnapshot(personDoc) {
  const kr = arr(personDoc?.kr);
  return { cp: r1(Number(personDoc?.krCp) || 0), kr };
}
