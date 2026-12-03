// Add-hoc lists editor (HOD 02/12): Owner adds, renames and hides requesting departments and
// request types. Hide instead of delete: old cases keep their label. onSave(lists) persists
// (caller: data.ts saveAdhocLists) and throws on failure. Modal comes in as a prop.
import { useState } from 'react';
import { TOK, FONT_STACK } from '../theme.js';
import { addItem, setItemActive, listError, LABEL_MAX } from '../adhocLists.js';

const field = { fontFamily: FONT_STACK, fontSize: 13, padding: '5px 8px', border: '1px solid ' + TOK.lineStrong, borderRadius: 6, background: TOK.surface, color: TOK.ink, minWidth: 0 };
const btn = { fontFamily: FONT_STACK, fontSize: 12.5, padding: '5px 10px', borderRadius: 6, border: '1px solid ' + TOK.lineStrong, background: TOK.surface, color: TOK.ink, cursor: 'pointer', whiteSpace: 'nowrap' };
const primary = { ...btn, background: TOK.accent, borderColor: TOK.accent, color: '#FFFFFF' };

function ListEditor({ title, list, onChange, idPrefix }) {
  const [draft, setDraft] = useState('');
  const [addError, setAddError] = useState(null);
  const error = listError(list);
  const add = () => {
    const r = addItem(list, draft);
    if (r.error) { setAddError(r.error); return; }
    onChange(r.list);
    setDraft('');
    setAddError(null);
  };
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: TOK.muted, textTransform: 'uppercase', letterSpacing: '.04em' }}>{title}</div>
      {list.map((x) => (
        <div key={x.code} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input id={`${idPrefix}-${x.code}`} aria-label={`Name of ${x.label}`} style={{ ...field, flex: 1, color: x.active ? TOK.ink : TOK.muted }}
            value={x.label} maxLength={LABEL_MAX}
            onChange={(e) => onChange(list.map((y) => (y.code === x.code ? { ...y, label: e.target.value } : y)))} />
          {!x.active && <span style={{ fontSize: 11, color: TOK.muted, background: TOK.bg, borderRadius: 999, padding: '1px 8px' }}>Hidden</span>}
          <button type="button" style={btn} onClick={() => onChange(setItemActive(list, x.code, !x.active))}>{x.active ? 'Hide' : 'Show'}</button>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
        <input id={`${idPrefix}-new`} aria-label={`New item in ${title}`} placeholder="Add a name" style={{ ...field, flex: 1 }} value={draft} maxLength={LABEL_MAX}
          onChange={(e) => { setDraft(e.target.value); setAddError(null); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <button type="button" style={btn} onClick={add}>Add</button>
      </div>
      {(addError || error) && <div style={{ fontSize: 12, color: TOK.danger }}>{addError || error}</div>}
    </section>
  );
}

export function AdhocListsModal({ Modal, initial, onSave, onClose }) {
  const [departments, setDepartments] = useState(initial.departments);
  const [requestTypes, setRequestTypes] = useState(initial.requestTypes);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const invalid = !!(listError(departments) || listError(requestTypes));
  const trimmed = (l) => l.map((x) => ({ ...x, label: x.label.trim() }));

  const save = async () => {
    if (invalid || busy) return;
    setBusy(true);
    setSaveError(null);
    try {
      await onSave({ departments: trimmed(departments), requestTypes: trimmed(requestTypes) });
    } catch (e) {
      setSaveError(`Not saved: ${e?.message || e}. Check your connection and try again.`);
      setBusy(false);
    }
  };

  return (
    <Modal title="Add-hoc lists" onClose={onClose} width={760}>
      <div style={{ fontFamily: FONT_STACK, color: TOK.ink, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ fontSize: 12.5, color: TOK.muted, lineHeight: 1.5 }}>
          Choices for "Requesting department" and "Request type" in Case details, for every Operation project.
          Renaming changes the name on old cases too. Hidden items are no longer offered for new cases; old cases keep them and Add-hoc review still counts them.
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
          <ListEditor title="Requesting departments" list={departments} onChange={setDepartments} idPrefix="adhoc-dept" />
          <ListEditor title="Request types" list={requestTypes} onChange={setRequestTypes} idPrefix="adhoc-type" />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end' }}>
          {saveError && <span style={{ fontSize: 12, color: TOK.danger, marginRight: 'auto' }}>{saveError}</span>}
          <button type="button" style={btn} onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" style={{ ...primary, opacity: invalid || busy ? 0.6 : 1, cursor: invalid || busy ? 'not-allowed' : 'pointer' }}
            disabled={invalid || busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </Modal>
  );
}
