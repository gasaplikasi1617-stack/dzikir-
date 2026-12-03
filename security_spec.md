# Security Specification — Hidden Visitor Counter & Owner Analytics

## 1. Data Invariants
1. **Owner-Only Visibility**: Public visitors and non-owner authenticated users MUST NEVER be able to `get`, `list`, `update`, or `delete` any document in `/visit_events`, `/owner_settings`, or `/admins`.
2. **Verified Email Gate**: The bootstrapped owner check requires `request.auth != null && request.auth.token.email == 'bpjs390@gmail.com' && request.auth.token.email_verified == true` (or explicit verified owner UID in `/admins`).
3. **Write-Once Hit Integrity**: Public `create` on `/visit_events/{eventId}` is strictly constrained to valid `isValidId(eventId)`, exact allowed/required keys (`hasAll` + `hasOnly`), bounded string sizes, valid enums, integer `hour` in `[0, 23]`, and server timestamp `createdAt == request.time`.
4. **No PII Leakage**: `visit_events` never collects email addresses, full user-agent strings, IP addresses, or exact GPS coordinates.

## 2. Adversarial Payloads Blocked by Rules
1. Unauthenticated `get` or `list` on `/visit_events` -> DENIED (`isOwner()` required).
2. Non-owner Google account `list` on `/visit_events` -> DENIED.
3. Unverified email spoofing (`email: 'bpjs390@gmail.com'`, `email_verified: false`) -> DENIED.
4. Shadow field injection (`isAdmin: true` or extra property on `visit_events` create) -> DENIED (`keys().hasOnly`).
5. Backdated or future timestamp spoofing (`createdAt` != `request.time`) -> DENIED.
6. Oversized payload / ID poisoning (`eventId` > 128 chars or `path` > 120 chars) -> DENIED.
7. Updating an existing `visit_events` record by non-owner -> DENIED (`allow update: if false`).
8. Deleting `visit_events` by non-owner -> DENIED (`allow delete: if isOwner()`).
9. Modifying `/owner_settings/main` by non-owner -> DENIED.
10. Self-promoting into `/admins/{uid}` by non-owner -> DENIED.
11. Invalid enum value in `deviceType`, `osFamily`, or `appMode` -> DENIED.
12. Out-of-bounds `hour` (`-1` or `24`) or malformed `dateKey` -> DENIED.
