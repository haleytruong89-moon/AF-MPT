// Role-aware UI helpers (wave 1, PR-E). Pure: no React, no Firestore.
//
// Each capability mirrors firestore.rules; the UI only hides what the rules
// would deny. roles = V2Roles (readV2.rolesFromLoaded): ownerUids,
// programs[pid].{pmUid, deputyUid}, workstreams[wsId].{programId, leadUid, start, end},
// tasks[taskId]. On a v1 project every capability is granted here (v1 is
// governed by the per-project role checks elsewhere in the App).
import { managerLevel } from './closeFlow.js';

const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** Mirror of rules withinWs: ISO string compare, null bound = no limit, null task date passes. */
export function datesWithinWs(start, end, ws) {
  const w = ws || {};
  const startOk = start == null || w.start == null || start >= w.start;
  const endOk = end == null || w.end == null || end <= w.end;
  return startOk && endOk;
}

/** Owner always; on v2 the task's PM / Deputy / Sub-PM (rules taskManagerUpdate / taskLeadOk). */
export function canEditTaskDates({ isOwner, isV2, roles, taskId, uid }) {
  if (isOwner) return true;
  if (!isV2) return false;
  const lvl = managerLevel(roles, taskId, uid);
  return lvl === 'owner' || lvl === 'pm' || lvl === 'lead';
}

const isPmOf = (roles, programId, uid) => {
  if (!uid || programId == null) return false;
  const m = roles?.programs && hasOwn(roles.programs, programId) ? roles.programs[programId] : null;
  return !!m && (m.pmUid === uid || m.deputyUid === uid);
};

// Rules leadOfWs + wsInProgram: the ws's program must be in programMeta, and
// (when the task's program is given) the ws must belong to it.
const isLeadOf = (roles, wsId, programId, uid) => {
  if (!uid || wsId == null) return false;
  const ws = roles?.workstreams?.[wsId];
  if (!ws || !ws.leadUid || ws.leadUid !== uid) return false;
  if (ws.programId == null || !roles.programs || !hasOwn(roles.programs, ws.programId)) return false;
  return programId == null || ws.programId === programId;
};

/**
 * What the current user may do in a program / work stream (rules ~487-510, ~943+):
 *  - programEdit: programMeta is Owner-only on v2 (ownerOnlyProjectKeys).
 *  - wsAdd / wsEdit / wsDelete: Owner or PM / Deputy of the program; Sub-PM has no ws writes.
 *  - wsDates: ws start / end and moving a ws to another program are Owner-only
 *    (wsUpdateOk); a PM-created ws must have null dates.
 *  - taskAdd / taskEdit: PM / Deputy of the program or Sub-PM of the ws.
 *  - caseEdit (Part 3 R-k): add-hoc case details (`ws.adhoc`); only when adhocCase (the ws is
 *    under an ADHOC program of an Operation project, decided by the caller): Owner, PM /
 *    Deputy of the program, or Sub-PM of that ws (rules wsUpdateOk adhoc branch).
 */
export function uiCaps({ isOwner, isV2, roles, uid, programId, wsId, adhocCase = false }) {
  if (isOwner || !isV2) {
    return { programEdit: true, wsAdd: true, wsEdit: true, wsDates: true, wsDelete: true, taskAdd: true, taskEdit: true, wsMove: true, taskMove: true, caseEdit: !!adhocCase };
  }
  const pm = isPmOf(roles, programId, uid);
  const lead = isLeadOf(roles, wsId, programId, uid);
  return {
    programEdit: false,
    wsAdd: pm,
    wsEdit: pm,
    wsDates: false,
    wsDelete: pm,
    taskAdd: pm || lead,
    taskEdit: pm || lead,
    wsMove: false, // Ruling W2-20: wsUpdateOk refuses programId changes for non-Owners
    taskMove: pm, // a Sub-PM may not change a task's workstreamId (taskLeadOk)
    caseEdit: !!adhocCase && (pm || lead),
  };
}

