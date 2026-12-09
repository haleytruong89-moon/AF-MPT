import { describe, it, beforeEach, afterAll } from 'vitest';
import { assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, getDoc, getDocs, collection, query, where, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { asUser, seedDoc, resetData, cleanup } from './helpers.js';

// Import requests (spec 2026-12-09 §4): PM / Deputy / Coordinator submit, the Owner decides,
// the submitter may withdraw while Pending; readable by the Owner and the submitter only.

const OWNER = { uid: 'u_owner', email: 'hattt4@smartosc.com' };
const PM = { uid: 'u_pm', email: 'pm@smartosc.com' };
const DEP = { uid: 'u_dep', email: 'dep@smartosc.com' };
const COORD = { uid: 'u_coord', email: 'coord@smartosc.com' };
const MEMBER = { uid: 'u_mem', email: 'mem@smartosc.com' };

const WS = 'workspaces/main';
const P = `${WS}/projects/pa`;
const REQ = `${P}/importRequests`;
const as = (u) => asUser(u.uid, u.email);
const member = (email) => ({ email, displayName: email, aliases: [], department: 'AF', status: 'active', updatedAt: '2026-12-09T00:00:00Z', updatedBy: OWNER.email });
const row = { row: 2, program: 'New', workstream: 'W', task: 'T', status: 'Planned', pic: 'pm', contributors: [], start: '2027-01-05', end: '2027-01-20' };
const body = (u, over = {}) => ({
  status: 'Pending', submittedByUid: u.uid, submittedAt: serverTimestamp(), asProgramId: 'prg1', fileName: 'plan.xlsx', note: null,
  rows: [row], summary: { programs: 1, workstreams: 1, tasks: 1, skipped: 0 },
  version: 1, updatedBy: u.uid, updatedAt: serverTimestamp(), workspaceId: 'main', projectId: 'pa', ...over,
});
const submit = async (u, id = 'r1', over = {}) => setDoc(doc(await as(u), `${REQ}/${id}`), body(u, over));
const decide = (u, over = {}) => ({ status: 'Approved', decidedByUid: u.uid, decidedAt: serverTimestamp(), reason: null, result: { tasks: 1 }, version: 2, updatedBy: u.uid, updatedAt: serverTimestamp(), ...over });

const projectDoc = (over = {}) => ({
  name: 'P', schemaVersion: 2, visibility: 'restricted',
  memberIds: [OWNER.uid, PM.uid, DEP.uid, COORD.uid, MEMBER.uid], memberUids: [OWNER.uid, PM.uid, DEP.uid, COORD.uid, MEMBER.uid],
  roles: {}, coordinatorUids: [COORD.uid],
  programMeta: { prg1: { name: 'Program 1', order: 0, pmUid: PM.uid, deputyUid: DEP.uid, start: null, end: null } },
  ...over,
});

describe('W14 import requests', () => {
  beforeEach(async () => {
    await resetData();
    await seedDoc(WS, { seeded: true, ownerUids: [OWNER.uid], workspaceOwner: OWNER.email });
    for (const u of [PM, DEP, COORD, MEMBER]) await seedDoc(`${WS}/members/${u.uid}`, member(u.email));
    await seedDoc(P, projectDoc());
  });
  afterAll(cleanup);

  it('W14-1 PM, Deputy (as their program) and Coordinator (no program) submit', async () => {
    await assertSucceeds(submit(PM));
    await assertSucceeds(submit(DEP, 'r2'));
    await assertSucceeds(submit(COORD, 'r3', { asProgramId: null }));
  });

  it('W14-2 member, PM of another program, Coordinator claiming a program, spoofed submitter: refused', async () => {
    await assertFails(submit(MEMBER));
    await assertFails(submit(MEMBER, 'r2', { asProgramId: null }));
    await assertFails(submit(PM, 'r3', { asProgramId: 'prg2' }));
    await assertFails(submit(COORD, 'r4'));
    await assertFails(setDoc(doc(await as(PM), `${REQ}/r5`), { ...body(PM), submittedByUid: DEP.uid }));
  });

  it('W14-3 shape: not Pending, empty / too many rows, decided fields, extra key: refused', async () => {
    await assertFails(submit(PM, 'a', { status: 'Approved' }));
    await assertFails(submit(PM, 'b', { rows: [] }));
    await assertFails(submit(PM, 'c', { rows: Array.from({ length: 501 }, () => row) }));
    await assertFails(submit(PM, 'd', { decidedByUid: OWNER.uid }));
    await assertFails(submit(PM, 'e', { extra: 1 }));
  });

  it('W14-4 closed or archived project: refused', async () => {
    await seedDoc(P, projectDoc({ lifecycle: 'closed' }));
    await assertFails(submit(PM));
    await seedDoc(P, projectDoc({ archivedAt: '2027-01-05T00:00:00Z' }));
    await assertFails(submit(PM, 'r2'));
  });

  it('W14-5 read: Owner and submitter; not another PM or member', async () => {
    await submit(PM);
    await assertSucceeds(getDoc(doc(await as(OWNER), `${REQ}/r1`)));
    await assertSucceeds(getDoc(doc(await as(PM), `${REQ}/r1`)));
    await assertFails(getDoc(doc(await as(DEP), `${REQ}/r1`)));
    await assertFails(getDoc(doc(await as(MEMBER), `${REQ}/r1`)));
    await assertSucceeds(getDocs(query(collection(await as(PM), REQ), where('submittedByUid', '==', PM.uid))));
    await assertSucceeds(getDocs(collection(await as(OWNER), REQ)));
    await assertFails(getDocs(collection(await as(PM), REQ)));
  });

  it('W14-6 Owner approves or rejects (reason required); the submitter cannot decide', async () => {
    await submit(PM);
    await assertFails(updateDoc(doc(await as(PM), `${REQ}/r1`), decide(PM)));
    await assertFails(updateDoc(doc(await as(OWNER), `${REQ}/r1`), decide(OWNER, { status: 'Rejected', result: null })));
    await assertSucceeds(updateDoc(doc(await as(OWNER), `${REQ}/r1`), decide(OWNER, { status: 'Rejected', reason: 'Dates wrong', result: null })));
    await submit(PM, 'r2');
    await assertSucceeds(updateDoc(doc(await as(OWNER), `${REQ}/r2`), decide(OWNER)));
  });

  it('W14-7 decided requests are final; Owner cannot change the rows', async () => {
    await submit(PM);
    await assertFails(updateDoc(doc(await as(OWNER), `${REQ}/r1`), { ...decide(OWNER), rows: [] }));
    await updateDoc(doc(await as(OWNER), `${REQ}/r1`), decide(OWNER));
    await assertFails(updateDoc(doc(await as(OWNER), `${REQ}/r1`), { status: 'Rejected', reason: 'x', version: 3, updatedBy: OWNER.uid, updatedAt: serverTimestamp() }));
  });

  it('W14-8 submitter withdraws while Pending; others cannot; nobody deletes', async () => {
    await submit(PM);
    const w = (u) => ({ status: 'Withdrawn', version: 2, updatedBy: u.uid, updatedAt: serverTimestamp() });
    await assertFails(updateDoc(doc(await as(DEP), `${REQ}/r1`), w(DEP)));
    await assertSucceeds(updateDoc(doc(await as(PM), `${REQ}/r1`), w(PM)));
    await assertFails(deleteDoc(doc(await as(OWNER), `${REQ}/r1`)));
  });
});
