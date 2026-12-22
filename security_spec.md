# Security Specification — MediAdmin AI Firestore Rules

## 1. Data Invariants
1. **Default Deny**: No read or write is permitted outside explicitly declared collection rules.
2. **Verified Identity**: All authenticated mutations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Zero-Trust RBAC**: Role checks read from `/users/{request.auth.uid}` or `/admins/{request.auth.uid}` — never from untrusted client claims. The bootstrapped admin email (`rasheedsyed35370@gmail.com`) is only honored when `email_verified == true`.
4. **PII Isolation**: `/users/{userId}` documents (containing staff email) can only be read by `isOwner(userId)` or `isAdmin()`.
5. **No Self-Privilege Escalation**: A non-admin user creating their own `/users/{uid}` profile may never assign `role == 'Administrator'` or alter `role` or `status` on update.
6. **Immutable Audit Logs**: `/auditLogs/{logId}` supports `create` by authorized staff only (`actorUid == request.auth.uid`) and forbids `update` and `delete`. Read/list is restricted to `isAdmin()`.
7. **Strict Validation Blueprints**: Every `create` and `update` calls a standalone `isValid[Entity](incoming())` helper enforcing allowed keys (`hasOnly`/`hasAll`), exact types, numeric bounds, enum membership, and string `.size()` limits mirrored verbatim from `firebase-blueprint.json`.
8. **Path Variable Hardening**: Every single-document `get`, `create`, `update`, and `delete` checks `isValidId(docId)`.
9. **Conversation Isolation**: `/aiConversations/{conversationId}` reads/lists/updates are restricted strictly to `resource.data.userId == request.auth.uid || isAdmin()`.
10. **Human-in-the-Loop Protection**: Only `isAdmin()` can transition an `approvalRequests` document from `Pending` to `Approved`, `Rejected`, or `Needs Correction`.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Unauthenticated Patient Read**: `GET /patients/P1001` with `auth = null` -> `PERMISSION_DENIED`.
2. **Unverified Admin Email Spoof**: `GET /auditLogs/L1` with `email = "rasheedsyed35370@gmail.com"`, `email_verified = false` -> `PERMISSION_DENIED`.
3. **Self-Assigned Admin Role**: `CREATE /users/u_evil` with `{ uid: "u_evil", role: "Administrator", ... }` -> `PERMISSION_DENIED`.
4. **Role Escalation Update**: `UPDATE /users/u_staff` changing `role` from `"Receptionist"` to `"Administrator"` by `u_staff` -> `PERMISSION_DENIED`.
5. **Shadow Ghost Field Injection**: `CREATE /patients/P9999` adding `{ isVerified: true }` -> `PERMISSION_DENIED`.
6. **ID Poisoning Attack**: `CREATE /patients/<1500 char string>` -> `PERMISSION_DENIED`.
7. **Cross-User PII Read**: `GET /users/other_uid` as non-admin `u_staff` -> `PERMISSION_DENIED`.
8. **Cross-User AI Conversation Read**: `GET /aiConversations/conv_other` where `userId != auth.uid` as non-admin -> `PERMISSION_DENIED`.
9. **Audit Log Tampering**: `UPDATE /auditLogs/log_1` or `DELETE /auditLogs/log_1` by any user -> `PERMISSION_DENIED`.
10. **Unauthorized Approval Resolution**: `UPDATE /approvalRequests/AR1` to `status: "Approved"` by `Receptionist` -> `PERMISSION_DENIED`.
11. **Doctor Writing Billing Invoice**: `CREATE /bills/B99` by `Doctor` role -> `PERMISSION_DENIED`.
12. **Value Poisoning on Update**: `UPDATE /appointments/A1` setting `notes` to a 5000-character string -> `PERMISSION_DENIED`.
