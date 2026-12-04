// Ops wave 1 G (spec 2026-12-03 §3.7): rows of the Archive page and of "Archive projects of
// year Y…". Pure. A project that is not loaded (closed projects load on demand) has only its
// name; its year and open items are unknown (null) until loaded.
import { openItemsCount, projectYear, isClosedProject, isArchivedProject } from './projectLifecycle.js';
import { projectKind } from './workStructure.js';

const rowOf = (id, { projects, names, isClosedId }) => {
  const p = projects?.[id];
  return {
    id,
    name: p?.name || names?.[id] || '(unnamed)',
    loaded: !!p,
    year: p ? projectYear(p) : null,
    kind: p ? projectKind(p) : null,
    closed: p ? isClosedProject(p) : !!isClosedId?.(id),
    open: p ? openItemsCount(p) : null,
    archivedAt: p?.archivedAt || null,
  };
};

/**
 * Sidebar lists. A loaded project's own state wins over the project list (meta) flags.
 * active = loaded, not closed, not archived (tracking); closed = closed, not archived;
 * archived = archived (any state). -> { activeIds, closedIds, archivedIds }
 */
export function splitProjectIds({ projectIds, projects, metaClosedIds = [], metaArchivedIds = [] }) {
  const closed = (id) => (projects?.[id] ? isClosedProject(projects[id]) : metaClosedIds.includes(id));
  const archived = (id) => (projects?.[id] ? isArchivedProject(projects[id]) : metaArchivedIds.includes(id));
  const ids = projectIds || [];
  return {
    activeIds: ids.filter((id) => projects?.[id] && !closed(id) && !archived(id)),
    closedIds: ids.filter((id) => closed(id) && !archived(id)),
    archivedIds: ids.filter((id) => archived(id)),
  };
}

/** Archived projects grouped by year, newest first; unknown year (not loaded) last. */
export function archiveGroups(ids, ctx) {
  const by = new Map();
  for (const id of ids || []) {
    const r = rowOf(id, ctx);
    const k = r.year ?? 'unknown';
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(r);
  }
  const keys = [...by.keys()].sort((a, b) => (a === 'unknown' ? 1 : b === 'unknown' ? -1 : b - a));
  return keys.map((k) => ({ year: k === 'unknown' ? null : k, rows: by.get(k).sort((a, b) => a.name.localeCompare(b.name, 'vi')) }));
}

/** Years offered by "Archive projects of year Y…" (loaded, not archived), newest first. */
export function bulkYears(ids, ctx) {
  return [...new Set((ids || []).map((id) => rowOf(id, ctx)).filter((r) => r.loaded && r.year != null).map((r) => r.year))].sort((a, b) => b - a);
}

/**
 * Candidates of year Y (loaded, not archived). Ticked by default: closed projects, and open
 * projects with no open work; a project with open items starts unticked.
 */
export function bulkCandidates(year, ids, ctx) {
  return (ids || []).map((id) => rowOf(id, ctx)).filter((r) => r.loaded && r.year === year)
    .map((r) => ({ ...r, tick: r.closed || (r.open?.total ?? 0) === 0 }))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

/** Confirm text for a list of rows about to be archived. */
export function bulkSummary(rows) {
  const open = rows.reduce((s, r) => s + (r.open?.total ?? 0), 0);
  const names = rows.map((r) => r.name);
  return `${rows.length} project${rows.length === 1 ? '' : 's'}: ${names.slice(0, 10).join(', ')}${names.length > 10 ? `, +${names.length - 10} more` : ''}.`
    + (open ? ` They still hold ${open} open item${open === 1 ? '' : 's'}; those stay in the assignees' My Work.` : '');
}
