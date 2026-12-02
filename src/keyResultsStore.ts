// W9: Firestore access for Key Results (workspaces/main/keyResults/{krId} and
// keyResults/{krId}/private/split). Rules (R-l / R-m): Owner and active members read KRs; the
// Owner creates / edits; the KR owner only appends one check-in (byUid = self) and sets status.
// The split is Owner only. Every write bumps `version` and stamps `updatedBy` (rules check both).
import { collection, doc, getDoc, getDocs, query, runTransaction, serverTimestamp, where } from 'firebase/firestore';
import { auth, db } from './firebase';
import { mergeKrStatus, sharesValid, splitVersionCheck, voidCheckInList, MAX_CHECKINS } from './keyResults.js';

const WORKSPACE = 'main';
type Data = Record<string, unknown>;
export type CheckIn = { id: string; date: string; value: number; note: string; byUid: string; voided?: boolean };
export type KRStatus = 'on_track' | 'at_risk' | 'off_track' | null;
export type KR = {
  id: string; year: number; name: string; ownerUid: string; unit: string; baseline: number; target: number;
  direction: 'up' | 'down'; checkIns: CheckIn[]; status: KRStatus; functionKeys: string[]; workstreamIds: string[];
  creditPool: number; outcome: null | 'met' | 'not_met'; archived: boolean; version?: number;
};
export type KRSplit = { shares: Record<string, number>; sharesLocked: boolean; lockedAt: string | null; lockedBy: string | null; version?: number };

// Fields the Owner writes from a KR (rules: keys().hasOnly(...)).
const KR_FIELDS = ['id', 'year', 'name', 'ownerUid', 'unit', 'baseline', 'target', 'direction', 'status',
  'functionKeys', 'workstreamIds', 'creditPool', 'outcome', 'archived'] as const;

const krCol = () => collection(db, 'workspaces', WORKSPACE, 'keyResults');
const krRef = (krId: string) => doc(db, 'workspaces', WORKSPACE, 'keyResults', krId);
const splitRef = (krId: string) => doc(db, 'workspaces', WORKSPACE, 'keyResults', krId, 'private', 'split');

const myUid = (): string => {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in.');
  return uid;
};

/** KRs of a year (any order). */
export async function loadKeyResults(year: number): Promise<KR[]> {
  const snap = await getDocs(query(krCol(), where('year', '==', year)));
  const out: KR[] = [];
  snap.forEach((d) => { out.push({ ...(d.data() as KR), id: d.id }); });
  return out;
}

/**
 * Owner: create or update a KR. Check-ins are kept from the server copy (a KR owner may have
 * added one since the form opened); the version is bumped from the server copy.
 * baseStatus = the status the form was loaded with: the server's status is kept unless the
 * form changed it (a KR owner may have set a newer one). Omitted = write kr.status.
 */
export async function saveKeyResult(kr: KR, opts: { baseStatus?: KRStatus } = {}): Promise<void> {
  const uid = myUid();
  await runTransaction(db, async (tx) => {
    const ref = krRef(kr.id);
    const cur = await tx.get(ref);
    const data: Data = {};
    for (const k of KR_FIELDS) data[k] = kr[k] ?? null;
    data.archived = kr.archived === true;
    data.functionKeys = kr.functionKeys ?? [];
    data.workstreamIds = kr.workstreamIds ?? [];
    data.updatedBy = uid;
    data.updatedAt = serverTimestamp();
    if (cur.exists()) {
      const old = cur.data();
      data.checkIns = Array.isArray(old.checkIns) ? old.checkIns : [];
      data.status = mergeKrStatus(old.status as KRStatus | undefined, kr.status, opts.baseStatus);
      data.createdAt = old.createdAt ?? null;
      data.createdBy = old.createdBy ?? null;
      data.version = (typeof old.version === 'number' ? old.version : 0) + 1;
    } else {
      data.checkIns = Array.isArray(kr.checkIns) ? kr.checkIns : [];
      data.createdAt = serverTimestamp();
      data.createdBy = uid;
      data.version = 1;
    }
    tx.set(ref, data);
  });
}

