import { describe, it, expect } from 'vitest';
import fixture from '../fixtures/v1-project.json';
import { splitProject, assembleProject } from '../../src/migrateV2.js';
import { buildDirectoryIndex } from '../../src/directory.js';
import { planV2Save, DELETE_FIELD, programMetaPatch, programOfRelatedTasks } from '../../src/planV2Save.js';
import { taskUsage } from '../../src/purgeGuards.js';
import { generateQuarter, generationInputs, appendGenerated } from '../../src/recurring.js';

const clone = (x) => JSON.parse(JSON.stringify(x));
const dirIndex = buildDirectoryIndex([
  { email: 'alice@smartosc.com', displayName: 'Alice Nguyen' },
  { email: 'bob@smartosc.com', displayName: 'Bob' },
  { email: 'carol@smartosc.com', displayName: 'Carol Tran' },
]);
const uidByEmail = new Map([['alice@smartosc.com', 'uid1'], ['bob@smartosc.com', 'uid2']]);

// Stored v2 state: the split fixture with role data, version 3 everywhere,
// plus stale stamps / claims as the read path would return them.
function makeLoaded() {
  const s = splitProject(clone(fixture), { wid: 'main', dirIndex, uidByEmail });
  s.meta.programMeta.pg1.pmUid = 'uidPM';
  s.meta.programMeta.pg2.deputyUid = 'uidPM2';
  const toMap = (list) => new Map(list.map(({ id, data }) => [id, {
    version: 3, data: { ...data, version: 3, updatedBy: 'someone', updatedAt: 123 },
  }]));
  const docs = {
    workstreams: toMap(s.workstreams),
    tasks: toMap(s.tasks),
    actions: toMap(s.actions),
    raid: toMap(s.raid),
    decisions: toMap(s.decisions),
  };
  docs.workstreams.get('w3').data.leadUid = 'uidLead';
  docs.raid.get('pg1').data.viaProgramId = 'stale';
  return { meta: s.meta, docs };
}
const treeOf = (loaded) => {
  const list = (m) => [...m.entries()].map(([id, e]) => ({ id, data: e.data }));
  const d = loaded.docs;
  return clone(assembleProject(loaded.meta, list(d.workstreams), list(d.tasks), list(d.actions), list(d.raid), list(d.decisions)).project);
};
const ctx = (over = {}) => ({ uid: 'uid1', wid: 'main', pid: 'proj_fx', isOwner: false, dirIndex, uidByEmail, ...over });
const ws1 = (tree) => tree.programs[0].workstreams[0];
const allOps = (r) => r.batches.flat();

