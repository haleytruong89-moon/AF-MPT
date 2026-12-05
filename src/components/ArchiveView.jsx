// Ops wave 1 G (spec 2026-12-03 §3.7): Archive page (Management). Owner: Unarchive and
// "Archive projects of year Y…"; managers see the list read-only. Archived projects are hidden
// from tracking but stay in My Work (open items), Team and every evaluation report.
import { useMemo, useState } from 'react';
import { TOK, FONT_STACK } from '../theme.js';
import { archiveGroups, bulkYears, bulkCandidates, bulkSummary } from '../archive.js';

const btn = { fontFamily: FONT_STACK, fontSize: 12.5, padding: '4px 10px', borderRadius: 6, border: '1px solid ' + TOK.lineStrong, background: TOK.surface, color: TOK.ink, cursor: 'pointer', whiteSpace: 'nowrap' };
const primary = { ...btn, background: TOK.accent, borderColor: TOK.accent, color: '#FFFFFF' };
const card = { border: '1px solid ' + TOK.line, borderRadius: 10, background: TOK.surface, padding: 16, display: 'flex', flexDirection: 'column', gap: 8 };
const chip = { fontSize: 11, borderRadius: 999, padding: '1px 8px', background: TOK.bg, color: TOK.muted };

const openText = (r) => (r.open == null ? 'not loaded' : r.open.total ? `${r.open.tasks} open task${r.open.tasks === 1 ? '' : 's'}, ${r.open.actions} open action${r.open.actions === 1 ? '' : 's'}` : 'no open items');

/**
 * archivedIds / otherIds: project ids (archived / not archived); ctx = { projects, names, isClosedId };
 * notLoaded = ids of closed projects not loaded yet (archived or not).
 * onArchive(rows) returns after the Owner confirmed and the saves were queued.
 */
export function ArchiveView({ archivedIds, otherIds, ctx, isOwner, notLoaded = [], onLoad, onOpen, onUnarchive, onArchive }) {
  const groups = useMemo(() => archiveGroups(archivedIds, ctx), [archivedIds, ctx]);
  const years = useMemo(() => bulkYears(otherIds, ctx), [otherIds, ctx]);
  const [year, setYear] = useState('');
  const [ticks, setTicks] = useState({});
  const [busy, setBusy] = useState(false);
  const candidates = useMemo(() => (year ? bulkCandidates(Number(year), otherIds, ctx) : []), [year, otherIds, ctx]);
  const ticked = (r) => (r.id in ticks ? ticks[r.id] : r.tick);
  const chosen = candidates.filter(ticked);

  return (
    <div style={{ padding: 20, maxWidth: 900, display: 'flex', flexDirection: 'column', gap: 14, fontFamily: FONT_STACK, color: TOK.ink }}>
      <div style={{ fontSize: 12.5, color: TOK.muted, lineHeight: 1.5 }}>
        Archived projects are hidden from the sidebar, Portfolio, Briefing, Meeting, Minutes, All-projects views and Search.
        Their open items stay in the assignees' My Work, and they still count in Team, Credits, Effort, Coaching and My record.
      </div>

      {notLoaded.length > 0 && (
        <div style={{ ...card, flexDirection: 'row', alignItems: 'center' }}>
          <span style={{ flex: 1, fontSize: 12.5 }}>{notLoaded.length} closed project{notLoaded.length === 1 ? ' is' : 's are'} not loaded yet: year and open items unknown.</span>
          <button type="button" style={btn} disabled={busy} onClick={async () => { setBusy(true); try { await onLoad(); } finally { setBusy(false); } }}>{busy ? 'Loading…' : 'Load details'}</button>
        </div>
      )}

      <section style={card} aria-labelledby="archive-list">
        <h3 id="archive-list" style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Archived projects</h3>
        {!groups.length && <div style={{ fontSize: 12.5, color: TOK.muted }}>No archived project.</div>}
        {groups.map((g) => (
          <div key={g.year ?? 'unknown'}>
            <div style={{ fontSize: 12, fontWeight: 600, color: TOK.muted, margin: '6px 0 2px' }}>{g.year ?? 'Year unknown (not loaded)'}</div>
            {g.rows.map((r) => (
              <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0', borderTop: '1px solid ' + TOK.line, fontSize: 13, flexWrap: 'wrap' }}>
                <span style={{ flex: '1 1 220px', minWidth: 0 }}>{r.name}</span>
                {r.kind && <span style={chip}>{r.kind === 'operation' ? 'Operation' : 'Change'}</span>}
                <span style={chip}>{r.closed ? 'Closed' : 'Open'}</span>
                <span style={{ fontSize: 12, color: r.open?.total ? TOK.overdueFg : TOK.muted, minWidth: 150 }}>{openText(r)}</span>
                <button type="button" style={btn} onClick={() => onOpen(r.id)}>Open</button>
                {isOwner && <button type="button" style={btn} onClick={() => onUnarchive(r.id)}>Unarchive</button>}
              </div>
            ))}
          </div>
        ))}
      </section>

      {isOwner && (
        <section style={card} aria-labelledby="archive-bulk">
          <h3 id="archive-bulk" style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Archive projects of a year</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <label htmlFor="archive-year">Year</label>
            <select id="archive-year" style={{ ...btn, cursor: 'default' }} value={year} onChange={(e) => { setYear(e.target.value); setTicks({}); }}>
              <option value="">— choose</option>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
            {!years.length && <span style={{ fontSize: 12, color: TOK.muted }}>No project to archive{notLoaded.length ? ' (load the closed projects first)' : ''}.</span>}
          </div>
          {year && candidates.map((r) => (
            <label key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, padding: '2px 0' }}>
              <input type="checkbox" checked={ticked(r)} onChange={(e) => setTicks({ ...ticks, [r.id]: e.target.checked })} />
              <span style={{ flex: 1 }}>{r.name}</span>
              <span style={chip}>{r.closed ? 'Closed' : 'Open'}</span>
              <span style={{ fontSize: 12, color: r.open?.total ? TOK.overdueFg : TOK.muted, minWidth: 150 }}>{openText(r)}</span>
            </label>
          ))}
          {year && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ flex: 1, fontSize: 12, color: TOK.muted }}>{chosen.length ? bulkSummary(chosen) : 'Tick the projects to archive.'}</span>
              <button type="button" style={chosen.length && !busy ? primary : { ...btn, opacity: 0.6, cursor: 'default' }} disabled={!chosen.length || busy}
                onClick={async () => { setBusy(true); try { if (await onArchive(chosen)) { setYear(''); setTicks({}); } } finally { setBusy(false); } }}>
                Archive {chosen.length || ''}…
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