/**
 * KR owner or Owner: append one check-in (byUid forced to the caller) and set status
 * (undefined keeps the current status). Transaction on the server copy.
 */
export async function addCheckIn(krId: string, entry: Omit<CheckIn, 'byUid'>, status?: KRStatus): Promise<void> {
  const uid = myUid();
  await runTransaction(db, async (tx) => {
    const ref = krRef(krId);
    const cur = await tx.get(ref);
    if (!cur.exists()) throw new Error('This key result no longer exists.');
    const old = cur.data();
    const list = Array.isArray(old.checkIns) ? old.checkIns : [];
    if (list.length >= MAX_CHECKINS) throw new Error(`This key result already has ${MAX_CHECKINS} check-ins.`);
    const add: CheckIn = { id: entry.id, date: entry.date, value: entry.value, note: entry.note ?? '', byUid: uid };
    const patch: Data = {
      checkIns: [...list, add],
      version: (typeof old.version === 'number' ? old.version : 0) + 1,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    };
    if (status !== undefined) patch.status = status;
    tx.update(ref, patch);
  });
}

/**
 * Owner: mark one check-in voided (kept in the list, not counted in progress). Transaction on
 * the server copy; same list size, so the rules treat it as an Owner edit.
 */
export async function voidCheckIn(krId: string, checkInId: string): Promise<void> {
  const uid = myUid();
  await runTransaction(db, async (tx) => {
    const ref = krRef(krId);
    const cur = await tx.get(ref);
    if (!cur.exists()) throw new Error('This key result no longer exists.');
    const old = cur.data();
    const next = voidCheckInList(old.checkIns, checkInId);
    if (!next) throw new Error('This check-in was not found or is already voided.');
    tx.update(ref, {
      checkIns: next,
      version: (typeof old.version === 'number' ? old.version : 0) + 1,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  });
}

/** Owner: the split of a KR, or null when none (non-Owner: permission error). */
export async function loadSplit(krId: string): Promise<KRSplit | null> {
  const d = await getDoc(splitRef(krId));
  return d.exists() ? (d.data() as KRSplit) : null;
}

/**
 * Owner: write the split of a KR. Locking needs valid shares (numbers ≥ 0, sum 100).
 * expectVersion (review M-7) = the version of the split the editor loaded (null = none loaded;
 * a loaded split without version = 0). Transaction: refused when the server copy differs.
 */
export async function saveSplit(krId: string, split: KRSplit, expectVersion: number | null): Promise<void> {
  const uid = myUid();
  const locked = split.sharesLocked === true;
  if (locked && !sharesValid(split.shares)) throw new Error('Shares must add up to 100% before the split is locked.');
  await runTransaction(db, async (tx) => {
    const ref = splitRef(krId);
    const cur = await tx.get(ref);
    const chk = splitVersionCheck(cur.exists() ? cur.data() : null, expectVersion);
    if (!chk.ok) throw new Error('The split changed in another tab. Reload.');
    tx.set(ref, {
      shares: split.shares ?? {},
      sharesLocked: locked,
      lockedAt: split.lockedAt ?? null,
      lockedBy: split.lockedBy ?? null,
      version: chk.next,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  });
}

/**
 * Owner (Task 6, R-n): the KRs of a year and the split of each met, non-archived KR, for KR
 * credit and the year-close check. Throws when a read fails (callers must not treat a failed
 * read as "no KR credit").
 */
export async function loadKrCreditInputs(year: number): Promise<{ krs: KR[]; splits: Record<string, KRSplit | null> }> {
  const krs = await loadKeyResults(year);
  const met = krs.filter((k) => k.outcome === 'met' && k.archived !== true);
  const got = await Promise.all(met.map(async (k) => [k.id, await loadSplit(k.id)] as const));
  return { krs, splits: Object.fromEntries(got) };
}
