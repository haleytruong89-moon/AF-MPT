// Import programs into the open project (spec 2026-12-09 §3): choose file -> preview -> confirm.
// The App builds the preview (onPreview) and writes (onConfirm); this component only shows them.
import { useRef, useState } from 'react';
import { TOK, FONT_STACK, FONT_NUM } from '../theme.js';
import { importSummary } from '../importPrograms.js';

const btn = { fontFamily: FONT_STACK, fontSize: 12.5, padding: '5px 12px', borderRadius: 6, border: '1px solid ' + TOK.lineStrong, background: TOK.surface, color: TOK.ink, cursor: 'pointer' };
const primary = { ...btn, background: TOK.accent, borderColor: TOK.accent, color: '#FFFFFF' };
const chip = (isNew) => ({ fontSize: 11, borderRadius: 999, padding: '1px 8px', background: isNew ? TOK.doneBg : TOK.bg, color: isNew ? TOK.doneFg : TOK.muted });
const range = (a, b) => (a || b ? `${a || '…'} → ${b || '…'}` : 'no dates');

const TITLE = { owner: 'Import programs into', request: 'Send a plan for', review: 'Import request for' };

/**
 * mode: 'owner' (Owner imports now) | 'request' (PM / Deputy / Coordinator sends to the Owner) |
 *   'review' (Owner decides a stored request: initialPreview, request = { submitterName, note, submittedAt }).
 * onPreview(file) -> Promise<preview & { fileName, notSignedIn: [name], newMembers: [name] }> (throws on unreadable file);
 * onConfirm(preview, { note, makePm }) -> Promise<boolean> (true = done, closes); onReject(reason) -> Promise<boolean> (review).
 * pmName (review): the submitter offered as PM of the new programs (null = none).
 */
