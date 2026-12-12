# Security Specification — AlphaTrace 100x Firestore Architecture

## 1. Data Invariants

1. **Default-Deny Catch-All**: Every path not explicitly matched is unconditionally denied (`allow read, write: if false;`).
2. **Verified Identity**: All reads and writes require `request.auth != null` and `request.auth.token.email_verified == true`.
3. **Strict Owner Isolation & PII Protection**: No email or raw seed phrase/private key is ever stored in Firestore. Only the derived public wallet address (`connectedWalletAddress`) is stored in `/users/{userId}`, and only when `request.auth.uid == userId`.
4. **Master Gate Relational Sync**: Every document in `/users/{userId}/trades/{tradeId}` requires that the parent `/users/{userId}` document exists (`exists(/databases/$(database)/documents/users/$(userId))`) and that `request.auth.uid == userId` and `incoming().uid == userId`.
5. **Anti-Update-Gap & Strict Schema Validation**: Every `create` and `update` call invokes `isValidUserProfile(incoming())` or `isValidAutoTradeOrder(incoming())` with strict `.keys().hasAll(...)`, `.keys().hasOnly(...)`, type checks, string `.size()` bounds, and numeric bounds.
6. **Temporal & Immortal Fields**: `createdAt` and `uid` are strictly immutable on update (`incoming().createdAt == existing().createdAt && incoming().uid == existing().uid`). `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
7. **Terminal State Locking**: Once an `AutoTradeOrder` reaches `status == 'CLOSED'`, no subsequent updates are permitted (`existing().status != 'CLOSED'`).

## 2. The "Dirty Dozen" Payloads

1. **Unauthenticated Write**: Creating `/users/user_1` with `auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Creating `/users/user_1` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Cross-User Profile Read**: User `user_2` reading `/users/user_1` -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Create**: User `user_1` creating `/users/user_1` with `uid: "user_2"` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: Updating `/users/user_1` with an extra field `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Denial-of-Wallet String Overflow**: Creating `/users/user_1` with `displayName` of 5,000 characters -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Creating `/users/user_1/trades/bad$id!@#` -> `PERMISSION_DENIED`.
8. **Orphaned Trade Subcollection Write**: Creating `/users/user_1/trades/trade_1` when `/users/user_1` does not exist -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Creating `/users/user_1` with a past/future `createdAt` != `request.time` -> `PERMISSION_DENIED`.
10. **Immortal Field Mutation**: Updating `/users/user_1` and changing `createdAt` or `uid` -> `PERMISSION_DENIED`.
11. **Terminal State Re-opening**: Updating `/users/user_1/trades/trade_1` when `existing().status == 'CLOSED'` -> `PERMISSION_DENIED`.
12. **Value Poisoning on Update**: Updating `aiAutoTradeEnabled` on `/users/user_1` with a string `"yes"` instead of a boolean -> `PERMISSION_DENIED`.