describe('planV2Save', () => {
  it('unchanged tree -> no ops, no metaPatch', () => {
    const loaded = makeLoaded();
    const r = planV2Save(loaded, treeOf(loaded), ctx());
    expect(r).toEqual({ batches: [], metaPatch: null, refused: null });
  });

  it('planV2Save ignores __v2.roles and __v2.approvals (no ops, no metaPatch)', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    tree.__v2 = {
      orphans: 0,
      roles: { ownerUids: ['o'], programs: { pg1: { pmUid: 'x', deputyUid: null, start: null, end: null } }, workstreams: {}, tasks: {} },
      approvals: [{ id: 'r1', kind: 'plan_import', status: 'pending', createdAt: '2026-11-01T00:00:00.000Z', decidedAt: null, version: 1 }],
    };
    expect(planV2Save(loaded, tree, ctx())).toEqual({ batches: [], metaPatch: null, refused: null });
    expect(planV2Save(loaded, tree, ctx({ isOwner: true }))).toEqual({ batches: [], metaPatch: null, refused: null });
    tree.__v2.approvals = null;
    expect(planV2Save(loaded, tree, ctx())).toEqual({ batches: [], metaPatch: null, refused: null });
  });

  it('one task edited -> one update with expectVersion', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    ws1(tree).tasks[1].status = 'Done';
    const r = planV2Save(loaded, tree, ctx());
    expect(r.refused).toBeNull();
    expect(r.batches).toHaveLength(1);
    expect(r.batches[0]).toHaveLength(1);
    const op = r.batches[0][0];
    expect(op).toMatchObject({ kind: 'tasks', op: 'update', id: 't2', expectVersion: 3 });
    expect(op.data.status).toBe('Done');
    expect(op.data).not.toHaveProperty('version');
    expect(op.data).not.toHaveProperty('updatedBy');
    expect(op.data).not.toHaveProperty('updatedAt');
    expect(op.data.picUid).toBe('uid2');
  });

  it('new task -> create with version 1', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    ws1(tree).tasks.push({ id: 'tNew', name: 'New', pic: 'Bob', status: 'Not Started' });
    const r = planV2Save(loaded, tree, ctx());
    const ops = allOps(r);
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ kind: 'tasks', op: 'create', id: 'tNew' });
    expect(ops[0].data).toMatchObject({ version: 1, workstreamId: 'w1', programId: 'pg1', order: 3, picUid: 'uid2' });
    expect(ops[0].expectVersion).toBeUndefined();
  });

  it('workstream deleted -> delete op', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    tree.programs[0].workstreams.splice(1, 1); // w2 (no tasks)
    const r = planV2Save(loaded, tree, ctx());
    const ops = allOps(r);
    expect(ops).toContainEqual({ kind: 'workstreams', op: 'delete', id: 'w2', expectVersion: 3 });
    // w3 moved from order 2 to 1 -> update
    expect(ops.find((o) => o.id === 'w3')).toMatchObject({ op: 'update', data: { order: 1, leadUid: 'uidLead' } });
  });

  it('task deleted -> refused, no batches', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    ws1(tree).tasks.splice(1, 1);
    expect(planV2Save(loaded, tree, ctx())).toEqual({ batches: [], metaPatch: null, refused: 'task-delete' });
  });

  it('PG-4 Owner purge of an unused task -> delete op; anything else still refused', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    // The fixture's id-less task gets a position-based id: pin it so removing t2 keeps it.
    for (const t of ws1(tree).tasks) if (t.id == null) t.id = '__task_w1_2';
    const id = ws1(tree).tasks[1].id;
    expect(taskUsage(loaded.docs.tasks.get(id).data)).toEqual([]);
    ws1(tree).tasks.splice(1, 1);
    const ok = planV2Save(loaded, tree, ctx({ isOwner: true, purgeTaskIds: [id] }));
    expect(ok.refused).toBeNull();
    expect(allOps(ok)).toContainEqual({ kind: 'tasks', op: 'delete', id, expectVersion: 3 });
    const refused = { batches: [], metaPatch: null, refused: 'task-delete' };
    // Not asked for, or not the Owner.
    expect(planV2Save(loaded, tree, ctx({ isOwner: true }))).toEqual(refused);
    expect(planV2Save(loaded, tree, ctx({ isOwner: false, purgeTaskIds: [id] }))).toEqual(refused);
    // The stored task has history (another tab added an update): refused.
    loaded.docs.tasks.get(id).data.updates = [{ id: 'u1', text: 'x' }];
    expect(planV2Save(loaded, tree, ctx({ isOwner: true, purgeTaskIds: [id] }))).toEqual(refused);
  });

  it('order move inside a workstream is an update, not delete+create', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    const [a, b] = ws1(tree).tasks;
    ws1(tree).tasks[0] = b;
    ws1(tree).tasks[1] = a;
    const r = planV2Save(loaded, tree, ctx());
    const ops = allOps(r);
    expect(r.refused).toBeNull();
    expect(ops.map((o) => [o.id, o.op, o.data.order])).toEqual([['t1', 'update', 1], ['t2', 'update', 0]]);
  });

  it('appended update gets authorUid; existing updates untouched', () => {
    const loaded = makeLoaded();
    const old = [{ id: 'u1', text: 'old', author: 'X' }];
    loaded.docs.tasks.get('t2').data.updates = old;
    const tree = treeOf(loaded);
    ws1(tree).tasks[1].updates = [{ id: 'u2', text: 'new' }, ...clone(old)];
    const r = planV2Save(loaded, tree, ctx());
    expect(r.batches).toHaveLength(1);
    const op = r.batches[0][0];
    expect(op.data.updates).toEqual([{ id: 'u2', text: 'new', authorUid: 'uid1' }, { id: 'u1', text: 'old', author: 'X' }]);
  });

  it('new id-less entries are detected against the old suffix', () => {
    const loaded = makeLoaded();
    loaded.docs.tasks.get('t2').data.checkIns = [{ note: 'a' }];
    const tree = treeOf(loaded);
    ws1(tree).tasks[1].checkIns = [{ note: 'a' }, { note: 'a' }];
    const op = allOps(planV2Save(loaded, tree, ctx()))[0];
    expect(op.data.checkIns).toEqual([{ note: 'a', authorUid: 'uid1' }, { note: 'a' }]);
  });

  it('Ruling X: two new updates are split across two batches, oldest first', () => {
    const loaded = makeLoaded();
    loaded.docs.tasks.get('t2').data.updates = [{ id: 'u1', text: 'old' }];
    const tree = treeOf(loaded);
    ws1(tree).tasks[1].updates = [{ id: 'u3', text: 'newest' }, { id: 'u2', text: 'older' }, { id: 'u1', text: 'old' }];
    ws1(tree).tasks[1].status = 'In Review';
    ws1(tree).tasks[0].name = 'Renamed';
    const r = planV2Save(loaded, tree, ctx());
    expect(r.batches).toHaveLength(2);
    const b1t2 = r.batches[0].find((o) => o.id === 't2');
    expect(r.batches[0].find((o) => o.id === 't1')).toBeTruthy();
    expect(b1t2.expectVersion).toBe(3);
    expect(b1t2.data.status).toBe('In Review');
    expect(b1t2.data.updates).toEqual([{ id: 'u2', text: 'older', authorUid: 'uid1' }, { id: 'u1', text: 'old' }]);
    expect(r.batches[1]).toHaveLength(1);
    expect(r.batches[1][0]).toMatchObject({ kind: 'tasks', op: 'update', id: 't2', expectVersion: 4 });
    expect(r.batches[1][0].data.updates).toEqual([
      { id: 'u3', text: 'newest', authorUid: 'uid1' },
      { id: 'u2', text: 'older', authorUid: 'uid1' },
      { id: 'u1', text: 'old' },
    ]);
  });

  it('RAID edit by a PM picks viaProgramId (stale claim stripped)', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    tree.programs[0].raid[0].title = 'Delay 2';
    const op = allOps(planV2Save(loaded, tree, ctx({ uid: 'uidPM' })))[0];
    expect(op).toMatchObject({ kind: 'raid', op: 'update', id: 'pg1', expectVersion: 3 });
    expect(op.data.viaProgramId).toBe('pg1');
    expect(op.data).not.toHaveProperty('viaWorkstreamId');
  });

  it('RAID edit by a lead picks viaWorkstreamId', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    tree.programs[0].raid[0].title = 'Delay 2';
    const op = allOps(planV2Save(loaded, tree, ctx({ uid: 'uidLead' })))[0];
    expect(op.data.viaWorkstreamId).toBe('w3');
    expect(op.data).not.toHaveProperty('viaProgramId');
  });

  it('RAID edit by the Owner carries no claim; by nobody still emits the op without claim', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    tree.programs[0].raid[0].title = 'Delay 2';
    for (const c of [ctx({ isOwner: true }), ctx({ uid: 'uidNobody' })]) {
      const op = allOps(planV2Save(loaded, tree, c))[0];
      expect(op.kind).toBe('raid');
      expect(op.data).not.toHaveProperty('viaProgramId');
      expect(op.data).not.toHaveProperty('viaWorkstreamId');
    }
  });

  it('RAID: new history entries get authorUid (mitigation comments: see I4)', () => {
    const loaded = makeLoaded();
    loaded.docs.raid.get('pg1').data.items[0].history = [{ at: 1, text: 'h1' }];
    const tree = treeOf(loaded);
    const item = tree.programs[0].raid[0];
    item.history = [{ at: 2, text: 'h2' }, { at: 1, text: 'h1' }];
    // `mitigations` is not the App's field (I4): left untouched.
    item.mitigations[0].comments = [{ id: 'c1', text: 'hi' }];
    const op = allOps(planV2Save(loaded, tree, ctx({ uid: 'uidPM' })))[0];
    expect(op.data.items[0].history).toEqual([{ at: 2, text: 'h2', authorUid: 'uidPM' }, { at: 1, text: 'h1' }]);
    expect(op.data.items[0].mitigations[0].comments).toEqual([{ id: 'c1', text: 'hi' }]);
  });

  it('decision edit (W2 R5): claim on the stored claim program only', () => {
    const loaded = makeLoaded();
    loaded.docs.decisions.get('d1').data.viaProgramId = 'pg1';
    const tree = treeOf(loaded);
    tree.decisions[0].title = 'Go now';
    const pm = allOps(planV2Save(loaded, tree, ctx({ uid: 'uidPM' })))[0];
    expect(pm).toMatchObject({ kind: 'decisions', op: 'update', id: 'd1', expectVersion: 3 });
    expect(pm.data.viaProgramId).toBe('pg1');
    expect(pm.data).not.toHaveProperty('viaWorkstreamId');
    const lead = allOps(planV2Save(loaded, tree, ctx({ uid: 'uidLead' })))[0];
    expect(lead.data.viaWorkstreamId).toBe('w3');
    expect(lead.data).not.toHaveProperty('viaProgramId');
    // PM / Deputy of another program: no claim (rules refuse; the UI hides the edit).
    const other = allOps(planV2Save(loaded, tree, ctx({ uid: 'uidPM2' })))[0];
    expect(other.data).not.toHaveProperty('viaProgramId');
    expect(other.data).not.toHaveProperty('viaWorkstreamId');
  });

  it('decision edit (W2 R5): stored viaWorkstreamId resolves to the ws program', () => {
    const loaded = makeLoaded();
    loaded.docs.decisions.get('d1').data.viaWorkstreamId = 'w3';
    const tree = treeOf(loaded);
    tree.decisions[0].title = 'Go now';
    expect(allOps(planV2Save(loaded, tree, ctx({ uid: 'uidPM' })))[0].data.viaProgramId).toBe('pg1');
    expect(allOps(planV2Save(loaded, tree, ctx({ uid: 'uidPM2' })))[0].data).not.toHaveProperty('viaProgramId');
  });

  it('decision edit (W2 R5): no stored claim -> no claim for non-Owners', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    tree.decisions[0].title = 'Go now';
    for (const uid of ['uidPM', 'uidPM2', 'uidLead']) {
      const op = allOps(planV2Save(loaded, tree, ctx({ uid })))[0];
      expect(op.data).not.toHaveProperty('viaProgramId');
      expect(op.data).not.toHaveProperty('viaWorkstreamId');
    }
  });

  it('decision edit by the Owner keeps the stored claim (the decision stays in its program)', () => {
    const loaded = makeLoaded();
    loaded.docs.decisions.get('d1').data.viaWorkstreamId = 'w3';
    const tree = treeOf(loaded);
    tree.decisions[0].title = 'Owner edit';
    const op = allOps(planV2Save(loaded, tree, ctx({ isOwner: true })))[0];
    expect(op.data.viaWorkstreamId).toBe('w3');
    expect(op.data).not.toHaveProperty('viaProgramId');
  });

  // PR-A final fix: Owner-filed decisions get the program of their related tasks.
  it('Owner creates a decision related to a task in pg1 -> viaProgramId pg1', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    tree.decisions.unshift({ id: 'dN', title: 'New', relatedTaskIds: ['t2'] });
    const op = allOps(planV2Save(loaded, tree, ctx({ isOwner: true }))).find((o) => o.id === 'dN');
    expect(op).toMatchObject({ kind: 'decisions', op: 'create' });
    expect(op.data.viaProgramId).toBe('pg1');
    expect(op.data).not.toHaveProperty('viaWorkstreamId');
  });

  it('Owner creates a decision with no (or unknown) related tasks -> no claim', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    tree.decisions.unshift({ id: 'dA', title: 'A' }, { id: 'dB', title: 'B', relatedTaskIds: ['nope'] });
    const ops = allOps(planV2Save(loaded, tree, ctx({ isOwner: true })));
    for (const id of ['dA', 'dB']) {
      const op = ops.find((o) => o.id === id);
      expect(op.data).not.toHaveProperty('viaProgramId');
      expect(op.data).not.toHaveProperty('viaWorkstreamId');
    }
  });

  it('Owner edits a migrated claimless decision with a related task -> gains the claim; no edit -> no write', () => {
    const loaded = makeLoaded();
    loaded.docs.decisions.get('d1').data.relatedTaskIds = ['t2'];
    const tree = treeOf(loaded);
    expect(allOps(planV2Save(loaded, tree, ctx({ isOwner: true })))).toEqual([]);
    tree.decisions[0].title = 'Owner edit';
    const op = allOps(planV2Save(loaded, tree, ctx({ isOwner: true })))[0];
    expect(op).toMatchObject({ kind: 'decisions', op: 'update', id: 'd1' });
    expect(op.data.viaProgramId).toBe('pg1');
  });

  it('Owner edit never overwrites a stored claim that resolves to a program', () => {
    const loaded = makeLoaded();
    loaded.docs.decisions.get('d1').data.viaProgramId = 'pg2';
    loaded.docs.decisions.get('d1').data.relatedTaskIds = ['t2']; // t2 is in pg1
    const tree = treeOf(loaded);
    tree.decisions[0].title = 'Owner edit';
    const op = allOps(planV2Save(loaded, tree, ctx({ isOwner: true })))[0];
    expect(op.data.viaProgramId).toBe('pg2');
  });

  it('Owner edit of a decision whose stored ws claim no longer resolves -> related task program', () => {
    const loaded = makeLoaded();
    loaded.docs.decisions.get('d1').data.viaWorkstreamId = 'wGone';
    loaded.docs.decisions.get('d1').data.relatedTaskIds = ['t2'];
    const tree = treeOf(loaded);
    tree.decisions[0].title = 'Owner edit';
    const op = allOps(planV2Save(loaded, tree, ctx({ isOwner: true })))[0];
    expect(op.data.viaProgramId).toBe('pg1');
    expect(op.data).not.toHaveProperty('viaWorkstreamId');
  });

  it('Owner: related tasks in two programs -> the first in program order; a task created in this save counts', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    tree.programs[1].workstreams.push({ id: 'wN', name: 'N', tasks: [{ id: 'tN', name: 'N', status: 'Planned', updates: [], checkIns: [] }] });
    tree.decisions.unshift({ id: 'dX', title: 'X', relatedTaskIds: ['tN'] }, { id: 'dY', title: 'Y', relatedTaskIds: ['tN', 't2'] });
    const ops = allOps(planV2Save(loaded, tree, ctx({ isOwner: true })));
    expect(ops.find((o) => o.id === 'dX').data.viaProgramId).toBe('pg2');
    expect(ops.find((o) => o.id === 'dY').data.viaProgramId).toBe('pg1');
  });

  it('programOfRelatedTasks: programMeta keys only, program order, ties keep list order', () => {
    const pm = { a: { order: 2 }, b: { order: 1 }, c: { order: 1 } };
    const of = { t1: 'a', t2: 'b', t3: 'c', t4: 'zz', t5: null };
    const f = (ids) => programOfRelatedTasks(ids, (t) => of[t], pm);
    expect(f(['t1', 't2'])).toBe('b');
    expect(f(['t3', 't2'])).toBe('c');
    expect(f(['t4', 't5', 'tx'])).toBeNull();
    expect(f(undefined)).toBeNull();
    expect(programOfRelatedTasks(['t1'], (t) => of[t], undefined)).toBeNull();
  });

  it('decision create: PM anywhere -> viaProgramId, else first led ws (as before)', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    tree.decisions.unshift({ id: 'dN', title: 'New' });
    const pm = allOps(planV2Save(loaded, tree, ctx({ uid: 'uidPM2' }))).find((o) => o.id === 'dN');
    expect(pm).toMatchObject({ kind: 'decisions', op: 'create' });
    expect(pm.data.viaProgramId).toBe('pg2');
    const lead = allOps(planV2Save(loaded, tree, ctx({ uid: 'uidLead' }))).find((o) => o.id === 'dN');
    expect(lead.data.viaWorkstreamId).toBe('w3');
  });

  it('RAID created for an absent-raid program: Owner clears the flag in metaPatch; non-Owner leaves it', () => {
    const v1 = clone(fixture);
    delete v1.programs[1].raid;
    const s = splitProject(v1, { wid: 'main', dirIndex, uidByEmail });
    const toMap = (list) => new Map(list.map(({ id, data }) => [id, { version: 2, data }]));
    const loaded = { meta: s.meta, docs: { workstreams: toMap(s.workstreams), tasks: toMap(s.tasks), actions: toMap(s.actions), raid: toMap(s.raid), decisions: toMap(s.decisions) } };
    expect(loaded.meta.programMeta.pg2.__absent).toEqual(['raid']);
    const tree = treeOf(loaded);
    tree.programs[1].raid = [{ id: 'rN', title: 'New risk' }];
    const own = planV2Save(loaded, tree, ctx({ isOwner: true }));
    expect(allOps(own)).toEqual([{ kind: 'raid', op: 'create', id: 'pg2', data: expect.objectContaining({ programId: 'pg2', version: 1 }) }]);
    // Dotted field patch: only the cleared flag, nothing else of pg1 / pg2.
    expect(own.metaPatch).toEqual({ 'programMeta.pg2.__absent': DELETE_FIELD });
    const other = planV2Save(loaded, tree, ctx());
    expect(allOps(other)).toHaveLength(1);
    expect(other.metaPatch).toBeNull();
  });

  it('action history wipe is refused', () => {
    const loaded = makeLoaded();
    loaded.docs.actions.get('a1').data.updates = [{ id: 'x', text: 'progress' }];
    const tree = treeOf(loaded);
    delete tree.actionItems[0].updates; // ActionForm bug: drops updates
    tree.actionItems[0].title = 'Edited';
    expect(planV2Save(loaded, tree, ctx({ isOwner: true }))).toEqual({ batches: [], metaPatch: null, refused: 'history-wipe' });
  });

  it('action delete is allowed as an op', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    tree.actionItems.splice(1, 1);
    expect(allOps(planV2Save(loaded, tree, ctx()))).toEqual([{ kind: 'actions', op: 'delete', id: 'a2', expectVersion: 3 }]);
  });

  it('project name change -> metaPatch with only that field', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    tree.name = 'Renamed project';
    const r = planV2Save(loaded, tree, ctx({ isOwner: true }));
    expect(r.batches).toEqual([]);
    expect(r.metaPatch).toEqual({ name: 'Renamed project' });
  });

  it('recurring templates (project-doc field, R-d): changed -> metaPatch.recurring; unchanged -> none', () => {
    const loaded = makeLoaded();
    const tpl = { id: 'rt1', name: 'VAT return', programId: 'pg1', workstreamId: 'w1', picUid: 'uid1', frequency: 'monthly', due: { type: 'monthDay', monthsAfter: 1, day: 20 }, startOffsetDays: 7, estHours: 4, active: true };
    loaded.meta.recurring = [tpl];
    expect(planV2Save(loaded, treeOf(loaded), ctx({ isOwner: true }))).toEqual({ batches: [], metaPatch: null, refused: null });
    const tree = treeOf(loaded);
    tree.recurring = [{ ...tpl, startOffsetDays: 10 }, { ...tpl, id: 'rt2', name: 'PIT return' }];
    const r = planV2Save(loaded, tree, ctx({ isOwner: true }));
    expect(r.batches).toEqual([]);
    expect(r.metaPatch).toEqual({ recurring: tree.recurring });
  });

  it('generated recurring tasks (review M3): create ops with picUid of the directory person, not refused', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    const tpl = { id: 'rt1', name: 'VAT return', programId: 'pg1', workstreamId: 'w1', picUid: 'uid2', frequency: 'monthly', due: { type: 'monthDay', monthsAfter: 1, day: 20 }, startOffsetDays: 7, estHours: 4, active: true };
    const { existing, existingIds, wsExists } = generationInputs(tree);
    const g = generateQuarter({ templates: [tpl], existing, existingIds, year: 2027, quarter: 'Q1', nameOfUid: (u) => (u === 'uid2' ? 'Bob' : null), wsExists });
    const r = planV2Save(loaded, appendGenerated(tree, g.create), ctx({ isOwner: true }));
    expect(r.refused).toBeNull();
    const ops = allOps(r).filter((o) => o.kind === 'tasks' && o.op === 'create');
    expect(ops.map((o) => o.id)).toEqual(['t_rc_rt1_2026-12', 't_rc_rt1_2027-01', 't_rc_rt1_2027-02']);
    for (const o of ops) expect(o.data).toMatchObject({ picUid: 'uid2', workstreamId: 'w1', recurringId: 'rt1', estHours: 4, version: 1 });
  });

  it('clearing estHours on an existing task removes the field from the written data (review M3)', () => {
    const loaded = makeLoaded();
    loaded.docs.tasks.get('t1').data.estHours = 6;
    const tree = treeOf(loaded);
    expect(ws1(tree).tasks.find((t) => t.id === 't1').estHours).toBe(6);
    delete ws1(tree).tasks.find((t) => t.id === 't1').estHours;
    const op = allOps(planV2Save(loaded, tree, ctx({ isOwner: true }))).find((o) => o.id === 't1');
    expect(op).toMatchObject({ kind: 'tasks', op: 'update' });
    expect('estHours' in op.data).toBe(false);
  });

  it('removed meta field -> DELETE_FIELD sentinel', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    delete tree.projectLead;
    expect(planV2Save(loaded, tree, ctx({ isOwner: true })).metaPatch).toEqual({ projectLead: DELETE_FIELD });
  });

  it('programMeta change (program renamed) -> one dotted name field, pmUid / deputyUid untouched', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    tree.programs[0].name = 'Program Renamed';
    const r = planV2Save(loaded, tree, ctx({ isOwner: true }));
    expect(r.batches).toEqual([]);
    expect(r.metaPatch).toEqual({ 'programMeta.pg1.name': 'Program Renamed' });
  });

  it('keeps stored picUid when pic text is unchanged; orphans are never deleted', () => {
    const loaded = makeLoaded();
    loaded.docs.tasks.get('t2').data.picUid = 'uidFromTooling';
    loaded.docs.tasks.set('tOrphan', { version: 1, data: { workstreamId: 'nope', programId: 'pg1', order: 0, name: 'Orphan' } });
    const tree = treeOf(loaded);
    expect(planV2Save(loaded, tree, ctx())).toEqual({ batches: [], metaPatch: null, refused: null });
    ws1(tree).tasks[1].name = 'x';
    expect(allOps(planV2Save(loaded, tree, ctx()))[0].data.picUid).toBe('uidFromTooling');
  });

  const absentRaidLoaded = () => {
    const v1 = clone(fixture);
    delete v1.programs[1].raid;
    const s = splitProject(v1, { wid: 'main', dirIndex, uidByEmail });
    const toMap = (list) => new Map(list.map(({ id, data }) => [id, { version: 2, data }]));
    return { meta: s.meta, docs: { workstreams: toMap(s.workstreams), tasks: toMap(s.tasks), actions: toMap(s.actions), raid: toMap(s.raid), decisions: toMap(s.decisions) } };
  };

  it('ensureProjectRaid placeholder (raid: []) on an absent-raid program -> no create, flag kept', () => {
    for (const isOwner of [false, true]) {
      const loaded = absentRaidLoaded();
      const tree = treeOf(loaded);
      tree.programs[1].raid = [];
      expect(planV2Save(loaded, tree, ctx({ isOwner }))).toEqual({ batches: [], metaPatch: null, refused: null });
      ws1(tree).tasks[0].name = 'Edited';
      const r = planV2Save(loaded, tree, ctx({ isOwner }));
      expect(allOps(r).map((o) => [o.kind, o.op, o.id])).toEqual([['tasks', 'update', 't1']]);
      expect(r.metaPatch).toBeNull();
    }
  });

  it('missing RAID doc (missingRaid) with raid: [] -> no create; existing RAID doc with same items -> no op', () => {
    const loaded = makeLoaded();
    loaded.docs.raid.delete('pg2');
    const tree = treeOf(loaded);
    expect(tree.programs[1].raid).toEqual([]);
    expect(planV2Save(loaded, tree, ctx())).toEqual({ batches: [], metaPatch: null, refused: null });
    const loaded2 = makeLoaded();
    const tree2 = treeOf(loaded2);
    tree2.programs[0].raid = clone(tree2.programs[0].raid);
    expect(planV2Save(loaded2, tree2, ctx())).toEqual({ batches: [], metaPatch: null, refused: null });
  });

  it('Owner-created docs keep their entries as-is (no authorUid stamping)', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    ws1(tree).tasks.push({ id: 'tCopy', name: 'Copy', updates: [{ id: 'u9', text: 'by X', authorUid: 'uidX' }, { text: 'no author' }] });
    const op = allOps(planV2Save(loaded, tree, ctx({ isOwner: true })))[0];
    expect(op.op).toBe('create');
    expect(op.data.updates).toEqual([{ id: 'u9', text: 'by X', authorUid: 'uidX' }, { text: 'no author' }]);
  });

  it('id-less in-place edit (same size) is not stamped', () => {
    const loaded = makeLoaded();
    loaded.docs.tasks.get('t2').data.updates = [{ text: 'a' }, { text: 'b' }];
    const tree = treeOf(loaded);
    ws1(tree).tasks[1].updates = [{ text: 'a edited' }, { text: 'b' }];
    const op = allOps(planV2Save(loaded, tree, ctx({ isOwner: true })))[0];
    expect(op.data.updates).toEqual([{ text: 'a edited' }, { text: 'b' }]);
  });

  it('Timestamp-like values in loaded data compare in their JSON form (no diff)', () => {
    const loaded = makeLoaded();
    const ts = { seconds: 1, nanoseconds: 0, toJSON() { return { seconds: 1, nanoseconds: 0 }; }, toMillis() { return 1000; } };
    loaded.meta.reviewedAt = ts;
    loaded.docs.tasks.get('t2').data.doneAt = ts;
    const tree = treeOf(loaded); // JSON round trip, like the shim read path
    expect(planV2Save(loaded, tree, ctx({ isOwner: true }))).toEqual({ batches: [], metaPatch: null, refused: null });
  });

  // ── Final-review fixes (Ruling AD / AH) ──
  it('C1: matched entries keep the stored authorUid the tree never received (no spurious op)', () => {
    const loaded = makeLoaded();
    const t2 = loaded.docs.tasks.get('t2').data;
    t2.updates = [{ id: 'u2', text: 'mine', authorUid: 'uid1' }, { id: 'u1', text: 'old', authorUid: 'uidX' }];
    t2.checkIns = [{ note: 'b', authorUid: 'uid1' }, { note: 'a', authorUid: 'uidX' }];
    const tree = treeOf(loaded);
    // The App tree never got the planner's stamps.
    for (const k of ['updates', 'checkIns']) ws1(tree).tasks[1][k] = ws1(tree).tasks[1][k].map(({ authorUid: _a, ...e }) => e);
    expect(planV2Save(loaded, tree, ctx())).toEqual({ batches: [], metaPatch: null, refused: null });
    ws1(tree).tasks[1].status = 'Planned';
    ws1(tree).tasks[1].checkIns.unshift({ note: 'c' });
    const op = allOps(planV2Save(loaded, tree, ctx()))[0];
    expect(op.data.updates).toEqual(t2.updates);
    expect(op.data.checkIns).toEqual([{ note: 'c', authorUid: 'uid1' }, ...t2.checkIns]);
  });

  it('C1: action updates and RAID history / mitigation comments keep stored authorUid', () => {
    const loaded = makeLoaded();
    loaded.docs.actions.get('a1').data.updates = [{ id: 'x1', text: 'p', authorUid: 'uidX' }];
    const item = loaded.docs.raid.get('pg1').data.items[0];
    item.history = [{ id: 'h1', note: 'n', authorUid: 'uidX' }];
    item.mitigationActions = [{ id: 'ma1', name: 'M', comments: [{ id: 'c1', text: 'c', authorUid: 'uidX' }] }];
    const tree = treeOf(loaded);
    delete tree.actionItems[0].updates[0].authorUid;
    const ti = tree.programs[0].raid[0];
    delete ti.history[0].authorUid;
    delete ti.mitigationActions[0].comments[0].authorUid;
    expect(planV2Save(loaded, tree, ctx({ isOwner: true }))).toEqual({ batches: [], metaPatch: null, refused: null });
    tree.actionItems[0].title = 'Edited';
    ti.title = 'Edited';
    const ops = allOps(planV2Save(loaded, tree, ctx({ isOwner: true })));
    expect(ops.find((o) => o.kind === 'actions').data.updates).toEqual([{ id: 'x1', text: 'p', authorUid: 'uidX' }]);
    const raid = ops.find((o) => o.kind === 'raid').data.items[0];
    expect(raid.history).toEqual([{ id: 'h1', note: 'n', authorUid: 'uidX' }]);
    expect(raid.mitigationActions[0].comments).toEqual([{ id: 'c1', text: 'c', authorUid: 'uidX' }]);
  });

  it('C1: id-less shrink carries authorUid only on an exact content match', () => {
    const loaded = makeLoaded();
    loaded.docs.tasks.get('t2').data.updates = [{ text: 'a', authorUid: 'uidA' }, { text: 'b', authorUid: 'uidB' }];
    const tree = treeOf(loaded);
    ws1(tree).tasks[1].updates = [{ text: 'b' }];
    const op = allOps(planV2Save(loaded, tree, ctx({ isOwner: true })))[0];
    expect(op.data.updates).toEqual([{ text: 'b', authorUid: 'uidB' }]);
    ws1(tree).tasks[1].updates = [{ text: 'b edited' }];
    const op2 = allOps(planV2Save(loaded, tree, ctx({ isOwner: true })))[0];
    expect(op2.data.updates).toEqual([{ text: 'b edited' }]);
  });

  it('I2: a prepended action keeps every stored order; the new doc gets min - 1', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    tree.actionItems.unshift({ id: 'aNew', title: 'New', pic: 'Bob', status: 'Open' });
    const ops = allOps(planV2Save(loaded, tree, ctx()));
    expect(ops.map((o) => [o.kind, o.op, o.id])).toEqual([['actions', 'create', 'aNew']]);
    expect(ops[0].data.order).toBe(-1);
    // Deleting the first action leaves the others untouched.
    const tree2 = treeOf(loaded);
    tree2.actionItems.splice(0, 1);
    expect(allOps(planV2Save(loaded, tree2, ctx()))).toEqual([{ kind: 'actions', op: 'delete', id: 'a1', expectVersion: 3 }]);
  });

  it('I2: new decisions / actions between and after existing ones sort where the tree put them', () => {
    const loaded = makeLoaded();
    loaded.docs.decisions.set('d2', { version: 3, data: { ...loaded.docs.decisions.get('d1').data, id: 'd2', order: 5 } });
    const tree = treeOf(loaded);
    expect(tree.decisions.map((d) => d.id)).toEqual(['d1', 'd2']);
    tree.decisions = [{ id: 'n0' }, { id: 'n1' }, tree.decisions[0], { id: 'n2' }, tree.decisions[1], { id: 'n3' }];
    const ops = allOps(planV2Save(loaded, tree, ctx({ isOwner: true })));
    expect(ops.every((o) => o.op === 'create')).toBe(true);
    const created = ops.map((o) => ({ id: o.id, data: o.data }));
    const all = [...created, { id: 'd1', data: { order: 0 } }, { id: 'd2', data: { order: 5 } }];
    const sorted = all.sort((a, b) => a.data.order - b.data.order).map((d) => d.id);
    expect(sorted).toEqual(['n0', 'n1', 'd1', 'n2', 'd2', 'n3']);
    // Assemble sorts negative / fractional orders the same way.
    const { project } = assembleProject({ ...loaded.meta, decisions: [] }, [], [], [], [],
      all.map((d) => ({ id: d.id, data: { id: d.id, order: d.data.order } })));
    expect(project.decisions.map((d) => d.id)).toEqual(['n0', 'n1', 'd1', 'n2', 'd2', 'n3']);
  });

  it('I2: tied stored orders (concurrent prepends) are kept; an untouched tree is a no-op', () => {
    const loaded = makeLoaded();
    const a2 = loaded.docs.actions.get('a2');
    loaded.docs.actions.set('a2', { ...a2, data: { ...a2.data, order: loaded.docs.actions.get('a1').data.order } });
    expect(allOps(planV2Save(loaded, treeOf(loaded), ctx()))).toEqual([]);
    const tree = treeOf(loaded);
    ws1(tree).tasks[0].title = 'Edited';
    expect(allOps(planV2Save(loaded, tree, ctx())).map((o) => o.kind)).toEqual(['tasks']);
  });

  it('I2: a real reorder still renumbers', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    tree.actionItems.reverse();
    const ops = allOps(planV2Save(loaded, tree, ctx({ isOwner: true })));
    expect(ops.map((o) => [o.id, o.data.order])).toEqual([['a1', 1], ['a2', 0]]);
  });

  it('W2 R5 (replaces I3): no fallback to a claim on another program for RAID', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    tree.programs[0].raid[0].title = 'Edited by PM of pg2';
    const op = allOps(planV2Save(loaded, tree, ctx({ uid: 'uidPM2' })))[0];
    expect(op.kind).toBe('raid');
    expect(op.data).not.toHaveProperty('viaProgramId');
    expect(op.data).not.toHaveProperty('viaWorkstreamId');
    tree.programs[1].raid = [{ id: 'rX', title: 'New' }];
    const lead = allOps(planV2Save(loaded, tree, ctx({ uid: 'uidLead' }))).find((o) => o.id === 'pg2');
    expect(lead.data).not.toHaveProperty('viaWorkstreamId');
    expect(lead.data).not.toHaveProperty('viaProgramId');
  });

  it('W2 R5: PM of pg2 who leads a ws in pg1 picks the claim of each doc program', () => {
    const loaded = makeLoaded();
    loaded.docs.workstreams.get('w1').data.leadUid = 'uidPM2';
    loaded.docs.decisions.get('d1').data.viaProgramId = 'pg1';
    const tree = treeOf(loaded);
    tree.programs[0].raid[0].title = 'pg1 edit';
    tree.programs[1].raid = [{ id: 'rX', title: 'pg2 new' }];
    tree.decisions[0].title = 'pg1 decision';
    const ops = allOps(planV2Save(loaded, tree, ctx({ uid: 'uidPM2' })));
    expect(ops.find((o) => o.kind === 'raid' && o.id === 'pg1').data).toMatchObject({ viaWorkstreamId: 'w1' });
    expect(ops.find((o) => o.kind === 'raid' && o.id === 'pg2').data).toMatchObject({ viaProgramId: 'pg2' });
    const d = ops.find((o) => o.kind === 'decisions');
    expect(d.data.viaWorkstreamId).toBe('w1');
    expect(d.data).not.toHaveProperty('viaProgramId');
  });

  it('I4: new mitigationActions comments get authorUid', () => {
    const loaded = makeLoaded();
    loaded.docs.raid.get('pg1').data.items[0].mitigationActions = [{ id: 'ma1', name: 'M', comments: [] }];
    const tree = treeOf(loaded);
    tree.programs[0].raid[0].mitigationActions[0].comments.push({ id: 'c1', text: 'hi' });
    const op = allOps(planV2Save(loaded, tree, ctx({ uid: 'uidPM' })))[0];
    expect(op.data.items[0].mitigationActions[0].comments).toEqual([{ id: 'c1', text: 'hi', authorUid: 'uidPM' }]);
  });

  it('Minor 7: no directory and a changed person field -> refused, nothing written', () => {
    const loaded = makeLoaded();
    const none = { batches: [], metaPatch: null, refused: 'directory-unavailable' };
    const tree = treeOf(loaded);
    ws1(tree).tasks[1].pic = 'Alice Nguyen';
    expect(planV2Save(loaded, tree, ctx({ dirIndex: null }))).toEqual(none);
    const tree2 = treeOf(loaded);
    ws1(tree2).tasks[0].contributors = ['Carol Tran'];
    expect(planV2Save(loaded, tree2, ctx({ dirIndex: null }))).toEqual(none);
    const tree3 = treeOf(loaded);
    tree3.actionItems.unshift({ id: 'aNew', title: 'New', pic: 'Bob' });
    expect(planV2Save(loaded, tree3, ctx({ dirIndex: null }))).toEqual(none);
    // People unchanged: plans normally and keeps stored uids.
    const tree4 = treeOf(loaded);
    ws1(tree4).tasks[1].name = 'x';
    const op = allOps(planV2Save(loaded, tree4, ctx({ dirIndex: null })))[0];
    expect(op.data.picUid).toBe('uid2');
  });

  it('W3: a changed pic / contributor / new action pic the directory cannot resolve is refused with its name', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    ws1(tree).tasks[1].pic = 'Zed Nobody';
    expect(planV2Save(loaded, tree, ctx())).toEqual({ batches: [], metaPatch: null, refused: 'unknown-person', refusedName: 'Zed Nobody' });
    const tree2 = treeOf(loaded);
    ws1(tree2).tasks[0].contributors = ['Carol Tran', 'Zed Nobody'];
    expect(planV2Save(loaded, tree2, ctx())).toMatchObject({ batches: [], refused: 'unknown-person', refusedName: 'Zed Nobody' });
    const tree3 = treeOf(loaded);
    tree3.actionItems.unshift({ id: 'aNew', title: 'New', pic: 'Zed Nobody' });
    expect(planV2Save(loaded, tree3, ctx())).toMatchObject({ batches: [], refused: 'unknown-person', refusedName: 'Zed Nobody' });
    // A known name (even without a uid yet) is fine.
    const tree4 = treeOf(loaded);
    ws1(tree4).tasks[0].contributors = ['Carol Tran'];
    expect(planV2Save(loaded, tree4, ctx()).refused).toBeNull();
  });

  it('W3: an unchanged legacy unresolved name keeps its stored uids and is not refused', () => {
    const loaded = makeLoaded();
    const t = loaded.docs.tasks.get('t2');
    t.data.pic = 'Legacy Ghost';
    t.data.picUid = 'uidGhost';
    const tree = treeOf(loaded);
    ws1(tree).tasks[1].name = 'renamed';
    const r = planV2Save(loaded, tree, ctx());
    expect(r.refused).toBeNull();
    expect(allOps(r)[0].data.picUid).toBe('uidGhost');
  });

  describe('W3 I1: invite-only uid backfill', () => {
    const withUid = { ...Object.fromEntries([...uidByEmail]), 'carol@smartosc.com': 'uid3' };
    const fresh = () => ctx({ uid: 'uidPM', uidByEmail: new Map(Object.entries(withUid)) });
    const setup = (status, uidKey = 'picUid') => {
      if (status === 'In Progress') status = 'InProgress';
      const loaded = makeLoaded();
      const d = loaded.docs.tasks.get('t2').data;
      d.pic = 'Carol Tran'; d[uidKey] = null; d.status = status;
      return loaded;
    };
    const run = (loaded, c) => { const tree = treeOf(loaded); ws1(tree).tasks[1].name = 'x'; return planV2Save(loaded, tree, c); };
    it('PM backfills an open task', () => {
      const op = allOps(run(setup('In Progress'), fresh())).find((o) => o.id === 't2');
      expect(op.data.picUid).toBe('uid3');
    });
    it('PM does not backfill a Completed task (credit keys locked)', () => {
      const r = run(setup('Completed'), fresh());
      expect(allOps(r).every((o) => o.data.picUid !== 'uid3')).toBe(true);
    });
    it('Owner backfills a Completed task', () => {
      const op = allOps(run(setup('Completed'), { ...fresh(), uid: 'uidOwner', isOwner: true })).find((o) => o.id === 't2');
      expect(op.data.picUid).toBe('uid3');
    });
    it('W2-17: an untouched task with a resolvable null picUid is not in the plan', () => {
      const loaded = setup('InProgress');
      const tree = treeOf(loaded);
      ws1(tree).tasks[0].name = 'edited elsewhere';
      const ids = allOps(planV2Save(loaded, tree, fresh())).map((o) => o.id);
      expect(ids).not.toContain('t2');
      expect(planV2Save(loaded, treeOf(loaded), fresh())).toEqual({ batches: [], metaPatch: null, refused: null });
    });
    it('W2-17: a manager direct close (Planned -> Completed) carries no picUid change', () => {
      const loaded = setup('Planned');
      const tree = treeOf(loaded);
      Object.assign(ws1(tree).tasks[1], { status: 'Completed', approvedByUid: 'uidPM', approvedAt: '2026-11-12T00:00:00.000Z', closedByUid: 'uidPM' });
      const op = allOps(planV2Save(loaded, tree, fresh())).find((o) => o.id === 't2');
      expect(op.data.picUid).toBeNull();
      expect(op.data).toMatchObject({ approvedByUid: 'uidPM', closedByUid: 'uidPM' });
    });
    it('W2-17: a task with a missing status edited by a PM is backfilled', () => {
      const loaded = setup('InProgress');
      delete loaded.docs.tasks.get('t2').data.status;
      const tree = treeOf(loaded);
      delete ws1(tree).tasks[1].status;
      ws1(tree).tasks[1].name = 'x';
      const op = allOps(planV2Save(loaded, tree, fresh())).find((o) => o.id === 't2');
      expect(op.data.picUid).toBe('uid3');
    });
    it('a pic changed only in case keeps the stored uid', () => {
      const loaded = makeLoaded();
      const d = loaded.docs.tasks.get('t2').data;
      d.pic = 'Legacy Ghost'; d.picUid = 'uidGhost';
      const tree = treeOf(loaded);
      ws1(tree).tasks[1].pic = 'legacy ghost ';
      const r = planV2Save(loaded, tree, ctx());
      expect(r.refused).toBeNull();
      expect(allOps(r)[0].data.picUid).toBe('uidGhost');
    });
  });

  it('does not mutate its inputs', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    ws1(tree).tasks[1].updates = [{ id: 'n1' }, { id: 'n2' }];
    const snapTree = clone(tree);
    const snapT2 = clone(loaded.docs.tasks.get('t2'));
    planV2Save(loaded, tree, ctx());
    expect(tree).toEqual(snapTree);
    expect(loaded.docs.tasks.get('t2')).toEqual(snapT2);
  });
});

