# Vartha Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}` and its subcollections (`lessons`, `vocabulary`) is strictly private to the verified Firebase Auth user whose `uid == userId`.
2. **No Shadow Fields**: Creates enforce both `keys().hasAll(...)` and `keys().hasOnly(...)` matching `firebase-blueprint.json`.
3. **Immutable Ownership & Creation Time**: `uid` / `ownerId` and `createdAt` can never be changed on update.
4. **Temporal Integrity**: `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
5. **Bounded Resources**: Every string and integer field enforces strict size/range limits and regex guards on IDs (`^[a-zA-Z0-9_\-]+$`).
6. **Verified Identity**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.
7. **PII Isolation**: `/users/{userId}` holds `email` and forbids `list` queries; only the owner can `get`, `create`, or `update` their own profile.
8. **Parent Existence Gate**: Creating a lesson or vocabulary item requires the parent `/users/{userId}` profile document to exist.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Create `/users/u1/lessons/l1` with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Create `/users/u1` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Cross-User Profile Read (PII Leak)**: User `u2` calls `get` on `/users/u1` -> `PERMISSION_DENIED`.
4. **Blanket User List**: User `u1` calls `list` on `/users` -> `PERMISSION_DENIED`.
5. **Identity Spoofing on Lesson Create**: User `u1` creates `/users/u1/lessons/l1` with `ownerId: "u2"` -> `PERMISSION_DENIED`.
6. **Shadow Field Injection**: User `u1` creates `/users/u1/vocabulary/w1` with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
7. **Oversized ID Poisoning**: User `u1` creates `/users/u1/lessons/<200-char-id>` -> `PERMISSION_DENIED`.
8. **Invalid Category Enum**: User `u1` creates lesson with `category: "SportsHack"` -> `PERMISSION_DENIED`.
9. **Value Poisoning on Update**: User `u1` updates `readMinutes` to `9999` or string `"five"` -> `PERMISSION_DENIED`.
10. **Client-Forged Timestamp**: User `u1` creates lesson with `createdAt: Timestamp(2020-01-01)` -> `PERMISSION_DENIED`.
11. **Mutating Immutable ownerId / createdAt**: User `u1` updates `ownerId` or `createdAt` on an existing lesson -> `PERMISSION_DENIED`.
12. **Orphaned Subcollection Record**: User `u1` creates `/users/u1/lessons/l1` before `/users/u1` exists -> `PERMISSION_DENIED`.
