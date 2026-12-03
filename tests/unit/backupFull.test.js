import { describe, it, expect } from 'vitest';
import { buildBackup, withoutSecrets, projectAccessOf, backupReadEstimate, BACKUP_FORMAT } from '../../src/backupFull.js';

// Ops wave 1 D (review 03/12 R2).
describe('buildBackup', () => {
  const extras = {
    workspace: { workspaceOwner: 'hod@smartosc.com', ownerUids: ['u1'], config: { adhocLists: { depts: ['AF'] }, chatWebhookUrl: 'https://x' }, googleChatWebhook: 'https://y' },
    members: [{ id: 'u1', data: { email: 'hod@smartosc.com' } }],
    invites: [{ id: 'a@smartosc.com', data: { email: 'a@smartosc.com' } }],
    projectDocs: [{ id: 'p1', data: { name: 'CRP', memberUids: ['u1'], visibility: 'restricted', programMeta: { g: {} }, kind: 'change', year: 2026, googleChatWebhook: 'https://z', rev: 3 } }],
    keyResults: [{ id: 'kr1', data: { name: 'KR' }, split: { shares: { u1: 1 } } }],
    creditYears: [{ id: '2026', data: { status: 'closed' }, people: [{ id: 'u1', data: { cp: 3 } }], projects: [] }],
  };
  const b = buildBackup({
    meta: { projectIds: ['p1'] }, projects: { p1: { name: 'CRP', googleChatWebhook: 'https://z' } }, activity: { p1: [{ id: 'e1' }] }, extras, createdAt: '2026-12-03T10:00:00Z',
  });

  it('BK-1 keeps the format 1 sections restore reads, adds format 2 sections', () => {
    expect(b.format).toBe(BACKUP_FORMAT);
    expect(Object.keys(b)).toEqual(['format', 'createdAt', 'meta', 'projects', 'activity', 'workspace', 'directory', 'projectsAccess', 'keyResults', 'creditYears']);
    expect(b.activity.p1).toEqual([{ id: 'e1' }]);
    expect(b.directory.members).toHaveLength(1);
    expect(b.keyResults[0].split).toEqual({ shares: { u1: 1 } });
    expect(b.creditYears[0].people[0].data.cp).toBe(3);
  });

  it('BK-2 no webhook anywhere in the file', () => {
    expect(JSON.stringify(b)).not.toMatch(/webhook/i);
    expect(b.workspace.config.adhocLists).toEqual({ depts: ['AF'] });
  });

  it('BK-3 project access picks the access fields only', () => {
    expect(b.projectsAccess.p1).toEqual({ name: 'CRP', memberUids: ['u1'], visibility: 'restricted', programMeta: { g: {} }, kind: 'change', year: 2026 });
    expect(projectAccessOf(null)).toEqual({});
  });

  it('BK-4 helpers: arrays and non-objects pass through; estimate adds up', () => {
    expect(withoutSecrets([{ a: 1, webhook: 2 }, 'x'])).toEqual([{ a: 1 }, 'x']);
    expect(withoutSecrets(null)).toBeNull();
    expect(buildBackup({ meta: {}, projects: {}, createdAt: 't' }).workspace).toBeNull();
    expect(backupReadEstimate({ projectCount: 8, activityCount: 1200, extraDocs: 40 })).toBe(1256);
  });
});