describe('planV2Save programMeta (dotted patches)', () => {
  it('stale loaded copy (no pmUid) renames a program -> only programMeta.<id>.name, pmUid untouched', () => {
    const loaded = makeLoaded();
    delete loaded.meta.programMeta.pg1.pmUid; // this tab loaded before the admin script set it
    const tree = treeOf(loaded);
    tree.programs[0].name = 'Renamed program';
    const r = planV2Save(loaded, tree, ctx({ isOwner: true }));
    expect(r.metaPatch).toEqual({ 'programMeta.pg1.name': 'Renamed program' });
  });
});

describe('programMetaPatch', () => {
  it('changed fields only; new program whole; deleted program key deleted', () => {
    const stored = { A: { name: 'a', order: 1, pmUid: 'P' }, B: { name: 'b' }, C: { name: 'c', __absent: ['raid'] } };
    const next = { A: { name: 'a2', order: 1, pmUid: 'P' }, C: { name: 'c' }, D: { name: 'd', order: 4 } };
    expect(programMetaPatch(stored, next)).toEqual({
      'programMeta.A.name': 'a2',
      'programMeta.B': DELETE_FIELD,
      'programMeta.C.__absent': DELETE_FIELD,
      'programMeta.D': { name: 'd', order: 4 },
    });
  });
  it('a KEEP field absent or null in the next entry is left alone (never deleted / nulled)', () => {
    expect(programMetaPatch({ A: { name: 'a', pmUid: 'P', start: '2026-01-01' } }, { A: { name: 'a' } })).toEqual({});
    expect(programMetaPatch({ A: { name: 'a' } }, { A: { name: 'a', pmUid: null, deputyUid: null } })).toEqual({});
    expect(programMetaPatch({ A: { name: 'a', pmUid: 'P' } }, { A: { name: 'a', pmUid: 'Q' } })).toEqual({ 'programMeta.A.pmUid': 'Q' });
  });
  it('writes functionKey as a dotted field; removing it deletes the field', () => {
    const base = { pg1: { name: 'Treasury', order: 0 } };
    const withFn = { pg1: { name: 'Treasury', order: 0, functionKey: 'P-07' } };
    expect(programMetaPatch(base, withFn)).toEqual({ 'programMeta.pg1.functionKey': 'P-07' });
    expect(programMetaPatch(withFn, base)).toEqual({ 'programMeta.pg1.functionKey': DELETE_FIELD });
  });
  it('unchanged -> {}; unsafe key -> whole programMeta', () => {
    expect(programMetaPatch({ A: { name: 'a' } }, { A: { name: 'a' } })).toEqual({});
    expect(programMetaPatch({ 'a.b': { name: 'x' } }, { 'a.b': { name: 'y' } })).toEqual({ programMeta: { 'a.b': { name: 'y' } } });
  });
});

