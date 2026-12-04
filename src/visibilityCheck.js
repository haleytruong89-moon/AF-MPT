// Ops wave 1 F (spec 2026-12-03 §3.6): project visibility checks shared by the Owner's Project
// settings and scripts/p2-visibility.mjs. Pure. Docs are [{ id, data }] as read from the v2
// sub-collections (the shim's loaded cache has the same shape).

export const VISIBILITIES = ['restricted', 'department'];
const OPEN_TASK = new Set(['Planned', 'InProgress', 'Submitted']);
const CLOSED_ACTION = new Set(['Done', 'Cancelled', 'Dropped']);
const arr = (v) => (Array.isArray(v) ? v : []);

export const visibilityOf = (doc) => (doc?.visibility === 'department' ? 'department' : 'restricted');

/**
 * People who would lose access to their own open work if the project became restricted:
 * PIC / contributors of open tasks and PIC of open actions who are not project members.
 * -> [{ uid, where, kind, id, name }] (one row per item and role)
 */
export function restrictLockout({ memberUids, tasks, actions }) {
  const inProject = new Set(arr(memberUids));
  const out = [];
  const add = (uid, kind, d, id, role) => {
    if (uid && !inProject.has(uid)) out.push({ uid, where: `${kind} ${id} ${role}`, kind, id, name: d?.name ?? d?.title ?? null });
  };
  for (const t of arr(tasks)) {
    if (!OPEN_TASK.has(t.data?.status)) continue;
    add(t.data?.picUid, 'task', t.data, t.id, 'PIC');
    for (const u of arr(t.data?.contributorUids)) add(u, 'task', t.data, t.id, 'contributor');
  }
  for (const a of arr(actions)) {
    if (CLOSED_ACTION.has(a.data?.status)) continue;
    add(a.data?.picUid, 'action', a.data, a.id, 'PIC');
  }
  return out;
}

/** Active workspace members outside the project (they gain or lose read + comment), sorted. */
export function outsideMembers({ memberUids, activeUids }) {
  const inProject = new Set(arr(memberUids));
  return [...new Set(arr(activeUids))].filter((u) => u && !inProject.has(u)).sort();
}

/** Lockout rows grouped by person for the Owner dialog: [{ uid, items: [text] }]. */
export function lockoutByPerson(rows) {
  const by = new Map();
  for (const r of arr(rows)) {
    const text = `${r.kind === 'task' ? 'Task' : 'Action'} "${r.name || r.id}" (${r.where.split(' ').pop()})`;
    if (!by.has(r.uid)) by.set(r.uid, []);
    if (!by.get(r.uid).includes(text)) by.get(r.uid).push(text);
  }
  return [...by].map(([uid, items]) => ({ uid, items }));
}

/**
 * Roll-forward (Copy structure): what the new project may take over from its source, for the
 * preview checkboxes. Only active people. -> { memberUids, coordinatorUids, visibility, webhook }
 */
export function rollForwardAccess({ memberUids, coordinatorUids, visibility, webhook, isActive, ownerUids = [] }) {
  const owners = new Set(arr(ownerUids));
  const keep = (u) => typeof u === 'string' && u && !owners.has(u) && isActive(u);
  return {
    memberUids: [...new Set(arr(memberUids).filter(keep))],
    coordinatorUids: [...new Set(arr(coordinatorUids).filter(keep))],
    visibility: visibility === 'department' ? 'department' : 'restricted',
    webhook: typeof webhook === 'string' && webhook.trim() ? webhook.trim() : null,
  };
}
