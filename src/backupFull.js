// Ops wave 1 D (review 03/12 R2): Backup JSON format 2 = the v1 sections (meta, projects,
// activity) every restore path reads today, plus what a restore of the workspace needs and
// the old file lacked: directory, workspace doc, per-project access, Key Results, credit
// year snapshots. Secrets never leave: project webhooks (backupStrip) and any workspace key
// that names a webhook.
import { stripSecretsFromProjects } from './backupStrip.js';

export const BACKUP_FORMAT = 2;
const SECRET_KEY = /webhook/i;
const ACCESS_KEYS = ['name', 'schemaVersion', 'memberUids', 'memberIds', 'visibility', 'coordinatorUids', 'ownerUids', 'programMeta', 'kind', 'year', 'lifecycle', 'archivedAt', 'archivedBy', 'deletedAt'];

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Drops every key naming a webhook, at any depth of plain objects.
export function withoutSecrets(v) {
  if (Array.isArray(v)) return v.map(withoutSecrets);
  if (!isObj(v)) return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) if (!SECRET_KEY.test(k)) out[k] = withoutSecrets(x);
  return out;
}

export function projectAccessOf(data) {
  const out = {};
  for (const k of ACCESS_KEYS) if (data && Object.prototype.hasOwnProperty.call(data, k)) out[k] = data[k];
  return out;
}

/**
 * meta, projects (App trees by pid), activity (entries by pid) = the format 1 sections;
 * extras = { workspace, members: [{id, data}], invites: [{id, data}], projectDocs: [{id, data}],
 *            keyResults: [{id, data, split}], creditYears: [{id, data, people: [{id, data}], projects: [{id, data}]}] }
 */
export function buildBackup({ meta, projects, activity, extras, createdAt }) {
  const x = extras || {};
  return {
    format: BACKUP_FORMAT,
    createdAt,
    meta: withoutSecrets(meta),
    projects: stripSecretsFromProjects(projects),
    activity: activity || {},
    workspace: withoutSecrets(x.workspace ?? null),
    directory: { members: x.members || [], invites: x.invites || [] },
    projectsAccess: Object.fromEntries((x.projectDocs || []).map((p) => [p.id, projectAccessOf(p.data)])),
    keyResults: x.keyResults || [],
    creditYears: x.creditYears || [],
  };
}

// Reads the backup costs (1 per document; a count query costs 1 per 1000 counted).
export function backupReadEstimate({ projectCount, activityCount, extraDocs = 0 }) {
  return projectCount * 2 + activityCount + extraDocs;
}
