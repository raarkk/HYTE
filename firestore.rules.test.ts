/**
 * Dirty Dozen Security Rule Verification Harness (Phase 0 TDD)
 * Run against Firebase Rules Emulator to verify every adversarial payload returns PERMISSION_DENIED.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated user profile create',
    operation: 'create',
    path: '/users/alice',
    auth: null,
    payload: { ownerId: 'alice', displayName: 'Alice' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email creating ShareRoom',
    operation: 'create',
    path: '/shareRooms/room-1',
    auth: { uid: 'alice', email_verified: false },
    payload: { hostId: 'alice', roomName: 'Late Night', isActive: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity spoofing across user documents',
    operation: 'create',
    path: '/users/bob',
    auth: { uid: 'alice', email_verified: true },
    payload: { ownerId: 'bob', displayName: 'Bob' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Cross-user PII read',
    operation: 'get',
    path: '/users/bob',
    auth: { uid: 'alice', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow ghost field injection',
    operation: 'update',
    path: '/users/alice',
    auth: { uid: 'alice', email_verified: true },
    payload: { darkMode: true, isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Forged historical createdAt timestamp',
    operation: 'create',
    path: '/users/alice/playlists/pl-1',
    auth: { uid: 'alice', email_verified: true },
    payload: { ownerId: 'alice', title: 'Chill', type: 'Playlist', trackIds: [], createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'ShareRoom hostId hijack by participant',
    operation: 'update',
    path: '/shareRooms/room-1',
    auth: { uid: 'bob', email_verified: true },
    payload: { hostId: 'bob' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Non-host modifying playback track/play state',
    operation: 'update',
    path: '/shareRooms/room-1',
    auth: { uid: 'bob', email_verified: true },
    payload: { isPlaying: false, currentTrackId: 'sub-zero-resonance' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Path variable ID poisoning (>128 chars or bad regex)',
    operation: 'create',
    path: '/users/alice/playlists/invalid$id!with*chars',
    auth: { uid: 'alice', email_verified: true },
    payload: { ownerId: 'alice', title: 'Test', type: 'Playlist', trackIds: [] },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Oversized playlist title (>100 chars)',
    operation: 'create',
    path: '/users/alice/playlists/pl-big',
    auth: { uid: 'alice', email_verified: true },
    payload: { ownerId: 'alice', title: 'A'.repeat(200), type: 'Playlist', trackIds: [] },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Posting chat message to inactive ShareRoom',
    operation: 'create',
    path: '/shareRooms/closed-room/messages/msg-1',
    auth: { uid: 'alice', email_verified: true },
    payload: { roomId: 'closed-room', senderId: 'alice', senderName: 'Alice', text: 'Hi' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cross-user playlist list query scraping',
    operation: 'list',
    path: '/users/bob/playlists',
    auth: { uid: 'alice', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];
