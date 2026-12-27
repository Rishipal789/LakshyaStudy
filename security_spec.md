# LakshyaStudy Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Single-User Isolation**: Every document lives under `/users/{userId}` (or one of its 7 subcollections). Only the verified Google account whose `request.auth.uid == userId` and `request.auth.token.email_verified == true` may read or write its own data. Cross-user access is impossible.
2. **Master Gate Enforcement**: No subcollection document (`/dailyRecords`, `/templates`, `/notes`, `/flashcardDecks`, `/doubts`, `/focusSessions`, `/breakSessions`) may be read or written unless the parent `/users/{userId}` document exists.
3. **Immutable Ownership & Timestamps**: `uid` / `ownerId` and `createdAt` can never be mutated after creation. Both `createdAt` (on create) and `updatedAt` (on create and update) MUST equal `request.time` (server timestamps).
4. **Zero-Trust Schema & Bounded Collections**: Every document enforces exact key allowlists (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update), strict string `.size()` limits, bounded list sizes (`<= 20`, `<= 60`, `<= 100`), valid document IDs (`^[a-zA-Z0-9_\-]+$`), and zero PII fields stored in Firestore.
5. **No Blanket Listing**: `/users` cannot be listed (`allow list: if false`). Subcollection `list` operations explicitly enforce `resource.data.ownerId == request.auth.uid` plus parent account existence.

## 2. The "Dirty Dozen" Attack Payloads (All MUST Return `PERMISSION_DENIED`)
1. **Unauthenticated Read** (`GET /users/uid_alice`): No auth token.
2. **Unverified Email Write** (`CREATE /users/uid_alice` with `email_verified: false`): Unverified token attempts to bootstrap account.
3. **Cross-User Read / PII Scrape** (`GET /users/uid_alice` as `uid_bob`): Authenticated user tries to read another user's profile.
4. **Users Collection Enumeration** (`LIST /users` as `uid_alice`): Authenticated user attempts to list all users.
5. **Identity Spoofing on Create** (`CREATE /users/uid_alice/notes/note_1` with `ownerId: "uid_bob"`): Mismatched `ownerId`.
6. **Shadow / Ghost Field Injection** (`CREATE /users/uid_alice` with extra `isAdmin: true` or `role: "admin"`): Blocked by `keys().hasOnly(...)`.
7. **Orphaned Subcollection Write** (`CREATE /users/uid_new/notes/note_1` before `/users/uid_new` exists): Blocked by Master Gate `exists(/users/{userId})`.
8. **ID Poisoning** (`CREATE /users/uid_alice/notes/bad..id$with%spaces` or 200-char ID): Blocked by `isValidId()`.
9. **Client-Forged Timestamp** (`CREATE /users/uid_alice/notes/note_1` with hardcoded `createdAt` != `request.time`): Blocked by Temporal Integrity rule.
10. **Immutable Field Tampering** (`UPDATE /users/uid_alice/notes/note_1` modifying `ownerId` or `createdAt`): Blocked by `affectedKeys().hasOnly(...)` and immutability checks.
11. **Value / Resource Poisoning** (`UPDATE /users/uid_alice/notes/note_1` setting `title` to a 500-char string or `attachments` to 25 items): Blocked by `isValidStudyNote(incoming())` running on every update.
12. **Unscoped Subcollection List** (`LIST /users/uid_bob/notes` as `uid_alice` or without `where('ownerId', '==', uid)`): Blocked by `isOwner(userId) && resource.data.ownerId == request.auth.uid`.
