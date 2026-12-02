import { describe, it, beforeEach, afterAll } from 'vitest';
import { assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, getDoc, getDocs, deleteDoc, collection } from 'firebase/firestore';
import { asUser, seedDoc, resetData, cleanup } from './helpers.js';

// W9 Key Results (plan 2026-12-02 part 3-5, Task 3, R-l / R-m): any active member reads a KR;
// only the Owner creates / edits it; the KR owner appends one check-in (byUid = self) and sets
// status; no deletes; the split (private/split) is Owner only.
const OWNER = { uid: 'u_owner', email: 'hattt4@smartosc.com' };
const KROWNER = { uid: 'u_krowner', email: 'krowner@smartosc.com' };
const MEMBER = { uid: 'u_member', email: 'member@smartosc.com' };
const DEACT = { uid: 'u_deact', email: 'deact@smartosc.com' };
const WS = 'workspaces/main';
const KR = `${WS}/keyResults/kr_1`;
const SPLIT = `${KR}/private/split`;

const member = (u, status = 'active') => ({
  email: u.email, displayName: 'X', aliases: [], department: 'AF', status,
  updatedAt: '2027-01-01T00:00:00Z', updatedBy: OWNER.email,
});
const ci = (id, byUid, value = 8) => ({ id, date: '2027-02-01', value, note: '', byUid });
const kr = (o = {}) => ({
  id: 'kr_1', year: 2027, name: 'Close in 5 days', ownerUid: KROWNER.uid, unit: 'days', baseline: 10, target: 5,
  direction: 'down', checkIns: [ci('c1', KROWNER.uid, 9)], status: null, functionKeys: ['P-01'], workstreamIds: [],
  creditPool: 20, outcome: null, archived: false, createdAt: '2027-01-01', createdBy: OWNER.uid,
  updatedAt: '2027-01-01', updatedBy: OWNER.uid, version: 1, ...o,
});
const split = { shares: { [KROWNER.uid]: 60, [MEMBER.uid]: 40 }, sharesLocked: false, lockedAt: null, lockedBy: null };
const as = (u) => asUser(u.uid, u.email);
const stamps = (u) => ({ version: 2, updatedBy: u.uid, updatedAt: '2027-02-01' });