// P3 Task 8 (Ruling P3-8): blocker resolutions fold on read / unfold on save.
describe('planV2Save blocker resolutions (append-only map)', () => {
  const blk = (id) => ({ id, text: `blocker ${id}`, isBlocker: true, author: 'Bob', timestamp: '2026-10-20T00:00:00Z', authorUid: 'uid2' });
  const resolve = (tree, i, at, note = null) => {
    const t = ws1(tree).tasks[1];
    t.updates[i] = { ...t.updates[i], resolvedAt: at, resolvedBy: 'Bob', resolution: note };
  };
  const seed = (loaded, map) => {
    const d = loaded.docs.tasks.get('t2').data;
    d.updates = [blk('b2'), blk('b1')];
    if (map) d.blockerResolutions = map;
    return d;
  };

  it('planV2Save: Assignee resolving a blocker -> one update op whose data.updates equals stored updates and data.blockerResolutions has one key', () => {
    const loaded = makeLoaded();
    const stored = seed(loaded);
    const tree = treeOf(loaded);
    resolve(tree, 1, '2026-10-26T00:00:00.000Z', 'Got bank approval');
    const r = planV2Save(loaded, tree, ctx({ uid: 'uid2' }));
    expect(r.refused).toBeNull();
    expect(r.batches).toHaveLength(1);
    expect(r.batches[0]).toHaveLength(1);
    const op = r.batches[0][0];
    expect(op).toMatchObject({ kind: 'tasks', op: 'update', id: 't2', expectVersion: 3 });
    expect(op.data.updates).toEqual(stored.updates);
    expect(op.data.blockerResolutions).toEqual({
      b1: { resolvedAt: '2026-10-26T00:00:00.000Z', resolvedBy: 'Bob', resolution: 'Got bank approval', authorUid: 'uid2' },
    });
  });

  it('a stored map folds into the tree; the untouched tree is a no-op', () => {
    const loaded = makeLoaded();
    seed(loaded, { b1: { resolvedAt: '2026-10-25T00:00:00.000Z', resolvedBy: 'Bob', resolution: null, authorUid: 'uid2' } });
    const tree = treeOf(loaded);
    expect(ws1(tree).tasks[1]).not.toHaveProperty('blockerResolutions');
    expect(ws1(tree).tasks[1].updates[1]).toMatchObject({ id: 'b1', resolvedAt: '2026-10-25T00:00:00.000Z', resolvedBy: 'Bob', resolution: null });
    expect(planV2Save(loaded, tree, ctx({ uid: 'uid2' }))).toEqual({ batches: [], metaPatch: null, refused: null });
  });

  it('two new resolutions -> two sequential single-key batches, oldest first; the stored map is re-sent', () => {
    const loaded = makeLoaded();
    const old = { resolvedAt: '2026-10-01T00:00:00.000Z', resolvedBy: 'Bob', resolution: 'x', authorUid: 'uid2' };
    const stored = seed(loaded, { b0: old });
    const tree = treeOf(loaded);
    resolve(tree, 0, '2026-10-26T02:00:00.000Z');
    resolve(tree, 1, '2026-10-26T01:00:00.000Z');
    const r = planV2Save(loaded, tree, ctx({ uid: 'uid2' }));
    expect(r.batches).toHaveLength(2);
    const [s1, s2] = r.batches.map((b) => b.find((o) => o.id === 't2'));
    expect(s1.expectVersion).toBe(3);
    expect(s2.expectVersion).toBe(4);
    expect(s1.data.updates).toEqual(stored.updates);
    expect(s2.data.updates).toEqual(stored.updates);
    expect(Object.keys(s1.data.blockerResolutions).sort()).toEqual(['b0', 'b1']);
    expect(Object.keys(s2.data.blockerResolutions).sort()).toEqual(['b0', 'b1', 'b2']);
    expect(s2.data.blockerResolutions.b2).toMatchObject({ resolvedAt: '2026-10-26T02:00:00.000Z', authorUid: 'uid2' });
  });

  it('resolution + a new update land in one step; other edits on a task with a map keep the map', () => {
    const loaded = makeLoaded();
    const map = { b0: { resolvedAt: '2026-10-01T00:00:00.000Z', resolvedBy: 'Bob', resolution: 'x', authorUid: 'uid2' } };
    const stored = seed(loaded, map);
    const tree = treeOf(loaded);
    resolve(tree, 1, '2026-10-26T00:00:00.000Z');
    ws1(tree).tasks[1].updates.unshift({ id: 'n1', text: 'resolved, moving on' });
    let r = planV2Save(loaded, tree, ctx({ uid: 'uid2' }));
    expect(r.batches).toHaveLength(1);
    expect(r.batches[0][0].data.updates).toEqual([{ id: 'n1', text: 'resolved, moving on', authorUid: 'uid2' }, ...stored.updates]);
    expect(Object.keys(r.batches[0][0].data.blockerResolutions).sort()).toEqual(['b0', 'b1']);

    const tree2 = treeOf(loaded);
    ws1(tree2).tasks[1].name = 'Renamed';
    r = planV2Save(loaded, tree2, ctx({ uid: 'uid2' }));
    expect(r.batches[0][0].data.blockerResolutions).toEqual(map);
  });

  it('a task without a map never gets blockerResolutions (no null, no {})', () => {
    const loaded = makeLoaded();
    seed(loaded);
    const tree = treeOf(loaded);
    ws1(tree).tasks[1].name = 'Renamed';
    const r = planV2Save(loaded, tree, ctx({ uid: 'uid2' }));
    expect(r.batches[0][0].data).not.toHaveProperty('blockerResolutions');
  });

  it('a legacy in-place resolution and a resolved new blocker are written in place', () => {
    const loaded = makeLoaded();
    const d = seed(loaded);
    d.updates[1] = { ...d.updates[1], resolvedAt: '2026-10-02T00:00:00Z', resolvedBy: 'Bob', resolution: null };
    const tree = treeOf(loaded);
    expect(planV2Save(loaded, tree, ctx({ uid: 'uid2' })).batches).toEqual([]);
    ws1(tree).tasks[1].updates.unshift({ ...blk('b3'), resolvedAt: '2026-10-26T00:00:00Z', resolvedBy: 'Bob', resolution: null });
    const op = planV2Save(loaded, tree, ctx({ uid: 'uid2' })).batches[0][0];
    expect(op.data.updates[0]).toMatchObject({ id: 'b3', resolvedAt: '2026-10-26T00:00:00Z' });
    expect(op.data).not.toHaveProperty('blockerResolutions');
  });
});

