// Add-hoc case details editor (plan docs/superpowers/plans/2026-12-02-work-structure-part3-5.md, Task 2, R-j / R-k).
// One work stream of an ADHOC program = one case; its details are `ws.adhoc`. Modal (App's dialog shell)
// comes in as a prop: no App.jsx import. onSave(adhoc) writes on the latest tree (caller).
import { useState } from 'react';
import { TOK, FONT_STACK } from '../theme.js';
import { NOTE_MAX, validateCase, blankCase } from '../adhoc.js';
import { currentAdhocLists, optionsFor } from '../adhocLists.js';
import { functionChoices, functionOptionLabel } from '../workStructure.js';

const field = { fontFamily: FONT_STACK, fontSize: 13, padding: '5px 8px', border: '1px solid ' + TOK.lineStrong, borderRadius: 6, background: TOK.surface, color: TOK.ink };
const labelStyle = { display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11.5, color: TOK.muted };
const btn = { fontFamily: FONT_STACK, fontSize: 12.5, padding: '6px 12px', borderRadius: 6, border: '1px solid ' + TOK.lineStrong, background: TOK.surface, color: TOK.ink, cursor: 'pointer' };
const primary = { ...btn, background: TOK.accent, borderColor: TOK.accent, color: '#FFFFFF' };

function ListSelect({ label, list, value, onChange }) {
  return (
    <label style={labelStyle}>{label}
      <select style={field} value={value || ''} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        <option value="">— Choose</option>
        {list.map((x) => <option key={x.code} value={x.code}>{x.label}</option>)}
      </select>
    </label>
  );
}

export function AdhocCaseModal({ Modal, wsName, initial = null, onSave, onClose }) {
  const [c, setC] = useState(() => ({ ...blankCase(), ...(initial || {}) }));
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setC((x) => ({ ...x, [k]: v }));
  const lists = currentAdhocLists();
  const error = validateCase(c, lists);

  const save = async () => {
    if (error || busy) return;
    setBusy(true);
    try {
      await onSave({ ...c, note: (c.note || '').trim() });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Case details — ${wsName}`} onClose={onClose} width={560}>
      <div style={{ fontFamily: FONT_STACK, color: TOK.ink, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
          <ListSelect label="Request type" list={optionsFor(lists.requestTypes, initial?.requestType)} value={c.requestType} onChange={(v) => set('requestType', v)} />
          <ListSelect label="Requesting department" list={optionsFor(lists.departments, initial?.requesterDept)} value={c.requesterDept} onChange={(v) => set('requesterDept', v)} />
          <ListSelect label="Source" list={optionsFor(lists.sources, initial?.source)} value={c.source} onChange={(v) => set('source', v)} />
          <ListSelect label="Cause" list={optionsFor(lists.causes, initial?.cause)} value={c.cause} onChange={(v) => set('cause', v)} />
        </div>
        <label style={labelStyle}>Process (optional)
          <select style={field} value={c.processKey || ''} onChange={(e) => set('processKey', e.target.value || null)} aria-label="Process">
            <option value="">— None</option>
            {functionChoices([initial?.processKey]).groups.map((g) => (
              <optgroup key={g.group} label={g.label}>
                {g.items.map((f) => <option key={f.key} value={f.key}>{functionOptionLabel(f)}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
          <input type="checkbox" checked={!!c.planNextYear} onChange={(e) => set('planNextYear', e.target.checked)} />
          Plan next year (turn into planned work)
        </label>
        <label style={labelStyle}>Note
          <textarea style={{ ...field, minHeight: 70, resize: 'vertical' }} value={c.note || ''} maxLength={NOTE_MAX}
            onChange={(e) => set('note', e.target.value)} />
        </label>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end' }}>
          {error && <span style={{ fontSize: 12, color: TOK.danger, marginRight: 'auto' }}>{error}</span>}
          <button type="button" style={btn} onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" style={{ ...primary, opacity: error || busy ? 0.6 : 1, cursor: error || busy ? 'not-allowed' : 'pointer' }}
            disabled={!!error || busy} onClick={save}>Save</button>
        </div>
      </div>
    </Modal>
  );
}
