// Editors for Owner lists (ops wave 1 E2, Settings → Lists). Rename in place, hide / show, add.
// Hide instead of delete: stored records keep the code, old items keep their label.
import { useState } from 'react';
import { TOK, FONT_STACK } from '../theme.js';
import { addItem, setItemActive, listError, LABEL_MAX } from '../adhocLists.js';
import { FUNCTION_GROUPS, FUNCTION_LABEL_MAX, addFunction } from '../workStructure.js';

export const field = { fontFamily: FONT_STACK, fontSize: 13, padding: '5px 8px', border: '1px solid ' + TOK.lineStrong, borderRadius: 6, background: TOK.surface, color: TOK.ink, minWidth: 0 };
export const btn = { fontFamily: FONT_STACK, fontSize: 12.5, padding: '5px 10px', borderRadius: 6, border: '1px solid ' + TOK.lineStrong, background: TOK.surface, color: TOK.ink, cursor: 'pointer', whiteSpace: 'nowrap' };
const heading = { fontSize: 12, fontWeight: 600, color: TOK.muted, textTransform: 'uppercase', letterSpacing: '.04em' };
const hiddenChip = { fontSize: 11, color: TOK.muted, background: TOK.bg, borderRadius: 999, padding: '1px 8px' };

/** { code, label, active } list. */
export function ListEditor({ title, help = null, list, onChange, idPrefix }) {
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
      <div style={heading}>{title}</div>
      {help && <div style={{ fontSize: 12, color: TOK.muted }}>{help}</div>}
      {list.map((x) => (
        <div key={x.code} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input id={`${idPrefix}-${x.code}`} aria-label={`Name of ${x.label}`} style={{ ...field, flex: 1, color: x.active ? TOK.ink : TOK.muted }}
            value={x.label} maxLength={LABEL_MAX}
            onChange={(e) => onChange(list.map((y) => (y.code === x.code ? { ...y, label: e.target.value } : y)))} />
          {!x.active && <span style={hiddenChip}>Hidden</span>}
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

/** Operation functions { key, label, group, active }, grouped; ADHOC is not in the list. */
export function FunctionListEditor({ items, onChange }) {
  const [draft, setDraft] = useState('');
  const [group, setGroup] = useState('A');
  const [addError, setAddError] = useState(null);
  const set = (key, patch) => onChange(items.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const add = () => {
    const r = addFunction(items, draft, group);
    if (r.error) { setAddError(r.error); return; }
    onChange(r.items);
    setDraft('');
    setAddError(null);
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {Object.entries(FUNCTION_GROUPS).map(([g, gLabel]) => (
        <section key={g} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={heading}>{gLabel}</div>
          {items.filter((x) => x.group === g).map((x) => (
            <div key={x.key} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 12, minWidth: 44, color: TOK.muted }}>{x.key}</span>
              <input aria-label={`Name of ${x.key}`} style={{ ...field, flex: 1, color: x.active ? TOK.ink : TOK.muted }} value={x.label} maxLength={FUNCTION_LABEL_MAX}
                onChange={(e) => set(x.key, { label: e.target.value })} />
              {!x.active && <span style={hiddenChip}>Hidden</span>}
              <button type="button" style={btn} onClick={() => set(x.key, { active: !x.active })}>{x.active ? 'Hide' : 'Show'}</button>
            </div>
          ))}
        </section>
      ))}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <select aria-label="Group of the new function" style={field} value={group} onChange={(e) => setGroup(e.target.value)}>
          {Object.entries(FUNCTION_GROUPS).map(([g, gLabel]) => <option key={g} value={g}>{gLabel}</option>)}
        </select>
        <input aria-label="New function" placeholder="Add a function" style={{ ...field, flex: '1 1 200px' }} value={draft} maxLength={FUNCTION_LABEL_MAX}
          onChange={(e) => { setDraft(e.target.value); setAddError(null); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <button type="button" style={btn} onClick={add}>Add</button>
      </div>
      {addError && <div style={{ fontSize: 12, color: TOK.danger }}>{addError}</div>}
    </div>
  );
}