describe('planV2Save close history protection (P3.1 final review I2)', () => {
  const CLOSED = { approvedByUid: 'uidPM', approvedAt: '2026-11-01T00:00:00.000Z', closedByUid: 'uid1' };
  const HIST = [
    { id: 'crh2', status: 'Approved', decidedByUid: 'uidPM', decidedAt: '2026-11-01T00:00:00.000Z' },
    { id: 'crh1', status: 'Rejected', decidedByUid: 'uidPM', decidedAt: '2026-10-30T00:00:00.000Z' },
  ];
  // Stored t1 (first task of the first WS) with the given fields; returns the tree task too.
  function setup(fields) {
    const loaded = makeLoaded();
    const id = treeOf(loaded).programs[0].workstreams[0].tasks[0].id;
    const entry = [...loaded.docs.tasks.values()].find((e) => e.data.id === id);
    Object.assign(entry.data, fields);
    const tree = treeOf(loaded);
    return { loaded, tree, task: ws1(tree).tasks[0] };
  }
  const refused = { batches: [], metaPatch: null, refused: 'close-history-wipe' };

  it('shrinking closeRequestHistory is refused (Owner too)', () => {
    const { loaded, tree, task } = setup({ status: 'InProgress', closeRequestHistory: HIST });
    task.closeRequestHistory = HIST.slice(1);
    expect(planV2Save(loaded, tree, ctx({ isOwner: true }))).toEqual(refused);
    expect(planV2Save(loaded, tree, ctx())).toEqual(refused);
  });

  it('dropping the closeRequestHistory field (import / restore of an older tree) is refused', () => {
    const { loaded, tree, task } = setup({ status: 'Completed', closeRequestHistory: HIST, ...CLOSED });
    delete task.closeRequestHistory;
    expect(planV2Save(loaded, tree, ctx({ isOwner: true }))).toEqual(refused);
  });

  for (const k of ['approvedByUid', 'approvedAt', 'closedByUid']) {
    for (const status of ['Completed', 'Dropped']) {
      it(`removing ${k} from a task that stays ${status} is refused (absent or null)`, () => {
        const a = setup({ status, closeRequestHistory: HIST, ...CLOSED });
        delete a.task[k];
        expect(planV2Save(a.loaded, a.tree, ctx({ isOwner: true }))).toEqual(refused);
        const b = setup({ status, closeRequestHistory: HIST, ...CLOSED });
        b.task[k] = null;
        expect(planV2Save(b.loaded, b.tree, ctx({ isOwner: true }))).toEqual(refused);
      });
    }
  }

  it('Completed -> Dropped without the stamps is refused', () => {
    const { loaded, tree, task } = setup({ status: 'Completed', closeRequestHistory: HIST, ...CLOSED });
    task.status = 'Dropped';
    task.approvedByUid = null;
    expect(planV2Save(loaded, tree, ctx({ isOwner: true }))).toEqual(refused);
  });

  it('reopen (closeFlow: open status + stamps cleared, history kept) is planned', () => {
    const { loaded, tree, task } = setup({ status: 'Completed', closeRequestHistory: HIST, ...CLOSED });
    Object.assign(task, { status: 'InProgress', approvedByUid: null, approvedAt: null, closedByUid: null });
    const r = planV2Save(loaded, tree, ctx());
    expect(r.refused).toBe(null);
    expect(allOps(r)).toHaveLength(1);
    expect(allOps(r)[0].data).toMatchObject({ status: 'InProgress', approvedByUid: null, closeRequestHistory: HIST });
  });

  it('a decision (history grows by one) and an edit of a closed task that keeps the stamps are planned', () => {
    const grow = setup({ status: 'Submitted', closeRequestHistory: HIST.slice(1) });
    Object.assign(grow.task, { status: 'Completed', ...CLOSED, closeRequestHistory: HIST });
    expect(planV2Save(grow.loaded, grow.tree, ctx()).refused).toBe(null);
    const edit = setup({ status: 'Completed', closeRequestHistory: HIST, ...CLOSED });
    edit.task.name = 'Renamed';
    const r = planV2Save(edit.loaded, edit.tree, ctx({ isOwner: true }));
    expect(r.refused).toBe(null);
    expect(allOps(r)).toHaveLength(1);
  });
});

