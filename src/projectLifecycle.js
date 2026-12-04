// G4 (spec docs/superpowers/specs/2026-11-25-credit-by-year-design.md): project Closed / Reopen
// and "Copy structure from last year". Pure.
const arr = (v) => (Array.isArray(v) ? v : []);
const OPEN = new Set(['Planned', 'InProgress', 'Submitted']);

export const isClosedProject = (p) => p?.lifecycle === 'closed';

/** Tasks that block closing (still open), in tree order: [{ task, program, workstream }]. */
export function openTasksOf(project) {
  const out = [];
  for (const program of arr(project?.programs)) {
    for (const workstream of arr(program.workstreams)) {
      for (const task of arr(workstream.tasks)) if (OPEN.has(task?.status || 'Planned')) out.push({ task, program, workstream });
    }
  }
  return out;
}

/** Closed: the given patch; open tasks refuse (the caller lists them). */
export function closePatch(project, { by, now = new Date().toISOString() }) {
  const open = openTasksOf(project);
  if (open.length) return { ok: false, open };
  return { ok: true, project: { ...project, lifecycle: 'closed', closedAt: now, closedBy: by || null } };
}
export function reopenPatch(project) {
  return { ...project, lifecycle: 'active', closedAt: null, closedBy: null };
}

// Ops wave 1 G (spec 2026-12-03 §3.7): Archive hides a project from tracking (sidebar,
// Portfolio, Briefing, Meeting, Minutes, All-projects views, Search) while it stays in My Work
// (open items of its people), workload and every evaluation report. Independent of Closed.
export const isArchivedProject = (p) => !!p?.archivedAt;
export function archivePatch(project, { by, now = new Date().toISOString() }) {
  return { ...project, archivedAt: now, archivedBy: by || null };
}
export function unarchivePatch(project) {
  return { ...project, archivedAt: null, archivedBy: null };
}
const CLOSED_ACTION = new Set(['Done', 'Cancelled', 'Dropped']);
/** Open work left in a project: { tasks, actions, total }. */
export function openItemsCount(project) {
  const tasks = openTasksOf(project).length;
  const actions = arr(project?.actionItems).filter((a) => !CLOSED_ACTION.has(a?.status || 'Pending')).length;
  return { tasks, actions, total: tasks + actions };
}
/** Year a project belongs to in the Archive page: Operation year, else credit year, else created year. */
export function projectYear(p) {
  const y = Number(p?.year) || Number(p?.creditYear) || Number(String(p?.createdAt || '').slice(0, 4));
  return Number.isInteger(y) && y > 1999 ? y : null;
}

/** Next year's name: the last 4-digit year + 1, else "<name> (copy)". */
export function nextYearName(name) {
  const s = String(name || '').trim();
  const m = /(19|20)\d{2}(?!.*(19|20)\d{2})/.exec(s);
  if (!m) return `${s} (copy)`;
  return s.slice(0, m.index) + String(Number(m[0]) + 1) + s.slice(m.index + 4);
}

/**
 * Structure of `source` for a new project: programs and work streams (names, weights),
 * no tasks / actions / decisions / RAID / dates. idOf(kind) makes new ids. Returns
 * { programs, roleMoves } where roleMoves = [{ kind, programId, wsId?, toUid }] from the
 * source roles (v2) mapped to the new ids, and idMap = { programs, workstreams } (old id -> new id).
 * A program keeps its functionKey.
 */
export function copyStructure(source, { idOf, roles = null }) {
  const programs = [];
  const roleMoves = [];
  const idMap = { programs: {}, workstreams: {} };
  for (const pg of arr(source?.programs)) {
    const pid = idOf('pg');
    idMap.programs[pg.id] = pid;
    // Part 3: an Add-hoc program's work streams are last year's cases, not structure: not copied.
    const workstreams = (pg.functionKey === 'ADHOC' ? [] : arr(pg.workstreams)).map((ws) => {
      const wid = idOf('ws');
      idMap.workstreams[ws.id] = wid;
      const lead = roles?.workstreams?.[ws.id]?.leadUid;
      if (lead) roleMoves.push({ kind: 'lead', programId: pid, wsId: wid, toUid: lead });
      return { id: wid, name: ws.name, ...(typeof ws.weight === 'number' ? { weight: ws.weight } : {}), tasks: [] };
    });
    const m = roles?.programs?.[pg.id];
    if (m?.pmUid) roleMoves.push({ kind: 'pm', programId: pid, toUid: m.pmUid });
    if (m?.deputyUid) roleMoves.push({ kind: 'deputy', programId: pid, toUid: m.deputyUid });
    programs.push({ id: pid, name: pg.name, ...(typeof pg.weight === 'number' ? { weight: pg.weight } : {}), ...(pg.functionKey ? { functionKey: pg.functionKey } : {}), workstreams, raid: [] });
  }
  return { programs, roleMoves, idMap };
}
