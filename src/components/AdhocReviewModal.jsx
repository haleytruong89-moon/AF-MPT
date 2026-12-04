// Add-hoc review of an Operation project (plan docs/superpowers/plans/2026-12-02-work-structure-part3-5.md,
// Task 2, R-p). Read-only: totals, four breakdowns, the case list (Excel export) and the cases flagged
// "plan next year". Modal (App's dialog shell) comes in as a prop: no App.jsx import.
import { useMemo } from 'react';
import * as XLSX from 'xlsx';
import { TOK, FONT_STACK, FONT_NUM } from '../theme.js';
import { currentAdhocLists } from '../adhocLists.js';
import { UNSPECIFIED, adhocReview, labelOf, processLabel, caseListRows } from '../adhoc.js';
import { isValidYear } from '../workStructure.js';

const th = { textAlign: 'left', fontWeight: 600, fontSize: 11.5, color: TOK.muted, padding: '5px 8px', borderBottom: '1px solid ' + TOK.line, whiteSpace: 'nowrap' };
const td = { fontSize: 12.5, padding: '5px 8px', borderBottom: '1px solid ' + TOK.line, verticalAlign: 'top' };
const num = { ...td, fontFamily: FONT_NUM, textAlign: 'right', whiteSpace: 'nowrap' };
const btn = { fontFamily: FONT_STACK, fontSize: 12.5, padding: '6px 12px', borderRadius: 6, border: '1px solid ' + TOK.lineStrong, background: TOK.surface, color: TOK.ink, cursor: 'pointer' };
const h = { fontSize: 13, fontWeight: 600, margin: '14px 0 6px' };
const fmtH = (n) => (Math.round(n * 10) / 10).toString();