/** Wave 2 O1 (Ruling W2-2): same rule as firestore.rules isOwnerIn - uid in ownerUids OR workspaceOwner email (case-insensitive). */
export function isWorkspaceOwner(meta, uid, email) {
  const m = meta || {};
  if (uid && Array.isArray(m.ownerUids) && m.ownerUids.includes(uid)) return true;
  const owner = typeof m.workspaceOwner === 'string' ? m.workspaceOwner.trim().toLowerCase() : '';
  const me = typeof email === 'string' ? email.trim().toLowerCase() : '';
  return owner !== '' && me !== '' && owner.includes('@') && owner === me;
}

/**
 * Wave 2 O2: may a drop be attempted? Owner / v1: yes. v2 non-Owner: work stream
 * moves never (W2-20); a task only by the PM / Deputy, within their own program.
 */
export function canDropMove({ isOwner, isV2, roles, uid, kind, sourcePgId, targetPgId, targetWsId, taskStart, taskEnd }) {
  if (isOwner || !isV2) return true;
  if (sourcePgId !== targetPgId) return false;
  if (kind === 'ws') return false;
  // rules taskManagerPm: the task's dates must fit the target work stream (taskDatesOk).
  return isPmOf(roles, sourcePgId, uid) && datesWithinWs(taskStart, taskEnd, roles?.workstreams?.[targetWsId]);
}

/** W5 Coordinator (rules isCoordinatorIn): actions, decisions and RAID anywhere in the project. */
export function isCoordinator(roles, uid) {
  return !!uid && Array.isArray(roles?.coordinatorUids) && roles.coordinatorUids.includes(uid);
}

// PM / Deputy of the program or Sub-PM of a ws in it (rules claimInProgram).
const holdsProgram = (roles, programId, uid) => {
  if (!uid || programId == null) return false;
  if (isPmOf(roles, programId, uid)) return true;
  return Object.keys(roles?.workstreams || {}).some((w) => isLeadOf(roles, w, programId, uid));
};

// Any PM / Deputy / Sub-PM role in the project (a new decision's claim).
const holdsAnyProgram = (roles, uid) => Object.keys(roles?.programs || {}).some((p) => holdsProgram(roles, p, uid));

/** Wave 2 R5: edit raid/{programId}. Owner / v1: true; else a role in that program. */
export function canEditRaid({ isOwner, isV2, roles, uid, programId }) {
  if (isOwner || !isV2 || isCoordinator(roles, uid)) return true;
  return holdsProgram(roles, programId, uid);
}

/**
 * Wave 2 R5 (Ruling W2-4): edit a decision. Owner / v1: true; else a role in the
 * program of its stored claim (roles.decisions[id].programId; null = Owner only).
 * A decision not in the stored roles yet (created in this tab, unsaved) behaves as
 * a new one: anyone holding a PM / Deputy / Sub-PM role.
 */
export function canEditDecision({ isOwner, isV2, roles, uid, decision }) {
  if (isOwner || !isV2 || isCoordinator(roles, uid)) return true;
  const id = decision?.id;
  const stored = id != null && roles?.decisions && hasOwn(roles.decisions, id) ? roles.decisions[id] : undefined;
  if (stored === undefined) return holdsAnyProgram(roles, uid);
  return holdsProgram(roles, stored?.programId ?? null, uid);
}

/**
 * W3-B3 (M1): my assignment is stored by name only (no uid yet, or another uid): the rules
 * refuse my edits until it is linked. Shown as a hint, never in View as (uid null).
 */
export function unlinkedAssignment({ isV2, uid, storedUid, isPic }) {
  return !!isV2 && !!uid && !!isPic && storedUid !== uid;
}
export function unlinkedContribution({ isV2, uid, storedUids, isContributor }) {
  return !!isV2 && !!uid && !!isContributor && !(Array.isArray(storedUids) && storedUids.includes(uid));
}
export const UNLINKED_HINT = "Assignment not linked to your account yet — ask the Owner";

/** W3-B3 (M6): who can update a RAID mitigation / decision follow-up, when I cannot. */
export function raidUpdaterNote({ isOwner, isV2, roles, uid, programId, programName }) {
  if (canEditRaid({ isOwner, isV2, roles, uid, programId })) return null;
  return `Only the PM / Sub-PM of ${programName || "its program"} can update this. Tell them when it is done.`;
}
export function decisionUpdaterNote({ isOwner, isV2, roles, uid, decision }) {
  if (canEditDecision({ isOwner, isV2, roles, uid, decision })) return null;
  const id = decision?.id;
  const stored = id != null && roles?.decisions && hasOwn(roles.decisions, id) ? roles.decisions[id] : undefined;
  if (stored !== undefined && (stored?.programId ?? null) === null) return "Only the Owner can update the follow-up.";
  return "Only the PM / Sub-PM of its program can update the follow-up.";
}