describe('planV2Save created task updates (Wave 2 A1)', () => {
  const mk = (updates, c = ctx()) => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    ws1(tree).tasks.push({ id: 'tNew', name: 'New', pic: 'Bob', status: 'Not Started', updates });
    return planV2Save(loaded, tree, c);
  };
  const tasksOps = (r) => r.batches.map((b) => b.filter((o) => o.id === 'tNew'));

  it('0 updates: plain create', () => {
    const r = mk([]);
    const ops = allOps(r).filter((o) => o.id === 'tNew');
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ op: 'create', data: { version: 1, updates: [] } });
  });

  it('1 unstamped update: create carries it stamped with uid', () => {
    const r = mk([{ id: 'u1', text: 'hi', timestamp: 't' }]);
    const ops = allOps(r).filter((o) => o.id === 'tNew');
    expect(ops).toHaveLength(1);
    expect(ops[0].op).toBe('create');
    expect(ops[0].data.updates).toEqual([{ id: 'u1', text: 'hi', timestamp: 't', authorUid: 'uid1' }]);
  });

  it('2 updates: create carries the oldest, a follow-up update step carries both', () => {
    const r = mk([{ id: 'u2', text: 'newer' }, { id: 'u1', text: 'older' }]);
    const steps = tasksOps(r);
    expect(steps[0]).toHaveLength(1);
    expect(steps[0][0].op).toBe('create');
    expect(steps[0][0].data.updates.map((u) => u.id)).toEqual(['u1']);
    expect(steps[1]).toHaveLength(1);
    expect(steps[1][0]).toMatchObject({ op: 'update', expectVersion: 1 });
    expect(steps[1][0].data).not.toHaveProperty('version');
    expect(steps[1][0].data.updates.map((u) => u.id)).toEqual(['u2', 'u1']);
    expect(steps[1][0].data.updates.every((u) => u.authorUid === 'uid1')).toBe(true);
  });

  it('Owner plan is unchanged (no stamping, one create)', () => {
    const r = mk([{ id: 'u2', text: 'b' }, { id: 'u1', text: 'a' }], ctx({ isOwner: true }));
    const ops = allOps(r).filter((o) => o.id === 'tNew');
    expect(ops).toHaveLength(1);
    expect(ops[0].data.updates).toEqual([{ id: 'u2', text: 'b' }, { id: 'u1', text: 'a' }]);
  });
});

