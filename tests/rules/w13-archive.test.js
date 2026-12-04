import { describe, it, beforeEach, afterAll } from 'vitest';
import { assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, updateDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { asUser, seedDoc, resetData, cleanup } from './helpers.js';

// Ops wave 1 G (spec 2026-12-03 §3.7): archivedAt / archivedBy on the v2 project doc, written by
// the Owner's normal save. No rules change: the v2 project doc is Owner-write; an archived project
// stays readable by its members (My Work keeps their open items).

const OWNER = { uid: 'u_owner', email: 'hattt4@smartosc.com' };
const PM = { uid: 'u_pm', email: 'pm@smartosc.com' };
const MEMBER = { uid: 'u_mem', email: 'mem@smartosc.com' };

const WS = 'workspaces/main';
const P = `${WS}/projects/pa`;
const as = (u) => asUser(u.uid, u.email);
const member = (email) => ({ email, displayName: email, aliases: [], department: 'AF', status: 'active', updatedAt: '2026-12-04T00:00:00Z', updatedBy: OWNER.email });
const archive = async (u) => updateDoc(doc(await as(u), P), { archivedAt: '2027-01-05T00:00:00.000Z', archivedBy: u.email, updatedAt: serverTimestamp() });

describe('W13 archive fields', () => {
  beforeEach(async () => {
    await resetData();
    await seedDoc(WS, { seeded: true, ownerUids: [OWNER.uid], workspaceOwner: OWNER.email });
    for (const u of [PM, MEMBER]) await seedDoc(`${WS}/members/${u.uid}`, member(u.email));
    await seedDoc(P, {
      name: 'P', schemaVersion: 2, visibility: 'restricted',
      memberIds: [OWNER.uid, PM.uid, MEMBER.uid], memberUids: [OWNER.uid, PM.uid, MEMBER.uid],
      roles: { [OWNER.uid]: 'owner', [PM.uid]: 'member', [MEMBER.uid]: 'member' },
      programMeta: { prg1: { name: 'Program 1', order: 0, pmUid: PM.uid, deputyUid: null, start: null, end: null } },
    });
  });
  afterAll(cleanup);

  it('W13-1 Owner archives and unarchives', async () => {
    await assertSucceeds(archive(OWNER));
    await assertSucceeds(updateDoc(doc(await as(OWNER), P), { archivedAt: null, archivedBy: null, updatedAt: serverTimestamp() }));
  });

  it('W13-2 PM and member cannot archive', async () => {
    await assertFails(archive(PM));
    await assertFails(archive(MEMBER));
  });

  it('W13-3 members still read an archived project', async () => {
    await archive(OWNER);
    await assertSucceeds(getDoc(doc(await as(MEMBER), P)));
  });
});
