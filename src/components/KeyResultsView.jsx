// Key Results page (plan docs/superpowers/plans/2026-12-02-work-structure-part3-5.md, Task 4; R-l / R-m).
// Every tier reads the KRs of a year. The Owner creates / edits KRs, sets the outcome and archives;
// the KR owner and the Owner add check-ins. Pool and outcome are shown to the Owner only.
// Task 5: the Owner (only) reads / writes the split (keyResults/{id}/private/split) of a met KR:
// suggested from Completed tasks of the linked functions, edited, locked / unlocked.
// No App.jsx import: plain elements + TOK.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, ArchiveRestore, Edit2, Lock, Plus, Unlock } from 'lucide-react';
import { TOK, FONT_STACK, FONT_NUM } from '../theme.js';
import { functionChoices, functionOptionLabel, functionLabel, currentYearVN } from '../workStructure.js';
import { validateKR, krProgress, latestCheckIn, newKrId, KR_STATUSES, checkInDateError, checkInMaxDate, suggestSplit, sharesValid, krCp, krCpShares } from '../keyResults.js';
import { loadKeyResults, saveKeyResult, addCheckIn, voidCheckIn, loadSplit, saveSplit } from '../keyResultsStore';
import { buildDirectoryIndex, personKey } from '../directory';

const STATUS_LABEL = { on_track: 'On track', at_risk: 'At risk', off_track: 'Off track' };
const STATUS_TONE = {
  on_track: { fg: TOK.healthGreen, bg: TOK.healthGreenBg },
  at_risk: { fg: TOK.healthAmber, bg: TOK.healthAmberBg },
  off_track: { fg: TOK.healthRed, bg: TOK.healthRedBg },
};
const OUTCOME_LABEL = { met: 'Met', not_met: 'Not met' };

const field = { fontFamily: FONT_STACK, fontSize: 13, padding: '5px 8px', border: '1px solid ' + TOK.lineStrong, borderRadius: 6, background: TOK.surface, color: TOK.ink };
const labelStyle = { display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11.5, color: TOK.muted };
const btn = { fontFamily: FONT_STACK, fontSize: 12.5, padding: '6px 12px', borderRadius: 6, border: '1px solid ' + TOK.lineStrong, background: TOK.surface, color: TOK.ink, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 };
const primary = { ...btn, background: TOK.accent, borderColor: TOK.accent, color: '#FFFFFF' };
const chip = { display: 'inline-block', fontSize: 11.5, padding: '2px 8px', borderRadius: 999, whiteSpace: 'nowrap' };
const panel = { padding: 12, border: '1px solid ' + TOK.line, borderRadius: 8, background: TOK.bg };

const toNum = (s) => (String(s).trim() === '' ? NaN : Number(s));
const todayVN = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
const fmt = (v, unit) => (v == null ? '—' : `${v}${unit ? ' ' + unit : ''}`);
const disabledLook = (off) => (off ? { opacity: 0.55, cursor: 'not-allowed' } : null);

// Shown functions, plus the ones already linked even when hidden (ops wave 1 E2).
const groupedFunctions = (keep) => {
  const { groups, other } = functionChoices(keep);
  return [...groups, { label: 'Other', items: other }];
};

function blankDraft(year) {
  return {
    id: null, year: String(year), name: '', ownerUid: '', unit: '', baseline: '0', target: '', direction: 'up',
    status: '', functionKeys: [], workstreamIds: [], creditPool: '0', outcome: null, archived: false,
  };
}

function draftOf(kr) {
  return {
    id: kr.id, year: String(kr.year), name: kr.name || '', ownerUid: kr.ownerUid || '', unit: kr.unit || '',
    baseline: String(kr.baseline ?? ''), target: String(kr.target ?? ''), direction: kr.direction === 'down' ? 'down' : 'up',
    status: kr.status || '', baseStatus: kr.status ?? null, functionKeys: Array.isArray(kr.functionKeys) ? kr.functionKeys : [],
    workstreamIds: Array.isArray(kr.workstreamIds) ? kr.workstreamIds : [],
    creditPool: String(kr.creditPool ?? 0), outcome: kr.outcome ?? null, archived: kr.archived === true,
  };
}

