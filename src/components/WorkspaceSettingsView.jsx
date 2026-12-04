// Ops wave 1 E (spec docs/superpowers/specs/2026-12-03-ops-config-wave1-design.md §3.5): Owner-only
// Settings page. One section saved at a time (onSave(section, value) -> data.ts saveConfigSection,
// throws on failure). Each value shows its default; "Reset to default" puts the default back in the
// form (saved with the section). Lists (Add-hoc, functions, departments) come in PR E2.
import { useState } from 'react';
import { TOK, FONT_STACK } from '../theme.js';
import { DEFAULT_CONFIG, FIELD_RANGES, sectionError, HOLIDAY_LABEL_MAX } from '../workspaceConfig.js';

const field = { fontFamily: FONT_STACK, fontSize: 13, padding: '5px 8px', border: '1px solid ' + TOK.lineStrong, borderRadius: 6, background: TOK.surface, color: TOK.ink, minWidth: 0 };
const btn = { fontFamily: FONT_STACK, fontSize: 12.5, padding: '5px 10px', borderRadius: 6, border: '1px solid ' + TOK.lineStrong, background: TOK.surface, color: TOK.ink, cursor: 'pointer', whiteSpace: 'nowrap' };
const primary = { ...btn, background: TOK.accent, borderColor: TOK.accent, color: '#FFFFFF' };
const card = { border: '1px solid ' + TOK.line, borderRadius: 10, background: TOK.surface, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 };

const LABELS = {
  capacity: { defaultHours: ['Default hours per person per month', 'h'] },
  workload: {
    stretchedOpen: ['Stretched (amber) at open tasks (Planned + In Progress) ≥', 'tasks'],
    overloadOpen: ['Overloaded at open tasks (Planned + In Progress) ≥', 'tasks'],
    overloadOverdue: ['Overloaded at overdue tasks ≥', 'tasks'],
    hoursAmberPct: ['Stretched (amber) from hours ≥', '% of capacity'],
    hoursRedPct: ['Overloaded (red) above hours >', '% of capacity'],
  },
  reminders: {
    escalationDays: ['Escalate a close request after', 'working days'],
    staleDays: ['Task listed as "no update" after', 'days'],
    raidReviewDays: ['RAID item needs a review after', 'days'],
    rejectedKeepDays: ['Keep "rejected" items in Needs attention for', 'days'],
    sentKeepDays: ['Keep approved items in "Sent for approval" for', 'days'],
  },
};
const TITLES = {
  calendar: ['Calendar', 'Public holidays are not working days (weekends Sat–Sun always are not). Used for escalation, load by hours and recurring due dates (a due date on a holiday moves to the next working day).'],
  capacity: ['Capacity', 'Used when a person has no capacity of their own in People directory.'],
  workload: ['Workload', 'One definition for Team and Portfolio. A person is shown at the worse of the task-count level and the hours level.'],
  reminders: ['Reminders', 'How long items wait or stay listed in My Work, Portfolio and RAID.'],
};

function SectionShell({ section, error, saving, dirty, onSave, children }) {
  const [title, help] = TITLES[section];
  return (
    <section style={card} aria-labelledby={`settings-${section}`}>
      <div>
        <h3 id={`settings-${section}`} style={{ margin: 0, fontSize: 14, fontWeight: 600, color: TOK.ink }}>{title}</h3>
        <div style={{ fontSize: 12, color: TOK.muted, marginTop: 2 }}>{help}</div>
      </div>
      {children}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <button type="button" style={dirty && !error ? primary : { ...btn, opacity: 0.6, cursor: 'default' }} disabled={!dirty || !!error || saving} onClick={onSave}>
          {saving ? 'Saving…' : `Save ${title.toLowerCase()}`}
        </button>
        {error && <span role="alert" style={{ fontSize: 12, color: TOK.overdueFg }}>{error}</span>}
      </div>
    </section>
  );
}

function NumberSection({ section, value, onSave }) {
  const [draft, setDraft] = useState(() => Object.fromEntries(Object.keys(FIELD_RANGES[section]).map((k) => [k, String(value[k])])));
  const [saving, setSaving] = useState(false);
  const parsed = Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v.trim() === '' ? NaN : Number(v)]));
  const error = sectionError(section, parsed);
  const dirty = Object.keys(draft).some((k) => parsed[k] !== value[k]);
  const save = async () => { setSaving(true); try { await onSave(section, parsed); } finally { setSaving(false); } };
  return (
    <SectionShell section={section} error={dirty ? error : null} saving={saving} dirty={dirty} onSave={save}>
      {Object.keys(FIELD_RANGES[section]).map((k) => {
        const [label, unit] = LABELS[section][k];
        const def = DEFAULT_CONFIG[section][k];
        const [min, max] = FIELD_RANGES[section][k];
        return (
          <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13 }}>
            <label htmlFor={`cfg-${section}-${k}`} style={{ flex: '1 1 260px', color: TOK.ink }}>{label}</label>
            <input id={`cfg-${section}-${k}`} type="number" min={min} max={max} step={1} style={{ ...field, width: 80 }}
              value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
            <span style={{ color: TOK.muted, minWidth: 90 }}>{unit}</span>
            <span style={{ color: TOK.subtle, fontSize: 12 }}>default {def}</span>
            {Number(draft[k]) !== def && (
              <button type="button" style={btn} onClick={() => setDraft({ ...draft, [k]: String(def) })}>Reset to default</button>
            )}
          </div>
        );
      })}
    </SectionShell>
  );
}

