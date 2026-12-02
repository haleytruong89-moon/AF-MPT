import { describe, it, beforeEach, afterAll } from 'vitest';
import { assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, updateDoc } from 'firebase/firestore';
import { asUser, seedDoc, resetData, cleanup } from './helpers.js';

// W8 add-hoc cases (part 3, R-k): the Sub-PM (leadUid) of a work stream may change only
// `adhoc` (+ version / updatedBy stamps) on that work stream, only in the ADHOC program
// (programMeta functionKey), only when adhoc changes, with a bounded value (review I1).
// Owner / PM keep their rights.

const OWNER = { uid: 'u_owner', email: 'hattt4@smartosc.com' };
const PM = { uid: 'u_pm', email: 'pm@smartosc.com' }; // PM of prg1
const LEAD1 = { uid: 'u_lead1', email: 'lead1@smartosc.com' }; // Sub-PM of w1
const LEAD2 = { uid: 'u_lead2', email: 'lead2@smartosc.com' }; // Sub-PM of w2
const ASSIGNEE = { uid: 'u_assignee', email: 'assignee@smartosc.com' }; // no role

const WS = 'workspaces/main';
const P1 = `${WS}/projects/p1`;
const programMeta = {
  prg1: { name: 'Add-hoc', order: 0, pmUid: PM.uid, deputyUid: null, start: null, end: null, functionKey: 'ADHOC' },
  prg2: { name: 'Treasury', order: 1, pmUid: PM.uid, deputyUid: null, start: null, end: null, functionKey: 'P-07' },
};
const IN_PROJECT = [PM, LEAD1, LEAD2, ASSIGNEE];
const project = () => ({
  name: 'P', memberIds: IN_PROJECT.map((u) => u.uid), roles: {}, programs: [], programMeta,
  memberUids: IN_PROJECT.map((u) => u.uid), visibility: 'restricted', schemaVersion: 2,
});
const ws = (leadUid, programId = 'prg1') => ({ workspaceId: 'main', projectId: 'p1', programId, name: 'Case', order: 0, leadUid, start: null, end: null, version: 1, updatedBy: OWNER.uid });
const member = (email) => ({ email, displayName: email, aliases: [], department: 'AF', status: 'active', updatedAt: '2027-01-01T00:00:00Z', updatedBy: OWNER.email });
const adhoc = { source: 'department', requesterDept: 'HR', requestType: 'data_report', processKey: null, cause: 'unforeseen', planNextYear: false, note: '' };

const as = (u) => asUser(u.uid, u.email);
const up = async (u, path, data) => updateDoc(doc(await as(u), path), { version: 2, updatedBy: u.uid, ...data });

describe('W8 add-hoc case rules', () => {
  beforeEach(async () => {
    await resetData();
    await seedDoc(WS, { seeded: true, ownerUids: [OWNER.uid], workspaceOwner: OWNER.email });
    for (const u of IN_PROJECT) await seedDoc(`${WS}/members/${u.uid}`, member(u.email));
    await seedDoc(P1, project());
    await seedDoc(`${P1}/workstreams/w1`, ws(LEAD1.uid));
    await seedDoc(`${P1}/workstreams/w2`, ws(LEAD2.uid));
    await seedDoc(`${P1}/workstreams/w3`, ws(LEAD1.uid, 'prg2')); // non-ADHOC program, same Sub-PM
  });
  afterAll(cleanup);

  it('W8-1 Sub-PM of the work stream updates adhoc', async () => {
    await assertSucceeds(up(LEAD1, `${P1}/workstreams/w1`, { adhoc }));
  });

  it('W8-2 Sub-PM cannot change name (or other fields) alongside adhoc', async () => {
    await assertFails(up(LEAD1, `${P1}/workstreams/w1`, { adhoc, name: 'Renamed' }));
    await assertFails(up(LEAD1, `${P1}/workstreams/w1`, { name: 'Renamed' }));
    await assertFails(up(LEAD1, `${P1}/workstreams/w1`, { adhoc, leadUid: LEAD1.uid, end: '2027-12-31' }));
  });

  it('W8-3 Sub-PM of another work stream cannot update adhoc', async () => {
    await assertFails(up(LEAD2, `${P1}/workstreams/w1`, { adhoc }));
  });

  it('W8-4 PM of the program updates adhoc', async () => {
    await assertSucceeds(up(PM, `${P1}/workstreams/w1`, { adhoc }));
  });

  it('W8-5 Assignee (no role) cannot update adhoc', async () => {
    await assertFails(up(ASSIGNEE, `${P1}/workstreams/w1`, { adhoc }));
  });

  it('W8-6 Sub-PM of a work stream in a non-ADHOC program cannot set adhoc', async () => {
    await assertFails(up(LEAD1, `${P1}/workstreams/w3`, { adhoc }));
  });

  it('W8-7 Sub-PM stamps-only update (adhoc unchanged) is denied', async () => {
    await assertFails(up(LEAD1, `${P1}/workstreams/w1`, {}));
  });

  it('W8-8 note over 2000 characters, or an unknown key, is denied; null clears', async () => {
    await assertFails(up(LEAD1, `${P1}/workstreams/w1`, { adhoc: { ...adhoc, note: 'x'.repeat(2001) } }));
    await assertFails(up(LEAD1, `${P1}/workstreams/w1`, { adhoc: { ...adhoc, extra: 1 } }));
    await assertFails(up(LEAD1, `${P1}/workstreams/w1`, { adhoc: 'free text' }));
    await assertSucceeds(up(LEAD1, `${P1}/workstreams/w1`, { adhoc: { ...adhoc, note: 'x'.repeat(2000) } }));
  });

  it('W8-9 deactivated Sub-PM is denied', async () => {
    await seedDoc(`${WS}/members/${LEAD1.uid}`, { ...member(LEAD1.email), status: 'inactive' });
    await assertFails(up(LEAD1, `${P1}/workstreams/w1`, { adhoc }));
  });

  it('W8-10 Sub-PM removed from a restricted project is denied', async () => {
    await seedDoc(P1, { ...project(), memberUids: [PM.uid, LEAD2.uid, ASSIGNEE.uid], memberIds: [PM.uid, LEAD2.uid, ASSIGNEE.uid] });
    await assertFails(up(LEAD1, `${P1}/workstreams/w1`, { adhoc }));
  });

  it('W8-11 v1 project (schemaVersion 1) is denied', async () => {
    await seedDoc(P1, { ...project(), schemaVersion: 1 });
    await assertFails(up(LEAD1, `${P1}/workstreams/w1`, { adhoc }));
  });

  it('W8-12 Owner updates adhoc', async () => {
    await assertSucceeds(up(OWNER, `${P1}/workstreams/w1`, { adhoc }));
  });
});
