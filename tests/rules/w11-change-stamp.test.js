import { describe, it, beforeEach, afterAll } from 'vitest';
import { assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, increment, serverTimestamp, runTransaction } from 'firebase/firestore';
import { asUser, seedDoc, resetData, cleanup } from './helpers.js';

// Ops wave 1 B (review 03/12 R1): (1) any reader of a v2 project may set only changedAt
// on the project doc, to the server time; (2) usage/{day}: active members add reads with
// increment(), the Owner reads.

const OWNER = { uid: 'u_owner', email: 'hattt4@smartosc.com' };
const MEMBER = { uid: 'u_member', email: 'member@smartosc.com' }; // project member, no role
const READER = { uid: 'u_reader', email: 'reader@smartosc.com' }; // active, not a project member
const DEACT = { uid: 'u_deact', email: 'deact@smartosc.com' }; // project member, deactivated

const WS = 'workspaces/main';
const P1 = `${WS}/projects/p1`;
const P2 = `${WS}/projects/p2`;
const project = (over = {}) => ({
  name: 'P', memberIds: [MEMBER.uid, DEACT.uid], roles: {}, programs: [], programMeta: {},
  memberUids: [MEMBER.uid, DEACT.uid], visibility: 'restricted', schemaVersion: 2, ...over,
});
const member = (email, status = 'active') => ({ email, displayName: email, aliases: [], department: 'AF', status, updatedAt: '2026-12-03T00:00:00Z', updatedBy: OWNER.email });
const as = (u) => asUser(u.uid, u.email);
const stamp = async (u, path, extra = {}) => updateDoc(doc(await as(u), path), { changedAt: serverTimestamp(), ...extra });

describe('W11 change stamp and usage counter', () => {
  beforeEach(async () => {
    await resetData();
    await seedDoc(WS, { seeded: true, ownerUids: [OWNER.uid], workspaceOwner: OWNER.email });
    for (const u of [OWNER, MEMBER, READER]) await seedDoc(`${WS}/members/${u.uid}`, member(u.email));
    await seedDoc(`${WS}/members/${DEACT.uid}`, member(DEACT.email, 'deactivated'));
    await seedDoc(P1, project());
    await seedDoc(P2, project({ visibility: 'department' }));
    await seedDoc(`${WS}/projects/v1`, { ...project(), schemaVersion: 1 });
  });
  afterAll(cleanup);

  it('W11-1 a project member stamps changedAt with the server time', async () => {
    await assertSucceeds(stamp(MEMBER, P1));
  });

  it('W11-2 only changedAt, only server time', async () => {
    await assertFails(stamp(MEMBER, P1, { name: 'X' }));
    await assertFails(updateDoc(doc(await as(MEMBER), P1), { changedAt: new Date('2026-12-03T00:00:00Z') }));
    await assertFails(stamp(MEMBER, P1, { visibility: 'department' }));
  });

  it('W11-3 not a reader, deactivated or v1 doc: denied; department project: any active member', async () => {
    await assertFails(stamp(READER, P1));
    await assertFails(stamp(DEACT, P1));
    await assertFails(stamp(MEMBER, `${WS}/projects/v1`));
    await assertSucceeds(stamp(READER, P2));
  });

  it('W11-4 the stamp can ride in a transaction with a sub-doc read (executor shape)', async () => {
    const db = await as(MEMBER);
    await assertSucceeds(runTransaction(db, async (tx) => {
      await tx.get(doc(db, P1));
      tx.update(doc(db, P1), { changedAt: serverTimestamp() });
    }));
  });

  it('W11-5 Owner keeps full writes including changedAt', async () => {
    await assertSucceeds(stamp(OWNER, P1, { name: 'Renamed', updatedAt: serverTimestamp() }));
  });

  it('W11-6 usage: active member creates and increments; bad shapes denied', async () => {
    const day = `${WS}/usage/2026-12-03`;
    const m = await as(MEMBER);
    await assertSucceeds(setDoc(doc(m, day), { reads: increment(120), updatedAt: serverTimestamp() }, { merge: true }));
    await assertSucceeds(setDoc(doc(m, day), { reads: increment(30), updatedAt: serverTimestamp() }, { merge: true }));
    await assertFails(setDoc(doc(m, day), { reads: increment(-5), updatedAt: serverTimestamp() }, { merge: true }));
    await assertFails(setDoc(doc(m, day), { reads: increment(200000), updatedAt: serverTimestamp() }, { merge: true }));
    await assertFails(setDoc(doc(m, day), { reads: increment(1), updatedAt: serverTimestamp(), who: 'x' }, { merge: true }));
    await assertFails(setDoc(doc(m, `${WS}/usage/today`), { reads: increment(1), updatedAt: serverTimestamp() }, { merge: true }));
    await assertFails(deleteDoc(doc(m, day)));
  });

  it('W11-7 usage: deactivated cannot write; only the Owner reads', async () => {
    const day = `${WS}/usage/2026-12-03`;
    await assertFails(setDoc(doc(await as(DEACT), day), { reads: increment(1), updatedAt: serverTimestamp() }, { merge: true }));
    await seedDoc(day, { reads: 10 });
    await assertSucceeds(getDoc(doc(await as(OWNER), day)));
    await assertFails(getDoc(doc(await as(MEMBER), day)));
  });
});