function CalendarSection({ value, onSave }) {
  const [list, setList] = useState(value.holidays);
  const [date, setDate] = useState('');
  const [label, setLabel] = useState('');
  const [saving, setSaving] = useState(false);
  const next = { holidays: [...list].sort((a, b) => a.date.localeCompare(b.date)) };
  const error = sectionError('calendar', next);
  const dirty = JSON.stringify(next.holidays) !== JSON.stringify(value.holidays);
  const add = () => {
    if (!date) return;
    setList([...list.filter((h) => h.date !== date), { date, label: label.trim() }]);
    setDate('');
    setLabel('');
  };
  const save = async () => { setSaving(true); try { await onSave('calendar', next); } finally { setSaving(false); } };
  const years = [...new Set(next.holidays.map((h) => h.date.slice(0, 4)))];
  return (
    <SectionShell section="calendar" error={dirty ? error : null} saving={saving} dirty={dirty} onSave={save}>
      {!years.length && <div style={{ fontSize: 12.5, color: TOK.muted }}>No holidays yet (default: none).</div>}
      {years.map((y) => (
        <div key={y}>
          <div style={{ fontSize: 12, fontWeight: 600, color: TOK.muted, margin: '4px 0' }}>{y}</div>
          {next.holidays.filter((h) => h.date.startsWith(y)).map((h) => (
            <div key={h.date} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, padding: '2px 0' }}>
              <span style={{ fontFamily: 'JetBrains Mono, monospace', minWidth: 96 }}>{h.date}</span>
              <span style={{ flex: 1, color: TOK.ink }}>{h.label || <span style={{ color: TOK.subtle }}>(no label)</span>}</span>
              <button type="button" style={btn} aria-label={`Remove ${h.date}`} onClick={() => setList(list.filter((x) => x.date !== h.date))}>Remove</button>
            </div>
          ))}
        </div>
      ))}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <input type="date" aria-label="Holiday date" style={field} value={date} onChange={(e) => setDate(e.target.value)} />
        <input aria-label="Holiday name" placeholder="Name (e.g. Tet)" maxLength={HOLIDAY_LABEL_MAX} style={{ ...field, flex: '1 1 160px' }} value={label}
          onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <button type="button" style={btn} disabled={!date} onClick={add}>Add holiday</button>
      </div>
    </SectionShell>
  );
}

/** config = resolved settings (configFrom); usageToday = approximate reads today or null. */
export function WorkspaceSettingsView({ config, onSave, usageToday = null, dailyLimit = 50000 }) {
  // key = saved value, so a section's form restarts from what was saved.
  return (
    <div style={{ padding: 20, maxWidth: 820, display: 'flex', flexDirection: 'column', gap: 14, fontFamily: FONT_STACK }}>
      <div style={{ fontSize: 12.5, color: TOK.muted }}>
        Operating settings for the whole workspace. Only the Owner sees this page. Each section is saved on its own; everyone gets the new values when they reload AF-MPT.
      </div>
      <CalendarSection key={JSON.stringify(config.calendar)} value={config.calendar} onSave={onSave} />
      <NumberSection key={'c' + JSON.stringify(config.capacity)} section="capacity" value={config.capacity} onSave={onSave} />
      <NumberSection key={'w' + JSON.stringify(config.workload)} section="workload" value={config.workload} onSave={onSave} />
      <NumberSection key={'r' + JSON.stringify(config.reminders)} section="reminders" value={config.reminders} onSave={onSave} />
      <section style={card}>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: TOK.ink }}>Usage</h3>
        <div style={{ fontSize: 13, color: TOK.ink }}>
          {usageToday == null ? 'Firestore reads today: not counted yet.' : `Firestore reads today: about ${usageToday.toLocaleString('en-US')} of ${dailyLimit.toLocaleString('en-US')} (free plan limit).`}
        </div>
        <div style={{ fontSize: 12, color: TOK.muted }}>The app figure is approximate; Firebase Console → Usage has the exact one.</div>
      </section>
    </div>
  );
}
