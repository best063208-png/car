# Firestore Security Specification

## 1. Data Invariants
1. Every document in `sharedBrochures/{shareId}` must have `shareId == {shareId}`, a valid `ownerUid` matching `request.auth.uid`, valid bounded string sizes, `brochureUrls` bounded to `<= 10` URLs, `quotePayload` containing `settingsSnapshot`, `stateSnapshot`, and `calcSnapshot` maps, NO PII (`customerPhone`, `customerEmail`, `address`) inside `stateSnapshot`, and server timestamps `createdAt == request.time`, `updatedAt == request.time`.
2. Every `list` query on `sharedBrochures` and `uploadedBrochures` must be authenticated and scoped by `resource.data.ownerUid == request.auth.uid`. Public customers can only `get` a single `sharedBrochures/{shareId}` document when given an unguessable valid `shareId`.
3. `ownerUid` and `createdAt` are immutable across updates.

## 2. Adversarial "Dirty Dozen" Payloads
1. Unauthenticated `create` on `sharedBrochures/s1` -> `PERMISSION_DENIED`.
2. Unverified email `create` on `sharedBrochures/s1` -> `PERMISSION_DENIED`.
3. Identity spoofing (`ownerUid != request.auth.uid`) -> `PERMISSION_DENIED`.
4. Path ID mismatch (`shareId != documentId`) -> `PERMISSION_DENIED`.
5. Oversized `shareId` (>128 chars) or invalid characters -> `PERMISSION_DENIED`.
6. Ghost/shadow field (`isAdmin: true`) on `create` or `update` -> `PERMISSION_DENIED`.
7. PII injection (`customerPhone` or `customerEmail` inside `quotePayload.stateSnapshot`) -> `PERMISSION_DENIED`.
8. Oversized `brochureUrls` list (>10 items) or non-string first item -> `PERMISSION_DENIED`.
9. Client-forged `createdAt` or `updatedAt` timestamp != `request.time` -> `PERMISSION_DENIED`.
10. Blanket `list` query on `sharedBrochures` without `ownerUid == request.auth.uid` filter -> `PERMISSION_DENIED`.
11. Cross-user `update` or `delete` on another advisor's document -> `PERMISSION_DENIED`.
12. Mutating immutable `ownerUid` or `createdAt` during `update` -> `PERMISSION_DENIED`.
