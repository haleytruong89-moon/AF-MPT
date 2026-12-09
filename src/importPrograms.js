// Import programs into an existing project (spec docs/superpowers/specs/2026-12-09-import-programs-design.md §3).
// Pure: preview (what will be added, what blocks) and apply (the new tree). Import only adds:
// existing tasks are never changed or removed.
//
// rows: normalized file rows { row, program, workstream, task, status, pic, contributors[],
//   start, end, startRaw, endRaw, duration, estHours, deliverables, dependencies, references }
//   (start / end = 'YYYY-MM-DD' or null; *Raw = the cell as typed, to report unreadable dates).

const key = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
const blank = (v) => v == null || String(v).trim() === '';

/** Status cell -> 'Planned' | 'InProgress' | { error }. Closed states are not imported into a running plan. */
export function importStatus(raw) {
  if (blank(raw)) return 'Planned';
  const v = String(raw).toLowerCase().replace(/[\s_-]/g, '');
  if (v === 'planned' || v === 'notstarted' || v === 'todo') return 'Planned';
  if (v.startsWith('inprog') || v === 'wip' || v === 'doing') return 'InProgress';
  if (v.startsWith('comp') || v === 'done' || v.startsWith('drop') || v.startsWith('cancel')) {
    return { error: `Status "${raw}": completed or dropped tasks are not imported into a running project` };
  }
  return { error: `Status "${raw}" is not Planned or In Progress` };
}

/**
 * opts: resolvePerson(raw) -> { known, name, id }; groups: contributor group names (departments).
 * -> { programs: [{ name, id, isNew, workstreams: [{ name, id, isNew, start, end, add: [row], skipped: [name] }] }],
 *      errors: [{ row, message }], unknown: [name], people: [id], counts: { programs, workstreams, tasks, skipped } }
 */
export function importPreview(tree, rows, { resolvePerson, groups = [] } = {}) {
  const errors = [];
  const unknown = new Set();
  const people = new Set();
  const groupKeys = new Set((groups || []).map(key));
  const programs = [];
  const pgByKey = new Map();
  for (const pg of tree?.programs || []) pgByKey.set(key(pg.name), pg);

  const person = (raw, r, allowGroup) => {
    if (blank(raw)) return null;
    if (allowGroup && groupKeys.has(key(raw))) return String(raw).trim();
    const p = resolvePerson ? resolvePerson(raw) : { known: false, name: String(raw).trim() };
    if (!p.known) { unknown.add(String(raw).trim()); errors.push({ row: r.row, message: `"${String(raw).trim()}" is not in the People directory` }); return null; }
    people.add(p.id);
    return p.name;
  };

  for (const r of rows || []) {
    if (blank(r.task)) { if (!blank(r.program) || !blank(r.workstream)) errors.push({ row: r.row, message: 'Main Task is empty' }); continue; }
    const status = importStatus(r.status);
    if (typeof status === 'object') errors.push({ row: r.row, message: status.error });
    if (!blank(r.startRaw) && !r.start) errors.push({ row: r.row, message: `Start date "${r.startRaw}" is not a date` });
    if (!blank(r.endRaw) && !r.end) errors.push({ row: r.row, message: `End date "${r.endRaw}" is not a date` });
    if (r.start && r.end && r.end < r.start) errors.push({ row: r.row, message: 'End date is before the start date' });
    const pic = person(r.pic, r, false);
    const contributors = (r.contributors || []).map((c) => person(c, r, true)).filter(Boolean);

    const pn = blank(r.program) ? 'Unassigned' : String(r.program).trim().replace(/\s+/g, ' ');
    const wn = blank(r.workstream) ? 'General' : String(r.workstream).trim().replace(/\s+/g, ' ');
    let pg = programs.find((p) => key(p.name) === key(pn));
    if (!pg) {
      const ex = pgByKey.get(key(pn));
      pg = { name: ex ? ex.name : pn, id: ex ? ex.id : null, isNew: !ex, existing: ex || null, workstreams: [] };
      programs.push(pg);
    }
    let ws = pg.workstreams.find((w) => key(w.name) === key(wn));
    if (!ws) {
      const ex = (pg.existing?.workstreams || []).find((w) => key(w.name) === key(wn));
      ws = { name: ex ? ex.name : wn, id: ex ? ex.id : null, isNew: !ex, start: ex ? ex.start || null : null, end: ex ? ex.end || null : null,
        existingNames: new Set((ex?.tasks || []).map((t) => key(t.name))), add: [], skipped: [] };
      pg.workstreams.push(ws);
    }
    const tk = key(r.task);
    if (ws.existingNames.has(tk) || ws.add.some((a) => key(a.task) === tk)) { ws.skipped.push(String(r.task).trim()); continue; }
    if (!ws.isNew) {
      if (ws.start && r.start && r.start < ws.start) errors.push({ row: r.row, message: `Starts before work stream "${ws.name}" (${ws.start})` });
      if (ws.end && r.end && r.end > ws.end) errors.push({ row: r.row, message: `Ends after work stream "${ws.name}" (${ws.end})` });
    }
    ws.add.push({ ...r, task: String(r.task).trim(), status: typeof status === 'string' ? status : 'Planned', pic, contributors });
  }

  for (const pg of programs) {
    delete pg.existing;
    for (const ws of pg.workstreams) {
      delete ws.existingNames;
      if (ws.isNew) {
        const starts = ws.add.map((a) => a.start).filter(Boolean).sort();
        const ends = ws.add.map((a) => a.end).filter(Boolean).sort();
        ws.start = starts[0] || null;
        ws.end = ends[ends.length - 1] || null;
      }
    }
  }
  const all = programs.flatMap((p) => p.workstreams);
  if (!all.some((w) => w.add.length) && !errors.length) errors.push({ row: null, message: 'No new task to import' });
  return {
    programs, errors, unknown: [...unknown], people: [...people],
    counts: {
      programs: programs.filter((p) => p.isNew).length,
      workstreams: all.filter((w) => w.isNew && w.add.length).length,
      tasks: all.reduce((n, w) => n + w.add.length, 0),
      skipped: all.reduce((n, w) => n + w.skipped.length, 0),
    },
  };
}

