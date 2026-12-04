import { describe, it, beforeEach, afterAll } from 'vitest';
import { assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, updateDoc, getDoc, runTransaction, arrayUnion, serverTimestamp } from 'firebase/firestore';
import { asUser, seedDoc, resetData, cleanup } from './helpers.js';

// Ops wave 1 F (spec 2026-12-03 §3.6): the app's own writes, no rules change.
//  - Project settings → Visibility: storage-shim setVisibilityV2 (transaction: visibility + updatedAt).
//  - Roll-forward: addMembersV2 (memberUids / memberIds arrayUnion of several uids + roles.<uid>).
// Only the workspace Owner may make them; department visibility lets an active outsider read.

const OWNER = { uid: 'u_owner', email: 'hattt4@smartosc.com' };
const PM = { uid: 'u_pm', email: 'pm@smartosc.com' };
const MEMBER = { uid: 'u_mem', email: 'mem@smartosc.com' };
const OUT = { uid: 'u_out', email: 'out@smartosc.com' };
const OUT2 = { uid: 'u_out2', email: 'out2@smartosc.com' };

const WS = 'workspaces/main';
const P = `${WS}/projects/pv`;
const as = (u) => asUser(u.uid, u.email);
const member = (email) => ({ email, displayName: email, aliases: [], department: 'AF', status: 'active', updatedAt: '2026-12-04T00:00:00Z', updatedBy: OWNER.email });

const setVisibility = async (u, to) => {
  const db = await as(u);
  const ref = doc(db, P);
  return runTransaction(db, async (tx) => {
    await tx.get(ref);
    tx.update(ref, { visibility: to, updatedAt: serverTimestamp() });
  });
};

describe('W12 visibility + roll-forward access from the app', () => {
  beforeEach(async () => {
    await resetData();
    await seedDoc(WS, { seeded: true, ownerUids: [OWNER.uid], workspaceOwner: OWNER.email });
    for (const u of [PM, MEMBER, OUT, OUT2]) await seedDoc(`${WS}/members/${u.uid}`, member(u.email));
    await seedDoc(P, {
      name: 'P', schemaVersion: 2, visibility: 'restricted',
      memberIds: [OWNER.uid, PM.uid, MEMBER.uid], memberUids: [OWNER.uid, PM.uid, MEMBER.uid],
      roles: { [OWNER.uid]: 'owner', [PM.uid]: 'member', [MEMBER.uid]: 'member' },
      programMeta: { prg1: { name: 'Program 1', order: 0, pmUid: PM.uid, deputyUid: null, start: null, end: null } },
    });
  });
  afterAll(cleanup);

  it('W12-1 Owner switches visibility both ways', async () => {
    await assertSucceeds(setVisibility(OWNER, 'department'));
    await assertSucceeds(setVisibility(OWNER, 'restricted'));
  });

  it('W12-2 PM and member cannot change visibility', async () => {
    await assertFails(setVisibility(PM, 'department'));
    await assertFails(setVisibility(MEMBER, 'department'));
  });

  it('W12-3 department: an active outsider can read; restricted again: cannot', async () => {
    await assertFails(getDoc(doc(await as(OUT), P)));
    await setVisibility(OWNER, 'department');
    await assertSucceeds(getDoc(doc(await as(OUT), P)));
    await setVisibility(OWNER, 'restricted');
    await assertFails(getDoc(doc(await as(OUT), P)));
  });

  it('W12-4 Owner adds several members in one write; a PM cannot', async () => {
    const patch = {
      memberUids: arrayUnion(OUT.uid, OUT2.uid), memberIds: arrayUnion(OUT.uid, OUT2.uid),
      [`roles.${OUT.uid}`]: 'member', [`roles.${OUT2.uid}`]: 'member', updatedAt: serverTimestamp(),
    };
    await assertFails(updateDoc(doc(await as(PM), P), patch));
    await assertSucceeds(updateDoc(doc(await as(OWNER), P), patch));
    await assertSucceeds(getDoc(doc(await as(OUT2), P)));
  });
});
