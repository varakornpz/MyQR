# Database review

Reviewed the initial Prisma design before migration, then checked PostgreSQL after
applying the versioned migrations. The AppSettings addition is an additive migration;
the first two applied migrations were not edited afterward.

## Model

- User: namespaced Access issuer+subject is unique; email is a verified attribute, not the identity key.
- QrCode: random 144-bit public slug, creator, content kind, expiry and enabled state.
- Asset: creator, separate staging/final keys, declared media metadata, pending/ready state.
- OpenEvent: anonymized visitor hash, QR, time window, timestamp.
- RateLimit: atomic counters stored in PostgreSQL, safe across multiple app processes.
- AppSettings: one seeded record, bounded values, version, editor and timestamp.

## Integrity

Native UUID keys and `TIMESTAMPTZ(3)` timestamps. Foreign keys reject missing creators,
assets, or QR records. Composite `(assetId, ownerId)` FK prevents using another user's
asset, even if application validation is bypassed. SQL CHECK constraints enforce
content shape (link vs media), valid slug/title, positive file size, media allowlist,
nonnegative event windows, positive counters, and bounded singleton app settings.
Prisma does not model CHECK constraints; they are maintained in SQL migrations.

Unique `(qrId, visitorHash, window)` plus `createMany(skipDuplicates)` deduplicates
simultaneous open requests in the database. Settings updates use an atomic version
condition, avoiding lost updates between browser tabs.

## Indexes and access patterns

- User subject and QR slug: unique lookup indexes.
- QrCode `(ownerId, createdAt)`: creator list and pagination.
- QrCode `(assetId, ownerId)`: composite FK lookup.
- Asset `(ownerId, createdAt)`: creator-owned assets.
- OpenEvent `(qrId, createdAt)`: totals and bounded daily statistics.
- RateLimit `expiresAt`: cleanup of expired buckets.
- AppSettings `updatedById`: editor relation.

Title substring search currently uses ILIKE and is suitable for a small library.
Consider `pg_trgm` after measuring large-library search queries. Do not add indexes
without checking real query plans. Future production index changes should consider
concurrent creation and cannot rewrite already applied migrations.

## Permissions and retention

The runtime role `qr` is not a superuser and cannot create databases/roles. Production
DB has no host port; development binds only loopback. Creator authorization and the
fixed owner email are enforced in backend handlers, with separate API tests.

Open history and final SeaweedFS media are retained; no destructive cleanup policy was
assumed. Daily maintenance removes expired rate-limit rows. R2 removes abandoned `uploads/` after one day and orphaned `sealed/` after seven; SeaweedFS removes per-attempt `transfers/` after one day. PostgreSQL backups and SeaweedFS data backups are separate.

## Evidence to rerun

`prisma migrate status` reports all migrations applied. `prisma migrate diff
--from-config-datasource --to-schema prisma/schema.prisma --exit-code` checks drift.
The local integration suite checks actual FK/CHECK enforcement, concurrent counting,
creator isolation, and `pg_roles` privileges. Live Cloudflare Access validation remains a
separate configuration-dependent step documented in README.

## Hybrid queue migration review

Migration 004 is additive and preserves existing READY media. Existing assets retain
`uploadStore=SEAWEEDFS`; new uploads explicitly use R2. AssetTransfer has one row per
asset via a UUID primary/FK with cascade deletion. CHECKs constrain attempt count,
provider, SHA-256 format and coherent lease state. State/availableAt and state/leaseUntil
indexes support claims; network I/O never holds an open SQL transaction. Atomic
SKIP LOCKED claims and a lease token fence prevent duplicate ownership/late DB commits.
A stale worker may only publish the same immutable sealed version; no browser can
rewrite this key. READY commits before R2 deletion; retries distinguish cleanup using
asset readiness. Tests cover concurrent enqueue/claim, expired lease recovery,
source-precondition failure, SHA-256 verification and cleanup failure recovery.

Migration 005 aligns the transfer FK on-update behavior with Prisma and requires both lease fields to be null outside RUNNING. Live schema diff reports no difference after all five migrations.
