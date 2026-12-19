# Security Specification — Twix Mining

## 1. Data Invariants
1. **User Identity Integrity**: A user document `/users/{userId}` can only be created when `request.auth.uid == userId`, with `uid == request.auth.uid`, initial `balance == 0`, `miningSpeed == 1`, `planId == 'free'`, `adFree == false`, and `banned == false`.
2. **PII Isolation**: User documents containing `email` and `mobile` are readable ONLY by the document owner (`isOwner(userId)`) or an admin (`isAdmin()`). Public referral resolution uses `/referralCodes/{code}` which stores only `code`, `ownerUid`, and `ownerName`.
3. **Sub-Collection Ownership**: `/users/{userId}/transactions/{txId}` and `/users/{userId}/referrals/{referredUid}` enforce parent document existence and restrict writes to validated actions (`Mining Claim`, `Boost Reward`, `Withdrawal`, `Plan Purchase`, or `isAdmin()`).
4. **Immutable Audit & Terminal State Locking**: Once a `WithdrawalRequest` or `PaymentProof` transitions away from `'Pending'` (`'Approved'` or `'Rejected'`), non-admin users cannot modify or delete it. Only `isAdmin()` can approve or reject withdrawals or manual payment proofs.
5. **Admin Secrets Isolation**: `/settings/adminCredentials` (containing SMTP passwords, Unity S2S secret, and BscScan API key) is readable and writable exclusively by `isAdmin()`.
6. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must match `request.time` via `serverTimestamp()`.
7. **Admin Backup Isolation & Master Gate**: `/adminBackups/{backupId}` and `/adminBackups/{backupId}/records/{recordId}` are readable and writable exclusively by verified `isAdmin()` owners with `ownerUid == request.auth.uid` and parent Master Gate validation.

## 2. Adversarial "Dirty Dozen" Payloads
1. **Self-Assigned Balance Minting on Signup**: Creating `/users/{uid}` with `balance: 999999` -> `PERMISSION_DENIED`.
2. **Self-Assigned Premium Plan on Signup**: Creating `/users/{uid}` with `planId: "whale"`, `miningSpeed: 50`, `adFree: true` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Profile**: Updating `/users/{uid}` with `{"fullName": "Alice", "isAdmin": true}` -> `PERMISSION_DENIED`.
4. **Cross-User PII Read**: Authenticated user A calling `get(/users/{userB})` -> `PERMISSION_DENIED`.
5. **Email Spoofing Admin Bypass**: Token with `email: "rahulputhukkattil06@gmail.com"` and `email_verified: false` attempting admin write -> `PERMISSION_DENIED`.
6. **Direct Withdrawal Self-Approval**: User creating `/withdrawals/{id}` with `status: "Approved"` -> `PERMISSION_DENIED`.
7. **Terminal State Replay**: User updating a `'Rejected'` withdrawal back to `'Pending'` -> `PERMISSION_DENIED`.
8. **ID Poisoning Attack**: Writing document ID exceeding 128 chars or containing `../` -> `PERMISSION_DENIED`.
9. **Blanket List Query Scraping**: Non-admin user calling `list` on `/users` or `/withdrawals` without `resource.data.userId == request.auth.uid` -> `PERMISSION_DENIED`.
10. **Non-Admin SMTP Secret Read**: Regular user calling `get(/settings/adminCredentials)` -> `PERMISSION_DENIED`.
11. **Unbounded Array Poisoning**: Updating `/plans/{id}` with 50 features or non-admin write -> `PERMISSION_DENIED`.
12. **Client Timestamp Backdating**: Creating a transaction with `createdAt` in the past (`!= request.time`) -> `PERMISSION_DENIED`.
13. **Non-Admin Backup Exfiltration**: Regular authenticated user reading or listing `/adminBackups/live/records` -> `PERMISSION_DENIED`.