function Breakdown({ title, bucket, labelFn }) {
  const rows = Object.entries(bucket).sort((a, b) => b[1].hours - a[1].hours || b[1].cases - a[1].cases);
  return (
    <div style={{ border: '1px solid ' + TOK.line, borderRadius: 8, overflow: 'hidden' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead><tr><th style={th}>{title}</th><th style={{ ...th, textAlign: 'right' }}>Cases</th><th style={{ ...th, textAlign: 'right' }}>Hours</th></tr></thead>
        <tbody>
          {rows.length === 0 && <tr><td style={{ ...td, color: TOK.muted }} colSpan={3}>—</td></tr>}
          {rows.map(([code, v]) => (
            <tr key={code}>
              <td style={{ ...td, color: code === UNSPECIFIED ? TOK.muted : TOK.ink }}>{code === UNSPECIFIED ? 'Unspecified' : labelFn(code)}</td>
              <td style={num}>{v.cases}</td>
              <td style={num}>{fmtH(v.hours)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AdhocReviewModal({ Modal, project, onClose, showToast = null }) {
  const review = useMemo(() => adhocReview(project, { now: new Date() }), [project]);
  const year = isValidYear(project.year) ? Number(project.year) : null;
  const totals = useMemo(() => {
    const t = { cases: review.cases.length, hours: 0, onTime: 0, late: 0, open: 0, overdue: 0, pending: 0 };
    for (const c of review.cases) { t.hours += c.hours; t.onTime += c.onTime; t.late += c.late; t.open += c.open; t.overdue += c.overdue; t.pending += c.pending; }
    const rated = t.onTime + t.late;
    return { ...t, onTimePct: rated ? Math.round((t.onTime / rated) * 100) : null };
  }, [review]);

  const exportCases = () => {
    const ws = XLSX.utils.aoa_to_sheet(caseListRows(review));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Add-hoc cases');
    const stem = String(project.name || 'project').replace(/[^\w.-]+/g, '_');
    XLSX.writeFile(wb, `${stem}_addhoc_cases.xlsx`);
    if (showToast) showToast(`Exported ${review.cases.length} case${review.cases.length === 1 ? '' : 's'} to Excel`);
  };

  const stat = (label, value) => (
    <div style={{ border: '1px solid ' + TOK.line, borderRadius: 8, padding: '8px 12px', minWidth: 110 }}>
      <div style={{ fontSize: 11.5, color: TOK.muted }}>{label}</div>
      <div style={{ fontSize: 18, fontFamily: FONT_NUM }}>{value}</div>
    </div>
  );

  return (
    <Modal title={`Add-hoc review${year ? ` — ${year}` : ''}`} onClose={onClose} width={980}>
      <div style={{ fontFamily: FONT_STACK, color: TOK.ink }}>
        <div style={{ fontSize: 12.5, color: TOK.muted, marginBottom: 10 }}>
          Each work stream of the Add-hoc program is one case. Hours = estimated hours of tasks not dropped. On time / late = completed tasks handed in by / after their end date. Open = Planned / In progress (overdue = past the end date); tasks awaiting approval are not rated until decided.
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {stat('Cases', totals.cases)}
          {stat('Est. hours', fmtH(totals.hours))}
          {stat('On time', totals.onTimePct == null ? '—' : `${totals.onTimePct}%`)}
          {stat('Late tasks', totals.late)}
          {stat('Open tasks', totals.open)}
          {stat('Overdue', totals.overdue)}
          {stat('Awaiting approval', totals.pending)}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, marginTop: 14 }}>
          <Breakdown title="Request type" bucket={review.byType} labelFn={(c) => labelOf(currentAdhocLists().requestTypes, c)} />
          <Breakdown title="Requesting dept" bucket={review.byRequester} labelFn={(c) => labelOf(currentAdhocLists().departments, c)} />
          <Breakdown title="Cause" bucket={review.byCause} labelFn={(c) => labelOf(currentAdhocLists().causes, c)} />
          <Breakdown title="Process" bucket={review.byProcess} labelFn={processLabel} />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ ...h, flex: 1 }}>Cases</div>
          <button type="button" style={btn} disabled={!review.cases.length} onClick={exportCases}>Export Excel</button>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 760 }}>
            <thead>
              <tr>
                <th style={th}>Case</th><th style={th}>Request type</th><th style={th}>Requesting dept</th>
                <th style={{ ...th, textAlign: 'right' }}>Hours</th><th style={{ ...th, textAlign: 'right' }}>On time</th>
                <th style={{ ...th, textAlign: 'right' }}>Late</th><th style={{ ...th, textAlign: 'right' }}>Open</th>
                <th style={{ ...th, textAlign: 'right' }}>Overdue</th><th style={{ ...th, textAlign: 'right' }}>Awaiting approval</th>
              </tr>
            </thead>
            <tbody>
              {review.cases.length === 0 && <tr><td style={{ ...td, color: TOK.muted }} colSpan={9}>No cases yet.</td></tr>}
              {review.cases.map((c) => (
                <tr key={c.wsId}>
                  <td style={td}>{c.name}{c.adhoc?.planNextYear && <span style={{ marginLeft: 6, fontSize: 11, color: TOK.programFg }}>· plan next year</span>}</td>
                  <td style={{ ...td, color: c.adhoc ? TOK.ink : TOK.danger }}>{c.adhoc ? labelOf(currentAdhocLists().requestTypes, c.adhoc.requestType) : 'Case details missing'}</td>
                  <td style={td}>{labelOf(currentAdhocLists().departments, c.adhoc?.requesterDept)}</td>
                  <td style={num}>{fmtH(c.hours)}</td>
                  <td style={num}>{c.onTime}</td>
                  <td style={{ ...num, color: c.late ? TOK.danger : TOK.ink }}>{c.late}</td>
                  <td style={num}>{c.open}</td>
                  <td style={{ ...num, color: c.overdue ? TOK.danger : TOK.ink }}>{c.overdue}</td>
                  <td style={num}>{c.pending}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={h}>Plan next year</div>
        {review.planNextYear.length === 0
          ? <div style={{ fontSize: 12.5, color: TOK.muted }}>No case is flagged to plan next year.</div>
          : <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5 }}>{review.planNextYear.map((c) => <li key={c.wsId}>{c.name}</li>)}</ul>}
      </div>
    </Modal>
  );
}