/** One-line summary: "2 new programs, 5 new work streams, 48 tasks (3 skipped: same name)". */
export function importSummary(counts) {
  const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  return `${s(counts.programs, 'new program')}, ${s(counts.workstreams, 'new work stream')}, ${s(counts.tasks, 'task')}`
    + (counts.skipped ? ` (${counts.skipped} skipped: same name already there)` : '');
}

/**
 * The tree with the preview's tasks added. Refuses (throws) a preview with errors.
 * opts: newId(prefix) -> id; parseRefs(raw) -> references array.
 */
export function applyImport(tree, preview, { newId, parseRefs = () => [] }) {
  if (preview.errors.length) throw new Error('Import has errors');
  const task = (a) => ({
    id: newId('t'), name: a.task, status: a.status, pic: a.pic || null, contributors: a.contributors || [],
    creditSharesMode: 'auto', start: a.start || null, end: a.end || null,
    duration: a.duration ?? null, ...(a.estHours != null ? { estHours: a.estHours } : {}),
    deliverables: a.deliverables ?? null, dependencies: a.dependencies ?? null,
    references: parseRefs(a.references), checkIns: [], updates: [], health: 'green',
  });
  const programs = [...(tree.programs || [])];
  for (const ip of preview.programs) {
    const wsToAdd = ip.workstreams.filter((w) => w.add.length);
    if (!wsToAdd.length) continue;
    let idx = ip.isNew ? -1 : programs.findIndex((p) => p.id === ip.id);
    if (idx < 0) { programs.push({ id: newId('p'), name: ip.name, workstreams: [], raid: [] }); idx = programs.length - 1; }
    const pg = { ...programs[idx], workstreams: [...(programs[idx].workstreams || [])] };
    for (const iw of wsToAdd) {
      if (iw.isNew) pg.workstreams.push({ id: newId('w'), name: iw.name, start: iw.start, end: iw.end, tasks: iw.add.map(task) });
      else {
        const wi = pg.workstreams.findIndex((w) => w.id === iw.id);
        pg.workstreams[wi] = { ...pg.workstreams[wi], tasks: [...(pg.workstreams[wi].tasks || []), ...iw.add.map(task)] };
      }
    }
    programs[idx] = pg;
  }
  return { ...tree, programs };
}
