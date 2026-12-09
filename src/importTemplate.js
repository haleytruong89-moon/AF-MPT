// Import template (Dec 2026, HOD 09/12): the "Download template" file of Import Excel, and the
// import-side helpers for the Contributors column and day-first dates. Pure: no XLSX, no React.
// The first sheet is the one Import reads, so it holds only the header row.

/** Columns of the import sheet, in order. Header names match the import column map (App COL). */
export const IMPORT_COLUMNS = [
  'Project', 'Program Stream (PS)', 'Work Stream', 'Main Task', 'Status', 'PIC', 'Contributors',
  'Start date', 'End date', 'Durations', 'Est. hours', 'Key Deliverables', 'Dependencies', 'References',
];

export const IMPORT_STATUSES = ['Planned', 'In Progress', 'Completed', 'Dropped'];

const GUIDE = [
  ['Project', 'Yes (first row)', 'Project name. Read from the first task row only; a project with that name gets " (2)".'],
  ['Program Stream (PS)', 'Recommended', 'Program name. Empty → "Unassigned".'],
  ['Work Stream', 'Recommended', 'Work stream name inside the program. Empty → "General".'],
  ['Main Task', 'Yes', 'Task name. Rows without a task are skipped.'],
  ['Status', 'No', 'Planned (default), In Progress, Completed or Dropped.'],
  ['PIC', 'Recommended', 'One person, written as in the People sheet (name or email). An unknown name stops the import; nothing is saved.'],
  ['Contributors', 'No', 'People or departments, separated by commas. Same check as PIC.'],
  ['Start date', 'No', 'Excel date, YYYY-MM-DD, or DD/MM/YYYY (day first).'],
  ['End date', 'Recommended', 'Same formats as Start date.'],
  ['Durations', 'No', 'Number of days.'],
  ['Est. hours', 'No', 'Estimated hours, a number ≥ 0.'],
  ['Key Deliverables', 'No', 'Free text.'],
  ['Dependencies', 'No', 'Free text.'],
  ['References', 'No', 'Links: URL | Title; URL | Title'],
];

const EXAMPLE = [
  ['Example project 2027', 'Close process', 'Monthly close', 'Define close calendar', 'Planned', '', '', '2027-01-04', '2027-01-15', 10, 16, 'Close calendar v1', '', ''],
  ['Example project 2027', 'Close process', 'Monthly close', 'Pilot close for January', 'Planned', '', '', '2027-02-01', '2027-02-10', 8, 40, 'Pilot report', 'Define close calendar', ''],
  ['Example project 2027', 'Reporting', 'Management pack', 'Draft report layout', 'In Progress', '', '', '05/01/2027', '29/01/2027', 18, 24, 'Layout v1', '', 'https://example.com/layout | Draft'],
];

/**
 * Sheets of the template, as arrays of rows (first row = header).
 * people: directory entries { displayName, email, department, status }; only active ones listed.
 * departments: contributor groups (names). -> [{ name, rows }]
 */
export function templateSheets({ people = [], departments = [] } = {}) {
  const active = (people || []).filter((p) => p && p.status !== 'deactivated' && p.status !== 'inactive' && (p.displayName || p.email))
    .map((p) => [p.displayName || p.email, p.email || '', p.department || ''])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0]), 'vi'));
  const listRows = Math.max(IMPORT_STATUSES.length, departments.length);
  return [
    { name: 'Import', rows: [IMPORT_COLUMNS] },
    { name: 'Guide', rows: [['Column', 'Required', 'What to write'], ...GUIDE,
      [], ['Fill the "Import" sheet (keep it first and keep the header row). See "Example" for a filled sample.'],
      ['One row = one task. Programs and work streams are created from the names; repeat the same name to put tasks together.']] },
    { name: 'Example', rows: [IMPORT_COLUMNS, ...EXAMPLE] },
    { name: 'People', rows: [['Name (use in PIC / Contributors)', 'Email', 'Department'], ...active] },
    { name: 'Lists', rows: [['Status', 'Departments (Contributors)'],
      ...Array.from({ length: listRows }, (_, i) => [IMPORT_STATUSES[i] || '', departments[i] || ''])] },
  ];
}

/** Contributors cell -> names (split on , or ;, trimmed, duplicates removed). */
export function parseContributorsCell(raw) {
  if (raw == null) return [];
  const seen = new Set();
  const out = [];
  for (const part of String(raw).split(/[;,]/)) {
    const n = part.trim();
    const k = n.toLowerCase();
    if (n && !seen.has(k)) { seen.add(k); out.push(n); }
  }
  return out;
}

/** Text date written day first (D/M/YYYY, D-M-YYYY, D.M.YYYY) -> 'YYYY-MM-DD'; null if not that shape or not a real date. */
export function parseDayFirstDate(s) {
  const m = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s*$/.exec(String(s));
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
