// Import programs into the open project (spec 2026-12-09 §3): choose file -> preview -> confirm.
// The App builds the preview (onPreview) and writes (onConfirm); this component only shows them.
import { useRef, useState } from 'react';
import { TOK, FONT_STACK, FONT_NUM } from '../theme.js';
import { importSummary } from '../importPrograms.js';

const btn = { fontFamily: FONT_STACK, fontSize: 12.5, padding: '5px 12px', borderRadius: 6, border: '1px solid ' + TOK.lineStrong, background: TOK.surface, color: TOK.ink, cursor: 'pointer' };
const primary = { ...btn, background: TOK.accent, borderColor: TOK.accent, color: '#FFFFFF' };
const chip = (isNew) => ({ fontSize: 11, borderRadius: 999, padding: '1px 8px', background: isNew ? TOK.doneBg : TOK.bg, color: isNew ? TOK.doneFg : TOK.muted });
const range = (a, b) => (a || b ? `${a || '…'} → ${b || '…'}` : 'no dates');

/**
 * onPreview(file) -> Promise<preview & { fileName, notSignedIn: [name], newMembers: [name] }> (throws on unreadable file);
 * onConfirm(preview) -> Promise<boolean> (true = written).
 */
export function ImportProgramsModal({ projectName, onDownloadTemplate, onPreview, onConfirm, onClose }) {
  const inputRef = useRef(null);
  const [pv, setPv] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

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
          <h2 id="imp-pg-title" style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Import programs into “{projectName}”</h2>
        </div>
        <div style={{ padding: 18, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <div style={{ color: TOK.muted, lineHeight: 1.55 }}>
            Adds programs, work streams and tasks from the import template to this project. The Project column is ignored.
            Existing tasks are never changed; a task whose name is already in the same work stream is skipped.
            Only Planned and In Progress tasks are imported.
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" style={btn} onClick={onDownloadTemplate}>Download template</button>
            <button type="button" style={btn} disabled={busy} onClick={() => inputRef.current?.click()}>{pv ? 'Choose another file…' : 'Choose file…'}</button>
            <input ref={inputRef} type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
          {busy && <div style={{ color: TOK.muted }}>Reading…</div>}
          {err && <div role="alert" style={{ color: TOK.danger }}>{err}</div>}

          {pv && (
            <>
              <div style={{ fontWeight: 600 }}>{pv.fileName}: {importSummary(pv.counts)}</div>
              {pv.errors.length > 0 && (
                <div role="alert" style={{ border: '1px solid ' + TOK.dangerLine, background: TOK.overdueBg, color: TOK.overdueFg, borderRadius: 8, padding: '8px 12px' }}>
                  <div style={{ fontWeight: 600, marginBottom: 4 }}>Fix these rows and choose the file again — nothing will be imported:</div>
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
              {pv.counts.programs > 0 && <div style={{ fontSize: 12, color: TOK.muted }}>New programs have no PM yet: assign them in ⋯ → Roles… after the import.</div>}
              {pv.newMembers.length > 0 && <div style={{ fontSize: 12, color: TOK.muted }}>Added as project members: {pv.newMembers.join(', ')}.</div>}
              {pv.notSignedIn.length > 0 && <div style={{ fontSize: 12, color: TOK.muted }}>Not signed in yet (they see the tasks after their first sign-in or Link now): {pv.notSignedIn.join(', ')}.</div>}
            </>
          )}
        </div>
        <div style={{ padding: '12px 18px', borderTop: '1px solid ' + TOK.line, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" style={btn} disabled={busy} onClick={onClose}>Cancel</button>
          <button type="button" style={blocked || busy ? { ...primary, opacity: 0.5, cursor: 'default' } : primary} disabled={blocked || busy}
            onClick={async () => { setBusy(true); try { if (await onConfirm(pv)) onClose(); } finally { setBusy(false); } }}>
            Import {pv && !blocked ? pv.counts.tasks : ''} task{pv?.counts.tasks === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    </div>
  );
}
