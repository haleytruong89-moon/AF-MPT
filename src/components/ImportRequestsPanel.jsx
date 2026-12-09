// My Work block for import requests (spec 2026-12-09 §4).
// Owner: requests waiting for a decision (Review). Submitter: own requests, pending and decided in
// the last 7 days (Withdraw while pending). Renders nothing when the list is empty.
import { TOK, FONT_STACK } from '../theme.js';
import { importRequestLabel } from '../importRequests.js';

const btn = { fontFamily: FONT_STACK, fontSize: 12, padding: '3px 10px', borderRadius: 6, border: '1px solid ' + TOK.lineStrong, background: TOK.surface, color: TOK.ink, cursor: 'pointer' };
const STATUS = {
  Pending: { label: 'Waiting for Owner approval', fg: TOK.inprogFg, bg: TOK.inprogBg },
  Approved: { label: 'Approved — imported', fg: TOK.doneFg, bg: TOK.doneBg },
  Rejected: { label: 'Rejected', fg: TOK.overdueFg, bg: TOK.overdueBg },
};

/**
 * ownerItems: [{ project, request, waitingDays }] (Owner) or null; mine: [request] (submitter);
 * nameOfProject(id); onReview(item); onWithdraw(request).
 */
export function ImportRequestsPanel({ ownerItems = null, mine = [], nameOfProject, onReview, onWithdraw }) {
  const rows = ownerItems || mine;
  if (!rows.length) return null;
  return (
    <section aria-labelledby="imp-req-title" style={{ background: TOK.surface, border: '1px solid ' + TOK.line, borderRadius: 8, padding: 14, marginBottom: 14, fontFamily: FONT_STACK }}>
      <h3 id="imp-req-title" style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 600 }}>
        {ownerItems ? `Import requests waiting for you (${rows.length})` : 'My import requests'}
      </h3>
      {ownerItems && ownerItems.map((it, i) => (
        <div key={it.request.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0', borderTop: i ? '1px solid ' + TOK.line : 'none', fontSize: 12.5 }}>
          <span style={{ flex: 1, minWidth: 0 }}>{it.project.name} › {importRequestLabel(it.request)}</span>
          <span style={{ fontSize: 11, color: it.waitingDays >= 3 ? TOK.overdueFg : TOK.muted, fontWeight: it.waitingDays >= 3 ? 600 : 400, whiteSpace: 'nowrap' }}>
            Waiting {it.waitingDays} working day{it.waitingDays === 1 ? '' : 's'}
          </span>
          <button type="button" style={btn} onClick={() => onReview(it)}>Review</button>
        </div>
      ))}
      {!ownerItems && mine.map((r, i) => {
        const s = STATUS[r.status] || STATUS.Pending;
        return (
          <div key={r.id} style={{ padding: '6px 0', borderTop: i ? '1px solid ' + TOK.line : 'none', fontSize: 12.5 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ flex: 1, minWidth: 0 }}>{nameOfProject(r.projectId)} › {importRequestLabel(r)}</span>
              <span style={{ fontSize: 11, borderRadius: 999, padding: '1px 8px', color: s.fg, background: s.bg, whiteSpace: 'nowrap' }}>{s.label}</span>
              {r.status === 'Pending' && <button type="button" style={btn} onClick={() => onWithdraw(r)}>Withdraw</button>}
            </div>
            {r.status === 'Rejected' && r.reason && <div style={{ color: TOK.muted, marginTop: 2 }}>Reason: {r.reason}</div>}
          </div>
        );
      })}
    </section>
  );
}