describe('planV2Save metaBase (W2 B2)', () => {
  it('metaBase holds the loaded value of every non-dotted metaPatch key; dotted / whole programMeta excluded', () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    const oldName = loaded.meta.name;
    tree.name = 'Renamed by tab A';
    tree.programs[0].name = 'Program renamed';
    const r = planV2Save(loaded, tree, ctx({ isOwner: true }));
    expect(r.metaPatch.name).toBe('Renamed by tab A');
    expect(r.metaBase).toEqual({ name: oldName });
    expect(Object.keys(r.metaBase).some((k) => k.includes('.') || k === 'programMeta')).toBe(false);
    expect(Object.keys(r.metaPatch).some((k) => k.startsWith('programMeta.'))).toBe(true);
  });

  it('no metaPatch -> no metaBase', () => {
    const loaded = makeLoaded();
    expect(planV2Save(loaded, treeOf(loaded), ctx()).metaBase).toBeUndefined();
  });
});

describe('planV2Save add-hoc case details (Part 3 R-k)', () => {
  it("a Sub-PM's adhoc-only change -> one ws update whose changed keys are only adhoc", () => {
    const loaded = makeLoaded();
    const tree = treeOf(loaded);
    const ws = tree.programs[0].workstreams.find((w) => w.id === 'w3');
    ws.adhoc = { source: 'bod', requesterDept: 'HR', requestType: 'data_report', processKey: null, cause: 'unforeseen', planNextYear: false, note: '' };
    const r = planV2Save(loaded, tree, ctx({ uid: 'uidLead' }));
    expect(r.refused).toBeNull();
    expect(r.metaPatch).toBeNull();
    const ops = allOps(r);
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ kind: 'workstreams', op: 'update', id: 'w3', expectVersion: 3 });
    // The executor tx.set()s the full doc; rules changedKeys() = diff vs the stored doc,
    // so only keys whose value differs count (stamps are added by the executor).
    const stored = loaded.docs.workstreams.get('w3').data;
    const changed = Object.keys({ ...stored, ...ops[0].data })
      .filter((k) => !['version', 'updatedBy', 'updatedAt'].includes(k))
      .filter((k) => JSON.stringify(stored[k]) !== JSON.stringify(ops[0].data[k]));
    expect(changed).toEqual(['adhoc']);
  });
});
