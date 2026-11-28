# Security Specification & Payload-First TDD (Phase 0)

## 1. Data Invariants
1. **User Isolation & PII Protection**: A `/users/{userId}` document (which contains `email`) is readable and writable exclusively by `request.auth.uid == userId` when `request.auth.token.email_verified == true`.
2. **Relational Ownership**: Every `/users/{userId}/playlists/{playlistId}`, `/users/{userId}/customLyrics/{trackId}`, and `/users/{userId}/activityLogs/{logId}` must belong to an existing `/users/{userId}` document (`exists(...)` on create/update) and `ownerId` must equal `request.auth.uid` and remain immutable.
3. **Verified Share Room Hosting**: Only verified non-anonymous Google users (`request.auth.token.email_verified == true`) can create `/shareRooms/{roomId}`, with `hostId == request.auth.uid`. Non-host participants may only update `queue`, `reactions`, and `updatedAt` while `isActive == true`.
4. **Master Gate on Subcollections**: `/shareRooms/{roomId}/messages/{messageId}` requires the parent `shareRooms/{roomId}` document to exist and have `isActive == true`, and `senderId == request.auth.uid`.
5. **Temporal Integrity & Path Hardening**: All `createdAt` / `updatedAt` timestamps must equal `request.time`; `createdAt` is immutable on update; all document IDs match `^[a-zA-Z0-9_\\-]+$` and are `<= 128` chars.
6. **Bounded Arrays & Strict Keys**: Every write passes `isValid[Entity]()` enforcing `keys().hasAll(...)`, `keys().hasOnly(...)`, type checks, string `.size()` bounds, and list `.size()` bounds.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Unauthenticated Write**: Creating `/users/alice` with `request.auth == null`.
2. **Unverified Email Spoof**: Creating `/shareRooms/room1` with `request.auth.token.email_verified == false`.
3. **Identity Spoofing on User Profile**: Creating `/users/bob` while signed in as `alice` (`ownerId: 'bob'`).
4. **Cross-User PII Read**: Calling `get` on `/users/bob` while signed in as `alice`.
5. **Shadow Field Injection**: Updating `/users/alice` with an unexpected ghost key `isAdmin: true`.
6. **Client Timestamp Forgery**: Creating `/users/alice/playlists/pl1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
7. **Immutable `ownerId` / `hostId` Hijack**: Updating `/shareRooms/room1` as a participant attempting to change `hostId` to themselves.
8. **Non-Host Playback Hijack**: Updating `isPlaying` or `currentTrackId` on `/shareRooms/room1` when `request.auth.uid != existing().hostId`.
9. **ID Poisoning**: Creating `/users/alice/playlists/${'x'.repeat(200)}` or `/users/alice/playlists/bad$id`.
10. **Unbounded Array / Payload Exhaustion**: Writing `trackIds` with `250` items (`> 200` limit) or `title` with `500` chars (`> 100` limit).
11. **Terminal State Violation (Inactive Room)**: Posting a message to `/shareRooms/closedRoom/messages/m1` where `isActive == false`, or mutating queue on an inactive room.
12. **Blanket List Query Scraping**: Listing `/users/alice/playlists` without `ownerId == request.auth.uid` constraint or listing `/shareRooms` without `isActive == true`.