/** Wave 2 R5 / W4: deleting a decision or a RAID item is Owner-only on v2; v1 unchanged. */
export function canDeleteRaidOrDecision({ isOwner, isV2 }) {
  return !!isOwner || !isV2;
}

/** Header chip data: label = highest role, detail = every role held. */
export function myRoleSummary(roles, uid, project) {
  const detail = [];
  if (roles && uid) {
    const programs = Array.isArray(project?.programs) ? project.programs : [];
    const progName = (id) => programs.find((p) => p.id === id)?.name || id;
    const wsName = (id) => {
      for (const p of programs) {
        const w = (p.workstreams || []).find((x) => x.id === id);
        if (w) return w.name || id;
      }
      return id;
    };
    if (Array.isArray(roles.ownerUids) && roles.ownerUids.includes(uid)) detail.push('Owner');
    const pmIds = Object.keys(roles.programs || {});
    for (const id of pmIds) if (roles.programs[id]?.pmUid === uid) detail.push(`PM · ${progName(id)}`);
    for (const id of pmIds) if (roles.programs[id]?.deputyUid === uid) detail.push(`Deputy · ${progName(id)}`);
    for (const [id, ws] of Object.entries(roles.workstreams || {})) if (ws?.leadUid === uid) detail.push(`Sub-PM · ${wsName(id)}`);
    if (isCoordinator(roles, uid)) detail.push('Coordinator');
    if (Object.values(roles.tasks || {}).some((t) => t?.picUid === uid)) detail.push('Assignee');
  }
  if (!detail.length) return { label: 'View only', detail: ['View only'] };
  return { label: detail[0], detail };
}

/**
 * Wave 2 W4: what the delete control on an action does.
 *  - 'delete': Owner, or any role on a v1 project (today's behaviour).
 *  - 'cancel': v2 non-Owner who manages the action's work stream (PM / Deputy of its
 *    program, or its Sub-PM): sets status Cancelled instead of deleting.
 *  - 'none': v2 non-Owner without that role (e.g. the PIC: rules refuse a cancel).
 */
export function actionDeleteMode({ isOwner, isV2, roles, uid, action }) {
  if (isOwner || !isV2) return 'delete';
  if (action?.status === 'Cancelled') return 'none'; // rules: no touching a Cancelled action
  return managesWs(roles, uid, actionWsId(roles, action)) || isCoordinator(roles, uid) ? 'cancel' : 'none';
}

// ── W3-A2: one capability per surface, mirroring firestore.rules ──

/**
 * The work stream an action belongs to. The tree drops the v2 doc field
 * `workstreamId` (assembleProject), so it is derived the way the split does it
 * (migrateV2): the related task's work stream. null = none (Owner only).
 */
export function actionWsId(roles, action) {
  if (action?.workstreamId != null) return action.workstreamId;
  const t = action?.relatedTaskId;
  if (t == null || !roles?.tasks || !hasOwn(roles.tasks, t)) return null;
  return roles.tasks[t]?.workstreamId ?? null;
}

/** Rules actionManager: PM / Deputy of the ws's program, or Sub-PM of the ws (program in programMeta). */
export function managesWs(roles, uid, wsId) {
  if (!uid || wsId == null) return false;
  const ws = roles?.workstreams?.[wsId];
  if (!ws || ws.programId == null || !roles.programs || !hasOwn(roles.programs, ws.programId)) return false;
  return isPmOf(roles, ws.programId, uid) || isLeadOf(roles, wsId, ws.programId, uid);
}

/**
 * Tasks a person may attach a new action to (rules action create: Owner, or a
 * manager of the task's work stream). Owner / v1: every task.
 * Returns [{ task, program, workstream }] in tree order.
 */
