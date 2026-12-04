import { describe, it, beforeEach, afterAll, expect } from 'vitest';
import { assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, updateDoc, getDoc } from 'firebase/firestore';
import { asUser, seedDoc, resetData, cleanup } from './helpers.js';

// HOD 02/12: Owner edits the Add-hoc lists at workspaces/main.config.adhocLists (data.ts saveConfigSection, Settings → Lists).
// No rules change: `config` is already Owner-only (W2-R4-3). This pins the exact field-path write.
const OWNER = { uid: 'u_owner', email: 'hattt4@smartosc.com' };
const MEMBER = { uid: 'u_member', email: 'member@smartosc.com' };
const META = 'workspaces/main';

const entry = (u) => ({
  email: u.email, displayName: 'X', aliases: [], department: 'AF', status: 'active',
  updatedAt: '2026-12-02T00:00:00Z', updatedBy: OWNER.email,
});
const lists = {
  departments: [{ code: 'HR', label: 'HR', active: true }, { code: 'pur', label: 'Purchasing', active: true }],
  requestTypes: [{ code: 'other', label: 'Other', active: true }],
  updatedAt: '2026-12-02T08:00:00.000Z', updatedBy: OWNER.email,
};

describe('W10: Add-hoc lists in workspace config', () => {
  beforeEach(async () => {
    await resetData();
    await seedDoc(META, { seeded: true, workspaceOwner: OWNER.email, ownerUids: [OWNER.uid], config: { other: 1 } });
    await seedDoc(`${META}/members/${OWNER.uid}`, entry(OWNER));
    await seedDoc(`${META}/members/${MEMBER.uid}`, entry(MEMBER));
  });
  afterAll(cleanup);

  it('W10-1 Owner writes config.adhocLists; other config keys stay', async () => {
    const db = await asUser(OWNER.uid, OWNER.email);
    await assertSucceeds(updateDoc(doc(db, META), { 'config.adhocLists': lists }));
    const snap = await getDoc(doc(db, META));
    expect(snap.data().config).toEqual({ other: 1, adhocLists: lists });
  });

  it('W10-2 an active member cannot write the lists, but can read them', async () => {
    const db = await asUser(MEMBER.uid, MEMBER.email);
    await assertFails(updateDoc(doc(db, META), { 'config.adhocLists': lists }));
    await assertSucceeds(getDoc(doc(db, META)));
  });
});
