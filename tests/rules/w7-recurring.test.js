import { describe, it, beforeEach, afterAll } from 'vitest';
import { assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { asUser, seedDoc, resetData, cleanup } from './helpers.js';

// W7 recurring tasks + estimated hours (2026-12-01). No rules change (plan ruling R-e):
// these tests only prove the CURRENT rules already give the right answer.
//  - estHours is an ordinary task field: a PM of the program may edit it, a plain Assignee may not
//  - the Owner may create a task carrying recurringId / period / estHours
//  - the project doc field `recurring` (recurring definitions) is Owner-only

const OWNER = { uid: 'u_owner', email: 'hattt4@smartosc.com' };
const PM = { uid: 'u_pm', email: 'pm@smartosc.com' }; // PM of prg1
const PIC = { uid: 'u_pic', email: 'pic@smartosc.com' }; // Assignee of t1, no role

const WS = 'workspaces/main';
const PV2 = `${WS}/projects/pv2`;
const programMeta = { prg1: { name: 'Program 1', order: 0, pmUid: PM.uid, deputyUid: null, start: null, end: null } };

const member = (email) => ({
  email, displayName: email, aliases: [], department: 'AF', status: 'active',
  updatedAt: '2026-12-01T00:00:00Z', updatedBy: OWNER.email,
});
const baseTask = (id, over = {}) => ({
  workspaceId: 'main', projectId: 'pv2', programId: 'prg1', workstreamId: 'w1', order: 0,
  id, name: id, status: 'InProgress', health: 'Green', picUid: PIC.uid, contributorUids: [],
  updates: [], checkIns: [], updatedBy: OWNER.uid, version: 1, ...over,
});
const as = (u) => asUser(u.uid, u.email);
const upTask = async (u, path, data) => updateDoc(doc(await as(u), path), { version: 2, updatedBy: u.uid, ...data });
const recurringDef = [{ id: 'r1', programId: 'prg1', name: 'Monthly close', cadence: 'monthly' }];

describe('W7 recurring tasks + estimated hours (current rules)', () => {
  beforeEach(async () => {
    await resetData();
    await seedDoc(WS, { seeded: true, ownerUids: [OWNER.uid], workspaceOwner: OWNER.email });
    for (const u of [PM, PIC]) await seedDoc(`${WS}/members/${u.uid}`, member(u.email));
    await seedDoc(PV2, {
      name: 'P', memberIds: [OWNER.uid], roles: { [OWNER.uid]: 'owner' }, programs: [], programMeta,
      memberUids: [PM.uid, PIC.uid], visibility: 'restricted', schemaVersion: 2,
    });
    await seedDoc(`${PV2}/workstreams/w1`, {
      workspaceId: 'main', projectId: 'pv2', programId: 'prg1', name: 'w1', order: 0,
      leadUid: null, start: null, end: null, version: 1, updatedBy: OWNER.uid,
    });
    await seedDoc(`${PV2}/tasks/t1`, baseTask('t1'));
  });
  afterAll(cleanup);

  it('W7-1 PM of the program updates a task estHours', async () => {
    await assertSucceeds(upTask(PM, `${PV2}/tasks/t1`, { estHours: 12.5 }));
  });

  it('W7-2 the Assignee (no role) cannot update estHours', async () => {
    await assertFails(upTask(PIC, `${PV2}/tasks/t1`, { estHours: 12.5 }));
  });

  it('W7-3 Owner creates a task with recurringId, period and estHours', async () => {
    await assertSucceeds(setDoc(doc(await as(OWNER), `${PV2}/tasks/t2`),
      baseTask('t2', { status: 'Planned', recurringId: 'r1', period: '2026-12', estHours: 8 })));
  });

  it('W7-4 PM cannot update the project field recurring', async () => {
    await assertFails(updateDoc(doc(await as(PM), PV2), { recurring: recurringDef }));
  });

  it('W7-5 Owner can update the project field recurring', async () => {
    await assertSucceeds(updateDoc(doc(await as(OWNER), PV2), { recurring: recurringDef }));
  });
});
