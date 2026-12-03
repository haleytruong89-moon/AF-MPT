// Ops wave 1 C (review 03/12 R3): assignments stored by name only (the person was invited
// before their first sign-in) get their uid from the directory. Shared by
// scripts/lib/backfill-plan.mjs (Admin script) and the app's Owner "Link now".
// Never overwrites a stored picUid (a mismatch is listed), only appends to
// contributorUids, includes closed items, and lists what it cannot fix.
import { canonicalPerson } from './directory.js';
import { foldName } from './identity.js';

const arr = (v) => (Array.isArray(v) ? v : []);
const hasOwn = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k);
const val = (o, k) => (hasOwn(o, k) ? o[k] : null);

/**
 * state = { doc, tasks, actions } (lists of { id, data });
 * dirIndex = buildDirectoryIndex(members + invites); uidByEmail: Map email -> uid (members);
 * statusOf: Map uid -> member status.
 * -> { changes: [{ kind, id, name, status, version, fields: [{ key, had, before, after }] }],
 *      mismatch, unresolved, inactive, conflicts: string[] }
 */
export function linkChanges({ state, dirIndex, uidByEmail = new Map(), statusOf = new Map() }) {
  const doc = state?.doc || {};
  const out = { changes: [], mismatch: [], unresolved: [], inactive: [], conflicts: [] };
  const groups = new Set(arr(doc.contributorRegistry).map((g) => foldName(typeof g === 'string' ? g : g?.name || '')).filter(Boolean));
  const conflictKeys = new Set(arr(dirIndex?.conflicts).map((c) => c.alias));

  // -> { uid, email } when the name is a signed-in active member; else { reason } (null = blank / group).
  const resolve = (raw, where) => {
    if (raw == null || (typeof raw === 'string' && !raw.trim())) return null;
    const s = String(raw);
    if (groups.has(foldName(s))) return null;
    const key = s.trim().toLowerCase();
    if (conflictKeys.has(key) || conflictKeys.has(foldName(s))) {
      out.conflicts.push(`${where}: "${s.trim()}" matches more than one person in the directory`);
      return { reason: 'alias-conflict' };
    }
    const p = canonicalPerson(dirIndex, s);
    if (!p.known) { out.unresolved.push({ where, name: s.trim(), reason: 'not in the directory' }); return { reason: 'unknown' }; }
    const uid = uidByEmail.get(p.id) || null;
    if (!uid) { out.unresolved.push({ where, name: s.trim(), reason: `${p.id} has not signed in yet` }); return { reason: 'no-uid' }; }
    if (statusOf.get(uid) !== 'active') { out.inactive.push({ where, name: s.trim(), uid, status: statusOf.get(uid) ?? 'not in members' }); return { reason: 'inactive' }; }
    return { uid, email: p.id };
  };

  for (const kind of ['tasks', 'actions']) {
    for (const d of arr(state?.[kind])) {
      const data = d.data || {};
      const label = `${kind === 'tasks' ? 'task' : 'action'} ${d.id}`;
      const fields = [];
      const pic = resolve(data.pic, `${label} PIC`);
      if (pic?.uid) {
        const stored = val(data, 'picUid');
        if (stored == null) {
          fields.push({ key: 'picUid', had: hasOwn(data, 'picUid'), before: stored, after: pic.uid });
          if (val(data, 'picEmail') !== pic.email) fields.push({ key: 'picEmail', had: hasOwn(data, 'picEmail'), before: val(data, 'picEmail'), after: pic.email });
        } else if (stored !== pic.uid) {
          out.mismatch.push({ where: label, name: String(data.pic).trim(), stored, resolved: pic.uid });
        }
      }
      if (kind === 'tasks') {
        const cur = arr(data.contributorUids);
        const add = [];
        for (const c of arr(data.contributors)) {
          const r = resolve(c, `${label} contributor`);
          if (r?.uid && !cur.includes(r.uid) && !add.includes(r.uid)) add.push(r.uid);
        }
        if (add.length) fields.push({ key: 'contributorUids', had: hasOwn(data, 'contributorUids'), before: val(data, 'contributorUids'), after: [...cur, ...add] });
      }
      if (fields.length) {
        out.changes.push({ kind, id: d.id, name: data.name ?? data.title ?? d.id, status: data.status ?? null, version: data.version ?? 0, fields });
      }
    }
  }
  out.conflicts = [...new Set(out.conflicts)];
  return out;
}

// uids that gain project read access (restricted projects only; never revoked).
export function linkGrants(doc, changes) {
  const set = new Set();
  for (const c of changes) {
    for (const f of c.fields) {
      if (f.key === 'picUid') set.add(f.after);
      if (f.key === 'contributorUids') for (const u of f.after) if (!arr(f.before).includes(u)) set.add(u);
    }
  }
  if (doc?.visibility === 'department') return [];
  return [...set].sort().filter((u) => !arr(doc?.memberUids).includes(u) || !arr(doc?.memberIds).includes(u));
}

// One row per person to link, for the Owner preview: [{ kind, id, name, field, uid }].
export function linkRows(changes) {
  const rows = [];
  for (const c of changes) {
    for (const f of c.fields) {
      if (f.key === 'picUid') rows.push({ kind: c.kind, id: c.id, name: c.name, field: 'PIC', uid: f.after });
      if (f.key === 'contributorUids') for (const u of f.after) if (!arr(f.before).includes(u)) rows.push({ kind: c.kind, id: c.id, name: c.name, field: 'Contributor', uid: u });
    }
  }
  return rows;
}

const STAMP_KEYS = ['version', 'updatedBy', 'updatedAt'];
// executeV2Save ops for the changes: each doc rewritten as stored plus the new fields
// (the executor adds version + 1, updatedBy, updatedAt, and checks the stored version).
// docs = { tasks: Map, actions: Map } of { data, version? } (the shim's loaded cache).
export function linkOps(changes, docs) {
  const ops = [];
  for (const c of changes) {
    const entry = docs?.[c.kind]?.get(c.id);
    if (!entry) continue;
    const data = {};
    for (const [k, v] of Object.entries(entry.data || {})) if (!STAMP_KEYS.includes(k)) data[k] = v;
    for (const f of c.fields) data[f.key] = f.after;
    const version = typeof entry.version === 'number' ? entry.version : (entry.data?.version ?? 0);
    ops.push({ kind: c.kind, op: 'update', id: c.id, data, expectVersion: version });
  }
  return ops;
}

// Owner confirm text for Link now: previews = [{ name, rows: [{ kind, name, field, person }], grants, skipped, conflicts }].
export function linkPreviewText(previews, max = 40) {
  const lines = [];
  let shown = 0;
  let total = 0;
  for (const p of previews || []) {
    total += p.rows.length;
    if (!p.rows.length) continue;
    lines.push(`${p.name}${p.grants.length ? ` (+${p.grants.length} member${p.grants.length > 1 ? 's' : ''})` : ''}:`);
    for (const r of p.rows) {
      if (shown >= max) continue;
      lines.push(`  ${r.person} — ${r.field} of ${r.kind === 'tasks' ? 'task' : 'action'} "${r.name}"`);
      shown++;
    }
  }
  if (total > shown) lines.push(`…and ${total - shown} more.`);
  const blocked = (previews || []).filter((p) => p.conflicts.length);
  if (blocked.length) lines.push('', `Not linked (a name matches two people — fix the aliases in People directory first): ${blocked.map((p) => p.name).join(', ')}.`);
  return lines.join('\n');
}

export const unlinkedCount = (previews) => (previews || []).filter((p) => !p.conflicts.length).reduce((n, p) => n + p.rows.length, 0);
