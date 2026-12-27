/**
 * Phase 0 Payload-First Security TDD Suite for LakshyaStudy Firestore Rules.
 * Verifies all 12 "Dirty Dozen" adversarial payloads are rejected and legitimate
 * owner operations succeed when executed against the Firebase Rules Emulator.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actor: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated profile read',
    operation: 'get',
    path: '/users/uid_alice',
    actor: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email user creation',
    operation: 'create',
    path: '/users/uid_alice',
    actor: { uid: 'uid_alice', email_verified: false },
    payload: {
      uid: 'uid_alice',
      name: 'Alice',
      targetExam: 'UPSC CSE',
      language: 'hi',
      theme: 'light',
      remindersEnabled: false,
      unlockedBadges: {},
      savedYtMusicPresets: [],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-user profile read',
    operation: 'get',
    path: '/users/uid_alice',
    actor: { uid: 'uid_bob', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Blanket users collection list',
    operation: 'list',
    path: '/users',
    actor: { uid: 'uid_alice', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Identity spoofing via ownerId mismatch',
    operation: 'create',
    path: '/users/uid_alice/notes/note_1',
    actor: { uid: 'uid_alice', email_verified: true },
    payload: {
      ownerId: 'uid_bob',
      id: 'note_1',
      title: 'Spoofed',
      content: 'Body',
      subject: 'math',
      source: 'personal',
      attachments: [],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow field privilege escalation (isAdmin)',
    operation: 'create',
    path: '/users/uid_alice',
    actor: { uid: 'uid_alice', email_verified: true },
    payload: {
      uid: 'uid_alice',
      name: 'Alice',
      targetExam: 'JEE',
      language: 'en',
      theme: 'dark',
      remindersEnabled: true,
      unlockedBadges: {},
      savedYtMusicPresets: [],
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Orphaned subcollection write without parent user document',
    operation: 'create',
    path: '/users/uid_orphan/notes/note_1',
    actor: { uid: 'uid_orphan', email_verified: true },
    payload: {
      ownerId: 'uid_orphan',
      id: 'note_1',
      title: 'Orphan Note',
      content: 'Body',
      subject: 'science',
      source: 'personal',
      attachments: [],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Document ID poisoning with invalid characters',
    operation: 'create',
    path: '/users/uid_alice/notes/bad..id$space',
    actor: { uid: 'uid_alice', email_verified: true },
    payload: {
      ownerId: 'uid_alice',
      id: 'bad..id$space',
      title: 'Bad ID',
      content: 'Body',
      subject: 'math',
      source: 'personal',
      attachments: [],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client-forged createdAt timestamp',
    operation: 'create',
    path: '/users/uid_alice/notes/note_2',
    actor: { uid: 'uid_alice', email_verified: true },
    payload: {
      ownerId: 'uid_alice',
      id: 'note_2',
      title: 'Forged Time',
      content: 'Body',
      subject: 'math',
      source: 'personal',
      attachments: [],
      createdAt: '2020-01-01T00:00:00.000Z',
      updatedAt: '2020-01-01T00:00:00.000Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable ownerId mutation on update',
    operation: 'update',
    path: '/users/uid_alice/notes/note_1',
    actor: { uid: 'uid_alice', email_verified: true },
    payload: {
      ownerId: 'uid_bob',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value poisoning with oversized title (> 240 chars)',
    operation: 'update',
    path: '/users/uid_alice/notes/note_1',
    actor: { uid: 'uid_alice', email_verified: true },
    payload: {
      title: 'A'.repeat(300),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cross-user subcollection list scrape',
    operation: 'list',
    path: '/users/uid_bob/notes',
    actor: { uid: 'uid_alice', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];
