# my-qr

Self-hosted QR management for website links, private images, and videos.

Next.js App Router, React, TypeScript, Tailwind CSS, Video.js, Prisma ORM 7,
PostgreSQL 17, Cloudflare Access, and R2 upload staging and private SeaweedFS media storage. Bun is the
package manager and production container runtime; Node 22 is included for Next.js
and Prisma tooling compatibility. Dependencies are pinned in `bun.lock`.

## Local development

Requirements: Bun 1.3.14+, Node 22.12+, Docker Compose.

The project includes an ignored `.env.local` with generated local DB passwords
and a visitor-signing secret. SeaweedFS credentials are generated locally. The current ignored local env explicitly uses a separate SeaweedFS bucket to emulate R2; it is not connected to live Cloudflare R2. Access settings are intentionally empty.
For a new checkout:

```sh
cp .env.local.example .env.local
# Replace password/secret placeholders; use different random values.
# openssl rand -hex 24   (each DB password)
# openssl rand -hex 32   (VISITOR_SECRET and S3_SECRET_ACCESS_KEY, separately)
# openssl rand -hex 16   (S3_ACCESS_KEY_ID)
bun install --frozen-lockfile
bun run db:up
bun run db:generate
bun run db:migrate
bun run storage:up
bun run storage:setup
# Configure R2 and run bun run r2:setup (or the documented local emulator)
bun run worker # run in a separate terminal
bun run dev
```

Open `http://localhost:3000`. `next dev` binds to loopback only.
Local PostgreSQL binds to `127.0.0.1:54329`. Production Compose publishes **no DB port**.
Use `bun run db:migrate` for checked-in migrations; migration history must not be edited
after applying it. To author a new migration locally, use `bun run db:dev` with a
separate local shadow database/role that can create databases. The runtime `qr` role
intentionally has no `CREATEDB` privilege.

`DEV_AUTH_ENABLED=true` is honored only in development. It is ignored by production,
even if accidentally set. `DEV_USER_EMAIL` defaults to `developer@example.com`.
To preview the owner's Settings screen locally, set this to
`varakorn2324@gmail.com` and restart the dev server. This is a development simulation,
not a test of Cloudflare login. Production always verifies the Access JWT.

## Configuration

All connection credentials stay on the server. Never use `NEXT_PUBLIC_` for secrets.
`.env.local` is ignored by Git and excluded from Docker build context.

| Variable | Purpose |
| --- | --- |
| `APP_URL` | Admin origin, e.g. `https://qr.varakorn.net`. Used for CSRF checks. |
| `PUBLIC_URL` | Scanner origin, e.g. `https://qr.example.com`. Embedded in QR codes. |
| `DATABASE_URL` | Prisma connection. Local default points to loopback port 54329. |
| `POSTGRES_PASSWORD` | URL-safe password for the non-superuser `qr` role. 24+ letters/digits/`_`/`-`. Match the password in the local DATABASE_URL. |
| `POSTGRES_ADMIN_PASSWORD` | Different bootstrap administrator password. Not passed to the app container. |
| `VISITOR_SECRET` | Random 32+ character secret for anonymous visitor signatures and hashes. |
| `CF_ACCESS_TEAM` | Team name only, e.g. `my-team`, from `my-team.cloudflareaccess.com`. |
| `CF_ACCESS_AUD` | Audience tag of the admin Access application. Not a client secret. |
| `S3_ENDPOINT` | Browser-facing S3 origin, localhost for dev; HTTPS storage domain in production. |
| `S3_INTERNAL_ENDPOINT` | Server-side S3 origin; localhost for dev, overridden to the SeaweedFS container in Compose. |
| `S3_REGION` | `us-east-1`. |
| `S3_ACCESS_KEY_ID` | Random SeaweedFS access key; used by both app and storage. |
| `S3_SECRET_ACCESS_KEY` | Matching strong random secret. |
| `S3_BUCKET` | Private bucket name (`my-qr`). |
| `R2_ACCOUNT_ID` | Cloudflare account ID for direct S3 upload staging. |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | Private R2 staging credentials. |
| `R2_BUCKET` | Dedicated Standard staging bucket (`my-qr-uploads`). |
| `R2_ENDPOINT` | Local emulator override only; must be empty in production. |
| `WEB_BIND_ADDRESS` / `WEB_PORT` | Published app address/port, default `0.0.0.0:3000`, reachable by your proxy. |
| `MEDIA_BIND_ADDRESS` / `MEDIA_PORT` | Published S3 address/port for the direct HTTPS media proxy. |
| `APP_IMAGE` / `IMAGE_TAG` | Private registry app/worker image and tag, e.g. `100.64.0.10:5000/my-qr:latest`. |
| `DB_IMAGE` / `DB_IMAGE_TAG` | Prebuilt PostgreSQL initialization image. |
| `STORAGE_SETUP_ON_START` | Apply dedicated bucket policies on app startup; default true. Set false for manually managed policies. |
| `WATCHTOWER_POLL_INTERVAL` | Optional Watchtower polling interval in seconds. |
| `WATCHTOWER_REPO_USER` / `WATCHTOWER_REPO_PASS` | Read-only registry auth for optional private-image Watchtower. |
| `DEV_AUTH_ENABLED` | Local development simulation only. |
| `DEV_USER_EMAIL` | Email of the simulated local developer. |