describe('W9 key results rules', () => {
  beforeEach(async () => {
    await resetData();
    await seedDoc(WS, { seeded: true, workspaceOwner: OWNER.email, ownerUids: [OWNER.uid] });
    for (const u of [OWNER, KROWNER, MEMBER]) await seedDoc(`${WS}/members/${u.uid}`, member(u));
    await seedDoc(`${WS}/members/${DEACT.uid}`, member(DEACT, 'deactivated'));
    await seedDoc(KR, kr());
    await seedDoc(SPLIT, split);
  });
  afterAll(cleanup);

  it('W9-1 active member reads and lists KRs', async () => {
    const m = await as(MEMBER);
    await assertSucceeds(getDoc(doc(m, KR)));
    await assertSucceeds(getDocs(collection(m, `${WS}/keyResults`)));
  });

  it('W9-2 deactivated member reads nothing', async () => {
    const d = await as(DEACT);
    await assertFails(getDoc(doc(d, KR)));
    await assertFails(getDocs(collection(d, `${WS}/keyResults`)));
  });

  it('W9-3 member cannot create, edit or check in on a KR they do not own', async () => {
    const m = await as(MEMBER);
    await assertFails(setDoc(doc(m, `${WS}/keyResults/kr_2`), kr({ id: 'kr_2', updatedBy: MEMBER.uid })));
    await assertFails(updateDoc(doc(m, KR), { target: 3, ...stamps(MEMBER) }));
    await assertFails(updateDoc(doc(m, KR), { checkIns: [ci('c1', KROWNER.uid, 9), ci('c2', MEMBER.uid)], ...stamps(MEMBER) }));
    await assertFails(deleteDoc(doc(m, KR)));
  });

  it('W9-4 KR owner appends one check-in (own byUid) and sets status', async () => {
    const k = await as(KROWNER);
    await assertSucceeds(updateDoc(doc(k, KR), {
      checkIns: [ci('c1', KROWNER.uid, 9), ci('c2', KROWNER.uid, 7)], status: 'at_risk', ...stamps(KROWNER),
    }));
    await assertSucceeds(updateDoc(doc(k, KR), { status: 'on_track', version: 3, updatedBy: KROWNER.uid, updatedAt: '2027-02-02' }));
  });

  it('W9-5 KR owner cannot change target, outcome or pool, delete, or rewrite / add two check-ins', async () => {
    const k = await as(KROWNER);
    await assertFails(updateDoc(doc(k, KR), { target: 3, ...stamps(KROWNER) }));
    await assertFails(updateDoc(doc(k, KR), { outcome: 'met', ...stamps(KROWNER) }));
    await assertFails(updateDoc(doc(k, KR), { creditPool: 99, ...stamps(KROWNER) }));
    await assertFails(updateDoc(doc(k, KR), { checkIns: [ci('c1', KROWNER.uid, 1)], ...stamps(KROWNER) }));
    await assertFails(updateDoc(doc(k, KR), {
      checkIns: [ci('c1', KROWNER.uid, 9), ci('c2', KROWNER.uid), ci('c3', KROWNER.uid)], ...stamps(KROWNER),
    }));
    await assertFails(updateDoc(doc(k, KR), { checkIns: [ci('c2', KROWNER.uid), ci('c1', KROWNER.uid, 9)], ...stamps(KROWNER) }));
    await assertFails(updateDoc(doc(k, KR), { status: 'great', ...stamps(KROWNER) }));
    await assertFails(updateDoc(doc(k, KR), { checkIns: [ci('c1', KROWNER.uid, 9), ci('c2', KROWNER.uid)], version: 1, updatedBy: KROWNER.uid }));
    await assertFails(deleteDoc(doc(k, KR)));
  });

  it('W9-6 KR owner cannot add a check-in with another byUid', async () => {
    const k = await as(KROWNER);
    await assertFails(updateDoc(doc(k, KR), { checkIns: [ci('c1', KROWNER.uid, 9), ci('c2', MEMBER.uid)], ...stamps(KROWNER) }));
  });

  it('W9-7 member and KR owner cannot read or write the split', async () => {
    for (const u of [MEMBER, KROWNER]) {
      const c = await as(u);
      await assertFails(getDoc(doc(c, SPLIT)));
      await assertFails(setDoc(doc(c, SPLIT), split));
    }
  });

  it('W9-8 Owner writes and reads the split; creates and edits KRs; cannot delete', async () => {
    const o = await as(OWNER);
    await assertSucceeds(setDoc(doc(o, SPLIT), { ...split, sharesLocked: true, lockedAt: '2027-12-31', lockedBy: OWNER.uid }));
    await assertSucceeds(getDoc(doc(o, SPLIT)));
    await assertFails(setDoc(doc(o, `${KR}/private/other`), split));
    await assertSucceeds(setDoc(doc(o, `${WS}/keyResults/kr_2`), kr({ id: 'kr_2', checkIns: [] })));
    await assertSucceeds(updateDoc(doc(o, KR), { target: 4, outcome: 'met', archived: true, ...stamps(OWNER) }));
    await assertSucceeds(updateDoc(doc(o, KR), { checkIns: [ci('c1', KROWNER.uid, 9), ci('c2', OWNER.uid, 6)], version: 3, updatedBy: OWNER.uid }));
    await assertFails(setDoc(doc(o, `${WS}/keyResults/kr_3`), kr({ id: 'kr_x' })));
    await assertFails(setDoc(doc(o, `${WS}/keyResults/kr_4`), kr({ id: 'kr_4', version: 2 })));
    await assertFails(deleteDoc(doc(o, KR)));
  });

  it('W9-9 deactivated KR owner cannot check in', async () => {
    await seedDoc(`${WS}/members/${KROWNER.uid}`, member(KROWNER, 'deactivated'));
    const k = await as(KROWNER);
    await assertFails(updateDoc(doc(k, KR), { checkIns: [ci('c1', KROWNER.uid, 9), ci('c2', KROWNER.uid)], ...stamps(KROWNER) }));
  });

  it('W9-10 Owner create with an unknown key or bad field is refused', async () => {
    const o = await as(OWNER);
    await assertFails(setDoc(doc(o, `${WS}/keyResults/kr_5`), kr({ id: 'kr_5', shares: { a: 100 } })));
    await assertFails(setDoc(doc(o, `${WS}/keyResults/kr_6`), kr({ id: 'kr_6', direction: 'sideways' })));
    await assertFails(setDoc(doc(o, `${WS}/keyResults/kr_7`), kr({ id: 'kr_7', year: '2027' })));
    await assertFails(setDoc(doc(o, `${WS}/keyResults/kr_8`), kr({ id: 'kr_8', archived: 'no' })));
  });

  it('W9-11 KR owner cannot check in on an archived KR', async () => {
    await seedDoc(KR, kr({ archived: true }));
    const k = await as(KROWNER);
    await assertFails(updateDoc(doc(k, KR), { checkIns: [ci('c1', KROWNER.uid, 9), ci('c2', KROWNER.uid)], ...stamps(KROWNER) }));
  });

  // ─── Fix wave (review I-1, M-1..M-4) ───
  it('W9-12 first check-in on an empty list and on a KR without checkIns: one ok, two refused', async () => {
    await seedDoc(KR, kr({ checkIns: [] }));
    const k = await as(KROWNER);
    await assertFails(updateDoc(doc(k, KR), { checkIns: [ci('c1', KROWNER.uid), ci('c2', KROWNER.uid)], ...stamps(KROWNER) }));
    await assertSucceeds(updateDoc(doc(k, KR), { checkIns: [ci('c1', KROWNER.uid)], ...stamps(KROWNER) }));
    const noList = kr();
    delete noList.checkIns;
    await seedDoc(`${WS}/keyResults/kr_9`, { ...noList, id: 'kr_9' });
    await assertSucceeds(updateDoc(doc(k, `${WS}/keyResults/kr_9`), { checkIns: [ci('c1', KROWNER.uid)], ...stamps(KROWNER) }));
  });

  it('W9-13 bad check-in entries are refused (extra key, string value, other year, bad format, long note / id)', async () => {
    const k = await as(KROWNER);
    const add = (e) => updateDoc(doc(k, KR), { checkIns: [ci('c1', KROWNER.uid, 9), e], ...stamps(KROWNER) });
    await assertFails(add({ ...ci('c2', KROWNER.uid), voided: false }));
    await assertFails(add({ ...ci('c2', KROWNER.uid), extra: 1 }));
    await assertFails(add({ ...ci('c2', KROWNER.uid), value: '7' }));
    await assertFails(add({ ...ci('c2', KROWNER.uid), date: '2028-01-05' }));
    await assertFails(add({ ...ci('c2', KROWNER.uid), date: '2072-02-01' }));
    await assertFails(add({ ...ci('c2', KROWNER.uid), date: '2027-2-1' }));
    await assertFails(add({ ...ci('c2', KROWNER.uid), note: 'x'.repeat(1001) }));
    await assertFails(add({ ...ci('c2', KROWNER.uid), note: { a: 1 } }));
    await assertFails(add({ ...ci('c2', KROWNER.uid), id: 'i'.repeat(65) }));
    await assertSucceeds(add({ ...ci('c2', KROWNER.uid), note: 'x'.repeat(1000) }));
  });

  it('W9-14 member cannot set status on someone else\'s KR', async () => {
    const m = await as(MEMBER);
    await assertFails(updateDoc(doc(m, KR), { status: 'off_track', ...stamps(MEMBER) }));
  });

  it('W9-15 Owner shape: functionKeys string, negative pool, empty name, createdBy change refused', async () => {
    const o = await as(OWNER);
    await assertFails(setDoc(doc(o, `${WS}/keyResults/kr_10`), kr({ id: 'kr_10', functionKeys: 'P-01' })));
    await assertFails(setDoc(doc(o, `${WS}/keyResults/kr_11`), kr({ id: 'kr_11', workstreamIds: 'w1' })));
    await assertFails(setDoc(doc(o, `${WS}/keyResults/kr_12`), kr({ id: 'kr_12', creditPool: -5 })));
    await assertFails(setDoc(doc(o, `${WS}/keyResults/kr_13`), kr({ id: 'kr_13', name: '' })));
    await assertFails(setDoc(doc(o, `${WS}/keyResults/kr_14`), kr({ id: 'kr_14', unit: 5 })));
    await assertFails(updateDoc(doc(o, KR), { createdBy: 'someone', ...stamps(OWNER) }));
  });

  it('W9-16 Owner voids a check-in; the KR owner cannot void or un-void', async () => {
    const voidedList = [{ ...ci('c1', KROWNER.uid, 9), voided: true }];
    const k = await as(KROWNER);
    await assertFails(updateDoc(doc(k, KR), { checkIns: voidedList, ...stamps(KROWNER) }));
    await assertFails(updateDoc(doc(k, KR), { checkIns: [...voidedList, ci('c2', KROWNER.uid)], ...stamps(KROWNER) }));
    const o = await as(OWNER);
    await assertSucceeds(updateDoc(doc(o, KR), { checkIns: voidedList, ...stamps(OWNER) }));
    // After the void the KR owner appends on top of the voided list (prefix unchanged) but cannot un-void.
    await assertSucceeds(updateDoc(doc(k, KR), { checkIns: [...voidedList, ci('c2', KROWNER.uid)], version: 3, updatedBy: KROWNER.uid }));
    await assertFails(updateDoc(doc(k, KR), { checkIns: [ci('c1', KROWNER.uid, 9), ci('c2', KROWNER.uid), ci('c3', KROWNER.uid)], version: 4, updatedBy: KROWNER.uid }));
  });

  it('W9-17 Owner appending a check-in dated in another year is refused', async () => {
    const o = await as(OWNER);
    await assertFails(updateDoc(doc(o, KR), { checkIns: [ci('c1', KROWNER.uid, 9), { ...ci('c2', OWNER.uid), date: '2028-01-01' }], ...stamps(OWNER) }));
    await assertSucceeds(updateDoc(doc(o, KR), { checkIns: [ci('c1', KROWNER.uid, 9), ci('c2', OWNER.uid)], ...stamps(OWNER) }));
  });

  it('W9-18 split shape: unknown key, non-map shares, non-bool lock refused; stamps accepted', async () => {
    const o = await as(OWNER);
    await assertFails(setDoc(doc(o, SPLIT), { ...split, note: 'x' }));
    await assertFails(setDoc(doc(o, SPLIT), { ...split, shares: [60, 40] }));
    await assertFails(setDoc(doc(o, SPLIT), { ...split, sharesLocked: 'yes' }));
    await assertSucceeds(setDoc(doc(o, SPLIT), { ...split, updatedBy: OWNER.uid, updatedAt: '2027-12-31' }));
  });
});