export function actionTaskOptions(project, { isOwner, isV2, roles, uid }) {
  const out = [];
  for (const program of project?.programs || []) {
    for (const workstream of program.workstreams || []) {
      if (!(isOwner || !isV2 || isCoordinator(roles, uid) || managesWs(roles, uid, workstream.id))) continue;
      for (const task of workstream.tasks || []) out.push({ task, program, workstream });
    }
  }
  return out;
}

/** May the person create any action in this project? Owner / v1: yes (an Owner may leave the task empty). */
export function canCreateAction(project, ctx) {
  if (ctx.isOwner || !ctx.isV2 || isCoordinator(ctx.roles, ctx.uid)) return true;
  return actionTaskOptions(project, ctx).length > 0;
}

/**
 * What the person may change on an existing action (rules actionUpdateOk):
 *  - 'full': Owner, v1, or manager of the action's work stream.
 *  - 'pic': the PIC (isPic, resolved by the caller from the directory): status
 *    except Cancelled, steps, comments.
 *  - 'comment': anyone else, and everyone but the Owner on a Cancelled action
 *    (D1: comments for every reader, rules in W3-B).
 */
export function actionEditMode({ isOwner, isV2, roles, uid, action, isPic }) {
  if (isOwner || !isV2) return 'full';
  if (action?.status === 'Cancelled') return 'comment';
  if (managesWs(roles, uid, actionWsId(roles, action)) || isCoordinator(roles, uid)) return 'full';
  return isPic ? 'pic' : 'comment';
}

/** D3: a step is ticked by the action's PIC, a manager of its work stream, or the Owner. */
export function canTickStep(ctx) {
  const mode = actionEditMode(ctx);
  return mode === 'full' || mode === 'pic';
}

/**
 * Task panel controls (rules taskUpdateWith): Owner / v1 / PM / Deputy / Sub-PM
 * of the task: all. PIC while Planned / InProgress / Submitted: health,
 * references, resolve a blocker. Contributor: resolve a blocker only.
 * addAction = a manager of the task (or Owner). comment = every project reader (D1, W3-B1).
 */
export function taskPanelCaps({ isOwner, isV2, roles, uid, taskId, status }) {
  const all = { health: true, refs: true, resolveBlocker: true, addAction: true, comment: true };
  if (isOwner || !isV2) return all;
  if (managerLevel(roles, taskId, uid)) return all;
  // W5: a Coordinator adds actions on any task; the task itself stays with its managers.
  const coord = isCoordinator(roles, uid);
  const info = roles?.tasks && hasOwn(roles.tasks, taskId) ? roles.tasks[taskId] : null;
  const open = ['Planned', 'InProgress', 'Submitted'].includes(status || 'Planned');
  if (uid && info?.picUid === uid && open) return { health: true, refs: true, resolveBlocker: true, addAction: coord, comment: true };
  const contrib = !!uid && Array.isArray(info?.contributorUids) && info.contributorUids.includes(uid);
  return { health: false, refs: false, resolveBlocker: contrib, addAction: coord, comment: true };
}

/** W3-D3 (P6): why a drop is refused (null when canDropMove allows it). */
export function dropRefusalReason(ctx) {
  if (canDropMove(ctx)) return null;
  const { roles, uid, kind, sourcePgId, targetPgId, targetWsId, taskStart, taskEnd } = ctx;
  if (kind === 'ws') return 'Only the Owner moves work streams.';
  if (sourcePgId !== targetPgId) return 'Tasks can only move within your own program.';
  if (!isPmOf(roles, sourcePgId, uid)) return 'Only the PM or Deputy of this program moves tasks.';
  if (!datesWithinWs(taskStart, taskEnd, roles?.workstreams?.[targetWsId])) return "The task's dates are outside that work stream's dates.";
  return 'Only the PM or Deputy of this program moves tasks.';
}

export const OWNER_DRAG_HINT = 'Drag tasks between work streams · Drag work streams between programs';
/** W3-D3 (P6): the Outline drag hint for this person, or null (no drag). */
export function dragHint({ isOwner, isV2, roles, uid }) {
  if (isOwner || !isV2) return OWNER_DRAG_HINT;
  const pm = Object.keys(roles?.programs || {}).some((p) => isPmOf(roles, p, uid));
  return pm ? 'Drag tasks between work streams in your programs' : null;
}
