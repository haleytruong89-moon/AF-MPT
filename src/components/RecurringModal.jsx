// Recurring task templates of an Operation project (Owner). Plan docs/superpowers/plans/2026-12-01-work-structure-part2.md,
// Tasks 3 (templates) and 4 (create a quarter of tasks: preview, then onGenerate re-runs on the latest tree). Templates are the project-doc field `recurring` (R-d); every Save / Remove writes the whole
// array once through onSave. Modal (App's dialog shell) and idOf (App's uid) come in as props: no App.jsx import.
import { useMemo, useState } from 'react';
import { Edit2, Plus, Trash2 } from 'lucide-react';
import { TOK, FONT_STACK } from '../theme.js';
import { FREQUENCIES, describeRule, validateTemplate, generateQuarter, generationInputs, periodLabel, previewChecks } from '../recurring.js';
import { functionLabel, currentYearVN, isValidYear } from '../workStructure.js';

const FREQ_LABEL = { monthly: 'Monthly', quarterly: 'Quarterly', yearly: 'Yearly' };
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

const field = { fontFamily: FONT_STACK, fontSize: 13, padding: '5px 8px', border: '1px solid ' + TOK.lineStrong, borderRadius: 6, background: TOK.surface, color: TOK.ink };
const labelStyle = { display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11.5, color: TOK.muted };
const btn = { fontFamily: FONT_STACK, fontSize: 12.5, padding: '6px 12px', borderRadius: 6, border: '1px solid ' + TOK.lineStrong, background: TOK.surface, color: TOK.ink, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 };
const primary = { ...btn, background: TOK.accent, borderColor: TOK.accent, color: '#FFFFFF' };
const iconBtn = { background: 'none', border: 'none', cursor: 'pointer', color: TOK.muted, padding: 3 };
const th = { textAlign: 'left', fontWeight: 600, fontSize: 11.5, color: TOK.muted, padding: '6px 8px', borderBottom: '1px solid ' + TOK.line, whiteSpace: 'nowrap' };
const td = { fontSize: 12.5, padding: '6px 8px', borderBottom: '1px solid ' + TOK.line, verticalAlign: 'top' };

const toNum = (s) => (String(s).trim() === '' ? NaN : Number(s));

function blankDraft(project) {
  const pg = (project.programs || [])[0];
  return {
    id: null, name: '', programId: pg?.id || '', workstreamId: pg?.workstreams?.[0]?.id || '', picUid: '',
    frequency: 'monthly', ruleType: 'monthDay', monthsAfter: '1', day: '20', n: '5',
    startOffsetDays: '7', estHours: '', active: true,
  };
}

function draftOf(t) {
  const due = t.due || {};
  return {
    id: t.id, name: t.name || '', programId: t.programId || '', workstreamId: t.workstreamId || '', picUid: t.picUid || '',
    frequency: t.frequency || 'monthly', ruleType: due.type === 'workday' ? 'workday' : 'monthDay',
    monthsAfter: String(due.monthsAfter ?? 1), day: String(due.day ?? 20), n: String(due.n ?? 5),
    startOffsetDays: String(t.startOffsetDays ?? 7), estHours: t.estHours == null ? '' : String(t.estHours), active: t.active !== false,
  };
}

function templateOf(d, id) {
  const due = d.ruleType === 'workday'
    ? { type: 'workday', n: toNum(d.n) }
    : { type: 'monthDay', monthsAfter: toNum(d.monthsAfter), day: d.day === 'last' ? 'last' : toNum(d.day) };
  return {
    id, name: d.name.trim(), programId: d.programId, workstreamId: d.workstreamId, picUid: d.picUid || null,
    frequency: d.frequency, due, startOffsetDays: toNum(d.startOffsetDays),
    estHours: String(d.estHours).trim() === '' ? null : toNum(d.estHours), active: !!d.active,
  };
}

const QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortDate = (isoDate) => { const [, m, d] = isoDate.split('-').map(Number); return `${d} ${MONTHS[m - 1]}`; };
// Current quarter at UTC+7 when the project year is the current VN year, else Q1.
function defaultQuarter(year, now = new Date()) {
  if (year !== currentYearVN(now)) return 'Q1';
  const month = new Date(now.getTime() + 7 * 3600 * 1000).getUTCMonth();
  return QUARTERS[Math.floor(month / 3)];
}

const programText = (pg) => (pg.functionKey ? `${pg.name} (${functionLabel(pg.functionKey)})` : pg.name);

// people: active directory people [{ uid, name, ambiguous }]; memberUids: the project's members (preview: PICs to add).
// initialQuarter (Task 5, after a roll-forward): that quarter is chosen and its preview shown on open.
export function RecurringModal({ Modal, project, people = [], memberUids = [], onSave, onGenerate, onClose, dialogs, idOf, initialQuarter = null }) {
  const templates = useMemo(() => (Array.isArray(project.recurring) ? project.recurring : []), [project.recurring]);
  const programs = project.programs || [];
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const year = isValidYear(project.year) ? Number(project.year) : null;
  const [quarter, setQuarter] = useState(() => (QUARTERS.includes(initialQuarter) ? initialQuarter : defaultQuarter(year)));
  const [previewQ, setPreviewQ] = useState(() => (QUARTERS.includes(initialQuarter) ? initialQuarter : null));

  const nameOfUid = useMemo(() => new Map(people.map((p) => [p.uid, p.name])), [people]);
  const ambiguousUids = useMemo(() => new Set(people.filter((p) => p.ambiguous).map((p) => p.uid)), [people]);
  // Review M4: the work stream is found in any program (a moved WS shows its current program).
  const where = (t) => {
    let pg = null;
    let ws = null;
    for (const x of programs) {
      const w = (x.workstreams || []).find((y) => y.id === t.workstreamId);
      if (w) { pg = x; ws = w; break; }
    }
    if (!pg) pg = programs.find((x) => x.id === t.programId) || null;
    return { pg, ws, text: `${pg ? pg.name : '(program missing)'} › ${ws ? ws.name : '(work stream missing)'}` };
  };

  // Preview of the chosen quarter on the tree shown (the create re-runs on the latest tree in App).
  const preview = useMemo(() => {
    if (!previewQ || year == null) return null;
    const { existing, existingIds, wsExists } = generationInputs(project);
    const r = generateQuarter({ templates, existing, existingIds, year, quarter: previewQ, nameOfUid: (u) => nameOfUid.get(u) || null, wsExists, isAmbiguous: (u) => ambiguousUids.has(u) });
    const checks = previewChecks({ tree: project, templates, create: r.create, memberUids });
    const byId = new Map(templates.map((t) => [t.id, t]));
    const nameOf = (id) => byId.get(id)?.name || id;
    const lines = [];
    for (const c of r.create) {
      const t = byId.get(c.task.recurringId);
      const label = periodLabel(t.frequency, c.task.period);
      const item = `${label} (due ${shortDate(c.task.end)})`;
      let last = lines[lines.length - 1];
      if (!last || last.id !== t.id) { last = { id: t.id, name: t.name, items: [], sameName: [], outside: [] }; lines.push(last); }
      last.items.push(item);
      if (checks.sameName.has(c.task.id)) last.sameName.push(label);
      if (checks.outsideWs.has(c.task.id)) last.outside.push(label);
    }
    const skippedBy = (reason) => r.skipped.filter((x) => x.reason === reason);
    return {
      count: r.create.length,
      lines,
      exists: skippedBy('exists').map((x) => { const t = byId.get(x.templateId); return `${t.name} ${periodLabel(t.frequency, x.period)}`; }),
      inactive: skippedBy('inactive').map((x) => nameOf(x.templateId)),
      noWs: skippedBy('no-workstream').map((x) => nameOf(x.templateId)),
      invalid: skippedBy('invalid').map((x) => nameOf(x.templateId)),
      noPic: r.noPic.map(nameOf),
      ambiguous: r.ambiguousPic.map(nameOf),
      nonMembers: checks.nonMemberUids.map((u) => nameOfUid.get(u) || u),
    };
  }, [previewQ, year, project, templates, nameOfUid, ambiguousUids, memberUids]);
  const create = async () => {
    if (!preview || !preview.count || busy) return;
    setBusy(true);
    try { await onGenerate(previewQ); setPreviewQ(null); } finally { setBusy(false); }
  };

  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  const draftProgram = draft ? programs.find((x) => x.id === draft.programId) : null;
  const candidate = draft ? templateOf(draft, draft.id || 'new') : null;
  const error = candidate ? validateTemplate(candidate) : null;

  const persist = async (next) => {
    setBusy(true);
    try { await onSave(next); } finally { setBusy(false); }
  };
  const saveDraft = async () => {
    if (!draft || error) return;
    const t = templateOf(draft, draft.id || idOf('rt'));
    const next = draft.id ? templates.map((x) => (x.id === draft.id ? t : x)) : [...templates, t];
    await persist(next);
    setDraft(null);
  };
  const remove = async (t) => {
    const ok = await dialogs.confirm({ title: `Remove "${t.name}"?`, message: 'Tasks already created stay.', okLabel: 'Remove' });
    if (!ok) return;
    await persist(templates.filter((x) => x.id !== t.id));
    if (draft?.id === t.id) setDraft(null);
  };

  return (
    <Modal title="Recurring tasks" onClose={onClose} width={980}>
      <div style={{ fontFamily: FONT_STACK, color: TOK.ink }}>
        <div style={{ fontSize: 12.5, color: TOK.muted, marginBottom: 10 }}>
          One task per period is created from each template when you create a quarter of tasks. Changing a template does not change tasks already created.
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 860 }}>
            <thead>
              <tr>
                <th style={th}>Name</th><th style={th}>Program › Work stream</th><th style={th}>PIC</th><th style={th}>Frequency</th>
                <th style={th}>Due rule</th><th style={th}>Start offset</th><th style={th}>Est. hours</th><th style={th}>Active</th><th style={th} />
              </tr>
            </thead>
            <tbody>
              {templates.length === 0 && (
                <tr><td style={{ ...td, color: TOK.muted }} colSpan={9}>No templates yet.</td></tr>
              )}
              {templates.map((t) => {
                const w = where(t);
                return (
                  <tr key={t.id}>
                    <td style={td}>{t.name}</td>
                    <td style={{ ...td, color: w.pg && w.ws ? TOK.ink : TOK.danger }}>{w.text}</td>
                    <td style={td}>{t.picUid ? (nameOfUid.get(t.picUid)
                      ? <>{nameOfUid.get(t.picUid)}{ambiguousUids.has(t.picUid) && <span style={{ color: TOK.danger }}> (name not unique)</span>}</>
                      : <span style={{ color: TOK.danger }}>Not in People directory</span>) : <span style={{ color: TOK.muted }}>—</span>}</td>
                    <td style={td}>{FREQ_LABEL[t.frequency] || t.frequency}</td>
                    <td style={td}>{describeRule(t.due)}</td>
                    <td style={td}>{t.startOffsetDays} days</td>
                    <td style={td}>{t.estHours == null ? '—' : t.estHours}</td>
                    <td style={td}>{t.active ? 'Yes' : 'No'}</td>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>
                      <button type="button" style={iconBtn} title="Edit" aria-label={`Edit ${t.name}`} disabled={busy} onClick={() => setDraft(draftOf(t))}><Edit2 size={14} /></button>
                      <button type="button" style={iconBtn} title="Remove" aria-label={`Remove ${t.name}`} disabled={busy} onClick={() => remove(t)}><Trash2 size={14} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!draft && (
          <div style={{ marginTop: 10 }}>
            <button type="button" style={btn} disabled={busy || programs.length === 0} onClick={() => setDraft(blankDraft(project))}><Plus size={14} /> Add template</button>
            {programs.length === 0 && <span style={{ marginLeft: 8, fontSize: 12, color: TOK.muted }}>Add a program and a work stream first.</span>}
          </div>
        )}

        {draft && (
          <div style={{ marginTop: 12, padding: 12, border: '1px solid ' + TOK.line, borderRadius: 8, background: TOK.bg }}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>{draft.id ? 'Edit template' : 'New template'}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <label style={{ ...labelStyle, flex: '1 1 240px' }}>Name
                <input style={field} value={draft.name} maxLength={200} onChange={(e) => set('name', e.target.value)} placeholder="e.g. VAT return" />
              </label>
              <label style={labelStyle}>Program
                <select style={field} value={draft.programId} onChange={(e) => {
                  const pg = programs.find((x) => x.id === e.target.value);
                  setDraft((d) => ({ ...d, programId: e.target.value, workstreamId: pg?.workstreams?.[0]?.id || '' }));
                }}>
                  <option value="">Choose…</option>
                  {programs.map((pg) => <option key={pg.id} value={pg.id}>{programText(pg)}</option>)}
                </select>
              </label>
              <label style={labelStyle}>Work stream
                <select style={field} value={draft.workstreamId} onChange={(e) => set('workstreamId', e.target.value)}>
                  <option value="">Choose…</option>
                  {(draftProgram?.workstreams || []).map((ws) => <option key={ws.id} value={ws.id}>{ws.name}</option>)}
                </select>
              </label>
              <label style={labelStyle}>PIC
                <select style={field} value={draft.picUid} onChange={(e) => set('picUid', e.target.value)}>
                  <option value="">No PIC</option>
                  {draft.picUid && !nameOfUid.has(draft.picUid) && <option value={draft.picUid}>Not in People directory</option>}
                  {people.map((p) => <option key={p.uid} value={p.uid}>{p.name}</option>)}
                </select>
              </label>
              <label style={labelStyle}>Frequency
                <select style={field} value={draft.frequency} onChange={(e) => set('frequency', e.target.value)}>
                  {FREQUENCIES.map((f) => <option key={f} value={f}>{FREQ_LABEL[f]}</option>)}
                </select>
              </label>
              <label style={labelStyle}>Due rule
                <select style={field} value={draft.ruleType} onChange={(e) => set('ruleType', e.target.value)}>
                  <option value="monthDay">Day of a month after the period</option>
                  <option value="workday">Working day after the period</option>
                </select>
              </label>
              {draft.ruleType === 'monthDay' ? (
                <>
                  <label style={labelStyle}>Day
                    <select style={field} value={draft.day} onChange={(e) => set('day', e.target.value)}>
                      {DAYS.map((d) => <option key={d} value={String(d)}>{d}</option>)}
                      <option value="last">Last day</option>
                    </select>
                  </label>
                  <label style={labelStyle}>Months after
                    <input style={{ ...field, width: 70 }} type="number" min={1} max={12} step={1} value={draft.monthsAfter} onChange={(e) => set('monthsAfter', e.target.value)} />
                  </label>
                </>
              ) : (
                <label style={labelStyle}>Working day
                  <input style={{ ...field, width: 70 }} type="number" min={1} max={23} step={1} value={draft.n} onChange={(e) => set('n', e.target.value)} />
                </label>
              )}
              <label style={labelStyle}>Start offset (days)
                <input style={{ ...field, width: 80 }} type="number" min={0} max={60} step={1} value={draft.startOffsetDays} onChange={(e) => set('startOffsetDays', e.target.value)} />
              </label>
              <label style={labelStyle}>Est. hours
                <input style={{ ...field, width: 80 }} type="number" min={0} max={1000} step={0.5} value={draft.estHours} onChange={(e) => set('estHours', e.target.value)} />
              </label>
              <label style={{ ...labelStyle, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-end', paddingBottom: 6 }}>
                <input type="checkbox" checked={draft.active} onChange={(e) => set('active', e.target.checked)} /> Active
              </label>
            </div>
            <div style={{ marginTop: 8, fontSize: 12, color: TOK.muted }}>
              {!error && candidate && `Due: ${describeRule(candidate.due)}`}
            </div>
            {error && <div role="alert" style={{ marginTop: 4, fontSize: 12, color: TOK.danger }}>{error}</div>}
            <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
              <button type="button" style={{ ...primary, opacity: error || busy ? 0.55 : 1, cursor: error || busy ? 'not-allowed' : 'pointer' }} disabled={!!error || busy} onClick={saveDraft}>Save</button>
              <button type="button" style={btn} disabled={busy} onClick={() => setDraft(null)}>Cancel</button>
            </div>
          </div>
        )}

        <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid ' + TOK.line }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Create tasks for a quarter</div>
          {year == null ? (
            <div style={{ fontSize: 12.5, color: TOK.muted }}>Set the project year in Project settings first.</div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <select style={field} value={quarter} aria-label="Quarter" onChange={(e) => { setQuarter(e.target.value); setPreviewQ(null); }}>
                {QUARTERS.map((q) => <option key={q} value={q}>{q} {year}</option>)}
              </select>
              <button type="button" style={btn} disabled={busy || templates.length === 0} onClick={() => setPreviewQ(quarter)}>Preview</button>
              {templates.length === 0 && <span style={{ fontSize: 12, color: TOK.muted }}>Add a template first.</span>}
            </div>
          )}
          {preview && (
            <div style={{ marginTop: 10, fontSize: 12.5, lineHeight: 1.6 }}>
              <div style={{ fontWeight: 600 }}>{preview.count} task{preview.count === 1 ? '' : 's'} will be created</div>
              {preview.lines.map((l) => (
                <div key={l.id}>
                  <div>• {l.name}: {l.items.join(', ')}</div>
                  {l.sameName.length > 0 && <div style={{ marginLeft: 14, color: TOK.inprogFg }}>A task with the same name already exists in this work stream: {l.sameName.join(', ')}</div>}
                  {l.outside.length > 0 && <div style={{ marginLeft: 14, color: TOK.inprogFg }}>Outside work stream dates — PM date edits may be refused: {l.outside.join(', ')}</div>}
                </div>
              ))}
              {(preview.exists.length > 0 || preview.inactive.length > 0 || preview.noWs.length > 0 || preview.invalid.length > 0) && (
                <div style={{ marginTop: 6, color: TOK.muted }}>
                  <div style={{ fontWeight: 600 }}>Skipped</div>
                  {preview.exists.length > 0 && <div>Already exist: {preview.exists.join(', ')}</div>}
                  {preview.inactive.length > 0 && <div>Inactive: {preview.inactive.join(', ')}</div>}
                  {preview.noWs.length > 0 && <div>Work stream missing: {preview.noWs.join(', ')}</div>}
                  {preview.invalid.length > 0 && <div>Invalid template: {preview.invalid.join(', ')}</div>}
                </div>
              )}
              {preview.nonMembers.length > 0 && (
                <div style={{ marginTop: 6, color: TOK.inprogFg }}>Not a member yet — will be added as member: {preview.nonMembers.join(', ')}</div>
              )}
              {preview.ambiguous.length > 0 && (
                <div style={{ marginTop: 6, color: TOK.danger }}>PIC name is not unique — pick another or leave empty (created without PIC): {preview.ambiguous.join(', ')}</div>
              )}
              {preview.noPic.length > 0 && (
                <div style={{ marginTop: 6, color: TOK.danger }}>No PIC (not in People directory): {preview.noPic.join(', ')}</div>
              )}
              <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
                <button type="button" style={{ ...primary, opacity: preview.count === 0 || busy ? 0.55 : 1, cursor: preview.count === 0 || busy ? 'not-allowed' : 'pointer' }} disabled={preview.count === 0 || busy} onClick={create}>
                  Create {preview.count} task{preview.count === 1 ? '' : 's'}
                </button>
                <button type="button" style={btn} disabled={busy} onClick={() => setPreviewQ(null)}>Cancel</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
