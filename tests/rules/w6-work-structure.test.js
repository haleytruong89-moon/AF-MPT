import { describe, it, beforeEach, afterAll } from 'vitest';
import { assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { asUser, seedDoc, resetData, cleanup } from './helpers.js';

// W6 work structure (2026-11-30): project `kind` ('change' | 'operation') and `year`
// are workspace-Owner-only. Operation programs carry `functionKey` inside
// programMeta.<programId>, and programMeta is already Owner-only.

const OWNER = { uid: 'u_owner', email: 'hattt4@smartosc.com' }; // workspace Owner
const OP = { uid: 'u_op', email: 'op@smartosc.com' }; // v1 operator (non-Owner editor)
const PM = { uid: 'u_pm', email: 'pm@smartosc.com' }; // PM of prg1 (non-Owner member)

const WS = 'workspaces/main';
const P1 = `${WS}/projects/p1`; // v1 doc
const PV2 = `${WS}/projects/pv2`; // schemaVersion 2 doc

const programMeta = {
  prg1: { name: 'Program 1', order: 0, pmUid: PM.uid, deputyUid: null, start: null, end: null },
};
const ALL = [OWNER, OP, PM];

const project = (over = {}) => ({
  name: 'P',
  memberIds: ALL.map((u) => u.uid),
  roles: { [OWNER.uid]: 'owner', [OP.uid]: 'operator', [PM.uid]: 'operator' }, // PM is a program PM with the operator project role
  programs: [],
  programMeta,
  memberUids: ALL.map((u) => u.uid),
  visibility: 'restricted',
  ...over,
});

const member = (email) => ({
  email, displayName: email, aliases: [], department: 'AF', status: 'active',
  updatedAt: '2026-11-30T00:00:00Z', updatedBy: OWNER.email,
});

const as = (u) => asUser(u.uid, u.email);
const v1up = async (u, path, data) => updateDoc(doc(await as(u), path), data);

describe('W6 work structure rules', () => {
  beforeEach(async () => {
    await resetData();
    await seedDoc(WS, { seeded: true, ownerUids: [OWNER.uid], workspaceOwner: OWNER.email });
    for (const u of [OP, PM]) await seedDoc(`${WS}/members/${u.uid}`, member(u.email));
    await seedDoc(P1, project({ kind: 'change', year: 2026 }));
    await seedDoc(PV2, project({ schemaVersion: 2, kind: 'operation', year: 2026 }));
  });
  afterAll(cleanup);

  it('W6-1 non-Owner editors (operator role) cannot change kind, year or programMeta.<pg>.functionKey on a v1 doc', async () => {
    await assertFails(v1up(OP, P1, { kind: 'operation' }));
    await assertFails(v1up(OP, P1, { year: 2027 }));
    await assertFails(v1up(OP, P1, { programMeta: { prg1: { ...programMeta.prg1, functionKey: 'ap' } } }));
    await assertFails(v1up(PM, P1, { kind: 'operation' }));
    await assertFails(v1up(PM, P1, { year: 2027 }));
    await assertFails(v1up(PM, P1, { programMeta: { prg1: { ...programMeta.prg1, functionKey: 'ap' } } }));
    // The next two only document the v2 freeze (every non-Owner is denied on a v2 doc), not the key rules.
    await assertFails(v1up(PM, PV2, { programMeta: { prg1: { ...programMeta.prg1, functionKey: 'ap' } } }));
    await assertFails(v1up(PM, PV2, { kind: 'change' }));
  });

  it('W6-2 Owner can set kind, year and programMeta.<pg>.functionKey', async () => {
    await assertSucceeds(v1up(OWNER, P1, { kind: 'operation' }));
    await assertSucceeds(v1up(OWNER, P1, { year: 2027 }));
    await assertSucceeds(v1up(OWNER, P1, { programMeta: { prg1: { ...programMeta.prg1, functionKey: 'ap' } } }));
    await assertSucceeds(v1up(OWNER, PV2, { programMeta: { prg1: { ...programMeta.prg1, functionKey: 'ar' } } }));
  });

  // Regression guard for the echo case: passes with or without the rule change.
  it('W6-3 a non-Owner full-doc save echoing unchanged kind / year passes on a v1 doc', async () => {
    await assertSucceeds(setDoc(doc(await as(OP), P1), project({ kind: 'change', year: 2026, programs: [] })));
    await assertSucceeds(v1up(OP, P1, { kind: 'change', year: 2026, updatedAt: 'now' }));
  });
});
