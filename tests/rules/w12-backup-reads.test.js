import { describe, it, beforeEach, afterAll } from 'vitest';
import { assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, collection, getDoc, getDocs, query, orderBy, limit, getCountFromServer } from 'firebase/firestore';
import { asUser, seedDoc, resetData, cleanup } from './helpers.js';

// Ops wave 1 D (review 03/12 R2): every read the full backup makes is allowed to the Owner
// (src/storage-shim.ts collectBackupExtras, countActivityV2, loadActivityAllV2). No rules change.

const OWNER = { uid: 'u_owner', email: 'hattt4@smartosc.com' };
const MEMBER = { uid: 'u_member', email: 'member@smartosc.com' };
const WS = 'workspaces/main';
const P1 = `${WS}/projects/p1`;
const as = (u) => asUser(u.uid, u.email);
const member = (email) => ({ email, displayName: email, aliases: [], department: 'AF', status: 'active', updatedAt: '2026-12-03T00:00:00Z', updatedBy: OWNER.email });

describe('W12 backup reads', () => {
  beforeEach(async () => {
    await resetData();
    await seedDoc(WS, { seeded: true, ownerUids: [OWNER.uid], workspaceOwner: OWNER.email });
    for (const u of [OWNER, MEMBER]) await seedDoc(`${WS}/members/${u.uid}`, member(u.email));
    await seedDoc(`${WS}/invites/new@smartosc.com`, { email: 'new@smartosc.com', displayName: 'New' });
    await seedDoc(P1, { name: 'P', memberIds: [MEMBER.uid], memberUids: [MEMBER.uid], roles: {}, programs: [], programMeta: {}, visibility: 'restricted', schemaVersion: 2 });
    await seedDoc(`${P1}/activity/e1`, { id: 'e1', type: 'x', description: 'd', createdAt: new Date('2026-12-01T00:00:00Z') });
    await seedDoc(`${WS}/keyResults/kr1`, { id: 'kr1', year: 2026, name: 'KR' });
    await seedDoc(`${WS}/keyResults/kr1/private/split`, { shares: {} });
    await seedDoc(`${WS}/creditYears/2026`, { year: 2026, status: 'closed' });
    await seedDoc(`${WS}/creditYears/2026/people/${MEMBER.uid}`, { cp: 1 });
    await seedDoc(`${WS}/creditYears/2026/projects/p1`, { pool: 10 });
  });
  afterAll(cleanup);

  it('W12-1 Owner reads the workspace, directory, project doc, KR + split, credit years', async () => {
    const db = await as(OWNER);
    await assertSucceeds(getDoc(doc(db, WS)));
    await assertSucceeds(getDocs(collection(db, `${WS}/members`)));
    await assertSucceeds(getDocs(collection(db, `${WS}/invites`)));
    await assertSucceeds(getDoc(doc(db, P1)));
    await assertSucceeds(getDocs(collection(db, `${WS}/keyResults`)));
    await assertSucceeds(getDoc(doc(db, `${WS}/keyResults/kr1/private/split`)));
    await assertSucceeds(getDocs(collection(db, `${WS}/creditYears`)));
    await assertSucceeds(getDocs(collection(db, `${WS}/creditYears/2026/people`)));
    await assertSucceeds(getDocs(collection(db, `${WS}/creditYears/2026/projects`)));
  });

  it('W12-2 Owner counts and pages a v2 project activity', async () => {
    const db = await as(OWNER);
    await assertSucceeds(getCountFromServer(collection(db, `${P1}/activity`)));
    await assertSucceeds(getDocs(query(collection(db, `${P1}/activity`), orderBy('createdAt', 'desc'), limit(500))));
  });

  it('W12-3 a member cannot read the KR split nor every credit person', async () => {
    const db = await as(MEMBER);
    await assertFails(getDoc(doc(db, `${WS}/keyResults/kr1/private/split`)));
    await assertFails(getDocs(collection(db, `${WS}/creditYears/2026/people`)));
  });
});