// workstreamIds has no UI on purpose (review M-8): the Task 5 split suggestion links people
// through functionKeys; workstreamIds is kept as stored (new KRs: []) unless set later.
function krOf(d, id, checkIns) {
  return {
    id, year: toNum(d.year), name: d.name.trim(), ownerUid: d.ownerUid, unit: d.unit.trim(),
    baseline: toNum(d.baseline), target: toNum(d.target), direction: d.direction, checkIns,
    status: d.status || null, functionKeys: d.functionKeys, workstreamIds: d.workstreamIds,
    creditPool: toNum(d.creditPool), outcome: d.outcome ?? null, archived: !!d.archived,
  };
}

// people: active directory [{ uid, name }] for the owner select; directory: all entries, for names.
// isOwner: workspace Owner and not in View as; readOnly: View as (no writes at all).
// projects / ensureAllLoaded: passed for the Owner only (suggested split).
export function KeyResultsView({ isOwner = false, readOnly = false, uid = null, people = [], directory = [], showToast = null, dialogs = null, projects = null, ensureAllLoaded = null }) {
  const thisYear = currentYearVN(new Date());
  const [year, setYear] = useState(thisYear);
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [showArchived, setShowArchived] = useState(false);
  const [draft, setDraft] = useState(null);
  const [checkIn, setCheckIn] = useState(null); // { krId, date, value, note, status }
  const [busy, setBusy] = useState(false);
  const [splits, setSplits] = useState({}); // krId -> { data: KRSplit|null } | { error }
  const [splitEdit, setSplitEdit] = useState(null); // { krId, shares: { uid: string }, basis, unmapped, reason }
  const canOwner = isOwner && !readOnly;

  // Person string (task PIC / credit share key) -> uid, through the directory (as the year close).
  const uidOf = useMemo(() => {
    const entries = Array.isArray(directory) ? directory : [];
    const idx = entries.length ? buildDirectoryIndex(entries) : null;
    const byEmail = new Map(entries.filter((e) => e?.uid && e?.email).map((e) => [String(e.email).toLowerCase(), e.uid]));
    return (raw) => (idx ? byEmail.get(personKey(idx, raw)) || null : null);
  }, [directory]);

  const nameOf = useMemo(() => {
    const m = new Map();
    for (const e of directory || []) if (e?.uid) m.set(e.uid, e.displayName || e.email || e.uid);
    for (const p of people || []) if (p?.uid) m.set(p.uid, p.name);
    return (u) => (u ? m.get(u) || '(not in People directory)' : '—');
  }, [directory, people]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const rows = await loadKeyResults(year);
      rows.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'vi'));
      setList(rows);
      // Owner: splits of the met KRs (rules: Owner only; never read for other tiers).
      if (canOwner) {
        const met = rows.filter((k) => k.outcome === 'met');
        const got = await Promise.all(met.map((k) => loadSplit(k.id).then(
          (data) => [k.id, { data }],
          (e) => [k.id, { error: e?.message || 'Could not load the split.' }],
        )));
        setSplits(Object.fromEntries(got));
      }
    } catch (e) {
      setList([]);
      setLoadError(e?.message || 'Could not load key results.');
    } finally {
      setLoading(false);
    }
  }, [year, canOwner]);
  useEffect(() => { load(); }, [load]);

  // One write path: toast on error, reload on success. Returns true when the write went through.
  const run = async (fn, okText) => {
    if (busy || readOnly) return false;
    setBusy(true);
    try {
      await fn();
      if (okText) showToast?.(okText);
      await load();
      return true;
    } catch (e) {
      showToast?.(e?.code === 'permission-denied'
        ? "You don't have permission to change this Key Result."
        : e?.message || 'Could not save.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const visible = list.filter((kr) => canOwner ? (showArchived || !kr.archived) : !kr.archived);
  const years = [thisYear - 2, thisYear - 1, thisYear, thisYear + 1];
  if (!years.includes(year)) years.push(year);

  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  const toggleFn = (key) => setDraft((d) => ({ ...d, functionKeys: d.functionKeys.includes(key) ? d.functionKeys.filter((x) => x !== key) : [...d.functionKeys, key] }));
  const existing = draft?.id ? list.find((k) => k.id === draft.id) : null;
  const candidate = draft ? krOf(draft, draft.id || 'new', existing?.checkIns || []) : null;
  const draftError = candidate ? validateKR(candidate) : null;
  const saveDraft = async () => {
    if (!draft || draftError) return;
    const kr = krOf(draft, draft.id || newKrId(), existing?.checkIns || []);
    const ok = await run(() => saveKeyResult(kr, draft.id ? { baseStatus: draft.baseStatus } : {}), draft.id ? 'Key result saved' : 'Key result created');
    if (ok) {
      setDraft(null);
      if (kr.year !== year) setYear(kr.year); // show the KR where it was created (review M-6)
    }
  };

  const setOutcome = (kr, outcome) => run(() => saveKeyResult({ ...kr, outcome: outcome || null }, { baseStatus: kr.status ?? null }), 'Outcome saved');
  const toggleArchive = async (kr) => {
    if (!kr.archived && dialogs?.confirm) {
      const ok = await dialogs.confirm({ title: `Archive "${kr.name}"?`, message: 'It is hidden from members. You can unarchive it later.', okLabel: 'Archive' });
      if (!ok) return;
    }
    await run(() => saveKeyResult({ ...kr, archived: !kr.archived }, { baseStatus: kr.status ?? null }), kr.archived ? 'Key result unarchived' : 'Key result archived');
  };

  const ciValue = checkIn ? toNum(checkIn.value) : NaN;
  const ciKr = checkIn ? list.find((k) => k.id === checkIn.krId) : null;
  const ciError = checkIn
    ? (checkInDateError(checkIn.date, ciKr?.year, todayVN()) || (!Number.isFinite(ciValue) ? 'Value must be a number.' : null))
    : null;
  const voidOne = async (kr, c) => {
    if (dialogs?.confirm) {
      const ok = await dialogs.confirm({
        title: 'Void this check-in?',
        message: `${c.date}: ${fmt(c.value, kr.unit)}. It stays in the history, struck through, and no longer counts in progress.`,
        okLabel: 'Void',
      });
      if (!ok) return;
    }
    await run(() => voidCheckIn(kr.id, c.id), 'Check-in voided');
  };
  const saveCheckIn = async () => {
    if (!checkIn || ciError) return;
    const entry = { id: newKrId().replace(/^kr_/, 'ci_'), date: checkIn.date, value: ciValue, note: checkIn.note.trim() };
    const status = checkIn.status === 'keep' ? undefined : checkIn.status;
    const ok = await run(() => addCheckIn(checkIn.krId, entry, status), 'Check-in added');
    if (ok) setCheckIn(null);
  };

  // ── Split (Owner, outcome met) ──
  const parsedShares = (raw) => {
    const out = {};
    for (const [u, s] of Object.entries(raw || {})) out[u] = toNum(s);
    return out;
  };
  const toEdit = (shares) => Object.fromEntries(Object.entries(shares || {}).map(([u, v]) => [u, String(v)]));
  const suggest = async (kr) => {
    if (busy || !canOwner) return;
    setBusy(true);
    try {
      const all = ensureAllLoaded ? await ensureAllLoaded({ showLoading: true }) : projects;
      if (!all) { showToast?.("Couldn't suggest a split: some projects couldn't be loaded. Try again."); return; }
      const r = suggestSplit(kr, all, { uidOf });
      setSplitEdit({ krId: kr.id, shares: toEdit(r.shares), basis: r.basis, unmapped: r.unmapped, reason: r.reason });
    } finally {
      setBusy(false);
    }
  };
  // Review M-7: the version of the split this page loaded (null = none); saveSplit refuses a stale one.
  const loadedVersion = (krId) => {
    const d = splits[krId]?.data;
    return d ? (Number.isFinite(d.version) ? d.version : 0) : null;
  };
  const writeSplit = (kr, shares, lock) => {
    if (splits[kr.id]?.error || !(kr.id in splits)) { showToast?.("The split couldn't be loaded. Reload."); return Promise.resolve(false); }
    const clean = Object.fromEntries(Object.entries(shares).filter(([, v]) => v > 0));
    return run(() => saveSplit(kr.id, {
      shares: clean, sharesLocked: lock,
      lockedAt: lock ? new Date().toISOString() : null, lockedBy: lock ? uid : null,
    }, loadedVersion(kr.id)), lock ? 'Split locked' : 'Split saved');
  };
  const saveEdit = async (kr, lock) => {
    const shares = parsedShares(splitEdit?.shares);
    if (!sharesValid(shares)) return;
    if (await writeSplit(kr, shares, lock)) setSplitEdit(null);
  };
  const unlockSplit = async (kr, saved) => {
    if (dialogs?.confirm) {
      const ok = await dialogs.confirm({ title: `Unlock the split of "${kr.name}"?`, message: 'The shares can be edited again. Lock them again before the credit year is closed.', okLabel: 'Unlock' });
      if (!ok) return;
    }
    await run(() => saveSplit(kr.id, { shares: saved.shares || {}, sharesLocked: false, lockedAt: null, lockedBy: null }, loadedVersion(kr.id)), 'Split unlocked');
  };

  const th = { textAlign: 'left', fontWeight: 600, fontSize: 11.5, color: TOK.muted, padding: '4px 8px', borderBottom: '1px solid ' + TOK.line };
  const td = { fontSize: 12.5, padding: '4px 8px', verticalAlign: 'top' };
  const basisOf = (basis, u) => (basis || []).filter((b) => b.people && b.people[u] != null);

  const renderSplitEditor = (kr) => {
    const e = splitEdit;
    const shares = parsedShares(e.shares);
    const valid = sharesValid(shares);
    const total = Object.values(shares).reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
    const uids = Object.keys(e.shares);
    const addable = (people || []).filter((p) => p.uid && !uids.includes(p.uid));
    return (
      <div style={{ ...panel, marginTop: 8 }}>
        {e.reason === 'no-tasks' && (
          <div style={{ fontSize: 12.5, color: TOK.muted, marginBottom: 6 }}>No Completed task in the linked functions of the {kr.year} Operation projects. Add people by hand.</div>
        )}
        {e.reason === 'unmapped' && (
          <div style={{ fontSize: 12.5, color: TOK.muted, marginBottom: 6 }}>No person on the Completed tasks has an account in the People directory. Add people by hand.</div>
        )}
        {Array.isArray(e.unmapped) && e.unmapped.length > 0 && (
          <div role="alert" style={{ fontSize: 12, color: TOK.healthAmber, background: TOK.healthAmberBg, padding: '6px 8px', borderRadius: 6, marginBottom: 6 }}>
            Left out (not in the People directory with an account): {e.unmapped.map((x) => `${x.name} (weight ${x.weight})`).join(', ')}.
          </div>
        )}
        {uids.length > 0 && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%' }}>
              <thead><tr><th style={th}>Person</th><th style={th}>%</th><th style={th}>cp</th>{e.basis && <th style={th}>Basis</th>}</tr></thead>
              <tbody>
                {uids.map((u) => {
                  const pct = shares[u];
                  const tasks = basisOf(e.basis, u);
                  return (
                    <tr key={u}>
                      <td style={td}>{nameOf(u)}</td>
                      <td style={td}>
                        <input style={{ ...field, width: 80 }} type="number" min={0} max={100} step={0.1} value={e.shares[u]}
                          aria-label={`Share of ${nameOf(u)}`}
                          onChange={(ev) => { const v = ev.target.value; setSplitEdit((s) => ({ ...s, shares: { ...s.shares, [u]: v } })); }} />
                      </td>
                      <td style={{ ...td, fontFamily: FONT_NUM }}>{Number.isFinite(pct) ? krCp(kr.creditPool, pct) : '—'}</td>
                      {e.basis && (
                        <td style={td}>
                          {tasks.length === 0 ? <span style={{ color: TOK.muted }}>Added by hand</span> : (
                            <details>
                              <summary style={{ cursor: 'pointer', color: TOK.muted }}>{tasks.length} task{tasks.length === 1 ? '' : 's'}</summary>
                              <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                                {tasks.map((b) => (
                                  <li key={`${b.projectId}/${b.taskId}`} style={{ fontSize: 12 }}>
                                    {b.name} <span style={{ color: TOK.muted }}>({b.projectName}; weight {b.weight}{b.people[u] < 100 ? `, ${Math.round(b.people[u] * 10) / 10}%` : ''})</span>
                                  </li>
                                ))}
                              </ul>
                            </details>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 8, fontSize: 12.5 }}>
          <span style={{ fontFamily: FONT_NUM, color: valid ? TOK.muted : TOK.danger }}>Total {Math.round(total * 100) / 100}%{valid ? '' : ' (must be 100%)'}</span>
          {addable.length > 0 && (
            <select style={field} value="" aria-label="Add person"
              onChange={(ev) => { const v = ev.target.value; if (v) setSplitEdit((s) => ({ ...s, shares: { ...s.shares, [v]: '0' } })); }}>
              <option value="">Add person…</option>
              {addable.map((p) => <option key={p.uid} value={p.uid}>{p.name}</option>)}
            </select>
          )}
        </div>
        <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" style={{ ...primary, ...disabledLook(!valid || busy) }} disabled={!valid || busy} onClick={() => saveEdit(kr, false)}>Save</button>
          <button type="button" style={{ ...btn, ...disabledLook(!valid || busy) }} disabled={!valid || busy} onClick={() => saveEdit(kr, true)}><Lock size={14} /> Save and lock</button>
          <button type="button" style={btn} disabled={busy} onClick={() => setSplitEdit(null)}>Cancel</button>
        </div>
      </div>
    );
  };

  const renderSplit = (kr) => {
    if (kr.outcome == null) return <div style={{ marginTop: 8, fontSize: 12.5, color: TOK.muted }}>KR credit split: set the outcome first.</div>;
    if (kr.outcome === 'not_met') return <div style={{ marginTop: 8, fontSize: 12.5, color: TOK.muted }}>No KR credit (outcome: not met).</div>;
    if (splitEdit?.krId === kr.id) return renderSplitEditor(kr);
    const st = splits[kr.id];
    if (!st) return <div style={{ marginTop: 8, fontSize: 12.5, color: TOK.muted }}>Loading the split…</div>;
    if (st.error) return <div role="alert" style={{ marginTop: 8, fontSize: 12.5, color: TOK.danger }}>{st.error}</div>;
    const saved = st.data;
    const shares = saved?.shares || {};
    const uids = Object.keys(shares);
    const locked = saved?.sharesLocked === true;
    const cpOf = krCpShares(kr.creditPool, shares); // review M-1: the people add up to the pool
    return (
      <div style={{ marginTop: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12.5 }}>
          <b>KR credit split</b>
          {saved && (locked
            ? <span style={{ ...chip, color: TOK.healthGreen, background: TOK.healthGreenBg }}>Locked{saved.lockedAt ? ` ${String(saved.lockedAt).slice(0, 10)}` : ''}{saved.lockedBy ? ` by ${nameOf(saved.lockedBy)}` : ''}</span>
            : <span style={{ ...chip, color: TOK.healthAmber, background: TOK.healthAmberBg }}>Not locked</span>)}
          <span style={{ flex: 1 }} />
          {locked ? (
            <button type="button" style={btn} disabled={busy} onClick={() => unlockSplit(kr, saved)}><Unlock size={14} /> Unlock</button>
          ) : (
            <>
              <button type="button" style={btn} disabled={busy} onClick={() => suggest(kr)}>Suggest split</button>
              {saved && <button type="button" style={btn} disabled={busy} onClick={() => setSplitEdit({ krId: kr.id, shares: toEdit(shares), basis: null, unmapped: [], reason: null })}><Edit2 size={14} /> Edit</button>}
              {saved && (
                <button type="button" style={{ ...btn, ...disabledLook(!sharesValid(shares) || busy) }} disabled={!sharesValid(shares) || busy}
                  onClick={() => writeSplit(kr, shares, true)}><Lock size={14} /> Lock</button>
              )}
            </>
          )}
        </div>
        {!saved && <div style={{ fontSize: 12.5, color: TOK.muted, marginTop: 4 }}>No split yet. Suggest one from the Completed tasks of the linked functions.</div>}
        {uids.length > 0 && (
          <table style={{ borderCollapse: 'collapse', width: '100%', marginTop: 6 }}>
            <thead><tr><th style={th}>Person</th><th style={th}>%</th><th style={th}>cp</th></tr></thead>
            <tbody>
              {uids.map((u) => (
                <tr key={u}>
                  <td style={td}>{nameOf(u)}</td>
                  <td style={{ ...td, fontFamily: FONT_NUM }}>{shares[u]}</td>
                  <td style={{ ...td, fontFamily: FONT_NUM }}>{cpOf[u] ?? krCp(kr.creditPool, shares[u])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    );
  };

  const renderForm = () => (
    <div style={{ ...panel, marginBottom: 14 }}>
      <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>{draft.id ? 'Edit key result' : 'New key result'}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <label style={{ ...labelStyle, flex: '1 1 280px' }}>Name
          <input style={field} value={draft.name} maxLength={300} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Close the books by working day 5" />
        </label>
        <label style={labelStyle}>Year
          <input style={{ ...field, width: 80 }} type="number" min={2020} max={2100} step={1} value={draft.year} onChange={(e) => set('year', e.target.value)} />
        </label>
        <label style={labelStyle}>KR owner
          <select style={field} value={draft.ownerUid} onChange={(e) => set('ownerUid', e.target.value)}>
            <option value="">Choose…</option>
            {draft.ownerUid && !people.some((p) => p.uid === draft.ownerUid) && <option value={draft.ownerUid}>{nameOf(draft.ownerUid)}</option>}
            {people.map((p) => <option key={p.uid} value={p.uid}>{p.name}</option>)}
          </select>
        </label>
        <label style={labelStyle}>Unit
          <input style={{ ...field, width: 90 }} value={draft.unit} maxLength={30} onChange={(e) => set('unit', e.target.value)} placeholder="days, %, …" />
        </label>
        <label style={labelStyle}>Baseline
          <input style={{ ...field, width: 90 }} type="number" step="any" value={draft.baseline} onChange={(e) => set('baseline', e.target.value)} />
        </label>
        <label style={labelStyle}>Target
          <input style={{ ...field, width: 90 }} type="number" step="any" value={draft.target} onChange={(e) => set('target', e.target.value)} />
        </label>
        <label style={labelStyle}>Direction
          <select style={field} value={draft.direction} onChange={(e) => set('direction', e.target.value)}>
            <option value="up">Higher is better</option>
            <option value="down">Lower is better</option>
          </select>
        </label>
        <label style={labelStyle}>Status
          <select style={field} value={draft.status} onChange={(e) => set('status', e.target.value)}>
            <option value="">No status</option>
            {KR_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
        <label style={labelStyle}>Credit pool (cp)
          <input style={{ ...field, width: 90 }} type="number" min={0} step="any" value={draft.creditPool} onChange={(e) => set('creditPool', e.target.value)} />
        </label>
      </div>
      <fieldset style={{ marginTop: 10, border: '1px solid ' + TOK.line, borderRadius: 6, padding: '6px 10px' }}>
        <legend style={{ fontSize: 11.5, color: TOK.muted, padding: '0 4px' }}>Linked functions</legend>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 18px' }}>
          {groupedFunctions(draft.functionKeys).map((g) => (
            <div key={g.label} style={{ minWidth: 230, flex: '1 1 230px' }}>
              <div style={{ fontSize: 11.5, fontWeight: 600, color: TOK.subtle, margin: '4px 0 2px' }}>{g.label}</div>
              {g.items.map((f) => (
                <label key={f.key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, padding: '1px 0' }}>
                  <input type="checkbox" checked={draft.functionKeys.includes(f.key)} onChange={() => toggleFn(f.key)} />
                  {functionOptionLabel(f)}
                </label>
              ))}
            </div>
          ))}
        </div>
      </fieldset>
      {draftError && <div role="alert" style={{ marginTop: 8, fontSize: 12, color: TOK.danger }}>{draftError}</div>}
      <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
        <button type="button" style={{ ...primary, ...disabledLook(!!draftError || busy) }} disabled={!!draftError || busy} onClick={saveDraft}>Save</button>
        <button type="button" style={btn} disabled={busy} onClick={() => setDraft(null)}>Cancel</button>
      </div>
    </div>
  );

  const renderCheckInForm = (kr) => (
    <div style={{ ...panel, marginTop: 10 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
        <label style={labelStyle}>Date
          <input style={field} type="date" min={`${kr.year}-01-01`} max={checkInMaxDate(kr.year, todayVN())} value={checkIn.date} onChange={(e) => setCheckIn((c) => ({ ...c, date: e.target.value }))} />
        </label>
        <label style={labelStyle}>Value{kr.unit ? ` (${kr.unit})` : ''}
          <input style={{ ...field, width: 100 }} type="number" step="any" value={checkIn.value} onChange={(e) => setCheckIn((c) => ({ ...c, value: e.target.value }))} />
        </label>
        <label style={{ ...labelStyle, flex: '1 1 220px' }}>Note
          <input style={field} value={checkIn.note} maxLength={500} onChange={(e) => setCheckIn((c) => ({ ...c, note: e.target.value }))} />
        </label>
        <label style={labelStyle}>Status
          <select style={field} value={checkIn.status} onChange={(e) => setCheckIn((c) => ({ ...c, status: e.target.value }))}>
            <option value="keep">Keep ({kr.status ? STATUS_LABEL[kr.status] : 'no status'})</option>
            {KR_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
      </div>
      {ciError && <div role="alert" style={{ marginTop: 6, fontSize: 12, color: TOK.danger }}>{ciError}</div>}
      <div style={{ marginTop: 8, display: 'flex', gap: 8 }}>
        <button type="button" style={{ ...primary, ...disabledLook(!!ciError || busy) }} disabled={!!ciError || busy} onClick={saveCheckIn}>Add check-in</button>
        <button type="button" style={btn} disabled={busy} onClick={() => setCheckIn(null)}>Cancel</button>
      </div>
    </div>
  );

  const renderCard = (kr) => {
    const pct = krProgress(kr);
    const last = latestCheckIn(kr);
    const tone = STATUS_TONE[kr.status];
    const canCheckIn = !readOnly && !kr.archived && (canOwner || (uid && kr.ownerUid === uid));
    const history = [...(Array.isArray(kr.checkIns) ? kr.checkIns : [])].reverse().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    return (
      <div key={kr.id} style={{ border: '1px solid ' + TOK.line, borderRadius: 10, background: TOK.surface, padding: 14, opacity: kr.archived ? 0.75 : 1 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 260px', minWidth: 0 }}>
            <div style={{ fontSize: 14.5, fontWeight: 600 }}>
              {kr.name}
              {kr.archived && <span style={{ ...chip, marginLeft: 8, color: TOK.droppedFg, background: TOK.droppedBg }}>Archived</span>}
            </div>
            <div style={{ fontSize: 12, color: TOK.muted, marginTop: 2 }}>Owner: {nameOf(kr.ownerUid)}</div>
          </div>
          <span style={{ ...chip, color: tone ? tone.fg : TOK.plannedFg, background: tone ? tone.bg : TOK.plannedBg }}>{kr.status ? STATUS_LABEL[kr.status] : 'No status'}</span>
          {canOwner && (
            <span style={{ ...chip, color: TOK.programFg, background: TOK.programBg, fontFamily: FONT_NUM }}>Pool {kr.creditPool ?? 0} cp</span>
          )}
        </div>

        {Array.isArray(kr.functionKeys) && kr.functionKeys.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 8 }}>
            {kr.functionKeys.map((k) => <span key={k} style={{ ...chip, color: TOK.workstreamFg, background: TOK.workstreamBg }}>{functionLabel(k)}</span>)}
          </div>
        )}

        <div style={{ marginTop: 10 }}>
          <div role="progressbar" aria-label={`Progress of ${kr.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? undefined}
            style={{ height: 8, borderRadius: 999, background: TOK.line, overflow: 'hidden' }}>
            <div style={{ width: `${pct ?? 0}%`, height: '100%', background: tone ? tone.fg : TOK.accent }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', fontSize: 12, color: TOK.muted, marginTop: 4 }}>
            <span>
              Latest <b style={{ color: TOK.ink, fontFamily: FONT_NUM }}>{last ? fmt(last.value, kr.unit) : '—'}</b>
              {' '}of target <b style={{ color: TOK.ink, fontFamily: FONT_NUM }}>{fmt(kr.target, kr.unit)}</b>
              {' '}(baseline {fmt(kr.baseline, kr.unit)}, {kr.direction === 'down' ? 'lower is better' : 'higher is better'})
            </span>
            <span style={{ fontFamily: FONT_NUM }}>{pct == null ? 'No check-in yet' : `${pct}%`}</span>
          </div>
        </div>

        {canOwner && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 10, fontSize: 12.5 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>Outcome
              <select style={field} value={kr.outcome || ''} disabled={busy} onChange={(e) => setOutcome(kr, e.target.value)} aria-label={`Outcome of ${kr.name}`}>
                <option value="">Not set</option>
                <option value="met">{OUTCOME_LABEL.met}</option>
                <option value="not_met">{OUTCOME_LABEL.not_met}</option>
              </select>
            </label>
            <span style={{ flex: 1 }} />
            <button type="button" style={btn} disabled={busy} onClick={() => { setCheckIn(null); setDraft(draftOf(kr)); }}><Edit2 size={14} /> Edit</button>
            <button type="button" style={btn} disabled={busy} onClick={() => toggleArchive(kr)}>
              {kr.archived ? <><ArchiveRestore size={14} /> Unarchive</> : <><Archive size={14} /> Archive</>}
            </button>
          </div>
        )}
        {canOwner && renderSplit(kr)}

        {canCheckIn && checkIn?.krId !== kr.id && (
          <div style={{ marginTop: 10 }}>
            <button type="button" style={btn} disabled={busy} onClick={() => setCheckIn({ krId: kr.id, date: checkInMaxDate(kr.year, todayVN()), value: '', note: '', status: 'keep' })}><Plus size={14} /> Add check-in</button>
          </div>
        )}
        {canCheckIn && checkIn?.krId === kr.id && renderCheckInForm(kr)}

        <details style={{ marginTop: 10 }}>
          <summary style={{ cursor: 'pointer', fontSize: 12.5, color: TOK.muted }}>Check-ins ({history.length})</summary>
          {history.length === 0 ? (
            <div style={{ fontSize: 12.5, color: TOK.muted, padding: '6px 0' }}>No check-in yet.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ borderCollapse: 'collapse', width: '100%', marginTop: 6 }}>
                <thead>
                  <tr>{['Date', 'Value', 'Note', 'By', ...(canOwner ? [''] : [])].map((h, i) => <th key={h || i} style={{ textAlign: 'left', fontWeight: 600, fontSize: 11.5, color: TOK.muted, padding: '4px 8px', borderBottom: '1px solid ' + TOK.line }}>{h}</th>)}</tr>
                </thead>
                <tbody>
                  {history.map((c, i) => {
                    const voided = c.voided === true;
                    const cell = { fontSize: 12.5, padding: '4px 8px', ...(voided ? { textDecoration: 'line-through', color: TOK.muted } : null) };
                    return (
                      <tr key={c.id || i} title={voided ? 'Voided by the Owner: not counted' : undefined}>
                        <td style={{ ...cell, fontFamily: FONT_NUM, whiteSpace: 'nowrap' }}>{c.date}</td>
                        <td style={{ ...cell, fontFamily: FONT_NUM, whiteSpace: 'nowrap' }}>{fmt(c.value, kr.unit)}</td>
                        <td style={{ ...cell, overflowWrap: 'anywhere' }}>{typeof c.note === 'string' ? c.note : ''}</td>
                        <td style={cell}>{nameOf(c.byUid)}</td>
                        {canOwner && (
                          <td style={{ fontSize: 12, padding: '4px 8px', whiteSpace: 'nowrap' }}>
                            {voided ? <span style={{ color: TOK.muted }}>Voided</span> : (
                              <button type="button" style={{ ...btn, padding: '2px 8px', fontSize: 12 }} disabled={busy || !c.id}
                                onClick={() => voidOne(kr, c)} aria-label={`Void check-in of ${c.date}`}>Void</button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </details>
      </div>
    );
  };

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 16, fontFamily: FONT_STACK, color: TOK.ink }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: TOK.muted }}>Year
          <select style={field} value={year} onChange={(e) => { setYear(Number(e.target.value)); setDraft(null); setCheckIn(null); setSplitEdit(null); }}>
            {years.sort((a, b) => a - b).map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        {canOwner && (
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: TOK.muted }}>
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show archived
          </label>
        )}
        <span style={{ flex: 1 }} />
        {canOwner && !draft && (
          <button type="button" style={primary} disabled={busy} onClick={() => { setCheckIn(null); setDraft(blankDraft(year)); }}><Plus size={14} /> New key result</button>
        )}
      </div>
      {!canOwner && (
        <div style={{ fontSize: 12.5, color: TOK.muted, marginBottom: 12 }}>
          {readOnly ? 'View as: read only.' : 'Read only. The KR owner adds check-ins; the Owner sets up key results.'}
        </div>
      )}
      {canOwner && draft && renderForm()}
      {loading && <div style={{ fontSize: 13, color: TOK.muted }}>Loading…</div>}
      {!loading && loadError && <div role="alert" style={{ fontSize: 13, color: TOK.danger }}>{loadError}</div>}
      {!loading && !loadError && visible.length === 0 && (
        <div style={{ fontSize: 13, color: TOK.muted }}>No key results for {year}.</div>
      )}
      {!loading && !loadError && visible.length > 0 && (
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 460px), 1fr))' }}>
          {visible.map(renderCard)}
        </div>
      )}
    </div>
  );
}
