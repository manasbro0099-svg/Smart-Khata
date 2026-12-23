# Smart Khata — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Verified Identity Gate**: Every read or write requires an authenticated user with `request.auth.token.email_verified == true`.
2. **Strict Family Isolation**: Financial records (`/families/{familyId}/transactions`, `/families/{familyId}/budgets`, `/families/{familyId}/members`, and `/families/{familyId}`) are accessible ONLY if `request.auth.uid` has a membership document at `/families/{familyId}/members/{request.auth.uid}`. Cross-family reads or writes are strictly impossible.
3. **RBAC Enforcement**:
   - `owner`: Full control over family settings, budgets, transactions, invite codes, email invites, and member role updates (`member` / `readonly`) or removals.
   - `member`: Read all family data; create transactions and budgets; update/delete only their own transactions (or toggle `settled` status on Udhar entries). Cannot change member roles, invite members, or modify family settings.
   - `readonly`: Strictly read-only access to family data. Any write to transactions, budgets, family settings, or invites is denied.
4. **No Self-Assigned Privileges**: A joining user cannot set `role: "owner"`. They can only join with the exact role assigned by an active `/inviteCodes/{code}` or a `pending` `/emailInvites/{inviteId}` matching their verified email.
5. **PII Isolation**: User email addresses are isolated to `/users/{userId}/private/info` (strictly owner-only) and `/emailInvites/{inviteId}` (strictly visible only to the family owner or the invited email address).
6. **Immutable Ownership & Temporal Integrity**: `createdAt`, `joinedAt`, `ownerId`, `familyId`, and `createdBy` are immutable after creation, and creation/update timestamps must equal `request.time`.
7. **Terminal State Locking on Invites**: Once an `/emailInvites/{inviteId}` transitions from `pending` to `accepted` or `revoked`, no further updates are permitted.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create `/families/fam_1` or `/families/fam_1/transactions/tx_1` -> `PERMISSION_DENIED`.
2. **Cross-Family Read**: Authenticated verified member of `fam_A` attempts `get` or `list` on `/families/fam_B/transactions` -> `PERMISSION_DENIED`.
3. **Read-Only Member Transaction Create**: Member with `role: "readonly"` attempts to create `/families/fam_1/transactions/tx_99` -> `PERMISSION_DENIED`.
4. **Read-Only Member Budget Update**: Member with `role: "readonly"` attempts to create or update `/families/fam_1/budgets/b_1` -> `PERMISSION_DENIED`.
5. **Privilege Escalation on Join**: User joining via an `inviteCode` (`defaultRole: "readonly"`) submits `{ role: "owner" }` in `/families/fam_1/members/{uid}` -> `PERMISSION_DENIED`.
6. **Shadow Field / Ghost Key Injection**: Member attempts to create a transaction with an extra undeclared field `{ ..., isAdminApproved: true }` -> `PERMISSION_DENIED`.
7. **Identity Spoofing**: Member `uid_A` creates a transaction setting `createdBy: "uid_B"` -> `PERMISSION_DENIED`.
8. **ID Poisoning / Resource Exhaustion**: User attempts to write a document with a 500-character invalid ID or a 5,000-character `note` -> `PERMISSION_DENIED`.
9. **Member Role Tampering**: Standard `member` attempts to update `/families/fam_1/members/{uid}` to `{ role: "owner" }` -> `PERMISSION_DENIED`.
10. **PII Blanket Read**: Authenticated user `uid_A` attempts `get` on `/users/uid_B/private/info` -> `PERMISSION_DENIED`.
11. **Email Invite Spoofing & Replay**: User `attacker@example.com` attempts to accept an invite addressed to `victim@example.com`, OR attempts to modify an already `accepted` invite -> `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: User attempts to create a transaction with a backdated `createdAt` not equal to `request.time` -> `PERMISSION_DENIED`.
