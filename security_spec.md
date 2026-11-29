# Smart Stay Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Default Deny**: Every unmatched path is denied (`allow read, write: if false`).
2. **Verified Identity**: All mutations and protected reads require `request.auth != null && request.auth.token.email_verified == true`.
3. **No Self-Assigned Privileges**: Users creating `/users/{userId}` can only assign `role == 'resident'` (unless `isAdmin()`), and can never mutate `role` on update.
4. **PII Isolation (Split Collection)**: Email and phone live exclusively under `/users/{userId}/private/info` and can only be read or written by the owning user (`request.auth.uid == userId`) or an Admin (`isAdmin()`).
5. **Immutable Ownership & Temporal Integrity**: `ownerUid` / `authorUid` must match `request.auth.uid` on create and remain immutable on update; `createdAt` must equal `request.time` on create and remain immutable; `updatedAt` must equal `request.time` on both create and update.
6. **Terminal State Locking**: Once a `GuestPass` reaches `used` or `revoked`, or a `SocietyComplaint` reaches `resolved`, non-admin users cannot revert or modify it.
7. **Scoped List Queries**: Every `allow list` evaluates `resource.data` (`ownerUid == request.auth.uid || isAdmin()`, or `visibility == 'society'` on `/societyNotices`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: Read `/guestPasses/pass1` with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Write `/societyNotices/n1` with `email: 'gvatsal25@gmail.com'` and `email_verified: false` -> `PERMISSION_DENIED`.
3. **Self-Role Escalation (Create)**: Create `/users/{uid}` with `role: 'admin'` by non-admin -> `PERMISSION_DENIED`.
4. **Self-Role Escalation (Update)**: Update `/users/{uid}` changing `role` from `'resident'` to `'admin'` -> `PERMISSION_DENIED`.
5. **PII Cross-User Read**: User A reads `/users/userB/private/info` -> `PERMISSION_DENIED`.
6. **Shadow Field Injection**: Create `/guestPasses/p1` with extra ghost field `isVip: true` -> `PERMISSION_DENIED` (`keys().hasOnly(...)`).
7. **Identity Spoofing**: Create `/guestPasses/p1` with `ownerUid: 'otherUser'` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Create `/guestPasses/invalid$id!` or a 200-char ID -> `PERMISSION_DENIED` (`isValidId`).
9. **Client Timestamp Tampering**: Create `/guestPasses/p1` with `createdAt` in the past instead of `request.time` -> `PERMISSION_DENIED`.
10. **Terminal State Bypass**: Non-admin updates a `used` `GuestPass` back to `active` -> `PERMISSION_DENIED`.
11. **Value Poisoning**: Update `/guestPasses/p1` setting `code` or `flatNumber` to invalid format or > maxLength -> `PERMISSION_DENIED`.
12. **Unauthorized Query Scraping**: Non-admin lists `/guestPasses` without `where('ownerUid', '==', uid)` -> `PERMISSION_DENIED`.