Changing `PUBLIC_URL` after printing QR codes changes the domain used for new downloads.
Keep the old domain serving existing QR codes if you change it.

## App settings and ownership

Only **`varakorn2324@gmail.com`**, taken from the verified authentication identity,
can read or change `/api/settings` or use the Settings page. Both UI and API enforce
this. A submitted email field or `Cf-Access-Authenticated-User-Email` header cannot
grant this permission. The owner is fixed in `src/lib/admin.ts`, not editable in Settings.

Settings stored in PostgreSQL:

- Default QR validity: 1–365 days.
- Maximum image size: 1–100 MB.
- Maximum video size: 1–1024 MB.
- Media URL lifetime: 60–3600 seconds, further capped by the QR deadline.

Changes record the editor and update time. Optimistic version checking rejects stale
updates with HTTP 409. Connection credentials are configured in `.env.local`, not in
the web UI. Every creator can manage only their own QR codes and files; there is no
global administrator access to other creators' content.

## Cloudflare Access: real-world testing

Use one app hostname, `qr.varakorn.net`, with `APP_URL` and `PUBLIC_URL` set to
`https://qr.varakorn.net`:

1. Keep the existing Access application protecting the entire hostname. Configure an
   Allow policy for the creators you want.
2. Add a more specific self-hosted Access application for `qr.varakorn.net/public/*`
   with a **Bypass / Everyone** policy. Viewer HTML is `/public/[slug]`; its open and
   media-refresh APIs are `/public/api/[slug]/open` and `/public/api/[slug]/media`.
3. Add a Bypass / Everyone application for `qr.varakorn.net/_next/static/*` so anonymous
   viewers can load the shared JS and CSS. Bundled assets contain no server secrets.
   Do not bypass `/api/*`, `/_next/*` as a whole, `/settings`, or the whole hostname.
4. Only if previously printed QR codes use `/q/*`, add that exact legacy path bypass;
   it only redirects to `/public/[slug]`. New codes use `/public/[slug]` directly.

More-specific path applications override the hostname application; see the
[Cloudflare application paths guide](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/app-paths/)
and [Bypass policy documentation](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/).

These paths share one origin: path separation is not browser security isolation.
Backend APIs independently verify Access JWTs and ownership. Public handlers expose
only the selected QR content and never use creator identity. Script nonces, escaped
text, strict input validation and read-only media delivery add defense in depth.

For local end-to-end testing, use a named Cloudflare Tunnel pointing the staging
hostname at the web proxy (see `config/cloudflared.example.yml`). Set both URL values
to that hostname, set `DEV_AUTH_ENABLED=false`, configure team/AUD, and restart.
Do not copy JWTs into source files or commit tunnel credentials.

