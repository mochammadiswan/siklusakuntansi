# Security Specification — Siklus Akuntansi RBAC & Firestore Rules

## 1. Data Invariants
1. **Default-Deny Baseline**: Any unauthenticated or non-password/non-verified request is denied across all user, admin, period, and journal collections.
2. **One-Time Atomic Admin Bootstrap**: `/system/bootstrap` can only be created once alongside `admins/{uid}` and `users/{uid}` in an atomic batch; subsequent creation or modification is strictly denied.
3. **No Self-Assigned Privilege Escalation**: A non-admin user creating their own `users/{userId}` profile after bootstrap MUST set `role == 'manajer'` (read-only tier). Users cannot update their own `role` field or write to `admins/{userId}`.
4. **PII Isolation**: User login email identifier is isolated in `users/{userId}/private/{docId}` (`docId == 'contact'`), readable and writable strictly by `isOwner(userId)` or `isAdmin()`.
5. **Tiered Accounting Access**:
   - `admin` (Kepala Akuntansi): Full CRUD on `periods`, `entries`, `users` roles, and `admins`.
   - `akuntan` (Staf Akuntansi): Read `periods`, update `accounts` (COA) on active periods, CRUD on `entries` (Kas Masuk, Kas Keluar, Jurnal Umum, Penyesuaian) for active periods; cannot close/delete periods or modify roles.
   - `manajer` (Manajer / Auditor): Read-only (`get`, `list`) on `periods` and `entries`.
6. **Terminal State Locking**: Once a `periods/{periodId}` document transitions to `status == 'ditutup'`, non-admin users (`akuntan`, `manajer`) cannot update the period or create/update/delete its child `entries`.
7. **Master Gate & Immutability**: Every `entries/{entryId}` operation verifies the parent `periods/{periodId}` exists via `get()`. Immutable fields (`ownerId`, `createdAt`, `uid`, `username`, `periodId`, `authorId`) cannot be altered after creation. Timestamps (`createdAt`, `updatedAt`) MUST equal `request.time`.
8. **Singleton Company Profile Integrity**: `/companyProfiles/default` is readable strictly by authorized members (`admin`, `akuntan`, `manajer`) via `get` (`list` is denied), writable strictly by `admin` or `akuntan` with full schema validation (`isValidCompanyProfile`), immutable `createdAt`, and `updatedBy == request.auth.uid`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unverified Email Spoof**: Password-provider user with `email: 'mochammadiswan@gmail.com'` (`email_verified: false`) tries to impersonate bootstrapped admin on `periods/p1`.
2. **Duplicate Bootstrap Claim**: Attacker attempts to overwrite or recreate `/system/bootstrap` after initial admin claim.
3. **Self-Role Escalation on Create**: Regular user creates `users/{uid}` with `role: 'admin'` after bootstrap exists.
4. **Self-Role Escalation on Update**: Regular user updates `users/{uid}` changing `role` from `'manajer'` to `'akuntan'`.
5. **Shadow Ghost Field**: Accountant creates `entries/e1` or updates `companyProfiles/default` with an extra undeclared field `isApproved: true`.
6. **PII Blanket Read**: User A (`manajer`) attempts `get` on `users/userB/private/contact`.
7. **Unauthorized List Scraping**: Unregistered user (no `users/{uid}` doc) attempts `list` on `periods` or `companyProfiles`.
8. **Manager Write Attempt**: User with `role: 'manajer'` tries to create `periods/p1/entries/e1` or update `companyProfiles/default`.
9. **Resource Exhaustion / ID Poisoning**: Accountant attempts to create `entries/` with invalid characters (`$bad!id`) or non-singleton `companyProfiles/other`.
10. **Terminal State Bypass**: Accountant tries to add an entry to a period whose `status` is `'ditutup'`.
11. **Orphaned Subcollection Write**: Accountant tries to create `periods/nonexistent_period/entries/e1`.
12. **Client Timestamp & Author Forgery**: Accountant creates an entry or saves `companyProfiles/default` with past `createdAt` or spoofed `authorId`/`updatedBy`.