export function ImportProgramsModal({ mode = 'owner', projectName, onDownloadTemplate, onPreview, onConfirm, onReject, onClose,
  initialPreview = null, request = null, pmName = null }) {
  const inputRef = useRef(null);
  const [pv, setPv] = useState(initialPreview);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [makePm, setMakePm] = useState(!!pmName);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const review = mode === 'review';
  const run = async (fn) => { setBusy(true); try { if (await fn()) onClose(); } finally { setBusy(false); } };

  const pick = async (file) => {
    if (!file) return;
    setBusy(true); setErr(''); setPv(null);
    try { setPv(await onPreview(file)); } catch (e) { setErr(e?.message || 'Could not read the file.'); } finally { setBusy(false); }
  };
  const blocked = !pv || pv.errors.length > 0;

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="imp-pg-title" style={{ position: 'fixed', inset: 0, background: 'rgba(15,27,51,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
      onKeyDown={(e) => { if (e.key === 'Escape' && !busy) onClose(); }}>
      <div style={{ background: TOK.surface, borderRadius: 10, width: 640, maxWidth: '94vw', maxHeight: '88vh', display: 'flex', flexDirection: 'column', fontFamily: FONT_STACK, color: TOK.ink }}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid ' + TOK.line }}>
          <h2 id="imp-pg-title" style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{TITLE[mode]} “{projectName}”</h2>
        </div>
        <div style={{ padding: 18, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          {review && request && (
            <div style={{ border: '1px solid ' + TOK.line, borderRadius: 8, padding: '8px 12px', background: TOK.bg }}>
              <div><b>{request.submitterName}</b> sent this plan{request.submittedAt ? ` on ${request.submittedAt.slice(0, 10)}` : ''}. Checked again against the project as it is now.</div>
              {request.note && <div style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>“{request.note}”</div>}
            </div>
          )}
          <div style={{ color: TOK.muted, lineHeight: 1.55 }}>
            {mode === 'request' && 'Your plan goes to the Owner for approval; nothing changes in the project until the Owner approves. '}
            Adds programs, work streams and tasks from the import template to this project. The Project column is ignored.
            Existing tasks are never changed; a task whose name is already in the same work stream is skipped.
            Only Planned and In Progress tasks are imported.
          </div>
          {!review && <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" style={btn} onClick={onDownloadTemplate}>Download template</button>
            <button type="button" style={btn} disabled={busy} onClick={() => inputRef.current?.click()}>{pv ? 'Choose another file…' : 'Choose file…'}</button>
            <input ref={inputRef} type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
          </div>}
          {busy && <div style={{ color: TOK.muted }}>Reading…</div>}
          {err && <div role="alert" style={{ color: TOK.danger }}>{err}</div>}

          {pv && (
            <>
              <div style={{ fontWeight: 600 }}>{pv.fileName}: {importSummary(pv.counts)}</div>
              {pv.errors.length > 0 && (
                <div role="alert" style={{ border: '1px solid ' + TOK.dangerLine, background: TOK.overdueBg, color: TOK.overdueFg, borderRadius: 8, padding: '8px 12px' }}>
                  <div style={{ fontWeight: 600, marginBottom: 4 }}>{review ? 'This plan cannot be imported as it is (reject it with these reasons):' : 'Fix these rows and choose the file again — nothing will be imported:'}</div>
                  {pv.errors.slice(0, 20).map((e, i) => <div key={i}>{e.row ? `Row ${e.row}: ` : ''}{e.message}</div>)}
                  {pv.errors.length > 20 && <div>… and {pv.errors.length - 20} more</div>}
                  {pv.unknown.length > 0 && <div style={{ marginTop: 4 }}>Unknown names: add them in ⋯ → People directory, or use the names in the template's People sheet.</div>}
                </div>
              )}
              {pv.programs.map((p) => (
                <div key={p.name} style={{ border: '1px solid ' + TOK.line, borderRadius: 8, padding: '8px 12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                    <span style={{ flex: 1 }}>{p.name}</span><span style={chip(p.isNew)}>{p.isNew ? 'New program' : 'Existing'}</span>
                  </div>
                  {p.workstreams.map((w) => (
                    <div key={w.name} style={{ display: 'flex', alignItems: 'baseline', gap: 8, padding: '4px 0 0 12px', flexWrap: 'wrap' }}>
                      <span style={{ flex: '1 1 200px' }}>{w.name}</span>
                      <span style={chip(w.isNew)}>{w.isNew ? 'New' : 'Existing'}</span>
                      <span style={{ fontFamily: FONT_NUM, fontSize: 12 }}>{w.add.length} task{w.add.length === 1 ? '' : 's'}</span>
                      <span style={{ fontFamily: FONT_NUM, fontSize: 12, color: TOK.muted }}>{range(w.start, w.end)}</span>
                      {w.skipped.length > 0 && <div style={{ flexBasis: '100%', fontSize: 12, color: TOK.muted }}>Skipped (already there): {w.skipped.join(', ')}</div>}
                    </div>
                  ))}
                </div>
              ))}
              {pv.counts.programs > 0 && review && pmName && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                  <input type="checkbox" checked={makePm} onChange={(e) => setMakePm(e.target.checked)} /> Make {pmName} PM of the new program{pv.counts.programs === 1 ? '' : 's'}
                </label>
              )}
              {pv.counts.programs > 0 && !(review && pmName && makePm) && <div style={{ fontSize: 12, color: TOK.muted }}>New programs have no PM yet: the Owner assigns them in ⋯ → Roles… after the import.</div>}
              {pv.newMembers.length > 0 && <div style={{ fontSize: 12, color: TOK.muted }}>Added as project members: {pv.newMembers.join(', ')}.</div>}
              {pv.notSignedIn.length > 0 && <div style={{ fontSize: 12, color: TOK.muted }}>Not signed in yet (they see the tasks after their first sign-in or Link now): {pv.notSignedIn.join(', ')}.</div>}
              {mode === 'request' && !blocked && (
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5 }}>
                  Note to the Owner (optional)
                  <textarea value={note} maxLength={1000} rows={2} onChange={(e) => setNote(e.target.value)} style={{ fontFamily: FONT_STACK, fontSize: 13, padding: 6, borderRadius: 6, border: '1px solid ' + TOK.lineStrong }} />
                </label>
              )}
              {review && rejecting && (
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5 }}>
                  Reason (required, sent to {request?.submitterName || 'the submitter'})
                  <textarea autoFocus value={reason} maxLength={1000} rows={2} onChange={(e) => setReason(e.target.value)} style={{ fontFamily: FONT_STACK, fontSize: 13, padding: 6, borderRadius: 6, border: '1px solid ' + TOK.lineStrong }} />
                </label>
              )}
            </>
          )}
        </div>
        <div style={{ padding: '12px 18px', borderTop: '1px solid ' + TOK.line, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" style={btn} disabled={busy} onClick={onClose}>{review ? 'Later' : 'Cancel'}</button>
          {review && !rejecting && <button type="button" style={btn} disabled={busy} onClick={() => setRejecting(true)}>Reject…</button>}
          {review && rejecting && (
            <button type="button" style={reason.trim() && !busy ? { ...primary, background: TOK.danger, borderColor: TOK.danger } : { ...btn, opacity: 0.5, cursor: 'default' }}
              disabled={!reason.trim() || busy} onClick={() => run(() => onReject(reason.trim()))}>Reject</button>
          )}
          {!(review && rejecting) && (
            <button type="button" style={blocked || busy ? { ...primary, opacity: 0.5, cursor: 'default' } : primary} disabled={blocked || busy}
              onClick={() => run(() => onConfirm(pv, { note: note.trim() || null, makePm: review && !!pmName && makePm }))}>
              {mode === 'request' ? 'Send to Owner for approval' : `${review ? 'Approve and import' : 'Import'} ${pv && !blocked ? pv.counts.tasks : ''} task${pv?.counts.tasks === 1 ? '' : 's'}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