Test these cases:

- Incognito admin visit redirects to Access; an allowed user reaches the dashboard.
- `/api/me` on the admin origin shows the verified email, without returning the JWT.
- The owner email can save Settings; a second allowed email receives HTTP 403 on
  `/api/settings`, even when sending a forged email header or direct PATCH request.
- `/public/[slug]` opens and loads its scripts, image/video and refresh API in an incognito browser without login.
- A protected API called on the public hostname/direct origin without a JWT returns 401.
- A valid JWT issued for a different Access application is rejected (wrong audience).
- Pausing/expiring a QR prevents fresh signed URLs, and resuming/renewing restores access.

The app validates RS256 signature, issuer, audience, expiry, issued-at presence, subject,
and email using the team's remote JWKS endpoint. Unit tests generate local keys to test
invalid signature, wrong issuer, wrong audience, expiry, and missing identity. These
tests do not prove that a real Cloudflare account/policy is configured correctly.

## R2 uploads and SeaweedFS media

Browser -> signed PUT directly to private R2 -> PostgreSQL transfer queue -> separate
Bun worker -> SeaweedFS -> signed GET from direct HTTPS media hostname.

`POST /api/uploads/:id/complete` validates size/MIME/file signature, freezes the validated
R2 object into an unexposed `sealed/` key using an ETag precondition, and atomically
queues it with asset status `PROCESSING`. The creator can create/download the QR immediately;
viewers see a processing message until the asset is ready. The dashboard/detail page
show processing/failure and allow retry. Closing the page does not cancel the worker.

The worker claims one job at a time using PostgreSQL `FOR UPDATE SKIP LOCKED`, renews
a two-minute lease every 15 seconds, and recovers abandoned leases after restart.
It streams the immutable source into a per-attempt SeaweedFS key without buffering the
whole file in RAM, computes SHA-256, reads it back to verify length and checksum, then
publishes it to the final key. Only after `READY` is committed does it delete R2 copies.
Delete failures retry without making ready media unavailable. Retries back off and stop
after eight attempts; failed transfers can be retried by the creator or re-uploaded.
A retried failed transfer needs its sealed source to remain present.

No Redis and no Cloudflare Workers are involved. R2 is a dedicated private Standard bucket;
CORS is restricted to the admin origin. `bun run r2:setup` manages this bucket's CORS
and lifecycle: `uploads/` expires after one day, orphaned `sealed/` objects after seven.
Create the production bucket first. If the object token cannot modify bucket policies,
apply equivalent policies in Cloudflare's dashboard with an authorized account; the
`STORAGE_SETUP_ON_START=false` skips automatic policy updates; configure them manually first.
Lifecycle cleanup is asynchronous and the free tier is not a hard spending cap.

SeaweedFS 4.51 runs `weed mini` with persistent `/data`. WebDAV/admin/Iceberg/Lance are
disabled; management ports are never published. A 64-MiB read cache, Go soft memory
target 384 MiB and one Go CPU worker are starting settings for the small LXC, not a
capacity guarantee. The image-contained storage setup configures GET/HEAD CORS for admin/public origins and
one-day cleanup of per-attempt `transfers/` keys. Final media stays available for QR renewal.

The current `.env.local` uses localhost S3 emulation for R2 in a separate bucket:

```sh
bun run storage:up
bun run storage:setup
bun run r2:setup
bun run worker
```

A new local checkout can explicitly set `R2_ENDPOINT=http://localhost:8333`, the same
local S3 credentials under `R2_*`, and the separate `R2_BUCKET=my-qr-uploads` to reproduce
this test. Production rejects the emulator override and derives the real R2 endpoint
from the account ID. Credentials and signed URLs are never logged or shown in settings.

Allowed media: JPG, PNG, WebP, MP4, WebM and MOV. Video.js decodes in the browser; no transcoding
or HLS generation. QR validity lives in PostgreSQL and each new media URL is capped by
the deadline. Already-issued URLs remain usable until their own expiry after pausing;
downloaded content cannot be revoked.

## Hostnames and proxy routing

- `qr.varakorn.net`: Access (public path exceptions above) -> Tunnel -> your proxy -> LXC `WEB_PORT`.
- Upload: direct signed R2 S3 endpoint, no separate purchased upload domain needed.
- `media.varakorn.net`: DNS-only -> direct public HTTPS proxy -> LXC `MEDIA_PORT`.

Cloudflare's public proxy/Tunnel video restrictions still apply to SeaweedFS even if
files were previously staged in R2. Do not put the media hostname behind that route.
See [Cloudflare video policy](https://developers.cloudflare.com/fundamentals/reference/policies-compliances/delivering-videos-with-cloudflare/).
Your media proxy needs public reachability and a browser-trusted TLS certificate;
preserve Host/path/query, support Range, and disable caching of signed responses.
`config/Caddyfile.example` illustrates the direct media route; keep the web route in
your existing proxy. The media route permits only GET/HEAD/OPTIONS under the final
`/<bucket>/media/*` prefix; it rejects uploads, bucket listing and staging paths.
SeaweedFS must still validate every S3 signature. Restrict the LXC S3 port to the proxy
and private app/worker traffic; do not expose master/filer/admin ports. The app and
worker currently share an S3 credential; separate least-privilege keys are a future
hardening step. This template does not configure your firewall or existing proxy.

The app CSP uses a fresh script nonce per HTML response, requires dynamic rendering
and disables shared HTML caching. Inline styles remain permitted for the current UI
and Video.js. A path-scoped visitor cookie is for counting, not an authentication
boundary. Anonymous API responses contain only public content, and malformed QR
capabilities are rejected before inserting rate-limit records.

## Self-hosting and GitHub deployment

See [deployment instructions](docs/deployment.md). GitHub builds images and pushes to your HTTP registry over Tailscale; the server uses only `docker-compose.yaml` and `.env`. Start the services and Watchtower manually once; later code updates are pulled by Watchtower. `.env.example` is the tracked,
secret-free production template; `.env.local.example` is for Bun development. The
server uses `.env`, which is ignored and never uploaded or replaced by CI.

`docker-compose.yaml` pulls prebuilt registry images; it does not compile on the LXC. Local
builds opt in with `-f compose.build.yml`. PostgreSQL has no published production port.
Web/media binding and ports come from `.env` so a separate proxy can reach the LXC.
Allow those ports from the proxy network and keep management/database ports private.

Production never receives a development identity. The app receives only its DB role
credentials, not the PostgreSQL administrator password. Volume names remain
`my-qr_postgres_data` and `my-qr_seaweed_data`. Do not delete/recreate data volumes to
rotate secrets or upgrade code. Existing DB/IAM secrets need a deliberate rotation.

Back up PostgreSQL and all SeaweedFS data/metadata. A raw SeaweedFS volume backup should
be taken while storage is stopped, then storage restarted; a live raw copy is not a
consistent backup. Keep matching off-machine copies and test restoring them together.

Run regular off-machine backups and test restoring them:

```sh
mkdir -p backups
docker compose --env-file .env.local exec -T db pg_dump -U postgres -d my_qr -Fc > backups/my-qr.dump
```

The backup is sensitive and ignored by Git. Schedule `bun run maintenance` daily
with the same local configuration to remove expired rate-limit buckets. OpenEvent
history is retained until a separate retention policy is chosen.

## Validation

```sh
bun run typecheck
bun run test
bun run build
# Requires local PostgreSQL and a running dev server with the default non-owner dev identity:
RUN_LOCAL_INTEGRATION=true bun run test:integration
RUN_STORAGE_INTEGRATION=true bun run test:storage
RUN_LOCAL_INTEGRATION=true bun run test:media
```

The integration suite uses only a local origin/database, creates its own fixtures,
and removes its QR/user fixtures afterward. It verifies real persistence, concurrent
deduplication, PNG/SVG downloads, content constraints, cross-owner asset rejection,
creator isolation, CSRF, disabled/expired content, settings denial, and least-privilege
DB role. The media/storage suites test a separate local S3 staging bucket, real SeaweedFS and a separate Bun worker. Live Cloudflare R2 and Access still require configuration and deployment tests.

`bun run build` uses Webpack because the current macOS sandbox restricts Turbopack's
build-worker port binding. Development also uses Webpack for a stable reload loop after moving the checkout. No framework features depend
on the bundler choice.

## Counting semantics

An open means the public viewer called the open API. It does not prove a physical
camera scan, nor identify a unique person. A signed anonymous browser cookie and a
database unique constraint count at most one open per browser/QR/fixed 30-minute
window. A new browser, cleared cookies, or the next window can count again. Media
refreshes and video range requests do not count as new opens. Raw IPs are not stored.

See `docs/database-review.md` for the post-migration review and `docs/design.md` for
the compact UI design decisions.


## Public-route security regression checks

`bun run test:public-http` is an opt-in fixture for a **disposable**, network-isolated
production-mode app and PostgreSQL instance, not your development or production DB.
It requires `RUN_PUBLIC_HTTP_FIXTURE=true`, a loopback `DATABASE_URL`, and optional
`FIXTURE_HTTP_ORIGIN` (default `http://127.0.0.1:3000`). The app fixture must have
`APP_URL=PUBLIC_URL=https://qr.example.test`, a dummy `VISITOR_SECRET`, and
`DEV_AUTH_ENABLED=true` to verify that this flag cannot enable production login bypass.
Apply migrations to the fresh fixture DB before starting the built app.

Validated locally: 27 unit tests, TypeScript, production build, and production HTTP
checks covering escaped titles, matching fresh script nonces, minimal public JSON,
count deduplication, rejected cross-origin calls, invalid capabilities, protected
API authentication, and legacy redirects. The storage integration test is opt-in
and was skipped in this focused run. The sandbox used no external network and dummy
identities only; dependency paths reused from a read-only local image caused
standalone trace warnings specific to that test layout. The deployment Dockerfile
also copies the full installed dependencies.

This is a focused public/admin boundary review using the official
[Cloudflare security audit skill](https://github.com/cloudflare/security-audit-skill),
not a full codebase audit. Live Access policies, browser playback/CORS, the existing
proxy/firewall, and Caddy template validation remain deployment checks; no live
Cloudflare/R2 account was accessed for these tests.

MOV uploads use video/quicktime and pass the same file-signature validation as other
media. Playback depends on the browser/OS and codecs; no server transcoding is run.
MP4 with H.264/AAC is recommended for broad compatibility. Failed playback offers
an original-file link. Migration 202610290001_quicktime_uploads adds QuickTime to
the existing SQL media-type constraint without rewriting or deleting stored files.

## Version 1.0

Use the sidebar to switch between **My QR codes** (`/`) and **Create QR** (`/create`).
There are no duplicate content tabs. On phones, the library uses cards; processing
status refreshes while the page is visible. Copy QR image copies a PNG and Copy link
copies its public URL. Browsers that block image clipboard access show a PNG-download
fallback. The favicon is served under `/public/` so anonymous viewers can load it.

The footer reads the version from package.json and the timestamp from build-info.json,
generated during the image build. GitHub passes APP_BUILD_DATE to docker build; no new
GitHub secret or server .env variable is required. Times display in Asia/Bangkok
(GMT+7). Development runs show Local development. See CHANGELOG.md for release notes.


Version 1.0.1 opens QR details after creation instead of leaving a resubmittable
form. File storage remains visible for READY files. R2 cleanup can still be pending
or need attention while SeaweedFS serves the published file; the owner can retry
failed cleanup independently. Location labels reflect the transfer worker journal,
not live HEAD requests against storage, so out-of-band deletion/lifecycle changes
are not independently detected. Public APIs do not expose these owner-only details.
Video.js uses SVG controls to work with the existing strict font CSP.
